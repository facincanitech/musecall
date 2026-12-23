// Onde o bot guarda os canais ligados (código da sala e webhook de cada um).
// Com SUPABASE_URL e SUPABASE_SECRET_KEY: arquivo privado no Storage do Supabase
// do MuseCall, porque o Render apaga o disco a cada publicação. Sem eles: só o
// canais.json da pasta (bot rodando no PC).
import fs from 'node:fs';

const BALDE = 'musecall-bot';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export function abrirArmazem({ arqLocal, objeto = 'canais.json', log = () => {} }) {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const chave = (process.env.SUPABASE_SECRET_KEY || '').trim();
  return url && chave ? new ArmazemSupa(url, chave, objeto, arqLocal, log) : new ArmazemLocal(arqLocal);
}

function lerLocal(arq) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return null; }
}

class ArmazemLocal {
  constructor(arq) { this.arq = arq; this.onde = 'arquivo local'; }
  async carregar() { return lerLocal(this.arq) || {}; }
  salvar(dados) { fs.writeFileSync(this.arq, JSON.stringify(dados, null, 2)); }
  async esperar() {}
}

class ArmazemSupa {
  constructor(url, chave, objeto, arqLocal, log) {
    this.base = url + '/storage/v1';
    this.h = { apikey: chave, Authorization: 'Bearer ' + chave };
    this.objeto = objeto;
    this.arqLocal = arqLocal;
    this.log = log;
    this.onde = 'Supabase Storage';
    this.fila = Promise.resolve();
    this.pendente = null; // o último estado que falta subir
  }

  async pedir(metodo, caminho, corpo, extra = {}) {
    const r = await fetch(this.base + caminho, {
      method: metodo, headers: { ...this.h, ...extra }, body: corpo, signal: AbortSignal.timeout(20000),
    });
    const texto = await r.text();
    return { ok: r.ok, status: r.status, texto };
  }

  // Na hora de ligar. Se o Supabase não responder, desiste com erro em vez de
  // começar vazio: começar vazio e salvar apagaria os canais de todo mundo.
  async carregar() {
    for (let tentativa = 1; ; tentativa++) {
      try {
        const r = await this.pedir('GET', `/object/${BALDE}/${this.objeto}`);
        if (r.ok) return JSON.parse(r.texto);
        if (/not.?found/i.test(r.texto)) return await this.primeiraVez();
        throw new Error(`HTTP ${r.status} ${r.texto.slice(0, 120)}`);
      } catch (e) {
        if (tentativa >= 5) throw new Error('Supabase Storage não respondeu: ' + e.message);
        this.log('Supabase Storage falhou, tentando de novo', e.message);
        await espera(5000);
      }
    }
  }

  // Balde ainda não existe (ou está vazio): cria privado e, se o PC já tinha
  // canais no canais.json, sobe eles pra lá.
  async primeiraVez() {
    const b = await this.pedir('POST', '/bucket', JSON.stringify({ id: BALDE, name: BALDE, public: false }),
      { 'content-type': 'application/json' });
    if (!b.ok && !/already exists|duplicate/i.test(b.texto)) throw new Error(`criar balde: HTTP ${b.status} ${b.texto.slice(0, 120)}`);
    const locais = lerLocal(this.arqLocal) || {};
    if (Object.keys(locais).length) {
      this.log('subindo', Object.keys(locais).length, 'canal(is) do canais.json pro Supabase');
      this.salvar(locais);
      await this.esperar();
    }
    return locais;
  }

  // Salva em fila, sem travar o bot. Se falhar, tenta de novo em 10 s com o
  // estado mais novo (que é o que importa).
  salvar(dados) {
    this.pendente = JSON.stringify(dados, null, 2);
    try { fs.writeFileSync(this.arqLocal, this.pendente); } catch {} // cópia de reserva
    this.fila = this.fila.then(() => this.subir());
  }

  async subir() {
    while (this.pendente !== null) {
      const corpo = this.pendente;
      try {
        const r = await this.pedir('POST', `/object/${BALDE}/${this.objeto}`, corpo,
          { 'content-type': 'application/json', 'x-upsert': 'true', 'cache-control': 'max-age=0' });
        if (!r.ok) throw new Error(`HTTP ${r.status} ${r.texto.slice(0, 120)}`);
        if (this.pendente === corpo) this.pendente = null;
      } catch (e) {
        this.log('salvar no Supabase falhou, tentando de novo em 10 s', e.message);
        await espera(10000);
      }
    }
  }

  // Antes de sair: dá até 15 s pro último salvamento subir.
  async esperar() {
    await Promise.race([this.fila, espera(15000)]);
  }

  async apagar() {
    await this.pedir('DELETE', `/object/${BALDE}/${this.objeto}`);
  }
}
