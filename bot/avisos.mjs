// Avisos de que o Muse captou a fala. A IA não ouve a call: ela lê a página de
// tempos em tempos, e pode até parar de ler. Quem falou fica sabendo:
//   👂 e um "plim": a fala chegou na página do Muse, marcada como pra ele;
//   ✍️ e um "tic-tic": ele começou a escrever a resposta;
//   aviso falado: passou 1 min e meio e ele não respondeu (a IA pode ter parado).
// Aqui não entra Discord nem áudio de verdade: tocar, reagir e avisar vêm de fora.

export const ESPERA_RESPOSTA = 90 * 1000;
const PAUSA_SOM = 2000; // no máximo um som a cada 2 s
const MAX_LINHAS = 40;

// WAV curto (48 kHz, mono): notas = [frequência, início, duração], em segundos.
function wav(notas, volume) {
  const taxa = 48000;
  const n = Math.round(taxa * (Math.max(...notas.map(([, a, d]) => a + d)) + 0.05));
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(taxa, 24); b.writeUInt32LE(taxa * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (const [f, a, d] of notas) {
      const x = i / taxa - a;
      if (x < 0 || x > d) continue;
      // Entra em 5 ms e some aos poucos: sem estalo.
      v += Math.sin(2 * Math.PI * f * x) * Math.min(1, x / 0.005, (d - x) / 0.01) * Math.exp(-4 * x / d);
    }
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * volume)) * 32767), 44 + i * 2);
  }
  return b;
}

export const SONS = {
  captou: wav([[1046.5, 0, 0.3], [1568, 0, 0.3]], 0.12),
  escreve: wav([[784, 0, 0.1], [1046.5, 0.13, 0.14]], 0.14),
};

export const TEXTOS_AVISOS = {
  pt: {
    parado: (muse, dono) => `${muse} recebeu a mensagem, mas não respondeu até agora. Ele pode ter parado de ler a call. ${dono || 'Quem trouxe ele'}, manda ele voltar pra call no aplicativo.`,
    surdo: 'Atenção: acabou a minha cota de ouvir. Por enquanto, os Muses só leem o que for escrito no chat. Eu volto a ouvir sozinho assim que liberar.',
    opSons: 'Sons e aviso na call: quando o Muse recebe a fala, começa a responder ou demora.',
    escolha: { ligar: 'Ligar', desligar: 'Desligar' },
    mudou: { ligar: '🔔 Sons e aviso de demora **ligados** na call.', desligar: '🔕 Sons e aviso de demora **desligados** na call. As marcas 👂 e ✍️ continuam no canal da transcrição.' },
  },
  en: {
    parado: (muse, dono) => `${muse} got the message but hasn’t answered yet. It may have stopped reading the call. ${dono || 'Whoever brought it'}, tell it to come back to the call in its app.`,
    surdo: 'Heads up: I’m out of listening quota. For now, the Muses only read what is written in the chat. I’ll start listening again on my own as soon as it frees up.',
    opSons: 'Sounds and alert in the call: when the Muse gets a line, starts replying or takes too long.',
    escolha: { ligar: 'Turn on', desligar: 'Turn off' },
    mudou: { ligar: '🔔 Sounds and delay alert are **on** in the call.', desligar: '🔕 Sounds and delay alert are **off** in the call. The 👂 and ✍️ marks stay in the transcript channel.' },
  },
  es: {
    parado: (muse, dono) => `${muse} recibió el mensaje, pero todavía no respondió. Puede haber dejado de leer la llamada. ${dono || 'Quien lo trajo'}, dile que vuelva a la llamada en su aplicación.`,
    surdo: 'Atención: se acabó mi cuota de escuchar. Por ahora, los Muses solo leen lo que se escribe en el chat. Vuelvo a escuchar solo en cuanto se libere.',
    opSons: 'Sonidos y aviso en la llamada: cuando el Muse recibe la frase, empieza a responder o tarda.',
    escolha: { ligar: 'Activar', desligar: 'Desactivar' },
    mudou: { ligar: '🔔 Sonidos y aviso de demora **activados** en la llamada.', desligar: '🔕 Sonidos y aviso de demora **desactivados** en la llamada. Las marcas 👂 y ✍️ siguen en el canal de la transcripción.' },
  },
};
export const tAvisos = (lang) => TEXTOS_AVISOS[lang] || TEXTOS_AVISOS.en;

// Um por call. tocar(som): só toca se o bot estiver calado, e devolve se tocou.
// reagir(msg, emoji). parado(par): avisa na call. ligado(): sons e aviso.
export function criarAvisos({ tocar, reagir, parado, ligado = () => true, espera = ESPERA_RESPOSTA }) {
  const linhas = new Map(); // id da fala -> { msg, marcas }
  const esperas = new Map(); // Muse -> { timer, avisado }
  let ultimoSom = 0;
  const chave = (nome, dono) => `${nome}|${dono}`.toLowerCase();

  const linha = (id) => {
    if (!linhas.has(id)) linhas.set(id, { msg: null, marcas: new Set() });
    while (linhas.size > MAX_LINHAS) linhas.delete(linhas.keys().next().value);
    return linhas.get(id);
  };
  function marcar(id, emoji) {
    const l = linha(id);
    if (l.marcas.has(emoji)) return;
    l.marcas.add(emoji);
    if (l.msg) reagir(l.msg, emoji);
  }
  function som(qual) {
    if (!ligado() || Date.now() - ultimoSom < PAUSA_SOM) return;
    if (tocar(SONS[qual])) ultimoSom = Date.now();
  }
  function esperar(par) {
    const k = chave(par.nome, par.dono);
    const e = esperas.get(k);
    if (e) return; // já contando, ou já avisou: não repete até ele responder
    const novo = { timer: null, avisado: false };
    novo.timer = setTimeout(() => { novo.avisado = true; if (ligado()) parado(par); }, espera);
    novo.timer.unref?.();
    esperas.set(k, novo);
  }

  return {
    // A linha já está no Discord. A página pode ter marcado antes de ela chegar lá.
    lembrar(id, msg) {
      const l = linha(id);
      l.msg = msg;
      for (const e of l.marcas) reagir(msg, e);
    },
    captou(par, id) { marcar(id, '👂'); som('captou'); esperar(par); },
    // Só quando responde a alguém: escrever sem ninguém ter chamado não avisa.
    escreve(par) {
      if (!par.pede.length) return;
      marcar(par.pede.at(-1), '✍️');
      som('escreve');
      this.ativo(par.nome, par.dono);
      esperar(par);
    },
    // Respondeu, mandou comando ou saiu: está vivo, para de contar.
    ativo(nome, dono) {
      const k = chave(nome, dono);
      clearTimeout(esperas.get(k)?.timer);
      esperas.delete(k);
    },
    fechar() { for (const e of esperas.values()) clearTimeout(e.timer); esperas.clear(); linhas.clear(); },
  };
}
