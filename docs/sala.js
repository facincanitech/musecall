// A sala é um tópico em vários canais ao mesmo tempo: 3 brokers MQTT públicos
// e o Supabase Realtime (porta 443, passa em rede que bloqueia o MQTT).
// Publicamos em todos e descartamos as cópias repetidas: se um cair (ou o
// Supabase estourar a cota grátis), os outros seguram.
// Tudo vai cifrado (AES-GCM) com uma chave tirada do segredo do link; o broker
// só vê bytes embaralhados e um tópico que não revela o segredo.
import { Mqtt } from './mqtt.js';
import { Supa } from './supa.js';

const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const ROTULOS = { 'broker.emqx.io': 'EMQX', 'broker.hivemq.com': 'HiveMQ', 'test.mosquitto.org': 'Mosquitto' };

const enc = new TextEncoder();
const dec = new TextDecoder();

async function sha(s) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64url = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64url = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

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

async function hmac(chave, texto) {
  const k = await crypto.subtle.importKey('raw', enc.encode(chave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(texto))));
}

// Comandos de Muse pro bot do Discord. O link que cada pessoa recebe do
// /musecall (só ela vê) leva a chave pessoal dela: HMAC da chave da call com o
// id do Discord dela. O bot recalcula, não precisa guardar.
export async function chavePessoal(chaveCall, uid) {
  return (await hmac(chaveCall, 'musecall/dono/' + uid)).slice(0, 24);
}

// Todos na sala leem o comando (a sala é uma só), mas sem a chave pessoal
// ninguém forja outro em nome do dono, nem troca o texto ou o nome.
const textoComando = (c) => ['musecall/cmd', c.id, c.hora, c.quem, c.dono, c.u, c.texto].join('\n');
export function assinarComando(chave, c) {
  return hmac(chave, textoComando(c));
}

// IA principal presa a um navegador: na primeira vez que ela usa o token, a
// página cria um par de chaves (ECDSA P-256) e manda só a pública. O bot guarda a
// pública e, dali em diante, só aceita comando assinado com a secreta, que nunca
// sai daquele navegador. O token gasta no primeiro uso: copiado, não vale mais.
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };
const ASSINA = { name: 'ECDSA', hash: 'SHA-256' };

export async function novoAparelho() {
  const par = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
  return {
    secreta: await crypto.subtle.exportKey('jwk', par.privateKey),
    publica: b64url(new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey))),
  };
}

export async function assinarAparelho(secreta, c) {
  const k = await crypto.subtle.importKey('jwk', secreta, ECDSA, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign(ASSINA, k, enc.encode(textoComando(c)))));
}

export async function conferirAparelho(publica, c, assinatura) {
  try {
    const k = await crypto.subtle.importKey('raw', deB64url(publica), ECDSA, false, ['verify']);
    return await crypto.subtle.verify(ASSINA, k, deB64url(assinatura), enc.encode(textoComando(c)));
  } catch {
    return false;
  }
}

// Na ativação, o token assina a chave pública do navegador: ninguém da sala
// troca a pública no caminho pra prender o token no navegador dele.
export function assinarAtivacao(token, c, publica) {
  return hmac(token, ['musecall/ativa', c.id, c.u, c.quem, publica].join('\n'));
}

// Fala do dono do servidor do Discord: o bot assina com a chave da IA principal
// (o bot sabe quem falou pelo id da conta). Só a página dela confere e põe 👑 no
// nome, então trocar o apelido pra "Arthur" não engana a IA.
// Resposta do Muse assinada com a chave pessoal do dono: o bot do Discord sabe
// de quem é o Muse (e usa a voz que o dono escolheu) sem ninguém poder fingir.
export function assinarMsg(chave, i) {
  return hmac(chave, ['musecall/msg', i.id, i.hora, i.quem, i.dono, i.u, i.texto].join('\n'));
}

export function assinarFala(chave, i) {
  return hmac(chave, ['musecall/chefe', i.id, i.hora, i.quem, i.texto].join('\n'));
}

export class Sala {
  // aoMsg(objeto) a cada mensagem nova; aoRede(n) com quantos canais estão de pé.
  // canais: quais usar (os testes desligam um pra simular rede bloqueada).
  static async abrir(segredo, aoMsg, aoRede = () => {}, canais = { mqtt: BROKERS, supa: true }) {
    const s = new Sala();
    s.aoMsg = aoMsg;
    s.vistos = new Set();
    s.ordemVistos = [];
    s.chave = await crypto.subtle.importKey(
      'raw', await sha('musecall/chave/' + segredo), 'AES-GCM', false, ['encrypt', 'decrypt'],
    );
    const nome = hex((await sha('musecall/topico/' + segredo)).slice(0, 16));
    const chegou = (b) => s.chegou(b);
    const mudou = () => aoRede(s.ligados());
    s.conexoes = (canais.mqtt || []).map((url) => {
      const c = new Mqtt(url, 'musecall/v1/' + nome, chegou, mudou);
      c.rotulo = ROTULOS[new URL(url).hostname] || new URL(url).hostname;
      return c;
    });
    if (canais.supa) {
      const c = new Supa('musecall-v1-' + nome, chegou, mudou);
      c.rotulo = 'Supabase';
      s.conexoes.push(c);
    }
    return s;
  }

  // Pra linha de diagnóstico: [{ rotulo: 'EMQX', ok: true }, ...]
  caminhos() {
    return this.conexoes.map((c) => ({ rotulo: c.rotulo, ok: c.ok }));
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
