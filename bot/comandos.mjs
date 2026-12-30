// Executa no Discord os comandos que os Muses mandam pela página (o que não
// depende do Discord fica no acoes.mjs).
// O Muse escreve "/postar geral | texto"; a página assina com a chave pessoal do
// dono (vem no link que só o dono recebeu) e manda pro bot. Aqui o bot confere a
// assinatura, acha o dono no servidor e só faz o que o dono poderia fazer. O que
// mexe no servidor (canais, regras, moderação…) espera o dono clicar em
// Confirmar no Discord: qualquer um na call pode pedir besteira pro Muse dos outros.
// Um bot, várias IAs, e só uma executa: a IA principal do servidor, que o dono
// do servidor marca com /musecall-principal. Ela ganha uma chave só dela (g= no
// link) e assina os comandos com ela também. As outras conversam e leem (só
// /ajuda e /canais). Todo comando fica no diário e no histórico do servidor
// (/musecall-log), sem o texto no diário.
// Também: boas-vindas a quem entra, lembretes na hora marcada e a ata no fim da call.
import { randomInt, timingSafeEqual } from 'node:crypto';
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, GuildScheduledEventEntityType,
  GuildScheduledEventPrivacyLevel, MessageFlags, OverwriteType, PermissionFlagsBits as P, Routes, WebhookClient,
} from 'discord.js';
import { assinarAtivacao, assinarComando, chavePessoal, conferirAparelho, novoId } from '../docs/sala.js';
import {
  DESLIGAR, LIGAR, LIVRES, MODERACAO, NINGUEM, NO_GRATIS, PEDE_CONFIRMACAO, SEM_DONO, SERVIDOR, criarPintor, criarRedator, escolherCanal, escolherCargo,
  escolherEvento, escolherPessoa, fusoPadrao, fusoValido, lerComando, lerQuando, limpaLinhas, mostrarHora, normNome,
  lerAlvo, lerApagar, lerCor, lerLento, quebrarRegras, ta,
} from './acoes.mjs';
import { LEITURA_EXTRA, criarExtras } from './acoes-extra.mjs';
import { AUTONOMIAS, lerConfig, tc } from './config.mjs';
import { itemDe, modoDe, nivelDe, textoPraIa } from './permissoes.mjs';
import { TEXTOS_GUARDIAO, falta as faltaGuardiao } from './guardiao.mjs';
import { limpa, rotuloMuse } from './ponte.mjs';
import { opcoesDeVoz } from './vozes.mjs';

const POSTAVEL = new Set([ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice]);
const VOZ = new Set([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);
const IMAGENS_DIA = 25; // o limite grátis do Cloudflare é dividido com a transcrição
const LEMBRETES_MAX = 25;
const CONVERSA_MAX = 4000; // falas guardadas por call pro resumo e a ata (só na memória)
// Fala do dono do servidor na call que ainda vale como "ele está pedindo".
const DONO_RECENTE = 2 * 60 * 1000;
const HISTORICO_MAX = 40; // comandos guardados por servidor pro /musecall-log
const SIMBOLO = { ok: '✓', recusado: '✗', aguardando: '…', confirmado: '✅', cancelado: '❌', expirou: '⌛', falhou: '⚠️', auto: '⚡', marcada: '⭐', tirada: '☆', ativada: '🔒' };
const MARCACOES = new Set(['marcada', 'tirada', 'ativada']); // no histórico: o que o dono fez com a flag

const nomeCanal = (c) => (c.isVoiceBased() ? '🔊 ' : '#') + c.name;

export function criarComandos({ client, log, servidores, salvarServidores, salvarCanais, pontes, falar, nomeWebhook, imagemMuse, conta, token, trocarVoz = () => {}, vozNatural = () => true, viuPrincipal = () => {}, fusoServ = (guild) => fusoPadrao(guild.preferredLocale), guardiao = null, full = () => true, textoPlano = () => '', porMinuto = 15 }) {
  const pintor = criarPintor({ conta, token, log });
  const redator = criarRedator({ conta, token, log });
  const vistos = new Set(); // comandos já feitos (a mesma mensagem chega por vários caminhos)
  const porDono = new Map(); // id do dono -> horas dos últimos comandos
  const pedidos = new Map(); // id -> ação esperando o dono confirmar
  const webhooks = new Map(); // id do canal -> WebhookClient (fora o canal dos Muses)
  let imagens = { dia: '', n: 0 };

  const serv = (gid) => (servidores[gid] ||= {});
  const fusoDe = (guild) => serv(guild.id).fuso || fusoServ(guild);
  // O #muse-comandos (privado) que o bot cria ao entrar no servidor: pedidos de
  // confirmação, registro do que as IAs pedem e backups.
  const canalComandos = (guild) => {
    const id = servidores[guild.id]?.canais?.comandos;
    return (id && guild.channels.cache.get(id)) || null;
  };
  // O #muse-log: o registro do que as IAs pedem. Sem ele (servidor de antes dele,
  // ou apagado), vai pro #muse-comandos, como antes.
  const canalLog = (guild) => {
    const id = servidores[guild.id]?.canais?.log;
    return (id && guild.channels.cache.get(id)) || canalComandos(guild);
  };

  async function assinaturaOk(cfg, cmd) {
    if (!cfg.chave || !/^\d{5,25}$/.test(cmd.u || '') || typeof cmd.sig !== 'string') return false;
    const esperado = Buffer.from(await assinarComando(await chavePessoal(cfg.chave, cmd.u), cmd));
    const veio = Buffer.from(cmd.sig);
    return veio.length === esperado.length && timingSafeEqual(veio, esperado);
  }

  // ---------- IA principal e histórico ----------

  const principalDe = (guild) => {
    const pr = servidores[guild.id]?.principal;
    // O servidor mudou de dono: a flag morre. No Grátis não tem principal: a marca
    // fica guardada e volta a valer se ele assinar.
    return pr && pr.uid === guild.ownerId && full(guild.id) ? pr : null;
  };

  const igual = (a, b) => {
    const x = Buffer.from(String(a)), y = Buffer.from(String(b));
    return x.length === y.length && timingSafeEqual(x, y);
  };
  const tokenOk = async (pr, cmd) => typeof cmd.sg === 'string' && igual(cmd.sg, await assinarComando(pr.token, cmd));

  // 'ok' (é a IA principal, no navegador dela), 'sem' (o servidor não tem
  // principal), 'outra' (é outra IA, ou sem token), 'velha' (token errado ou de
  // antes de o dono marcar de novo), 'usado' (token certo, mas já preso a outro
  // navegador) ou 'ativar' (token certo, ainda sem navegador: só o /principal
  // com a chave do navegador ativa).
  async function comoPrincipal(guild, cmd) {
    const pr = principalDe(guild);
    if (!pr) return 'sem';
    if (cmd.u !== pr.uid || normNome(cmd.quem) !== normNome(pr.ia)) return 'outra';
    if (pr.pk && typeof cmd.sa === 'string' && await conferirAparelho(pr.pk, cmd, cmd.sa)) return 'ok';
    if (!(await tokenOk(pr, cmd))) return typeof cmd.sg === 'string' ? 'velha' : 'outra';
    return pr.pk ? 'usado' : 'ativar';
  }

  // Primeiro uso do token: prende a IA principal à chave pública do navegador
  // dela. O token assina a pública (ninguém troca no caminho) e a secreta assina
  // o comando (o navegador tem mesmo a secreta).
  async function ativarPrincipal(guild, cmd) {
    const pr = principalDe(guild);
    if (!pr || pr.pk || typeof cmd.pk !== 'string' || !/^[\w-]{80,100}$/.test(cmd.pk) || typeof cmd.sk !== 'string') return false;
    if (!igual(cmd.sk, await assinarAtivacao(pr.token, cmd, cmd.pk))) return false;
    if (typeof cmd.sa !== 'string' || !(await conferirAparelho(cmd.pk, cmd, cmd.sa))) return false;
    pr.pk = cmd.pk;
    pr.ativada = Date.now();
    historico(guild.id, { ia: pr.ia, c: 'principal', st: 'ativada' });
    log('IA principal ativada num navegador | servidor', guild.id);
    return true;
  }

  // Navegador novo da IA principal (o dela fechou, ou ela voltou de outro
  // aparelho): token certo e chave nova. O dono confirma uma vez no Discord e o
  // token passa pra este navegador; até lá, nada muda. Token vazado sozinho não
  // serve: sem o clique do dono, ninguém vira a principal.
  async function navegadorNovoOk(guild, cmd) {
    const pr = principalDe(guild);
    if (!pr?.pk || typeof cmd.pk !== 'string' || !/^[\w-]{80,100}$/.test(cmd.pk) || cmd.pk === pr.pk || typeof cmd.sk !== 'string') return false;
    if (!igual(cmd.sk, await assinarAtivacao(pr.token, cmd, cmd.pk))) return false;
    return typeof cmd.sa === 'string' && await conferirAparelho(cmd.pk, cmd, cmd.sa);
  }

  const trocas = new Map(); // id do servidor -> { pk, id do pedido }: um pedido por navegador novo
  async function pedirNavegadorNovo(ctx, dica) {
    const { guild, a, cmd, de, dono, est, rotulo } = ctx;
    const pr = principalDe(guild);
    const aviso = a.aguardandoNavegador(dono.displayName, nomeCanal(canalComandos(guild) || est.texto));
    const ja = trocas.get(guild.id);
    if (ja && ja.pk === cmd.pk && pedidos.has(ja.id)) {
      // A página recarregou: o mesmo pedido, e a resposta vai pra página nova.
      Object.assign(pedidos.get(ja.id), { de, cmdId: cmd.id });
      return est.ponte.responder(de, cmd.id, null, aviso);
    }
    const token = pr.token;
    const acao = a.acao.navegadorNovo(pr.ia);
    auditar(est, rotulo, 'principal', 'aguardando', acao);
    const id = await pedirConfirmacao(ctx, {
      acao,
      fazer: () => {
        const agora = principalDe(guild);
        if (!agora || agora.token !== token) throw new Error(a.principalTrocada);
        agora.pk = cmd.pk;
        agora.ativada = Date.now();
        trocas.delete(guild.id);
        historico(guild.id, { ia: agora.ia, c: 'principal', st: 'ativada' });
        log('IA principal num navegador novo (o dono confirmou) | servidor', guild.id);
        return a.principalAtivada(agora.ia) + dica;
      },
    }, aviso);
    trocas.set(guild.id, { pk: cmd.pk, id });
  }

  // Token da IA principal: 12 letras e números (sem I, L, O, 0 e 1, que se
  // confundem), uns 59 bits. Vai pro dono numa mensagem só dele, e a IA cola na
  // página: nunca fica no link.
  const LETRAS_TOKEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const novoToken = () => Array.from({ length: 12 }, () => LETRAS_TOKEN[randomInt(LETRAS_TOKEN.length)]).join('');

  // Só o dono do servidor chama (o bot confere antes). Marcar de novo troca o
  // token: a IA que tinha a flag perde. ia vazio tira a flag. Devolve o token.
  function marcarPrincipal(guild, uid, ia) {
    const s = serv(guild.id);
    if (!ia) {
      s.principal = null;
      historico(guild.id, { ia: '', c: 'principal', st: 'tirada' });
      log('IA principal tirada | servidor', guild.id);
      return null;
    }
    const token = novoToken();
    s.principal = { token, ia, uid, desde: Date.now(), ...(s.principal?.casa ? { casa: s.principal.casa } : {}) }; // pk: o navegador que usou o token (no primeiro uso)
    historico(guild.id, { ia, c: 'principal', st: 'marcada' });
    log('IA principal marcada | servidor', guild.id);
    return token;
  }

  function historico(gid, e) {
    const s = serv(gid);
    s.historico ||= [];
    s.historico.push({ h: Date.now(), ...e });
    if (s.historico.length > HISTORICO_MAX) s.historico.splice(0, s.historico.length - HISTORICO_MAX);
    salvarServidores();
  }

  // Todo comando de IA: no diário (quem, qual, como acabou; nunca o texto) e no
  // histórico do servidor (com a primeira linha da resposta do bot).
  // No Discord, o registro vai pro #muse-log: o que foi feito ou recusado na
  // hora. O que pede confirmação já aparece no próprio pedido no #muse-comandos
  // (que muda pra ✅, ❌ ou ⌛), e /ajuda e /canais aceitos não enchem o canal.
  function auditar(est, quem, nome, st, res = '', { postar = true } = {}) {
    log(`comando /${nome} | ${quem} | call ${est.voz.id} | ${st}`);
    const r = limpa(String(res || '').split('\n')[0], 100);
    historico(est.voz.guild.id, { ia: limpa(quem, 80), c: nome, st, r });
    if (!postar || ['aguardando', 'confirmado', 'cancelado', 'expirou'].includes(st) || (st === 'ok' && LIVRES.has(nome))) return;
    canalLog(est.voz.guild)?.send({ content: `${SIMBOLO[st] || '·'} **${limpa(quem, 80)}** /${nome}${r ? ' → ' + r : ''}`.slice(0, 2000), allowedMentions: { parse: [] } })
      .catch((e) => log('registro no canal de comandos falhou', e.message));
  }

  // O /musecall-log: a IA principal e os últimos comandos, cabendo numa mensagem.
  function verHistorico(guild, lang) {
    const a = ta(lang);
    const pr = principalDe(guild);
    const hora = new Intl.DateTimeFormat('en-GB', { timeZone: fusoDe(guild), day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const linhas = (servidores[guild.id]?.historico || []).map((e) => {
      const oQue = e.c === 'principal' && MARCACOES.has(e.st) ? (e.st === 'marcada' ? a.histMarcou(e.ia) : e.st === 'ativada' ? a.histAtivou(e.ia) : a.histTirou) : `${e.ia} /${e.c}`;
      return `\`${hora.format(e.h).replace(', ', ' ')}\` ${SIMBOLO[e.st] || '·'} ${oQue}${e.r ? ' → ' + e.r : ''}`;
    });
    while (linhas.join('\n').length > 1700) linhas.shift();
    return `${a.histTitulo}\n${pr ? a.histPrincipal(pr.ia) : a.histSemPrincipal}\n\n${linhas.join('\n') || a.histVazio}`;
  }

  // No máximo porMinuto (15: dá pra IA organizar um servidor) comandos por minuto por dono.
  function semPressa(uid) {
    const agora = Date.now();
    const h = (porDono.get(uid) || []).filter((x) => agora - x < 60000);
    if (h.length >= porMinuto) return false;
    h.push(agora);
    porDono.set(uid, h);
    return true;
  }

  function cotaImagem() {
    const dia = new Date().toISOString().slice(0, 10);
    if (imagens.dia !== dia) imagens = { dia, n: 0 };
    if (imagens.n >= IMAGENS_DIA) return false;
    imagens.n++;
    return true;
  }

  // O canal pelo nome que o Muse escreveu. "aqui" é o canal dos Muses; "call", a call.
  function canalPedido(ctx, alvo, filtro = null) {
    const soPostar = !filtro;
    filtro ||= (c) => POSTAVEL.has(c.type);
    const { est, a } = ctx;
    const lista = [...ctx.guild.channels.cache.values()].filter(filtro).map((c) => ({ id: c.id, nome: c.name }));
    const r = escolherCanal(lista, alvo);
    if (r.especial === 'aqui') return { canal: est.texto };
    if (r.especial === 'call') return { canal: est.voz };
    if (r.id) return { canal: ctx.guild.channels.cache.get(r.id) };
    if (r.erro === 'varios') return { erro: a.canalVarios(r.nomes) };
    // Tópico (thread) aberto, pra ler e postar nele.
    const t = escolherCanal([...ctx.guild.channels.cache.values()].filter((c) => c.isThread?.() && !c.archived && !filtro(c)).map((c) => ({ id: c.id, nome: c.name })), alvo);
    if (t.id && soPostar) return { canal: ctx.guild.channels.cache.get(t.id) };
    return { erro: a.canalNenhum(limpa(alvo, 60)), nenhum: true };
  }

  // A pessoa pelo nome: primeiro quem o bot já conhece (quem está em call, quem
  // escreveu), depois a busca do Discord (acha pelo começo do nome).
  async function acharPessoa(ctx, alvo) {
    const { guild, a } = ctx;
    const daLista = (ms) => [...ms].filter((m) => !m.user.bot).map((m) => ({ id: m.id, nomes: [m.displayName, m.user.username, m.user.globalName] }));
    let r = escolherPessoa(daLista(guild.members.cache.values()), alvo);
    if (r.erro === 'nenhum') {
      const q = limpa(String(alvo).replace(/^@/, ''), 32);
      const achados = q ? await guild.members.search({ query: q, limit: 10 }).catch(() => null) : null;
      if (achados?.size) {
        const lista = daLista(achados.values());
        r = escolherPessoa(lista, alvo);
        if (r.erro === 'nenhum' && lista.length === 1) r = { id: lista[0].id };
      }
    }
    if (r.id) {
      const membro = guild.members.cache.get(r.id) || await guild.members.fetch(r.id).catch(() => null);
      return membro && !membro.user.bot ? { membro } : { erro: a.pessoaNenhuma(limpa(alvo, 40)) };
    }
    return { erro: r.erro === 'varios' ? a.pessoaVarios(r.nomes) : a.pessoaNenhuma(limpa(alvo, 40)) };
  }

  // Quem pode mexer em quem: ninguém mexe no dono do servidor; fora ele, só
  // quem tem cargo mais alto que o da pessoa.
  function acimaDe(quem, alvo) {
    if (alvo.id === alvo.guild.ownerId) return false;
    if (quem.id === quem.guild.ownerId) return true;
    return quem.roles.highest.comparePositionTo(alvo.roles.highest) > 0;
  }

  async function webhookPara(est, canal) {
    if (canal.id === est.texto.id && est.webhook) return est.webhook;
    if (webhooks.has(canal.id)) return webhooks.get(canal.id);
    if (typeof canal.fetchWebhooks !== 'function' || !canal.permissionsFor(canal.guild.members.me)?.has(P.ManageWebhooks)) return null;
    try {
      const todos = await canal.fetchWebhooks();
      let w = todos.find((x) => x.owner?.id === client.user.id && x.token);
      if (!w) w = await canal.createWebhook({ name: 'MuseCall', reason: 'MuseCall: Muse postando a pedido do dono' });
      const c = new WebhookClient({ id: w.id, token: w.token });
      webhooks.set(canal.id, c);
      return c;
    } catch (e) {
      log('webhook do canal falhou', canal.id, e.message);
      return null;
    }
  }

  // Posta como o Muse (nome e imagem dele); sem webhook, o bot posta com o nome na frente.
  async function postarComoMuse(est, canal, rotulo, { content = '', files } = {}) {
    const w = await webhookPara(est, canal);
    if (w) {
      try {
        await w.send({ content: content.slice(0, 2000) || undefined, files, username: nomeWebhook(rotulo), avatarURL: imagemMuse(rotulo), allowedMentions: { parse: [] } });
        return;
      } catch (e) {
        log('postar por webhook falhou', canal.id, e.message);
        webhooks.delete(canal.id);
      }
    }
    await canal.send({ content: (`**${rotulo}:** ` + content).slice(0, 2000), files, allowedMentions: { parse: [] } });
  }

  // Pelo webhook o bot só precisa gerenciar webhooks; sem ele, posta direto.
  const botPostaEm = (canal, precisa) => {
    const pb = canal.permissionsFor(canal.guild.members.me);
    return !!(pb?.has([P.ViewChannel, P.ManageWebhooks]) || pb?.has(precisa));
  };

  // ---------- Cada comando ----------
  // Devolve { ok, texto } (feito ou recusado na hora) ou { confirmar: { acao, fazer } }
  // (espera o dono). fazer() devolve o texto do resultado, se tiver um especial.

  const FAZ = {};

  FAZ.canais = async ({ guild, dono, a }) => {
    const eu = guild.members.me;
    const ordem = (ch) => [ch.parent?.rawPosition ?? -1, ch.isVoiceBased() ? 1 : 0, ch.rawPosition];
    // Por categoria (as vazias também): pra IA saber o nome delas e onde fica cada canal.
    const grupos = new Map();
    for (const c of [...guild.channels.cache.values()].filter((x) => x.type === ChannelType.GuildCategory && x.permissionsFor(dono)?.has(P.ViewChannel)).sort((x, y) => x.rawPosition - y.rawPosition)) grupos.set(c.id, { nome: c.name, canais: [] });
    const lista = [...guild.channels.cache.values()]
      .filter((ch) => POSTAVEL.has(ch.type) && ch.permissionsFor(dono)?.has([P.ViewChannel, P.SendMessages]) && ch.permissionsFor(eu)?.has(P.ViewChannel))
      .sort((x, y) => { const p = ordem(x), q = ordem(y); return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; });
    const soltos = [];
    for (const c of lista) (grupos.get(c.parent?.id)?.canais || soltos).push(nomeCanal(c));
    const linhas = [...(soltos.length ? [`[${a.semCategoria}] ${soltos.join(', ')}`] : []), ...[...grupos.values()].map((g) => `[${g.nome}] ${g.canais.join(', ') || '-'}`)];
    // A resposta tem até 2000 letras.
    let texto = linhas.join('\n');
    if (texto.length > 1800) texto = texto.slice(0, 1800).replace(/[,\n][^,\n]*$/, '') + '…';
    return { ok: true, texto: a.canais(lista.length ? texto : '') };
  };

  // /voz: livre pra qualquer IA do link pessoal, e só mexe na voz dela (a do
  // dono do link, cmd.u, conferido pela assinatura). Sem nome, lista as vozes.
  FAZ.voz = async ({ args, a, est, cmd }) => {
    const pedido = args.join(' ').trim();
    const natural = vozNatural(est.voz.guild.id);
    const lista = opcoesDeVoz(est.lang, natural);
    if (!pedido) return { ok: true, texto: a.vozes(lista.map((v) => (v.jeito ? `${v.nome} (${v.jeito})` : v.nome)).join(', ')) + (natural ? '' : ' ' + a.vozPaga) };
    const busca = normNome(pedido);
    const auto = ['auto', 'automatica', 'automatico', 'automatic', 'padrao', 'default'].includes(busca);
    const achar = (vs) => vs.find((v) => normNome(v.nome) === busca || v.id === busca) || vs.find((v) => normNome(v.nome).startsWith(busca));
    const voz = auto ? null : achar(lista);
    if (!auto && !voz && achar(opcoesDeVoz(est.lang))) return { ok: false, texto: a.vozPaga };
    if (!auto && !voz) return { ok: false, texto: a.vozNaoAchei(limpa(pedido, 40)) };
    trocarVoz(est.voz.guild, cmd.u, voz, { nome: limpa(cmd.quem, 40) || 'Muse', dono: limpa(cmd.dono, 40) });
    return { ok: true, texto: voz ? a.vozMudou(voz.nome) : a.vozAutomatica };
  };

  // /guardiao: a config do Guardião (moderação da call). Ver como está, perdoar e
  // o registro no nível "por conta" vão na hora; mudar a config espera o dono.
  FAZ.guardiao = async (ctx) => {
    if (!guardiao) return { ok: false, texto: ctx.a.semPintor };
    return guardiao.comando({ ...ctx, acharPessoa: (alvo) => acharPessoa(ctx, alvo) });
  };

  // ---------- Configuração (autonomia e a configuração guiada) ----------

  // Sem escolha do dono, cada ação espera o clique.
  const autonomiaDe = (gid) => nivelDe(servidores[gid]);
  // O que a IA lê: o nível dela e o que decide sozinha.
  const nivelTxt = (gid, lang) => (autonomiaDe(gid) === 'personalizada' ? textoPraIa(servidores[gid], lang) : tc(lang).nivelIa[autonomiaDe(gid)]);
  function mudarAutonomia(gid, valor) {
    serv(gid).autonomia = AUTONOMIAS.includes(valor) ? valor : 'confirmar';
    delete serv(gid).permissoes; // a lista do painel dá lugar ao nível
    salvarServidores();
    log('autonomia da IA principal | servidor', gid, '|', serv(gid).autonomia);
  }

  // O que está setado no servidor e o que falta. ia: { u, quem } quando é a IA
  // principal que pede (vai com a dica do comando de cada item e a voz dela);
  // sem ia, é o dono no /musecall-config.
  function resumoConfig(guild, lang, ia = null) {
    const t = tc(lang);
    const s = servidores[guild.id] || {};
    const linhas = [];
    const faltam = [];
    const item = (k, ok, valor, dica) => linhas.push(`${ok ? '✓' : '·'} ${t.rot[k]}: ${valor}${dica ? ' → ' + dica : ''}`);
    const dicaIa = (k) => (ia ? t.dicas[k] : '');
    if (s.autonomia) item('autonomia', true, t.val[s.autonomia], ia ? '' : t.donoDicas.autonomia);
    else { item('autonomia', false, t.val.naoEscolhida, ia ? t.dicas.autonomia : t.donoDicas.autonomia); faltam.push('autonomia'); }
    const g = guardiao?.cfgDe(guild.id) || {};
    if (faltaGuardiao(g).length) { item('guardiao', false, t.val.naoConfigurado, dicaIa('guardiao')); faltam.push('guardiao'); } else {
      const tg = TEXTOS_GUARDIAO[lang] || TEXTOS_GUARDIAO.pt;
      const curto = (x) => String(x || '').split(' (')[0];
      item('guardiao', true, t.val.guardiao(!!g.ligado, curto(tg.modo[g.modo]), curto(tg.nivel[g.nivel])), ia ? t.dicas.guardiaoFeito : '');
    }
    item('fuso', true, fusoDe(guild), dicaIa('fuso'));
    const reg = s.registro && guild.channels.cache.get(s.registro);
    const mc = canalComandos(guild);
    item('registro', true, reg ? nomeCanal(reg) : mc ? t.val.padraoComandos(nomeCanal(mc)) : '—', dicaIa('registro'));
    const bv = s.boasVindas?.canal && guild.channels.cache.get(s.boasVindas.canal);
    item('boasVindas', !!bv, bv ? t.val.em(nomeCanal(bv)) : t.val.desligadas, dicaIa('boasVindas'));
    const rg = s.regras?.canal && guild.channels.cache.get(s.regras.canal);
    item('regras', !!rg, rg ? t.val.em(nomeCanal(rg)) : t.val.naoPostadas, dicaIa('regras'));
    if (ia) {
      // A voz é de cada Muse: a dele, ou a que a pessoa escolheu pra todos.
      const vozes = s.vozes || {};
      const v = vozes[ia.u + '|' + normNome(ia.quem || 'muse')] ?? vozes[ia.u];
      item('voz', true, !v || v === 'auto' ? t.val.auto : v, dicaIa('voz'));
    }
    const rodape = ia
      ? (s.configPronta ? t.feita : (faltam.length ? t.falta(faltam.map((k) => t.nomesFalta[k]).join(', ')) + ' ' : '') + t.fim)
      : t.praDono;
    return [t.titulo(guild.name) + (ia && !s.configPronta ? '\n' + t.praIa : ''), ...linhas, rodape].join('\n');
  }

  // /config: ver, marcar a configuração inicial como feita e a autonomia. Dar
  // autonomia parcial ou total sempre espera o clique do dono, até com autonomia total
  // (a IA não se dá poder sozinha); voltar pro clique vale na hora.
  FAZ.config = async ({ args, guild, lang, cmd }) => {
    const t = tc(lang);
    const r = lerConfig(args);
    if (r.acao === 'ver') return { ok: true, texto: resumoConfig(guild, lang, { u: cmd.u, quem: cmd.quem }) + nivelTxt(guild.id, lang) };
    if (r.acao === 'pronto') {
      serv(guild.id).configPronta = Date.now();
      salvarServidores();
      return { ok: true, texto: t.prontoOk };
    }
    if (r.acao !== 'autonomia') return { ok: false, texto: t.uso };
    if (!r.valor) return { ok: false, texto: t.usoAutonomia };
    if (servidores[guild.id]?.autonomia === r.valor) return { ok: true, texto: t.jaEsta(r.valor) };
    if (r.valor === 'confirmar') {
      mudarAutonomia(guild.id, 'confirmar');
      return { ok: true, texto: t.confirmarOk };
    }
    const total = r.valor === 'total';
    return { confirmar: { acao: total ? t.acaoTotal : t.acaoParcial, sempre: true, fazer: () => { mudarAutonomia(guild.id, r.valor); return (total ? t.totalOk : t.parcialOk) + t.nivelIa[r.valor]; } } };
  };

  // /plano: o plano do servidor (Grátis, Plus ou Pro) e o que dá pra fazer. Livre.
  FAZ.plano = async ({ guild, lang }) => ({ ok: true, texto: textoPlano(guild, lang) });

  FAZ.postar = async (ctx) => {
    const { args, a, dono, est, rotulo } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.postar };
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const onde = nomeCanal(canal);
    const precisa = [P.ViewChannel, P.SendMessages];
    if (!canal.permissionsFor(dono)?.has(precisa)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    if (!botPostaEm(canal, precisa)) return { ok: false, texto: a.botNaoPode(onde) };
    await postarComoMuse(est, canal, rotulo, { content: args.slice(1).join(' | ') });
    noChat(est, canal.id, `${rotulo}: ${limpa(args.slice(1).join(' | '), 300)}`);
    return { ok: true, texto: a.postei(onde) };
  };

  async function fazerImagem(ctx, largura, altura) {
    const { args, a, dono, est, rotulo } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso[ctx.nome] };
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const onde = nomeCanal(canal);
    const precisa = [P.ViewChannel, P.SendMessages, P.AttachFiles];
    if (!canal.permissionsFor(dono)?.has(precisa)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    if (!botPostaEm(canal, precisa)) return { ok: false, texto: a.botNaoPode(onde) };
    if (!pintor) return { ok: false, texto: a.semPintor };
    if (!cotaImagem()) return { ok: false, texto: a.cotaImagem };
    ctx.andamento(a.gerando);
    let img;
    try {
      img = await pintor.pintar(args[1], largura, altura);
    } catch (e) {
      return { ok: false, texto: e.cota ? a.cotaImagem : a.imagemFalhou(e.message) };
    }
    await postarComoMuse(est, canal, rotulo, { content: args[2] || '', files: [{ attachment: img, name: ctx.nome + '.jpg' }] });
    return { ok: true, texto: a.imagemPostada(onde) };
  }
  FAZ.imagem = (ctx) => fazerImagem(ctx, 1024, 1024);
  FAZ.banner = (ctx) => fazerImagem(ctx, 1024, 512);

  FAZ.descricao = async (ctx) => {
    const { args, a, dono, guild, est } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.descricao };
    const texto = args.slice(1).join(' | ');
    const eu = guild.members.me;
    if (SERVIDOR.has(normNome(args[0]))) {
      const onde = a.servidor;
      if (!guild.features.includes('COMMUNITY')) return { ok: false, texto: a.naoComunidade };
      if (!dono.permissions.has(P.ManageGuild)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
      if (!eu.permissions.has(P.ManageGuild)) return { ok: false, texto: a.botNaoPode(onde) };
      if (texto.length > 120) return { ok: false, texto: a.longo(120) };
      return { confirmar: { acao: a.acao.descricao(onde, texto), fazer: () => guild.edit({ description: texto, reason: ctx.motivo }) } };
    }
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const onde = nomeCanal(canal);
    if (canal.isVoiceBased()) {
      // Call não tem descrição: tem o status que aparece embaixo do nome dela, e
      // o Discord só deixa mudar com o bot dentro dela.
      if (canal.id !== est.voz.id) return { ok: false, texto: a.statusSoNaCall };
      if (!canal.permissionsFor(dono)?.any([P.SetVoiceChannelStatus, P.ManageChannels])) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
      if (!canal.permissionsFor(eu)?.has(P.SetVoiceChannelStatus)) return { ok: false, texto: a.botNaoPode(onde) };
      if (texto.length > 500) return { ok: false, texto: a.longo(500) };
      return { confirmar: { acao: a.acao.descricao(onde, texto), fazer: () => client.rest.put(Routes.channelVoiceStatus(canal.id), { body: { status: texto }, reason: ctx.motivo }) } };
    }
    if (!canal.permissionsFor(dono)?.has(P.ManageChannels)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    if (!canal.permissionsFor(eu)?.has(P.ManageChannels)) return { ok: false, texto: a.botNaoPode(onde) };
    if (texto.length > 1024) return { ok: false, texto: a.longo(1024) };
    return { confirmar: { acao: a.acao.descricao(onde, texto), fazer: () => canal.setTopic(texto, ctx.motivo) } };
  };

  async function criarCanal(ctx, tipo) {
    const { args, a, dono, guild } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso[ctx.nome] };
    const nome = limpa(args[0], 100);
    let cat = null;
    if (args[1] && tipo !== ChannelType.GuildCategory) {
      const r = canalPedido(ctx, args[1], (c) => c.type === ChannelType.GuildCategory);
      if (r.erro || !r.canal || r.canal.type !== ChannelType.GuildCategory) return { ok: false, texto: a.categoriaNenhuma(limpa(args[1], 60)) };
      cat = r.canal;
    }
    const onde = cat ? cat.name : a.servidor;
    const pDono = cat ? cat.permissionsFor(dono) : dono.permissions;
    const pBot = cat ? cat.permissionsFor(guild.members.me) : guild.members.me.permissions;
    if (!pDono?.has(P.ManageChannels)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    if (!pBot?.has(P.ManageChannels)) return { ok: false, texto: a.botNaoPode(onde) };
    const acao = tipo === ChannelType.GuildCategory ? a.acao.novacategoria(nome)
      : tipo === ChannelType.GuildVoice ? a.acao.novacall(nome, cat?.name) : a.acao.novocanal(nome, cat?.name);
    return {
      confirmar: {
        acao,
        fazer: async () => {
          const c = await guild.channels.create({ name: nome, type: tipo, parent: cat?.id, reason: ctx.motivo });
          return a.canalCriado(tipo === ChannelType.GuildCategory ? c.name : nomeCanal(c));
        },
      },
    };
  }
  FAZ.novocanal = (ctx) => criarCanal(ctx, ChannelType.GuildText);
  FAZ.novacall = (ctx) => criarCanal(ctx, ChannelType.GuildVoice);
  FAZ.novacategoria = (ctx) => criarCanal(ctx, ChannelType.GuildCategory);

  // Configuração do servidor (boas-vindas, regras, registro): pede "Gerenciar servidor".
  function donoGerencia(ctx) {
    return ctx.dono.permissions.has(P.ManageGuild) ? null : { ok: false, texto: ctx.a.donoNaoPode(ctx.dono.displayName, ctx.a.servidor) };
  }

  FAZ.boasvindas = async (ctx) => {
    const { args, a, guild, lang } = ctx;
    const nega = donoGerencia(ctx);
    if (nega) return nega;
    if (args.length === 1 && DESLIGAR.has(normNome(args[0]))) {
      return { confirmar: { acao: a.acao.boasvindasOff, fazer: () => { serv(guild.id).boasVindas = null; salvarServidores(); } } };
    }
    if (args.length < 2) return { ok: false, texto: a.uso.boasvindas };
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const onde = nomeCanal(canal);
    if (!canal.permissionsFor(guild.members.me)?.has([P.ViewChannel, P.SendMessages])) return { ok: false, texto: a.botNaoPode(onde) };
    const texto = args.slice(1).join(' | ').slice(0, 1500);
    return { confirmar: { acao: a.acao.boasvindas(onde, texto), fazer: () => { serv(guild.id).boasVindas = { canal: canal.id, texto, lang }; salvarServidores(); } } };
  };

  FAZ.regras = async (ctx) => {
    const { args, a, guild } = ctx;
    const nega = donoGerencia(ctx);
    if (nega) return nega;
    if (args.length < 2) return { ok: false, texto: a.uso.regras };
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const onde = nomeCanal(canal);
    const pb = canal.permissionsFor(guild.members.me);
    if (!pb?.has([P.ViewChannel, P.SendMessages])) return { ok: false, texto: a.botNaoPode(onde) };
    const texto = quebrarRegras(args.slice(1).join(' | ')).slice(0, 1800);
    return {
      confirmar: {
        acao: a.acao.regras(onde, texto),
        fazer: async () => {
          const m = await canal.send({ content: `${a.regrasTitulo}\n\n${texto}`.slice(0, 2000), allowedMentions: { parse: [] } });
          const fixa = pb.has(P.PinMessages) || pb.has(P.ManageMessages);
          const antes = serv(guild.id).regras;
          if (fixa) {
            await m.pin().catch((e) => log('fixar regras falhou', e.message));
            if (antes?.msg && antes.canal === canal.id) await canal.messages.unpin(antes.msg).catch(() => {});
          }
          serv(guild.id).regras = { canal: canal.id, msg: m.id };
          salvarServidores();
        },
      },
    };
  };

  FAZ.registro = async (ctx) => {
    const { args, a, guild } = ctx;
    const nega = donoGerencia(ctx);
    if (nega) return nega;
    if (!args[0]) return { ok: false, texto: a.uso.registro };
    if (DESLIGAR.has(normNome(args[0]))) {
      return { confirmar: { acao: a.acao.registroOff, fazer: () => { serv(guild.id).registro = null; salvarServidores(); } } };
    }
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const onde = nomeCanal(canal);
    if (!canal.permissionsFor(guild.members.me)?.has([P.ViewChannel, P.SendMessages])) return { ok: false, texto: a.botNaoPode(onde) };
    return { confirmar: { acao: a.acao.registro(onde), fazer: () => { serv(guild.id).registro = canal.id; salvarServidores(); } } };
  };

  // Moderação: a pessoa, o que o dono precisa poder e o que o bot precisa poder.
  async function alvoModeracao(ctx) {
    const { args, a, dono, guild } = ctx;
    if (!args[0]) return { r: { ok: false, texto: a.uso[ctx.nome] } };
    const { membro, erro } = await acharPessoa(ctx, args[0]);
    if (erro) return { r: { ok: false, texto: erro } };
    if (!acimaDe(dono, membro) || (membro.id !== dono.id && !acimaDe(guild.members.me, membro))) return { r: { ok: false, texto: a.naoMexe(membro.displayName) } };
    return { membro };
  }

  async function mutar(ctx, sim) {
    const { a, dono, guild } = ctx;
    const { membro, r } = await alvoModeracao(ctx);
    if (r) return r;
    const call = membro.voice.channel;
    if (!call) return { ok: false, texto: a.foraDaCall(membro.displayName) };
    if (!call.permissionsFor(dono)?.has(P.MuteMembers)) return { ok: false, texto: a.donoNaoPode(dono.displayName, nomeCanal(call)) };
    if (!call.permissionsFor(guild.members.me)?.has(P.MuteMembers)) return { ok: false, texto: a.botNaoPode(nomeCanal(call)) };
    const acao = sim ? a.acao.mutar(membro.displayName) : a.acao.desmutar(membro.displayName);
    return { confirmar: { acao, ...sozinhaCom(ctx, membro, 'mutar'), fazer: () => membro.voice.setMute(sim, ctx.motivo) } };
  }
  FAZ.mutar = (ctx) => mutar(ctx, true);
  FAZ.desmutar = (ctx) => mutar(ctx, false);

  FAZ.mover = async (ctx) => {
    const { args, a, dono, guild } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.mover };
    const { membro, r } = await alvoModeracao(ctx);
    if (r) return r;
    const de = membro.voice.channel;
    if (!de) return { ok: false, texto: a.foraDaCall(membro.displayName) };
    const { canal: para, erro } = canalPedido(ctx, args[1], (c) => VOZ.has(c.type));
    if (erro) return { ok: false, texto: erro };
    if (!para.isVoiceBased()) return { ok: false, texto: a.canalNenhum(limpa(args[1], 60)) };
    for (const c of [de, para]) {
      if (!c.permissionsFor(dono)?.has(P.MoveMembers)) return { ok: false, texto: a.donoNaoPode(dono.displayName, nomeCanal(c)) };
      if (!c.permissionsFor(guild.members.me)?.has([P.MoveMembers, P.ViewChannel, P.Connect])) return { ok: false, texto: a.botNaoPode(nomeCanal(c)) };
    }
    return { confirmar: { acao: a.acao.mover(membro.displayName, nomeCanal(para)), ...sozinhaCom(ctx, membro, 'mover'), fazer: () => membro.voice.setChannel(para, ctx.motivo) } };
  };

  // Quantas vezes a IA agiu sozinha nos últimos 10 min: ninguém enrola ela pra
  // esvaziar a call nem pra encher o dono de mensagem.
  const sozinhas = new Map(); // 'o quê|servidor' -> horas
  const recentes = (k) => (sozinhas.get(k) || []).filter((h) => Date.now() - h < 10 * 60000);
  const contar = (k) => sozinhas.set(k, [...recentes(k), Date.now()]);
  const MAX_SOZINHA = 5;
  // Contra uma pessoa, sozinha: só na call onde a IA está, nunca o dono nem quem modera.
  function sozinhaCom({ guild, est }, membro, id) {
    const modera = membro.id === guild.ownerId || [P.Administrator, P.ManageGuild, P.ModerateMembers, P.KickMembers, P.BanMembers, P.MoveMembers].some((x) => membro.permissions.has(x));
    return { podeSozinha: membro.voice.channel?.id === est.voz.id && !modera && recentes(id + '|' + guild.id).length < MAX_SOZINHA };
  }

  // Tira da call (a pessoa pode voltar). Quando a IA faz sozinha, com motivo.
  FAZ.desconectar = async (ctx) => {
    const { args, a, dono, guild } = ctx;
    const { membro, r } = await alvoModeracao(ctx);
    if (r) return r;
    const call = membro.voice.channel;
    if (!call) return { ok: false, texto: a.foraDaCall(membro.displayName) };
    if (!call.permissionsFor(dono)?.has(P.MoveMembers)) return { ok: false, texto: a.donoNaoPode(dono.displayName, nomeCanal(call)) };
    if (!call.permissionsFor(guild.members.me)?.has(P.MoveMembers)) return { ok: false, texto: a.botNaoPode(nomeCanal(call)) };
    const motivo = limpa(args.slice(1).join(' | '), 300);
    const { podeSozinha } = sozinhaCom(ctx, membro, 'desconectar');
    if (modoDe(servidores[guild.id], 'desconectar', true) === 'sozinha' && podeSozinha && !motivo) return { ok: false, texto: a.precisaMotivo };
    return {
      confirmar: {
        acao: a.acao.desconectar(membro.displayName, motivo), podeSozinha,
        fazer: () => membro.voice.disconnect((motivo ? motivo + ' · ' : '') + ctx.motivo),
      },
    };
  };

  // Chama o dono pra ver algo grave: no #muse-comandos e no privado dele. Não
  // pune ninguém. O texto vai como a IA escreveu, sem marcar mais ninguém.
  FAZ.avisar = async (ctx) => {
    const { args, a, dono, guild, est, rotulo } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.avisar };
    const k = 'avisar|' + guild.id;
    if (recentes(k).length >= MAX_SOZINHA) return { ok: false, texto: a.muitosAvisos };
    const o = { content: a.avisoDono(dono.id, limpa(args[0], 80), limpa(rotulo, 80), limpa(args.slice(1).join(' | '), 1000)).slice(0, 2000), allowedMentions: { users: [dono.id] } };
    // Sem o #muse-comandos (privado), só no privado: o canal da call todo mundo vê.
    const foi = await Promise.all([canalComandos(guild)?.send(o), dono.send(o)].map((p) => Promise.resolve(p).then((x) => !!x, () => false)));
    if (!foi.includes(true)) return { ok: false, texto: a.naoAvisei };
    contar(k);
    return { ok: true, texto: a.avisei(dono.displayName) };
  };

  FAZ.castigo = async (ctx) => {
    const { args, a, dono } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.castigo };
    const min = Math.round(Number(String(args[1]).replace(/[^\d.,]/g, '').replace(',', '.')));
    if (!(min >= 1 && min <= 40320)) return { ok: false, texto: a.minutosRuins };
    const { membro, r } = await alvoModeracao(ctx);
    if (r) return r;
    if (!dono.permissions.has(P.ModerateMembers)) return { ok: false, texto: a.donoNaoPode(dono.displayName, a.servidor) };
    if (!membro.moderatable) return { ok: false, texto: a.botNaoPode(a.servidor) };
    const motivo = limpa(args.slice(2).join(' | '), 300);
    return { confirmar: { acao: a.acao.castigo(membro.displayName, min, motivo), fazer: () => membro.timeout(min * 60000, (motivo ? motivo + ' · ' : '') + ctx.motivo) } };
  };

  FAZ.expulsar = async (ctx) => {
    const { args, a, dono } = ctx;
    const { membro, r } = await alvoModeracao(ctx);
    if (r) return r;
    if (membro.id === dono.id) return { ok: false, texto: a.naoMexe(membro.displayName) };
    if (!dono.permissions.has(P.KickMembers)) return { ok: false, texto: a.donoNaoPode(dono.displayName, a.servidor) };
    if (!membro.kickable) return { ok: false, texto: a.botNaoPode(a.servidor) };
    const motivo = limpa(args.slice(1).join(' | '), 300);
    return { confirmar: { acao: a.acao.expulsar(membro.displayName, motivo), fazer: () => membro.kick((motivo ? motivo + ' · ' : '') + ctx.motivo) } };
  };

  // ---------- Cargos ----------

  // Cargo pelo nome (fora o @everyone).
  function acharCargo(ctx, alvo) {
    const { guild, a } = ctx;
    const lista = [...guild.roles.cache.values()].filter((r) => r.id !== guild.id).map((r) => ({ id: r.id, nome: r.name }));
    const r = escolherCargo(lista, alvo);
    if (r.id) return { cargo: guild.roles.cache.get(r.id) };
    return { erro: r.erro === 'varios' ? a.cargoVarios(r.nomes) : a.cargoNenhum(limpa(alvo, 60)) };
  }

  // O Discord só deixa mexer em cargo abaixo do maior cargo de quem mexe: vale
  // pro dono (fora o dono do servidor) e pro bot.
  async function mexerCargo(ctx, dar) {
    const { args, a, dono, guild } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso[ctx.nome] };
    const { membro, erro } = await acharPessoa(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const { cargo, erro: semCargo } = acharCargo(ctx, args[1]);
    if (semCargo) return { ok: false, texto: semCargo };
    if (cargo.managed) return { ok: false, texto: a.cargoDeBot(cargo.name) };
    if (!dono.permissions.has(P.ManageRoles)) return { ok: false, texto: a.donoNaoPode(dono.displayName, a.servidor) };
    if (dono.id !== guild.ownerId && cargo.comparePositionTo(dono.roles.highest) >= 0) return { ok: false, texto: a.cargoAcimaDoDono(dono.displayName, cargo.name) };
    const eu = guild.members.me;
    if (!eu.permissions.has(P.ManageRoles)) return { ok: false, texto: a.botNaoPode(a.servidor) };
    if (cargo.comparePositionTo(eu.roles.highest) >= 0) return { ok: false, texto: a.cargoAcimaDoBot(cargo.name) };
    const tem = membro.roles.cache.has(cargo.id);
    if (dar && tem) return { ok: false, texto: a.jaTem(membro.displayName, cargo.name) };
    if (!dar && !tem) return { ok: false, texto: a.naoTem(membro.displayName, cargo.name) };
    const acao = dar ? a.acao.cargo(membro.displayName, cargo.name) : a.acao.tirarcargo(membro.displayName, cargo.name);
    return { confirmar: { acao, fazer: () => (dar ? membro.roles.add(cargo, ctx.motivo) : membro.roles.remove(cargo, ctx.motivo)) } };
  }
  FAZ.cargo = (ctx) => mexerCargo(ctx, true);
  FAZ.tirarcargo = (ctx) => mexerCargo(ctx, false);

  // ---------- Renomear e organizar ----------

  // Só dá pra mexer em cargo abaixo do maior do dono e do maior do bot.
  function barraCargo({ a, dono, guild }, cargo) {
    const eu = guild.members.me;
    if (!dono.permissions.has(P.ManageRoles)) return a.donoNaoPode(dono.displayName, a.servidor);
    if (!eu.permissions.has(P.ManageRoles)) return a.botNaoPode(a.servidor);
    if (!cargo) return null;
    if (cargo.managed) return a.cargoFixo(cargo.name);
    if (dono.id !== guild.ownerId && cargo.comparePositionTo(dono.roles.highest) >= 0) return a.cargoAcimaDoDono(dono.displayName, cargo.name);
    return cargo.comparePositionTo(eu.roles.highest) >= 0 ? a.cargoAcimaDoBot(cargo.name) : null;
  }
  function barraCanal({ a, dono, guild }, canal) {
    const onde = nomeAlvo(a, canal);
    if (!canal.permissionsFor(dono)?.has([P.ViewChannel, P.ManageChannels])) return a.donoNaoPode(dono.displayName, onde);
    return canal.permissionsFor(guild.members.me)?.has([P.ViewChannel, P.ManageChannels]) ? null : a.botNaoPode(onde);
  }
  const nomeAlvo = (a, c) => (c.type === ChannelType.GuildCategory ? `${a.tipoAlvo.categoria} ${c.name}` : nomeCanal(c));

  // "/renomear canal geral | novidades". Sem o tipo, procura em tudo.
  FAZ.renomear = async (ctx) => {
    const { a, guild, dono } = ctx;
    let args = ctx.args;
    if (args.length === 1) args = args[0].split(/\s+(?:->|→|para|pra|to)\s+/i); // "geral para novidades"
    const novo = limpa(args.slice(1).join(' '), 200);
    if (!args[0] || !novo) return { ok: false, texto: a.uso.renomear };
    if (novo.length > 100) return { ok: false, texto: a.longo(100) };
    if (SERVIDOR.has(normNome(args[0]))) {
      if (!dono.permissions.has(P.ManageGuild)) return { ok: false, texto: a.donoNaoPode(dono.displayName, a.servidor) };
      if (!guild.members.me.permissions.has(P.ManageGuild)) return { ok: false, texto: a.botNaoPode(a.servidor) };
      if (novo.length < 2) return { ok: false, texto: a.uso.renomear };
      return { confirmar: { acao: a.acao.renomear(a.servidor, novo), fazer: async () => { await guild.setName(novo, ctx.motivo); } } };
    }
    const achar = (tipo, alvo) => {
      const serve = (c) => !c.isThread?.() && (tipo ? TIPO_CANAL['apagar' + tipo]?.(c) : !!tipoDoCanal(c));
      const lista = [
        ...[...guild.channels.cache.values()].filter(serve).map((c) => ({ id: c.id, nome: c.name })),
        ...(!tipo || tipo === 'cargo' ? [...guild.roles.cache.values()].filter((r) => r.id !== guild.id).map((r) => ({ id: r.id, nome: r.name })) : []),
      ];
      const cargoId = /^<@&(\d+)>$/.exec(alvo)?.[1];
      return escolherCanal(lista, cargoId || alvo);
    };
    const { tipo, alvo } = lerAlvo(args[0]);
    let r = achar(tipo, alvo);
    if (r.erro === 'nenhum' && tipo) { const r2 = achar(null, args[0]); if (r2.id) r = r2; } // o canal se chama mesmo "canal geral"
    if (r.erro) return { ok: false, texto: r.erro === 'varios' ? a.alvoVarios(r.nomes) : a.alvoNenhum(limpa(args[0], 60)) };
    const canal = r.especial === 'aqui' ? ctx.est.texto : r.especial === 'call' ? ctx.est.voz : guild.channels.cache.get(r.id);
    const cargo = canal ? null : guild.roles.cache.get(r.id);
    const barra = canal ? barraCanal(ctx, canal) : barraCargo(ctx, cargo);
    if (barra) return { ok: false, texto: barra };
    const onde = canal ? nomeAlvo(a, canal) : `${a.tipoAlvo.cargo} ${cargo.name}`;
    return { confirmar: { acao: a.acao.renomear(onde, novo), fazer: async () => { await (canal || cargo).setName(novo, ctx.motivo); } } };
  };

  FAZ.apelido = async (ctx) => {
    const { args, a, dono, guild } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.apelido };
    const { membro, erro } = await acharPessoa(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    if (membro.id === guild.ownerId) return { ok: false, texto: a.apelidoDono };
    const proprio = membro.id === dono.id;
    if ((!proprio && !acimaDe(dono, membro)) || !acimaDe(guild.members.me, membro)) return { ok: false, texto: a.naoMexe(membro.displayName) };
    if (!dono.permissions.has(proprio ? P.ChangeNickname : P.ManageNicknames)) return { ok: false, texto: a.donoNaoPode(dono.displayName, a.servidor) };
    if (!guild.members.me.permissions.has(P.ManageNicknames)) return { ok: false, texto: a.apelidoSemPermissao };
    const novo = DESLIGAR.has(normNome(args[1])) ? '' : limpa(args.slice(1).join(' '), 200);
    if (novo.length > 32) return { ok: false, texto: a.longo(32) };
    return { confirmar: { acao: a.acao.apelido(membro.displayName, novo), fazer: async () => { await membro.setNickname(novo || null, ctx.motivo); } } };
  };

  // Muda o canal de categoria. As permissões dele ficam como estão.
  FAZ.categoria = async (ctx) => {
    const { args, a } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.categoria };
    const { canal, erro } = canalPedido(ctx, args[0], (c) => DE_TEXTO.has(c.type) || DE_VOZ.has(c.type));
    if (erro) return { ok: false, texto: erro };
    let cat = null;
    if (!NINGUEM.has(normNome(args[1]))) {
      const r = canalPedido(ctx, lerAlvo(args[1]).alvo, (c) => c.type === ChannelType.GuildCategory);
      if (r.canal?.type !== ChannelType.GuildCategory) return { ok: false, texto: r.erro && !r.nenhum ? r.erro : a.categoriaNenhuma(limpa(args[1], 60)) };
      cat = r.canal;
    }
    const barra = barraCanal(ctx, canal) || (cat && barraCanal(ctx, cat));
    if (barra) return { ok: false, texto: barra };
    return { confirmar: { acao: a.acao.categoria(nomeCanal(canal), cat?.name), fazer: async () => { await canal.setParent(cat?.id ?? null, { lockPermissions: false, reason: ctx.motivo }); } } };
  };

  FAZ.lento = async (ctx) => {
    const { args, a } = ctx;
    const seg = lerLento(args[1]);
    if (args.length < 2 || seg == null) return { ok: false, texto: a.uso.lento };
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const barra = barraCanal(ctx, canal);
    if (barra) return { ok: false, texto: barra };
    return { confirmar: { acao: a.acao.lento(nomeCanal(canal), seg), fazer: async () => { await canal.setRateLimitPerUser(seg, ctx.motivo); } } };
  };

  FAZ.limite = async (ctx) => {
    const { args, a } = ctx;
    const n = DESLIGAR.has(normNome(args[1])) ? 0 : /^\d{1,2}(\s|$)/.test(args[1] || '') ? parseInt(args[1], 10) : null;
    if (args.length < 2 || n == null) return { ok: false, texto: a.uso.limite };
    const { canal, erro } = canalPedido(ctx, args[0], (c) => VOZ.has(c.type));
    if (erro) return { ok: false, texto: erro };
    if (!canal.isVoiceBased()) return { ok: false, texto: a.uso.limite };
    const barra = barraCanal(ctx, canal);
    if (barra) return { ok: false, texto: barra };
    return { confirmar: { acao: a.acao.limite(nomeCanal(canal), n), fazer: async () => { await canal.setUserLimit(n, ctx.motivo); } } };
  };

  // Cargo novo sai sem permissão nenhuma: poder, só o dono dá, no Discord.
  FAZ.novocargo = async (ctx) => {
    const { args, a, guild } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso.novocargo };
    const nome = limpa(args[0], 100);
    const cor = args[1] ? lerCor(args[1]) : 0;
    if (cor == null) return { ok: false, texto: a.corRuim };
    const barra = barraCargo(ctx, null);
    if (barra) return { ok: false, texto: barra };
    return { confirmar: { acao: a.acao.novocargo(nome), fazer: async () => { await guild.roles.create({ name: nome, colors: { primaryColor: cor }, permissions: [], reason: ctx.motivo }); } } };
  };

  FAZ.corcargo = async (ctx) => {
    const { args, a } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.corcargo };
    const { cargo, erro } = acharCargo(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const cor = lerCor(args[1]);
    if (cor == null) return { ok: false, texto: a.corRuim };
    const barra = barraCargo(ctx, cargo);
    if (barra) return { ok: false, texto: barra };
    return { confirmar: { acao: a.acao.corcargo(cargo.name, limpa(args[1], 20)), fazer: async () => { await cargo.setColors({ primaryColor: cor }, ctx.motivo); } } };
  };

  FAZ.cargos = async ({ a, guild }) => ({
    ok: true,
    texto: a.cargosLista([...guild.roles.cache.values()].filter((r) => r.id !== guild.id && !r.managed).sort((x, y) => y.position - x.position).map((r) => r.name).join(', ').slice(0, 1800)),
  });

  // Quem está em cada call que o dono enxerga.
  FAZ.pessoas = async ({ a, guild, dono }) => ({
    ok: true,
    texto: a.pessoasLista([...guild.channels.cache.values()].filter((c) => VOZ.has(c.type) && c.permissionsFor(dono)?.has(P.ViewChannel))
      .map((c) => [c, [...(c.members?.values() || [])].filter((m) => !m.user.bot).map((m) => m.displayName)])
      .filter(([, g]) => g.length).map(([c, g]) => `${nomeCanal(c)} (${g.join(', ')})`).join('; ').slice(0, 1800)),
  });

  // ---------- Ler e acompanhar um chat ----------
  // O texto das mensagens só vai pra página da IA: nunca pro diário, pro
  // histórico nem pro #muse-comandos. Canal que nem todo mundo vê espera o dono.

  const linhaChat = (a, m) => `${limpa(m.member?.displayName || m.author?.globalName || m.author?.username, 40) || '?'}: ${limpa(m.cleanContent ?? m.content, 300) || a.chatAnexo}`;
  // As mais novas que couberem.
  const cabe = (linhas, max = 2300) => { const l = [...linhas]; while (l.length > 1 && l.join('\n').length > max) l.shift(); return l.join('\n').slice(0, max); };

  async function chatPedido(ctx) {
    const { args, a, dono, guild } = ctx;
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { erro };
    const precisa = [P.ViewChannel, P.ReadMessageHistory];
    if (!canal.permissionsFor(dono)?.has(precisa)) return { erro: a.donoNaoPode(dono.displayName, nomeCanal(canal)) };
    if (!canal.permissionsFor(guild.members.me)?.has(precisa)) return { erro: a.botNaoPode(nomeCanal(canal)) };
    return { canal, privado: !canal.permissionsFor(guild.roles.everyone)?.has(P.ViewChannel) };
  }
  const ultimas = async (a, canal, n) => [...(await canal.messages.fetch({ limit: n })).values()]
    .sort((x, y) => x.createdTimestamp - y.createdTimestamp).filter((m) => !m.system).map((m) => linhaChat(a, m));

  FAZ.ler = async (ctx) => {
    const { args, a } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso.ler };
    const { canal, privado, erro } = await chatPedido(ctx);
    if (erro) return { ok: false, texto: erro };
    const n = Math.min(50, Math.max(1, parseInt(String(args[1] || '').replace(/\D/g, ''), 10) || 20));
    const ler = async () => a.chatLido(nomeCanal(canal), cabe(await ultimas(a, canal, n)));
    if (privado) return { confirmar: { acao: a.acao.ler(nomeCanal(canal)), sempre: true, fazer: async () => ({ praIa: await ler() }) } };
    return { ok: true, texto: await ler() };
  };

  // Um chat por call. Cada mensagem nova atualiza a resposta deste comando na página.
  FAZ.acompanhar = async (ctx) => {
    const { args, a, est, de, cmd } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso.acompanhar };
    if (DESLIGAR.has(normNome(args[0]))) {
      clearTimeout(est.chat?.timer);
      est.chat = null;
      return { ok: true, texto: a.chatParou };
    }
    const { canal, privado, erro } = await chatPedido(ctx);
    if (erro) return { ok: false, texto: erro };
    const ligar = async () => {
      const linhas = await ultimas(a, canal, 10);
      clearTimeout(est.chat?.timer);
      est.chat = { canal: canal.id, onde: nomeCanal(canal), linhas, de, id: cmd.id, a, timer: null };
      return a.chatVivo(nomeCanal(canal), cabe(linhas));
    };
    if (privado) return { confirmar: { acao: a.acao.acompanhar(nomeCanal(canal)), sempre: true, fazer: async () => ({ praIa: await ligar() }) } };
    return { ok: true, texto: await ligar() };
  };

  function noChat(est, canalId, linha) {
    const c = est.chat;
    if (c?.canal !== canalId) return;
    c.linhas.push(linha);
    if (c.linhas.length > 15) c.linhas.shift();
    // Junta o que chegar no mesmo segundo e meio.
    c.timer ||= setTimeout(() => {
      c.timer = null;
      if (est.chat === c) est.ponte.responder(c.de, c.id, true, c.a.chatVivo(c.onde, cabe(c.linhas)));
    }, 1500);
  }
  // Toda mensagem de gente num canal: vai pra IA que acompanha ele.
  function aoMensagem(m) {
    for (const est of pontes.values()) if (est.chat?.canal === m.channelId) noChat(est, m.channelId, linhaChat(est.chat.a, m));
  }

  // ---------- Enquete e sorteio ----------

  // Enquete nativa do Discord, aberta por 24 h. As opções vêm separadas por "|"
  // (ou por vírgula, se vierem todas juntas).
  FAZ.enquete = async (ctx) => {
    const { args, a, dono, guild, rotulo } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.enquete };
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    let brutas = args.slice(2);
    if (brutas.length === 1) brutas = brutas[0].split(/\s*[,;]\s*/);
    const pergunta = limpa(args[1], 300);
    const opcoes = [...new Set(brutas.map((x) => limpa(x, 55)).filter(Boolean))];
    if (!pergunta || opcoes.length < 2 || opcoes.length > 10) return { ok: false, texto: a.enqueteOpcoes };
    const onde = nomeCanal(canal);
    const precisa = [P.ViewChannel, P.SendMessages, P.SendPolls];
    if (!canal.permissionsFor(dono)?.has(precisa)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    if (!canal.permissionsFor(guild.members.me)?.has(precisa)) return { ok: false, texto: a.botNaoPode(onde) };
    await canal.send({
      content: a.enqueteDe(rotulo),
      poll: { question: { text: pergunta }, answers: opcoes.map((text) => ({ text })), duration: 24, allowMultiselect: false },
      allowedMentions: { parse: [] },
    });
    return { ok: true, texto: a.enquetePostada(onde) };
  };

  // Sorteia entre quem está na call agora (sem bots) ou entre os nomes passados.
  FAZ.sorteio = async (ctx) => {
    const { args, a, est } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso.sorteio };
    const premio = limpa(args[0], 100);
    let nomes = [], ids = [];
    if (args[1]) {
      nomes = [...new Set(args.slice(1).join(',').split(/\s*[,;]\s*/).map((x) => limpa(x, 40)).filter(Boolean))].slice(0, 100);
    } else {
      const gente = [...(est.voz.members?.values() || [])].filter((m) => !m.user.bot);
      nomes = gente.map((m) => m.displayName);
      ids = gente.map((m) => m.id);
    }
    if (!nomes.length) return { ok: false, texto: a.sorteioNinguem };
    const i = randomInt(nomes.length);
    await est.texto.send({ content: a.sorteioPost(premio, ids[i] ? `<@${ids[i]}>` : nomes[i], nomes.length).slice(0, 2000), allowedMentions: { users: ids[i] ? [ids[i]] : [] } });
    if (est.conexao) falar(est, a.sorteioFala(premio, nomes[i]));
    return { ok: true, texto: a.sorteioRes(nomes[i], nomes.length) };
  };

  // ---------- Canais: limpar e trancar ----------

  FAZ.limpar = async (ctx) => {
    const { args, a, dono, guild } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.limpar };
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const n = Number(String(args[1]).replace(/\D/g, ''));
    if (!(n >= 1 && n <= 100)) return { ok: false, texto: a.quantasRuim };
    const onde = nomeCanal(canal);
    if (!canal.permissionsFor(dono)?.has([P.ViewChannel, P.ManageMessages])) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    if (!canal.permissionsFor(guild.members.me)?.has([P.ViewChannel, P.ManageMessages, P.ReadMessageHistory])) return { ok: false, texto: a.botNaoPode(onde) };
    // Mensagem com mais de 14 dias o Discord não apaga em lote: fica (true = pula essas).
    return { confirmar: { acao: a.acao.limpar(onde, n), fazer: async () => a.limpas((await canal.bulkDelete(n, true)).size, n, onde) } };
  };

  // Trancar: o @everyone perde "enviar mensagens" (e "conectar", na call). O
  // bot guarda como estava pra destrancar voltar igual, e se libera antes
  // (a tranca do @everyone pegaria ele também).
  async function trancar(ctx, sim) {
    const { args, a, dono, guild } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso[ctx.nome] };
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    const onde = nomeCanal(canal);
    const s = serv(guild.id);
    const antes = s.trancados?.[canal.id];
    if (sim && antes) return { ok: false, texto: a.jaTrancado(onde) };
    if (!sim && !antes) return { ok: false, texto: a.naoTrancado(onde) };
    if (!canal.permissionsFor(dono)?.has(P.ManageChannels)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    const eu = guild.members.me;
    if (!canal.permissionsFor(eu)?.has([P.ManageChannels, P.ManageRoles])) return { ok: false, texto: a.botNaoPode(onde) };
    const todos = guild.roles.everyone;
    if (!sim) {
      return {
        confirmar: {
          acao: a.acao.destrancar(onde),
          fazer: async () => {
            await canal.permissionOverwrites.edit(todos, antes.era, { reason: ctx.motivo });
            if (antes.botNovo) await canal.permissionOverwrites.delete(eu, ctx.motivo).catch(() => {});
            delete s.trancados[canal.id];
            salvarServidores();
            return a.destrancado(onde);
          },
        },
      };
    }
    const flags = canal.isVoiceBased() ? ['Connect', 'SendMessages'] : ['SendMessages', 'SendMessagesInThreads', 'CreatePublicThreads'];
    const com = (v) => Object.fromEntries(flags.map((f) => [f, v]));
    return {
      confirmar: {
        acao: a.acao.trancar(onde, canal.isVoiceBased()),
        fazer: async () => {
          const o = canal.permissionOverwrites.cache.get(todos.id);
          const era = Object.fromEntries(flags.map((f) => [f, o?.allow.has(P[f]) ? true : o?.deny.has(P[f]) ? false : null]));
          const botNovo = !canal.permissionOverwrites.cache.has(eu.id);
          await canal.permissionOverwrites.edit(eu, com(true), { reason: ctx.motivo });
          await canal.permissionOverwrites.edit(todos, com(false), { reason: ctx.motivo });
          (s.trancados ||= {})[canal.id] = { era, botNovo };
          salvarServidores();
          return a.trancado(onde);
        },
      },
    };
  }
  FAZ.trancar = (ctx) => trancar(ctx, true);
  FAZ.destrancar = (ctx) => trancar(ctx, false);

  // ---------- Apagar ----------
  // Canal, call, categoria, evento e cargo. Tudo espera o dono clicar em
  // Confirmar (PEDE_CONFIRMACAO), e o pedido avisa que não tem volta.

  const DE_TEXTO = new Set([ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildMedia]);
  const DE_VOZ = new Set([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);
  const TIPO_CANAL = {
    apagarcanal: (c) => DE_TEXTO.has(c.type),
    apagarcall: (c) => DE_VOZ.has(c.type),
    apagarcategoria: (c) => c.type === ChannelType.GuildCategory,
  };
  const tipoDoCanal = (c) => Object.keys(TIPO_CANAL).find((k) => TIPO_CANAL[k](c));

  // O que o MuseCall usa não se apaga por comando: a categoria MuseCall, o
  // #muse-transcrição, o #muse-comandos e o #muse-log ('musecall'), e a call e o canal dos
  // Muses de toda call com o bot agora ('emUso').
  function protegido(guild, id) {
    const c = servidores[guild.id]?.canais || {};
    if ([c.categoria, c.transcricao, c.comandos, c.log].includes(id)) return 'musecall';
    for (const e of pontes.values()) {
      if (e.voz?.guild.id === guild.id && (e.voz.id === id || e.texto?.id === id)) return 'emUso';
    }
    return null;
  }

  // Canal apagado: sai das configs que apontavam pra ele.
  function esquecerCanal(gid, id) {
    const s = serv(gid);
    if (s.registro === id) s.registro = null;
    if (s.boasVindas?.canal === id) s.boasVindas = null;
    if (s.trancados?.[id]) delete s.trancados[id];
    webhooks.delete(id);
    salvarServidores();
  }

  // /apagarcanal, /apagarcall e /apagarcategoria (ctx.nome diz qual).
  async function apagarCanal(ctx) {
    const { args, a, dono, guild, nome: tipo } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso[tipo] };
    const fora = (c) => !c.isThread?.();
    const { canal, erro, nenhum } = canalPedido(ctx, args[0], (c) => fora(c) && TIPO_CANAL[tipo](c));
    if (erro) {
      // É de outro tipo (pediu canal e era call): diz qual comando usar.
      const outro = nenhum ? canalPedido(ctx, args[0], (c) => fora(c) && !!tipoDoCanal(c)).canal : null;
      const t = outro && tipoDoCanal(outro);
      if (t && t !== tipo) return { ok: false, texto: a.outroTipo(outro.name, a.tipos[t], a.cmdApagar[t]) };
      return { ok: false, texto: nenhum && tipo === 'apagarcategoria' ? a.categoriaNenhuma(limpa(args[0], 60)) : erro };
    }
    const onde = tipo === 'apagarcategoria' ? canal.name : nomeCanal(canal);
    const prot = protegido(guild, canal.id); // "aqui" e "call" sempre caem aqui
    if (prot) return { ok: false, texto: prot === 'musecall' ? a.canalDoMuseCall(onde) : a.canalEmUso(onde) };
    if ([guild.rulesChannelId, guild.publicUpdatesChannelId, guild.safetyAlertsChannelId].includes(canal.id)) return { ok: false, texto: a.canalComunidade(onde) };
    if (!canal.permissionsFor(dono)?.has(P.ManageChannels)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    if (!canal.permissionsFor(guild.members.me)?.has([P.ViewChannel, P.ManageChannels])) return { ok: false, texto: a.botNaoPode(onde) };
    // Quem cai da call, ou quantos canais ficam sem categoria.
    const n = tipo === 'apagarcall' ? canal.members?.filter((m) => !m.user.bot).size || 0
      : tipo === 'apagarcategoria' ? canal.children?.cache.size || 0 : 0;
    const feito = tipo === 'apagarcall' ? a.callApagada : tipo === 'apagarcategoria' ? a.categoriaApagada : a.canalApagado;
    return {
      confirmar: {
        acao: a.acao[tipo](onde, n),
        fazer: async () => {
          // Alguém pode ter ligado o MuseCall nessa call enquanto o dono não confirmava.
          if (protegido(guild, canal.id)) throw new Error(a.canalEmUso(onde));
          await canal.delete(ctx.motivo);
          esquecerCanal(guild.id, canal.id);
          return feito(onde);
        },
      },
    };
  }
  FAZ.apagarcanal = apagarCanal;
  FAZ.apagarcall = apagarCanal;
  FAZ.apagarcategoria = apagarCanal;

  FAZ.apagarevento = async (ctx) => {
    const { args, a, dono, guild, lang } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso.apagarevento };
    const todos = await guild.scheduledEvents.fetch();
    const fuso = fusoDe(guild);
    const hora = (e) => mostrarHora(e.scheduledStartTimestamp, fuso, lang);
    const nomeEv = (e) => limpa(e.name, 100);
    const lista = [...todos.values()].map((e) => ({ id: e.id, nome: e.name, mostra: `${nomeEv(e)} (${hora(e)})` }));
    const r = escolherEvento(lista, args[0]);
    if (r.erro) return { ok: false, texto: r.erro === 'varios' ? a.eventoVarios(r.nomes) : a.eventoNenhum(limpa(args[0], 60)) };
    const ev = todos.get(r.id);
    const eu = guild.members.me;
    // "Gerenciar eventos", ou "Criar eventos" pra quem criou (o que a IA marcou
    // com /evento foi o bot que criou, a pedido do dono).
    const perms = (m) => (ev.channel ? ev.channel.permissionsFor(m) : m.permissions);
    const pode = (m, criou) => !!(perms(m)?.has(P.ManageEvents) || (criou && perms(m)?.has(P.CreateEvents)));
    const onde = ev.channel ? nomeCanal(ev.channel) : a.servidor;
    if (!pode(dono, ev.creatorId === dono.id || ev.creatorId === eu.id)) return { ok: false, texto: a.donoNaoPode(dono.displayName, onde) };
    if (!pode(eu, ev.creatorId === eu.id)) return { ok: false, texto: a.botNaoPode(onde) };
    return {
      confirmar: {
        acao: a.acao.apagarevento(nomeEv(ev), hora(ev), ev.userCount || 0),
        fazer: async () => {
          await guild.scheduledEvents.delete(ev.id);
          return a.eventoApagado(nomeEv(ev));
        },
      },
    };
  };

  // Mesmas regras de dar cargo: abaixo do maior cargo do dono e do bot.
  FAZ.apagarcargo = async (ctx) => {
    const { args, a, dono, guild } = ctx;
    if (!args[0]) return { ok: false, texto: a.uso.apagarcargo };
    const { cargo, erro } = acharCargo(ctx, args[0]);
    if (erro) return { ok: false, texto: erro };
    if (cargo.managed) return { ok: false, texto: a.cargoDeBotApagar(cargo.name) };
    if (!dono.permissions.has(P.ManageRoles)) return { ok: false, texto: a.donoNaoPode(dono.displayName, a.servidor) };
    if (dono.id !== guild.ownerId && cargo.comparePositionTo(dono.roles.highest) >= 0) return { ok: false, texto: a.cargoAcimaDoDono(dono.displayName, cargo.name) };
    const eu = guild.members.me;
    if (!eu.permissions.has(P.ManageRoles)) return { ok: false, texto: a.botNaoPode(a.servidor) };
    if (cargo.comparePositionTo(eu.roles.highest) >= 0) return { ok: false, texto: a.cargoAcimaDoBot(cargo.name) };
    return {
      confirmar: {
        acao: a.acao.apagarcargo(cargo.name),
        fazer: async () => {
          await cargo.delete(ctx.motivo);
          return a.cargoApagado(cargo.name);
        },
      },
    };
  };

  // /apagar com o tipo na frente: "/apagar canal geral", "/apagar evento | Live".
  FAZ.apagar = (ctx) => {
    const r = lerApagar(ctx.args);
    if (!r) return { ok: false, texto: ctx.a.uso.apagar };
    return FAZ[r.nome]({ ...ctx, nome: r.nome, args: r.args });
  };

  // ---------- Backup ----------

  // A estrutura do servidor (cargos, categorias, canais e permissões) num JSON,
  // no #muse-comandos (privado). Não tem mensagens nem membros.
  function estrutura(guild) {
    const nomeAlvo = (o) => (o.type === OverwriteType.Role
      ? (o.id === guild.id ? '@everyone' : guild.roles.cache.get(o.id)?.name || o.id)
      : guild.members.cache.get(o.id)?.displayName || o.id);
    const sobre = (c) => [...(c.permissionOverwrites?.cache.values() || [])].map((o) => ({
      alvo: nomeAlvo(o), id: o.id, tipo: o.type === OverwriteType.Role ? 'cargo' : 'membro', permite: o.allow.toArray(), nega: o.deny.toArray(),
    }));
    const cargos = [...guild.roles.cache.values()].sort((x, y) => y.position - x.position).map((r) => ({
      nome: r.name, id: r.id, cor: r.hexColor, posicao: r.position, separado: r.hoist, mencionavel: r.mentionable, deBot: r.managed, permissoes: r.permissions.toArray(),
    }));
    const canais = [...guild.channels.cache.values()].filter((c) => !c.isThread?.()).sort((x, y) => x.rawPosition - y.rawPosition).map((c) => ({
      nome: c.name, id: c.id, tipo: ChannelType[c.type], categoria: c.parent?.name ?? null, posicao: c.rawPosition,
      topico: c.topic || undefined, nsfw: c.nsfw || undefined, limite: c.userLimit || undefined, bitrate: c.bitrate || undefined,
      lento: c.rateLimitPerUser || undefined, permissoes: sobre(c),
    }));
    return { servidor: guild.name, id: guild.id, feito: new Date().toISOString(), cargos, canais };
  }

  FAZ.backup = async ({ a, guild }) => {
    const canal = canalComandos(guild);
    if (!canal) return { ok: false, texto: a.semCanalComandos };
    const dados = estrutura(guild);
    const dia = new Date().toISOString().slice(0, 10);
    const nome = `backup-${normNome(guild.name).replace(/ /g, '-').slice(0, 40) || 'servidor'}-${dia}.json`;
    await canal.send({
      content: a.backupLegenda(guild.name, dados.canais.length, dados.cargos.length),
      files: [{ attachment: Buffer.from(JSON.stringify(dados, null, 2)), name: nome }],
      allowedMentions: { parse: [] },
    });
    return { ok: true, texto: a.backupPostado('#' + canal.name, dados.canais.length, dados.cargos.length) };
  };

  // ---------- Resumo e ata ----------

  // Toda fala da call (pessoas e Muses) fica na memória do bot pro resumo e a ata.
  // Nunca vai pro diário nem pro disco.
  function anotar(est, quem, texto) {
    est.conversa ||= [];
    est.conversa.push({ quem: limpa(quem, 40), texto: limpa(texto, 1000), hora: Date.now() });
    if (est.conversa.length > CONVERSA_MAX) est.conversa.splice(0, est.conversa.length - CONVERSA_MAX);
  }

  function transcricao(est, desde = 0) {
    const fuso = fusoDe(est.voz.guild);
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone: fuso, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const linhas = (est.conversa || []).filter((f) => f.hora >= desde).map((f) => `${hm.format(f.hora)} ${f.quem}: ${f.texto}`);
    let texto = linhas.join('\n');
    if (texto.length > 80000) texto = texto.slice(-80000); // o fim da call é o que mais importa
    return { texto, linhas: linhas.length };
  }

  FAZ.resumo = async (ctx) => {
    const { args, a, est, dono, rotulo } = ctx;
    if (!redator) return { ok: false, texto: a.semPintor };
    const { texto, linhas } = transcricao(est, Date.now() - 3 * 3600000);
    if (linhas < 3) return { ok: false, texto: a.semConversa };
    let canal = null;
    if (args[0]) {
      const r = canalPedido(ctx, args[0]);
      if (r.erro) return { ok: false, texto: r.erro };
      canal = r.canal;
      if (!canal.permissionsFor(dono)?.has([P.ViewChannel, P.SendMessages])) return { ok: false, texto: a.donoNaoPode(dono.displayName, nomeCanal(canal)) };
      if (!botPostaEm(canal, [P.ViewChannel, P.SendMessages])) return { ok: false, texto: a.botNaoPode(nomeCanal(canal)) };
    }
    let resumo;
    try {
      resumo = await redator.escrever(a.promptResumo, texto, 500);
    } catch (e) {
      return { ok: false, texto: a.resumoFalhou(e.message) };
    }
    if (!canal) return { ok: true, texto: resumo };
    await postarComoMuse(est, canal, rotulo, { content: resumo });
    return { ok: true, texto: a.resumoPostado(nomeCanal(canal)) + '\n' + resumo };
  };

  FAZ.ata = async ({ args, a, est }) => {
    const n = normNome(args[0]);
    if (!LIGAR.has(n) && !DESLIGAR.has(n)) return { ok: false, texto: a.uso.ata };
    est.cfg.ata = LIGAR.has(n);
    salvarCanais();
    return { ok: true, texto: est.cfg.ata ? a.ataLigada : a.ataDesligada };
  };

  // Call acabou de verdade (não é o bot reiniciando): posta a ata, se estiver ligada.
  async function fimDaCall(est) {
    if (!est.cfg.ata || !redator || !full(est.voz.guild.id)) return; // a ata é do plano Plus
    const { texto, linhas } = transcricao(est);
    const pessoas = new Set((est.conversa || []).map((f) => f.quem));
    if (linhas < 6) return;
    const a = ta(est.lang);
    try {
      const ata = await redator.escrever(a.promptAta, texto, 900);
      const inicio = est.inicio || est.conversa[0].hora;
      const quando = mostrarHora(inicio, fusoDe(est.voz.guild), est.lang);
      const min = Math.max(1, Math.round((Date.now() - inicio) / 60000));
      const titulo = a.ataTitulo(est.voz.name, quando, min, [...pessoas].slice(0, 20).join(', '));
      await est.texto.send({ content: (titulo + '\n\n' + ata).slice(0, 2000), allowedMentions: { parse: [] } });
      log('ata postada', est.voz.id, '|', linhas, 'falas');
    } catch (e) {
      log('ata falhou', e.message);
    }
  }

  // ---------- Agenda ----------

  FAZ.evento = async (ctx) => {
    const { args, a, dono, guild, est, lang } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.evento };
    const fuso = fusoDe(guild);
    // Muse que escreve "quando | nome" em vez de "nome | quando" também vale.
    let quando = lerQuando(args[1], Date.now(), fuso);
    if (!quando && (quando = lerQuando(args[0], Date.now(), fuso))) [args[0], args[1]] = [args[1], args[0]];
    if (!quando) return { ok: false, texto: a.quandoRuim };
    if (quando <= Date.now()) return { ok: false, texto: a.quandoPassado };
    const call = est.voz;
    if (!call.permissionsFor(dono)?.any([P.CreateEvents, P.ManageEvents])) return { ok: false, texto: a.donoNaoPode(dono.displayName, nomeCanal(call)) };
    if (!call.permissionsFor(guild.members.me)?.any([P.CreateEvents, P.ManageEvents])) return { ok: false, texto: a.botNaoPode(nomeCanal(call)) };
    const ev = await guild.scheduledEvents.create({
      name: limpa(args[0], 100), scheduledStartTime: new Date(quando), channel: call,
      privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly, entityType: GuildScheduledEventEntityType.Voice,
      description: args[2] ? limpa(args.slice(2).join(' | '), 1000) : undefined, reason: ctx.motivo,
    });
    return { ok: true, texto: a.eventoCriado(ev.name, mostrarHora(quando, fuso, lang), `https://discord.com/events/${guild.id}/${ev.id}`) };
  };

  FAZ.lembrete = async (ctx) => {
    const { args, a, guild, est, lang, cmd, rotulo } = ctx;
    if (args.length < 2) return { ok: false, texto: a.uso.lembrete };
    const fuso = fusoDe(guild);
    const quando = lerQuando(args[0], Date.now(), fuso);
    if (!quando) return { ok: false, texto: a.quandoRuim };
    if (quando <= Date.now()) return { ok: false, texto: a.quandoPassado };
    if (quando > Date.now() + 30 * 86400000) return { ok: false, texto: a.quandoLonge };
    const s = serv(guild.id);
    s.lembretes ||= [];
    if (s.lembretes.length >= LEMBRETES_MAX) return { ok: false, texto: a.lembretesDemais };
    s.lembretes.push({ id: novoId(), quando, canal: est.texto.id, voz: est.voz.id, uid: cmd.u, muse: rotulo, texto: limpa(args.slice(1).join(' | '), 1000), lang });
    salvarServidores();
    return { ok: true, texto: a.lembreteMarcado(mostrarHora(quando, fuso, lang)) };
  };

  FAZ.fuso = async ({ args, a, dono, guild, lang }) => {
    if (!args[0]) return { ok: false, texto: a.uso.fuso };
    const z = args[0].trim();
    if (!fusoValido(z)) return { ok: false, texto: a.fusoRuim(limpa(z, 60)) };
    if (!dono.permissions.has(P.ManageGuild)) return { ok: false, texto: a.donoNaoPode(dono.displayName, a.servidor) };
    serv(guild.id).fuso = z;
    salvarServidores();
    return { ok: true, texto: a.fusoOk(z, mostrarHora(Date.now(), z, lang)) };
  };

  // Lembretes vencidos: avisa no canal dos Muses (marcando o dono) e fala na call.
  async function verLembretes() {
    const agora = Date.now();
    for (const [gid, s] of Object.entries(servidores)) {
      const vencidos = (s.lembretes || []).filter((l) => l.quando <= agora);
      if (!vencidos.length) continue;
      s.lembretes = s.lembretes.filter((l) => l.quando > agora);
      salvarServidores();
      if (!full(gid)) continue; // lembrete é do Plus
      for (const l of vencidos) {
        const a = ta(l.lang);
        const canal = client.channels.cache.get(l.canal) || await client.channels.fetch(l.canal).catch(() => null);
        canal?.send({ content: a.lembreteAviso(l.uid, l.texto, l.muse).slice(0, 2000), allowedMentions: { users: [l.uid] } })
          .catch((e) => log('lembrete falhou', e.message));
        const est = pontes.get(l.voz);
        if (est?.conexao) falar(est, a.lembreteFala(l.texto));
        log('lembrete disparado');
      }
    }
  }
  function vigiarLembretes() {
    setInterval(() => verLembretes().catch((e) => log('lembretes falharam', e.message)), 15000).unref?.();
  }

  // Alguém entrou no servidor. Sem a intent privilegiada de membros, o bot vê
  // a entrada pela mensagem de sistema "Fulano entrou" (precisa estar ligada no
  // servidor, e vem ligada por padrão).
  async function aoEntrouNoServidor(m) {
    const bv = servidores[m.guildId]?.boasVindas;
    if (!bv || !full(m.guildId)) return; // é do Plus: no Grátis fica guardado, parado
    const canal = m.guild.channels.cache.get(bv.canal);
    if (!canal) return;
    const a = ta(bv.lang);
    const marca = `<@${m.author.id}>`;
    let texto = /\{(nome|name|nombre|pessoa|user|usuario)\}/i.test(bv.texto)
      ? bv.texto.replace(/\{(nome|name|nombre|pessoa|user|usuario)\}/gi, marca)
      : marca + ' ' + bv.texto;
    const regras = servidores[m.guildId]?.regras;
    if (regras?.canal && !texto.includes(`<#${regras.canal}>`)) texto += a.boasvindasRegras(regras.canal);
    await canal.send({ content: texto.slice(0, 2000), allowedMentions: { users: [m.author.id] } }).catch((e) => log('boas-vindas falhou', e.message));
    log('boas-vindas', m.guildId);
  }

  // ---------- Entrada dos comandos ----------

  async function aoComandoMuse(est, cmd, de) {
    const a = ta(est.lang);
    if (typeof cmd.id !== 'string' || cmd.id.length > 40 || typeof cmd.texto !== 'string' || vistos.has(cmd.id)) return;
    vistos.add(cmd.id);
    if (vistos.size > 2000) vistos.delete(vistos.values().next().value);
    const resp = (ok, texto) => est.ponte.responder(de, cmd.id, ok, texto);
    const guild = est.voz.guild;
    const c = lerComando(limpaLinhas(cmd.texto, 2000));
    const nome = c?.nome || '?';
    // Quem pediu: antes de conferir a chave, o dono é o que a IA disse.
    let rotulo = rotuloMuse(limpa(cmd.quem, 40), limpa(cmd.dono, 40) || '?', est.lang);
    const recusar = (texto) => { auditar(est, rotulo, nome, 'recusado', texto); return resp(false, texto); };
    if (!(await assinaturaOk(est.cfg, cmd))) return recusar(a.semChave);
    if (!Number.isFinite(cmd.hora) || Math.abs(Date.now() - cmd.hora) > 10 * 60 * 1000) return recusar(a.velho);
    const dono = await guild.members.fetch(cmd.u).catch(() => null);
    if (!dono) return recusar(a.donoFora);
    rotulo = rotuloMuse(limpa(cmd.quem, 40), dono.displayName, est.lang);
    if (!semPressa(cmd.u)) {
      log(`comando /${nome} | ${rotulo} | call ${est.voz.id} | calma`); // só no diário: não enche o histórico
      return resp(false, a.calma);
    }
    // Grátis é só a call: a IA escolhe a própria voz e vê o plano, mais nada. O
    // /principal a página manda sozinha ao abrir: não enche o histórico.
    if (!full(guild.id) && !NO_GRATIS.has(c?.nome)) {
      if (c?.nome === 'principal') return resp(false, a.soFull);
      if (c?.nome === 'ajuda') return resp(true, a.ajudaGratis);
      return recusar(a.soFull);
    }
    if (!c?.nome || c.nome === 'ajuda') {
      auditar(est, rotulo, nome, c?.nome ? 'ok' : 'recusado');
      // A lista inteira é só da principal: o Muse padrão lia ela e achava que podia tudo.
      const lista = (await comoPrincipal(guild, cmd)) === 'ok' ? a.lista : a.listaPadrao;
      return c?.nome ? resp(true, a.ajuda(lista)) : resp(false, a.desconhecido(lista));
    }
    const como = c.nome === 'principal' || !LIVRES.has(c.nome) ? await comoPrincipal(guild, cmd) : null;
    if (como === 'ok') viuPrincipal(est); // é ela mesma: o link dela é desta sala
    const porQue = () => (como === 'sem' ? a.semPrincipal : como === 'velha' ? a.principalTrocada : como === 'usado' ? a.tokenUsado
      : como === 'ativar' ? a.precisaAtivar : typeof cmd.sg === 'string' ? a.soPrincipal(principalDe(guild).ia) : a.semToken(principalDe(guild).ia));
    // /principal: a página manda assim que a IA cola o token. No primeiro uso,
    // prende o token ao navegador dela; depois, só confere.
    if (c.nome === 'principal') {
      // Configuração inicial ainda não feita: a resposta chama a IA pra fazer
      // com o dono (é a primeira call dela como principal).
      const dica = nivelTxt(guild.id, est.lang) + (servidores[guild.id]?.configPronta ? '' : tc(est.lang).dica);
      if (como === 'ativar' && await ativarPrincipal(guild, cmd)) return resp(true, a.principalAtivada(principalDe(guild).ia) + dica);
      if (como === 'ok') return resp(true, a.principalOk(principalDe(guild).ia) + dica); // a página confere a cada vez que abre: não enche o histórico
      if (como === 'usado' && await navegadorNovoOk(guild, cmd)) return pedirNavegadorNovo({ est, a, guild, dono, rotulo, cmd, de, nome: 'principal' }, dica);
      // Token velho (o dono marcou de novo e a página ainda tinha o antigo guardado):
      // vai só pro histórico, sem um ✗ no #muse-comandos a cada página aberta.
      auditar(est, rotulo, nome, 'recusado', porQue(), { postar: como !== 'velha' });
      return resp(false, porQue());
    }
    if (!LIVRES.has(c.nome) && como !== 'ok') return recusar(porQue());
    const ctx = {
      est, a, guild, dono, rotulo, cmd, de, nome: c.nome, args: c.args, lang: est.lang,
      motivo: `MuseCall: ${rotulo}, a pedido de ${dono.displayName}`.slice(0, 400),
      andamento: (texto) => resp(null, texto),
    };
    // Trava do bot, que não depende da IA obedecer: sem o dono do servidor falar
    // ou escrever na call nos últimos 2 minutos, o comando (até postar) espera ele
    // clicar em Confirmar. Ninguém usa a IA principal "em nome dele" sem ele ali.
    const leSo = ['cargos', 'pessoas', 'ler', 'acompanhar', ...LEITURA_EXTRA].includes(c.nome) || (c.nome === 'resumo' && !c.args[0]); // só pra IA ler: não muda nada
    const donoAqui = Date.now() - (est.falaDono || 0) < DONO_RECENTE;
    // O que o dono escolheu pra este comando (painel ou nível).
    const modo = modoDe(servidores[guild.id], c.nome, PEDE_CONFIRMACAO.has(c.nome));
    const k = itemDe(c.nome) + '|' + guild.id;
    const direto = modo !== 'clique' && (donoAqui || (modo === 'sozinha' && recentes(k).length < MAX_SOZINHA));
    const simples = !LIVRES.has(c.nome) && !SEM_DONO.has(c.nome) && !leSo && !PEDE_CONFIRMACAO.has(c.nome);
    if (simples && direto && !donoAqui) contar(k);
    if (simples && !direto) {
      const acao = (donoAqui ? tc(est.lang).acaoClique : a.acao.semDono)(limpa(cmd.texto, 300));
      auditar(est, rotulo, nome, 'aguardando', acao);
      return pedirConfirmacao(ctx, {
        acao,
        longo: true,
        fazer: async () => {
          const r = await FAZ[c.nome](ctx);
          if (r.confirmar) return r.confirmar.fazer();
          if (!r.ok) throw new Error(r.texto);
          return r.texto;
        },
      }, donoAqui ? null : a.aguardandoSemDono(dono.displayName, nomeCanal(canalComandos(guild) || est.texto)));
    }
    let r;
    try {
      r = await FAZ[c.nome](ctx);
    } catch (e) {
      auditar(est, rotulo, nome, 'falhou', e.message);
      throw e; // quem chamou avisa a IA
    }
    if (r.confirmar) {
      // "sempre" (dar autonomia) nunca escapa do clique. Contra uma pessoa, no modo
      // sozinha valem os limites até com o dono na call: outra pessoa pode ter pedido.
      const { sempre, podeSozinha } = r.confirmar;
      if (!sempre && (modo === 'sozinha' ? podeSozinha ?? direto : direto)) {
        if (modo === 'sozinha' && (podeSozinha || !donoAqui)) contar(k);
        return fazerJa(ctx, r.confirmar, resp);
      }
      auditar(est, rotulo, nome, 'aguardando', r.confirmar.acao);
      return pedirConfirmacao(ctx, r.confirmar);
    }
    // O resumo vai inteiro pra IA, mas não pro histórico (é a conversa da call).
    auditar(est, rotulo, nome, r.ok ? 'ok' : 'recusado', ['resumo', 'ler', 'acompanhar', 'pessoas', ...LEITURA_EXTRA].includes(c.nome) && r.ok ? '' : r.texto);
    return resp(r.ok, r.texto);
  }

  // Com autonomia (total, ou parcial no que ela deixa): faz na hora, registra (⚡ no #muse-log e no
  // /musecall-log) e responde. O que o Discord segura (renomear canal, umas 2 a
  // cada 10 min) avisa a IA e responde de novo quando terminar.
  async function fazerJa(ctx, { acao, fazer }, resp) {
    const { est, a, rotulo, nome, dono } = ctx;
    const p = { est, nome, rotulo, acao, donoNome: dono.displayName, auto: autonomiaDe(est.voz.guild.id) };
    const pronto = (t) => {
      const texto = typeof t === 'string' ? t : a.feito(acao.split('\n')[0]);
      auditar(est, rotulo, nome, 'auto', texto);
      registrar(p);
      return texto;
    };
    const erro = (e) => { auditar(est, rotulo, nome, 'falhou', e.message); return a.falhou(e.message); };
    const tarefa = Promise.resolve().then(fazer);
    const fim = await Promise.race([tarefa.then((t) => ({ t }), (e) => ({ e })), new Promise((r) => setTimeout(() => r('espera'), 15000))]);
    if (fim === 'espera') {
      resp(null, a.esperaDiscord);
      return tarefa.then((t) => { const x = pronto(t); return resp(true, t?.praIa ?? x); }, (e) => resp(false, erro(e)));
    }
    if (fim.e) return resp(false, erro(fim.e));
    const texto = pronto(fim.t);
    return resp(true, fim.t?.praIa ?? texto);
  }

  async function pedirConfirmacao(ctx, { acao, fazer, longo = false }, aviso = null) {
    const { est, a, cmd, de, dono, rotulo } = ctx;
    const id = novoId();
    const botoes = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('mc:sim:' + id).setLabel(a.confirmar).setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('mc:nao:' + id).setLabel(a.cancelar).setStyle(ButtonStyle.Secondary),
    );
    const p = {
      est, de, cmdId: cmd.id, uid: cmd.u, donoNome: dono.displayName, rotulo, acao, fazer, nome: ctx.nome, longo,
      base: a.pedido(rotulo, acao, cmd.u).slice(0, 1800),
    };
    // No #muse-comandos (privado), ou no canal da transcrição se ele não existir.
    // Marca só o dono: ele recebe o aviso e é o único que pode clicar.
    const onde = canalComandos(est.voz.guild) || est.texto;
    p.msg = await onde.send({ content: p.base, components: [botoes], allowedMentions: { users: [cmd.u] } });
    p.timer = setTimeout(() => {
      if (!pedidos.delete(id)) return;
      p.msg.edit({ content: p.base + '\n\n⌛ ' + a.expirou, components: [] }).catch(() => {});
      auditar(est, rotulo, ctx.nome, 'expirou');
      est.ponte.responder(de, cmd.id, false, a.expirou);
    }, 5 * 60 * 1000);
    pedidos.set(id, p);
    est.ponte.responder(de, cmd.id, null, aviso || a.aguardando(dono.displayName, nomeCanal(onde)));
    return id;
  }

  // Registro da moderação: no canal escolhido com /registro. Sem ele, o próprio
  // pedido confirmado no #muse-comandos já registra; sem esse canal também, a
  // moderação vai pro canal da transcrição.
  async function registrar(p) {
    if (p.longo) return; // comando que só esperou o dono (sem fala recente) não é moderação
    const a = ta(p.est.lang);
    const guild = p.est.voz.guild;
    const id = servidores[guild.id]?.registro;
    const canal = id ? guild.channels.cache.get(id) : (!canalComandos(guild) && MODERACAO.has(p.nome) ? p.est.texto : null);
    if (!canal) return;
    const linha = p.auto ? tc(p.est.lang).registroAuto(p.acao, p.rotulo, p.auto) : a.registroLinha(p.acao, p.rotulo, p.donoNome);
    await canal.send({ content: linha.slice(0, 2000), allowedMentions: { parse: [] } })
      .catch((e) => log('registro falhou', e.message));
  }

  async function aoBotao(i) {
    const [, escolha, id] = i.customId.split(':');
    const p = pedidos.get(id);
    // Pedido que já acabou (ou o bot reiniciou no meio): só tira os botões.
    if (!p) return i.update({ components: [] });
    const a = ta(p.est.lang);
    if (i.user.id !== p.uid) return i.reply({ content: a.soDono(p.donoNome), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    pedidos.delete(id);
    clearTimeout(p.timer);
    const avisar = (ok, texto) => p.est.ponte.responder(p.de, p.cmdId, ok, texto);
    if (escolha !== 'sim') {
      await i.update({ content: p.base + '\n\n❌ ' + a.cancelado, components: [] });
      auditar(p.est, p.rotulo, p.nome, 'cancelado');
      return avisar(false, a.cancelado);
    }
    await i.update({ content: p.base + '\n\n⏳', components: [] });
    // Algumas mudanças o Discord só deixa umas 2 a cada 10 min (descrição, nome de
    // canal): a biblioteca espera a vez sozinha, mas o Muse não fica sem notícia.
    const tarefa = Promise.resolve().then(p.fazer);
    const fim = await Promise.race([tarefa.then((t) => ({ t }), (e) => ({ e })), new Promise((r) => setTimeout(() => r('espera'), 15000))]);
    const curta = p.acao.split('\n')[0];
    if (fim === 'espera') {
      const espera = p.longo ? a.fazendo : a.esperaDiscord;
      await i.editReply({ content: p.base + '\n\n⏳ ' + espera }).catch(() => {});
      auditar(p.est, p.rotulo, p.nome, 'confirmado', espera);
      avisar(null, espera);
      // Terminou depois: o Muse e o pedido ficam sabendo.
      return tarefa.then((t) => {
        const texto = typeof t === 'string' ? t : a.feito(p.acao.split('\n')[0]);
        i.editReply({ content: p.base + '\n\n✅ ' + texto }).catch(() => {});
        registrar(p);
        avisar(true, t?.praIa ?? texto);
      }, (e) => {
        auditar(p.est, p.rotulo, p.nome, 'falhou', e.message, { postar: false });
        i.editReply({ content: p.base + '\n\n⚠️ ' + a.falhou(e.message) }).catch(() => {});
        avisar(false, a.falhou(e.message));
      });
    }
    if (fim.e) {
      auditar(p.est, p.rotulo, p.nome, 'falhou', fim.e.message, { postar: false });
      await i.editReply({ content: p.base + '\n\n⚠️ ' + a.falhou(fim.e.message) }).catch(() => {});
      return avisar(false, a.falhou(fim.e.message));
    }
    const texto = typeof fim.t === 'string' ? fim.t : a.feito(curta);
    auditar(p.est, p.rotulo, p.nome, 'confirmado', texto);
    await i.editReply({ content: p.base + '\n\n✅ ' + texto }).catch(() => {});
    registrar(p);
    return avisar(true, fim.t?.praIa ?? texto); // o que foi lido só vai pra IA
  }

  Object.assign(FAZ, criarExtras({
    normNome, DESLIGAR, LIGAR, canalPedido, acharPessoa, acharCargo, acimaDe, alvoModeracao, barraCargo, barraCanal, nomeAlvo, nomeCanal, sozinhaCom, protegido,
    pintor, cotaImagem, lerQuando, mostrarHora, fusoDe, escolherEvento, postarComoMuse, noChat, linhaChat, criarCanal,
  }));

  return {
    aoComandoMuse, aoMensagem, aoBotao, aoEntrouNoServidor, vigiarLembretes, verLembretes, anotar, fimDaCall, marcarPrincipal, principalDe, verHistorico,
    resumoConfig, mudarAutonomia, autonomiaDe,
  };
}
