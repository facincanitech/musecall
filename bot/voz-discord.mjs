// Voz do bot na call do Discord: fala (texto -> MP3) e ouvido (Opus da call -> texto).
// Fala: cada Muse com a sua voz da Fish Audio (modelo grátis, com FISH_API_KEY);
// o próprio bot e a reserva usam a do Edge e, se ela falhar, a do Google
// Tradutor. Essas duas não são oficiais e às vezes bloqueiam: uma segura a outra.
// Ouvido: Whisper do Cloudflare (Workers AI), com a conta grátis do MuseCall.
import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import ffmpeg from 'ffmpeg-static';
import edge from 'msedge-tts';
import { pronuncia } from '../docs/voz.js';

const { MsEdgeTTS, OUTPUT_FORMAT } = edge;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function comTempo(promessa, ms, nome) {
  let t;
  return Promise.race([promessa, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(nome + ': demorou')), ms); })])
    .finally(() => clearTimeout(t));
}

// ---------- Fala ----------

// Muse é masculino: voz masculina nos três idiomas (a feminina é a reserva de
// quem escolheu uma voz feminina da Fish).
const VOZ_EDGE = {
  pt: { m: 'pt-BR-AntonioNeural', f: 'pt-BR-FranciscaNeural' },
  en: { m: 'en-US-AndrewNeural', f: 'en-US-AvaNeural' },
  es: { m: 'es-MX-JorgeNeural', f: 'es-MX-DaliaNeural' },
};
const LANG_GOOGLE = { pt: 'pt-BR', en: 'en', es: 'es' };
let edgeForaAte = 0; // o Edge falhou: fica de lado um tempo, pra não atrasar cada fala

const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

async function falaEdge(texto, lang, g = 'm') {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata((VOZ_EDGE[lang] || VOZ_EDGE.pt)[g === 'f' ? 'f' : 'm'], OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(xml(texto));
    const partes = [];
    await new Promise((ok, falha) => {
      audioStream.on('data', (d) => partes.push(d));
      audioStream.on('end', ok);
      audioStream.on('close', ok);
      audioStream.on('error', falha);
    });
    const mp3 = Buffer.concat(partes);
    if (mp3.length < 1000) throw new Error('Edge: áudio vazio');
    return mp3;
  } finally {
    try { tts.close(); } catch {}
  }
}

// O Google lê no máximo uns 200 caracteres por vez: corta nas pausas.
function pedacos(texto, max = 180) {
  const saida = [];
  let resto = texto.trim();
  while (resto.length > max) {
    let corte = Math.max(resto.lastIndexOf('. ', max), resto.lastIndexOf(', ', max), resto.lastIndexOf('? ', max), resto.lastIndexOf('! ', max));
    if (corte < max / 3) corte = resto.lastIndexOf(' ', max);
    if (corte < 1) corte = max;
    saida.push(resto.slice(0, corte + 1).trim());
    resto = resto.slice(corte + 1).trim();
  }
  if (resto) saida.push(resto);
  return saida;
}

async function falaGoogle(texto, lang) {
  const partes = [];
  for (const p of pedacos(texto)) {
    const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + (LANG_GOOGLE[lang] || 'pt-BR') + '&q=' + encodeURIComponent(p);
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('Google: HTTP ' + r.status);
    partes.push(Buffer.from(await r.arrayBuffer()));
  }
  return Buffer.concat(partes); // quadros de MP3 emendam sem problema
}

// Quem está falando agora: o Edge ou, se ele caiu, o Google.
export const motorDaVoz = () => (Date.now() > edgeForaAte ? 'Edge' : 'Google');

// Confere ao ligar se o FFmpeg está lá e se a voz sai (vai pro diário).
export async function autoteste(log) {
  const { spawnSync } = await import('node:child_process');
  const v = spawnSync(ffmpeg, ['-hide_banner', '-version']);
  log('ffmpeg:', v.status === 0 ? String(v.stdout).split('\n')[0].slice(0, 60) : 'FALTANDO (' + (v.error?.message || v.status) + ')');
  try {
    const mp3 = await sintetizar('MuseCall.', 'pt', log);
    log('voz ok:', motorDaVoz(), mp3.length, 'bytes');
    log('voz dos Muses:', temFish() ? 'Fish (modelo grátis), cada um com a sua' : 'Edge (sem FISH_API_KEY)');
  } catch (e) {
    log('voz FALHOU:', e.message);
  }
}

// Texto -> MP3. Tenta o Edge; se falhar, o Google (e o Edge descansa 10 min).
export async function sintetizar(texto, lang, log = () => {}, g = 'm') {
  texto = pronuncia(texto, lang);
  if (Date.now() > edgeForaAte) {
    try {
      return await comTempo(falaEdge(texto, lang, g), 12000, 'Edge');
    } catch (e) {
      edgeForaAte = Date.now() + 10 * 60 * 1000;
      log('voz do Edge falhou, usando a do Google por 10 min:', e.message);
    }
  }
  return comTempo(falaGoogle(texto, lang), 20000, 'Google');
}

// ---------- Voz dos Muses (Fish Audio) ----------
// Modelo grátis ("s3-pro-free", uso justo, sem cota escrita). O áudio vem aos
// pedaços: começa a tocar no primeiro, sem esperar a fala inteira. Se a Fish
// não começar em 8 s ou recusar, a fala sai na voz do Edge (do mesmo gênero) e
// a Fish descansa um tempo, pra não atrasar cada fala.
// Lida na hora: no PC, o .env só carrega depois dos imports.
const chaveFish = () => (process.env.FISH_API_KEY || '').trim();
let fishForaAte = 0;
export const temFish = () => !!chaveFish();

class ErroFish extends Error {
  constructor(status, msg) { super('Fish: HTTP ' + status + (msg ? ' ' + msg : '')); this.status = status; }
}

async function falaFish(texto, ref) {
  const parar = new AbortController();
  const limite = setTimeout(() => parar.abort(), 8000); // até o primeiro pedaço
  try {
    const r = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + chaveFish(), 'Content-Type': 'application/json', model: 's3-pro-free' },
      body: JSON.stringify({ text: texto, reference_id: ref, format: 'mp3', mp3_bitrate: 64, latency: 'balanced' }),
      signal: parar.signal,
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new ErroFish(r.status, String(j.message || '').slice(0, 80));
    }
    const leitor = r.body.getReader();
    const primeiro = await leitor.read();
    if (primeiro.done || !primeiro.value?.length) throw new Error('Fish: áudio vazio');
    clearTimeout(limite);
    // O resto vem enquanto toca; uma fala não passa de 60 s.
    const fim = setTimeout(() => parar.abort(), 60000);
    async function* pedacos() {
      try {
        yield Buffer.from(primeiro.value);
        for (;;) {
          const { done, value } = await leitor.read();
          if (done) break;
          yield Buffer.from(value);
        }
      } catch {
        // caiu no meio: toca o que chegou
      } finally {
        clearTimeout(fim);
      }
    }
    return Readable.from(pedacos(), { objectMode: false });
  } finally {
    clearTimeout(limite);
  }
}

// Quanto tempo a Fish fica de lado depois de um erro.
function descansoFish(e) {
  if (e.status === 401 || e.status === 403) return 6 * 3600e3; // chave errada
  if (e.status === 402) return 30 * 60e3; // sem crédito ou passou do uso justo
  if (e.status === 429) return 20e3; // muitas falas ao mesmo tempo
  return 2 * 60e3; // demorou, caiu, 5xx
}

// Texto -> áudio pra tocar na call. voz: a do Muse (vozes.mjs); sem ela (o
// próprio bot) ou sem a Fish, é a voz do Edge. Devolve { audio, motor }.
export async function audioPraFalar(texto, lang, voz, log = () => {}) {
  if (voz?.ref && chaveFish() && Date.now() > fishForaAte) {
    try {
      return { audio: await falaFish(pronuncia(texto, lang), voz.ref), motor: 'Fish ' + voz.id };
    } catch (e) {
      fishForaAte = Date.now() + descansoFish(e);
      log('voz da Fish falhou, usando a do Edge por', Math.round(descansoFish(e) / 60e3) || '<1', 'min:', e.name === 'AbortError' ? 'Fish: demorou' : e.message);
    }
  }
  const audio = await sintetizar(texto, lang, log, voz?.g);
  return { audio, motor: motorDaVoz() };
}

// Tira o que a voz leria errado: links, markdown, emoji.
export function textoPraVoz(s, max = 400) {
  let t = String(s || '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_~`#>|]/g, ' ')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/\s+/g, ' ').trim();
  if (t.length > max) t = t.slice(0, t.lastIndexOf(' ', max) > max / 2 ? t.lastIndexOf(' ', max) : max) + '…';
  return t;
}

// ---------- Ogg ----------
// O Discord entrega pacotes Opus soltos; o FFmpeg só lê Opus dentro de um Ogg.
// Este é o mínimo do formato (RFC 7845): cabeçalho, tags e páginas de áudio.

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

function crcOgg(buf) {
  let crc = 0;
  for (const b of buf) crc = ((crc << 8) ^ TABELA_CRC[((crc >>> 24) ^ b) & 0xff]) >>> 0;
  return crc;
}

function paginaOgg(pacotes, granulo, serie, seq, tipo) {
  const segs = [];
  for (const p of pacotes) {
    let n = p.length;
    while (n >= 255) { segs.push(255); n -= 255; }
    segs.push(n);
  }
  const cab = Buffer.alloc(27 + segs.length);
  cab.write('OggS', 0, 'ascii');
  cab[4] = 0;
  cab[5] = tipo; // 2 = começo, 4 = fim
  cab.writeBigInt64LE(BigInt(granulo), 6);
  cab.writeUInt32LE(serie, 14);
  cab.writeUInt32LE(seq, 18);
  cab.writeUInt32LE(0, 22);
  cab[26] = segs.length;
  Buffer.from(segs).copy(cab, 27);
  const pagina = Buffer.concat([cab, ...pacotes]);
  pagina.writeUInt32LE(crcOgg(pagina), 22);
  return pagina;
}

// Quantas amostras (a 48 kHz) tem um pacote Opus, pelo byte TOC.
function amostras(p) {
  if (!p.length) return 0;
  const toc = p[0], config = toc >> 3;
  const ms = config < 12 ? [10, 20, 40, 60][config & 3] : config < 16 ? [10, 20][config & 1] : [2.5, 5, 10, 20][config & 3];
  const c = toc & 3;
  const quadros = c === 0 ? 1 : c < 3 ? 2 : (p[1] || 0) & 0x3f;
  return Math.round(ms * 48 * quadros);
}

export function oggOpus(pacotes, canais = 2) {
  const serie = (Math.random() * 0xffffffff) >>> 0;
  const head = Buffer.alloc(19);
  head.write('OpusHead', 0, 'ascii');
  head[8] = 1;
  head[9] = canais;
  head.writeUInt16LE(312, 10); // pre-skip padrão
  head.writeUInt32LE(48000, 12);
  const vendor = Buffer.from('musecall');
  const tags = Buffer.alloc(8 + 4 + vendor.length + 4);
  tags.write('OpusTags', 0, 'ascii');
  tags.writeUInt32LE(vendor.length, 8);
  vendor.copy(tags, 12);
  const paginas = [paginaOgg([head], 0, serie, 0, 2), paginaOgg([tags], 0, serie, 1, 0)];
  let granulo = 0, seq = 2;
  for (let i = 0; i < pacotes.length; i += 40) {
    const lote = pacotes.slice(i, i + 40);
    for (const p of lote) granulo += amostras(p);
    paginas.push(paginaOgg(lote, granulo, serie, seq++, i + 40 >= pacotes.length ? 4 : 0));
  }
  return Buffer.concat(paginas);
}

// Ogg/Opus -> WAV 16 kHz mono (o que o Whisper lê melhor e é leve de mandar).
export function praWav(entrada) {
  return new Promise((ok, falha) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', '16000', '-f', 'wav', 'pipe:1']);
    const saida = [], erro = [];
    p.stdout.on('data', (d) => saida.push(d));
    p.stderr.on('data', (d) => erro.push(d));
    p.on('error', falha);
    p.on('close', (cod) => (cod === 0 ? ok(Buffer.concat(saida)) : falha(new Error('ffmpeg: ' + Buffer.concat(erro).toString().slice(0, 200)))));
    p.stdin.on('error', () => {});
    p.stdin.end(entrada);
  });
}

// ---------- Ouvido ----------

const SILENCIO = Buffer.from([0xf8, 0xff, 0xfe]); // quadro Opus de 20 ms de silêncio (o mesmo que o Discord manda)

// O Whisper inventa frase em silêncio e barulho (veio do treino com vídeos legendados).
const FANTASMA = /amara\.org|legendas? (pela|por|de)|obrigad[oa] por assistir|inscreva-se|deixe seu like|ative o sininho|subt[ií]tulos (por|realizados)|thanks for watching|subscribe to|like and subscribe|gracias por ver|suscr[ií]bete|^\W*\[.*\]\W*$|^\W*\(.*\)\W*$/i;

// Cota grátis do dia no fim x erro que passa sozinho (tentar de novo resolve).
const COTA_DO_DIA = /daily free allocation|neurons/i;
const PASSAGEIRO = /capacity|temporarily|try again|timeout|timed out|overloaded|unavailable|ECONNRESET|fetch failed/i;

export function criarOuvido({ conta, token, log = () => {} }) {
  if (!conta || !token) return null;
  const url = `https://api.cloudflare.com/client/v4/accounts/${conta}/ai/run/@cf/openai/whisper-large-v3-turbo`;
  let paradoAte = 0;
  let segundosHoje = 0, dia = new Date().toISOString().slice(0, 10);

  return {
    // pacotes: Opus da call (48 kHz, estéreo). dica: nomes que podem aparecer.
    async transcrever(pacotes, lang, dica) {
      if (Date.now() < paradoAte) return '';
      // Vai o Ogg/Opus direto (o Whisper aceita): 4x menor que WAV e sem gastar
      // a CPU fraca do Render com o FFmpeg. Com 0,5 s de silêncio antes: o VAD do
      // Whisper às vezes cortava o "Muse" do começo da frase (testado).
      const ogg = oggOpus([...Array(25).fill(SILENCIO), ...pacotes]);
      const hoje = new Date().toISOString().slice(0, 10);
      if (hoje !== dia) { log('transcrição: ontem foram', Math.round(segundosHoje / 60), 'min'); dia = hoje; segundosHoje = 0; }
      segundosHoje += pacotes.length * 0.02;
      const corpo = JSON.stringify({
        audio: ogg.toString('base64'),
        language: lang,
        initial_prompt: dica,
        // Sem o VAD, silêncio e barulho viravam frase ("Musique", e até a dica
        // repetida: "Falam com o Muse."). Com ele, saem vazios (testado).
        vad_filter: true,
        condition_on_previous_text: false,
      });
      // Erro passageiro ("Capacity temporarily exceeded", 5xx, rede) tenta de novo
      // na hora, pra fala não se perder. Em 24/12/2026 um desses parou a
      // transcrição até a meia-noite, e o Muse ficou 7 min sem ouvir ninguém.
      let j = {};
      for (let tentativa = 1; ; tentativa++) {
        let r = null, msg;
        try {
          r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: corpo, signal: AbortSignal.timeout(30000) });
          j = await r.json().catch(() => ({}));
          if (r.ok && j.success) break;
          msg = (j.errors || []).map((e) => e.message).join('; ') || 'HTTP ' + r.status;
        } catch (e) {
          msg = e.message;
        }
        // Só a cota grátis do dia acabando ("daily free allocation of 10,000
        // neurons") para até a virada (meia-noite UTC).
        if (COTA_DO_DIA.test(msg)) {
          const amanha = new Date(); amanha.setUTCHours(24, 0, 30, 0);
          paradoAte = amanha.getTime();
          log('transcrição parada até a virada do dia (cota do Cloudflare):', msg);
          throw new Error('Whisper: ' + msg);
        }
        const passageiro = !r || r.status === 429 || r.status >= 500 || PASSAGEIRO.test(msg);
        if (!passageiro || tentativa >= 3) throw new Error('Whisper: ' + msg + (tentativa > 1 ? ` (${tentativa} tentativas)` : ''));
        log('Whisper ocupado, tentando de novo:', msg);
        await new Promise((ok) => setTimeout(ok, tentativa * 1200));
      }
      const res = j.result || {};
      const segs = res.segments || [];
      if (segs.length && segs.every((s) => (s.no_speech_prob ?? 0) > 0.6)) return '';
      const texto = String(res.text || '').replace(/\s+/g, ' ').trim();
      if (!texto || FANTASMA.test(texto)) return '';
      // O Whisper às vezes devolve a própria dica em vez do que ouviu.
      const so = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (dica && so(dica).includes(so(texto))) return '';
      return texto;
    },
    minutosHoje: () => (dia === new Date().toISOString().slice(0, 10) ? Math.round(segundosHoje / 60) : 0),
    // Cota grátis do dia acabou: até a virada, nada vira texto.
    parado: () => Date.now() < paradoAte,
  };
}

export { espera };
