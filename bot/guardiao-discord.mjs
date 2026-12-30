// Guardião no Discord: ouve o que vira texto na call (e o chat da call), julga
// com o Llama Guard e sobe a escada do jeito que o dono configurou (guardiao.mjs
// tem a config, a escada e os textos). Também entra sozinho nas calls (modos
// Sentinela e Ronda), solta o mute de 5 min e apaga os trechos de 7 dias.
// Nunca grava no diário o que foi dito nem o nome da pessoa: só ids e tipos.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits as P } from 'discord.js';
import { novoId } from '../docs/sala.js';
import {
  comPadrao, configPadrao, criarFichas, criarVigia, degrau, falta, guardarTrecho, lerPedido, nomesCats, resumo, suspeito, tg,
} from './guardiao.mjs';
import { limpa } from './ponte.mjs';

const MUTE = 5 * 60 * 1000;
const TRECHO_FICA = 7 * 24 * 3600 * 1000;
const MESMA_BRONCA = 30 * 1000; // a mesma pessoa de novo em menos de 30 s: não sobe a escada
const CUIDADO_DE_NOVO = 2 * 3600 * 1000; // contatos de apoio pra mesma pessoa: no máximo a cada 2 h
const PEDIDO_LEVE = 10 * 60 * 1000; // "confirma o aviso?" depois de 10 min não serve mais
const PEDIDO_PUNIR = 24 * 3600 * 1000;
const RONDA_CADA = 15 * 60 * 1000;
const RONDA_FICA = 3 * 60 * 1000;
// Sentinela e Ronda não entram em call quando a transcrição do dia passou disso
// (a cota grátis é uns 200 min por dia, dividida com o /musecall).
const MAX_MIN_GUARDA = 150;
const RECENTES = 5;
const PAUSA = 30 * 60 * 1000; // tiraram o Guardião da call com /musecall-sair: ele não volta nela por 30 min

export function criarGuardiao({
  client, log, servidores, salvarServidores, pontes, falar, ouvido, conta, token, vigia: vigiaPronto,
  visitar = async () => {}, sairDaCall = async () => {}, humanosNa = () => 0, full = () => true,
  // O MuseGuard (museguard.mjs), se o servidor tiver: { tem(gid), pode(voz), est(gid), visitar(voz), sair(est, motivo), convite() }
  guarda = { tem: () => false, convite: () => '' },
}) {
  const vigia = vigiaPronto || criarVigia({ conta, token, log });
  const fichas = criarFichas();
  const ultimo = new Map(); // "servidor:pessoa" -> hora da última ocorrência contada
  const cuidados = new Map(); // "servidor:pessoa" -> hora dos últimos contatos de apoio
  const pedidos = new Map(); // id -> ocorrência esperando o dono
  const recentes = new Map(); // servidor -> [{ h, nome, cats, passo }] (só na memória, sem o que foi dito)
  const rondas = new Map(); // servidor -> { ultima, visitadas: Map(call -> hora) }
  const pausas = new Map(); // call -> até quando o Guardião não entra nela

  const cfgDe = (gid) => ({ ...configPadrao(), ...(servidores[gid]?.guardiao || {}) });
  // O Guardião é do plano Plus: fora dele, a config fica guardada, mas ele não age.
  const ligadoEm = (gid) => { const g = cfgDe(gid); return g.ligado && !falta(g).length && full(gid); };
  function guardar(gid, mud) {
    const s = (servidores[gid] ||= {});
    s.guardiao = { ...cfgDe(gid), ...mud };
    salvarServidores();
    return s.guardiao;
  }
  const dados = (gid) => ((servidores[gid] ||= {}).guardiao ||= configPadrao());

  // Onde vai o registro: o #muse-comandos; sem ele, o canal do /registro; sem
  // ele também, o canal dos Muses da call.
  function canalRegistro(guild, est) {
    const s = servidores[guild.id] || {};
    return (s.canais?.comandos && guild.channels.cache.get(s.canais.comandos))
      || (s.registro && guild.channels.cache.get(s.registro)) || est?.texto || null;
  }

  // ---------- Ouvir ----------

  // Uma fala (transcrita ou escrita no chat da call) de membro. Só o que passa no
  // pré-filtro vai pro Llama Guard.
  async function ouvir(est, membro, texto) {
    const guild = est.voz.guild;
    if (!vigia || !membro || membro.user?.bot || !texto || !ligadoEm(guild.id) || !suspeito(texto)) return null;
    let v;
    try {
      v = await vigia.julgar([texto]);
    } catch (e) {
      log('guardião: julgar falhou', e.message);
      return null;
    }
    if (!v || v.seguro) return null;
    return ocorrencia(est, membro, texto, v.cats);
  }

  async function ocorrencia(est, membro, texto, cats) {
    const guild = est.voz.guild, gid = guild.id, k = gid + ':' + membro.id, agora = Date.now();
    const g = cfgDe(gid);
    const t = tg(est.lang);
    const nome = limpa(membro.displayName || membro.user?.username || '?', 40);
    const tipos = nomesCats(cats, est.lang);
    if (degrau(1, cats).passo === 'cuidado') {
      if (agora - (cuidados.get(k) || 0) < CUIDADO_DE_NOVO) return 'cuidado-repetido';
      cuidados.set(k, agora);
      const foi = await membro.send({ content: t.dmCuidado(guild.name), allowedMentions: { parse: [] } }).then(() => true, () => false);
      log('guardião: ocorrência | servidor', gid, '| autolesão | contatos de apoio', foi ? 'enviados' : 'não deu (privado fechado)');
      lembrar(gid, nome, tipos, t.fiz.cuidado);
      await postar(guild, est, { content: t.linha(nome, tipos, foi ? t.fiz.cuidado : t.naoDeu.avisoPrivado) + '\n' + t.cuidadoDono });
      return 'cuidado';
    }
    // O dono do servidor não tem como ser moderado (e é quem decide).
    if (membro.id === guild.ownerId) return null;
    if (agora - (ultimo.get(k) || 0) < MESMA_BRONCA) return 'repetido';
    ultimo.set(k, agora);
    const n = fichas.anotar(gid, membro.id, agora);
    const { passo, punir } = degrau(n, cats);
    const leve = passo === 'punir' ? 'tirar' : passo; // no último degrau, tira da call enquanto o dono decide
    const trecho = guardarTrecho(g, passo) ? limpa(texto, 400) : '';
    log('guardião: ocorrência | servidor', gid, '|', cats.join(','), '| degrau', n, '|', passo, '| nível', g.nivel);
    if (g.nivel === 'conta') {
      const feito = await fazer(est, membro, leve, tipos);
      lembrar(gid, nome, tipos, feito);
      await postar(guild, est, {
        content: t.linha(nome, tipos, feito) + (punir ? '\n' + t.pedePunir(guild.ownerId) : ''),
        trecho, pedido: punir ? { est, membro, nome, tipos, leve: null, punir: true } : null,
      });
      return leve;
    }
    // Nível "dono": nada sem ele. Sugere o passo (e a punição, se for o caso).
    lembrar(gid, nome, tipos, t.sugiro(t.passo[leve]));
    await postar(guild, est, {
      content: t.linha(nome, tipos, t.sugiro(t.passo[leve])) + '\n' + (punir ? t.pedePunir(guild.ownerId) : t.pedePasso(guild.ownerId)),
      trecho, pedido: { est, membro, nome, tipos, leve, punir },
    });
    return 'pedido:' + leve;
  }

  function lembrar(gid, nome, cats, passo) {
    const l = recentes.get(gid) || [];
    l.push({ h: Date.now(), nome, cats, passo });
    recentes.set(gid, l.slice(-RECENTES));
  }

  // ---------- Agir ----------

  // Um passo leve. Devolve o texto do que foi feito (ou do que não deu).
  async function fazer(est, membro, passo, tipos) {
    const guild = est.voz.guild;
    const t = tg(est.lang);
    const motivo = 'MuseCall Guardião: ' + tipos;
    const dm = (content) => membro.send({ content, allowedMentions: { parse: [] } }).then(() => true, () => false);
    const call = membro.voice?.channel;
    const pode = (perm) => call && call.permissionsFor(guild.members.me)?.has(perm);
    try {
      if (passo === 'avisoCall') {
        falar(est, t.avisoCall(limpa(membro.displayName, 40)));
        return t.fiz.avisoCall;
      }
      if (passo === 'avisoPrivado') {
        return (await dm(t.dmAviso(guild.name, tipos, t.passo.mutar))) ? t.fiz.avisoPrivado : t.naoDeu.avisoPrivado;
      }
      if (passo === 'mutar') {
        if (!call) return t.naoDeu.foraDaCall;
        if (!pode(P.MuteMembers)) return t.naoDeu.mutar;
        await membro.voice.setMute(true, motivo);
        const d = dados(guild.id);
        (d.mutados ||= {})[membro.id] = Date.now() + MUTE;
        salvarServidores();
        await dm(t.dmMutado(guild.name, tipos));
        return t.fiz.mutar;
      }
      if (passo === 'tirar') {
        if (!call) return t.naoDeu.foraDaCall;
        if (!pode(P.MoveMembers)) return t.naoDeu.tirar;
        await membro.voice.disconnect(motivo);
        await dm(t.dmTirado(guild.name, tipos));
        return t.fiz.tirar;
      }
    } catch (e) {
      log('guardião: passo falhou |', passo, '|', e.message);
      return t.falhou(e.message);
    }
    return '';
  }

  // Posta no registro. Com pedido, vai com os botões pro dono (só ele clica).
  async function postar(guild, est, { content, trecho = '', pedido = null }) {
    const canal = canalRegistro(guild, est);
    if (!canal) return null;
    const t = tg(est.lang);
    let components = [];
    let id = null;
    if (pedido) {
      id = novoId();
      const linha = new ActionRowBuilder();
      if (pedido.leve) linha.addComponents(new ButtonBuilder().setCustomId('mg:passo:' + id).setLabel(t.btFazer(t.passo[pedido.leve])).setStyle(ButtonStyle.Primary));
      if (pedido.punir) {
        linha.addComponents(
          new ButtonBuilder().setCustomId('mg:castigo:' + id).setLabel(t.btCastigo).setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId('mg:expulsar:' + id).setLabel(t.btExpulsar).setStyle(ButtonStyle.Danger),
        );
      }
      linha.addComponents(new ButtonBuilder().setCustomId('mg:nao:' + id).setLabel(t.btNao).setStyle(ButtonStyle.Secondary));
      components = [linha];
    }
    let msg;
    try {
      msg = await canal.send({ content: content.slice(0, 2000), components, allowedMentions: { users: pedido ? [guild.ownerId] : [] } });
    } catch (e) {
      log('guardião: registro falhou', e.message);
      return null;
    }
    if (trecho) {
      // O trecho vai numa mensagem à parte, que some em 7 dias (o registro fica).
      const m2 = await canal.send({ content: t.trecho(trecho).slice(0, 2000), reply: { messageReference: msg.id, failIfNotExists: false }, allowedMentions: { parse: [] } }).catch(() => null);
      if (m2) {
        const d = dados(guild.id);
        (d.trechos ||= []).push({ c: canal.id, m: m2.id, ate: Date.now() + TRECHO_FICA });
        salvarServidores();
      }
    }
    if (pedido) {
      const p = { ...pedido, msg, base: content, lang: est.lang, gid: guild.id };
      p.timer = setTimeout(() => {
        if (!pedidos.delete(id)) return;
        msg.edit({ content: (p.base + '\n' + t.expirou).slice(0, 2000), components: [] }).catch(() => {});
      }, pedido.punir ? PEDIDO_PUNIR : PEDIDO_LEVE);
      pedidos.set(id, p);
    }
    return msg;
  }

  // Botões do registro ("mg:passo|castigo|expulsar|nao:id"): só o dono do servidor.
  async function aoBotao(i) {
    const [, escolha, id] = i.customId.split(':');
    const p = pedidos.get(id);
    if (!p) return i.update({ components: [] }).catch(() => {}); // já acabou (ou o bot reiniciou)
    const t = tg(p.lang);
    if (i.user.id !== i.guild?.ownerId) return i.reply({ content: t.soDonoBotao, flags: MessageFlags.Ephemeral }).catch(() => {});
    pedidos.delete(id);
    clearTimeout(p.timer);
    const membro = await i.guild.members.fetch(p.membro.id).catch(() => null);
    let fim;
    try {
      if (escolha === 'nao') fim = t.deixou;
      else if (!membro) fim = t.falhou(t.naoDeu.foraDaCall);
      else if (escolha === 'passo') fim = t.feito(await fazer(p.est, membro, p.leve, p.tipos));
      else if (escolha === 'castigo') {
        await membro.timeout(60 * 60 * 1000, 'MuseCall Guardião (o dono confirmou): ' + p.tipos);
        fim = t.feito(t.castigou);
      } else if (escolha === 'expulsar') {
        await membro.kick('MuseCall Guardião (o dono confirmou): ' + p.tipos);
        fim = t.feito(t.expulsou);
      }
    } catch (e) {
      fim = t.falhou(e.message);
    }
    log('guardião: o dono escolheu |', escolha, '| servidor', p.gid);
    return i.update({ content: (p.base + '\n' + fim).slice(0, 2000), components: [] }).catch(() => {});
  }

  // ---------- Mute de 5 min e trechos de 7 dias ----------

  async function soltar(guild, uid) {
    const d = servidores[guild.id]?.guardiao;
    if (!d?.mutados?.[uid] || Date.now() < d.mutados[uid]) return;
    const vs = guild.voiceStates.cache.get(uid);
    if (!vs?.channelId) return; // fora da call: solta quando ela voltar (o Discord só desmuta quem está numa call)
    if (vs.serverMute) {
      try { await vs.setMute(false, 'MuseCall Guardião: acabaram os 5 min'); } catch (e) { log('guardião: soltar mute falhou', e.message); return; }
    }
    delete d.mutados[uid];
    salvarServidores();
  }

  async function arrumar() {
    for (const [gid, s] of Object.entries(servidores)) {
      const d = s?.guardiao;
      if (!d) continue;
      const guild = client.guilds.cache.get(gid);
      for (const uid of Object.keys(d.mutados || {})) {
        if (!guild) delete d.mutados[uid];
        else await soltar(guild, uid);
      }
      const vencidos = (d.trechos || []).filter((x) => Date.now() >= x.ate);
      if (!vencidos.length) continue;
      d.trechos = d.trechos.filter((x) => Date.now() < x.ate);
      salvarServidores();
      for (const x of vencidos) {
        const canal = guild?.channels.cache.get(x.c);
        await canal?.messages.delete(x.m).catch(() => {});
      }
    }
  }

  // Alguém entrou numa call: se o mute dela já venceu, solta.
  function aoMudarVoz(antes, depois) {
    if (depois.channelId && servidores[depois.guild.id]?.guardiao?.mutados?.[depois.id]) soltar(depois.guild, depois.id).catch(() => {});
  }

  // ---------- Sentinela e Ronda ----------

  const semCota = () => !ouvido || ouvido.parado?.() || ouvido.minutosHoje() >= MAX_MIN_GUARDA;

  // As calls onde o Guardião pode entrar: com 2 pessoas ou mais, fora a de AFK
  // e palco, e onde o bot pode ver, entrar e falar.
  function callsComGente(guild) {
    const eu = guild.members.me, dele = guarda.tem(guild.id);
    const pode = (c) => (dele ? guarda.pode(c) : c.permissionsFor(eu)?.has([P.ViewChannel, P.Connect, P.Speak]));
    return [...guild.channels.cache.values()]
      .filter((c) => c.type === ChannelType.GuildVoice && c.id !== guild.afkChannelId && !(Date.now() < (pausas.get(c.id) || 0)) && pode(c) && !(dele && comMuseCall(c)))
      .map((c) => ({ c, n: humanosNa(c) }))
      .filter((x) => x.n >= 2);
  }

  // O MuseCall já está nela com os Muses: ele mesmo modera, o MuseGuard não precisa ir.
  const comMuseCall = (c) => { const e = pontes.get(c.id); return !!e?.conexao && !e.soGuarda; };

  async function patrulhar() {
    for (const guild of client.guilds.cache.values()) {
      const g = cfgDe(guild.id);
      const dele = guarda.tem(guild.id);
      const meu = [...pontes.values()].find((e) => e.voz.guild.id === guild.id && e.conexao);
      // O MuseGuard chegou no servidor: a ronda passa pra ele.
      if (dele && meu?.soGuarda) await sairDaCall(meu.voz.id, 'guardião: agora é o MuseGuard');
      const est = dele ? guarda.est(guild.id) : meu;
      const vigiando = est?.soGuarda;
      const sair = (motivo) => (dele ? guarda.sair(est, motivo) : sairDaCall(est.voz.id, motivo));
      if (dele && est && comMuseCall(est.voz)) { await sair('guardião: o MuseCall está nesta call'); continue; }
      // Guardião desligado, em manual ou sem cota: sai das calls onde entrou sozinho.
      if (!g.ligado || falta(g).length || g.modo === 'manual' || semCota() || !full(guild.id)) {
        if (vigiando) await sair('guardião: ' + (semCota() ? 'sem cota de transcrição' : !full(guild.id) ? 'fora do plano Plus' : 'desligado'));
        continue;
      }
      const r = rondas.get(guild.id) || { ultima: 0, visitadas: new Map() };
      rondas.set(guild.id, r);
      if (est) {
        if (!vigiando) continue; // chamaram o bot com /musecall: o Guardião modera ali mesmo
        if (g.modo === 'ronda' && Date.now() - (est.guardaDesde || 0) >= RONDA_FICA) { await sair('guardião: fim da ronda'); continue; }
        // Sentinela numa call que esvaziou, com outra cheia: troca de call.
        if (g.modo === 'sentinela' && humanosNa(est.voz) < 2 && callsComGente(guild).some((x) => x.c.id !== est.voz.id)) await sair('guardião: troca de call');
        continue;
      }
      if (g.modo === 'ronda' && Date.now() - r.ultima < RONDA_CADA) continue;
      const opcoes = callsComGente(guild);
      if (!opcoes.length) continue;
      // Sentinela: a call com mais gente. Ronda: a visitada há mais tempo.
      opcoes.sort((x, y) => (g.modo === 'ronda' ? (r.visitadas.get(x.c.id) || 0) - (r.visitadas.get(y.c.id) || 0) : 0) || y.n - x.n);
      const alvo = opcoes[0].c;
      r.ultima = Date.now();
      r.visitadas.set(alvo.id, Date.now());
      log('guardião: entrando na call', alvo.id, '|', g.modo, '| pessoas:', opcoes[0].n);
      await (dele ? guarda.visitar : visitar)(alvo).catch((e) => log('guardião: entrar na call falhou', alvo.id, e.message));
    }
  }

  const pausar = (callId) => pausas.set(callId, Date.now() + PAUSA);

  let relogios = [];
  function comecar() {
    relogios.push(setInterval(() => patrulhar().catch((e) => log('guardião: patrulha falhou', e.message)), 60 * 1000));
    relogios.push(setInterval(() => arrumar().catch((e) => log('guardião: arrumar falhou', e.message)), 30 * 1000));
  }
  function parar() { relogios.forEach(clearInterval); relogios = []; }

  // ---------- Config: /musecall-guardiao (dono) e /guardiao (IA principal) ----------

  function status(gid, lang) {
    const t = tg(lang);
    const g = cfgDe(gid);
    const hora = new Intl.DateTimeFormat('en-GB', { timeZone: servidores[gid]?.fuso || 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const lista = (recentes.get(gid) || []).map((x) => t.recente(hora.format(x.h), x.nome, x.cats, x.passo));
    return t.status(g, falta(g), lista) + (g.ligado && !full(gid) ? '\n' + t.paradoFull : '')
      + (!guarda.convite() || !g.ligado || g.modo === 'manual' ? '' : '\n' + (guarda.tem(gid) ? t.temGuard : t.convite(guarda.convite())));
  }

  // O dono mudou pelo /musecall-guardiao: { ligado } (e, por código, modo, nivel e registro).
  function configurarDono(gid, mud, lang) {
    const t = tg(lang);
    const veio = Object.fromEntries(Object.entries(mud).filter(([, v]) => v !== null && v !== undefined));
    if (!full(gid) && !('ligado' in veio && !veio.ligado)) return t.paradoFull; // no Grátis não liga nem mostra a config velha
    if (!Object.keys(veio).length) return status(gid, lang) + '\n' + t.comoMudar; // só olhar
    let novo = { ...cfgDe(gid), ...veio };
    if ('ligado' in veio) novo = comPadrao(novo);
    // No nível por conta, o registro que o dono escolheu vale como a escolha da IA (ela pode mudar depois).
    if (mud.registro && novo.nivel === 'conta') novo.registroIa = mud.registro;
    const faltam = falta(novo);
    let aviso = '';
    if (novo.ligado && faltam.length) {
      novo.ligado = false;
      aviso = t.naoLiga(faltam.map((f) => t.falta[f]).join(', ')) + '\n\n';
    }
    guardar(gid, novo);
    log('guardião configurado pelo dono | servidor', gid, '|', novo.ligado ? 'ligado' : 'desligado', '|', novo.modo, novo.nivel, novo.registro);
    if (novo.ligado) patrulhar().catch(() => {});
    return aviso + status(gid, lang);
  }

  // /guardiao da IA principal (comandos.mjs passa o ctx). Mudar a config espera
  // o dono confirmar; o registro no nível "por conta" é escolha dela.
  async function comando(ctx) {
    const { args, guild, lang, cmd } = ctx;
    const t = tg(lang);
    const pedido = lerPedido(args);
    if (pedido.status) return { ok: true, texto: status(guild.id, lang) + (falta(cfgDe(guild.id)).length ? t.dica : '') };
    if (pedido.erro) return { ok: false, texto: t.naoEntendi(limpa(pedido.erro, 30)) + t.uso };
    if ('perdoar' in pedido) {
      if (!pedido.perdoar) return { ok: false, texto: t.usoPerdoar };
      const achado = await ctx.acharPessoa(pedido.perdoar);
      if (achado.erro) return { ok: false, texto: achado.erro };
      const m = achado.membro;
      const tinha = fichas.perdoar(guild.id, m.id);
      ultimo.delete(guild.id + ':' + m.id);
      return { ok: true, texto: tinha ? t.perdoado(m.displayName) : t.semFicha(m.displayName) };
    }
    const atual = cfgDe(guild.id);
    const mud = { ...pedido.mudar };
    // No nível por conta, "trecho"/"sem" é a escolha da IA: vale na hora.
    const nivel = mud.nivel || atual.nivel;
    if (mud.registro && nivel === 'conta') {
      const v = mud.registro;
      delete mud.registro;
      if (!Object.keys(mud).length) {
        guardar(guild.id, { registroIa: v });
        log('guardião: registro escolhido pela IA | servidor', guild.id, '|', v);
        return { ok: true, texto: t.registroIa(v) };
      }
      mud.registroIa = v;
    }
    let novo = { ...atual, ...mud };
    if ('ligado' in mud) novo = comPadrao(novo);
    const faltam = falta(novo);
    if (novo.ligado && faltam.length) return { ok: false, texto: t.naoLiga(faltam.map((f) => t.falta[f]).join(', ')) + t.dica };
    return {
      confirmar: {
        acao: t.acaoConfig(resumo(novo, lang)),
        fazer: () => {
          guardar(guild.id, novo);
          log('guardião configurado pela IA principal (o dono confirmou) | servidor', guild.id, '|', novo.ligado ? 'ligado' : 'desligado', '|', novo.modo, novo.nivel);
          if (novo.ligado) patrulhar().catch(() => {});
          return t.salvo + '\n' + status(guild.id, lang);
        },
      },
    };
  }

  // A configuração guiada: o que a IA principal precisa perguntar ao dono.
  const dica = (gid, lang) => (falta(cfgDe(gid)).length ? tg(lang).dica : '');

  return {
    ouvir, ocorrencia, aoBotao, aoMudarVoz, patrulhar, arrumar, comecar, parar, pausar, status, configurarDono, comando, dica,
    ligadoEm, cfgDe, textos: tg, pedidos,
  };
}
