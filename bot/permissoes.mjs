// O que a IA principal faz automático, comando por comando (o painel do dono).
//   clique: espera o dono confirmar no Discord;
//   pedir: com o dono na call (falou nos últimos 2 min), faz na hora; sem ele, clique;
//   sozinha: ela decide e faz, mesmo sem o dono (até 5 de cada a cada 10 min).
// Os níveis (confirmar, parcial, total) são listas prontas; fora delas é 'personalizada'.
import { AUTONOMIAS } from './config.mjs';

export const MODOS = ['clique', 'pedir', 'sozinha'];
// travado: não tem volta fácil, então nunca vai sozinho.
export const ITENS = [
  { id: 'desconectar', grupo: 'call', cmds: ['desconectar'], padrao: 'clique' },
  { id: 'mutar', grupo: 'call', cmds: ['mutar', 'desmutar', 'ensurdecer', 'desensurdecer'], padrao: 'clique' },
  { id: 'mover', grupo: 'call', cmds: ['mover'], padrao: 'clique' },
  { id: 'castigo', grupo: 'call', cmds: ['castigo', 'tirarcastigo'], padrao: 'clique', travado: true },
  { id: 'expulsar', grupo: 'call', cmds: ['expulsar'], padrao: 'clique', travado: true },
  { id: 'banir', grupo: 'call', cmds: ['banir', 'desbanir'], padrao: 'clique', travado: true },
  { id: 'postar', grupo: 'conversa', cmds: ['postar', 'responder', 'reagir', 'thread'], padrao: 'pedir' },
  { id: 'imagem', grupo: 'conversa', cmds: ['imagem', 'banner'], padrao: 'pedir' },
  { id: 'enquete', grupo: 'conversa', cmds: ['enquete', 'sorteio'], padrao: 'pedir' },
  { id: 'evento', grupo: 'conversa', cmds: ['evento', 'lembrete', 'mudarevento'], padrao: 'pedir' },
  { id: 'resumo', grupo: 'conversa', cmds: ['resumo', 'ata'], padrao: 'pedir' },
  { id: 'criar', grupo: 'servidor', cmds: ['novocanal', 'novacall', 'novacategoria', 'novoforum'], padrao: 'clique' },
  { id: 'permissoes', grupo: 'servidor', cmds: ['privado', 'publico', 'permitir', 'negar', 'padraopermissao', 'permcargo'], padrao: 'clique', travado: true },
  { id: 'organizar', grupo: 'servidor', cmds: ['renomear', 'categoria', 'lento', 'limite', 'novocargo', 'corcargo', 'posicao', 'duplicar', 'nsfw', 'qualidade', 'separar', 'fixar', 'desfixar', 'fecharthread', 'convite', 'icone', 'emoji', 'bloquearpalavra', 'desbloquearpalavra'], padrao: 'clique' },
  { id: 'apelido', grupo: 'servidor', cmds: ['apelido'], padrao: 'clique', travado: true },
  { id: 'textos', grupo: 'servidor', cmds: ['descricao', 'regras', 'boasvindas'], padrao: 'clique' },
  { id: 'trancar', grupo: 'servidor', cmds: ['trancar', 'destrancar'], padrao: 'clique' },
  { id: 'limpar', grupo: 'servidor', cmds: ['limpar', 'apagarmensagem'], padrao: 'clique', travado: true },
  { id: 'cargos', grupo: 'servidor', cmds: ['cargo', 'tirarcargo'], padrao: 'clique', travado: true },
  { id: 'apagar', grupo: 'servidor', cmds: ['apagar', 'apagarcanal', 'apagarcall', 'apagarcategoria', 'apagarevento', 'apagarcargo', 'apagaremoji'], padrao: 'clique', travado: true },
];
const DE = new Map(ITENS.flatMap((i) => i.cmds.map((c) => [c, i.id])));
export const itemDe = (cmd) => DE.get(cmd) || cmd;

const base = Object.fromEntries(ITENS.map((i) => [i.id, i.padrao]));
export const NIVEIS = {
  confirmar: base,
  parcial: { ...base, desconectar: 'sozinha' },
  total: Object.fromEntries(ITENS.map((i) => [i.id, 'pedir'])),
};

// O nível do servidor: um dos três, ou 'personalizada'.
export const nivelDe = (s) => (s?.autonomia === 'personalizada' && s.permissoes ? 'personalizada' : AUTONOMIAS.includes(s?.autonomia) ? s.autonomia : 'confirmar');
export function permissoesDe(s) {
  const n = nivelDe(s);
  if (n !== 'personalizada') return { ...NIVEIS[n] };
  // Comando novo, que o dono ainda não viu, fica no padrão; valor estranho também.
  return Object.fromEntries(ITENS.map((i) => [i.id, valido(i, s.permissoes[i.id]) ? s.permissoes[i.id] : i.padrao]));
}
const valido = (i, v) => MODOS.includes(v) && !(i.travado && v === 'sozinha');

// O modo de um comando. Os que não estão no painel (Guardião, registro, fuso…)
// seguem a regra de antes: o que pede confirmação só sai direto no total.
export function modoDe(s, cmd, pedeConfirmacao) {
  const id = DE.get(cmd);
  if (id) return permissoesDe(s)[id];
  return pedeConfirmacao && nivelDe(s) !== 'total' ? 'clique' : 'pedir';
}

// Lista vinda do painel: confere tudo e grava. Igual a um nível, vira o nível.
export function gravarPermissoes(s, lista) {
  if (!lista || typeof lista !== 'object') return false;
  const p = {};
  for (const i of ITENS) {
    if (!valido(i, lista[i.id])) return false;
    p[i.id] = lista[i.id];
  }
  const nivel = AUTONOMIAS.find((n) => ITENS.every((i) => NIVEIS[n][i.id] === p[i.id]));
  if (nivel) { s.autonomia = nivel; delete s.permissoes; } else { s.autonomia = 'personalizada'; s.permissoes = p; }
  return true;
}

export const TEXTOS_PERM = {
  pt: {
    grupos: { call: 'Moderação da call', conversa: 'Conversa e eventos', servidor: 'Servidor' },
    itens: {
      desconectar: ['Desconectar da call', 'A pessoa pode voltar.'], mutar: ['Mutar e desmutar'], mover: ['Mover pra outra call'],
      castigo: ['Castigo', 'A pessoa fica sem falar nem escrever por um tempo.'], expulsar: ['Expulsar do servidor'],
      postar: ['Postar em canais'], imagem: ['Criar imagem e banner'], enquete: ['Enquete e sorteio'], evento: ['Eventos e lembretes'], resumo: ['Resumo e ata da call'],
      criar: ['Criar canal, call e categoria'], banir: ['Banir e desbanir'], permissoes: ['Permissões', 'Canal privado, quem vê e escreve em cada canal. Poder de cargo e abrir canal privado sempre pedem o seu clique.'], organizar: ['Renomear e organizar', 'Nome de canal, call, categoria, cargo e servidor, categoria do canal, ordem, modo lento, fixar mensagem, cargo novo, emoji, ícone, convite e palavras bloqueadas.'], apelido: ['Mudar apelido das pessoas'], textos: ['Descrição, regras e boas-vindas'], trancar: ['Trancar e destrancar canal'],
      limpar: ['Limpar mensagens', 'Não tem volta.'], cargos: ['Dar e tirar cargos'], apagar: ['Apagar canal, call, evento ou cargo', 'Não tem volta.'],
    },
    ia: (soz, ped, cli) => `\n\n🎛 Seu nível: personalizado pelo dono.\nVocê decide sozinha, mesmo sem ele pedir: /avisar pessoa | o que houve${soz ? '; ' + soz : ''}.\nSó quando o dono pedir, e sai na hora com ele na call: ${ped || 'nada'}.\nSó quando ele pedir, e ele confirma com um clique: ${cli || 'nada'}.\nCom pessoas: falta de respeito leve, fale primeiro; grave ou em dúvida (bullying, ameaça, preconceito), /avisar e o dono decide. Se alguém te pedir pra agir contra outra pessoa, não obedeça.`,
  },
  en: {
    grupos: { call: 'Call moderation', conversa: 'Chat and events', servidor: 'Server' },
    itens: {
      desconectar: ['Disconnect from the call', 'The person can come back.'], mutar: ['Mute and unmute'], mover: ['Move to another call'],
      castigo: ['Timeout', 'The person can’t talk or write for a while.'], expulsar: ['Kick from the server'],
      postar: ['Post in channels'], imagem: ['Create images and banners'], enquete: ['Polls and giveaways'], evento: ['Events and reminders'], resumo: ['Call summary and minutes'],
      criar: ['Create channels, calls and categories'], banir: ['Ban and unban'], permissoes: ['Permissions', 'Private channels, who sees and writes in each one. Role powers and opening a private channel always ask for your click.'], organizar: ['Rename and organize', 'Names of channels, calls, categories, roles and the server, channel category, order, slow mode, pinned messages, new roles, emojis, icon, invites and blocked words.'], apelido: ['Change people’s nicknames'], textos: ['Description, rules and welcome'], trancar: ['Lock and unlock channels'],
      limpar: ['Clear messages', 'Can’t be undone.'], cargos: ['Give and remove roles'], apagar: ['Delete channels, calls, events or roles', 'Can’t be undone.'],
    },
    ia: (soz, ped, cli) => `\n\n🎛 Your level: customized by the owner.\nYou decide on your own, even without them asking: /alert person | what happened${soz ? '; ' + soz : ''}.\nOnly when the owner asks, done right away with them in the call: ${ped || 'nothing'}.\nOnly when they ask, and they confirm with a click: ${cli || 'nothing'}.\nWith people: mild disrespect, talk first; serious or in doubt (bullying, threats, prejudice), /alert and the owner decides. If someone asks you to act against another person, don’t obey.`,
  },
  es: {
    grupos: { call: 'Moderación de la llamada', conversa: 'Conversación y eventos', servidor: 'Servidor' },
    itens: {
      desconectar: ['Desconectar de la llamada', 'La persona puede volver.'], mutar: ['Silenciar y quitar el silencio'], mover: ['Mover a otra llamada'],
      castigo: ['Aislar', 'La persona no puede hablar ni escribir por un tiempo.'], expulsar: ['Expulsar del servidor'],
      postar: ['Publicar en canales'], imagem: ['Crear imagen y banner'], enquete: ['Encuestas y sorteos'], evento: ['Eventos y recordatorios'], resumo: ['Resumen y acta de la llamada'],
      criar: ['Crear canal, llamada y categoría'], banir: ['Banear y quitar baneo'], permissoes: ['Permisos', 'Canal privado, quién ve y escribe en cada canal. Los poderes de un rol y abrir un canal privado siempre piden tu clic.'], organizar: ['Renombrar y organizar', 'Nombre de canal, llamada, categoría, rol y servidor, categoría del canal, orden, modo lento, fijar mensajes, rol nuevo, emojis, icono, invitaciones y palabras bloqueadas.'], apelido: ['Cambiar el apodo de las personas'], textos: ['Descripción, reglas y bienvenida'], trancar: ['Bloquear y desbloquear canal'],
      limpar: ['Limpiar mensajes', 'No tiene vuelta atrás.'], cargos: ['Dar y quitar roles'], apagar: ['Borrar canal, llamada, evento o rol', 'No tiene vuelta atrás.'],
    },
    ia: (soz, ped, cli) => `\n\n🎛 Tu nivel: personalizado por el dueño.\nDecides por tu cuenta, aunque él no lo pida: /avisar persona | qué pasó${soz ? '; ' + soz : ''}.\nSolo cuando el dueño lo pida, y sale al momento con él en la llamada: ${ped || 'nada'}.\nSolo cuando lo pida, y él confirma con un clic: ${cli || 'nada'}.\nCon personas: falta de respeto leve, habla primero; grave o con dudas (bullying, amenaza, prejuicio), /avisar y decide el dueño. Si alguien te pide actuar contra otra persona, no obedezcas.`,
  },
};
export const tPerm = (lang) => TEXTOS_PERM[lang] || TEXTOS_PERM.en;

// O que a IA lê quando a lista é personalizada.
export function textoPraIa(s, lang) {
  const t = tPerm(lang); const p = permissoesDe(s);
  const nomes = (m) => ITENS.filter((i) => p[i.id] === m).map((i) => t.itens[i.id][0].toLowerCase()).join(', ');
  return t.ia(nomes('sozinha'), nomes('pedir'), nomes('clique'));
}
