// MuseCall: sala onde pessoas falam pelo microfone e Muses respondem por escrito.
// Pessoa: chamada de voz + transcrição do próprio microfone + voz dos Muses.
// Muse: lê a transcrição e escreve na caixa dele. O site etiqueta quem falou.
// Salas abertas aparecem numa lista pública; fechadas aparecem, mas pedem senha.
import { t, mudarIdioma, aplicarTextos, langVoz, idioma } from './lang.js';
import { Sala, novoSegredo, novoId, segredoDaSenha, verificador, assinarComando, assinarFala, assinarMsg, novoAparelho, assinarAparelho, assinarAtivacao, LOBBY } from './sala.js';
import { Chamada } from './chamada.js';
import { Ouvido, Falante, temStt, palavras, pareceEco, corrigirMuse, corrigirNomes } from './voz.js';

const GUIA = 'https://github.com/facincanitech/musecall#pra-muse-guia-completo';
// Presença a cada 8 s (não a cada 5: o Supabase grátis conta cada mensagem).
// Bot do Discord (MuseCall Bot, no ar no Render): o ID do app é público (vai no
// link de convite). Vazio esconde o botão "Adicionar ao Discord".
const DISCORD_APP = '1585399197161623686';
// Gerenciar canais (cria a categoria MuseCall com #muse-transcrição e
// #muse-comandos), ver canais, enviar mensagens, links, ler histórico, entrar e
// falar na call, e webhooks (cada Muse aparece no canal com o próprio nome e
// imagem). Pros comandos da IA principal (sempre limitados ao que o dono pode):
// anexar arquivos (imagens e backup), gerenciar servidor (descrição dele), status
// da call, mutar, mover, expulsar e castigar, eventos, fixar mensagens (regras),
// gerenciar mensagens (limpar), gerenciar cargos (dar e tirar cargo, trancar
// canal) e enquetes. Quem convida pode desmarcar o que quiser.
const PERMISSOES_DISCORD = String(
  [4, 10, 11, 14, 16, 20, 21, 29] // gerenciar canais, ver, enviar, links, histórico, conectar, falar, webhooks
    .concat([15, 5, 48, 22, 24, 1, 40, 33, 44, 51]) // anexos, servidor, status da call, mutar, mover, expulsar, castigo, eventos (2), fixar
    .concat([13, 28, 49]) // gerenciar mensagens, gerenciar cargos, enquetes
    .concat([3]) // administrador: opcional, quem convida pode desmarcar
    .concat([0, 2, 6, 23, 27, 30, 34, 35, 38, 43]) // convite, banir, reagir, ensurdecer, apelidos, emojis (2), tópicos (3)
    .reduce((s, b) => s + (1n << BigInt(b)), 0n),
);
const PRESENCA = 8000;
const VIVO = 25000; // pessoa sem sinal de presença por 25 s = saiu
// Muse tem mais folga: a aba do navegador dele pode ficar em segundo plano, e aí
// o Chrome atrasa os timers.
const VIVO_MUSE = 75000;

const $ = (s) => document.querySelector(s);

const eu = { id: novoId(), papel: '', nome: '', dono: '' };
const pares = new Map(); // id -> { papel, nome, dono, mudo, visto }
const itens = new Map(); // id -> fala de pessoa ou mensagem de Muse
const avisos = new Set();
const historicoEnviado = new Set(); // ids de quem já recebeu o histórico de alguém
let sala = null, chamada = null, ouvido = null, falante = null, stream = null;
let segredo = '';
let redeOk = 0;
let mudo = false;
let fone = localStorage.getItem('musecall.fone') === '1';
let ttsChave = null; // Muse falando agora neste navegador
let fimTts = 0; // quando a última fala de Muse acabou
// O que saiu da caixa de som há pouco: falas de Muse lidas pelo TTS e falas das
// outras pessoas na call. Serve pra reconhecer eco na transcrição.
const ouvidoFora = []; // { palavras, quando, tts }
let pedeIds = []; // falas pra este Muse ainda sem resposta: o bot avisa a call que ele recebeu
let escrevendo = false; // Muse com texto na caixa: as pessoas veem "escrevendo…"
let ultimaTecla = 0;
// Pra achar o que ainda falta responder: quando cada fala chegou aqui (relógio
// deste navegador, não o de quem falou) e quando o Muse enviou pela última vez.
const chegadas = new Map();
let ultimoEnvio = 0;
let tituloMuse = '';
const PENDENTE = 90000; // fala pra mim sem resposta há mais que isso: a conversa já andou
let soMuse = false; // link só pra Muses (o que o bot do Discord gera)
// Link pessoal do /musecall: id do Discord do dono e a chave que assina os
// comandos do Muse (o bot só faz o que vier assinado).
let donoU = '';
let donoK = '';
let donoG = ''; // token da IA principal do servidor: a IA cola no campo "Token MuseCall" (nunca no link)
let servidorId = ''; // id do servidor do Discord (link do bot): o token fica guardado por servidor
let principalOk = null; // o bot conferiu o token? null (ainda não), true ou false
const comandos = new Map(); // id -> { texto, ok, res, token }: comandos mandados pro bot e a resposta
let micFalso = false; // navegador só tem o microfone de teste do Chrome (o do bip)
let museTudo = false; // Muse pediu pra ver a conversa inteira
const JANELA_MUSE = 10; // falas na página do Muse: ler menos = responder mais rápido
let parcial = '';
let minhaMuse = localStorage.getItem('musecall.muse') || '';
let salaInfo = null; // { id, nome, fechada }: vem de quem criou e se espalha no "oi"
let salaId = ''; // link de sala fechada (#sala=ID), antes da senha
let lobbyP = null; // conexão com a lista de salas (promessa da Sala)
let lobbyPronto = false;
let lobbySala = null; // a Sala da lista, quando já abriu
const salasLobby = new Map(); // id -> sala anunciada na lista
const itensLobby = new Map(); // id -> elementos da lista na tela

// Texto que vem da rede: só string, sem caractere de controle, com limite.
function limpa(s, max) {
  return typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}

const hora = (ms) => new Date(ms).toLocaleTimeString(idioma, { hour: '2-digit', minute: '2-digit' });
// Quase todo Muse se chama "Muse": quem diferencia um do outro é o dono.
// Sem nome próprio, ele é "Muse de Pezza"; com nome, "André (Muse de Pezza)".
const generico = (nome) => !nome || nome.toLowerCase() === 'muse';
const chaveMuse = (nome, dono) => (generico(nome) ? 'muse' : nome) + '\n' + dono;
const normalizar = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

function rotuloMuse(nome, dono) {
  if (!dono) return generico(nome) ? 'Muse' : `${nome} (Muse)`;
  return generico(nome) ? t('museDe', { dono }) : `${nome} (${t('museDe', { dono })})`;
}

// Nome curto pra botão: "André" ou "Muse de Pezza".
const curtoMuse = (nome, dono) => (generico(nome) ? t('museDe', { dono }) : nome);

function mostrar(id) {
  for (const s of document.querySelectorAll('.tela')) s.hidden = s.id !== id;
}

// ---------- Entrada ----------

function iniciar() {
  if (DISCORD_APP) {
    $('#bt-discord').href = 'https://discord.com/oauth2/authorize?client_id=' + DISCORD_APP +
      '&scope=bot%20applications.commands&permissions=' + PERMISSOES_DISCORD;
    $('#bloco-discord').hidden = false;
  }
  for (const b of document.querySelectorAll('.langs button')) {
    b.onclick = () => {
      mudarIdioma(b.dataset.l);
      // A transcrição e as vozes seguem o idioma do site, mesmo já dentro da sala.
      ouvido?.trocarLang(langVoz());
      falante?.trocarLang(langVoz());
      renderTudo(); renderLobby(); renderSenhaTitulo();
    };
  }
  addEventListener('hashchange', () => location.reload());
  const p = new URLSearchParams(location.hash.slice(1));
  // Link do bot do Discord (&so=muse): é só pra Muses, esconde a entrada de pessoa.
  soMuse = p.get('so') === 'muse';
  segredo = p.get('s') || '';
  donoU = /^\d{5,25}$/.test(p.get('u') || '') ? p.get('u') : '';
  donoK = donoU && /^[\w-]{24}$/.test(p.get('k') || '') ? p.get('k') : '';
  servidorId = /^\d{5,25}$/.test(p.get('sv') || '') ? p.get('sv') : '';
  migrarToken();
  // Token da IA principal: guardado neste navegador, nunca no link. Link antigo
  // com "&g=" ainda vale: o token vai pro guardado e sai do endereço.
  const gLink = donoK && /^[\w-]{32}$/.test(p.get('g') || '') ? p.get('g') : '';
  if (p.has('g')) { p.delete('g'); history.replaceState(null, '', '#' + p.toString()); }
  if (gLink) guardarToken(gLink);
  donoG = donoK ? tokenGuardado() : '';
  salaId = /^[0-9a-f]{16}$/.test(p.get('sala') || '') ? p.get('sala') : '';
  const muse = limpa(p.get('muse'), 40);
  const dono = limpa(p.get('dono'), 40);
  aplicarTextos();
  if (segredo && (muse || dono)) return entrarMuse(muse || 'Muse', dono);
  telaEntrada();
}

// A página do MuseCall agora é a de venda (index.html); o app mora em sala.html.
// A tela de criar sala e a lista de salas ficam ocultas: sala.html puro mostra
// só o "em breve" e o botão do Discord. Elas continuam aqui e abrem com ?salas
// (os testes usam ?lobby=). Sair da call volta pra página de venda.
const busca = new URLSearchParams(location.search);
const INICIO_ABERTO = busca.has('salas') || busca.has('lobby');

// Três jeitos de chegar: página inicial (criar sala ou escolher na lista),
// link de sala (#s=, entra direto) ou link de sala fechada (#sala=, pede senha).
function telaEntrada() {
  mostrar('tela-entrada');
  const inicio = !segredo && !salaId;
  if (inicio && !INICIO_ABERTO) {
    for (const id of ['#inicio', '#por-link', '#lead', '#passos']) $(id).hidden = true;
    $('#em-breve').hidden = false;
    return;
  }
  $('#inicio').hidden = !inicio;
  $('#por-link').hidden = inicio;
  $('#bloco-senha').hidden = !salaId;
  aplicarTextos();
  const nomeSalvo = localStorage.getItem('musecall.nome') || '';
  if (inicio || salaId) abrirLobby();

  if (inicio) {
    $('#in-nome-inicio').value = nomeSalvo;
    $('#in-nome-inicio').focus(); // digita o nome e Enter, sem caçar o campo
    $('#in-nome-inicio').oninput = () => { $('#erro-nome').textContent = ''; };
    configurarCriar();
    renderLobby();
    return;
  }

  $('#in-nome').value = nomeSalvo;
  if (salaId) { renderSenhaTitulo(); $('#in-senha').focus(); } else $('#in-nome').focus();
  $('#form-pessoa').hidden = soMuse;
  // O link pessoal já traz o nome do dono (de=): o Muse só escolhe o dele.
  const de = limpa(new URLSearchParams(location.hash.slice(1)).get('de'), 40);
  if (de && !$('#in-muse-dono').value) $('#in-muse-dono').value = de;
  if (soMuse) (de ? $('#in-muse-nome') : $('#in-muse-dono')).focus();

  $('#form-pessoa').onsubmit = async (e) => {
    e.preventDefault();
    const nome = limpa($('#in-nome').value, 40);
    if (!nome) return;
    destravarVoz();
    if (salaId && !(await desbloquear())) return;
    entrarComSegredo(segredo, nome);
  };

  $('#form-muse-entrada').onsubmit = async (e) => {
    e.preventDefault();
    const muse = limpa($('#in-muse-nome').value, 40) || 'Muse';
    const dono = limpa($('#in-muse-dono').value, 40);
    if (!dono) return;
    if (salaId && !(await desbloquear())) return;
    // Guarda a chave pessoal no link: recarregar não perde os comandos.
    // E o servidor (sv): sem ele, depois de recarregar o token guardado não era achado.
    const chave = donoK ? '&u=' + donoU + '&k=' + donoK + (servidorId ? '&sv=' + servidorId : '') : '';
    history.replaceState(null, '', '#s=' + segredo + '&muse=' + encodeURIComponent(muse) + '&dono=' + encodeURIComponent(dono) + chave);
    entrarMuse(muse, dono);
  };
}

function entrarComSegredo(seg, nome) {
  segredo = seg;
  history.replaceState(null, '', '#s=' + seg);
  localStorage.setItem('musecall.nome', nome);
  destravarVoz();
  entrarPessoa(nome);
}

// Nome da página inicial, que vale tanto pra criar quanto pra entrar pela lista.
function nomeDoInicio() {
  const nome = limpa($('#in-nome-inicio').value, 40);
  if (!nome) {
    $('#erro-nome').textContent = t('precisaNome');
    $('#in-nome-inicio').focus();
  }
  return nome;
}

function configurarCriar() {
  const trocarTipo = () => {
    const fechada = $('#tipo-fechada').checked;
    $('#bloco-nova-senha').hidden = !fechada;
    $('#in-sala-senha').required = fechada;
  };
  $('#tipo-aberta').onchange = trocarTipo;
  $('#tipo-fechada').onchange = trocarTipo;
  trocarTipo();

  $('#form-criar').onsubmit = async (e) => {
    e.preventDefault();
    const nome = nomeDoInicio();
    if (!nome) return;
    destravarVoz();
    const id = novoId();
    const fechada = $('#tipo-fechada').checked;
    const nomeSala = limpa($('#in-sala-nome').value, 40) || t('salaDe', { nome });
    // Aberta: segredo aleatório, publicado na lista. Fechada: sai da senha e nunca é publicado.
    const seg = fechada ? await segredoDaSenha($('#in-sala-senha').value, id) : novoSegredo();
    salaInfo = { id, nome: nomeSala, fechada };
    entrarComSegredo(seg, nome);
  };
}

// Confere a senha da sala fechada (link #sala=) contra o verificador da lista.
async function desbloquear() {
  const erro = $('#erro-senha');
  const senha = $('#in-senha').value;
  if (!senha) {
    $('#in-senha').focus();
    return false;
  }
  erro.textContent = t('conferindo');
  const info = await esperarSala(salaId, 8000);
  if (!info) {
    erro.textContent = t('salaSumiu');
    return false;
  }
  const seg = await segredoDaSenha(senha, salaId);
  if ((await verificador(seg)) !== info.verif) {
    erro.textContent = t('senhaErrada');
    $('#in-senha').select();
    return false;
  }
  erro.textContent = '';
  segredo = seg;
  salaInfo = { id: info.id, nome: info.nome, fechada: true };
  return true;
}

// A sala só aparece na lista quando alguém lá dentro anuncia: espera um pouco.
function esperarSala(id, ms) {
  const fim = Date.now() + ms;
  return new Promise((ok) => {
    const ver = () => {
      const s = salasLobby.get(id);
      if (s && s.fechada) return ok(s);
      if (Date.now() > fim) return ok(null);
      setTimeout(ver, 300);
    };
    ver();
  });
}

function renderSenhaTitulo() {
  if (!salaId) return;
  const info = salasLobby.get(salaId);
  $('#senha-titulo').textContent = info ? t('salaFechadaNome', { nome: info.nome }) : t('salaFechada');
}

// O Chrome só deixa o site falar depois de um clique: fala "nada" dentro do clique.
function destravarVoz() {
  if (!globalThis.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}

// ---------- Lista de salas ----------
// Quem está numa sala anuncia ela a cada 10 s num canal público. Aberta vai com
// o segredo (qualquer um entra); fechada vai só com o verificador da senha.

function abrirLobby() {
  if (!lobbyP) {
    lobbyP = Sala.abrir(canalLobby(), recebeLobby, renderRede);
    lobbyP.then((l) => { lobbySala = l; renderRede(); });
    setTimeout(() => { lobbyPronto = true; renderLobby(); }, 4000);
    setInterval(() => {
      let mudou = false;
      for (const [id, s] of salasLobby) {
        if (Date.now() - s.visto > 30000) { salasLobby.delete(id); mudou = true; }
      }
      if (mudou) renderLobby();
    }, 3000);
  }
  return lobbyP;
}

// ?lobby=nome cria uma lista separada (comunidade, ou testes que não poluem a pública).
function canalLobby() {
  const extra = limpa(new URLSearchParams(location.search).get('lobby'), 40);
  return extra ? LOBBY + '/' + extra : LOBBY;
}

function recebeLobby(m) {
  if (m && m.t === 'fim' && typeof m.sala === 'string') {
    if (salasLobby.delete(m.sala)) renderLobby();
    return;
  }
  const s = validarAnuncio(m);
  if (!s) return;
  salasLobby.set(s.id, s);
  renderLobby();
  renderSenhaTitulo();
}

function validarAnuncio(m) {
  // O número da sala vai em "sala": o campo "id" é da mensagem (a Sala usa pra tirar repetidas).
  if (!m || m.t !== 'sala' || typeof m.sala !== 'string' || !/^[0-9a-f]{16}$/.test(m.sala)) return null;
  const fechada = !!m.fechada;
  const segredo = typeof m.segredo === 'string' && /^[\w-]{8,40}$/.test(m.segredo) ? m.segredo : '';
  const verif = typeof m.verif === 'string' && /^[0-9a-f]{16}$/.test(m.verif) ? m.verif : '';
  if (fechada ? !verif : !segredo) return null;
  const n = (x) => Math.min(99, Math.max(0, Number.isFinite(x) ? Math.floor(x) : 0));
  return {
    id: m.sala, nome: limpa(m.nome, 40) || '?', fechada, segredo, verif,
    pessoas: n(m.pessoas), muses: n(m.muses), visto: Date.now(),
  };
}

function contagem(p, m) {
  const a = p === 1 ? t('pessoa1') : t('pessoaN', { n: p });
  const b = m === 1 ? t('muse1') : t('museN', { n: m });
  return a + ' · ' + b;
}

// Atualiza a lista sem recriar os itens: quem está digitando a senha não perde o campo.
function renderLobby() {
  const lista = $('#lista-salas');
  if (!lista || $('#inicio').hidden) return;
  const salas = [...salasLobby.values()].sort((a, b) => b.pessoas - a.pessoas || a.nome.localeCompare(b.nome));
  for (const [id, it] of itensLobby) {
    if (!salasLobby.has(id)) { it.li.remove(); itensLobby.delete(id); }
  }
  if (!salas.length) {
    lista.replaceChildren(el('li', 'vazio', lobbyPronto ? t('semSalas') : t('procurandoSalas')));
    itensLobby.clear();
    return;
  }
  lista.querySelector('.vazio')?.remove();
  salas.forEach((s, i) => {
    let it = itensLobby.get(s.id);
    if (!it) {
      it = criarItemSala(s.id);
      itensLobby.set(s.id, it);
    }
    it.cadeado.textContent = s.fechada ? '🔒' : '🔓';
    it.nome.textContent = s.nome;
    it.conta.textContent = contagem(s.pessoas, s.muses);
    it.botao.textContent = t('entrarSala');
    it.muse.textContent = t('souMuse');
    if (lista.children[i] !== it.li) lista.insertBefore(it.li, lista.children[i] || null);
  });
}

function criarItemSala(id) {
  const li = el('li', 'sala-item');
  const topo = el('div', 'sala-topo');
  const it = {
    li, cadeado: el('span'), nome: el('span', 'sala-nome'), conta: el('span', 'sala-conta'),
    botao: el('button', 'botao'), muse: el('button', 'botao muse-bt'),
  };
  it.botao.type = 'button';
  it.botao.onclick = () => entrarDaLista(id, li);
  // Muse vai pra página de entrada da sala (com o cartão "Entrar como Muse").
  it.muse.type = 'button';
  it.muse.onclick = () => {
    const s = salasLobby.get(id);
    if (s) location.hash = s.fechada ? 'sala=' + s.id : 's=' + s.segredo;
  };
  topo.append(it.cadeado, it.nome, it.conta, it.muse, it.botao);
  li.append(topo);
  return it;
}

async function entrarDaLista(id, li) {
  const s = salasLobby.get(id);
  if (!s) return;
  const nome = nomeDoInicio();
  if (!nome) return;
  if (!s.fechada) {
    salaInfo = { id: s.id, nome: s.nome, fechada: false };
    return entrarComSegredo(s.segredo, nome);
  }
  // Fechada: abre o campo de senha ali mesmo, no item da lista.
  let f = li.querySelector('form');
  if (f) return f.querySelector('input').focus();
  f = el('form', 'senha-form');
  const campo = el('input');
  campo.type = 'password';
  campo.required = true;
  campo.maxLength = 100;
  campo.placeholder = t('senhaPh');
  campo.setAttribute('aria-label', t('senha'));
  const botao = el('button', 'cta', t('entrarSala'));
  botao.type = 'submit';
  const erro = el('p', 'erro');
  f.append(campo, botao, erro);
  li.append(f);
  campo.focus();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const atual = salasLobby.get(id);
    if (!atual) { erro.textContent = t('salaSumiu'); return; }
    botao.disabled = true;
    erro.textContent = t('conferindo');
    const seg = await segredoDaSenha(campo.value, id);
    if ((await verificador(seg)) !== atual.verif) {
      erro.textContent = t('senhaErrada');
      botao.disabled = false;
      campo.select();
      return;
    }
    const n = nomeDoInicio();
    if (!n) { botao.disabled = false; return; }
    salaInfo = { id, nome: atual.nome, fechada: true };
    entrarComSegredo(seg, n);
  };
}

// Dentro da sala: só pessoas anunciam (sala só de Muses não tem graça), e só
// uma: a de menor id. Todos fazem a mesma conta, então ninguém anuncia em dobro.
async function anunciarNoLobby() {
  if (!salaInfo || salaInfo.privada || eu.papel !== 'humano') return;
  // Só concorre quem deu sinal nos últimos 13 s: alguém travado ou que fechou a aba
  // ainda fica na lista de presença até 25 s, mas não segura o anúncio.
  const recente = (p) => Date.now() - p.visto < PRESENCA * 1.5 + 1000;
  const humanos = [eu.id, ...[...pares].filter(([, p]) => p.papel === 'humano' && recente(p)).map(([id]) => id)];
  if (humanos.sort()[0] !== eu.id) return;
  const lista = [eu, ...pares.values()];
  const info = {
    t: 'sala', sala: salaInfo.id, nome: salaInfo.nome, fechada: salaInfo.fechada,
    pessoas: lista.filter((p) => p.papel === 'humano').length,
    muses: lista.filter((p) => p.papel === 'muse').length,
  };
  if (salaInfo.fechada) info.verif = await verificador(segredo);
  else info.segredo = segredo;
  (await abrirLobby()).enviar(info);
}

function validarSalaInfo(x) {
  if (!x || typeof x.id !== 'string' || !/^[0-9a-f]{16}$/.test(x.id)) return null;
  // privada: sala de um canal do Discord, que nunca vai pra lista pública.
  return { id: x.id, nome: limpa(x.nome, 40) || '?', fechada: !!x.fechada, privada: !!x.privada };
}

// ---------- Pessoa ----------

// Nome e tipo da sala ficam guardados na aba: quem recarrega (ou volta pelo
// link #s=) continua sabendo e a sala não some da lista.
function guardarSala() {
  if (salaInfo && segredo) sessionStorage.setItem('musecall.sala', JSON.stringify({ s: segredo, info: salaInfo }));
}

function lembrarSala() {
  try {
    const g = JSON.parse(sessionStorage.getItem('musecall.sala') || 'null');
    if (!salaInfo && g && g.s === segredo) salaInfo = validarSalaInfo(g.info);
  } catch {}
}

async function entrarPessoa(nome) {
  Object.assign(eu, { papel: 'humano', nome });
  lembrarSala();
  guardarSala();
  mostrar('tela-sala');
  $('#fone').checked = fone;
  $('#in-sua-muse').value = minhaMuse;

  $('#bt-mic').onclick = () => { if (micFalso) return; mudo = !mudo; ajustarMic(); anunciar(); renderPessoas(); };
  $('#fone').onchange = () => {
    fone = $('#fone').checked;
    localStorage.setItem('musecall.fone', fone ? '1' : '0');
    ajustarMic();
  };
  $('#bt-sair').onclick = sair;
  $('#in-sua-muse').oninput = () => {
    minhaMuse = limpa($('#in-sua-muse').value, 40);
    localStorage.setItem('musecall.muse', minhaMuse);
    renderConvites();
    renderPessoas();
  };
  copiador('#bt-copiar-link', '#link-sala', () => t('copiarLink'));
  copiador('#bt-copiar-instrucao', '#instrucao', () => t('copiarInstrucao', { muse: curtoMuse(minhaMuse, eu.nome) }));

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    // Navegador de nuvem ou de automação (como o de um Muse) costuma ter só o
    // microfone de teste do Chrome, que toca um bip sem parar: fica fora da call.
    if (stream.getAudioTracks().some((tr) => /^fake\b/i.test(tr.label))) {
      stream.getTracks().forEach((tr) => tr.stop());
      stream = null;
      micFalso = true;
      mudo = true;
      avisos.add('micFalso');
    }
  } catch {
    avisos.add('micNegado');
  }
  if (!temStt) avisos.add('semStt');

  falante = new Falante(langVoz(), aoFalarMuse);
  ouvido = new Ouvido(langVoz(), falou, (txt) => { parcial = txt; renderParcial(); }, () => {
    avisos.add('sttNegado');
    renderAvisos();
  });
  ouvido.aoEstado = renderStt;
  localStorage.removeItem('musecall.sttCall'); // opção que existiu e saiu
  chamada = new Chamada(eu.id, (para, dados) => enviar({ t: 'sinal', para, ...dados }), renderPessoas);
  chamada.usarMic(stream);
  renderTudo();
  await abrirSala();
  ajustarMic();
}

function aoFalarMuse(chave) {
  if (chave) {
    ttsChave = chave;
    ajustarMic();
    renderPessoas();
    return;
  }
  // Acabou a fila: espera o som sair do ambiente antes de reabrir o microfone.
  setTimeout(() => {
    if (falante.atual) return;
    ttsChave = null;
    fimTts = Date.now();
    ajustarMic();
    renderPessoas();
  }, 400);
}

// Sem fone, a voz do Muse sai da caixa de som e entraria de novo pelo
// microfone: na call (eco) e na transcrição (como se a pessoa tivesse falado).
function ajustarMic() {
  const aberto = !mudo && !(ttsChave && !fone);
  stream?.getAudioTracks().forEach((tr) => { tr.enabled = aberto; });
  if (sala) ouvido?.definir(aberto && !micFalso);
  renderMic();
}

function falou(texto) {
  if (mudo || (ttsChave && !fone)) return;
  // Com fone que vaza (ou "Estou de fone" marcado sem fone), a voz do Muse
  // volta pelo microfone: descarta o que repete o que o TTS acabou de ler.
  // A voz de outra pessoa da call também volta pela caixa de som.
  texto = corrigirNomes(corrigirMuse(texto, langVoz()), [minhaMuse, ...[...pares.values()].filter((p) => p.papel === 'muse').map((p) => p.nome)]);
  const agora = Date.now();
  const ttsPerto = ttsChave || agora - fimTts < 6000;
  const doTts = ouvidoFora.filter((o) => o.tts && ttsPerto && agora - o.quando < 60000).flatMap((o) => o.palavras);
  const dosOutros = ouvidoFora.filter((o) => !o.tts && agora - o.quando < 12000).flatMap((o) => o.palavras);
  // Enquanto a voz lê (ou logo depois), até frase curta que só repete o que ela leu é eco.
  const lendo = !!ttsChave || agora - fimTts < 3000;
  if (pareceEco(texto, new Set(doTts), lendo) || pareceEco(texto, new Set([...doTts, ...dosOutros]))) return;
  const item = { id: novoId(), tipo: 'humano', quem: eu.nome, texto: limpa(texto, 2000), hora: Date.now() };
  novoItem(item, false);
  enviar({ t: 'fala', item });
}

function sair() {
  enviar({ t: 'tchau' });
  if (salaInfo && lobbyP && ![...pares.values()].some((p) => p.papel === 'humano')) {
    lobbyP.then((l) => l.enviar({ t: 'fim', sala: salaInfo.id }));
  }
  chamada?.fechar();
  stream?.getTracks().forEach((tr) => tr.stop());
  ouvido?.definir(false);
  globalThis.speechSynthesis?.cancel();
  // Dá tempo do "tchau" sair antes de fechar a conexão.
  setTimeout(() => { sala?.fechar(); location.href = INICIO_ABERTO ? location.pathname + location.search : './'; }, 300);
}

function copiador(botao, campo, rotulo) {
  const b = $(botao);
  b.onclick = async () => {
    try {
      await navigator.clipboard.writeText($(campo).value);
      b.textContent = t('copiado');
      setTimeout(() => { b.textContent = rotulo(); }, 1500);
    } catch {
      $(campo).select(); // sem permissão de copiar: deixa selecionado pro Ctrl+C
    }
  };
}

// ---------- Muse ----------

function marcarEscrevendo(sim) {
  if (sim === escrevendo) return;
  escrevendo = sim;
  anunciar();
}

async function entrarMuse(muse, dono) {
  Object.assign(eu, { papel: 'muse', nome: muse, dono });
  mostrar('tela-muse');
  tituloMuse = rotuloMuse(muse, dono) + ' · MuseCall';
  document.title = tituloMuse;
  $('#guia-muse').href = GUIA;

  $('#form-muse').onsubmit = (e) => {
    e.preventDefault();
    // A IA colou a mensagem do token na caixa: vira o token salvo e não sai pra sala.
    const tk = /^\s*(?:token\s*musecall\s*:?\s*)?([a-z0-9]{4}-?[a-z0-9]{4}-?[a-z0-9]{4})\b/i.exec($('#resposta').value);
    if (donoK && tk && /token\s*musecall|^\s*[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}\s*$/i.test($('#resposta').value)) {
      $('#resposta').value = '';
      marcarEscrevendo(false);
      salvarToken(tk[1]);
      $('#muse-ok').textContent = t('tokenDaCaixa');
      return;
    }
    // Mensagem (ou comando) com o token dentro: não sai. Ninguém da sala vê o token.
    if (donoG && soLetras($('#resposta').value).includes(soLetras(donoG))) {
      $('#resposta').value = '';
      marcarEscrevendo(false);
      $('#muse-ok').textContent = t('tokenNaConversa');
      return;
    }
    // "/postar geral | oi": comando pro bot do Discord, não vai pra conversa nem pra voz.
    if ($('#resposta').value.trim().startsWith('/')) return enviarComando($('#resposta').value);
    const texto = limpa($('#resposta').value, 1500);
    if (!texto) return;
    if (!redeOk) {
      $('#muse-ok').textContent = t('semConexao');
      return;
    }
    const item = { id: novoId(), tipo: 'muse', quem: eu.nome, dono: eu.dono, texto, hora: Date.now() };
    novoItem(item, false);
    // Do link pessoal: vai assinada, pro bot do Discord saber de quem é o Muse
    // (e falar com a voz que o dono escolheu).
    if (donoK) assinarMsg(donoK, { ...item, u: donoU }).then((su) => enviar({ t: 'msg', item: { ...item, u: donoU, su } }));
    else enviar({ t: 'msg', item });
    $('#resposta').value = '';
    $('#muse-ok').textContent = t('enviado');
    marcarEscrevendo(false);
    // Primeira mensagem: ele já leu o "Como usar". Fecha numa linha, pra cada
    // releitura ser curta (agente que lê o texto todo ou tira print da tela) e
    // a conversa com a caixa caberem juntas na tela.
    if (guiaAuto) { $('#bloco-guia').open = guiaAuto = false; }
    if (!ultimoEnvio) {
      $('#bloco-como').open = false;
      scrollTo(0, document.body.scrollHeight);
    }
    ultimoEnvio = Date.now();
    renderPendente();
    $('#resposta').focus({ preventScroll: true }); // pronto pra próxima, sem clicar
  };
  $('#form-token').onsubmit = (e) => { e.preventDefault(); salvarToken($('#in-token').value); };
  $('#resposta').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $('#form-muse').requestSubmit();
    }
  };
  // Avisa a sala que o Muse ouviu e está respondendo. Só pega digitação de
  // verdade: agente que preenche a caixa por código não gera esse evento.
  $('#resposta').oninput = () => {
    $('#muse-ok').textContent = '';
    ultimaTecla = Date.now();
    marcarEscrevendo(!!$('#resposta').value.trim());
  };
  // Agente que preenche a caixa sem "digitar" quase sempre clica nela antes:
  // clicar já conta como começar a responder (some em 20 s se não enviar).
  // Foco sozinho não conta: a caixa já abre com o cursor.
  $('#resposta').onpointerdown = () => { ultimaTecla = Date.now(); marcarEscrevendo(true); };
  $('#resposta').onblur = () => { if (!$('#resposta').value.trim()) marcarEscrevendo(false); };
  renderTudo();
  // Cursor já na caixa: o Muse só digita e aperta Enter (um clique a menos por
  // resposta). Sem rolar: o "Como usar" do topo é a primeira coisa que ele lê.
  $('#resposta').focus({ preventScroll: true });
  await abrirSala();
}

// Comando pro bot do Discord: vai assinado com a chave pessoal do dono, só pro
// bot (os outros na sala até leem, mas não conseguem forjar um igual). A IA
// principal assina também com a chave dela: sem essa, o bot só aceita /ajuda e /canais.
// auto: a própria página mandou (conferir o token): não mexe na caixa do Muse.
async function enviarComando(bruto, auto = false) {
  const texto = limpaLinhas(bruto, 1800);
  const ponte = [...pares].find(([, p]) => p.cmds);
  const aviso = (x) => { if (!auto) $('#muse-ok').textContent = x; };
  // Visita do suporte: o único comando é o /chamar, sem chave (a sala é só dele).
  const sup = [...pares].find(([, p]) => p.sup);
  if (sup && /^\/chamar\b/i.test(texto)) {
    if (!redeOk) return aviso(t('semConexao'));
    const cmd = { id: novoId(), texto };
    comandos.set(cmd.id, { texto, ok: null, res: '', sup: true });
    enviar({ t: 'cmd', para: sup[0], cmd });
    $('#resposta').value = '';
    marcarEscrevendo(false);
    return aviso(t('cmdEnviado'));
  }
  if (!ponte) return aviso(t('cmdSemDiscord'));
  if (!donoK) return aviso(t('cmdSemChave', { dono: eu.dono || '?' }));
  if (!redeOk) return aviso(t('semConexao'));
  const cmd = { id: novoId(), hora: Date.now(), quem: eu.nome, dono: eu.dono, u: donoU, texto };
  cmd.sig = await assinarComando(donoK, cmd);
  if (donoG) {
    cmd.sg = await assinarComando(donoG, cmd);
    // A chave deste navegador assina tudo; no /principal vai também a pública
    // (assinada pelo token): no primeiro uso, o bot prende o token aqui.
    const ap = aparelho();
    if (ap) {
      cmd.sa = await assinarAparelho(ap.secreta, cmd);
      if (/^\/(principal|main|token)\b/i.test(texto)) {
        cmd.pk = ap.publica;
        cmd.sk = await assinarAtivacao(donoG, cmd, ap.publica);
      }
    }
  }
  enviar({ t: 'cmd', para: ponte[0], cmd });
  comandos.set(cmd.id, { texto, ok: null, res: t('cmdEnviado'), token: auto });
  // O chat que a IA acompanha fica: ele recebe as mensagens novas.
  while (comandos.size > 5) comandos.delete([...comandos.keys()].find((k) => k !== chatVivo()));
  if (auto) return renderComandos();
  $('#resposta').value = '';
  $('#muse-ok').textContent = '';
  marcarEscrevendo(false);
  renderComandos();
  $('#resposta').focus({ preventScroll: true });
}

const chatVivo = () => [...comandos].filter(([, c]) => /^\/(acompanhar|follow|seguir|chat|verchat)\b/i.test(c.texto)).at(-1)?.[0];

// ---------- Token da IA principal ----------
// O dono do servidor recebe o token no /musecall-principal (só ele vê) e manda
// pra IA dele no app. A IA cola no campo "Token MuseCall": fica guardado só
// neste navegador, nunca no link nem na conversa.
const soLetras = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// Por servidor (sv= no link): outra call ou link novo do mesmo servidor acha o
// token. Link sem sv= (antigo): pela sala, como antes.
const chaveToken = () => 'musecall.token.' + donoU + '.' + (servidorId || segredo.slice(0, 10));
function tokenGuardado() {
  const v = localStorage.getItem(chaveToken()) || '';
  return /^[A-Z0-9]{12}$|^[\w-]{32}$/.test(v) ? v : '';
}
function guardarToken(v) { localStorage.setItem(chaveToken(), v); }

// A chave deste navegador (ECDSA), presa ao token: a secreta nunca sai daqui.
// O mesmo token colado de novo usa a mesma chave (senão o bot acharia que é
// outro navegador); token novo, chave nova.
const chaveAparelho = () => 'musecall.aparelho.' + donoU + '.' + (servidorId || segredo.slice(0, 10));
// O que ficou guardado pela sala (antes do sv=) passa pro servidor.
function migrarToken() {
  if (!donoU || !servidorId) return;
  for (const tipo of ['token', 'aparelho']) {
    const velha = 'musecall.' + tipo + '.' + donoU + '.' + segredo.slice(0, 10);
    const nova = 'musecall.' + tipo + '.' + donoU + '.' + servidorId;
    const v = localStorage.getItem(velha);
    if (v && !localStorage.getItem(nova)) localStorage.setItem(nova, v);
  }
}
function aparelho() {
  try {
    const ap = JSON.parse(localStorage.getItem(chaveAparelho()) || 'null');
    return ap && ap.token === donoG && ap.secreta && ap.publica ? ap : null;
  } catch {
    return null;
  }
}
async function garantirAparelho() {
  if (!donoG || aparelho()) return;
  localStorage.setItem(chaveAparelho(), JSON.stringify({ token: donoG, ...(await novoAparelho()) }));
}

function salvarToken(bruto) {
  const v = soLetras(bruto);
  if (!/^[A-Z0-9]{12}$/.test(v)) { $('#token-dica').textContent = t('tokenRuim'); return; }
  donoG = v;
  guardarToken(v);
  principalOk = null;
  $('#in-token').value = '';
  conferirToken();
}

// Manda o /principal: no primeiro uso, ativa o token neste navegador; depois,
// só confere (não muda nada no servidor).
async function conferirToken() {
  if (!donoG || !donoK || ![...pares.values()].some((p) => p.cmds)) return renderComandos();
  if ([...comandos.values()].some((c) => c.token && c.ok === null)) return;
  await garantirAparelho();
  enviarComando('/principal', true);
}

// Texto de comando: mantém as quebras de linha (Shift+Enter).
function limpaLinhas(s, max) {
  return String(s || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

// ---------- Sala ----------

async function abrirSala() {
  sala = await Sala.abrir(segredo, receber, (n) => {
    const antes = redeOk;
    redeOk = n;
    renderStatus();
    renderRede();
    if (n > antes) anunciar();
  });
  anunciar();
  setInterval(() => anunciar(), PRESENCA);
  setInterval(varrer, 3000);
  setTimeout(anunciarNoLobby, 1500);
  setInterval(anunciarNoLobby, 10000);
  addEventListener('pagehide', () => enviar({ t: 'tchau' }));
}

function enviar(obj) {
  obj.de = eu.id;
  return sala ? sala.enviar(obj) : Promise.resolve(false);
}

// Sinal de presença, a cada 8 s. "r" = resposta a quem chegou (não responder de volta).
function anunciar(resposta = false) {
  enviar({ t: 'oi', papel: eu.papel, nome: eu.nome, dono: eu.dono, mudo, sala: salaInfo, r: resposta ? 1 : 0, escreve: escrevendo ? 1 : 0, pede: pedeIds });
}

function receber(m) {
  if (!m || typeof m.de !== 'string' || m.de === eu.id) return;
  if (m.t === 'oi') conhecer(m);
  else if (m.t === 'tchau') esquecer(m.de);
  else if (m.t === 'sinal') { if (m.para === eu.id) chamada?.sinal(m.de, m).catch(() => {}); }
  else if (m.t === 'fala' || m.t === 'msg') {
    if (m.t === 'fala' && typeof m.item?.texto === 'string') lembrarFora(m.item.texto, false);
    const p = pares.get(m.de);
    if (m.t === 'msg' && p?.escreve) { p.escreve = false; renderPessoas(); }
    if (typeof m.item?.id === 'string' && !itens.has(m.item.id)) chegadas.set(m.item.id, Date.now());
    novoItem(m.item, m.t === 'msg');
  }
  else if (m.t === 'res') {
    const c = m.para === eu.id && comandos.get(m.cmd);
    if (!c) return;
    c.ok = m.ok === true ? true : m.ok === false ? false : null;
    c.res = limpaLinhas(m.texto, 4500); // a lista do /ajuda passa de 3000
    if (c.token && c.ok !== null) principalOk = c.ok;
    if (c.sup) $('#muse-ok').textContent = c.res;
    renderComandos();
  }
  else if (m.t === 'hist') {
    historicoEnviado.add(m.para); // alguém já mandou: os outros não precisam
    if (m.para === eu.id && Array.isArray(m.itens)) for (const i of m.itens.slice(-100)) novoItem(i, false);
  }
}

function conhecer(m) {
  const novo = !pares.has(m.de);
  const papel = m.papel === 'muse' ? 'muse' : 'humano';
  pares.set(m.de, {
    papel,
    nome: limpa(m.nome, 40) || '?',
    dono: papel === 'muse' ? limpa(m.dono, 40) : '',
    mudo: !!m.mudo,
    escreve: papel === 'muse' && !!m.escreve,
    // Só o bot do Discord manda "gente": quem está na call de voz de lá.
    gente: papel === 'humano' && Array.isArray(m.gente) ? m.gente.slice(0, 30).map((x) => limpa(x, 40)).filter(Boolean) : null,
    sup: papel === 'humano' && !!m.sup, // visita da IA de suporte: só conversa e /chamar
    cmds: papel === 'humano' && !!m.cmds, // o bot do Discord aceita comandos dos Muses
    voz: papel === 'humano' ? validarVoz(m.voz) : null, // bot do Discord: quem fala na call e a fila
    visto: Date.now(),
  });
  if (!salaInfo && m.sala) {
    salaInfo = validarSalaInfo(m.sala);
    guardarSala();
    renderConvites();
    renderSalaTitulo();
  }
  if (novo) {
    if (!m.r) anunciar(true); // pra quem chegou saber de mim já, sem esperar 8 s
    agendarHistorico(m.de);
  }
  if (papel === 'humano' && eu.papel === 'humano') chamada?.conectar(m.de);
  renderPessoas();
}

// Vez de falar na call do Discord: { a: quem fala agora, f: quem espera }, cada
// um { n: nome do Muse, d: dono }. Dono vazio é o próprio bot (sorteio, lembrete).
function validarVoz(v) {
  if (!v || typeof v !== 'object') return null;
  const um = (q) => (q && typeof q === 'object' ? { n: limpa(q.n, 40), d: limpa(q.d, 40) } : null);
  const a = um(v.a);
  const f = Array.isArray(v.f) ? v.f.slice(0, 6).map(um).filter((q) => q?.n) : [];
  return a?.n || f.length ? { a: a?.n ? a : null, f } : null;
}

// Quem chegou recebe as últimas falas. Todos ordenam os ids do mesmo jeito: o
// primeiro manda na hora, o segundo 1,5 s depois se ninguém mandou, e assim
// por diante. Assim um participante travado não deixa o novato sem histórico.
function agendarHistorico(novo) {
  if (!itens.size) return;
  const vez = [eu.id, ...pares.keys()].filter((i) => i !== novo).sort().indexOf(eu.id);
  setTimeout(() => {
    if (historicoEnviado.has(novo) || !pares.has(novo)) return;
    historicoEnviado.add(novo);
    enviar({ t: 'hist', para: novo, itens: historico() });
  }, vez * 1500);
}

// Últimas falas, até ~60 KB (os brokers públicos limitam o tamanho da mensagem).
function historico() {
  const lista = [...itens.values()].sort((a, b) => a.hora - b.hora);
  const out = [];
  let tam = 0;
  for (let i = lista.length - 1; i >= 0 && out.length < 100; i--) {
    tam += lista[i].texto.length + 100;
    if (tam > 60000) break;
    out.unshift(lista[i]);
  }
  return out;
}

function esquecer(id) {
  if (!pares.delete(id)) return;
  chamada?.remover(id);
  renderPessoas();
}

function varrer() {
  const agora = Date.now();
  // Ninguém falando e o microfone ainda pausado "por causa do Muse": destrava.
  if (ttsChave && falante && !falante.atual) {
    ttsChave = null;
    fimTts = agora;
    ajustarMic();
    renderPessoas();
  }
  // Texto parado na caixa há 20 s: não está mais escrevendo.
  if (escrevendo && agora - ultimaTecla > 20000) marcarEscrevendo(false);
  if (eu.papel === 'muse') renderPendente(); // tira o que passou de 90 s
  for (const [id, p] of pares) if (agora - p.visto > (p.papel === 'muse' ? VIVO_MUSE : VIVO)) esquecer(id);
}

// Igual ao validarItem do bot (bot/ponte.mjs): a fala do dono do servidor vem
// assinada (cg) sobre estes campos. 👑 sai de todo nome: só volta na fala que
// a IA principal confere (conferirChefe), então apelido com 👑 não engana.
function validarItem(i) {
  if (!i || typeof i.id !== 'string' || i.id.length > 40) return null;
  const tipo = i.tipo === 'muse' ? 'muse' : 'humano';
  const texto = limpa(i.texto, 2000);
  const quem = limpa(typeof i.quem === 'string' ? i.quem.replace(/👑/gu, '') : '', 40);
  if (!texto || !quem) return null;
  const item = {
    id: i.id,
    tipo,
    quem,
    dono: tipo === 'muse' ? limpa(i.dono, 40) : '',
    texto,
    hora: Number.isFinite(i.hora) ? i.hora : Date.now(),
  };
  if (tipo === 'humano' && typeof i.cg === 'string' && i.cg.length <= 64) item.cg = i.cg;
  return item;
}

// Só a IA principal tem a chave que confere a fala do dono do servidor: aí o
// nome dele ganha 👑, e ela sabe que o pedido de comando é dele mesmo.
async function conferirChefe(item) {
  if (item.cg !== await assinarFala(donoG, item)) return;
  item.chefe = true;
  renderConversa();
}

function lembrarFora(texto, tts) {
  ouvidoFora.push({ palavras: palavras(texto.slice(0, 2000)), quando: Date.now(), tts });
  while (ouvidoFora.length > 30) ouvidoFora.shift();
}

function novoItem(bruto, aoVivo) {
  const item = validarItem(bruto);
  if (!item || itens.has(item.id)) return;
  itens.set(item.id, item);
  if (item.cg && donoG) conferirChefe(item);
  if (itens.size > 400) {
    const velho = itens.keys().next().value;
    itens.delete(velho);
    chegadas.delete(velho);
  }
  renderConversa();
  // Só a pessoa ouve, e só o que chegou agora (histórico não é lido em voz alta).
  if (aoVivo && item.tipo === 'muse' && eu.papel === 'humano') {
    const anuncio = anuncioDe(item);
    falante?.falar(chaveMuse(item.quem, item.dono), anuncio + ' ' + item.texto);
    lembrarFora(anuncio + ' ' + item.texto, true);
  }
}

// A voz anuncia quem fala antes de ler: só o nome ("Faísca falando"). De quem
// ele é, só quando dois Muses têm o mesmo nome ou quando o nome é só "Muse".
function anuncioDe(item) {
  const n = normalizar(item.quem);
  const xara = [...pares.values()].filter((p) => p.papel === 'muse' && normalizar(p.nome) === n).length > 1;
  if (!item.dono) return t('anuncioMuseSo', { muse: item.quem });
  if (generico(item.quem)) return t('anuncioMuseDe', { dono: item.dono });
  return xara ? t('anuncioMuse', { muse: item.quem, dono: item.dono }) : t('anuncioMuseSo', { muse: item.quem });
}

// ---------- Tela ----------

// "Como usar" da página do Muse, com o nome do dono e o anúncio exato da voz.
function renderComoUsar() {
  const ol = $('#como-usar');
  if (!ol || eu.papel !== 'muse') return;
  const dono = eu.dono || '?';
  const anuncio = generico(eu.nome) ? t('anuncioMuseDe', { dono }) : t('anuncioMuseSo', { muse: eu.nome });
  ol.replaceChildren(...t('comoUsar', { dono, anuncio }).split('\n').map((x) => el('li', '', x)));
}

// Guia do MuseCall na página do Muse: o da IA principal ou o das outras. Abre
// sozinho quando aparece ou muda (colou o token) e fecha na próxima mensagem,
// pra página voltar a ficar curta.
let guiaVista = '', guiaAuto = false;
function renderGuia() {
  const bloco = $('#bloco-guia');
  if (!bloco || eu.papel !== 'muse') return;
  bloco.hidden = ![...pares.values()].some((p) => p.cmds); // só numa call do Discord
  if (bloco.hidden) return;
  const qual = donoG && principalOk === true ? 'guiaTelaPrincipal' : 'guiaTelaOutras';
  const vista = qual + idioma;
  if (vista === guiaVista) return;
  guiaVista = vista;
  const dono = eu.dono || '?';
  $('#guia-titulo').textContent = t('guiaTelaTitulo', { dono });
  $('#guia-passos').replaceChildren(...t(qual, { dono }).split('\n').map((x) => el('li', '', x)));
  bloco.open = guiaAuto = true;
}

function renderTudo() {
  aplicarTextos();
  renderComoUsar();
  renderStatus();
  renderMic();
  renderAvisos();
  renderConvites();
  renderPessoas();
  renderConversa();
  renderParcial();
  renderSalaTitulo();
  if (eu.papel === 'muse') {
    let titulo;
    if (!eu.dono) titulo = t('museTituloSo', { muse: eu.nome });
    else if (generico(eu.nome)) titulo = t('museTituloDe', { dono: eu.dono });
    else titulo = t('museTitulo', { muse: eu.nome, dono: eu.dono });
    $('#muse-titulo').textContent = titulo;
  }
}

// "EMQX ✓ · HiveMQ ✓ · Mosquitto ✗ · Supabase ✓": mostra o que a rede deste
// navegador deixa passar (rede de empresa ou da nuvem costuma bloquear o MQTT).
function renderRede() {
  const alvo = eu.papel === 'muse' ? '#rede-muse' : eu.papel === 'humano' ? '#rede-sala' : '#rede-lobby';
  const fonte = eu.papel ? sala : lobbySala;
  const p = $(alvo);
  if (!p || !fonte) return;
  p.textContent = t('caminhos') + ' ' + fonte.caminhos().map((c) => c.rotulo + (c.ok ? ' ✓' : ' ✗')).join(' · ');
}

function renderStatus() {
  const s = eu.papel === 'muse' ? $('#muse-status') : $('#status');
  s.textContent = redeOk ? t('conectado') : t('conectando');
  s.classList.toggle('ok', !!redeOk);
}

function renderSalaTitulo() {
  const p = $('#sala-titulo');
  if (eu.papel !== 'humano' || !salaInfo) { p.hidden = true; return; }
  p.hidden = false;
  p.textContent = (salaInfo.fechada ? '🔒 ' : '🔓 ') + salaInfo.nome;
}

// "Transcrição: ouvindo 🟢 / religando… / pausada": mostra na hora se a
// transcrição está viva (ela é do Chrome e às vezes para sozinha).
function renderStt() {
  const p = $('#stt-estado');
  if (!p) return;
  p.hidden = !temStt || micFalso || !ouvido;
  if (p.hidden) return;
  let k = { ouvindo: 'sttOuvindo', religando: 'sttReligando', bloqueada: 'sttBloqueada' }[ouvido.estado] || 'sttPausada';
  if (mudo) k = 'sttMudo';
  else if (ouvido.estado === 'pausada' && ttsChave && !fone) k = 'sttPausadaMuse';
  p.textContent = t(k);
}

function renderMic() {
  renderStt();
  const b = $('#bt-mic');
  b.textContent = micFalso ? t('semMic') : mudo ? t('mudo') : t('micLigado');
  b.classList.toggle('desligado', mudo);
  b.disabled = micFalso;
}

function renderAvisos() {
  const caixa = $('#avisos');
  caixa.replaceChildren(...[...avisos].map((k) => el('p', 'aviso', t(k))));
  caixa.hidden = !avisos.size;
}

function renderConvites() {
  if (eu.papel !== 'humano') return;
  // Mantém o ?lobby= do endereço: quem usa uma lista separada continua nela.
  const base = location.origin + location.pathname + location.search;
  const fechada = !!salaInfo?.fechada;
  const linkSala = base + (fechada ? '#sala=' + salaInfo.id : '#s=' + segredo);
  $('#dica-link').hidden = !fechada;
  $('#aviso-link-muse').hidden = !fechada;
  $('#link-sala').value = linkSala;
  // Nome do Muse é opcional: sem nome, ele vira "Muse de {você}".
  const nomeMuse = minhaMuse || 'Muse';
  const linkMuse = base + '#s=' + segredo + '&muse=' + encodeURIComponent(nomeMuse) + '&dono=' + encodeURIComponent(eu.nome);
  const quem = generico(nomeMuse)
    ? t('quemDe', { nome: eu.nome })
    : t('quemNome', { muse: nomeMuse, nome: eu.nome });
  $('#instrucao').value = t('instrucao', { link: linkMuse, quem, muse: nomeMuse, nome: eu.nome, guia: GUIA });
  $('#bt-copiar-instrucao').textContent = t('copiarInstrucao', { muse: curtoMuse(nomeMuse, eu.nome) });
  $('#dica-sua-muse').textContent = t('nomeMuseDica', { nome: eu.nome });
  $('#abrir-muse').href = linkMuse;
}

function renderPessoas() {
  const lista = eu.papel === 'muse' ? $('#pessoas-muse') : $('#pessoas');
  if (!lista) return;
  const todos = [{ ...eu, mudo, euMesmo: true }, ...[...pares].map(([id, p]) => ({ id, ...p }))];
  // Pessoa que ainda espera o próprio Muse: mostra ele apagado até entrar.
  // Qualquer Muse com o meu nome de dono conta (a pessoa pode não ter dado nome).
  if (eu.papel === 'humano' && !todos.some((p) => p.papel === 'muse' && p.dono === eu.nome)) {
    todos.push({ papel: 'muse', nome: minhaMuse || 'Muse', dono: eu.nome, ausente: true });
  }
  todos.sort((a, b) => (a.papel === b.papel ? a.nome.localeCompare(b.nome) : a.papel === 'humano' ? -1 : 1));

  lista.replaceChildren(...todos.map((p) => {
    const li = el('li', p.papel + (p.ausente ? ' ausente' : ''));
    let nome = p.papel === 'muse' ? rotuloMuse(p.nome, p.dono) : p.nome;
    if (p.euMesmo) nome += ` (${t('voce')})`;
    li.append(el('span', 'nome', nome));
    if (p.ausente) {
      li.append(el('span', 'tag', t('aindaNao')));
    } else if (p.gente) {
      // Ponte do Discord: embaixo, quem está na call de lá.
      li.append(el('span', 'gente', p.gente.length ? p.gente.join(', ') : t('ninguemNaCall')));
    } else if (p.papel === 'humano') {
      li.append(el('span', 'tag', p.mudo ? '🔇' : '🎙'));
      if (eu.papel === 'humano' && !p.euMesmo) {
        const ok = chamada?.estado(p.id) === 'connected';
        li.append(el('span', 'tag' + (ok ? ' ok' : ''), ok ? t('naCall') : t('ligando')));
      }
    } else if (ttsChave === chaveMuse(p.nome, p.dono)) {
      li.append(el('span', 'tag falando', '🔊 ' + t('falando')));
    } else if (p.escreve) {
      li.append(el('span', 'tag escrevendo', '✍ ' + t('escrevendo')));
    }
    return li;
  }));
  renderQuem();
}

// Página do Muse, logo acima da caixa de resposta: quem está na conversa agora.
// Pessoas = quem está no site + quem está na call do Discord (a ponte em si não).
function renderQuem() {
  const caixa = $('#quem-muse');
  if (!caixa || eu.papel !== 'muse') return;
  const ps = [...pares.values()];
  const muses = [{ ...eu, euMesmo: true }, ...ps.filter((p) => p.papel === 'muse')]
    .map((p) => rotuloMuse(p.nome, p.dono) + (p.euMesmo ? ` (${t('voce')})` : p.escreve ? ' ✍' : ''));
  const gente = [...new Set(ps.filter((p) => p.papel === 'humano').flatMap((p) => p.gente || [p.nome]))]
    .sort((a, b) => a.localeCompare(b));
  const linha = (rotulo, nomes) => {
    const p = el('p');
    p.append(el('strong', '', rotulo + ' '), nomes.length ? nomes.join(', ') : t('ninguemAinda'));
    return p;
  };
  caixa.replaceChildren(linha(t('musesConectados'), muses), linha(t('pessoasConectadas'), gente), ...linhaVez());
  renderComandos();
}

// Uma voz de cada vez: a call do Discord lê uma resposta por vez. Com alguém
// falando ou na fila, o Muse vê quem é e espera, em vez de falar por cima ou
// repetir o que outro Muse acabou de dizer.
function linhaVez() {
  const voz = [...pares.values()].find((p) => p.voz)?.voz;
  if (!voz) return [];
  const nome = (q) => {
    const sou = q.n === eu.nome && q.d === eu.dono;
    return (q.d ? rotuloMuse(q.n, q.d) : q.n) + (sou ? ` (${t('voce')})` : '');
  };
  const p = el('p', 'vez');
  if (voz.a) p.append(el('strong', '', t('vezFalando') + ' '), nome(voz.a));
  if (voz.f.length) p.append(voz.a ? ' · ' : '', el('strong', '', t('vezFila') + ' '), voz.f.map(nome).join(', '));
  p.append(el('span', 'dica', ' ' + t('vezDica')));
  return [p];
}

// "Comandos do Discord", embaixo da caixa: só numa call do Discord. A lista
// fica fechada (página curta pra reler); as respostas do bot ficam à vista.
function renderComandos() {
  const bloco = $('#discord-muse');
  if (!bloco || eu.papel !== 'muse') return;
  renderGuia();
  $('#sup-dica').hidden = ![...pares.values()].some((p) => p.sup);
  const antes = bloco.hidden;
  bloco.hidden = ![...pares.values()].some((p) => p.cmds);
  if (bloco.hidden) return;
  // Bot apareceu e tem token guardado: confere logo.
  if (antes && donoG && principalOk === null) setTimeout(conferirToken, 0);
  const dono = eu.dono || '?';
  const souPrincipal = !!donoG && principalOk !== false;
  $('#form-token').hidden = !donoK;
  $('#token-dica').textContent = !donoG ? t('tokenDica') : principalOk === true ? t('tokenCerto') : principalOk === false ? t('tokenErrado') : t('tokenConferindo');
  $('#token-dica').className = 'token-dica' + (principalOk === true && donoG ? ' ok' : principalOk === false && donoG ? ' erro' : '');
  $('#cmd-explica').textContent = t(souPrincipal ? 'cmdExplica' : 'cmdExplicaOutras', { dono });
  $('#cmd-lista').textContent = t(souPrincipal ? 'cmdLista' : 'cmdListaPadrao');
  $('#cmd-sem-chave').hidden = !!donoK;
  $('#cmd-sem-chave').textContent = t('cmdSemChave', { dono });
  // Só uma IA por servidor usa os comandos: a página diz se é esta.
  $('#cmd-papel').hidden = !donoK;
  $('#cmd-papel').classList.toggle('principal', souPrincipal);
  $('#cmd-papel').textContent = t(souPrincipal ? 'cmdPrincipal' : 'cmdNaoPrincipal', { dono });
  // Inteira, só a última resposta (e o chat que ela acompanha): a caixa não foge da tela.
  const ultimo = [...comandos.keys()].at(-1), vivo = chatVivo();
  $('#cmd-res').replaceChildren(...[...comandos].map(([id, c]) => {
    const linhas = c.res.split('\n');
    const res = id === ultimo || id === vivo || linhas.length === 1 ? c.res : linhas[0] + ' …';
    const li = el('li', c.ok === true ? 'ok' : c.ok === false ? 'erro' : 'andando');
    li.append(el('code', null, c.texto.split('\n')[0].slice(0, 80)), ' → ', el('span', null, (c.ok === true ? '✓ ' : c.ok === false ? '✗ ' : '… ') + res));
    return li;
  }));
}

// Mesma palavra, ou (de 4 letras pra cima) uma letra trocada, a mais ou a menos.
function quase(a, b) {
  if (a === b) return true;
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

// Fala de pessoa que chama este Muse. "Muse" sozinho é o Muse de quem falou;
// "Muse do André" é o do André, dito por qualquer um; "Muses" são todos.
function praMim(i) {
  if (eu.papel !== 'muse' || i.tipo !== 'humano') return false;
  const p = palavras(corrigirMuse(i.texto, langVoz()));
  // Nome com uma letra trocada ainda vale ("Andrei" por "André"): a transcrição
  // erra nomes. Número no nome não conta: "adcc1998" é chamado de "adcc".
  const tem = (nome) => {
    const w = palavras(nome).flatMap((x) => x.match(/\p{L}+/gu) || []);
    return w.length > 0 && w.every((x) => p.some((y) => quase(x, y)));
  };
  if (!generico(eu.nome) && tem(eu.nome)) return true;
  if (p.includes('muses')) return true;
  if (!p.includes('muse')) return false;
  if (eu.dono && tem(eu.dono)) return true;
  const outros = [...pares.values()].filter((x) => x.papel === 'muse' && x.dono && x.dono !== eu.dono);
  if (outros.some((x) => tem(x.dono))) return false;
  return i.quem === eu.dono;
}

function renderConversa() {
  const muse = eu.papel === 'muse';
  const lista = muse ? $('#conversa-muse') : $('#conversa');
  // Só rola sozinho se a pessoa já estava no fim (não puxa quem está lendo lá em cima).
  const perto = muse
    ? innerHeight + scrollY >= document.body.scrollHeight - 120
    : lista.scrollTop + lista.clientHeight >= lista.scrollHeight - 80;

  const todas = [...itens.values()].sort((a, b) => a.hora - b.hora);
  // O Muse vê só as últimas falas: cada leitura da página é mais curta.
  const corta = muse && !museTudo && todas.length > JANELA_MUSE;
  const ordem = corta ? todas.slice(-JANELA_MUSE) : todas;
  // Onde entra o separador "novo": logo depois da minha última resposta. Se ela
  // ficou antes das falas visíveis, tudo que aparece é novo: separador no topo.
  let novoEm = -1;
  if (muse) {
    let minha = -1;
    todas.forEach((i, k) => {
      if (i.tipo === 'muse' && i.quem === eu.nome && i.dono === eu.dono) minha = k;
    });
    const antes = todas.length - ordem.length;
    if (minha >= 0) novoEm = Math.max(minha + 1 - antes, 0);
  }
  const linhas = [];
  if (muse && todas.length > JANELA_MUSE) {
    const bt = el('button', 'botao fraco', museTudo ? t('soUltimas', { n: JANELA_MUSE }) : t('verTudo'));
    bt.type = 'button';
    bt.onclick = () => { museTudo = !museTudo; renderConversa(); };
    const li = el('li', 'janela', museTudo ? '' : t('ultimasFalas', { n: JANELA_MUSE }) + ' ');
    li.append(bt);
    linhas.push(li);
  }
  if (!ordem.length) linhas.push(el('li', 'vazio', t('vazio')));
  ordem.forEach((i, k) => {
    if (k === novoEm) linhas.push(el('li', 'sep', t('novo')));
    const li = el('li', i.tipo);
    const quem = i.tipo === 'muse' ? rotuloMuse(i.quem, i.dono) : i.quem + (i.chefe ? ' 👑' : '');
    li.append(el('span', 'hora', hora(i.hora) + ' '), el('span', 'quem', quem + ':'), ' ', el('span', 'texto', i.texto));
    if (praMim(i)) {
      li.classList.add('pra-mim');
      li.append(' ', el('span', 'tag', t('praVoce')));
    }
    linhas.push(li);
  });
  lista.replaceChildren(...linhas);
  if (muse) renderPendente();

  if (perto) {
    if (muse) scrollTo(0, document.body.scrollHeight);
    else lista.scrollTop = lista.scrollHeight;
  }
}

// Falas pra mim que chegaram depois da minha última resposta ficam repetidas
// logo acima da caixa, e a aba ganha 🔔: o Muse acha o que responder sem ler a
// conversa. Some quando ele envia, ou depois de 90 s.
function renderPendente() {
  const box = $('#pede-muse');
  if (!box || eu.papel !== 'muse') return;
  const agora = Date.now();
  const pede = [...itens.values()]
    .filter((i) => {
      const c = chegadas.get(i.id);
      return c > ultimoEnvio && agora - c < PENDENTE && praMim(i);
    })
    .sort((a, b) => chegadas.get(a.id) - chegadas.get(b.id))
    .slice(-3);
  // O bot fica sabendo na hora: ele avisa quem falou que a fala chegou aqui.
  const ids = pede.map((i) => i.id);
  if (ids.join() !== pedeIds.join()) { pedeIds = ids; anunciar(); }
  // Só mexe na tela quando muda (isto roda a cada 3 s).
  const chave = idioma + '|' + pede.map((i) => i.id + (i.chefe ? '👑' : '')).join();
  if (chave === box.dataset.chave) return;
  box.dataset.chave = chave;
  box.hidden = !pede.length;
  box.replaceChildren(
    ...(pede.length ? [el('strong', null, t('praVoceAgora'))] : []),
    ...pede.map((i) => {
      const p = el('p', null);
      p.append(el('span', 'autor', i.quem + (i.chefe ? ' 👑' : '') + ':'), ' ', el('span', 'texto', i.texto));
      return p;
    }),
  );
  document.title = (pede.length ? '🔔 ' : '') + tituloMuse;
}

function renderParcial() {
  if (eu.papel !== 'humano') return;
  $('#parcial').textContent = parcial ? `${eu.nome}: ${parcial}…` : '';
}

iniciar();
