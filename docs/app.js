// MuseCall: sala onde pessoas falam pelo microfone e Muses respondem por escrito.
// Pessoa: chamada de voz + transcrição do próprio microfone + voz das Muses.
// Muse: lê a transcrição e escreve na caixa dela. O site etiqueta quem falou.
import { t, mudarIdioma, aplicarTextos, langVoz, idioma } from './lang.js';
import { Sala, novoSegredo, novoId } from './sala.js';
import { Chamada } from './chamada.js';
import { Ouvido, Falante, temStt } from './voz.js';

const GUIA = 'https://github.com/facincanitech/musecall#pra-muse-guia-completo';
const VIVO = 16000; // sem sinal de presença por 16 s = saiu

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
let parcial = '';
let minhaMuse = localStorage.getItem('musecall.muse') || '';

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
const chaveMuse = (nome, dono) => nome + '\n' + dono;
const rotuloMuse = (nome, dono) => `${nome} (${dono ? t('museDe', { dono }) : 'Muse'})`;

function mostrar(id) {
  for (const s of document.querySelectorAll('.tela')) s.hidden = s.id !== id;
}

// ---------- Entrada ----------

function iniciar() {
  for (const b of document.querySelectorAll('.langs button')) {
    b.onclick = () => { mudarIdioma(b.dataset.l); renderTudo(); };
  }
  addEventListener('hashchange', () => location.reload());
  const p = new URLSearchParams(location.hash.slice(1));
  segredo = p.get('s') || '';
  const muse = limpa(p.get('muse'), 40);
  aplicarTextos();
  if (segredo && muse) return entrarMuse(muse, limpa(p.get('dono'), 40));
  telaEntrada();
}

function telaEntrada() {
  mostrar('tela-entrada');
  $('#convite').hidden = !segredo;
  $('#form-muse-entrada').hidden = !segredo;
  $('#muse-sem-sala').hidden = !!segredo;
  $('#bt-pessoa').dataset.t = segredo ? 'entrar' : 'criar';
  aplicarTextos();
  $('#in-nome').value = localStorage.getItem('musecall.nome') || '';
  $('#in-nome').focus(); // digita o nome e Enter, sem caçar o campo

  $('#form-pessoa').onsubmit = (e) => {
    e.preventDefault();
    const nome = limpa($('#in-nome').value, 40);
    if (!nome) return;
    localStorage.setItem('musecall.nome', nome);
    destravarVoz();
    if (!segredo) {
      segredo = novoSegredo();
      history.replaceState(null, '', '#s=' + segredo);
    }
    entrarPessoa(nome);
  };

  $('#form-muse-entrada').onsubmit = (e) => {
    e.preventDefault();
    const muse = limpa($('#in-muse-nome').value, 40);
    if (!muse) return;
    history.replaceState(null, '', '#s=' + segredo + '&muse=' + encodeURIComponent(muse));
    entrarMuse(muse, '');
  };
}

// O Chrome só deixa o site falar depois de um clique: fala "nada" dentro do clique.
function destravarVoz() {
  if (!globalThis.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}

// ---------- Pessoa ----------

async function entrarPessoa(nome) {
  Object.assign(eu, { papel: 'humano', nome });
  mostrar('tela-sala');
  $('#fone').checked = fone;
  $('#in-sua-muse').value = minhaMuse;

  $('#bt-mic').onclick = () => { mudo = !mudo; ajustarMic(); anunciar(); renderPessoas(); };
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
  copiador('#bt-copiar-instrucao', '#instrucao', () => t('copiarInstrucao', { muse: minhaMuse }));

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch {
    avisos.add('micNegado');
  }
  if (!temStt) avisos.add('semStt');

  falante = new Falante(langVoz(), aoFalarMuse);
  ouvido = new Ouvido(langVoz(), falou, (txt) => { parcial = txt; renderParcial(); }, () => {
    avisos.add('sttNegado');
    renderAvisos();
  });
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
    ajustarMic();
    renderPessoas();
  }, 400);
}

// Sem fone, a voz da Muse sai da caixa de som e entraria de novo pelo
// microfone: na call (eco) e na transcrição (como se a pessoa tivesse falado).
function ajustarMic() {
  const aberto = !mudo && !(ttsChave && !fone);
  stream?.getAudioTracks().forEach((tr) => { tr.enabled = aberto; });
  if (sala) ouvido?.definir(aberto);
  renderMic();
}

function falou(texto) {
  if (mudo || (ttsChave && !fone)) return;
  const item = { id: novoId(), tipo: 'humano', quem: eu.nome, texto: limpa(texto, 2000), hora: Date.now() };
  novoItem(item, false);
  enviar({ t: 'fala', item });
}

function sair() {
  enviar({ t: 'tchau' });
  chamada?.fechar();
  stream?.getTracks().forEach((tr) => tr.stop());
  ouvido?.definir(false);
  globalThis.speechSynthesis?.cancel();
  // Dá tempo do "tchau" sair antes de fechar a conexão.
  setTimeout(() => { sala?.fechar(); location.href = location.pathname; }, 300);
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

async function entrarMuse(muse, dono) {
  Object.assign(eu, { papel: 'muse', nome: muse, dono });
  mostrar('tela-muse');
  document.title = muse + ' · MuseCall';
  $('#guia-muse').href = GUIA;

  $('#form-muse').onsubmit = (e) => {
    e.preventDefault();
    const texto = limpa($('#resposta').value, 1500);
    if (!texto) return;
    if (!redeOk) {
      $('#muse-ok').textContent = t('semConexao');
      return;
    }
    const item = { id: novoId(), tipo: 'muse', quem: eu.nome, dono: eu.dono, texto, hora: Date.now() };
    novoItem(item, false);
    enviar({ t: 'msg', item });
    $('#resposta').value = '';
    $('#muse-ok').textContent = t('enviado');
  };
  $('#resposta').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $('#form-muse').requestSubmit();
    }
  };
  $('#resposta').oninput = () => { $('#muse-ok').textContent = ''; };
  renderTudo();
  await abrirSala();
}

// ---------- Sala ----------

async function abrirSala() {
  sala = await Sala.abrir(segredo, receber, (n) => {
    const antes = redeOk;
    redeOk = n;
    renderStatus();
    if (n > antes) anunciar();
  });
  anunciar();
  setInterval(() => anunciar(), 5000);
  setInterval(varrer, 3000);
  addEventListener('pagehide', () => enviar({ t: 'tchau' }));
}

function enviar(obj) {
  obj.de = eu.id;
  return sala ? sala.enviar(obj) : Promise.resolve(false);
}

// Sinal de presença, a cada 5 s. "r" = resposta a quem chegou (não responder de volta).
function anunciar(resposta = false) {
  enviar({ t: 'oi', papel: eu.papel, nome: eu.nome, dono: eu.dono, mudo, r: resposta ? 1 : 0 });
}

function receber(m) {
  if (!m || typeof m.de !== 'string' || m.de === eu.id) return;
  if (m.t === 'oi') conhecer(m);
  else if (m.t === 'tchau') esquecer(m.de);
  else if (m.t === 'sinal') { if (m.para === eu.id) chamada?.sinal(m.de, m).catch(() => {}); }
  else if (m.t === 'fala' || m.t === 'msg') novoItem(m.item, m.t === 'msg');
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
    visto: Date.now(),
  });
  if (novo) {
    if (!m.r) anunciar(true); // pra quem chegou saber de mim já, sem esperar 5 s
    agendarHistorico(m.de);
  }
  if (papel === 'humano' && eu.papel === 'humano') chamada?.conectar(m.de);
  renderPessoas();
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
  for (const [id, p] of pares) if (agora - p.visto > VIVO) esquecer(id);
}

function validarItem(i) {
  if (!i || typeof i.id !== 'string' || i.id.length > 40) return null;
  const tipo = i.tipo === 'muse' ? 'muse' : 'humano';
  const texto = limpa(i.texto, 2000);
  const quem = limpa(i.quem, 40);
  if (!texto || !quem) return null;
  return {
    id: i.id,
    tipo,
    quem,
    dono: tipo === 'muse' ? limpa(i.dono, 40) : '',
    texto,
    hora: Number.isFinite(i.hora) ? i.hora : Date.now(),
  };
}

function novoItem(bruto, aoVivo) {
  const item = validarItem(bruto);
  if (!item || itens.has(item.id)) return;
  itens.set(item.id, item);
  if (itens.size > 400) itens.delete(itens.keys().next().value);
  renderConversa();
  // Só a pessoa ouve, e só o que chegou agora (histórico não é lido em voz alta).
  if (aoVivo && item.tipo === 'muse' && eu.papel === 'humano') {
    // O computador tem poucas vozes e várias Muses acabam soando iguais:
    // a voz anuncia de quem é a fala antes de ler.
    const anuncio = item.dono
      ? t('anuncioMuse', { muse: item.quem, dono: item.dono })
      : t('anuncioMuseSo', { muse: item.quem });
    falante?.falar(chaveMuse(item.quem, item.dono), anuncio + ' ' + item.texto);
  }
}

// ---------- Tela ----------

function renderTudo() {
  aplicarTextos();
  renderStatus();
  renderMic();
  renderAvisos();
  renderConvites();
  renderPessoas();
  renderConversa();
  renderParcial();
  if (eu.papel === 'muse') {
    $('#muse-titulo').textContent = eu.dono
      ? t('museTitulo', { muse: eu.nome, dono: eu.dono })
      : t('museTituloSo', { muse: eu.nome });
  }
}

function renderStatus() {
  const s = eu.papel === 'muse' ? $('#muse-status') : $('#status');
  s.textContent = redeOk ? t('conectado') : t('conectando');
  s.classList.toggle('ok', !!redeOk);
}

function renderMic() {
  const b = $('#bt-mic');
  b.textContent = mudo ? t('mudo') : t('micLigado');
  b.classList.toggle('desligado', mudo);
}

function renderAvisos() {
  const caixa = $('#avisos');
  caixa.replaceChildren(...[...avisos].map((k) => el('p', 'aviso', t(k))));
  caixa.hidden = !avisos.size;
}

function renderConvites() {
  if (eu.papel !== 'humano') return;
  const linkSala = location.origin + location.pathname + '#s=' + segredo;
  $('#link-sala').value = linkSala;
  $('#instrucao-bloco').hidden = !minhaMuse;
  if (!minhaMuse) return;
  const linkMuse = linkSala + '&muse=' + encodeURIComponent(minhaMuse) + '&dono=' + encodeURIComponent(eu.nome);
  $('#instrucao').value = t('instrucao', { link: linkMuse, muse: minhaMuse, nome: eu.nome, guia: GUIA });
  $('#bt-copiar-instrucao').textContent = t('copiarInstrucao', { muse: minhaMuse });
  $('#abrir-muse').href = linkMuse;
}

function renderPessoas() {
  const lista = eu.papel === 'muse' ? $('#pessoas-muse') : $('#pessoas');
  if (!lista) return;
  const todos = [{ ...eu, mudo, euMesmo: true }, ...[...pares].map(([id, p]) => ({ id, ...p }))];
  // Pessoa que ainda espera a própria Muse: mostra ela apagada até entrar.
  if (eu.papel === 'humano' && minhaMuse
    && !todos.some((p) => p.papel === 'muse' && p.nome === minhaMuse && p.dono === eu.nome)) {
    todos.push({ papel: 'muse', nome: minhaMuse, dono: eu.nome, ausente: true });
  }
  todos.sort((a, b) => (a.papel === b.papel ? a.nome.localeCompare(b.nome) : a.papel === 'humano' ? -1 : 1));

  lista.replaceChildren(...todos.map((p) => {
    const li = el('li', p.papel + (p.ausente ? ' ausente' : ''));
    let nome = p.papel === 'muse' ? rotuloMuse(p.nome, p.dono) : p.nome;
    if (p.euMesmo) nome += ` (${t('voce')})`;
    li.append(el('span', 'nome', nome));
    if (p.ausente) {
      li.append(el('span', 'tag', t('aindaNao')));
    } else if (p.papel === 'humano') {
      li.append(el('span', 'tag', p.mudo ? '🔇' : '🎙'));
      if (eu.papel === 'humano' && !p.euMesmo) {
        const ok = chamada?.estado(p.id) === 'connected';
        li.append(el('span', 'tag' + (ok ? ' ok' : ''), ok ? t('naCall') : t('ligando')));
      }
    } else if (ttsChave === chaveMuse(p.nome, p.dono)) {
      li.append(el('span', 'tag falando', '🔊 ' + t('falando')));
    }
    return li;
  }));
}

function renderConversa() {
  const muse = eu.papel === 'muse';
  const lista = muse ? $('#conversa-muse') : $('#conversa');
  // Só rola sozinho se a pessoa já estava no fim (não puxa quem está lendo lá em cima).
  const perto = muse
    ? innerHeight + scrollY >= document.body.scrollHeight - 120
    : lista.scrollTop + lista.clientHeight >= lista.scrollHeight - 80;

  const ordem = [...itens.values()].sort((a, b) => a.hora - b.hora);
  let ultimaMinha = -1;
  if (muse) {
    ordem.forEach((i, k) => {
      if (i.tipo === 'muse' && i.quem === eu.nome && i.dono === eu.dono) ultimaMinha = k;
    });
  }
  const linhas = [];
  if (!ordem.length) linhas.push(el('li', 'vazio', t('vazio')));
  ordem.forEach((i, k) => {
    if (muse && ultimaMinha >= 0 && k === ultimaMinha + 1) linhas.push(el('li', 'sep', t('novo')));
    const li = el('li', i.tipo);
    const quem = i.tipo === 'muse' ? rotuloMuse(i.quem, i.dono) : i.quem;
    li.append(el('span', 'hora', hora(i.hora) + ' '), el('span', 'quem', quem + ':'), ' ', el('span', 'texto', i.texto));
    linhas.push(li);
  });
  lista.replaceChildren(...linhas);

  if (perto) {
    if (muse) scrollTo(0, document.body.scrollHeight);
    else lista.scrollTop = lista.scrollHeight;
  }
}

function renderParcial() {
  if (eu.papel !== 'humano') return;
  $('#parcial').textContent = parcial ? `${eu.nome}: ${parcial}…` : '';
}

iniciar();
