// Ouvido: transcreve a voz de quem está neste navegador (Web Speech API).
// Falante: lê em voz alta as respostas dos Muses, cada Muse com uma voz.

const Reconhecedor = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const temStt = !!Reconhecedor;

export class Ouvido {
  constructor(lang, aoFinal, aoParcial, aoErro) {
    Object.assign(this, { lang, aoFinal, aoParcial, aoErro });
    this.quer = false;
    this.rec = null;
    this.bloqueado = false;
    this.trilha = null; // microfone da call (com cancelamento de eco)
    this.semTrilha = false; // navegador não aceitou a trilha: microfone padrão
    this.curtas = 0; // sessões seguidas que caíram em menos de 2 s
  }

  // Com trilha: transcreve o áudio da call. Sem: o microfone padrão do sistema.
  usarTrilha(trilha) {
    this.trilha = trilha || null;
    this.semTrilha = false;
    this.reiniciar();
  }

  // Recomeça a sessão (idioma ou microfone novo).
  reiniciar() {
    const r = this.rec;
    if (!r) return;
    this.rec = null;
    try { r.abort(); } catch {}
    this.aoParcial('');
    // Um respiro: o Chrome recusa começar outro enquanto o anterior ainda fecha.
    setTimeout(() => { if (this.quer && !this.rec) this.comecar(); }, 400);
  }

  // Liga ou desliga. Desligar descarta a frase pela metade (é o que queremos
  // quando um Muse começa a falar sem fone: senão a voz dele entra no texto).
  definir(ligado) {
    if (!Reconhecedor || this.bloqueado || ligado === this.quer) return;
    this.quer = ligado;
    if (ligado) return this.comecar();
    const r = this.rec;
    this.rec = null;
    try { r?.abort(); } catch {}
    this.aoParcial('');
  }

  // Trocou PT/EN/ES no topo: recomeça a transcrição no idioma novo.
  trocarLang(lang) {
    if (lang === this.lang) return;
    this.lang = lang;
    this.reiniciar();
  }

  comecar() {
    if (this.rec) return;
    const rec = new Reconhecedor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    const inicio = Date.now();
    let pendente = ''; // frase que o Chrome ainda não fechou
    rec.onresult = (e) => {
      if (this.rec !== rec) return;
      let parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const txt = r[0].transcript.trim();
        if (r.isFinal) { if (txt) this.aoFinal(txt); } else parcial += txt + ' ';
      }
      pendente = parcial.trim();
      this.aoParcial(pendente);
    };
    rec.onerror = (e) => {
      if (e.error === 'audio-capture' && usouTrilha) this.semTrilha = true;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        this.bloqueado = true;
        this.quer = false;
        this.aoErro(e.error);
      }
    };
    // O Chrome encerra o reconhecimento sozinho de tempos em tempos: religa.
    rec.onend = () => {
      if (this.rec !== rec) return; // fomos nós que desligamos (Muse falando): descarta
      this.rec = null;
      // Às vezes o Chrome encerra sem fechar a frase: o pedaço já ouvido vale.
      if (pendente) this.aoFinal(pendente);
      this.aoParcial('');
      if (!this.quer) return;
      // Religa na hora: cada instante parado é fala perdida. Só se cair logo
      // várias vezes seguidas (sem rede, erro) é que espera, pra não ficar em loop.
      this.curtas = Date.now() - inicio < 2000 ? this.curtas + 1 : 0;
      setTimeout(() => { if (this.quer && !this.rec) this.comecar(); }, this.curtas >= 3 ? 1500 : 100);
    };
    this.rec = rec;
    // Chrome/Edge 135+: transcreve a trilha da call, que já passou pelo
    // cancelamento de eco e pela supressão de ruído. O microfone cru pega a voz
    // dos outros saindo da caixa de som, e ela entrava como se fosse sua.
    // Navegador antigo ignora o argumento e usa o microfone padrão.
    const tentar = (comTrilha) => {
      try { if (comTrilha) rec.start(this.trilha); else rec.start(); return true; } catch { return false; }
    };
    let usouTrilha = !this.semTrilha && this.trilha?.readyState === 'live';
    if (tentar(usouTrilha)) return;
    if (usouTrilha && tentar(false)) { this.semTrilha = true; usouTrilha = false; return; }
    // Não começou (o anterior ainda fechando): tenta de novo, senão a
    // transcrição morria até recarregar a página.
    this.rec = null;
    setTimeout(() => { if (this.quer && !this.rec) this.comecar(); }, 1500);
  }
}

// Palavras sem acento nem pontuação, pra comparar o que a transcrição ouviu
// com o que o TTS leu.
export function palavras(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) || [];
}

// A transcrição é voz que saiu da caixa de som e voltou pelo microfone?
// Contam só palavras de 3 letras pra cima ("a", "é", "de" não). Frase de 3 ou
// mais: eco se 3/4 delas estão no que acabou de sair. Frase curta só vale com
// `curto` (a voz está lendo agora) e se todas estão lá: "Brasília, é?" logo
// depois do Muse falar "é Brasília" é a pessoa respondendo, não eco.
export function pareceEco(texto, lidas, curto = false) {
  const p = palavras(texto).filter((w) => w.length >= 3);
  if (!p.length) return false;
  const iguais = p.filter((w) => lidas.has(w)).length;
  if (p.length < 3) return curto && iguais === p.length;
  return iguais / p.length >= 0.75;
}

// "Muse" não é palavra do português: a transcrição escreve "mouse", "miuse",
// "muse"... e aí o Muse não vê que chamaram ele.
// Em inglês "muse" é palavra e a transcrição acerta; "mouse" e "music" lá são
// palavras de verdade, então só arruma a maiúscula.
export function corrigirMuse(texto, lang = 'pt') {
  const fora = '(?<![\\p{L}\\p{N}])';
  const ate = '(?![\\p{L}\\p{N}])';
  if (/^en/i.test(lang)) return texto.replace(new RegExp(fora + 'muse(s?)' + ate, 'giu'), (_, s) => 'Muse' + s);
  return texto
    .replace(new RegExp(fora + 'm(?:ou|oo|au|iu|iú|ú|u)[sz]e?(s?)' + ate, 'giu'), (_, s) => 'Muse' + s)
    .replace(new RegExp(fora + '(?:milz(?:e?s)?|music)' + ate, 'giu'), 'Muse');
}

// Vozes boas primeiro: mesma região da língua, depois as "naturais" (Edge) e do Google.
function escolherVozes(lang) {
  if (!globalThis.speechSynthesis) return [];
  const todas = speechSynthesis.getVoices();
  const norm = (l) => l.replace('_', '-').toLowerCase();
  const alvo = lang.toLowerCase();
  let lista = todas.filter((v) => norm(v.lang).startsWith(alvo.slice(0, 2)));
  if (!lista.length) lista = todas;
  const nota = (v) => (norm(v.lang) === alvo ? 2 : 0) + (/natural|online|neural|google/i.test(v.name) ? 1 : 0);
  return lista.map((v, i) => [v, i]).sort((a, b) => nota(b[0]) - nota(a[0]) || a[1] - b[1]).map(([v]) => v);
}

// Pedaços de até ~200 letras: o Chrome corta falas longas no meio.
function picar(texto) {
  const limpo = texto.replace(/[*_#`>~|]/g, ' ').replace(/\s+/g, ' ').trim();
  const frases = limpo.match(/[^.!?…]+[.!?…]*\s*/g) || [limpo];
  const out = [];
  let atual = '';
  for (const f of frases) {
    if (atual && (atual + f).length > 200) { out.push(atual.trim()); atual = ''; }
    atual += f;
    while (atual.length > 240) {
      let i = atual.lastIndexOf(' ', 200);
      if (i < 60) i = 200;
      out.push(atual.slice(0, i).trim());
      atual = atual.slice(i);
    }
  }
  if (atual.trim()) out.push(atual.trim());
  return out;
}

const TONS = [1, 1.3, 0.75, 1.5, 0.6];

export class Falante {
  // aoMudar(chave) quando um Muse começa a falar; aoMudar(null) quando a fila acaba.
  constructor(lang, aoMudar) {
    this.lang = lang;
    this.aoMudar = aoMudar;
    this.fila = [];
    this.atual = null; // segura a fala viva: o Chrome perde o onend se ela for coletada
    this.indice = new Map();
    this.vozes = escolherVozes(lang);
    globalThis.speechSynthesis?.addEventListener('voiceschanged', () => { this.vozes = escolherVozes(this.lang); });
  }

  trocarLang(lang) {
    this.lang = lang;
    this.vozes = escolherVozes(lang);
  }

  // Cada Muse ganha a próxima voz livre, na ordem em que falou pela primeira vez.
  // Acabaram as vozes? Repete com outro tom.
  voz(chave) {
    if (!this.indice.has(chave)) this.indice.set(chave, this.indice.size);
    const i = this.indice.get(chave);
    const n = this.vozes.length;
    if (!n) return { voz: null, tom: TONS[i % TONS.length] };
    return { voz: this.vozes[i % n], tom: TONS[Math.floor(i / n) % TONS.length] };
  }

  falar(chave, texto) {
    if (!globalThis.speechSynthesis) return;
    for (const pedaco of picar(texto)) this.fila.push({ chave, pedaco });
    if (!this.atual) this.proximo();
  }

  proximo() {
    clearTimeout(this.vigia);
    const item = this.fila.shift();
    if (!item) {
      this.atual = null;
      this.aoMudar(null);
      return;
    }
    const u = new SpeechSynthesisUtterance(item.pedaco);
    const { voz, tom } = this.voz(item.chave);
    u.lang = voz ? voz.lang : this.lang;
    if (voz) u.voice = voz;
    u.pitch = tom;
    u.rate = 1.05;
    let feito = false;
    const fim = () => { if (!feito) { feito = true; this.proximo(); } };
    u.onend = fim;
    u.onerror = fim;
    this.atual = u;
    this.aoMudar(item.chave);
    speechSynthesis.speak(u);
    // Às vezes o navegador nunca avisa que terminou: não deixa a fila travar.
    this.vigia = setTimeout(() => { speechSynthesis.cancel(); fim(); }, 8000 + item.pedaco.length * 120);
  }
}
