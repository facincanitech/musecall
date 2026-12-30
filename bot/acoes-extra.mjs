// O resto do que o Discord deixa um bot fazer a pedido do dono: banir,
// permissões, mensagens, tópicos, convite, emoji, ícone… Os nomes e textos
// entram na lista do acoes.mjs; quem chama é o comandos.mjs.
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { limpa } from './ponte.mjs';

const nomes = (o) => Object.fromEntries(Object.entries(o).flatMap(([cmd, l]) => [cmd, ...l.split(' ').filter(Boolean)].map((n) => [n, cmd])));
export const NOMES_EXTRA = nomes({
  banir: 'ban banear', desbanir: 'unban desbanear', bans: 'banidos banned baneados',
  ensurdecer: 'deafen ensordecer', desensurdecer: 'undeafen desensordecer', tirarcastigo: 'untimeout removetimeout quitarcastigo',
  privado: 'private trancarvisao', publico: 'public', permitir: 'allow liberar', negar: 'deny proibir denegar', padraopermissao: 'resetpermission permisopordefecto',
  permcargo: 'permissaocargo roleperm permisorol',
  fixar: 'pin fijar', desfixar: 'unpin desfijar', apagarmensagem: 'apagarmsg deletemessage borrarmensaje', reagir: 'react reaccionar',
  responder: 'reply contestar', thread: 'novothread criarthread newthread hilo nuevohilo novopost newpost', fecharthread: 'closethread cerrarhilo',
  posicao: 'position posicion', duplicar: 'clone clonar duplicate', nsfw: 'maisde18', qualidade: 'bitrate calidad', separar: 'hoist',
  novoforum: 'newforum nuevoforo criarforum', convite: 'invite invitacion', icone: 'icon icono iconeservidor',
  emoji: 'novoemoji newemoji nuevoemoji', apagaremoji: 'deleteemoji borraremoji', emojis: '',
  bloquearpalavra: 'blockword bloquearpalabra', desbloquearpalavra: 'unblockword desbloquearpalabra',
  mudarevento: 'remarcarevento moveevent cambiarevento', info: 'quem whois quien',
});
export const CONFIRMA_EXTRA = [
  'banir', 'desbanir', 'ensurdecer', 'desensurdecer', 'tirarcastigo', 'privado', 'publico', 'permitir', 'negar', 'padraopermissao', 'permcargo',
  'fixar', 'desfixar', 'apagarmensagem', 'fecharthread', 'posicao', 'duplicar', 'nsfw', 'qualidade', 'separar', 'novoforum', 'convite', 'icone',
  'emoji', 'apagaremoji', 'bloquearpalavra', 'desbloquearpalavra', 'mudarevento',
];
export const MODERACAO_EXTRA = ['banir', 'desbanir', 'ensurdecer', 'desensurdecer', 'tirarcastigo', 'apagarmensagem'];
export const LEITURA_EXTRA = ['bans', 'emojis', 'info'];

// Permissões pelo nome falado. As de canal e as de cargo.
const PERMS = {
  ver: P.ViewChannel, view: P.ViewChannel, see: P.ViewChannel, escrever: P.SendMessages, write: P.SendMessages, escribir: P.SendMessages,
  ler: P.ReadMessageHistory, historico: P.ReadMessageHistory, read: P.ReadMessageHistory, leer: P.ReadMessageHistory,
  entrar: P.Connect, connect: P.Connect, join: P.Connect, falar: P.Speak, speak: P.Speak, hablar: P.Speak, video: P.Stream, tela: P.Stream, pantalla: P.Stream, stream: P.Stream,
  reagir: P.AddReactions, react: P.AddReactions, reaccionar: P.AddReactions, arquivos: P.AttachFiles, files: P.AttachFiles, archivos: P.AttachFiles, imagens: P.AttachFiles,
  links: P.EmbedLinks, threads: P.CreatePublicThreads, topicos: P.CreatePublicThreads, hilos: P.CreatePublicThreads,
};
const PERMS_CARGO = {
  ...PERMS, mutar: P.MuteMembers, mute: P.MuteMembers, silenciar: P.MuteMembers, mover: P.MoveMembers, move: P.MoveMembers, castigo: P.ModerateMembers, timeout: P.ModerateMembers,
  expulsar: P.KickMembers, kick: P.KickMembers, banir: P.BanMembers, ban: P.BanMembers, banear: P.BanMembers, mensagens: P.ManageMessages, messages: P.ManageMessages, mensajes: P.ManageMessages,
  canais: P.ManageChannels, channels: P.ManageChannels, canales: P.ManageChannels, cargos: P.ManageRoles, roles: P.ManageRoles, apelidos: P.ManageNicknames, nicknames: P.ManageNicknames, apodos: P.ManageNicknames,
  eventos: P.ManageEvents, events: P.ManageEvents, convite: P.CreateInstantInvite, invite: P.CreateInstantInvite, servidor: P.ManageGuild, server: P.ManageGuild,
};
const NOME_FLAG = Object.fromEntries(Object.entries(P).map(([k, v]) => [String(v), k]));
// "ver, escrever" -> { bits, ruins }.
export function lerPerms(texto, normNome, cargo = false) {
  const mapa = cargo ? PERMS_CARGO : PERMS;
  const bits = [], ruins = [];
  for (const x of String(texto || '').split(/\s*[,;]\s*|\s+e\s+|\s+and\s+|\s+y\s+/).filter(Boolean)) {
    const n = normNome(x);
    if (Object.hasOwn(mapa, n)) bits.push(mapa[n]); else ruins.push(limpa(x, 30));
  }
  return { bits, ruins };
}

// ---------- Textos ----------
const L = {
  pt: {
    use: 'Use assim: ',
    formas: {
      banir: '/banir pessoa | motivo', desbanir: '/desbanir nome', ensurdecer: '/ensurdecer pessoa', desensurdecer: '/desensurdecer pessoa', tirarcastigo: '/tirarcastigo pessoa',
      privado: '/privado canal | cargos ou pessoas que podem ver', publico: '/publico canal', permitir: '/permitir canal | cargo ou pessoa | ver, escrever, entrar, falar…',
      negar: '/negar canal | cargo ou pessoa | ver, escrever, entrar, falar…', padraopermissao: '/padraopermissao canal | cargo ou pessoa', permcargo: '/permcargo cargo | permissão | ligar ou desligar (mutar, mover, mensagens, canais, expulsar…)',
      fixar: '/fixar canal | trecho da mensagem', desfixar: '/desfixar canal | trecho', apagarmensagem: '/apagarmensagem canal | trecho', reagir: '/reagir canal | trecho | emoji', responder: '/responder canal | trecho | texto',
      thread: '/thread canal | nome | primeira mensagem (em fórum, vira post)', fecharthread: '/fecharthread nome', posicao: '/posicao canal | número (1 = primeiro)', duplicar: '/duplicar canal | nome novo',
      nsfw: '/nsfw canal | ligar ou desligar', qualidade: '/qualidade call | kbps (8 a 384)', separar: '/separar cargo | ligar ou desligar (mostra o cargo separado na lista)', novoforum: '/novoforum nome | categoria',
      convite: '/convite canal | horas (vazio = 24 h)', icone: '/icone descrição da imagem', emoji: '/emoji nome | descrição da imagem', apagaremoji: '/apagaremoji nome',
      bloquearpalavra: '/bloquearpalavra palavra, palavra', desbloquearpalavra: '/desbloquearpalavra palavra', mudarevento: '/mudarevento nome | quando', info: '/info pessoa',
    },
    lista: [
      'Mais moderação: /banir · /desbanir · /bans · /ensurdecer · /desensurdecer · /tirarcastigo pessoa · /info pessoa · /bloquearpalavra palavra · /desbloquearpalavra palavra',
      'Mensagens: /responder canal | trecho | texto · /reagir canal | trecho | emoji · /fixar canal | trecho · /desfixar · /apagarmensagem canal | trecho · /thread canal | nome | texto · /fecharthread nome',
      'Permissões: /privado canal | quem vê · /publico canal · /permitir ou /negar canal | cargo ou pessoa | ver, escrever, entrar, falar · /padraopermissao canal | quem · /permcargo cargo | permissão | ligar',
      'Mais ajustes: /posicao canal | número · /duplicar canal | nome · /nsfw canal | ligar · /qualidade call | kbps · /separar cargo | ligar · /novoforum nome · /convite canal | horas · /icone descrição · /emoji nome | descrição · /apagaremoji nome · /emojis · /mudarevento nome | quando',
    ],
    acao: {
      banir: (p, m) => `banir ${p} do servidor${m ? ` (motivo: ${m})` : ''}. A pessoa não consegue voltar até ser desbanida.`, desbanir: (p) => `desbanir ${p}.`,
      ensurdecer: (p) => `ensurdecer ${p} na call (não ouve ninguém).`, desensurdecer: (p) => `tirar o ensurdecer de ${p}.`, tirarcastigo: (p) => `tirar o castigo de ${p}.`,
      privado: (c, q) => `deixar ${c} privado. Só vão ver: ${q || 'quem já tem acesso liberado e os administradores'}.`, publico: (c) => `deixar ${c} público: todo mundo do servidor vai ver.`,
      permitir: (c, q, f) => `liberar em ${c}, pra ${q}: ${f}.`, negar: (c, q, f) => `proibir em ${c}, pra ${q}: ${f}.`, padraopermissao: (c, q) => `tirar as permissões especiais de ${q} em ${c}.`,
      permcargo: (c, f, sim) => `${sim ? 'dar' : 'tirar'} do cargo ${c}, no servidor inteiro: ${f}.`.replace(/^dar do/, 'dar ao'),
      fixar: (c, m) => `fixar em ${c} a mensagem: ${m}`, desfixar: (c, m) => `desfixar em ${c} a mensagem: ${m}`, apagarmensagem: (c, m) => `apagar em ${c} a mensagem: ${m}`,
      fecharthread: (n) => `fechar o tópico ${n}.`, posicao: (c, n) => `mover ${c} pra posição ${n}.`, duplicar: (c, n) => `duplicar ${c} com o nome "${n}" (sem as mensagens).`,
      nsfw: (c, s) => `${s ? 'marcar' : 'desmarcar'} ${c} como canal +18.`, qualidade: (c, k) => `mudar a qualidade de ${c} pra ${k} kbps.`, separar: (c, s) => `${s ? 'mostrar' : 'parar de mostrar'} o cargo ${c} separado na lista de membros.`,
      novoforum: (n, cat) => `criar o fórum "${n}"${cat ? ` na categoria ${cat}` : ''}.`, convite: (c, h) => `criar um convite pra ${c}, que vale ${h} h.`, icone: (d) => `trocar o ícone do servidor por uma imagem nova: ${d}`,
      emoji: (n, d) => `criar o emoji :${n}: com a imagem: ${d}`, apagaremoji: (n) => `apagar o emoji :${n}:. Não tem volta.`, bloquearpalavra: (l) => `bloquear no chat do servidor: ${l}`, desbloquearpalavra: (l) => `parar de bloquear: ${l}`,
      mudarevento: (n, q) => `mudar o evento "${n}" pra ${q}.`,
    },
    x: {
      permRuim: (l, ok) => `Não conheço a permissão: ${l}. Existem: ${ok}.`, admin: 'Administrador eu não dou nem tiro: isso o dono faz no Discord.', quemNenhum: (n) => `Não achei cargo nem pessoa chamada "${n}".`,
      msgNenhuma: (n) => `Não achei mensagem com "${n}" nas últimas 100 desse canal. Use /ler pra ver.`, doMuseCall: (c) => `${c} é um canal do MuseCall: as permissões dele ficam como estão.`,
      banNenhum: (n) => `Não achei "${n}" entre os banidos. Use /bans.`, bans: (l) => (l ? `Banidos: ${l}.` : 'Ninguém banido.'), threadNenhum: (n) => `Não achei tópico aberto chamado "${n}".`,
      convite: (l) => `Convite criado: ${l}`, emojis: (l) => (l ? `Emojis: ${l}.` : 'Este servidor não tem emoji próprio.'), emojiNenhum: (n) => `Não achei o emoji "${n}".`, emojiNome: 'O nome do emoji tem de 2 a 32 letras, números ou _.',
      respondi: (c) => `Respondi em ${c}.`, reagi: (c) => `Reagi em ${c}.`, reacaoRuim: 'Não consegui reagir com esse emoji.', thread: (n) => `Tópico "${n}" criado. Pra escrever nele: /postar ${n} | texto.`, comunidade: 'Fórum só existe em servidor de Comunidade.', palavraNenhuma: 'Essa palavra não está na lista de bloqueadas.',
      info: (n, d) => `${n}: entrou em ${d.entrou}; cargos: ${d.cargos || 'nenhum'}; ${d.call ? 'está em ' + d.call : 'fora de call'}.`,
    },
  },
  en: {
    use: 'Use it like this: ',
    formas: {
      banir: '/ban person | reason', desbanir: '/unban name', ensurdecer: '/deafen person', desensurdecer: '/undeafen person', tirarcastigo: '/untimeout person',
      privado: '/private channel | roles or people who can see it', publico: '/public channel', permitir: '/allow channel | role or person | view, write, join, speak…',
      negar: '/deny channel | role or person | view, write, join, speak…', padraopermissao: '/resetpermission channel | role or person', permcargo: '/roleperm role | permission | on or off (mute, move, messages, channels, kick…)',
      fixar: '/pin channel | part of the message', desfixar: '/unpin channel | part', apagarmensagem: '/deletemessage channel | part', reagir: '/react channel | part | emoji', responder: '/reply channel | part | text',
      thread: '/thread channel | name | first message (in a forum, it becomes a post)', fecharthread: '/closethread name', posicao: '/position channel | number (1 = first)', duplicar: '/clone channel | new name',
      nsfw: '/nsfw channel | on or off', qualidade: '/bitrate call | kbps (8 to 384)', separar: '/hoist role | on or off (shows the role separately in the list)', novoforum: '/newforum name | category',
      convite: '/invite channel | hours (empty = 24 h)', icone: '/icon image description', emoji: '/emoji name | image description', apagaremoji: '/deleteemoji name',
      bloquearpalavra: '/blockword word, word', desbloquearpalavra: '/unblockword word', mudarevento: '/moveevent name | when', info: '/info person',
    },
    lista: [
      'More moderation: /ban · /unban · /bans · /deafen · /undeafen · /untimeout person · /info person · /blockword word · /unblockword word',
      'Messages: /reply channel | part | text · /react channel | part | emoji · /pin channel | part · /unpin · /deletemessage channel | part · /thread channel | name | text · /closethread name',
      'Permissions: /private channel | who sees it · /public channel · /allow or /deny channel | role or person | view, write, join, speak · /resetpermission channel | who · /roleperm role | permission | on',
      'More settings: /position channel | number · /clone channel | name · /nsfw channel | on · /bitrate call | kbps · /hoist role | on · /newforum name · /invite channel | hours · /icon description · /emoji name | description · /deleteemoji name · /emojis · /moveevent name | when',
    ],
    acao: {
      banir: (p, m) => `ban ${p} from the server${m ? ` (reason: ${m})` : ''}. They can’t come back until unbanned.`, desbanir: (p) => `unban ${p}.`,
      ensurdecer: (p) => `deafen ${p} in the call (they hear nobody).`, desensurdecer: (p) => `undeafen ${p}.`, tirarcastigo: (p) => `remove ${p}’s timeout.`,
      privado: (c, q) => `make ${c} private. Only these will see it: ${q || 'whoever already has access and the administrators'}.`, publico: (c) => `make ${c} public: everyone in the server will see it.`,
      permitir: (c, q, f) => `allow in ${c}, for ${q}: ${f}.`, negar: (c, q, f) => `deny in ${c}, for ${q}: ${f}.`, padraopermissao: (c, q) => `remove ${q}’s special permissions in ${c}.`,
      permcargo: (c, f, sim) => `${sim ? 'give to' : 'take from'} the role ${c}, in the whole server: ${f}.`,
      fixar: (c, m) => `pin in ${c} the message: ${m}`, desfixar: (c, m) => `unpin in ${c} the message: ${m}`, apagarmensagem: (c, m) => `delete in ${c} the message: ${m}`,
      fecharthread: (n) => `close the thread ${n}.`, posicao: (c, n) => `move ${c} to position ${n}.`, duplicar: (c, n) => `clone ${c} as "${n}" (without the messages).`,
      nsfw: (c, s) => `${s ? 'mark' : 'unmark'} ${c} as an 18+ channel.`, qualidade: (c, k) => `change the quality of ${c} to ${k} kbps.`, separar: (c, s) => `${s ? 'show' : 'stop showing'} the role ${c} separately in the member list.`,
      novoforum: (n, cat) => `create the forum "${n}"${cat ? ` in the category ${cat}` : ''}.`, convite: (c, h) => `create an invite to ${c}, valid for ${h} h.`, icone: (d) => `change the server icon to a new image: ${d}`,
      emoji: (n, d) => `create the emoji :${n}: with the image: ${d}`, apagaremoji: (n) => `delete the emoji :${n}:. There’s no undo.`, bloquearpalavra: (l) => `block in the server chat: ${l}`, desbloquearpalavra: (l) => `stop blocking: ${l}`,
      mudarevento: (n, q) => `move the event "${n}" to ${q}.`,
    },
    x: {
      permRuim: (l, ok) => `I don’t know the permission: ${l}. These exist: ${ok}.`, admin: 'I don’t give or take Administrator: the owner does that in Discord.', quemNenhum: (n) => `I found no role or person called "${n}".`,
      msgNenhuma: (n) => `I found no message with "${n}" in the last 100 of that channel. Use /read to look.`, doMuseCall: (c) => `${c} is a MuseCall channel: its permissions stay as they are.`,
      banNenhum: (n) => `I didn’t find "${n}" among the banned. Use /bans.`, bans: (l) => (l ? `Banned: ${l}.` : 'Nobody is banned.'), threadNenhum: (n) => `I found no open thread called "${n}".`,
      convite: (l) => `Invite created: ${l}`, emojis: (l) => (l ? `Emojis: ${l}.` : 'This server has no emoji of its own.'), emojiNenhum: (n) => `I didn’t find the emoji "${n}".`, emojiNome: 'The emoji name has 2 to 32 letters, numbers or _.',
      respondi: (c) => `Replied in ${c}.`, reagi: (c) => `Reacted in ${c}.`, reacaoRuim: 'I couldn’t react with that emoji.', thread: (n) => `Thread "${n}" created. To write in it: /post ${n} | text.`, comunidade: 'Forums only exist in Community servers.', palavraNenhuma: 'That word isn’t on the blocked list.',
      info: (n, d) => `${n}: joined on ${d.entrou}; roles: ${d.cargos || 'none'}; ${d.call ? 'is in ' + d.call : 'not in a call'}.`,
    },
  },
  es: {
    use: 'Úsalo así: ',
    formas: {
      banir: '/banear persona | motivo', desbanir: '/desbanear nombre', ensurdecer: '/ensordecer persona', desensurdecer: '/desensordecer persona', tirarcastigo: '/quitarcastigo persona',
      privado: '/privado canal | roles o personas que pueden verlo', publico: '/publico canal', permitir: '/permitir canal | rol o persona | ver, escribir, entrar, hablar…',
      negar: '/denegar canal | rol o persona | ver, escribir, entrar, hablar…', padraopermissao: '/permisopordefecto canal | rol o persona', permcargo: '/permisorol rol | permiso | on u off (silenciar, mover, mensajes, canales, expulsar…)',
      fixar: '/fijar canal | parte del mensaje', desfixar: '/desfijar canal | parte', apagarmensagem: '/borrarmensaje canal | parte', reagir: '/reaccionar canal | parte | emoji', responder: '/responder canal | parte | texto',
      thread: '/hilo canal | nombre | primer mensaje (en un foro, es una publicación)', fecharthread: '/cerrarhilo nombre', posicao: '/posicion canal | número (1 = primero)', duplicar: '/clonar canal | nombre nuevo',
      nsfw: '/nsfw canal | on u off', qualidade: '/calidad llamada | kbps (8 a 384)', separar: '/separar rol | on u off (muestra el rol aparte en la lista)', novoforum: '/nuevoforo nombre | categoría',
      convite: '/invitacion canal | horas (vacío = 24 h)', icone: '/icono descripción de la imagen', emoji: '/emoji nombre | descripción de la imagen', apagaremoji: '/borraremoji nombre',
      bloquearpalavra: '/bloquearpalabra palabra, palabra', desbloquearpalavra: '/desbloquearpalabra palabra', mudarevento: '/cambiarevento nombre | cuándo', info: '/info persona',
    },
    lista: [
      'Más moderación: /banear · /desbanear · /bans · /ensordecer · /desensordecer · /quitarcastigo persona · /info persona · /bloquearpalabra palabra · /desbloquearpalabra palabra',
      'Mensajes: /responder canal | parte | texto · /reaccionar canal | parte | emoji · /fijar canal | parte · /desfijar · /borrarmensaje canal | parte · /hilo canal | nombre | texto · /cerrarhilo nombre',
      'Permisos: /privado canal | quién lo ve · /publico canal · /permitir o /denegar canal | rol o persona | ver, escribir, entrar, hablar · /permisopordefecto canal | quién · /permisorol rol | permiso | on',
      'Más ajustes: /posicion canal | número · /clonar canal | nombre · /nsfw canal | on · /calidad llamada | kbps · /separar rol | on · /nuevoforo nombre · /invitacion canal | horas · /icono descripción · /emoji nombre | descripción · /borraremoji nombre · /emojis · /cambiarevento nombre | cuándo',
    ],
    acao: {
      banir: (p, m) => `banear a ${p} del servidor${m ? ` (motivo: ${m})` : ''}. No podrá volver hasta que se le quite el baneo.`, desbanir: (p) => `quitar el baneo a ${p}.`,
      ensurdecer: (p) => `ensordecer a ${p} en la llamada (no oye a nadie).`, desensurdecer: (p) => `dejar de ensordecer a ${p}.`, tirarcastigo: (p) => `quitar el castigo a ${p}.`,
      privado: (c, q) => `hacer privado ${c}. Solo lo verán: ${q || 'quienes ya tienen acceso y los administradores'}.`, publico: (c) => `hacer público ${c}: todo el servidor lo verá.`,
      permitir: (c, q, f) => `permitir en ${c}, a ${q}: ${f}.`, negar: (c, q, f) => `denegar en ${c}, a ${q}: ${f}.`, padraopermissao: (c, q) => `quitar los permisos especiales de ${q} en ${c}.`,
      permcargo: (c, f, sim) => `${sim ? 'dar al' : 'quitar al'} rol ${c}, en todo el servidor: ${f}.`,
      fixar: (c, m) => `fijar en ${c} el mensaje: ${m}`, desfixar: (c, m) => `desfijar en ${c} el mensaje: ${m}`, apagarmensagem: (c, m) => `borrar en ${c} el mensaje: ${m}`,
      fecharthread: (n) => `cerrar el hilo ${n}.`, posicao: (c, n) => `mover ${c} a la posición ${n}.`, duplicar: (c, n) => `clonar ${c} con el nombre "${n}" (sin los mensajes).`,
      nsfw: (c, s) => `${s ? 'marcar' : 'desmarcar'} ${c} como canal +18.`, qualidade: (c, k) => `cambiar la calidad de ${c} a ${k} kbps.`, separar: (c, s) => `${s ? 'mostrar' : 'dejar de mostrar'} el rol ${c} aparte en la lista de miembros.`,
      novoforum: (n, cat) => `crear el foro "${n}"${cat ? ` en la categoría ${cat}` : ''}.`, convite: (c, h) => `crear una invitación a ${c}, válida por ${h} h.`, icone: (d) => `cambiar el icono del servidor por una imagen nueva: ${d}`,
      emoji: (n, d) => `crear el emoji :${n}: con la imagen: ${d}`, apagaremoji: (n) => `borrar el emoji :${n}:. No tiene vuelta atrás.`, bloquearpalavra: (l) => `bloquear en el chat del servidor: ${l}`, desbloquearpalavra: (l) => `dejar de bloquear: ${l}`,
      mudarevento: (n, q) => `cambiar el evento "${n}" a ${q}.`,
    },
    x: {
      permRuim: (l, ok) => `No conozco el permiso: ${l}. Existen: ${ok}.`, admin: 'Administrador no lo doy ni lo quito: eso lo hace el dueño en Discord.', quemNenhum: (n) => `No encontré rol ni persona llamada "${n}".`,
      msgNenhuma: (n) => `No encontré un mensaje con "${n}" en los últimos 100 de ese canal. Usa /leer para mirar.`, doMuseCall: (c) => `${c} es un canal de MuseCall: sus permisos se quedan como están.`,
      banNenhum: (n) => `No encontré "${n}" entre los baneados. Usa /bans.`, bans: (l) => (l ? `Baneados: ${l}.` : 'Nadie baneado.'), threadNenhum: (n) => `No encontré un hilo abierto llamado "${n}".`,
      convite: (l) => `Invitación creada: ${l}`, emojis: (l) => (l ? `Emojis: ${l}.` : 'Este servidor no tiene emojis propios.'), emojiNenhum: (n) => `No encontré el emoji "${n}".`, emojiNome: 'El nombre del emoji tiene de 2 a 32 letras, números o _.',
      respondi: (c) => `Respondí en ${c}.`, reagi: (c) => `Reaccioné en ${c}.`, reacaoRuim: 'No pude reaccionar con ese emoji.', thread: (n) => `Hilo "${n}" creado. Para escribir en él: /publicar ${n} | texto.`, comunidade: 'Los foros solo existen en servidores de Comunidad.', palavraNenhuma: 'Esa palabra no está en la lista de bloqueadas.',
      info: (n, d) => `${n}: entró el ${d.entrou}; roles: ${d.cargos || 'ninguno'}; ${d.call ? 'está en ' + d.call : 'fuera de llamada'}.`,
    },
  },
};
export const TEXTOS_EXTRA = L;
// Junta nos textos do acoes.mjs. A última linha da lista (quem pode usar) continua no fim.
export function juntarTextos(textos) {
  for (const [lang, e] of Object.entries(L)) {
    const t = textos[lang];
    Object.assign(t.uso, Object.fromEntries(Object.entries(e.formas).map(([k, v]) => [k, e.use + v])));
    Object.assign(t.acao, e.acao);
    t.x = e.x;
    const linhas = t.lista.split('\n');
    linhas.splice(-1, 0, ...e.lista);
    t.lista = linhas.join('\n');
  }
}

// ---------- Os comandos ----------
const REGRA = 'MuseCall'; // a regra do AutoMod com as palavras bloqueadas
export function criarExtras(h) {
  const { normNome, DESLIGAR, LIGAR, canalPedido, acharPessoa, acharCargo, acimaDe, alvoModeracao, barraCargo, barraCanal, nomeAlvo, nomeCanal, sozinhaCom, protegido, pintor, cotaImagem, lerQuando, mostrarHora, fusoDe, escolherEvento, postarComoMuse, noChat, linhaChat, criarCanal } = h;
  const nao = (texto) => ({ ok: false, texto });
  const sim = (acao, fazer, mais = {}) => ({ confirmar: { acao, fazer, ...mais } });
  const uso = (ctx) => nao(ctx.a.uso[ctx.nome]);
  const ligado = (x) => (LIGAR.has(normNome(x)) ? true : DESLIGAR.has(normNome(x)) ? false : null);
  // O dono e o bot precisam poder; canal null = o servidor.
  const barra = ({ a, dono, guild }, canal, precisa) => {
    const onde = canal ? nomeAlvo(a, canal) : a.servidor;
    const p = (m) => (canal ? canal.permissionsFor(m) : m.permissions);
    return !p(dono)?.has(precisa) ? a.donoNaoPode(dono.displayName, onde) : !p(guild.members.me)?.has(precisa) ? a.botNaoPode(onde) : null;
  };
  const qualquer = (c) => !c.isThread?.();
  const F = {};

  F.banir = async (ctx) => {
    const { args, a, dono } = ctx;
    const { membro, r } = await alvoModeracao(ctx);
    if (r) return r;
    if (membro.id === dono.id) return nao(a.naoMexe(membro.displayName));
    const b = barra(ctx, null, P.BanMembers);
    if (b) return nao(b);
    const motivo = limpa(args.slice(1).join(' | '), 300);
    return sim(a.acao.banir(membro.displayName, motivo), async () => { await membro.ban({ reason: ((motivo ? motivo + ' · ' : '') + ctx.motivo).slice(0, 500) }); });
  };
  const nomeBan = (b) => b.user.globalName || b.user.username;
  F.desbanir = async (ctx) => {
    const { args, a, guild } = ctx;
    if (!args[0]) return uso(ctx);
    const b = barra(ctx, null, P.BanMembers);
    if (b) return nao(b);
    const n = normNome(args[0]);
    const lista = [...(await guild.bans.fetch()).values()];
    const iguais = lista.filter((x) => x.user.id === args[0] || [x.user.username, x.user.globalName].some((y) => y && normNome(y) === n));
    if (iguais.length !== 1) return nao(iguais.length ? a.pessoaVarios(iguais.map((x) => x.user.username)) : a.x.banNenhum(limpa(args[0], 40)));
    return sim(a.acao.desbanir(nomeBan(iguais[0])), async () => { await guild.bans.remove(iguais[0].user.id, ctx.motivo); });
  };
  F.bans = async (ctx) => {
    const b = barra(ctx, null, P.BanMembers);
    return b ? nao(b) : { ok: true, texto: ctx.a.x.bans([...(await ctx.guild.bans.fetch({ limit: 100 })).values()].map(nomeBan).join(', ').slice(0, 1800)) };
  };

  const surdo = (v) => async (ctx) => {
    const { membro, r } = await alvoModeracao(ctx);
    if (r) return r;
    const call = membro.voice.channel;
    if (!call) return nao(ctx.a.foraDaCall(membro.displayName));
    const b = barra(ctx, call, P.DeafenMembers);
    return b ? nao(b) : sim(ctx.a.acao[ctx.nome](membro.displayName), async () => { await membro.voice.setDeaf(v, ctx.motivo); }, sozinhaCom(ctx, membro, 'mutar'));
  };
  F.ensurdecer = surdo(true);
  F.desensurdecer = surdo(false);
  F.tirarcastigo = async (ctx) => {
    const { membro, r } = await alvoModeracao(ctx);
    if (r) return r;
    const b = barra(ctx, null, P.ModerateMembers);
    return b ? nao(b) : sim(ctx.a.acao.tirarcastigo(membro.displayName), async () => { await membro.timeout(null, ctx.motivo); });
  };
  F.info = async (ctx) => {
    if (!ctx.args[0]) return uso(ctx);
    const { membro, erro } = await acharPessoa(ctx, ctx.args[0]);
    if (erro) return nao(erro);
    const call = membro.voice.channel;
    return { ok: true, texto: ctx.a.x.info(membro.displayName, {
      entrou: membro.joinedTimestamp ? mostrarHora(membro.joinedTimestamp, fusoDe(ctx.guild), ctx.lang) : '?',
      cargos: [...membro.roles.cache.values()].filter((c) => c.id !== ctx.guild.id).map((c) => c.name).join(', ').slice(0, 800),
      call: call && call.permissionsFor(ctx.dono)?.has(P.ViewChannel) ? nomeCanal(call) : '',
    }) };
  };

  // ---------- Permissões ----------
  // Cargo ou pessoa ("todos" = @everyone).
  async function quem(ctx, texto) {
    const { guild, a } = ctx;
    if (['todos', 'everyone', 'todo mundo', 'all', 'todo el mundo'].includes(normNome(texto))) return { alvo: guild.roles.everyone, nome: '@everyone' };
    const c = acharCargo(ctx, texto);
    if (c.cargo) return { alvo: c.cargo, nome: c.cargo.name };
    const p = await acharPessoa(ctx, texto);
    return p.membro ? { alvo: p.membro, nome: p.membro.displayName } : { erro: a.x.quemNenhum(limpa(texto, 40)) };
  }
  function canalPerm(ctx) {
    const { canal, erro } = canalPedido(ctx, ctx.args[0], qualquer);
    if (erro) return { erro };
    // O #muse-comandos e o #muse-log são privados de propósito.
    if (protegido(ctx.guild, canal.id) === 'musecall') return { erro: ctx.a.x.doMuseCall(nomeAlvo(ctx.a, canal)) };
    const b = barraCanal(ctx, canal) || barra(ctx, canal, P.ManageRoles);
    return b ? { erro: b } : { canal };
  }
  const flags = (bits, v) => Object.fromEntries(bits.map((x) => [NOME_FLAG[String(x)], v]));
  const entra = (canal) => (canal.isVoiceBased?.() ? [P.ViewChannel, P.Connect] : [P.ViewChannel]);
  F.privado = async (ctx) => {
    const { args, a, guild } = ctx;
    if (!args[0]) return uso(ctx);
    const { canal, erro } = canalPerm(ctx);
    if (erro) return nao(erro);
    const gente = [];
    for (const t of args.slice(1).join(',').split(/\s*[,;]\s*/).filter(Boolean)) {
      const q = await quem(ctx, t);
      if (q.erro) return nao(q.erro);
      gente.push(q);
    }
    return sim(a.acao.privado(nomeAlvo(a, canal), gente.map((g) => g.nome).join(', ')), async () => {
      const o = { reason: ctx.motivo };
      await canal.permissionOverwrites.edit(guild.members.me, flags(entra(canal), true), o); // o bot primeiro, senão ele se tranca pra fora
      for (const g of gente) await canal.permissionOverwrites.edit(g.alvo, flags(entra(canal), true), o);
      await canal.permissionOverwrites.edit(guild.roles.everyone, flags([P.ViewChannel], false), o);
    });
  };
  F.publico = async (ctx) => {
    if (!ctx.args[0]) return uso(ctx);
    const { canal, erro } = canalPerm(ctx);
    if (erro) return nao(erro);
    return sim(ctx.a.acao.publico(nomeAlvo(ctx.a, canal)), async () => { await canal.permissionOverwrites.edit(ctx.guild.roles.everyone, flags([P.ViewChannel], true), { reason: ctx.motivo }); }, { sempre: true });
  };
  const permissao = (v) => async (ctx) => {
    const { args, a } = ctx;
    if (args.length < 3) return uso(ctx);
    const { canal, erro } = canalPerm(ctx);
    if (erro) return nao(erro);
    const q = await quem(ctx, args[1]);
    if (q.erro) return nao(q.erro);
    const { bits, ruins } = lerPerms(args.slice(2).join(','), normNome);
    if (ruins.length || !bits.length) return nao(a.x.permRuim(ruins.join(', ') || '?', Object.keys(PERMS).slice(0, 40).join(', ')));
    return sim(a.acao[ctx.nome](nomeAlvo(a, canal), q.nome, limpa(args.slice(2).join(', '), 200)), async () => { await canal.permissionOverwrites.edit(q.alvo, flags(bits, v), { reason: ctx.motivo }); });
  };
  F.permitir = permissao(true);
  F.negar = permissao(false);
  F.padraopermissao = async (ctx) => {
    if (ctx.args.length < 2) return uso(ctx);
    const { canal, erro } = canalPerm(ctx);
    if (erro) return nao(erro);
    const q = await quem(ctx, ctx.args[1]);
    if (q.erro) return nao(q.erro);
    return sim(ctx.a.acao.padraopermissao(nomeAlvo(ctx.a, canal), q.nome), async () => { await canal.permissionOverwrites.delete(q.alvo, ctx.motivo); });
  };
  // Poder de cargo vale no servidor inteiro: sempre espera o clique, e só dá o que o dono também tem.
  F.permcargo = async (ctx) => {
    const { args, a, dono, guild } = ctx;
    const v = args.length > 2 ? ligado(args.at(-1)) : null;
    if (v == null) return uso(ctx);
    const texto = args.slice(1, -1).join(', ');
    if (/^admin/.test(normNome(texto))) return nao(a.x.admin);
    const todos = ['todos', 'everyone'].includes(normNome(args[0]));
    const { cargo, erro } = todos ? { cargo: guild.roles.everyone } : acharCargo(ctx, args[0]);
    if (erro) return nao(erro);
    const { bits, ruins } = lerPerms(texto, normNome, true);
    if (ruins.length || !bits.length) return nao(a.x.permRuim(ruins.join(', ') || '?', Object.keys(PERMS_CARGO).slice(0, 90).join(', ')));
    const b = (todos ? barraCargo(ctx, null) : barraCargo(ctx, cargo)) || barra({ a, dono, guild }, null, bits);
    if (b) return nao(b);
    return sim(a.acao.permcargo(cargo.name, limpa(texto, 200), v), async () => {
      const total = bits.reduce((s, x) => s | x, 0n);
      const agora = cargo.permissions.bitfield;
      await cargo.setPermissions(v ? agora | total : agora & ~total, ctx.motivo);
    }, { sempre: true });
  };

  // ---------- Mensagens ----------
  // Pelo trecho (a mais nova que tiver) ou pelo link/id.
  async function mensagem(ctx, precisa) {
    const { args, a } = ctx;
    const { canal, erro } = canalPedido(ctx, args[0]);
    if (erro) return { erro };
    const b = barra(ctx, canal, [P.ViewChannel, P.ReadMessageHistory, ...precisa]);
    if (b) return { erro: b };
    const id = /(\d{15,25})\s*$/.exec(args[1])?.[1];
    const n = normNome(args[1]);
    const todas = [...(await canal.messages.fetch({ limit: 100 })).values()].sort((x, y) => y.createdTimestamp - x.createdTimestamp);
    const msg = todas.find((m) => m.id === id) || (n && todas.find((m) => normNome(m.cleanContent ?? m.content).includes(n)));
    return msg ? { canal, msg } : { erro: a.x.msgNenhuma(limpa(args[1], 60)) };
  }
  // No canal privado, o texto da mensagem não sai no registro: só o trecho que a IA mandou.
  const acaoMsg = (precisa, fazer) => async (ctx) => {
    if (ctx.args.length < 2) return uso(ctx);
    const { canal, msg, erro } = await mensagem(ctx, precisa);
    if (erro) return nao(erro);
    return sim(ctx.a.acao[ctx.nome](nomeCanal(canal), `"${limpa(ctx.args[1], 100)}" (${limpa(msg.member?.displayName || msg.author?.username, 40) || '?'})`), async () => { await fazer(msg, ctx); });
  };
  F.fixar = acaoMsg([P.PinMessages], (m, ctx) => m.pin(ctx.motivo));
  F.desfixar = acaoMsg([P.PinMessages], (m, ctx) => m.unpin(ctx.motivo));
  F.apagarmensagem = acaoMsg([P.ManageMessages], (m) => m.delete());
  F.reagir = async (ctx) => {
    if (ctx.args.length < 3) return uso(ctx);
    const { canal, msg, erro } = await mensagem(ctx, [P.AddReactions]);
    if (erro) return nao(erro);
    const nome = ctx.args[2].replace(/:/g, '').trim();
    const proprio = [...(ctx.guild.emojis?.cache.values() || [])].find((e) => e.name === nome);
    try { await msg.react(proprio || nome); } catch { return nao(ctx.a.x.reacaoRuim); }
    return { ok: true, texto: ctx.a.x.reagi(nomeCanal(canal)) };
  };
  F.responder = async (ctx) => {
    const { args, a, est, rotulo } = ctx;
    if (args.length < 3) return uso(ctx);
    const { canal, msg, erro } = await mensagem(ctx, [canal0(ctx) ? P.SendMessagesInThreads : P.SendMessages]);
    if (erro) return nao(erro);
    const texto = args.slice(2).join(' | ');
    await msg.reply({ content: `**${rotulo}:** ${texto}`.slice(0, 2000), allowedMentions: { parse: [], repliedUser: true } });
    noChat(est, canal.id, `${rotulo}: ${limpa(texto, 300)}`);
    return { ok: true, texto: a.x.respondi(nomeCanal(canal)) };
  };
  const canal0 = (ctx) => !!canalPedido(ctx, ctx.args[0]).canal?.isThread?.();

  const FORUM = new Set([ChannelType.GuildForum, ChannelType.GuildMedia]);
  F.thread = async (ctx) => {
    const { args, a, rotulo } = ctx;
    if (args.length < 2) return uso(ctx);
    const { canal, erro } = canalPedido(ctx, args[0], (c) => FORUM.has(c.type) || c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement);
    if (erro) return nao(erro);
    if (!canal.threads) return uso(ctx);
    const forum = FORUM.has(canal.type);
    if (forum && !args[2]) return uso(ctx);
    const b = barra(ctx, canal, [P.ViewChannel, ...(forum ? [P.SendMessages] : [P.CreatePublicThreads, P.SendMessagesInThreads])]);
    if (b) return nao(b);
    const nome = limpa(args[1], 100);
    const content = args[2] ? `**${rotulo}:** ${args.slice(2).join(' | ')}`.slice(0, 2000) : '';
    const o = { name: nome, reason: ctx.motivo };
    if (forum) await canal.threads.create({ ...o, message: { content, allowedMentions: { parse: [] } } });
    else {
      const t = await canal.threads.create({ ...o, type: canal.type === ChannelType.GuildAnnouncement ? ChannelType.AnnouncementThread : ChannelType.PublicThread });
      if (content) await t.send({ content, allowedMentions: { parse: [] } });
    }
    return { ok: true, texto: a.x.thread(nome) };
  };
  F.fecharthread = async (ctx) => {
    if (!ctx.args[0]) return uso(ctx);
    const { canal } = canalPedido(ctx, ctx.args[0], (c) => c.isThread?.());
    if (!canal?.isThread?.()) return nao(ctx.a.x.threadNenhum(limpa(ctx.args[0], 60)));
    const b = barra(ctx, canal, [P.ViewChannel, P.ManageThreads]);
    return b ? nao(b) : sim(ctx.a.acao.fecharthread(canal.name), async () => { await canal.setArchived(true, ctx.motivo); });
  };

  // ---------- Canais, cargos e servidor ----------
  const noCanal = (filtro, ler, fazer) => async (ctx) => {
    const v = ctx.args.length > 1 ? ler(ctx.args[1]) : null;
    if (v == null) return uso(ctx);
    const { canal, erro } = canalPedido(ctx, ctx.args[0], (c) => qualquer(c) && filtro(c));
    if (erro) return nao(erro);
    if (!filtro(canal)) return uso(ctx);
    const b = barraCanal(ctx, canal);
    return b ? nao(b) : sim(ctx.a.acao[ctx.nome](nomeAlvo(ctx.a, canal), v), async () => { await fazer(canal, v, ctx); });
  };
  const numero = (min, max) => (x) => { const n = /^\s*(\d{1,3})\b/.exec(x || '')?.[1]; return n && +n >= min && +n <= max ? +n : null; };
  F.posicao = noCanal(() => true, numero(1, 500), (c, n, ctx) => c.setPosition(n - 1, { reason: ctx.motivo }));
  F.duplicar = noCanal((c) => c.type !== ChannelType.GuildCategory, (x) => limpa(x, 100) || null, (c, n, ctx) => c.clone({ name: n, reason: ctx.motivo }));
  F.nsfw = noCanal((c) => c.type !== ChannelType.GuildCategory, ligado, (c, v, ctx) => c.setNSFW(v, ctx.motivo));
  F.qualidade = noCanal((c) => c.isVoiceBased(), numero(8, 384), (c, k, ctx) => c.setBitrate(Math.min(k * 1000, ctx.guild.maximumBitrate || 96000), ctx.motivo));
  F.separar = async (ctx) => {
    const v = ctx.args.length > 1 ? ligado(ctx.args[1]) : null;
    if (v == null) return uso(ctx);
    const { cargo, erro } = acharCargo(ctx, ctx.args[0]);
    if (erro) return nao(erro);
    const b = barraCargo(ctx, cargo);
    return b ? nao(b) : sim(ctx.a.acao.separar(cargo.name, v), async () => { await cargo.setHoist(v, ctx.motivo); });
  };
  F.novoforum = async (ctx) => {
    if (!ctx.guild.features.includes('COMMUNITY')) return nao(ctx.a.x.comunidade);
    const r = await criarCanal(ctx, ChannelType.GuildForum);
    if (r.confirmar) r.confirmar.acao = ctx.a.acao.novoforum(limpa(ctx.args[0], 100), limpa(ctx.args[1], 60));
    return r;
  };
  F.convite = async (ctx) => {
    if (!ctx.args[0]) return uso(ctx);
    const { canal, erro } = canalPedido(ctx, ctx.args[0]);
    if (erro) return nao(erro);
    const b = barra(ctx, canal, [P.ViewChannel, P.CreateInstantInvite]);
    if (b) return nao(b);
    const h = Math.min(168, Math.max(1, parseInt(ctx.args[1], 10) || 24));
    // O link só vai pra IA que pediu, não pro registro.
    return sim(ctx.a.acao.convite(nomeCanal(canal), h), async () => ({ praIa: ctx.a.x.convite((await canal.createInvite({ maxAge: h * 3600, reason: ctx.motivo })).url) }));
  };

  // Imagem gerada só depois do ok (gasta a cota).
  async function pintar(a, texto, lado) {
    if (!cotaImagem()) throw new Error(a.cotaImagem);
    return pintor.pintar(texto, lado, lado);
  }
  F.icone = async (ctx) => {
    const d = ctx.args.join(' | ');
    if (!d) return uso(ctx);
    const b = barra(ctx, null, P.ManageGuild);
    if (b) return nao(b);
    if (!pintor) return nao(ctx.a.semPintor);
    return sim(ctx.a.acao.icone(limpa(d, 200)), async () => { await ctx.guild.setIcon(await pintar(ctx.a, d, 512), ctx.motivo); });
  };
  F.emoji = async (ctx) => {
    const { args, a, guild } = ctx;
    if (args.length < 2) return uso(ctx);
    const nome = args[0].replace(/[:\s]/g, '');
    if (!/^\w{2,32}$/.test(nome)) return nao(a.x.emojiNome);
    const b = barra(ctx, null, P.CreateGuildExpressions);
    if (b) return nao(b);
    if (!pintor) return nao(a.semPintor);
    return sim(a.acao.emoji(nome, limpa(args[1], 200)), async () => { await guild.emojis.create({ name: nome, attachment: await pintar(a, args[1], 256), reason: ctx.motivo }); });
  };
  F.emojis = async ({ a, guild }) => ({ ok: true, texto: a.x.emojis([...guild.emojis.cache.values()].map((e) => e.name).join(', ').slice(0, 1800)) });
  F.apagaremoji = async (ctx) => {
    const { args, a, guild } = ctx;
    if (!args[0]) return uso(ctx);
    const nome = args[0].replace(/[:\s]/g, '').toLowerCase();
    const e = [...guild.emojis.cache.values()].find((x) => x.name.toLowerCase() === nome);
    if (!e) return nao(a.x.emojiNenhum(limpa(args[0], 40)));
    const b = barra(ctx, null, P.ManageGuildExpressions);
    return b ? nao(b) : sim(a.acao.apagaremoji(e.name), async () => { await e.delete(ctx.motivo); });
  };

  // Palavras bloqueadas: uma regra do AutoMod do próprio Discord.
  const palavras = (v) => async (ctx) => {
    const { args, a, guild } = ctx;
    const lista = [...new Set(args.join(',').split(/\s*[,;]\s*/).map((x) => limpa(x, 60).toLowerCase()).filter(Boolean))].slice(0, 50);
    if (!lista.length) return uso(ctx);
    const b = barra(ctx, null, P.ManageGuild);
    if (b) return nao(b);
    const achar = async () => [...(await guild.autoModerationRules.fetch()).values()].find((r) => r.name === REGRA && r.triggerType === 1);
    if (!v && !(await achar())?.triggerMetadata.keywordFilter.some((x) => lista.includes(x))) return nao(a.x.palavraNenhuma);
    return sim(a.acao[ctx.nome](lista.join(', ')), async () => {
      const regra = await achar();
      const antes = regra ? [...regra.triggerMetadata.keywordFilter] : [];
      const novas = v ? [...new Set([...antes, ...lista])] : antes.filter((x) => !lista.includes(x));
      if (!novas.length) { if (regra) await regra.delete(ctx.motivo); return; }
      if (regra) await regra.edit({ triggerMetadata: { keywordFilter: novas }, enabled: true, reason: ctx.motivo });
      else await guild.autoModerationRules.create({ name: REGRA, eventType: 1, triggerType: 1, triggerMetadata: { keywordFilter: novas }, actions: [{ type: 1 }], enabled: true, reason: ctx.motivo });
    });
  };
  F.bloquearpalavra = palavras(true);
  F.desbloquearpalavra = palavras(false);

  F.mudarevento = async (ctx) => {
    const { args, a, guild, lang } = ctx;
    if (args.length < 2) return uso(ctx);
    const fuso = fusoDe(guild);
    const quando = lerQuando(args[1], Date.now(), fuso);
    if (quando == null) return nao(a.quandoRuim);
    if (quando < Date.now() + 60000) return nao(a.quandoPassado);
    const todos = await guild.scheduledEvents.fetch();
    const r = escolherEvento([...todos.values()].map((e) => ({ id: e.id, nome: e.name })), args[0]);
    if (r.erro) return nao(r.erro === 'varios' ? a.eventoVarios(r.nomes) : a.eventoNenhum(limpa(args[0], 60)));
    const ev = todos.get(r.id);
    const b = barra(ctx, ev.channel || null, P.ManageEvents);
    if (b) return nao(b);
    // Evento fora de call tem fim: anda junto.
    const fim = ev.scheduledEndTimestamp ? { scheduledEndTime: quando + (ev.scheduledEndTimestamp - ev.scheduledStartTimestamp) } : {};
    return sim(a.acao.mudarevento(limpa(ev.name, 100), mostrarHora(quando, fuso, lang)), async () => { await ev.edit({ scheduledStartTime: quando, ...fim, reason: ctx.motivo }); });
  };
  return F;
}
