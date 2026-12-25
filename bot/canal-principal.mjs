// O #muse-principal: botões no lugar dos comandos do MuseCall.
//
// A IA principal tem uma sala fixa (principal.casa: a call de onde veio o link
// dela). O botão Chamar leva essa sala pra call em que a pessoa está, então o
// link continua valendo quando o bot sai e volta, até em outra call.
// Privado como os outros canais do bot. Chamar e tirar: quem gerencia o servidor.
// O link com o token e marcar a IA: só o dono. Os outros botões rodam o próprio comando
// (rodar), com as respostas dele; o que o Discord confere no comando de barra
// (quem pode usar) aqui é conferido no agir().
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, ModalBuilder, OverwriteType, PermissionFlagsBits as P, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { idiomaDe } from './ponte.mjs';
import { IDIOMAS } from './idioma-servidor.mjs';
import { AUTONOMIAS, tc } from './config.mjs';
import { tAvisos } from './avisos.mjs';
import { tSup } from './suporte.mjs';

export const TEXTOS_CANAL_PRINCIPAL = {
  pt: {
    canal: 'muse-principal', topico: 'Botões da IA principal: chamar pra call, tirar, ver o link.',
    painel: (ia) => `## 👑 IA principal: ${ia ? '**' + ia + '**' : 'nenhuma ainda'}\nEntre numa call e aperte:\n**🎙️ Chamar pra call**: o MuseCall entra na sua call. ${ia ? 'Se a página de ' + ia + ' está aberta, ela já volta a ouvir.' : ''}\n**🚪 Tirar da call**: o MuseCall sai. Os links continuam valendo.\n**👑 Chamar IA principal**: ${ia ? 'dá pro dono o link e o token de ' + ia + '. Use quando ela não estiver na call. O link é sempre o mesmo.' : 'o dono diz o nome da IA e recebe o link e o token dela.'}`,
    resto: 'Os outros Muses: cada pessoa chama o seu com `/musecall`.\n\n**Trocar IA principal**: marca outra IA, ou a mesma com token novo. · **🎨 Voz** · **⚙️ Configuração**: painel, idioma, autonomia e sons. · **📜 Registro**: o que as IAs fizeram. · **💎 Plano** · **🛡️ Guardião**: liga ou desliga a moderação. · **🛟 Suporte**: quando a IA de suporte pode entrar. · **♻️ Trocar links**: mata os links desta call.',
    bts: { voz: 'Voz', config: 'Configuração', log: 'Registro', plano: 'Plano', guardiao: 'Guardião', suporte: 'Suporte', novo: 'Trocar links' },
    ligar: 'Ligar', desligar: 'Desligar', qualVoz: (ia) => (ia ? `Escolha a voz de **${ia}**:` : 'Escolha a voz dos seus Muses:'), escolhaVoz: 'Voz', escolhaAut: 'Autonomia da IA principal', escolhaSons: 'Sons na call', escolhaIdioma: 'Idioma do MuseCall neste servidor', idiomaMudou: (l) => `✅ O MuseCall agora fala **${l}** neste servidor: canais, avisos e calls.`,
    ajustes: 'Pra mudar por aqui:', qualSuporte: 'Quando a IA de suporte pode entrar nas suas calls?',
    certezaNovo: '⚠️ Isso troca o link da call em que você está. **Os links de todos os Muses dela param de funcionar**, até o da IA principal se for a sala dela. Só faça se algum link vazou.', btCerteza: 'Trocar mesmo assim',
    entrou: (call, ia) => `✅ MuseCall na call 🔊 **${call}**. ${ia ? 'Se a página de **' + ia + '** está aberta, ela já ouve vocês. Se ela não responder, o dono aperta 👑 **Chamar IA principal**.' : 'Pra trazer a IA, o dono aperta 👑 **Chamar IA principal**.'}`,
    btPadrao: 'Chamar pra call', btSair: 'Tirar da call', btChamar: 'Chamar IA principal', btTrocar: 'Trocar IA principal',
    modal: 'IA principal', campo: 'Nome da IA (gera um token novo)',
    soGerente: 'Só quem gerencia o servidor usa este botão.', soDono: 'Só o dono do servidor usa este botão.',
    foraDaCall: 'Entre numa call de voz primeiro e aperte de novo.',
    semIa: 'Este servidor ainda não tem IA principal. O dono marca no botão 👑 **Chamar IA principal**.',
    chamou: (ia, call, dono) => `✅ MuseCall na call 🔊 **${call}**, com a sala de **${ia}**. Se a página dela ainda está aberta, ela já ouve vocês. ${dono ? 'Se fechou, mande o texto acima pra ela.' : 'Se fechou, ela volta pelo mesmo link.'}`,
    salaNova: (ia, call, dono) => `✅ MuseCall na call 🔊 **${call}**. ${dono ? 'Mande o texto acima pra **' + ia + '**: daqui pra frente o link dela é este.' : 'Falta o link de **' + ia + '**: peça pro dono do servidor apertar 👑 **Chamar IA principal** e mandar pra ela.'}`,
    jaEsta: (ia, call, dono) => `O MuseCall já está na call 🔊 **${call}** com a sala de **${ia}**. Se ela não responde, a página dela fechou: ${dono ? 'mande o texto acima pra ela.' : 'ela volta pelo mesmo link.'}`,
    outrosMuses: (nomes, ia) => `Nesta call já tem Muse em outra sala (${nomes}), e trocar pra sala de ${ia} derrubaria ele. Se quiser trocar mesmo assim, aperte 🚪 **Tirar da call** e depois 👑 **Chamar IA principal** de novo.`,
    saiu: '👋 Saí da call. Os links continuam os mesmos: pra voltar, entre numa call e aperte 🎙️ **Chamar pra call**.',
    naoEsta: 'O MuseCall não está em nenhuma call agora.',
    erro: 'Não deu certo agora. Tente de novo daqui a pouco.',
  },
  en: {
    canal: 'muse-main', topico: 'Main AI buttons: call it in, send it out, see the link.',
    painel: (ia) => `## 👑 Main AI: ${ia ? '**' + ia + '**' : 'none yet'}\nJoin a call and press:\n**🎙️ Bring to the call**: MuseCall joins your call. ${ia ? 'If ' + ia + '’s page is open, it hears you again.' : ''}\n**🚪 Leave the call**: MuseCall leaves. The links keep working.\n**👑 Bring main AI**: ${ia ? 'gives the owner ' + ia + '’s link and token. Use it when it isn’t in the call. The link is always the same.' : 'the owner types the AI’s name and gets its link and token.'}`,
    resto: 'Other Muses: each person brings their own with `/musecall`.\n\n**Change main AI**: picks another AI, or the same one with a new token. · **🎨 Voice** · **⚙️ Settings**: panel, language, autonomy and sounds. · **📜 Log**: what the AIs did. · **💎 Plan** · **🛡️ Guardian**: turns moderation on or off. · **🛟 Support**: when the support AI may join. · **♻️ Replace links**: kills this call’s links.',
    bts: { voz: 'Voice', config: 'Settings', log: 'Log', plano: 'Plan', guardiao: 'Guardian', suporte: 'Support', novo: 'Replace links' },
    ligar: 'Turn on', desligar: 'Turn off', qualVoz: (ia) => (ia ? `Pick **${ia}**’s voice:` : 'Pick your Muses’ voice:'), escolhaVoz: 'Voice', escolhaAut: 'Main AI autonomy', escolhaSons: 'Sounds in the call', escolhaIdioma: 'MuseCall language in this server', idiomaMudou: (l) => `✅ MuseCall now speaks **${l}** in this server: channels, notices and calls.`,
    ajustes: 'To change it here:', qualSuporte: 'When may the support AI join your calls?',
    certezaNovo: '⚠️ This replaces the link of the call you are in. **The links of every Muse in it stop working**, even the main AI’s if this is its room. Only do it if a link leaked.', btCerteza: 'Replace anyway',
    entrou: (call, ia) => `✅ MuseCall is in 🔊 **${call}**. ${ia ? 'If **' + ia + '**’s page is open, it already hears you. If it doesn’t answer, the owner presses 👑 **Bring main AI**.' : 'To bring the AI, the owner presses 👑 **Bring main AI**.'}`,
    btPadrao: 'Bring to the call', btSair: 'Leave the call', btChamar: 'Bring main AI', btTrocar: 'Change main AI',
    modal: 'Main AI', campo: 'AI name (creates a new token)',
    soGerente: 'Only people who manage the server can use this button.', soDono: 'Only the server owner can use this button.',
    foraDaCall: 'Join a voice call first and press it again.',
    semIa: 'This server has no main AI yet. The owner picks it with 👑 **Bring main AI**.',
    chamou: (ia, call, dono) => `✅ MuseCall is in 🔊 **${call}**, with **${ia}**’s room. If its page is still open, it already hears you. ${dono ? 'If it closed, send it the text above.' : 'If it closed, it comes back through the same link.'}`,
    salaNova: (ia, call, dono) => `✅ MuseCall is in 🔊 **${call}**. ${dono ? 'Send the text above to **' + ia + '**: from now on this is its link.' : '**' + ia + '** still needs its link: ask the server owner to press 👑 **Bring main AI** and send it.'}`,
    jaEsta: (ia, call, dono) => `MuseCall is already in 🔊 **${call}** with **${ia}**’s room. If it isn’t answering, its page closed: ${dono ? 'send it the text above.' : 'it comes back through the same link.'}`,
    outrosMuses: (nomes, ia) => `This call already has a Muse in another room (${nomes}), and switching to ${ia}’s room would drop it. To switch anyway, press 🚪 **Leave the call** and then 👑 **Bring main AI** again.`,
    saiu: '👋 I left the call. The links stay the same: to come back, join a call and press 🎙️ **Bring to the call**.',
    naoEsta: 'MuseCall isn’t in any call right now.',
    erro: 'That didn’t work. Try again in a moment.',
  },
  es: {
    canal: 'muse-principal', topico: 'Botones de la IA principal: llamarla, sacarla, ver el enlace.',
    painel: (ia) => `## 👑 IA principal: ${ia ? '**' + ia + '**' : 'ninguna todavía'}\nEntra en una llamada y pulsa:\n**🎙️ Traer a la llamada**: MuseCall entra en tu llamada. ${ia ? 'Si la página de ' + ia + ' está abierta, vuelve a oír.' : ''}\n**🚪 Sacar de la llamada**: MuseCall sale. Los enlaces siguen valiendo.\n**👑 Traer IA principal**: ${ia ? 'da al dueño el enlace y el token de ' + ia + '. Úsalo cuando no esté en la llamada. El enlace es siempre el mismo.' : 'el dueño escribe el nombre de la IA y recibe su enlace y su token.'}`,
    resto: 'Los otros Muses: cada persona trae el suyo con `/musecall`.\n\n**Cambiar IA principal**: elige otra IA, o la misma con token nuevo. · **🎨 Voz** · **⚙️ Configuración**: panel, idioma, autonomía y sonidos. · **📜 Registro**: lo que hicieron las IAs. · **💎 Plan** · **🛡️ Guardián**: enciende o apaga la moderación. · **🛟 Soporte**: cuándo puede entrar la IA de soporte. · **♻️ Cambiar enlaces**: anula los enlaces de esta llamada.',
    bts: { voz: 'Voz', config: 'Configuración', log: 'Registro', plano: 'Plan', guardiao: 'Guardián', suporte: 'Soporte', novo: 'Cambiar enlaces' },
    ligar: 'Encender', desligar: 'Apagar', qualVoz: (ia) => (ia ? `Elige la voz de **${ia}**:` : 'Elige la voz de tus Muses:'), escolhaVoz: 'Voz', escolhaAut: 'Autonomía de la IA principal', escolhaSons: 'Sonidos en la llamada', escolhaIdioma: 'Idioma de MuseCall en este servidor', idiomaMudou: (l) => `✅ MuseCall ahora habla **${l}** en este servidor: canales, avisos y llamadas.`,
    ajustes: 'Para cambiarlo aquí:', qualSuporte: '¿Cuándo puede entrar la IA de soporte en tus llamadas?',
    certezaNovo: '⚠️ Esto cambia el enlace de la llamada en la que estás. **Los enlaces de todos sus Muses dejan de funcionar**, incluso el de la IA principal si es su sala. Hazlo solo si se filtró un enlace.', btCerteza: 'Cambiar igual',
    entrou: (call, ia) => `✅ MuseCall está en 🔊 **${call}**. ${ia ? 'Si la página de **' + ia + '** está abierta, ya los oye. Si no responde, el dueño pulsa 👑 **Traer IA principal**.' : 'Para traer la IA, el dueño pulsa 👑 **Traer IA principal**.'}`,
    btPadrao: 'Traer a la llamada', btSair: 'Sacar de la llamada', btChamar: 'Traer IA principal', btTrocar: 'Cambiar IA principal',
    modal: 'IA principal', campo: 'Nombre de la IA (genera un token nuevo)',
    soGerente: 'Solo quien administra el servidor usa este botón.', soDono: 'Solo el dueño del servidor usa este botón.',
    foraDaCall: 'Entra primero en una llamada de voz y púlsalo de nuevo.',
    semIa: 'Este servidor todavía no tiene IA principal. El dueño la elige con 👑 **Traer IA principal**.',
    chamou: (ia, call, dono) => `✅ MuseCall está en 🔊 **${call}**, con la sala de **${ia}**. Si su página sigue abierta, ya los oye. ${dono ? 'Si se cerró, mándale el texto de arriba.' : 'Si se cerró, vuelve por el mismo enlace.'}`,
    salaNova: (ia, call, dono) => `✅ MuseCall está en 🔊 **${call}**. ${dono ? 'Mándale el texto de arriba a **' + ia + '**: de ahora en adelante este es su enlace.' : 'Falta el enlace de **' + ia + '**: pide al dueño del servidor que pulse 👑 **Traer IA principal** y se lo mande.'}`,
    jaEsta: (ia, call, dono) => `MuseCall ya está en 🔊 **${call}** con la sala de **${ia}**. Si no responde, su página se cerró: ${dono ? 'mándale el texto de arriba.' : 'vuelve por el mismo enlace.'}`,
    outrosMuses: (nomes, ia) => `En esta llamada ya hay un Muse en otra sala (${nomes}), y cambiar a la sala de ${ia} lo sacaría. Si quieres cambiar igual, pulsa 🚪 **Sacar de la llamada** y luego 👑 **Traer IA principal** otra vez.`,
    saiu: '👋 Salí de la llamada. Los enlaces siguen iguales: para volver, entra en una llamada y pulsa 🎙️ **Traer a la llamada**.',
    naoEsta: 'MuseCall no está en ninguna llamada ahora.',
    erro: 'No funcionó ahora. Inténtalo de nuevo en un momento.',
  },
};
export const tPrincipal = (lang) => TEXTOS_CANAL_PRINCIPAL[lang] || TEXTOS_CANAL_PRINCIPAL.en;

// preparar(i, t): põe o bot na call de quem apertou (o prepararCall do bot).
// marcar(i, nome): o mesmo do /musecall-principal. mostrarLink(i, cfg, voz): link e
// token na resposta já adiada.
export function criarCanalPrincipal({ client, servidores, salvarServidores, canais, pontes, principalDe, preparar, marcar, mostrarLink, sairDaCall, rodar, vozes, idiomaServ = (g) => idiomaDe(g.preferredLocale), mudarIdioma, estadoGuardiao, log = () => {} }) {
  const privado = (i, content) => i.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  const semMarca = (s) => String(s || '').replace(/[*_`~|\\<>@]/g, '');

  // A call de onde veio o link da IA principal (null: ainda não se sabe, ou foi apagada).
  function casaDe(guild) {
    const casa = principalDe(guild)?.casa;
    return casa && canais[casa]?.guild === guild.id ? casa : null;
  }
  // Ela está nesta sala: é daqui o link dela.
  function guardarCasa(guild, cfg) {
    const pr = principalDe(guild);
    const casa = Object.keys(canais).find((k) => canais[k] === cfg);
    if (!pr || !casa || pr.casa === casa) return;
    pr.casa = casa;
    salvarServidores();
  }

  function mensagem(guild) {
    const t = tPrincipal(idiomaServ(guild));
    const pr = principalDe(guild);
    const bt = (id, nome, emoji, estilo) => new ButtonBuilder().setCustomId('pr:' + id).setLabel(nome).setEmoji(emoji).setStyle(estilo);
    return {
      content: t.painel(pr ? semMarca(pr.ia) : '') + '\n\n' + t.resto, allowedMentions: { parse: [] },
      components: [new ActionRowBuilder().addComponents(
        bt('entrar', t.btPadrao, '🎙️', ButtonStyle.Success),
        bt('sair', t.btSair, '🚪', ButtonStyle.Secondary),
        bt('chamar', t.btChamar, '👑', ButtonStyle.Primary),
        ...(pr ? [bt('marcar', t.btTrocar, '🔁', ButtonStyle.Secondary)] : []),
      ), ...[[['voz', '🎨'], ['config', '⚙️'], ['log', '📜'], ['plano', '💎'], ['guardiao', '🛡️']], [['suporte', '🛟'], ['novo', '♻️']]]
        .map((l) => new ActionRowBuilder().addComponents(l.map(([id, emoji]) => bt(id, t.bts[id], emoji, ButtonStyle.Secondary))))],
    };
  }

  // Uma vez por servidor: se o dono apagar, não volta.
  async function criarCanal(guild) {
    const c = servidores[guild.id]?.canais;
    const cat = c?.categoria && guild.channels.cache.get(c.categoria);
    const eu = guild.members.me;
    if (!cat || c.principal || !eu?.permissions.has(P.ManageChannels)) return null;
    const t = tPrincipal(idiomaServ(guild));
    const canal = await guild.channels.create({
      name: t.canal, type: ChannelType.GuildText, parent: cat.id, topic: t.topico, reason: 'MuseCall: botões da IA principal',
      permissionOverwrites: [
        { id: guild.id, type: OverwriteType.Role, deny: [P.ViewChannel] },
        // Só dá pra pôr nas permissões o que o próprio bot tem.
        { id: client.user.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory].filter((x) => eu.permissions.has(x)) },
      ],
    });
    try { c.principalMsg = (await canal.send(mensagem(guild))).id; }
    catch (e) { await canal.delete('Sem os botões').catch(() => {}); throw e; }
    c.principal = canal.id;
    salvarServidores();
    log('canal da IA principal criado no servidor', guild.id);
    return canal;
  }

  // Marcaram ou tiraram a IA principal: o painel mostra o nome certo.
  async function atualizar(guild) {
    const c = servidores[guild.id]?.canais;
    const canal = c?.principal && guild.channels.cache.get(c.principal);
    if (!canal || !c.principalMsg) return;
    await canal.messages.edit(c.principalMsg, mensagem(guild)).catch((e) => log('painel da IA principal falhou', e.message));
  }

  // Só põe o bot na call, sem link nenhum: um link só no painel, o da principal.
  // Vem com a sala dela, se já se sabe qual é e não tem Muse de outra sala aqui.
  async function entrar(i, t) {
    const voz = i.guild.voiceStates.cache.get(i.user.id)?.channel;
    if (!voz) return privado(i, t.foraDaCall);
    const content = t.entrou(voz.name, semMarca(principalDe(i.guild)?.ia));
    const est = pontes.get(voz.id);
    const casa = casaDe(i.guild);
    if (est?.conexao && !est.soGuarda && (!casa || est.cfg === canais[casa] || est.ponte.muses().length)) return privado(i, content);
    const pronto = await preparar(i, casa);
    return pronto && i.editReply({ content: content + (pronto.avisos || ''), allowedMentions: { parse: [] } });
  }

  // Traz a sala da IA principal pra call. O dono já recebe o link e o token, sem
  // ter que apertar outro botão; quem gerencia só chama.
  async function chamar(i, t, dono) {
    const voz = i.guild.voiceStates.cache.get(i.user.id)?.channel;
    const pr = principalDe(i.guild);
    if (!voz) return privado(i, t.foraDaCall);
    if (!pr) return dono ? perguntarNome(i, t) : privado(i, t.semIa);
    const casa = casaDe(i.guild), ia = semMarca(pr.ia);
    const est = pontes.get(voz.id);
    let cfg = canais[casa], avisos = '', texto = t.jaEsta;
    if (est?.conexao && !est.soGuarda && casa && est.cfg === cfg) await i.deferReply({ flags: MessageFlags.Ephemeral });
    else {
      const outros = est?.conexao && !est.soGuarda && casa ? est.ponte.muses().map((p) => semMarca(p.nome)) : [];
      if (outros.length) return privado(i, t.outrosMuses(outros.join(', '), ia));
      const pronto = await preparar(i, casa);
      if (!pronto) return null; // já respondeu o porquê
      ({ cfg, avisos } = pronto);
      guardarCasa(i.guild, cfg);
      texto = casa ? t.chamou : t.salaNova;
      log('IA principal chamada pelo botão', voz.id);
    }
    const content = texto(ia, voz.name, dono) + (avisos || '');
    if (!dono) return i.editReply({ content, allowedMentions: { parse: [] } });
    await mostrarLink(i, cfg, voz);
    return i.followUp({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  }

  // A janela com o nome da IA (marcar a primeira ou trocar).
  function perguntarNome(i, t) {
    const campo = new TextInputBuilder().setCustomId('ia').setLabel(t.campo).setStyle(TextInputStyle.Short).setMaxLength(40).setRequired(true);
    const atual = principalDe(i.guild)?.ia;
    if (atual) campo.setValue(atual);
    return i.showModal(new ModalBuilder().setCustomId('pr:modal').setTitle(t.modal).addComponents(new ActionRowBuilder().addComponents(campo)));
  }

  async function sair(i, t) {
    const est = [...pontes.values()].find((e) => e.voz.guild.id === i.guild.id && e.conexao && !e.soGuarda);
    if (!est) return privado(i, t.naoEsta);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    await sairDaCall(est.voz.id, 'botão do #muse-principal');
    return i.editReply({ content: t.saiu });
  }

  const botoes = (...l) => new ActionRowBuilder().addComponents(l.map(([id, nome, estilo = ButtonStyle.Secondary]) => new ButtonBuilder().setCustomId('pr:' + id).setLabel(nome).setStyle(estilo)));
  const menu = (id, nome, opcoes) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pr:' + id).setPlaceholder(nome).addOptions(opcoes.map(({ name, value }) => ({ label: name.slice(0, 100), value }))));
  const perguntar = (i, content, components) => i.reply({ content: content.slice(0, 2000), components, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  // Os botões que rodam um comando. pr:<ação>:<escolha> é a resposta da pergunta.
  // Devolve false se a ação não é daqui.
  async function comando(i, t, acao, escolha, dono) {
    const lang = idiomaDe(i.locale);
    const pode = (perm) => dono || !!i.memberPermissions?.has(perm);
    const valor = i.values?.[0];
    if (acao === 'log') return rodar(i, 'musecall-log'); // confere quem é
    if (acao === 'plano') return pode(P.ManageGuild) ? rodar(i, 'musecall-plano') : privado(i, t.soGerente);
    if (acao === 'voz') {
      // O dono troca a da IA principal; os outros, a dos Muses deles.
      const ia = dono ? principalDe(i.guild)?.ia : null;
      if (valor) return rodar(i, 'musecall-voz', { voz: valor, muse: ia });
      return perguntar(i, t.qualVoz(semMarca(ia)), [menu('voz', t.escolhaVoz, vozes(i))]);
    }
    if (acao === 'novo') {
      if (!pode(P.ManageChannels)) return privado(i, t.soGerente);
      if (escolha) return rodar(i, 'musecall-novo-link');
      return perguntar(i, t.certezaNovo, [botoes(['novo:sim', t.btCerteza, ButtonStyle.Danger])]);
    }
    if (!['config', 'guardiao', 'suporte'].includes(acao)) return false;
    if (!dono) return privado(i, t.soDono);
    if (acao === 'config') {
      if (escolha === 'idioma') {
        await i.deferReply({ flags: MessageFlags.Ephemeral });
        await mudarIdioma(i.guild, valor);
        return i.editReply({ content: tPrincipal(valor).idiomaMudou(IDIOMAS[valor]) });
      }
      if (valor) return rodar(i, 'musecall-config', { [escolha]: valor });
      await rodar(i, 'musecall-config');
      return i.followUp({
        content: t.ajustes, flags: MessageFlags.Ephemeral,
        components: [
          menu('config:idioma', t.escolhaIdioma, Object.entries(IDIOMAS).map(([value, name]) => ({ name, value }))),
          menu('config:autonomia', t.escolhaAut, AUTONOMIAS.map((v) => ({ name: tc(lang).escolha[v], value: v }))),
          menu('config:sons', t.escolhaSons, ['ligar', 'desligar'].map((v) => ({ name: tAvisos(lang).escolha[v], value: v }))),
        ],
      });
    }
    if (acao === 'guardiao') {
      if (escolha) return rodar(i, 'musecall-guardiao', { ligado: escolha === 'sim' });
      return perguntar(i, estadoGuardiao(i), [botoes(['guardiao:sim', t.ligar, ButtonStyle.Success], ['guardiao:nao', t.desligar])]);
    }
    if (escolha) return rodar(i, 'musecall-suporte', { acesso: escolha });
    return perguntar(i, t.qualSuporte, [botoes(...['sempre', 'call', 'encerrar'].map((v) => ['suporte:' + v, tSup(lang).escolha[v]]))]);
  }

  async function agir(i) {
    const t = tPrincipal(idiomaDe(i.locale));
    const dono = i.user.id === i.guild.ownerId;
    const [, acao, escolha] = i.customId.split(':');
    if (acao === 'entrar' || acao === 'chamar' || acao === 'sair') {
      if (!dono && !i.memberPermissions?.has(P.ManageGuild)) return privado(i, t.soGerente);
      return acao === 'entrar' ? entrar(i, t) : acao === 'chamar' ? chamar(i, t, dono) : sair(i, t);
    }
    const feito = await comando(i, t, acao, escolha, dono);
    if (feito !== false) return feito;
    if (!dono) return privado(i, t.soDono);
    if (acao === 'marcar') {
      if (!i.guild.voiceStates.cache.get(i.user.id)?.channel) return privado(i, t.foraDaCall);
      return perguntarNome(i, t);
    }
    if (acao === 'modal') return marcar(i, i.fields.getTextInputValue('ia'));
    return null;
  }

  async function aoInteragir(i) {
    if (!i.guild) return;
    try { await agir(i); } catch (e) {
      log('botão da IA principal falhou', e.message);
      const content = tPrincipal(idiomaDe(i.locale)).erro;
      if (i.deferred || i.replied) await i.editReply({ content }).catch(() => {});
      else await privado(i, content).catch(() => {});
    }
  }

  return { casaDe, guardarCasa, criarCanal, atualizar, aoInteragir };
}
