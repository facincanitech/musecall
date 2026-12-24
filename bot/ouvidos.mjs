// Os serviços que transformam a fala da call em texto, em fila: o primeiro que
// estiver de pé atende, e quem ficou sem cota descansa. Só entra na fila quem
// tem chave no ambiente (veja .env.example).
//
// Cada um: { nome, descanso, ouvir(ogg, lang, { dica, nomes }) -> texto }.
// "descanso" é quanto tempo ele fica de fora quando a cota ou a chave falha.

const MIN = 60e3;
const PASSAGEIRO = /capacity|temporarily|try again|timeout|timed out|overloaded|unavailable|ECONNRESET|fetch failed/i;
const COTA = /daily free allocation|neurons|quota|insufficient|not have enough credits|out of credits/i;

export class ErroOuvido extends Error {
  // tipo: 'cota' | 'chave' | 'passageiro' | 'outro'
  constructor(tipo, msg) { super(String(msg).replace(/\s+/g, ' ').slice(0, 160)); this.tipo = tipo; }
}

// O que o erro quer dizer: a resposta decide se descansa ou se só pula esta fala.
export function tipoDoErro(status, msg = '') {
  if (status === 402 || COTA.test(msg)) return 'cota';
  if (status === 401 || status === 403) return 'chave';
  if (!status || status === 408 || status === 429 || status >= 500 || PASSAGEIRO.test(msg)) return 'passageiro';
  return 'outro';
}

async function pedir(url, op, ms = 20000) {
  let r, texto;
  try {
    r = await fetch(url, { ...op, signal: AbortSignal.timeout(ms) });
    texto = await r.text();
  } catch (e) {
    throw new ErroOuvido('passageiro', e.message);
  }
  let j = {};
  try { j = JSON.parse(texto) || {}; } catch {}
  if (!r.ok || j.success === false) {
    const msg = (Array.isArray(j.errors) ? j.errors.map((e) => e?.message).join('; ') : '') || j.err_msg || j.detail || j.message || j.error || '';
    const dito = typeof msg === 'string' ? msg : '';
    throw new ErroOuvido(tipoDoErro(r.status, dito), `HTTP ${r.status} ${dito}`);
  }
  return j;
}

const REGIAO = { pt: 'pt-BR', en: 'en-US', es: 'es-MX' };
const JSON_H = { 'Content-Type': 'application/json' };
const arquivo = (ogg) => new Blob([ogg], { type: 'audio/ogg' });

// Whisper no Workers AI. A cota grátis (10.000 neurons) parece contar as últimas
// 24 h, e não zerar à meia-noite UTC (medido em 24/12/2026): por isso o descanso
// é curto, e ele tenta de novo sozinho.
export const cloudflare = ({ conta, token }) => ({
  nome: 'Cloudflare', descanso: 10 * MIN,
  async ouvir(ogg, lang, { dica }) {
    const j = await pedir(`https://api.cloudflare.com/client/v4/accounts/${conta}/ai/run/@cf/openai/whisper-large-v3-turbo`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, ...JSON_H },
      // Sem o VAD, silêncio e barulho viravam frase ("Musique", e até a dica
      // repetida: "Falam com o Muse."). Com ele, saem vazios (testado).
      body: JSON.stringify({ audio: ogg.toString('base64'), language: lang, initial_prompt: dica, vad_filter: true, condition_on_previous_text: false }),
    }, 30000);
    const segs = j.result?.segments || [];
    if (segs.length && segs.every((s) => (s.no_speech_prob ?? 0) > 0.6)) return '';
    return j.result?.text;
  },
});

// mip_opt_out: o áudio da call não fica guardado nem treina o modelo deles.
// redact_usage: os nomes da dica não aparecem no relatório de uso.
export const deepgram = ({ chave }) => ({
  nome: 'Deepgram', descanso: 60 * MIN,
  async ouvir(ogg, lang, { nomes }) {
    const q = new URLSearchParams({ model: 'nova-3', language: lang === 'pt' ? 'pt-BR' : lang, smart_format: 'true', mip_opt_out: 'true', redact_usage: 'true' });
    for (const n of nomes) q.append('keyterm', n);
    const j = await pedir('https://api.deepgram.com/v1/listen?' + q, { method: 'POST', headers: { Authorization: 'Token ' + chave, 'Content-Type': 'audio/ogg' }, body: ogg });
    // Em ruído ele inventa ("O código o"), mas com confiança baixa: até 0,46 no
    // ruído e de 0,62 pra cima na fala, até num "sim" solto (testado).
    const a = j.results?.channels?.[0]?.alternatives?.[0];
    return (a?.confidence ?? 1) < 0.55 ? '' : a?.transcript;
  },
});

export const assemblyai = ({ chave }) => ({
  nome: 'AssemblyAI', descanso: 60 * MIN,
  async ouvir(ogg, lang, { nomes }) {
    const f = new FormData();
    f.append('config', new Blob([JSON.stringify({ language_codes: [lang], keyterms_prompt: nomes })], { type: 'application/json' }));
    f.append('audio', arquivo(ogg), 'fala.ogg');
    return (await pedir('https://sync.assemblyai.com/v1/transcribe', { method: 'POST', headers: { Authorization: chave, 'X-AAI-Model': 'universal-3-6-pro' }, body: f })).text;
  },
});

// Speechmatics e Gladia trabalham por pedido (manda, espera ficar pronto): mais
// lentos, por isso ficam no fim da fila.
export const speechmatics = ({ chave }) => ({
  nome: 'Speechmatics', descanso: 60 * MIN,
  async ouvir(ogg, lang, { nomes }) {
    const base = 'https://eu1.asr.api.speechmatics.com/v2/jobs';
    const h = { Authorization: 'Bearer ' + chave };
    const f = new FormData();
    f.append('config', JSON.stringify({ type: 'transcription', transcription_config: { language: lang, additional_vocab: nomes.map((content) => ({ content })) } }));
    f.append('data_file', arquivo(ogg), 'fala.ogg');
    const j = await pedir(base + '/?wait=20&format=txt', { method: 'POST', headers: h, body: f }, 30000);
    // Lá o áudio ficaria guardado por dias: apaga assim que o texto chega.
    if (j.id) pedir(`${base}/${j.id}?force=true`, { method: 'DELETE', headers: h }).catch(() => {});
    if (j.status !== 'done') throw new ErroOuvido('passageiro', 'não ficou pronto: ' + j.status);
    return j.transcript ?? j.txt;
  },
});

export const gladia = ({ chave, passo = 700 }) => ({
  nome: 'Gladia', descanso: 60 * MIN,
  async ouvir(ogg, lang, { nomes }) {
    const api = 'https://api.gladia.io/v2/';
    const h = { 'x-gladia-key': chave };
    const f = new FormData();
    f.append('audio', arquivo(ogg), 'fala.ogg');
    const { audio_url } = await pedir(api + 'upload', { method: 'POST', headers: h, body: f });
    const { id } = await pedir(api + 'pre-recorded', {
      method: 'POST', headers: { ...h, ...JSON_H },
      body: JSON.stringify({ audio_url, language_config: { languages: [lang] }, custom_vocabulary: nomes.length > 0, ...(nomes.length ? { custom_vocabulary_config: { vocabulary: nomes } } : {}) }),
    });
    const url = api + 'pre-recorded/' + encodeURIComponent(id);
    try {
      for (let n = 0; n < 30; n++) {
        await new Promise((ok) => setTimeout(ok, passo));
        const j = await pedir(url, { headers: h });
        if (j.status === 'done') return j.result?.transcription?.full_transcript;
        if (j.status === 'error') throw new ErroOuvido('outro', 'a transcrição deu erro');
      }
      throw new ErroOuvido('passageiro', 'demorou demais');
    } finally {
      pedir(url, { method: 'DELETE', headers: h }).catch(() => {}); // não deixa o áudio guardado lá
    }
  },
});

// Azure F0: 5 h por mês, um pedido por vez. recurso = nome do recurso no portal.
export const azure = ({ chave, recurso }) => ({
  nome: 'Azure', descanso: 60 * MIN,
  async ouvir(ogg, lang) {
    const j = await pedir(`https://${recurso}.cognitiveservices.azure.com/stt/speech/recognition/conversation/cognitiveservices/v1?language=${REGIAO[lang] || 'pt-BR'}&profanity=raw`, {
      method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': chave, 'Content-Type': 'audio/ogg; codecs=opus', Accept: 'application/json' }, body: ogg,
    });
    return j.RecognitionStatus === 'Success' ? j.DisplayText : '';
  },
});

// A fila, na ordem: primeiro o que renova todo dia, depois os créditos (do maior
// e mais rápido pro mais lento).
export function ouvidosDoAmbiente(env = process.env) {
  const v = (k) => (env[k] || '').trim();
  const fila = [];
  if (v('CLOUDFLARE_ACCOUNT_ID') && v('CLOUDFLARE_API_TOKEN')) fila.push(cloudflare({ conta: v('CLOUDFLARE_ACCOUNT_ID'), token: v('CLOUDFLARE_API_TOKEN') }));
  if (v('DEEPGRAM_API_KEY')) fila.push(deepgram({ chave: v('DEEPGRAM_API_KEY') }));
  if (v('ASSEMBLYAI_API_KEY')) fila.push(assemblyai({ chave: v('ASSEMBLYAI_API_KEY') }));
  if (v('AZURE_SPEECH_KEY') && /^[a-z0-9-]+$/i.test(v('AZURE_SPEECH_RECURSO'))) fila.push(azure({ chave: v('AZURE_SPEECH_KEY'), recurso: v('AZURE_SPEECH_RECURSO') }));
  if (v('SPEECHMATICS_API_KEY')) fila.push(speechmatics({ chave: v('SPEECHMATICS_API_KEY') }));
  if (v('GLADIA_API_KEY')) fila.push(gladia({ chave: v('GLADIA_API_KEY') }));
  return fila;
}
export const CHAVES_OUVIDO = ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'DEEPGRAM_API_KEY', 'ASSEMBLYAI_API_KEY', 'AZURE_SPEECH_KEY', 'AZURE_SPEECH_RECURSO', 'SPEECHMATICS_API_KEY', 'GLADIA_API_KEY'];

// Tenta um por um. Todos com erro passageiro: espera um pouco e tenta de novo,
// pra fala não se perder (em 24/12/2026 um "Capacity temporarily exceeded" deixou
// o Muse 7 min sem ouvir ninguém).
export function criarFila(fila, { log = () => {}, agora = Date.now, pausa = 1200, voltas = 3 } = {}) {
  const fora = new Map(); // nome -> até quando descansa
  let surdo = false, motor = '';
  const dePe = () => fila.filter((s) => (fora.get(s.nome) || 0) <= agora());
  return {
    async ouvir(ogg, lang, extra) {
      let ultimo = null;
      for (let volta = 1; volta <= voltas; volta++) {
        let passou = false;
        for (const s of dePe()) {
          try {
            const texto = await s.ouvir(ogg, lang, extra);
            if (surdo || (motor && motor !== s.nome)) log('ouvido: agora é', s.nome);
            surdo = false;
            motor = s.nome;
            return String(texto || '');
          } catch (e) {
            const tipo = e.tipo || 'outro';
            ultimo = e;
            log('ouvido:', s.nome, 'falhou |', tipo, '|', e.message);
            if (tipo === 'cota' || tipo === 'chave') fora.set(s.nome, agora() + s.descanso);
            if (tipo === 'passageiro') passou = true;
          }
        }
        if (!dePe().length) { if (!surdo) log('ouvido: ninguém na fila de pé, a transcrição parou'); surdo = true; return ''; }
        if (!passou) break; // erro do próprio áudio: insistir não muda nada
        if (volta < voltas) await new Promise((ok) => setTimeout(ok, volta * pausa));
      }
      throw ultimo;
    },
    parado: () => !dePe().length, // neste instante ninguém pode ouvir
    surdo: () => surdo, // parou e ainda não voltou a ouvir (vale durante as novas tentativas)
    motor: () => motor || fila[0]?.nome,
    nomes: () => fila.map((s) => s.nome),
  };
}
