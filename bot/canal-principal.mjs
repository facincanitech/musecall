// O #muse-principal: botões no lugar dos comandos do MuseCall.
//
// A IA principal tem uma sala fixa (principal.casa: a call de onde veio o link
// dela). O botão Chamar leva essa sala pra call em que a pessoa está, então o
// link continua valendo quando o bot sai e volta, até em outra call.
// Todos veem e clicam, ninguém escreve. Chamar (convidar): qualquer um. Todo o
// resto, o link com o token, tirar da call, marcar a IA e "Mais opções": só o dono
// (conferido no agir()). Os botões do "Mais opções" rodam o próprio comando
// (rodar), com as respostas dele.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, ModalBuilder, OverwriteType, PermissionFlagsBits as P, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { idiomaDe } from './ponte.mjs';
import { normNome } from './acoes.mjs';
import { IDIOMAS } from './idioma-servidor.mjs';
import { AUTONOMIAS, tc } from './config.mjs';
import { tAvisos } from './avisos.mjs';
import { tSup } from './suporte.mjs';

export const TEXTOS_CANAL_PRINCIPAL = {
  pt: {
    canal: 'muse-principal', topico: 'Botões da IA principal: chamar pra call, tirar, ver o link.',
    painel: (ia) => `## 🎙️ MuseCall\n**Entre numa call e aperte um botão:**\n\n👑 **Chamar Muse principal**: ${ia ? 'traz **' + ia + '**.' : 'traz a IA que cuida do servidor. O dono escolhe o nome.'}\n🚪 **Tirar da call**: o MuseCall sai (só o dono).\n🎙️ **Chamar Muse padrão**: traz o seu próprio Muse${ia ? ', que não é ' + ia : ''}.`,
    mais: '**⚙️ Mais opções**',
    resto: '👑 **Trocar principal**: muda qual IA é a principal, ou gera um token novo.\n🎨 **Voz**: a voz do Muse.\n🔧 **Configuração**: painel, idioma, autonomia e sons.\n📜 **Registro**: o que as IAs fizeram.\n💎 **Plano**: Grátis, Plus ou Pro.\n🛡️ **Guardião**: liga ou desliga a moderação.\n🛟 **Suporte**: quando a IA de suporte pode entrar.\n♻️ **Trocar links**: só se algum link vazou.',
    bts: { voz: 'Voz', config: 'Configuração', log: 'Registro', plano: 'Plano', guardiao: 'Guardião', suporte: 'Suporte', novo: 'Trocar links' },
    ligar: 'Ligar', desligar: 'Desligar', qualVoz: (ia) => (ia ? `Escolha a voz de **${ia}**:` : 'Escolha a voz dos seus Muses:'), escolhaVoz: 'Voz', escolhaAut: 'Autonomia da IA principal', escolhaSons: 'Sons na call', escolhaIdioma: 'Idioma do MuseCall neste servidor', idiomaMudou: (l) => `✅ O MuseCall agora fala **${l}** neste servidor: canais, avisos e calls.`,
    ajustes: 'Pra mudar por aqui:', qualSuporte: 'Quando a IA de suporte pode entrar nas suas calls?',
    certezaNovo: '⚠️ Isso troca o link da call em que você está. **Os links de todos os Muses dela param de funcionar**, até o da IA principal se for a sala dela. Só faça se algum link vazou.', btCerteza: 'Trocar mesmo assim',
    btChamar: 'Chamar Muse principal', btSair: 'Tirar da call', btPadrao: 'Chamar Muse padrão', btMais: 'Mais opções', btTrocar: 'Trocar principal', btLink: 'Preciso do link', btVoz: 'Escolher voz',
    modal: 'IA principal', campo: 'Nome da IA (gera um token novo)',
    soDono: 'Só o dono do servidor usa este botão.',
    foraDaCall: 'Entre numa call de voz primeiro e aperte de novo.',
    semIa: 'Este servidor ainda não tem Muse principal. Peça pro dono do servidor apertar 👑 **Chamar Muse principal**.',
    on: (ia, call) => `✅ **${ia}** está on na call 🔊 **${call}**. É só falar com ele.\n\nNão respondeu? Escreva no app dele: *volta pra página do MuseCall*. Se a página fechou, aperte o botão aqui embaixo.`,
    mande: (ia, call) => `✅ O MuseCall está na call 🔊 **${call}**. **${ia}** ainda não. Copie o texto de cima e mande no app dele.`,
    soDonoTem: (ia, call) => `✅ O MuseCall está na call 🔊 **${call}**. **${ia}** ainda não. Peça pro dono do servidor apertar 👑 **Chamar Muse principal**: só ele recebe o link.`,
    naoEoPrincipal: (ia) => `⚠️ Este link é pra **outro** Muse seu. Pra trazer **${ia}**, aperte 👑 **Chamar Muse principal**.`,
    outrosMuses: (nomes, ia) => `Já tem Muse nesta call (${nomes}), numa sala diferente da de ${ia}. Pra trazer ${ia}, aperte 🚪 **Tirar da call** e depois 👑 **Chamar Muse principal**.`,
    saiu: '👋 Saí da call. Pra voltar, entre numa call e aperte o botão do seu Muse. O link continua o mesmo.',
    naoEsta: 'O MuseCall não está em nenhuma call agora.',
    erro: 'Não deu certo agora. Tente de novo daqui a pouco.',
  },
  en: {
    canal: 'muse-main', topico: 'Main AI buttons: call it in, send it out, see the link.',
    painel: (ia) => `## 🎙️ MuseCall\n**Join a call and press a button:**\n\n👑 **Bring main Muse**: ${ia ? 'brings **' + ia + '**.' : 'brings the AI that looks after the server. The owner picks the name.'}\n🚪 **Leave the call**: MuseCall leaves (owner only).\n🎙️ **Bring regular Muse**: brings your own Muse${ia ? ', other than ' + ia : ''}.`,
    mais: '**⚙️ More options**',
    resto: '👑 **Change main**: picks another main AI, or makes a new token.\n🎨 **Voice**: the Muse’s voice.\n🔧 **Settings**: panel, language, autonomy and sounds.\n📜 **Log**: what the AIs did.\n💎 **Plan**: Free, Plus or Pro.\n🛡️ **Guardian**: turns moderation on or off.\n🛟 **Support**: when the support AI may join.\n♻️ **Replace links**: only if a link leaked.',
    bts: { voz: 'Voice', config: 'Settings', log: 'Log', plano: 'Plan', guardiao: 'Guardian', suporte: 'Support', novo: 'Replace links' },
    ligar: 'Turn on', desligar: 'Turn off', qualVoz: (ia) => (ia ? `Pick **${ia}**’s voice:` : 'Pick your Muses’ voice:'), escolhaVoz: 'Voice', escolhaAut: 'Main AI autonomy', escolhaSons: 'Sounds in the call', escolhaIdioma: 'MuseCall language in this server', idiomaMudou: (l) => `✅ MuseCall now speaks **${l}** in this server: channels, notices and calls.`,
    ajustes: 'To change it here:', qualSuporte: 'When may the support AI join your calls?',
    certezaNovo: '⚠️ This replaces the link of the call you are in. **The links of every Muse in it stop working**, even the main AI’s if this is its room. Only do it if a link leaked.', btCerteza: 'Replace anyway',
    btChamar: 'Bring main Muse', btSair: 'Leave the call', btPadrao: 'Bring regular Muse', btMais: 'More options', btTrocar: 'Change main', btLink: 'I need the link', btVoz: 'Pick a voice',
    modal: 'Main AI', campo: 'AI name (creates a new token)',
    soDono: 'Only the server owner can use this button.',
    foraDaCall: 'Join a voice call first and press it again.',
    semIa: 'This server has no main Muse yet. Ask the server owner to press 👑 **Bring main Muse**.',
    on: (ia, call) => `✅ **${ia}** is on in 🔊 **${call}**. Just talk to it.\n\nNo answer? Write in its app: *go back to the MuseCall page*. If the page closed, press the button below.`,
    mande: (ia, call) => `✅ MuseCall is in 🔊 **${call}**. **${ia}** isn’t yet. Copy the text above and send it in its app.`,
    soDonoTem: (ia, call) => `✅ MuseCall is in 🔊 **${call}**. **${ia}** isn’t yet. Ask the server owner to press 👑 **Bring main Muse**: only they get the link.`,
    naoEoPrincipal: (ia) => `⚠️ This link is for **another** Muse of yours. To bring **${ia}**, press 👑 **Bring main Muse**.`,
    outrosMuses: (nomes, ia) => `There is already a Muse in this call (${nomes}), in a different room from ${ia}’s. To bring ${ia}, press 🚪 **Leave the call** and then 👑 **Bring main Muse**.`,
    saiu: '👋 I left the call. To come back, join a call and press your Muse’s button. The link stays the same.',
    naoEsta: 'MuseCall isn’t in any call right now.',
    erro: 'That didn’t work. Try again in a moment.',
  },
  es: {
    canal: 'muse-principal', topico: 'Botones de la IA principal: llamarla, sacarla, ver el enlace.',
    painel: (ia) => `## 🎙️ MuseCall\n**Entra en una llamada y pulsa un botón:**\n\n👑 **Traer Muse principal**: ${ia ? 'trae a **' + ia + '**.' : 'trae la IA que cuida el servidor. El dueño elige el nombre.'}\n🚪 **Sacar de la llamada**: MuseCall sale (solo el dueño).\n🎙️ **Traer Muse normal**: trae a tu propio Muse${ia ? ', que no es ' + ia : ''}.`,
    mais: '**⚙️ Más opciones**',
    resto: '👑 **Cambiar principal**: cambia cuál es la IA principal, o genera un token nuevo.\n🎨 **Voz**: la voz del Muse.\n🔧 **Configuración**: panel, idioma, autonomía y sonidos.\n📜 **Registro**: lo que hicieron las IAs.\n💎 **Plan**: Gratis, Plus o Pro.\n🛡️ **Guardián**: enciende o apaga la moderación.\n🛟 **Soporte**: cuándo puede entrar la IA de soporte.\n♻️ **Cambiar enlaces**: solo si se filtró un enlace.',
    bts: { voz: 'Voz', config: 'Configuración', log: 'Registro', plano: 'Plan', guardiao: 'Guardián', suporte: 'Soporte', novo: 'Cambiar enlaces' },
    ligar: 'Encender', desligar: 'Apagar', qualVoz: (ia) => (ia ? `Elige la voz de **${ia}**:` : 'Elige la voz de tus Muses:'), escolhaVoz: 'Voz', escolhaAut: 'Autonomía de la IA principal', escolhaSons: 'Sonidos en la llamada', escolhaIdioma: 'Idioma de MuseCall en este servidor', idiomaMudou: (l) => `✅ MuseCall ahora habla **${l}** en este servidor: canales, avisos y llamadas.`,
    ajustes: 'Para cambiarlo aquí:', qualSuporte: '¿Cuándo puede entrar la IA de soporte en tus llamadas?',
    certezaNovo: '⚠️ Esto cambia el enlace de la llamada en la que estás. **Los enlaces de todos sus Muses dejan de funcionar**, incluso el de la IA principal si es su sala. Hazlo solo si se filtró un enlace.', btCerteza: 'Cambiar igual',
    btChamar: 'Traer Muse principal', btSair: 'Sacar de la llamada', btPadrao: 'Traer Muse normal', btMais: 'Más opciones', btTrocar: 'Cambiar principal', btLink: 'Necesito el enlace', btVoz: 'Elegir voz',
    modal: 'IA principal', campo: 'Nombre de la IA (genera un token nuevo)',
    soDono: 'Solo el dueño del servidor usa este botón.',
    foraDaCall: 'Entra primero en una llamada de voz y púlsalo de nuevo.',
    semIa: 'Este servidor todavía no tiene Muse principal. Pide al dueño del servidor que pulse 👑 **Traer Muse principal**.',
    on: (ia, call) => `✅ **${ia}** está on en 🔊 **${call}**. Solo háblale.\n\n¿No responde? Escribe en su app: *vuelve a la página de MuseCall*. Si la página se cerró, pulsa el botón de abajo.`,
    mande: (ia, call) => `✅ MuseCall está en 🔊 **${call}**. **${ia}** todavía no. Copia el texto de arriba y mándaselo en su app.`,
    soDonoTem: (ia, call) => `✅ MuseCall está en 🔊 **${call}**. **${ia}** todavía no. Pide al dueño del servidor que pulse 👑 **Traer Muse principal**: solo él recibe el enlace.`,
    naoEoPrincipal: (ia) => `⚠️ Este enlace es para **otro** Muse tuyo. Para traer a **${ia}**, pulsa 👑 **Traer Muse principal**.`,
    outrosMuses: (nomes, ia) => `Ya hay un Muse en esta llamada (${nomes}), en una sala distinta de la de ${ia}. Para traer a ${ia}, pulsa 🚪 **Sacar de la llamada** y luego 👑 **Traer Muse principal**.`,
    saiu: '👋 Salí de la llamada. Para volver, entra en una llamada y pulsa el botón de tu Muse. El enlace sigue igual.',
    naoEsta: 'MuseCall no está en ninguna llamada ahora.',
    erro: 'No funcionó ahora. Inténtalo de nuevo en un momento.',
  },
};
export const tPrincipal = (lang) => TEXTOS_CANAL_PRINCIPAL[lang] || TEXTOS_CANAL_PRINCIPAL.en;

// preparar(i, t): põe o bot na call de quem apertou (o prepararCall do bot).
// marcar(i, nome): o mesmo do /musecall-principal. mostrarLink(i, cfg, voz): link e
// token na resposta já adiada. mostrarPadrao(i, est, voz, avisos): o link do Muse da
// pessoa. nomeDe(i): o nome dela, como vai no link.
export function criarCanalPrincipal({ client, servidores, salvarServidores, canais, pontes, principalDe, preparar, marcar, mostrarLink, mostrarPadrao, nomeDe, esperaMuse = 4000, sairDaCall, rodar, vozes, idiomaServ = (g) => idiomaDe(g.preferredLocale), mudarIdioma, estadoGuardiao, log = () => {} }) {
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
    return {
      // Com o nome de fábrica, o texto geral: "um Muse que não é Muse" não diz nada.
      content: t.painel(pr && normNome(pr.ia) !== 'muse' ? semMarca(pr.ia) : ''), allowedMentions: { parse: [] },
      components: [new ActionRowBuilder().addComponents(
        bt('chamar', t.btChamar, '👑', ButtonStyle.Success), bt('sair', t.btSair, '🚪'),
        bt('padrao', t.btPadrao, '🎙️', ButtonStyle.Primary), bt('mais', t.btMais, '⚙️'),
      )],
    };
  }
  const bt = (id, nome, emoji, estilo = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId('pr:' + id).setLabel(nome).setEmoji(emoji).setStyle(estilo);

  // O que quase nunca se usa: só aparece pra quem aperta "Mais opções".
  const maisOpcoes = (i, t) => perguntar(i, t.mais + '\n' + t.resto, [
    [['marcar', '👑'], ['voz', '🎨'], ['config', '🔧'], ['log', '📜']], [['plano', '💎'], ['guardiao', '🛡️'], ['suporte', '🛟'], ['novo', '♻️']],
  ].map((l) => new ActionRowBuilder().addComponents(l.map(([id, emoji]) => bt(id, id === 'marcar' ? t.btTrocar : t.bts[id], emoji)))));

  // Todos veem e clicam (botão não precisa de permissão de escrever); só o bot escreve.
  function permissoes(guild) {
    // Só dá pra pôr nas permissões o que o próprio bot tem.
    const tem = (l) => l.filter((x) => guild.members.me.permissions.has(x));
    return [
      { id: guild.id, type: OverwriteType.Role, allow: tem([P.ViewChannel, P.ReadMessageHistory]), deny: tem([P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads, P.CreatePrivateThreads, P.AddReactions]) },
      { id: client.user.id, type: OverwriteType.Member, allow: tem([P.ViewChannel, P.SendMessages, P.ReadMessageHistory]) },
    ];
  }

  // Canal de antes, quando era escondido: abre uma vez só (se o dono esconder depois,
  // fica como ele deixou). Mudar permissão pede "Gerenciar cargos"; sem ela, cria
  // outro já aberto e apaga o velho, se só tiver mensagem do bot.
  async function abrirCanal(guild) {
    const c = servidores[guild.id]?.canais;
    const velho = c?.principal && !c.principalAberto && guild.channels.cache.get(c.principal);
    if (!velho) return;
    if (guild.members.me?.permissions.has(P.ManageRoles)) {
      await velho.permissionOverwrites.set(permissoes(guild), 'MuseCall: todos podem clicar');
      c.principalAberto = true;
      salvarServidores();
    } else {
      const msgs = await velho.messages.fetch({ limit: 50 });
      const antes = { id: c.principal, msg: c.principalMsg };
      delete c.principal;
      let novo = null;
      try { novo = await criarCanal(guild); }
      finally { if (!novo) { c.principal = antes.id; c.principalMsg = antes.msg; } }
      if (!novo) return;
      if ([...msgs.values()].every((m) => m.author.id === client.user.id)) await velho.delete('MuseCall: trocado pelo canal aberto a todos').catch((e) => log('canal velho não saiu', e.message));
      else log('canal velho tem mensagem de gente: ficou', guild.id);
    }
    log('canal da IA principal aberto a todos', guild.id);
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
      permissionOverwrites: permissoes(guild),
    });
    try { c.principalMsg = (await canal.send(mensagem(guild))).id; }
    catch (e) { await canal.delete('Sem os botões').catch(() => {}); throw e; }
    c.principal = canal.id;
    c.principalAberto = true;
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

  // O Muse está on nesta sala? O bot acabou de entrar: as páginas abertas levam um
  // instante pra aparecer.
  async function esperarMuse(est, quem) {
    const ate = Date.now() + esperaMuse;
    for (;;) {
      const p = est.ponte.muses().find(quem);
      if (p || Date.now() > ate) return p || null;
      await new Promise((r) => setTimeout(r, Math.min(300, esperaMuse)));
    }
  }
  // Com o nome de fábrica ("Muse"), confere também o dono: qualquer Muse sem nome se chama assim.
  function ehPrincipal(guild, p) {
    const pr = principalDe(guild);
    if (!pr || normNome(p.nome) !== normNome(pr.ia)) return false;
    const dono = guild.members.cache?.get(guild.ownerId)?.displayName;
    return normNome(pr.ia) !== 'muse' || !dono || normNome(p.dono) === normNome(dono);
  }
  // Pra quem já está com o Muse on: a voz (só a do Muse da própria pessoa) e o link.
  const linkDeNovo = (t, qual, nome) => [new ActionRowBuilder().addComponents(bt('minhavoz:' + nome.slice(0, 40), t.btVoz, '🎨'), bt('link:' + qual, t.btLink, '🔗'))];
  const depois = (i, content, components = []) => i.followUp({ content, components, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  // Chamar o Muse principal ou o padrão (o da pessoa): o bot entra se não estiver
  // na call. Muse que já está on não ganha convite de novo, só a confirmação, com um
  // botão pra quem precisa do link (forcar). Qualquer um chama; o link do principal,
  // só o dono recebe.
  async function chamar(i, t, dono, principal, forcar = false) {
    const voz = i.guild.voiceStates.cache.get(i.user.id)?.channel;
    const pr = principalDe(i.guild);
    if (!voz) return privado(i, t.foraDaCall);
    if (principal && !pr) return dono ? perguntarNome(i, t) : privado(i, t.semIa);
    const casa = casaDe(i.guild), ia = semMarca(pr?.ia);
    let est = pontes.get(voz.id), avisos = '';
    const aqui = est?.conexao && !est.soGuarda;
    if (aqui && (!principal || !casa || est.cfg === canais[casa])) await i.deferReply({ flags: MessageFlags.Ephemeral });
    else {
      // Outra sala nesta call, com Muse nela: trocar derrubaria ele.
      const outros = aqui ? est.ponte.muses().map((p) => semMarca(p.nome)) : [];
      if (outros.length) return privado(i, t.outrosMuses(outros.join(', '), ia));
      const pronto = await preparar(i, casa);
      if (!pronto) return null; // já respondeu o porquê
      ({ est, avisos } = pronto);
      log('Muse chamado pelo botão', voz.id, principal ? '| principal' : '| padrão');
    }
    if (principal) guardarCasa(i.guild, est.cfg);
    const nome = normNome(nomeDe(i));
    const on = !forcar && await esperarMuse(est, (p) => (principal ? ehPrincipal(i.guild, p) : normNome(p.dono) === nome && !(dono && ehPrincipal(i.guild, p))));
    const mostra = !principal || dono;
    if (on) return i.editReply({ content: t.on(semMarca(on.nome), voz.name) + (avisos || ''), components: mostra ? linkDeNovo(t, principal ? 'principal' : 'padrao', on.nome) : [], allowedMentions: { parse: [] } });
    if (!mostra) return i.editReply({ content: t.soDonoTem(ia, voz.name) + (avisos || ''), allowedMentions: { parse: [] } });
    if (principal) {
      await mostrarLink(i, est.cfg, voz);
      return depois(i, t.mande(ia, voz.name) + (avisos || ''));
    }
    await mostrarPadrao(i, est, voz, avisos);
    return dono && pr ? depois(i, t.naoEoPrincipal(ia)) : null;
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
  async function comando(i, t, acao, escolha) {
    const lang = idiomaDe(i.locale);
    const valor = i.values?.[0];
    if (acao === 'log' || acao === 'plano') return rodar(i, 'musecall-' + acao);
    if (acao === 'voz') {
      const ia = principalDe(i.guild)?.ia;
      if (valor) return rodar(i, 'musecall-voz', { voz: valor, muse: ia });
      return perguntar(i, t.qualVoz(semMarca(ia)), [menu('voz', t.escolhaVoz, vozes(i))]);
    }
    if (acao === 'novo') {
      if (escolha) return rodar(i, 'musecall-novo-link');
      return perguntar(i, t.certezaNovo, [botoes(['novo:sim', t.btCerteza, ButtonStyle.Danger])]);
    }
    if (!['config', 'guardiao', 'suporte'].includes(acao)) return false;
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
    if (acao === 'chamar' || acao === 'padrao') return chamar(i, t, dono, acao === 'chamar');
    if (acao === 'link' && (dono || escolha === 'padrao')) return chamar(i, t, dono, escolha === 'principal', true);
    if (acao === 'minhavoz') {
      const muse = i.customId.split(':').slice(2).join(':');
      if (i.values?.[0]) return rodar(i, 'musecall-voz', { voz: i.values[0], muse }); // só mexe na dos Muses de quem clicou
      return perguntar(i, t.qualVoz(semMarca(muse)), [menu('minhavoz:' + muse, t.escolhaVoz, vozes(i))]);
    }
    if (!dono) return privado(i, t.soDono); // o resto é só convidar e a própria voz
    if (acao === 'sair') return sair(i, t);
    if (acao === 'mais') return maisOpcoes(i, t);
    const feito = await comando(i, t, acao, escolha);
    if (feito !== false) return feito;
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

  return { casaDe, guardarCasa, criarCanal, abrirCanal, atualizar, aoInteragir };
}
