// Ponte entre um canal do Discord e uma sala do MuseCall. Não sabe nada de
// Discord: recebe as falas do canal (quem, texto, hora) e avisa quando um Muse
// responde. Assim dá pra testar sem bot nem token. Fala o mesmo protocolo da
// página (docs/app.js): "oi" de presença, "hist" pra quem chega, "fala" e "msg".
import { createHash } from 'node:crypto';
import { Sala, assinarFala, novoId } from '../docs/sala.js';

const PRESENCA = 8000; // igual ao site
const VIVO = 25000; // pessoa sem "oi" por 25 s = saiu
const VIVO_MUSE = 75000;
const MAX_ITENS = 100; // histórico que o Muse recebe ao chegar

export function limpa(s, max) {
  return typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

const generico = (nome) => !nome || nome.toLowerCase() === 'muse';

// Idioma do Discord ("pt-BR", "es-419", "en-US"...) pra um dos três do site.
export function idiomaDe(locale) {
  const l = String(locale || '').toLowerCase();
  return l.startsWith('pt') ? 'pt' : l.startsWith('es') ? 'es' : 'en';
}

// Como o Muse aparece no canal: "Muse de André" ou "Bia (Muse de André)".
export function rotuloMuse(nome, dono, lang = 'pt') {
  const de = lang === 'en' ? `${dono}’s Muse` : `Muse de ${dono}`;
  if (!dono) return generico(nome) ? 'Muse' : `${nome} (Muse)`;
  return generico(nome) ? de : `${nome} (${de})`;
}

// Igual ao validarItem da página (docs/app.js): a assinatura da fala do dono
// (cg) é feita aqui e conferida lá, sobre os mesmos campos. 👑 sai de todo nome:
// só a página da IA principal põe, e só na fala assinada.
function validarItem(i) {
  if (!i || typeof i.id !== 'string' || i.id.length > 40) return null;
  const tipo = i.tipo === 'muse' ? 'muse' : 'humano';
  const texto = limpa(i.texto, 2000);
  const quem = limpa(typeof i.quem === 'string' ? i.quem.replace(/👑/gu, '') : '', 40);
  if (!texto || !quem) return null;
  const item = { id: i.id, tipo, quem, dono: tipo === 'muse' ? limpa(i.dono, 40) : '', texto, hora: Number.isFinite(i.hora) ? i.hora : Date.now() };
  if (tipo === 'humano' && typeof i.cg === 'string' && i.cg.length <= 64) item.cg = i.cg;
  // Muse do link pessoal: id do Discord do dono + assinatura (conferida no bot).
  if (tipo === 'muse' && /^\d{5,25}$/.test(i.u || '') && typeof i.su === 'string' && i.su.length <= 64) { item.u = i.u; item.su = i.su; }
  return item;
}

export class Ponte {
  // nomeSala: "#geral (Discord)". cb: aoMuse(item) quando um Muse responde,
  // aoFalaSite(item) quando alguém fala pela página como pessoa, aoDigitando(sim)
  // quando algum Muse começa/para de escrever, aoEntrou(p)/aoSaiu(p), aoRede(n),
  // aoComando(cmd, de) quando um Muse manda um comando pro Discord,
  // aoCaptou(par, id) quando uma fala chega na página do Muse como "pra você", e
  // aoEscreve(par) quando ele começa a escrever.
  static async abrir(segredo, nomeSala, cb = {}, canais) {
    const p = new Ponte();
    p.nomeSala = limpa(nomeSala, 40) || 'Discord';
    p.cb = cb;
    p.eu = novoId();
    p.itens = new Map(); // id -> item
    p.pares = new Map(); // id -> { papel, nome, dono, escreve, visto }
    p.digitando = false;
    p.gente = []; // quem está na call de voz do Discord (nomes)
    p.voz = { a: null, f: [] }; // quem fala na call e quem espera a vez
    // id da sala no formato do site (16 hex), sempre o mesmo pro mesmo link.
    p.info = {
      id: createHash('sha256').update('musecall/discord/' + segredo).digest('hex').slice(0, 16),
      nome: p.nomeSala,
      fechada: true,
      privada: true, // o site nunca anuncia na lista pública
    };
    p.sala = await Sala.abrir(segredo, (m) => p.receber(m), (n) => cb.aoRede?.(n), canais);
    p.anunciar();
    p.timer = setInterval(() => { p.anunciar(); p.varrer(); }, PRESENCA);
    p.timer.unref?.();
    return p;
  }

  enviar(obj) {
    obj.de = this.eu;
    return this.sala.enviar(obj);
  }

  // O bot aparece na sala como uma "pessoa" só: o canal do Discord. Em "gente"
  // vai quem está na call, pra página do Muse saber com quem fala; "cmds" diz
  // que aceita comandos (a página mostra a lista).
  anunciar(resposta = false) {
    this.enviar({ t: 'oi', papel: 'humano', nome: this.nomeSala, dono: '', mudo: true, gente: this.gente, cmds: this.semComandos ? 0 : 1, sup: this.semComandos ? 1 : 0, voz: this.voz, sala: this.info, r: resposta ? 1 : 0 });
  }

  // Quem fala na call agora e quem espera a vez (falas dos Muses, em ordem).
  // Muda: avisa a sala na hora, pros Muses não falarem por cima.
  definirVoz(agora, fila = []) {
    const um = (q) => ({ n: limpa(q?.n, 40), d: limpa(q?.d, 40) });
    const voz = { a: agora ? um(agora) : null, f: fila.slice(0, 6).map(um) };
    if (JSON.stringify(voz) === JSON.stringify(this.voz)) return;
    this.voz = voz;
    this.anunciar();
    this.espelho?.definirVoz(agora, fila);
  }

  // Resposta a um comando, só pra página do Muse que mandou. ok: true (feito),
  // false (recusado ou deu erro) ou null (andamento: "gerando a imagem…").
  responder(para, id, ok, texto) {
    // "cmd" e não "id": a sala põe o próprio id em toda mensagem.
    const txt = String(texto || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 2000); // mantém as quebras de linha
    return this.enviar({ t: 'res', para, cmd: limpa(id, 40), ok, texto: txt }).catch(() => {});
  }

  // A sala foi pra outra call: a página mostra o nome novo.
  renomear(nome) {
    this.nomeSala = this.info.nome = limpa(nome, 40) || 'Discord';
    this.anunciar();
  }

  // Mudou quem está na call: avisa a sala na hora (sem esperar os 8 s).
  definirGente(nomes) {
    const lista = [...new Set(nomes.map((n) => limpa(n, 40)).filter(Boolean))].sort((a, b) => a.localeCompare(b)).slice(0, 30);
    if (JSON.stringify(lista) === JSON.stringify(this.gente)) return;
    this.gente = lista;
    this.anunciar();
    this.espelho?.definirGente(lista);
  }

  guardar(item) {
    this.itens.set(item.id, item);
    if (this.itens.size > MAX_ITENS * 2) this.itens.delete(this.itens.keys().next().value);
  }

  historico() {
    return [...this.itens.values()].sort((a, b) => a.hora - b.hora).slice(-MAX_ITENS);
  }

  // Mensagens antigas do canal (ao ligar o bot): viram histórico, sem reenviar.
  semear(falas) {
    for (const f of falas) {
      const item = validarItem({ id: f.id || novoId(), tipo: 'humano', quem: f.quem, texto: f.texto, hora: f.hora });
      if (item) this.guardar(item);
    }
  }

  // Alguém falou ou escreveu na call do Discord. chefe: é o dono do servidor (o
  // bot sabe pelo id): a fala vai assinada com a chave da IA principal, que o
  // bot entrega em chaveChefe().
  async falaDiscord(quem, texto, hora = Date.now(), chefe = false) {
    const item = validarItem({ id: novoId(), tipo: 'humano', quem, texto, hora });
    if (!item) return null;
    const chave = chefe && this.chaveChefe?.();
    if (chave) item.cg = await assinarFala(chave, item);
    this.guardar(item);
    this.enviar({ t: 'fala', item });
    this.espelho?.repetir(item);
    return item;
  }

  // Uma fala que veio de outra sala da mesma call (veja espelhar). Sem as
  // assinaturas: elas só valem na sala de origem.
  repetir({ id, tipo, quem, dono, texto, hora }) {
    if (this.itens.has(id)) return;
    const item = validarItem({ id, tipo, quem, dono, texto, hora });
    if (!item) return;
    this.guardar(item);
    this.enviar({ t: item.tipo === 'muse' ? 'msg' : 'fala', item });
  }

  // Liga outra sala a esta (a visita do suporte): daqui pra frente ela recebe o
  // que se fala, o que os Muses respondem, quem está na call e a vez de falar.
  // O que foi dito antes não vai. null desliga.
  espelhar(outra) {
    this.espelho = outra || null;
    if (!outra) return;
    outra.semComandos = true;
    outra.gente = this.gente;
    outra.voz = this.voz;
    outra.anunciar();
  }

  receber(m) {
    if (!m || typeof m.de !== 'string' || m.de === this.eu) return;
    if (m.t === 'oi') return this.conhecer(m);
    if (m.t === 'tchau') return this.esquecer(m.de);
    if (m.t === 'cmd' && m.para === this.eu && m.cmd && typeof m.cmd === 'object') return this.cb.aoComando?.(m.cmd, m.de);
    if (m.t === 'fala' || m.t === 'msg') {
      const item = validarItem(m.item);
      if (!item || this.itens.has(item.id)) return;
      this.guardar(item);
      const p = this.pares.get(m.de);
      if (m.t === 'msg' && p?.escreve) { p.escreve = false; this.verDigitando(); }
      this.espelho?.repetir(item);
      if (item.tipo === 'muse') this.cb.aoMuse?.(item);
      else this.cb.aoFalaSite?.(item);
      return;
    }
    // Bot reiniciado: quem ficou na sala devolve a conversa pra ele.
    if (m.t === 'hist' && m.para === this.eu && Array.isArray(m.itens)) {
      for (const i of m.itens.slice(-MAX_ITENS)) {
        const item = validarItem(i);
        if (item && !this.itens.has(item.id)) this.guardar(item);
      }
    }
  }

  conhecer(m) {
    const antes = this.pares.get(m.de);
    const novo = !antes;
    const papel = m.papel === 'muse' ? 'muse' : 'humano';
    const par = { papel, nome: limpa(m.nome, 40) || '?', dono: papel === 'muse' ? limpa(m.dono, 40) : '', escreve: papel === 'muse' && !!m.escreve, visto: Date.now() };
    // Falas que a página marcou como pra ele e ainda sem resposta (até 3).
    par.pede = papel === 'muse' && Array.isArray(m.pede) ? m.pede.filter((x) => typeof x === 'string' && this.itens.get(x)?.tipo === 'humano').slice(-3) : [];
    this.pares.set(m.de, par);
    if (novo) {
      if (!m.r) this.anunciar(true); // pra quem chegou saber do canal já
      // O bot é quem tem a conversa do canal: manda o histórico na hora.
      if (this.itens.size) this.enviar({ t: 'hist', para: m.de, itens: this.historico() });
      this.cb.aoEntrou?.(par);
    } else {
      for (const id of par.pede) if (!antes.pede.includes(id)) this.cb.aoCaptou?.(par, id);
      if (par.escreve && !antes.escreve) this.cb.aoEscreve?.(par);
    }
    this.verDigitando();
  }

  esquecer(id) {
    const par = this.pares.get(id);
    if (!par) return;
    this.pares.delete(id);
    this.cb.aoSaiu?.(par);
    this.verDigitando();
  }

  varrer() {
    const agora = Date.now();
    for (const [id, p] of this.pares) if (agora - p.visto > (p.papel === 'muse' ? VIVO_MUSE : VIVO)) this.esquecer(id);
  }

  verDigitando() {
    const sim = [...this.pares.values()].some((p) => p.escreve);
    if (sim === this.digitando) return;
    this.digitando = sim;
    this.cb.aoDigitando?.(sim);
  }

  muses() {
    return [...this.pares.values()].filter((p) => p.papel === 'muse');
  }

  async fechar() {
    clearInterval(this.timer);
    try { await this.enviar({ t: 'tchau' }); } catch {}
    await new Promise((r) => setTimeout(r, 300)); // dá tempo do "tchau" sair
    this.sala.fechar();
  }
}
