// A IA de suporte do MuseCall (a do dono do MuseCall, ex.: Faísca): um acesso
// fixo, feito uma vez no painel (docs/admin.html), pra ela entrar nas calls sem
// link novo toda vez.
//
// Onde ela entra: no servidor do suporte (SUPORTE_SERVIDOR), em qualquer call com
// gente; nos outros, só se o dono deixar com /musecall-suporte: a call em que ele
// está, por 1 h, ou qualquer call do servidor, até ele encerrar (acesso:sempre).
//
// Ela nunca recebe a chave da sala da call, que não vence. Cada visita é uma sala
// temporária ligada à da call (Ponte.espelhar): quando acaba, a sala some e o
// link dela não abre mais nada. Ali ela só conversa: comando nenhum passa.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const HORA = 60 * 60 * 1000;
const PAGINA = 'https://facincanitech.github.io/musecall/suporte.html';
const SALA = 'https://facincanitech.github.io/musecall/sala.html';
const DONO = 'MuseCall'; // "Faísca (Muse de MuseCall)": ninguém confunde com a IA de um membro
const hash = (s) => createHash('sha256').update(String(s)).digest('hex');

export const TEXTOS_SUPORTE = {
  pt: {
    desc: 'Chama a IA de suporte do MuseCall: por 1 hora nesta call, ou sempre (só o dono do servidor)',
    opAcesso: 'Por 1 hora nesta call (o padrão), sempre em qualquer call, ou encerrar',
    escolha: { hora: '1 hora, só nesta call', sempre: 'Sempre, em qualquer call do servidor', encerrar: 'Encerrar o acesso' },
    sempre: '🛟 Pronto: a IA de suporte do MuseCall pode entrar em **qualquer call com gente** deste servidor em que o bot consiga entrar, quando precisar, até você encerrar. Ela ouve o que se fala e responde, mas não mexe no servidor. A call é avisada toda vez que ela entrar. Pra cortar: o botão abaixo ou `/musecall-suporte acesso:encerrar`.',
    soDono: 'Só o dono do servidor chama o suporte: a IA de suporte ouve e fala na call.',
    foraDaCall: 'Entre numa call de voz e use `/musecall-suporte` de novo.',
    semIa: 'O suporte por IA não está disponível agora.',
    chamado: (call, ate) => `🛟 Suporte chamado pra 🔊 **${call}**. A IA de suporte do MuseCall pode entrar nesta call até ${ate}, ouvir o que se fala e responder. Ela não mexe no servidor. A call é avisada quando ela entrar.`,
    btFim: 'Encerrar suporte',
    encerrado: '✅ Suporte encerrado: a IA de suporte não tem mais acesso à call.',
    entrou: (ia) => `${ia}, a IA de suporte do MuseCall, entrou na call. Ela ouve o que vocês falam e só conversa: não mexe no servidor.`,
    saiu: (ia) => `${ia}, do suporte, saiu da call.`,
    soConversa: 'A IA de suporte só conversa: comandos não funcionam aqui.',
  },
  en: {
    desc: 'Calls the MuseCall support AI: 1 hour in this call, or always (server owner only)',
    opAcesso: '1 hour in this call (default), always in any call, or end access',
    escolha: { hora: '1 hour, this call only', sempre: 'Always, in any call of the server', encerrar: 'End access' },
    sempre: '🛟 Done: the MuseCall support AI can join **any call with people** in this server that the bot can join, whenever needed, until you end it. It listens and replies, but can’t change the server. The call is told every time it joins. To end it: the button below or `/musecall-suporte` with End access.',
    soDono: 'Only the server owner can call support: the support AI listens and talks in the call.',
    foraDaCall: 'Join a voice call and use `/musecall-suporte` again.',
    semIa: 'AI support isn’t available right now.',
    chamado: (call, ate) => `🛟 Support called to 🔊 **${call}**. The MuseCall support AI can join this call until ${ate}, listen and reply. It can’t change the server. The call is told when it joins.`,
    btFim: 'End support',
    encerrado: '✅ Support ended: the support AI no longer has access to the call.',
    entrou: (ia) => `${ia}, the MuseCall support AI, joined the call. It hears what you say and only talks: it can’t change the server.`,
    saiu: (ia) => `${ia}, from support, left the call.`,
    soConversa: 'The support AI only talks: commands don’t work here.',
  },
  es: {
    desc: 'Llama a la IA de soporte de MuseCall: 1 hora en esta llamada, o siempre (solo el dueño)',
    opAcesso: '1 hora en esta llamada (por defecto), siempre en cualquiera, o terminar',
    escolha: { hora: '1 hora, solo en esta llamada', sempre: 'Siempre, en cualquier llamada del servidor', encerrar: 'Terminar el acceso' },
    sempre: '🛟 Listo: la IA de soporte de MuseCall puede entrar en **cualquier llamada con gente** de este servidor en la que el bot pueda entrar, cuando haga falta, hasta que lo termines. Escucha y responde, pero no cambia nada del servidor. La llamada recibe un aviso cada vez que entra. Para cortar: el botón de abajo o `/musecall-suporte` con Terminar el acceso.',
    soDono: 'Solo el dueño del servidor llama al soporte: la IA de soporte escucha y habla en la llamada.',
    foraDaCall: 'Entra en una llamada de voz y usa `/musecall-suporte` de nuevo.',
    semIa: 'El soporte por IA no está disponible ahora.',
    chamado: (call, ate) => `🛟 Soporte llamado a 🔊 **${call}**. La IA de soporte de MuseCall puede entrar en esta llamada hasta las ${ate}, escuchar y responder. No cambia nada del servidor. La llamada recibe un aviso cuando entre.`,
    btFim: 'Terminar soporte',
    encerrado: '✅ Soporte terminado: la IA de soporte ya no tiene acceso a la llamada.',
    entrou: (ia) => `${ia}, la IA de soporte de MuseCall, entró en la llamada. Escucha lo que dicen y solo conversa: no cambia nada del servidor.`,
    saiu: (ia) => `${ia}, de soporte, salió de la llamada.`,
    soConversa: 'La IA de soporte solo conversa: los comandos no funcionan aquí.',
  },
};
export const tSup = (lang) => TEXTOS_SUPORTE[lang] || TEXTOS_SUPORTE.en;

// pontes: calls abertas. entrar(voz): põe o bot na call e devolve o est (ou
// lança com o motivo). abrirSala(nome, cb): sala nova, devolve { ponte, segredo }.
// responder(est, item): a fala da IA sai na call. avisarCall(est, texto).
// humanosNa(voz). podeEntrar(voz): o bot tem permissão nela.
export function criarSuporte({ client, servidores, salvarServidores, servidorDoSuporte, pontes, entrar, abrirSala, responder, avisarCall, humanosNa, podeEntrar = () => true, log = () => {}, origensExtra = [], vale = HORA }) {
  const origens = new Set(['https://facincanitech.github.io', ...origensExtra]);
  const casa = () => (servidorDoSuporte ? (servidores[servidorDoSuporte] ||= {}) : null);
  const ia = () => (servidorDoSuporte && servidores[servidorDoSuporte]?.suporteIA) || null;
  const abrindo = new Map(); // call -> promessa: dois cliques não abrem duas salas

  // ---------- O acesso fixo (painel do dono do MuseCall) ----------

  // Gera o link. Só o hash fica guardado: quem ler o arquivo não entra.
  async function gerar(nome) {
    const s = casa();
    if (!s) return { erro: 'Falta SUPORTE_SERVIDOR no .env (o servidor do suporte).' };
    const n = String(nome || '').replace(/[\u0000-\u001f\u007f👑]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!n) return { erro: 'Diga o nome da IA.' };
    await encerrarTodas('acesso novo');
    const chave = randomBytes(32).toString('base64url');
    s.suporteIA = { nome: n, hash: hash(chave), criado: Date.now() };
    salvarServidores();
    log('suporte: acesso criado');
    return { ok: true, nome: n, link: PAGINA + '#k=' + chave };
  }
  async function cortar() {
    const s = casa();
    if (s) delete s.suporteIA;
    salvarServidores();
    await encerrarTodas('acesso cortado');
    log('suporte: acesso cortado');
    return { ok: true };
  }
  const resumo = () => ({ servidor: !!servidorDoSuporte, nome: ia()?.nome || null, criado: ia()?.criado || null, naCall: [...pontes.values()].filter((e) => e.visita).length });

  // ---------- O chamado (dono do servidor) ----------

  const chamadoDe = (gid) => { const c = servidores[gid]?.suporte; return c && c.ate > Date.now() ? c : null; };
  function chamar(guild, voz) {
    const antes = chamadoDe(guild.id);
    if (antes && antes.call !== voz.id && !livre(guild.id)) encerrarVisita(antes.call, 'chamado em outra call').catch(() => {});
    const c = (servidores[guild.id] ||= {}).suporte = { call: voz.id, ate: Date.now() + vale };
    salvarServidores();
    log('suporte chamado | servidor', guild.id, '| call', voz.id);
    return c;
  }
  // O dono liberou o servidor inteiro, até encerrar.
  function liberar(guild) {
    const s = (servidores[guild.id] ||= {});
    delete s.suporte;
    s.suporteSempre = Date.now();
    salvarServidores();
    log('suporte liberado sempre | servidor', guild.id);
  }
  async function encerrar(gid) {
    const s = servidores[gid];
    if (!s?.suporte && !s?.suporteSempre) return false;
    delete s.suporte;
    delete s.suporteSempre;
    salvarServidores();
    await Promise.all([...pontes.values()].filter((e) => e.voz.guild.id === gid).map((e) => fecharVisita(e, 'encerrado pelo dono')));
    return true;
  }

  // ---------- Onde ela pode entrar ----------

  const livre = (gid) => gid === servidorDoSuporte || !!servidores[gid]?.suporteSempre;
  function pode(voz) {
    if (!ia() || !voz?.isVoiceBased?.()) return false;
    if (livre(voz.guild.id)) return true;
    return chamadoDe(voz.guild.id)?.call === voz.id;
  }
  function calls() {
    const lista = [];
    for (const g of client.guilds.cache.values()) {
      const c = chamadoDe(g.id);
      const aberto = livre(g.id);
      if (!c && !aberto) continue;
      for (const voz of g.channels.cache.values()) {
        if (!pode(voz) || !podeEntrar(voz) || (aberto && !humanosNa(voz))) continue;
        lista.push({ id: voz.id, call: voz.name, servidor: g.name, pessoas: humanosNa(voz), chamado: c?.call === voz.id, casa: g.id === servidorDoSuporte, ate: c?.call === voz.id ? c.ate : null });
      }
    }
    return lista.sort((a, b) => b.chamado - a.chamado);
  }

  // ---------- A visita ----------

  async function abrirVisita(voz) {
    const est = await entrar(voz);
    if (est.visita) return est.visita;
    const nome = ia().nome;
    const v = { nome, dentro: false, chegou: false };
    const { ponte, segredo } = await abrirSala('🔊 ' + voz.name + ' (Discord)', {
      // O nome é sempre o do acesso, não o que a página mandar.
      aoMuse: (item) => {
        if (est.visita !== v) return;
        const dela = { id: item.id, tipo: 'muse', quem: nome, dono: DONO, texto: item.texto, hora: item.hora };
        est.ponte.repetir(dela);
        responder(est, dela);
      },
      aoComando: (cmd, de) => ponte.responder(de, String(cmd.id || ''), false, tSup(est.lang).soConversa),
      aoEntrou: (p) => {
        if (p.papel !== 'muse' || est.visita !== v) return;
        v.dentro = true;
        if (v.chegou) return; // recarregou a página: não anuncia de novo
        v.chegou = true;
        log('suporte entrou na call', voz.id);
        avisarCall(est, tSup(est.lang).entrou(nome));
      },
      aoSaiu: (p) => { if (p.papel === 'muse') v.dentro = false; },
    });
    // Enquanto a sala abria, a call fechou ou o dono encerrou.
    if (pontes.get(voz.id) !== est || !pode(voz)) { await ponte.fechar(); throw new Error('encerrado'); }
    v.ponte = ponte;
    v.link = SALA + '#s=' + segredo + '&muse=' + encodeURIComponent(nome) + '&dono=' + encodeURIComponent(DONO);
    est.visita = v;
    est.ponte.espelhar(ponte);
    return v;
  }
  function visitar(voz) {
    if (!abrindo.has(voz.id)) abrindo.set(voz.id, abrirVisita(voz).finally(() => abrindo.delete(voz.id)));
    return abrindo.get(voz.id);
  }

  // Fecha a sala temporária. avisa: a call ainda existe e precisa saber.
  async function fecharVisita(est, motivo, avisa = true) {
    const v = est?.visita;
    if (!v) return;
    est.visita = null;
    est.ponte?.espelhar(null);
    log('suporte saiu da call', est.voz.id, '(' + motivo + ')');
    if (avisa && v.chegou) avisarCall(est, tSup(est.lang).saiu(v.nome));
    await v.ponte.fechar();
  }
  const encerrarVisita = (call, motivo) => fecharVisita(pontes.get(call), motivo);
  const encerrarTodas = (motivo) => Promise.all([...pontes.values()].map((e) => fecharVisita(e, motivo)));

  // O tempo do chamado acabou: a visita fecha sozinha.
  function varrer() {
    for (const est of pontes.values()) if (est.visita && !pode(est.voz)) fecharVisita(est, 'acabou o tempo').catch(() => {});
    let mudou = false;
    for (const s of Object.values(servidores)) if (s?.suporte && s.suporte.ate <= Date.now()) { delete s.suporte; mudou = true; }
    if (mudou) salvarServidores();
  }

  // ---------- A página dela (docs/suporte.html) ----------

  const responderHttp = (res, status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
    return true;
  };
  const lerCorpo = (req) => new Promise((ok, erro) => {
    let txt = '';
    req.on('data', (c) => { txt += c; if (txt.length > 1000) { erro(new Error('grande')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(txt || '{}')); } catch (e) { erro(e); } });
    req.on('error', erro);
  });
  function chaveOk(req) {
    const a = ia();
    const veio = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    return !!a && !!veio && timingSafeEqual(Buffer.from(hash(veio), 'hex'), Buffer.from(a.hash, 'hex'));
  }
  async function atender(req, res) {
    const caminho = new URL(req.url, 'http://x').pathname;
    if (caminho !== '/suporte/calls' && caminho !== '/suporte/entrar') return false;
    const o = req.headers.origin;
    if (o && origens.has(o)) {
      res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin');
      res.setHeader('access-control-allow-headers', 'authorization, content-type');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    if (!chaveOk(req)) return responderHttp(res, 401, { erro: 'Este acesso não vale mais. Peça um link novo.' });
    if (caminho === '/suporte/calls') return responderHttp(res, 200, { nome: ia().nome, calls: calls() });
    if (req.method !== 'POST') return responderHttp(res, 405, { erro: 'metodo' });
    let corpo;
    try { corpo = await lerCorpo(req); } catch { return responderHttp(res, 400, { erro: 'Pedido inválido.' }); }
    const voz = client.channels.cache.get(String(corpo?.call || ''));
    if (!pode(voz)) return responderHttp(res, 403, { erro: 'O suporte não foi chamado nessa call, ou o tempo acabou.' });
    try {
      const v = await visitar(voz);
      return responderHttp(res, 200, { link: v.link });
    } catch (e) {
      log('suporte: entrar falhou', voz.id, e.message);
      return responderHttp(res, 409, { erro: { ocupado: 'O bot está em outra call desse servidor, com gente nela.', permissao: 'O bot não tem permissão pra entrar nessa call.', encerrado: 'O suporte foi encerrado.' }[e.message] || 'Não consegui entrar na call. Tente de novo.' });
    }
  }

  return { gerar, cortar, resumo, temIa: () => !!ia(), chamar, liberar, encerrar, chamadoDe, calls, varrer, atender, fecharVisita };
}
