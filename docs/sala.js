// A sala é um tópico MQTT em brokers públicos. Publicamos em todos ao mesmo
// tempo e descartamos as cópias repetidas: se um broker cair, os outros seguram.
// Tudo vai cifrado (AES-GCM) com uma chave tirada do segredo do link; o broker
// só vê bytes embaralhados e um tópico que não revela o segredo.
import { Mqtt } from './mqtt.js';

const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const enc = new TextEncoder();
const dec = new TextDecoder();

async function sha(s) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64url = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// 12 bytes aleatórios = 16 caracteres no link, impossível de chutar.
export function novoSegredo() {
  return b64url(crypto.getRandomValues(new Uint8Array(12)));
}

// Sala fechada: o segredo sai da senha (PBKDF2, lento de propósito pra
// dificultar chute). A senha nunca sai do navegador.
export async function segredoDaSenha(senha, idSala) {
  const base = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode('musecall/sala/' + idSala), iterations: 200000, hash: 'SHA-256' },
    base, 128,
  );
  return b64url(new Uint8Array(bits));
}

// Vai pra lista de salas no lugar do segredo: deixa conferir a senha sem revelar a chave.
export async function verificador(segredo) {
  return hex(await sha('musecall/verifica/' + segredo)).slice(0, 16);
}

// A lista de salas é uma "sala" pública: a chave dela é conhecida de propósito.
export const LOBBY = 'musecall/lobby/publico';

export function novoId() {
  return hex(crypto.getRandomValues(new Uint8Array(8)));
}

export class Sala {
  // aoMsg(objeto) a cada mensagem nova; aoRede(n) com quantos brokers estão de pé.
  static async abrir(segredo, aoMsg, aoRede = () => {}, brokers = BROKERS) {
    const s = new Sala();
    s.aoMsg = aoMsg;
    s.vistos = new Set();
    s.ordemVistos = [];
    s.chave = await crypto.subtle.importKey(
      'raw', await sha('musecall/chave/' + segredo), 'AES-GCM', false, ['encrypt', 'decrypt'],
    );
    const topico = 'musecall/v1/' + hex((await sha('musecall/topico/' + segredo)).slice(0, 16));
    s.conexoes = brokers.map((url) => new Mqtt(url, topico, (b) => s.chegou(b), () => aoRede(s.ligados())));
    return s;
  }

  ligados() {
    return this.conexoes.filter((c) => c.ok).length;
  }

  marcar(id) {
    this.vistos.add(id);
    this.ordemVistos.push(id);
    if (this.ordemVistos.length > 3000) this.vistos.delete(this.ordemVistos.shift());
  }

  async chegou(bytes) {
    if (bytes.length < 29) return; // 12 do IV + 16 da etiqueta + algo
    let m;
    try {
      const claro = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes.subarray(0, 12) }, this.chave, bytes.subarray(12),
      );
      m = JSON.parse(dec.decode(claro));
    } catch {
      return; // lixo de outra pessoa no tópico: ignora
    }
    if (!m || typeof m.id !== 'string' || this.vistos.has(m.id)) return;
    this.marcar(m.id);
    this.aoMsg(m);
  }

  async enviar(obj) {
    obj.id = novoId();
    this.marcar(obj.id); // o broker devolve nossa própria mensagem: não processa de novo
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cifra = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.chave, enc.encode(JSON.stringify(obj))),
    );
    const bytes = new Uint8Array(12 + cifra.length);
    bytes.set(iv);
    bytes.set(cifra, 12);
    let foi = false;
    for (const c of this.conexoes) foi = c.publicar(bytes) || foi;
    return foi;
  }

  fechar() {
    for (const c of this.conexoes) c.fechar();
  }
}
