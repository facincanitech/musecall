// Tickets do MuseCall, no servidor do suporte: o dono posta o botão com
// /musecall-ticket, a pessoa abre um canal só dela, e a IA de suporte responde
// por texto pela página dela (docs/suporte.html). Quem quiser falar por voz
// chama a IA pra call em que está. Se a IA não der conta, ela chama o dono; e se
// ninguém responder em ESPERA, o bot chama sozinho.
//
// A conversa mora só no Discord: aqui ficam o canal, a pessoa e as horas.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, ModalBuilder, OverwriteType, PermissionFlagsBits as P, TextInputBuilder, TextInputStyle } from 'discord.js';
import { idiomaDe, limpa } from './ponte.mjs';

export const ESPERA = 10 * 60 * 1000;
const LONGE = 90 * 1000; // sem a página pedir a lista por isso: a IA não está vendo
const PARADA = 3 * 60 * 1000; // página aberta, mas ninguém responde: avisa do mesmo jeito
const PAGINA = 'https://facincanitech.github.io/musecall/suporte.html';
const APAGA = 24 * 60 * 60 * 1000; // o canal some 1 dia depois de encerrado
const MAX_ABERTOS = 40;
const MAX_MSGS = 40;

export const TEXTOS_TICKET = {
  pt: {
    painel: '🛟 **Suporte do MuseCall**\nDúvida ou problema com o MuseCall? Abra um ticket. Quem responde é a nossa **IA de suporte**, por texto ou entrando na sua call, e ela chama uma pessoa da equipe quando não der conta.',
    btAbrir: 'Abrir ticket',
    modal: 'Suporte do MuseCall', campo: 'Como a gente ajuda?',
    aberto: (c) => `✅ Ticket aberto: ${c}`,
    ja: (c) => `Você já tem um ticket aberto: ${c}`,
    cheio: 'Tem muito ticket aberto agora. Tente de novo mais tarde.',
    inicio: (uid, ia) => `🛟 <@${uid}>, ticket aberto. Quem lê e responde aqui é ${ia ? `**${ia}**, a IA de suporte do MuseCall, e ` : ''}o dono do servidor. Não mande senha, token nem link pessoal.\nPrefere por voz? Entre numa call de um servidor que tenha o MuseCall e clique em **Chamar pra minha call**.`,
    btCall: 'Chamar pra minha call', btFechar: 'Encerrar ticket',
    foraDaCall: 'Entre numa call de voz (aqui ou em outro servidor com o MuseCall) e clique de novo.',
    semPermissao: 'O MuseCall não tem permissão pra entrar nessa call.',
    soDono: 'Nesse servidor, só o dono pode chamar o suporte pra call: ele usa `/musecall-suporte` lá.',
    ocupado: 'O suporte já foi chamado pra outra call desse servidor. Tente de novo quando acabar.',
    semIa: 'O suporte por IA não está disponível agora. Escreva aqui que a equipe responde.',
    chamou: (call, srv) => `🔊 Suporte chamado pra call **${call}** (${srv}), por até 1 hora. A IA ouve a call pra poder responder, a call é avisada quando ela entrar, e qualquer pessoa na call pode tirar ela de lá.`,
    dono: (uid, motivo) => `🙋 <@${uid}>, precisam de você aqui: ${motivo}`,
    demora: 'ninguém respondeu este ticket ainda.', falta: 'a IA de suporte não está disponível.',
    fechado: '✅ Ticket encerrado. Este canal some em 24 horas.',
    naoSeu: 'Só quem abriu o ticket ou a equipe pode fazer isso.',
    erro: 'Não consegui abrir o ticket. Avise a equipe do servidor.',
  },
  en: {
    painel: '🛟 **MuseCall support**\nA question or a problem with MuseCall? Open a ticket. Our **support AI** replies, by text or by joining your call, and it calls someone from the team when it can’t solve it.',
    btAbrir: 'Open ticket',
    modal: 'MuseCall support', campo: 'How can we help?',
    aberto: (c) => `✅ Ticket opened: ${c}`,
    ja: (c) => `You already have an open ticket: ${c}`,
    cheio: 'There are too many open tickets right now. Try again later.',
    inicio: (uid, ia) => `🛟 <@${uid}>, ticket opened. The ones who read and reply here are ${ia ? `**${ia}**, the MuseCall support AI, and ` : ''}the server owner. Don’t send passwords, tokens or personal links.\nPrefer voice? Join a call in a server that has MuseCall and click **Call to my voice call**.`,
    btCall: 'Call to my voice call', btFechar: 'Close ticket',
    foraDaCall: 'Join a voice call (here or in another server with MuseCall) and click again.',
    semPermissao: 'MuseCall doesn’t have permission to join that call.',
    soDono: 'In that server, only the owner can call support to a voice call: they use `/musecall-suporte` there.',
    ocupado: 'Support was already called to another call in that server. Try again when it ends.',
    semIa: 'AI support isn’t available right now. Write here and the team will reply.',
    chamou: (call, srv) => `🔊 Support called to **${call}** (${srv}), for up to 1 hour. The AI listens to the call so it can reply, the call is told when it joins, and anyone in the call can remove it.`,
    dono: (uid, motivo) => `🙋 <@${uid}>, you’re needed here: ${motivo}`,
    demora: 'nobody has replied to this ticket yet.', falta: 'the support AI isn’t available.',
    fechado: '✅ Ticket closed. This channel goes away in 24 hours.',
    naoSeu: 'Only the person who opened the ticket or the team can do that.',
    erro: 'I couldn’t open the ticket. Please tell the server team.',
  },
  es: {
    painel: '🛟 **Soporte de MuseCall**\n¿Una duda o un problema con MuseCall? Abre un ticket. Responde nuestra **IA de soporte**, por texto o entrando en tu llamada, y llama a una persona del equipo cuando no pueda resolverlo.',
    btAbrir: 'Abrir ticket',
    modal: 'Soporte de MuseCall', campo: '¿Cómo te ayudamos?',
    aberto: (c) => `✅ Ticket abierto: ${c}`,
    ja: (c) => `Ya tienes un ticket abierto: ${c}`,
    cheio: 'Hay demasiados tickets abiertos ahora. Inténtalo más tarde.',
    inicio: (uid, ia) => `🛟 <@${uid}>, ticket abierto. Aquí leen y responden ${ia ? `**${ia}**, la IA de soporte de MuseCall, y ` : ''}el dueño del servidor. No envíes contraseñas, tokens ni enlaces personales.\n¿Prefieres por voz? Entra en una llamada de un servidor que tenga MuseCall y haz clic en **Llamar a mi llamada**.`,
    btCall: 'Llamar a mi llamada', btFechar: 'Cerrar ticket',
    foraDaCall: 'Entra en una llamada de voz (aquí o en otro servidor con MuseCall) y haz clic de nuevo.',
    semPermissao: 'MuseCall no tiene permiso para entrar en esa llamada.',
    soDono: 'En ese servidor, solo el dueño puede llamar al soporte a una llamada: usa `/musecall-suporte` allí.',
    ocupado: 'El soporte ya fue llamado a otra llamada de ese servidor. Inténtalo cuando termine.',
    semIa: 'El soporte por IA no está disponible ahora. Escribe aquí y el equipo responde.',
    chamou: (call, srv) => `🔊 Soporte llamado a **${call}** (${srv}), por hasta 1 hora. La IA escucha la llamada para poder responder, la llamada recibe un aviso cuando entre, y cualquiera en la llamada puede sacarla.`,
    dono: (uid, motivo) => `🙋 <@${uid}>, te necesitan aquí: ${motivo}`,
    demora: 'nadie ha respondido este ticket todavía.', falta: 'la IA de soporte no está disponible.',
    fechado: '✅ Ticket cerrado. Este canal desaparece en 24 horas.',
    naoSeu: 'Solo quien abrió el ticket o el equipo puede hacer eso.',
    erro: 'No pude abrir el ticket. Avisa al equipo del servidor.',
  },
};
export const tTicket = (lang) => TEXTOS_TICKET[lang] || TEXTOS_TICKET.en;

const linhas = (s, max) => String(s || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const semMarca = (s) => limpa(s, 40).replace(/[*_`~|\\<>@:]/g, '') || '?';
const MARCA = /^(🛟|💬) \*\*([^*]+):\*\* ([\s\S]+)$/u; // o que o bot posta em nome da IA e da pessoa

export function criarTickets({ client, servidores, salvarServidores, servidorDoSuporte, suporte, podeNaCall, email = null, log = () => {} }) {
  const casa = () => client.guilds.cache.get(servidorDoSuporte);
  const todos = () => ((servidores[servidorDoSuporte] ||= {}).tickets ||= {});
  const aberto = (id) => { const t = servidorDoSuporte && todos()[id]; return t && !t.fechado ? t : null; };
  const conversas = new Map(); // canal -> [{ de, quem, texto, hora }]
  const abrindo = new Set();
  let vista = 0; // última vez que a página da IA pediu a lista
  const privado = (i, content) => i.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  const botaoAbrir = (t) => new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tk:abrir').setLabel(t.btAbrir).setEmoji('🛟').setStyle(ButtonStyle.Primary));
  const botoes = (t) => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tk:call').setLabel(t.btCall).setEmoji('🔊').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('tk:fechar').setLabel(t.btFechar).setStyle(ButtonStyle.Secondary),
  );

  // Uma mensagem do canal vira linha da conversa. null: aviso do bot.
  function lerMsg(m, t) {
    let texto = [m.cleanContent ?? m.content, ...[...(m.attachments?.values() || [])].map((a) => '[' + (a.name || 'anexo') + ']')].filter(Boolean).join(' ');
    const hora = m.createdTimestamp;
    if (m.author.id === client.user.id) {
      const x = MARCA.exec(texto);
      return x && { de: x[1] === '🛟' ? 'ia' : 'pessoa', quem: x[2], texto: x[3], hora };
    }
    if (m.author.bot || m.webhookId || m.system || !texto) return null;
    texto = linhas(texto, 2000);
    return { de: m.author.id === t.uid ? 'pessoa' : 'equipe', quem: limpa(m.member?.displayName || m.author.username, 40), texto, hora };
  }
  async function conversa(id, t) {
    if (conversas.has(id)) return conversas.get(id);
    const ms = await client.channels.cache.get(id).messages.fetch({ limit: MAX_MSGS });
    if (!conversas.has(id)) conversas.set(id, [...ms.values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp).map((m) => lerMsg(m, t)).filter(Boolean));
    return conversas.get(id);
  }
  function anotar(id, t, linha) {
    const c = conversas.get(id);
    if (c) { c.push(linha); if (c.length > MAX_MSGS) c.shift(); }
    // Espera conta da primeira mensagem sem resposta, não da última.
    if (linha.de === 'pessoa') t.espera ||= linha.hora;
    else { delete t.espera; if (linha.de === 'equipe') delete t.chamou; }
    salvarServidores();
  }

  // ---------- Discord ----------

  // /musecall-ticket: o dono posta o botão no canal em que está.
  async function postar(i) {
    const t = tTicket(idiomaDe(i.locale));
    if (i.guild?.id !== servidorDoSuporte || i.user.id !== i.guild.ownerId) return privado(i, t.naoSeu);
    const ts = tTicket(idiomaDe(i.guild.preferredLocale));
    await i.channel.send({ content: ts.painel, components: [botaoAbrir(ts)], allowedMentions: { parse: [] } });
    return privado(i, '✅');
  }

  async function abrir(i) {
    const lang = idiomaDe(i.locale), t = tTicket(lang), g = i.guild;
    if (g?.id !== servidorDoSuporte) return;
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const meu = Object.entries(todos()).find(([id, x]) => x.uid === i.user.id && !x.fechado && g.channels.cache.has(id));
    if (meu) return i.editReply(t.ja(`<#${meu[0]}>`));
    if (abrindo.has(i.user.id)) return i.deleteReply().catch(() => {});
    if (Object.values(todos()).filter((x) => !x.fechado).length >= MAX_ABERTOS) return i.editReply(t.cheio);
    const assunto = linhas(i.fields.getTextInputValue('assunto'), 1500);
    if (!assunto) return i.deleteReply().catch(() => {});
    abrindo.add(i.user.id);
    try {
      const nome = semMarca(i.member?.displayName || i.user.username);
      const canal = await g.channels.create({
        name: 'suporte-' + nome.toLowerCase().replace(/\s+/g, '-').slice(0, 30), type: ChannelType.GuildText, parent: i.channel?.parentId || null,
        permissionOverwrites: [
          { id: g.id, type: OverwriteType.Role, deny: [P.ViewChannel] },
          { id: i.user.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] },
          { id: client.user.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels] },
        ],
      });
      const tk = todos()[canal.id] = { uid: i.user.id, nome, lang, criado: Date.now() };
      conversas.set(canal.id, []);
      await canal.send({ content: t.inicio(i.user.id, suporte.nomeIa()), components: [botoes(t)], allowedMentions: { users: [i.user.id] } });
      await canal.send({ content: `💬 **${nome}:** ${assunto}`, allowedMentions: { parse: [] } });
      anotar(canal.id, tk, { de: 'pessoa', quem: nome, texto: assunto, hora: Date.now() });
      log('ticket aberto', canal.id);
      if (!suporte.temIa()) await chamarDono(canal.id, t.falta);
      return await i.editReply(t.aberto(`<#${canal.id}>`));
    } catch (e) {
      log('abrir ticket falhou', e.message);
      return i.editReply(t.erro);
    } finally { abrindo.delete(i.user.id); }
  }

  // A pessoa chama a IA pra call em que está, em qualquer servidor com o bot.
  function chamarPraCall(i, tk) {
    const t = tTicket(tk.lang);
    if (i.user.id !== tk.uid) return privado(i, t.naoSeu);
    if (!suporte.temIa()) return privado(i, t.semIa);
    let voz = null;
    for (const g of client.guilds.cache.values()) voz ||= g.voiceStates.cache.get(i.user.id)?.channel || null;
    if (!voz) return privado(i, t.foraDaCall);
    if (!suporte.podeChamar(i.user.id, voz)) return privado(i, t.soDono);
    if (!podeNaCall(voz)) return privado(i, t.semPermissao);
    const antes = suporte.chamadoDe(voz.guild.id);
    if (antes && antes.call !== voz.id && i.user.id !== voz.guild.ownerId) return privado(i, t.ocupado);
    suporte.chamar(voz.guild, voz);
    return i.reply({ content: t.chamou(semMarca(voz.name), semMarca(voz.guild.name)), allowedMentions: { parse: [] } });
  }

  async function aoInteragir(i) {
    if (i.customId === 'tk:abrir') {
      const t = tTicket(idiomaDe(i.locale));
      const campo = new TextInputBuilder().setCustomId('assunto').setLabel(t.campo).setStyle(TextInputStyle.Paragraph).setMaxLength(1500).setRequired(true);
      return i.showModal(new ModalBuilder().setCustomId('tk:modal').setTitle(t.modal).addComponents(new ActionRowBuilder().addComponents(campo)));
    }
    if (i.customId === 'tk:modal') return abrir(i);
    const tk = aberto(i.channelId);
    if (!tk) return i.deferUpdate();
    if (i.customId === 'tk:call') return chamarPraCall(i, tk);
    if (i.customId === 'tk:fechar') {
      if (i.user.id !== tk.uid && i.user.id !== i.guild.ownerId) return privado(i, tTicket(idiomaDe(i.locale)).naoSeu);
      await i.deferUpdate();
      return fechar(i.channelId);
    }
  }

  // Mensagem num canal de ticket. true: era de um, ninguém mais trata.
  function aoMensagem(m) {
    const tk = aberto(m.channelId);
    if (!tk) return false;
    const linha = lerMsg(m, tk);
    if (linha) anotar(m.channelId, tk, linha);
    return true;
  }

  async function chamarDono(id, motivo) {
    const tk = aberto(id), g = casa(), canal = client.channels.cache.get(id);
    if (!tk || !g || !canal) return false;
    await canal.send({ content: tTicket(tk.lang).dono(g.ownerId, linhas(motivo, 500)), allowedMentions: { users: [g.ownerId] } });
    tk.chamou = Date.now();
    salvarServidores();
    log('ticket: dono chamado', id);
    return true;
  }
  async function fechar(id) {
    const tk = aberto(id), canal = client.channels.cache.get(id);
    if (!tk) return;
    tk.fechado = Date.now();
    conversas.delete(id);
    salvarServidores();
    log('ticket encerrado', id);
    await canal?.send({ content: tTicket(tk.lang).fechado, allowedMentions: { parse: [] } }).catch(() => {});
    await canal?.permissionOverwrites?.edit(tk.uid, { SendMessages: false }).catch(() => {});
  }

  // ---------- A página da IA ----------

  async function lista() {
    vista = Date.now();
    const saida = [];
    if (!servidorDoSuporte) return saida;
    for (const [id, t] of Object.entries(todos())) {
      if (t.fechado || !client.channels.cache.has(id)) continue;
      const c = await conversa(id, t).catch(() => null);
      if (c) saida.push({ id, quem: t.nome, espera: t.espera || null, chamou: !!t.chamou, conversa: c });
    }
    return saida.sort((a, b) => (a.espera || Infinity) - (b.espera || Infinity));
  }
  // O que a IA faz num ticket: responder, chamar o dono ou encerrar. Mais nada.
  async function agir({ id, acao, texto } = {}) {
    const tk = aberto(String(id || '')), canal = client.channels.cache.get(String(id || ''));
    if (!tk || !canal) return { status: 404, erro: 'Esse ticket não está mais aberto.' };
    const txt = linhas(texto, 1800);
    if (acao === 'fechar') { await fechar(canal.id); return { ok: true }; }
    if (!txt) return { status: 400, erro: 'Escreva o texto primeiro.' };
    if (acao === 'chamar') {
      if (Date.now() - (tk.chamou || 0) < 6 * ESPERA) return { status: 409, erro: 'O dono já foi chamado neste ticket. Espere a resposta dele.' };
      return { ok: await chamarDono(canal.id, txt) };
    }
    if (acao !== 'responder') return { status: 400, erro: 'Pedido inválido.' };
    const nome = semMarca(suporte.nomeIa());
    await canal.send({ content: `🛟 **${nome}:** ${txt}`, allowedMentions: { parse: [] } });
    anotar(canal.id, tk, { de: 'ia', quem: nome, texto: txt, hora: Date.now() });
    return { ok: true };
  }

  // Um e-mail só com tudo que espera e ainda não foi avisado. Cada espera avisa uma vez.
  async function avisarPorEmail(agora) {
    if (!email || !suporte.temIa()) return;
    const falta = (desde) => agora - desde > (agora - vista > LONGE ? 0 : PARADA);
    const tks = Object.entries(todos()).filter(([id, t]) => !t.fechado && t.espera && !(t.email >= t.espera) && falta(t.espera) && client.channels.cache.has(id)).map(([, t]) => t);
    const cs = suporte.chamadosSemVisita().filter((c) => !c.pedido.email && falta(c.pedido.desde || 0));
    const n = tks.length + cs.length;
    if (!n) return;
    const linhasDoEmail = [...tks.map((t) => `- Ticket de ${t.nome}`), ...cs.map((c) => `- Chamaram pra call "${semMarca(c.call)}" (${semMarca(c.servidor)})`)];
    const foi = await email(`MuseCall: ${n === 1 ? '1 pedido' : n + ' pedidos'} de suporte esperando`, `${linhasDoEmail.join('\n')}\n\nAbra o seu link de suporte do MuseCall (o que está guardado com você) e responda por lá.\nSe este navegador já entrou uma vez, basta: ${PAGINA}\n`);
    if (!foi) return;
    for (const t of tks) t.email = agora;
    for (const c of cs) c.pedido.email = agora;
    salvarServidores();
  }

  async function varrer(agora = Date.now()) {
    const g = casa();
    if (!g || g.available === false) return; // Discord fora: não dá pra saber o que existe
    for (const [id, t] of Object.entries(todos())) {
      const canal = g.channels.cache.get(id);
      if (!canal) { delete todos()[id]; conversas.delete(id); salvarServidores(); continue; }
      if (t.fechado) { if (agora - t.fechado > APAGA) await canal.delete('Ticket encerrado').catch((e) => log('apagar ticket falhou', e.message)); continue; }
      // Uma vez por espera, e no máximo de hora em hora.
      const jaChamou = t.chamou && (t.chamou >= t.espera || agora - t.chamou < 6 * ESPERA);
      if (t.espera && !jaChamou && agora - t.espera > ESPERA) await chamarDono(id, tTicket(t.lang).demora).catch((e) => log('chamar dono falhou', e.message));
    }
    await avisarPorEmail(agora);
  }

  return { postar, aoInteragir, aoMensagem, lista, agir, varrer };
}
