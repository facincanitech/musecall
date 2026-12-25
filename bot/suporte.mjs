// A IA de suporte do MuseCall (a do dono do MuseCall, ex.: Faísca): um acesso
// fixo, feito uma vez no painel (docs/admin.html), pra ela entrar nas calls sem
// link novo toda vez.
//
// Onde ela entra: no servidor do suporte (SUPORTE_SERVIDOR), em qualquer call com
// gente; nos outros, só se o dono deixar com /musecall-suporte: a call em que ele
// está, por 1 h (assistido), ou qualquer call do servidor, sem prazo, até ele
// encerrar (livre, acesso:sempre).
// Servidor novo: quem está numa call aberta a todos também pode chamar, pelo
// ticket (tickets.mjs), depois que o aviso (com o botão de desligar) chegou no
// dono. Sem ninguém chamar, ela não entra. E qualquer um na call tira ela.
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
    desc: 'Chama a IA de suporte do MuseCall: livre ou assistido (só o dono do servidor)',
    opAcesso: 'Livre: ela entra quando precisar. Assistido: só na call que você chamar, por 1 hora',
    escolha: { call: 'Assistido: ela entra só na call que eu chamar, por 1 hora', sempre: 'Livre: ela entra quando precisar, sem comando', encerrar: 'Encerrar o acesso' },
    sempre: '🛟 Suporte **livre**: a IA de suporte do MuseCall pode entrar em **qualquer call com gente** deste servidor em que o bot consiga entrar, quando precisar, até você encerrar. Ela ouve o que se fala e responde, mas não mexe no servidor. A call é avisada toda vez que ela entrar. Pra cortar: o botão abaixo ou `/musecall-suporte acesso:encerrar`.',
    porTexto: '🎟️ Prefere por texto? Abra um ticket: a conversa fica num canal privado aqui, e quem responde é a equipe do MuseCall, no servidor dela.',
    soDono: 'Só o dono do servidor chama o suporte: a IA de suporte ouve e fala na call.',
    soComando: '✅ Suporte **assistido**: agora a IA de suporte só entra quando chamarem. Quando precisar, entre numa call e use `/musecall-suporte`.',
    foraDaCall: 'Entre numa call de voz e use `/musecall-suporte` de novo.',
    semIa: 'O suporte por IA não está disponível agora.',
    chamado: (call, ate) => `🛟 Suporte **assistido** chamado pra 🔊 **${call}**. A IA de suporte do MuseCall pode entrar nesta call até ${ate}, ouvir o que se fala e responder. Ela não mexe no servidor. A call é avisada quando ela entrar.`,
    instalado: (dono) => `🛟 <@${dono}>, o MuseCall tem uma **IA de suporte** que tira dúvida por voz. Ela só entra numa call daqui **quando alguém chama**: você, com \`/musecall-suporte\`, ou quem estiver numa call **aberta a todos** e pedir por um ticket. Ela ouve a call pra poder responder, mas não mexe no servidor. A call é avisada quando ela entra, e qualquer um na call pode tirar ela. Quer que só você possa chamar? Clique no botão. Pra falar com a gente por texto, abra um ticket no botão.`,
    btDesligar: 'Só eu posso chamar',
    soVoce: '✅ Pronto: agora só você chama a IA de suporte neste servidor, com `/musecall-suporte`.',
    btSair: 'Tirar a IA de suporte da call',
    soNaCall: 'Só quem está na call pode tirar a IA de suporte.',
    tirada: '✅ A IA de suporte saiu da call.',
    chameiDono: 'Chamei o responsável pelo MuseCall. Avise a pessoa que ele vai ver.',
    jaChamei: 'O responsável já foi chamado há pouco.',
    semMotivo: 'Escreva o resumo junto: /chamar o que está acontecendo',
    chamarFalhou: 'Não consegui avisar o responsável. Peça pra pessoa abrir um ticket.',
    btFim: 'Encerrar suporte',
    encerrado: '✅ Suporte encerrado: a IA de suporte não tem mais acesso à call.',
    entrou: (ia) => `${ia}, a IA de suporte do MuseCall, entrou na call. Ela ouve o que vocês falam e só conversa: não mexe no servidor.`,
    saiu: (ia) => `${ia}, do suporte, saiu da call.`,
    soConversa: 'A IA de suporte só conversa: comandos não funcionam aqui.',
  },
  en: {
    desc: 'Calls the MuseCall support AI: free or assisted (server owner only)',
    opAcesso: 'Free: it joins when needed. Assisted: just the call you pick, for 1 hour',
    escolha: { call: 'Assisted: it joins just the call I pick, for 1 hour', sempre: 'Free: it joins when needed, no command', encerrar: 'End access' },
    sempre: '🛟 **Free** support: the MuseCall support AI can join **any call with people** in this server that the bot can join, whenever needed, until you end it. It listens and replies, but can’t change the server. The call is told every time it joins. To end it: the button below or `/musecall-suporte` with End access.',
    porTexto: '🎟️ Prefer text? Open a ticket: the conversation stays in a private channel here, and the MuseCall team replies from its own server.',
    soDono: 'Only the server owner can call support: the support AI listens and talks in the call.',
    soComando: '✅ **Assisted** support: the support AI now joins only when called. When you need it, join a call and use `/musecall-suporte`.',
    foraDaCall: 'Join a voice call and use `/musecall-suporte` again.',
    semIa: 'AI support isn’t available right now.',
    chamado: (call, ate) => `🛟 **Assisted** support called to 🔊 **${call}**. The MuseCall support AI can join this call until ${ate}, listen and reply. It can’t change the server. The call is told when it joins.`,
    instalado: (dono) => `🛟 <@${dono}>, MuseCall has a **support AI** that answers questions by voice. It only joins a call here **when someone calls it**: you, with \`/musecall-suporte\`, or someone in a call that is **open to everyone** who asks through a ticket in the MuseCall server. It listens to the call so it can reply, but can’t change the server. The call is told when it joins, and anyone in the call can remove it. Want only you to be able to call it? Click the button. To reach us by text, open a ticket with the button.`,
    btDesligar: 'Only I can call it',
    soVoce: '✅ Done: now only you can call the support AI in this server, with `/musecall-suporte`.',
    btSair: 'Remove the support AI from the call',
    soNaCall: 'Only people in the call can remove the support AI.',
    tirada: '✅ The support AI left the call.',
    chameiDono: 'I called the person in charge of MuseCall. Tell them it will be seen.',
    jaChamei: 'The person in charge was called a moment ago.',
    semMotivo: 'Write the summary with it: /chamar what is going on',
    chamarFalhou: 'I couldn’t reach the person in charge. Ask them to open a ticket.',
    btFim: 'End support',
    encerrado: '✅ Support ended: the support AI no longer has access to the call.',
    entrou: (ia) => `${ia}, the MuseCall support AI, joined the call. It hears what you say and only talks: it can’t change the server.`,
    saiu: (ia) => `${ia}, from support, left the call.`,
    soConversa: 'The support AI only talks: commands don’t work here.',
  },
  es: {
    desc: 'Llama a la IA de soporte de MuseCall: libre o asistido (solo el dueño)',
    opAcesso: 'Libre: entra cuando haga falta. Asistido: solo donde la llames, 1 hora',
    escolha: { call: 'Asistido: entra solo donde la llame, por 1 hora', sempre: 'Libre: entra cuando haga falta, sin comando', encerrar: 'Terminar el acceso' },
    sempre: '🛟 Soporte **libre**: la IA de soporte de MuseCall puede entrar en **cualquier llamada con gente** de este servidor en la que el bot pueda entrar, cuando haga falta, hasta que lo termines. Escucha y responde, pero no cambia nada del servidor. La llamada recibe un aviso cada vez que entra. Para cortar: el botón de abajo o `/musecall-suporte` con Terminar el acceso.',
    porTexto: '🎟️ ¿Prefieres por texto? Abre un ticket: la conversación queda en un canal privado aquí, y el equipo de MuseCall responde desde su servidor.',
    soDono: 'Solo el dueño del servidor llama al soporte: la IA de soporte escucha y habla en la llamada.',
    soComando: '✅ Soporte **asistido**: la IA de soporte ahora solo entra cuando la llamen. Cuando la necesites, entra en una llamada y usa `/musecall-suporte`.',
    foraDaCall: 'Entra en una llamada de voz y usa `/musecall-suporte` de nuevo.',
    semIa: 'El soporte por IA no está disponible ahora.',
    chamado: (call, ate) => `🛟 Soporte **asistido** llamado a 🔊 **${call}**. La IA de soporte de MuseCall puede entrar en esta llamada hasta las ${ate}, escuchar y responder. No cambia nada del servidor. La llamada recibe un aviso cuando entre.`,
    instalado: (dono) => `🛟 <@${dono}>, MuseCall tiene una **IA de soporte** que resuelve dudas por voz. Solo entra en una llamada de aquí **cuando alguien la llama**: tú, con \`/musecall-suporte\`, o quien esté en una llamada **abierta a todos** y lo pida con un ticket en el servidor de MuseCall. Escucha la llamada para poder responder, pero no cambia nada del servidor. La llamada recibe un aviso cuando entra, y cualquiera en la llamada puede sacarla. ¿Quieres que solo tú puedas llamarla? Haz clic en el botón. Para escribirnos, abre un ticket con el botón.`,
    btDesligar: 'Solo yo puedo llamarla',
    soVoce: '✅ Listo: ahora solo tú llamas a la IA de soporte en este servidor, con `/musecall-suporte`.',
    btSair: 'Sacar a la IA de soporte de la llamada',
    soNaCall: 'Solo quien está en la llamada puede sacar a la IA de soporte.',
    tirada: '✅ La IA de soporte salió de la llamada.',
    chameiDono: 'Llamé al responsable de MuseCall. Dile a la persona que lo va a ver.',
    jaChamei: 'El responsable ya fue llamado hace poco.',
    semMotivo: 'Escribe el resumen junto: /chamar qué está pasando',
    chamarFalhou: 'No pude avisar al responsable. Pide a la persona que abra un ticket.',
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
// responder(est, item): a fala da IA sai na call. avisarCall(est, texto, botao):
// botao = com o de tirar a IA. avisarDono(voz, motivo): ela não deu conta.
// humanosNa(voz). podeEntrar(voz): o bot tem permissão nela. aberta(voz): todo
// mundo do servidor pode ver e entrar nela.
export function criarSuporte({ client, servidores, salvarServidores, servidorDoSuporte, pontes, entrar, abrirSala, responder, avisarCall, humanosNa, podeEntrar = () => true, aberta = () => true, avisarDono = async () => false, log = () => {}, origensExtra = [], vale = HORA }) {
  const origens = new Set(['https://facincanitech.github.io', ...origensExtra]);
  const casa = () => (servidorDoSuporte ? (servidores[servidorDoSuporte] ||= {}) : null);
  const ia = () => (servidorDoSuporte && servidores[servidorDoSuporte]?.suporteIA) || null;
  const tiradas = new Map(); // call -> até quando ela não volta (pediram pra sair)
  const chamouDono = new Map(); // call -> quando
  let tickets = null; // tickets.mjs, ligado depois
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
    tiradas.delete(voz.id);
    if (antes && antes.call !== voz.id && !livre(guild.id)) encerrarVisita(antes.call, 'chamado em outra call').catch(() => {});
    const c = (servidores[guild.id] ||= {}).suporte = { call: voz.id, desde: Date.now(), ate: Date.now() + vale };
    salvarServidores();
    log('suporte chamado | servidor', guild.id, '| call', voz.id);
    return c;
  }
  // O dono liberou o servidor inteiro, até encerrar.
  function liberar(guild) {
    const s = (servidores[guild.id] ||= {});
    delete s.suporte;
    for (const [id, x] of tiradas) if (x.gid === guild.id) tiradas.delete(id);
    s.suporteSempre = Date.now();
    salvarServidores();
    log('suporte liberado sempre | servidor', guild.id);
  }
  // Voltou pro assistido. Devolve se estava livre.
  function soComando(guild) {
    const s = servidores[guild.id];
    if (!s?.suporteSempre) return false;
    delete s.suporteSempre;
    salvarServidores();
    log('suporte assistido | servidor', guild.id);
    varrer(); // onde ela estava pelo livre, sai
    return true;
  }
  // Quem pode chamar a IA pra esta call pelo ticket.
  function podeChamar(uid, voz) {
    const g = voz.guild;
    return livre(g.id) || uid === g.ownerId || (!!servidores[g.id]?.suportePadrao && aberta(voz));
  }
  // Alguém na call pediu pra ela sair: ela sai, e só volta se chamarem de novo.
  async function tirar(voz) {
    tiradas.set(voz.id, { gid: voz.guild.id, ate: Date.now() + vale });
    const s = servidores[voz.guild.id];
    if (s?.suporte?.call === voz.id) { delete s.suporte; salvarServidores(); }
    await encerrarVisita(voz.id, 'tirada por quem está na call');
  }
  // Servidor novo: vale depois do aviso, uma vez só. Quem desligou e pôs o bot de
  // novo continua desligado.
  const jaAvisou = (gid) => !!servidores[gid]?.suporteAvisado;
  function instalar(guild) {
    const s = (servidores[guild.id] ||= {});
    if (s.suporteAvisado) return;
    s.suporteAvisado = Date.now();
    s.suportePadrao = true;
    salvarServidores();
    log('suporte ligado na instalação | servidor', guild.id);
  }
  async function encerrar(gid) {
    const s = servidores[gid];
    if (!s?.suporte && !s?.suporteSempre && !s?.suportePadrao) return false;
    delete s.suportePadrao;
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
    if (tiradas.get(voz.id)?.ate > Date.now()) return false;
    if (livre(voz.guild.id)) return true;
    return chamadoDe(voz.guild.id)?.call === voz.id;
  }
  // Chamaram e ela ainda não entrou (pro e-mail). pedido: o que está guardado.
  const chamadosSemVisita = () => [...client.guilds.cache.values()].flatMap((g) => {
    const pedido = chamadoDe(g.id), voz = pedido && g.channels.cache.get(pedido.call);
    return voz && pode(voz) && !pontes.get(voz.id)?.visita ? [{ pedido, call: voz.name, servidor: g.name }] : [];
  });
  function calls() {
    const lista = [];
    for (const g of client.guilds.cache.values()) {
      const c = chamadoDe(g.id);
      const aberto = livre(g.id);
      if (!c && !aberto) continue;
      for (const voz of g.channels.cache.values()) {
        if (!pode(voz) || !podeEntrar(voz) || (c?.call !== voz.id && !humanosNa(voz))) continue;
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
      // O único comando dela: /chamar, quando não dá conta.
      aoComando: async (cmd, de) => {
        const t = tSup(est.lang), diz = (ok, x) => ponte.responder(de, String(cmd.id || ''), ok, x);
        const m = /^\/chamar\b\s*([\s\S]*)/i.exec(String(cmd.texto || ''));
        if (!m || est.visita !== v) return diz(false, t.soConversa);
        const motivo = m[1].replace(/\s+/g, ' ').trim().slice(0, 500);
        if (!motivo) return diz(false, t.semMotivo);
        if (Date.now() - (chamouDono.get(voz.id) || 0) < 10 * 60 * 1000) return diz(false, t.jaChamei);
        chamouDono.set(voz.id, Date.now());
        const foi = await avisarDono(voz, motivo).catch(() => false);
        if (!foi) chamouDono.delete(voz.id);
        return diz(!!foi, foi ? t.chameiDono : t.chamarFalhou);
      },
      aoEntrou: (p) => {
        if (p.papel !== 'muse' || est.visita !== v) return;
        v.dentro = true;
        if (v.chegou) return; // recarregou a página: não anuncia de novo
        v.chegou = true;
        log('suporte entrou na call', voz.id);
        avisarCall(est, tSup(est.lang).entrou(nome), true);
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
    for (const est of pontes.values()) if (est.visita && !pode(est.voz)) fecharVisita(est, 'acabou o acesso').catch(() => {});
    let mudou = false;
    for (const s of Object.values(servidores)) if (s?.suporte && s.suporte.ate <= Date.now()) { delete s.suporte; mudou = true; }
    if (mudou) salvarServidores();
    for (const [id, x] of tiradas) if (x.ate <= Date.now()) tiradas.delete(id);
  }

  // ---------- A página dela (docs/suporte.html) ----------

  const responderHttp = (res, status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
    return true;
  };
  const lerCorpo = (req) => new Promise((ok, erro) => {
    let txt = '';
    req.on('data', (c) => { txt += c; if (txt.length > 9000) { erro(new Error('grande')); req.destroy(); } });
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
    if (!['/suporte/calls', '/suporte/entrar', '/suporte/ticket'].includes(caminho)) return false;
    const o = req.headers.origin;
    if (o && origens.has(o)) {
      res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin');
      res.setHeader('access-control-allow-headers', 'authorization, content-type');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    if (!chaveOk(req)) return responderHttp(res, 401, { erro: 'Este acesso não vale mais. Peça um link novo.' });
    if (caminho === '/suporte/calls') return responderHttp(res, 200, { nome: ia().nome, calls: calls(), tickets: (await tickets?.lista()) || [] });
    if (req.method !== 'POST') return responderHttp(res, 405, { erro: 'metodo' });
    let corpo;
    try { corpo = await lerCorpo(req); } catch { return responderHttp(res, 400, { erro: 'Pedido inválido.' }); }
    if (caminho === '/suporte/ticket') {
      const { status = 200, ...r } = tickets ? await tickets.agir(corpo || {}).catch((e) => { log('ticket falhou', e.message); return { status: 500, erro: 'O Discord não aceitou. Tente de novo.' }; }) : { status: 404, erro: 'Sem tickets aqui.' };
      return responderHttp(res, status, r);
    }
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

  return { gerar, cortar, resumo, temIa: () => !!ia(), nomeIa: () => ia()?.nome || null, ligarTickets: (t) => { tickets = t; }, podeChamar, chamadosSemVisita, tirar, chamar, liberar, soComando, instalar, jaAvisou, encerrar, chamadoDe, calls, varrer, atender, fecharVisita };
}
