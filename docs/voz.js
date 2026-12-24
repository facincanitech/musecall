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
    this.curtas = 0; // sessões seguidas que caíram em menos de 2 s
    this.falhasServico = 0; // "service-not-allowed" seguidos
    this.estado = 'pausada'; // ouvindo, religando, pausada, bloqueada
    this.aoEstado = () => {};
    this.ultimoSinal = Date.now(); // último evento do reconhecimento
    // Vigia: às vezes o Chrome para de mandar qualquer coisa sem encerrar a
    // sessão, ou um religamento se perde. Sem isso a transcrição morria calada.
    const v = setInterval(() => this.vigiar(), 5000);
    v?.unref?.(); // no Node (testes) não segura o processo
  }

  mudarEstado(e) {
    if (e === this.estado) return;
    this.estado = e;
    this.aoEstado(e);
  }

  vigiar() {
    if (!this.quer || this.bloqueado) return;
    const parado = Date.now() - this.ultimoSinal;
    if (!this.rec && parado > 8000) this.comecar(); // religamento perdido
    else if (this.rec && parado > 25000) this.reiniciar(); // sessão muda (travada)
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
    this.mudarEstado('pausada');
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
    this.ultimoSinal = inicio;
    this.mudarEstado('religando');
    let pendente = ''; // frase que o Chrome ainda não fechou
    let esperaExtra = 0;
    const sinal = () => { if (this.rec === rec) this.ultimoSinal = Date.now(); };
    rec.onstart = rec.onaudiostart = () => { sinal(); if (this.rec === rec) this.mudarEstado('ouvindo'); };
    rec.onsoundstart = rec.onspeechstart = sinal;
    rec.onresult = (e) => {
      if (this.rec !== rec) return;
      sinal();
      this.falhasServico = 0;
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
      sinal();
      // "service-not-allowed" às vezes é passageiro (serviço de voz ocupado):
      // tenta de novo com calma, e só desiste depois de 5 seguidos.
      if (e.error === 'service-not-allowed' && ++this.falhasServico < 5) { esperaExtra = 5000; return; }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        this.bloqueado = true;
        this.quer = false;
        this.mudarEstado('bloqueada');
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
      if (!this.quer) return this.mudarEstado(this.bloqueado ? 'bloqueada' : 'pausada');
      this.mudarEstado('religando');
      // Religa na hora: cada instante parado é fala perdida. Só se cair logo
      // várias vezes seguidas (sem rede, erro) é que espera, pra não ficar em loop.
      this.curtas = Date.now() - inicio < 2000 ? this.curtas + 1 : 0;
      setTimeout(() => { if (this.quer && !this.rec) this.comecar(); }, esperaExtra || (this.curtas >= 3 ? 1500 : 100));
    };
    this.rec = rec;
    // Usa o microfone padrão do sistema. Passar a trilha da call (Chrome 135+,
    // com cancelamento de eco) foi testado ao vivo em 23/12/2026: a transcrição
    // não pegava ninguém. O eco é filtrado por texto (pareceEco).
    try {
      rec.start();
      return;
    } catch {}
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

// Nome de Muse que a transcrição escreve errado ("Muserfolis", "Muse Folis"
// por "Musérfoles"): junta até 3 palavras seguidas (só separadas por espaço ou
// hífen) e troca pelo nome certo se ficar perto o bastante. Só nomes de 6 letras
// pra cima e com a mesma primeira letra: nome curto parece palavra comum demais.
export function corrigirNomes(texto, nomes) {
  const junto = (s) => palavras(s).join('');
  const alvos = [...new Set(nomes || [])]
    .map((nome) => ({ nome, n: junto(nome) }))
    .filter((x) => x.n.length >= 6 && x.n !== 'muse')
    .map((x) => ({ ...x, tol: Math.floor(x.n.length / 4) }));
  if (!texto || !alvos.length) return texto;
  const ws = [...texto.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ i: m.index, f: m.index + m[0].length, w: m[0] }));
  const trocas = [];
  for (let i = 0; i < ws.length; i++) {
    let melhor = null;
    for (let k = 1; k <= 3 && i + k <= ws.length; k++) {
      if (k > 1 && !/^[\s-]*$/.test(texto.slice(ws[i + k - 2].f, ws[i + k - 1].i))) break;
      const n = junto(texto.slice(ws[i].i, ws[i + k - 1].f));
      for (const a of alvos) {
        if (n[0] !== a.n[0] || Math.abs(n.length - a.n.length) > a.tol) continue;
        const d = distancia(n, a.n);
        if (d <= a.tol && (!melhor || d < melhor.d)) melhor = { d, k, nome: a.nome };
      }
    }
    if (melhor) {
      trocas.push([ws[i].i, ws[i + melhor.k - 1].f, melhor.nome]);
      i += melhor.k - 1;
    }
  }
  for (const [i, f, nome] of trocas.reverse()) texto = texto.slice(0, i) + nome + texto.slice(f);
  return texto;
}

// Quantas letras trocar, pôr ou tirar pra ir de a até b (Levenshtein).
function distancia(a, b) {
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = cur;
  }
  return ant[b.length];
}

// Palavra de Discord que a voz em português lê errado: "role" (cargo) sai
// "róli". Só pra voz: na tela continua como foi escrito.
export function pronuncia(texto, lang = 'pt') {
  const l = String(lang).slice(0, 2).toLowerCase();
  if (l !== 'pt' && l !== 'es') return texto;
  return texto.replace(/(?<![\p{L}\p{N}])roles?(?![\p{L}\p{N}])/giu, (w) => {
    const plural = w.length > 4;
    return l === 'pt' ? (plural ? 'rôls' : 'rôl') : (plural ? 'roles' : 'rol');
  });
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
    for (const pedaco of picar(pronuncia(texto, this.lang))) this.fila.push({ chave, pedaco });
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
