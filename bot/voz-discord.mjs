// Voz do bot na call do Discord: fala (texto -> MP3) e ouvido (Opus da call -> texto).
// Fala: cada Muse com a sua voz da Fish Audio (modelo grátis, com FISH_API_KEY);
// o próprio bot e a reserva usam a do Edge e, se ela falhar, a do Google
// Tradutor. Essas duas não são oficiais e às vezes bloqueiam: uma segura a outra.
// Ouvido: a fila de serviços do ouvidos.mjs (Whisper do Cloudflare primeiro).
import { spawn } from 'node:child_process';
import { PassThrough } from 'node:stream';
import ffmpeg from 'ffmpeg-static';
import edge from 'msedge-tts';
import { pronuncia } from '../docs/voz.js';
import { criarFila } from './ouvidos.mjs';

const { MsEdgeTTS, OUTPUT_FORMAT } = edge;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function comTempo(promessa, ms, nome) {
  let t;
  return Promise.race([promessa, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(nome + ': demorou')), ms); })])
    .finally(() => clearTimeout(t));
}

// ---------- Fala ----------

// Muse é masculino: voz masculina nos três idiomas (a feminina é a reserva de
// quem escolheu uma voz feminina da Fish). A primeira é a do próprio bot. Cada
// Muse da call tem uma reserva diferente (reservaDaCall, no vozes.mjs). Todas
// provadas falando o idioma em 25/12/2026: as "Multilingual" alemã, francesa e
// italiana não servem, leem português com a pronúncia delas.
export const VOZ_EDGE = {
  pt: {
    m: ['pt-BR-AntonioNeural', 'en-US-AndrewMultilingualNeural', 'en-US-BrianMultilingualNeural', 'pt-PT-DuarteNeural'],
    f: ['pt-BR-FranciscaNeural', 'pt-BR-ThalitaMultilingualNeural', 'en-US-AvaMultilingualNeural', 'en-US-EmmaMultilingualNeural'],
  },
  en: { m: ['en-US-AndrewNeural', 'en-US-GuyNeural', 'en-US-EricNeural', 'en-US-BrianNeural'], f: ['en-US-AvaNeural', 'en-US-JennyNeural', 'en-US-EmmaNeural'] },
  es: { m: ['es-MX-JorgeNeural', 'es-ES-AlvaroNeural', 'es-US-AlonsoNeural'], f: ['es-MX-DaliaNeural', 'es-US-PalomaNeural'] },
};
// Mais Muses que vozes: repete a lista, mais grave e depois mais aguda.
const TONS = [null, '-25Hz', '+25Hz'];
export function vozEdge(lang, g, n = 0) {
  const lista = (VOZ_EDGE[lang] || VOZ_EDGE.pt)[g === 'f' ? 'f' : 'm'];
  return { nome: lista[n % lista.length], tom: TONS[Math.floor(n / lista.length) % TONS.length] };
}
const LANG_GOOGLE = { pt: 'pt-BR', en: 'en', es: 'es' };
let edgeForaAte = 0; // o Edge falhou: fica de lado um tempo, pra não atrasar cada fala

const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

async function falaEdge(texto, { nome, tom }) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(nome, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(xml(texto), tom ? { pitch: tom } : undefined);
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
// n: qual das vozes do Edge (a reserva de cada Muse).
export async function sintetizar(texto, lang, log = () => {}, g = 'm', n = 0) {
  texto = pronuncia(texto, lang);
  if (Date.now() > edgeForaAte) {
    try {
      // Conexão derrubada é comum e volta na hora: tenta de novo e, por último, com
      // a voz de sempre (se foi a do Muse que saiu do ar).
      return await comTempo(falaEdge(texto, vozEdge(lang, g, n))
        .catch(() => falaEdge(texto, vozEdge(lang, g, n)))
        .catch(() => falaEdge(texto, vozEdge(lang, g))), 12000, 'Edge');
    } catch (e) {
      edgeForaAte = Date.now() + 10 * 60 * 1000;
      log('voz do Edge falhou, usando a do Google por 10 min:', e.message);
    }
  }
  return comTempo(falaGoogle(texto, lang), 20000, 'Google');
}

// ---------- Voz dos Muses (Fish Audio) ----------
// Modelo grátis ("s3-pro-free", uso justo, sem cota escrita). O áudio vem aos
// pedaços: começa a tocar no primeiro, sem esperar a fala inteira. Ela
// leva de 4 a 8 s pra começar, e às vezes mais: com 8 s de limite e 2 min de
// castigo, quase metade das falas saía na voz errada (medido em 24/12/2026).
// Agora espera até 14 s, com a do Edge (do mesmo gênero) já pronta desde os 8 s,
// e só descansa se recusar ou demorar duas vezes seguidas.
// Falhou: aquele Muse fica na reserva por 10 min (fica), senão ele vai e volta
// de voz a cada fala. Os outros seguem na Fish.
const TEMPO_FISH = { reserva: 8000, limite: 14000, fica: 10 * 60e3 };
const naReserva = new Map(); // id da voz -> até quando
// Lida na hora: no PC, o .env só carrega depois dos imports.
const chaveFish = () => (process.env.FISH_API_KEY || '').trim();
let fishForaAte = 0, demoras = 0;
export const temFish = () => !!chaveFish();

class ErroFish extends Error {
  constructor(status, msg) { super('Fish: HTTP ' + status + (msg ? ' ' + msg : '')); this.status = status; }
}

async function falaFish(texto, ref, espera) {
  const parar = new AbortController();
  const limite = setTimeout(() => parar.abort(), espera); // até o primeiro pedaço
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
    // Baixa sem esperar quem toca: a fala preparada antes da hora fica na memória
    // (uns 100 KB) até chegar a vez dela.
    const saida = new PassThrough({ highWaterMark: 8 * 1024 * 1024 });
    saida.write(Buffer.from(primeiro.value));
    (async () => {
      try {
        for (;;) {
          const { done, value } = await leitor.read();
          if (done) break;
          saida.write(Buffer.from(value));
        }
      } catch {
        // caiu no meio: toca o que chegou
      } finally {
        clearTimeout(fim);
        saida.end();
      }
    })();
    return saida;
  } finally {
    clearTimeout(limite);
  }
}

// Quanto tempo a Fish fica de lado depois de um erro.
function descansoFish(e) {
  if (e.status === 401 || e.status === 403) return 6 * 3600e3; // chave errada
  if (e.status === 402) return 30 * 60e3; // sem crédito ou passou do uso justo
  if (e.status === 429) return 20e3; // muitas falas ao mesmo tempo
  return ++demoras >= 2 ? 60e3 : 0; // demorou, caiu, 5xx
}

// Texto -> áudio pra tocar na call. voz: a do Muse (vozes.mjs); sem ela (o
// próprio bot) ou sem a Fish, é a voz do Edge. Devolve { audio, motor }.
export async function audioPraFalar(texto, lang, voz, log = () => {}, tempo = TEMPO_FISH) {
  let reserva = null; // a fala no Edge, adiantada quando a Fish demora
  const adiantar = () => { reserva ||= sintetizar(texto, lang, log, voz?.g, voz?.reserva); reserva.catch(() => {}); return reserva; };
  if (voz?.ref && chaveFish() && Date.now() >= fishForaAte && Date.now() >= (naReserva.get(voz.id) || 0)) {
    const t = setTimeout(adiantar, tempo.reserva);
    try {
      const audio = await falaFish(pronuncia(texto, lang), voz.ref, tempo.limite);
      demoras = 0;
      return { audio, motor: 'Fish ' + voz.id };
    } catch (e) {
      const descanso = descansoFish(e);
      fishForaAte = Date.now() + descanso;
      naReserva.set(voz.id, Date.now() + (tempo.fica || 0));
      log('voz da Fish falhou, esta fala sai no Edge | descanso', Math.round(descanso / 1000), 's |', e.name === 'AbortError' ? 'Fish: demorou' : e.message);
    } finally {
      clearTimeout(t);
    }
  }
  const audio = await adiantar();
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

// servicos: a fila (veja ouvidos.mjs). Sem nenhum, o bot só fala.
export function criarOuvido({ servicos = [], log = () => {}, ...op }) {
  if (!servicos.length) return null;
  const fila = criarFila(servicos, { log, ...op });
  let segundosHoje = 0, dia = new Date().toISOString().slice(0, 10);

  return {
    // pacotes: Opus da call (48 kHz, estéreo). dica: frase com os nomes que podem
    // aparecer. nomes: os dos Muses, pra quem aceita lista de palavras.
    async transcrever(pacotes, lang, dica, nomes = []) {
      if (fila.parado()) return '';
      // Vai o Ogg/Opus direto (todos aceitam): 4x menor que WAV e sem gastar
      // a CPU fraca do Render com o FFmpeg. Com 0,5 s de silêncio antes: o VAD do
      // Whisper às vezes cortava o "Muse" do começo da frase (testado).
      const ogg = oggOpus([...Array(25).fill(SILENCIO), ...pacotes]);
      const hoje = new Date().toISOString().slice(0, 10);
      if (hoje !== dia) { log('transcrição: ontem foram', Math.round(segundosHoje / 60), 'min'); dia = hoje; segundosHoje = 0; }
      segundosHoje += pacotes.length * 0.02;
      const texto = (await fila.ouvir(ogg, lang, { dica, nomes: [...new Set(['Muse', ...nomes])] })).replace(/\s+/g, ' ').trim();
      if (!texto || FANTASMA.test(texto)) return '';
      // O Whisper às vezes devolve a própria dica em vez do que ouviu.
      const so = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (dica && fila.motor() === 'Cloudflare' && so(dica).includes(so(texto))) return '';
      return texto;
    },
    minutosHoje: () => (dia === new Date().toISOString().slice(0, 10) ? Math.round(segundosHoje / 60) : 0),
    parado: fila.parado,
    surdo: fila.surdo,
    motor: fila.motor,
    nomes: fila.nomes,
  };
}

export { espera };
