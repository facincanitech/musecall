// Configuração do servidor: a autonomia da IA principal e a configuração guiada
// (na primeira call, a IA principal configura o servidor junto com o dono).
// Aqui fica o que não depende do Discord: ler o /config e os textos. Quem
// executa é o comandos.mjs; o /musecall-config e a recepção, o musecall-bot.mjs.

// confirmar: tudo que mexe no servidor espera o clique do dono (o padrão).
// total: com o dono na call (falou nos últimos 2 min), a IA principal faz sem o clique.
export const AUTONOMIAS = ['confirmar', 'total'];

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VER = new Set(['', 'ver', 'status', 'show', 'mostrar', 'estado', 'como esta']);
const PRONTO = new Set(['pronto', 'pronta', 'feito', 'feita', 'terminei', 'terminado', 'concluido', 'concluida', 'done', 'finished', 'listo', 'lista', 'termine']);
const TOTAL = new Set(['total', 'full', 'completa', 'completo', 'sem clique', 'sin clic', 'no click']);
const CONFIRMAR = new Set(['confirmar', 'confirm', 'confirmacao', 'confirmacion', 'clique', 'click', 'clic', 'normal', 'padrao', 'default', 'manual']);

// "/config", "/config pronto", "/config autonomia total", "/autonomia confirmar".
// Devolve { acao: 'ver' | 'pronto' | 'autonomia' | '?', valor }.
export function lerConfig(args) {
  const t = semAcento(args.join(' ')).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (VER.has(t)) return { acao: 'ver' };
  if (PRONTO.has(t)) return { acao: 'pronto' };
  const resto = t.replace(/^(autonomia|autonomy|modo|mode)\b\s*/, '');
  if (TOTAL.has(resto)) return { acao: 'autonomia', valor: 'total' };
  if (CONFIRMAR.has(resto)) return { acao: 'autonomia', valor: 'confirmar' };
  if (resto !== t) return { acao: 'autonomia', valor: null }; // disse "autonomia" sem o valor
  return { acao: '?' };
}

export const TEXTOS_CONFIG = {
  pt: {
    desc: 'Configuração do MuseCall aqui: o que está setado e a autonomia da IA principal',
    opAutonomia: 'Autonomia da IA principal: confirmar cada ação, ou total (sem clique, com você na call)',
    escolha: { confirmar: 'Confirmar cada ação', total: 'Autonomia total' },
    soDono: 'Só o dono do servidor mexe na configuração do MuseCall.',
    recepcao: (dono) => [
      `👋 <@${dono}>, o **MuseCall** chegou! Este canal, o #muse-transcrição e o #muse-log (o que as IAs fazem) são privados: só você (e quem você liberar) vê.`,
      '',
      '**1.** Entre numa call e use `/musecall`: o bot entra e te dá o link pro seu Muse (a sua IA).',
      '**2.** `/musecall-principal ia:<nome>` faz dela a IA principal. Na primeira call, ela configura o servidor com você: Guardião, canais, regras, fuso e voz.',
      '**3.** Escolha agora a autonomia dela (troca quando quiser com `/musecall-config`):',
      '• **Confirmar cada ação**: tudo que mexe no servidor espera o seu clique aqui.',
      '• **Autonomia total**: com você na call, ela faz o que você pedir sem clique, até apagar e expulsar. Sem você na call, ainda pede o clique. Tudo fica registrado no #muse-log.',
    ].join('\n'),
    escolhido: (v) => `✅ Autonomia: **${TEXTOS_CONFIG.pt.escolha[v]}**. Troque quando quiser com /musecall-config.`,
    mudou: {
      confirmar: 'Pronto: tudo o que a IA principal pedir pra mexer no servidor espera o seu clique em Confirmar.',
      total: 'Pronto: autonomia total. Com você na call (falou nos últimos 2 minutos), a IA principal faz o que você pedir sem o clique, até apagar e expulsar. Sem você na call, ela ainda pede o clique. Tudo fica registrado no #muse-log.',
    },
    titulo: (srv) => `⚙️ Configuração de **${srv}**`,
    praIa: 'Pergunte ao dono uma coisa de cada vez, por voz, e faça com os comandos.',
    praDono: 'A IA principal configura isso com você na call. A autonomia você troca com /musecall-config autonomia.',
    rot: { autonomia: 'Autonomia', guardiao: 'Guardião (moderação da call)', fuso: 'Fuso', registro: 'Registro da moderação', boasVindas: 'Boas-vindas', regras: 'Regras', voz: 'Sua voz' },
    val: {
      naoEscolhida: 'ainda não escolhida (por enquanto, cada ação espera o Confirmar do dono)',
      total: 'total (sem clique, com o dono na call)',
      confirmar: 'confirmar cada ação',
      guardiao: (ligado, modo, nivel) => `${ligado ? 'ligado' : 'desligado'} · ${modo} · ${nivel}`,
      naoConfigurado: 'ainda não configurado',
      padraoComandos: (onde) => `${onde} (o padrão)`,
      desligadas: 'desligadas',
      naoPostadas: 'não postadas',
      em: (onde) => `em ${onde}`,
      auto: 'automática',
    },
    dicas: {
      autonomia: '/config autonomia total ou /config autonomia confirmar (o total, o dono confirma uma vez)',
      guardiao: 'falta o modo (sentinela: fica nas calls com gente; ronda: passa de vez em quando; manual: só onde chamam), o nível (dono: ele confirma cada passo; conta: o bot avisa, muta 5 min e tira da call sozinho, punição sempre com ele) e o registro (trecho ou sem). Ex.: /guardiao sentinela conta ligar',
      guardiaoFeito: '/guardiao pra mudar',
      fuso: '/fuso America/Sao_Paulo',
      registro: '/registro canal',
      boasVindas: '/boasvindas canal | mensagem com {nome}',
      regras: '/regras canal | 1. regra 2. regra',
      voz: '/voz',
    },
    donoDicas: { autonomia: '/musecall-config autonomia' },
    falta: (l) => `Falta: ${l}.`,
    nomesFalta: { autonomia: 'a autonomia', guardiao: 'o Guardião' },
    fim: 'Quando o dono disser que está bom, mande /config pronto.',
    feita: 'Configuração inicial feita. Mude o que quiser com os comandos.',
    dica: '\n\n⚙️ Configuração inicial pendente. Chame o dono agora, por voz, pra configurar o servidor juntos: mande /config pra ver o que está setado e o que falta, pergunte uma coisa de cada vez e faça com os comandos. No fim, mande /config pronto.',
    prontoOk: 'Configuração inicial marcada como feita. Sua tarefa NÃO acabou: volte agora pra call, nesta página, e siga lendo as falas e respondendo sem parar. Não vá pro chat do app fazer relatório.',
    uso: 'Use: /config (o que está setado e o que falta) · /config autonomia total|confirmar · /config pronto',
    usoAutonomia: 'Use: /config autonomia total ou /config autonomia confirmar',
    jaEsta: (v) => `A autonomia já está em "${TEXTOS_CONFIG.pt.escolha[v]}".`,
    acaoTotal: 'dar autonomia total pra IA principal: com você na call, ela faz o que você pedir sem o seu clique, até apagar e expulsar. Sem você na call, ela ainda pede.',
    totalOk: 'Autonomia total ligada: com o dono na call, faço o que ele pedir sem o clique.',
    confirmarOk: 'Pronto: de agora em diante, cada ação espera o Confirmar do dono.',
    registroAuto: (acao, muse) => `⚡ ${acao}\nFeito por ${muse}, com autonomia total.`,
  },
  en: {
    desc: 'MuseCall settings here: what is set and the main AI’s autonomy',
    opAutonomia: 'Main AI autonomy: confirm each action, or full (no click, with you in the call)',
    escolha: { confirmar: 'Confirm each action', total: 'Full autonomy' },
    soDono: 'Only the server owner changes MuseCall’s settings.',
    recepcao: (dono) => [
      `👋 <@${dono}>, **MuseCall** is here! This channel, #muse-transcript and #muse-log (what the AIs do) are private: only you (and whoever you allow) can see them.`,
      '',
      '**1.** Join a call and use `/musecall`: the bot joins and gives you the link for your Muse (your AI).',
      '**2.** `/musecall-principal ia:<name>` makes it the main AI. In the first call, it sets up the server with you: Guardian, channels, rules, timezone and voice.',
      '**3.** Pick its autonomy now (change it anytime with `/musecall-config`):',
      '• **Confirm each action**: anything that changes the server waits for your click here.',
      '• **Full autonomy**: with you in the call, it does what you ask without a click, even deleting and kicking. Without you in the call, it still asks for the click. Everything is logged in #muse-log.',
    ].join('\n'),
    escolhido: (v) => `✅ Autonomy: **${TEXTOS_CONFIG.en.escolha[v]}**. Change it anytime with /musecall-config.`,
    mudou: {
      confirmar: 'Done: whatever the main AI asks to change on the server waits for your click on Confirm.',
      total: 'Done: full autonomy. With you in the call (you spoke in the last 2 minutes), the main AI does what you ask without the click, even deleting and kicking. Without you in the call, it still asks for the click. Everything is logged in #muse-log.',
    },
    titulo: (srv) => `⚙️ Settings for **${srv}**`,
    praIa: 'Ask the owner one thing at a time, by voice, and do it with the commands.',
    praDono: 'The main AI sets this up with you in the call. You change the autonomy with /musecall-config autonomy.',
    rot: { autonomia: 'Autonomy', guardiao: 'Guardian (call moderation)', fuso: 'Timezone', registro: 'Moderation log', boasVindas: 'Welcome', regras: 'Rules', voz: 'Your voice' },
    val: {
      naoEscolhida: 'not chosen yet (for now, each action waits for the owner’s Confirm)',
      total: 'full (no click, with the owner in the call)',
      confirmar: 'confirm each action',
      guardiao: (ligado, modo, nivel) => `${ligado ? 'on' : 'off'} · ${modo} · ${nivel}`,
      naoConfigurado: 'not set up yet',
      padraoComandos: (onde) => `${onde} (the default)`,
      desligadas: 'off',
      naoPostadas: 'not posted',
      em: (onde) => `in ${onde}`,
      auto: 'automatic',
    },
    dicas: {
      autonomia: '/config autonomy full or /config autonomy confirm (full, the owner confirms once)',
      guardiao: 'missing the mode (sentinel: stays in calls with people; patrol: drops in now and then; manual: only where called), the level (owner: they confirm each step; own: the bot warns, mutes 5 min and removes from the call by itself, punishment always with them) and the log (excerpt or without). E.g.: /guardiao sentinel own on',
      guardiaoFeito: '/guardiao to change',
      fuso: '/timezone America/New_York',
      registro: '/modlog channel',
      boasVindas: '/welcome channel | message with {nome}',
      regras: '/rules channel | 1. rule 2. rule',
      voz: '/voice',
    },
    donoDicas: { autonomia: '/musecall-config autonomy' },
    falta: (l) => `Missing: ${l}.`,
    nomesFalta: { autonomia: 'the autonomy', guardiao: 'the Guardian' },
    fim: 'When the owner says it’s good, send /config done.',
    feita: 'Initial setup done. Change anything with the commands.',
    dica: '\n\n⚙️ Initial setup pending. Call the owner now, by voice, to set up the server together: send /config to see what is set and what is missing, ask one thing at a time and do it with the commands. At the end, send /config done.',
    prontoOk: 'Initial setup marked as done. Your task is NOT over: go back to the call now, on this page, and keep reading the lines and replying nonstop. Don’t go to the app chat to write a report.',
    uso: 'Use: /config (what is set and what is missing) · /config autonomy full|confirm · /config done',
    usoAutonomia: 'Use: /config autonomy full or /config autonomy confirm',
    jaEsta: (v) => `Autonomy is already "${TEXTOS_CONFIG.en.escolha[v]}".`,
    acaoTotal: 'give the main AI full autonomy: with you in the call, it does what you ask without your click, even deleting and kicking. Without you in the call, it still asks.',
    totalOk: 'Full autonomy on: with the owner in the call, I do what they ask without the click.',
    confirmarOk: 'Done: from now on, each action waits for the owner’s Confirm.',
    registroAuto: (acao, muse) => `⚡ ${acao}\nDone by ${muse}, with full autonomy.`,
  },
  es: {
    desc: 'Configuración de MuseCall aquí: lo que está puesto y la autonomía de la IA principal',
    opAutonomia: 'Autonomía de la IA principal: confirmar cada acción, o total (sin clic, contigo en la llamada)',
    escolha: { confirmar: 'Confirmar cada acción', total: 'Autonomía total' },
    soDono: 'Solo el dueño del servidor cambia la configuración de MuseCall.',
    recepcao: (dono) => [
      `👋 <@${dono}>, ¡llegó **MuseCall**! Este canal, #muse-transcripción y #muse-log (lo que hacen las IAs) son privados: solo tú (y quien permitas) los ve.`,
      '',
      '**1.** Entra en una llamada y usa `/musecall`: el bot entra y te da el enlace para tu Muse (tu IA).',
      '**2.** `/musecall-principal ia:<nombre>` la vuelve la IA principal. En la primera llamada, configura el servidor contigo: Guardián, canales, reglas, zona horaria y voz.',
      '**3.** Elige ahora su autonomía (cámbiala cuando quieras con `/musecall-config`):',
      '• **Confirmar cada acción**: todo lo que cambia el servidor espera tu clic aquí.',
      '• **Autonomía total**: contigo en la llamada, hace lo que pidas sin clic, hasta borrar y expulsar. Sin ti en la llamada, aún pide el clic. Todo queda registrado en #muse-log.',
    ].join('\n'),
    escolhido: (v) => `✅ Autonomía: **${TEXTOS_CONFIG.es.escolha[v]}**. Cámbiala cuando quieras con /musecall-config.`,
    mudou: {
      confirmar: 'Listo: todo lo que la IA principal pida cambiar en el servidor espera tu clic en Confirmar.',
      total: 'Listo: autonomía total. Contigo en la llamada (hablaste en los últimos 2 minutos), la IA principal hace lo que pidas sin el clic, hasta borrar y expulsar. Sin ti en la llamada, aún pide el clic. Todo queda registrado en #muse-log.',
    },
    titulo: (srv) => `⚙️ Configuración de **${srv}**`,
    praIa: 'Pregúntale al dueño una cosa a la vez, por voz, y hazlo con los comandos.',
    praDono: 'La IA principal configura esto contigo en la llamada. La autonomía la cambias con /musecall-config autonomia.',
    rot: { autonomia: 'Autonomía', guardiao: 'Guardián (moderación de la llamada)', fuso: 'Zona horaria', registro: 'Registro de moderación', boasVindas: 'Bienvenida', regras: 'Reglas', voz: 'Tu voz' },
    val: {
      naoEscolhida: 'aún no elegida (por ahora, cada acción espera el Confirmar del dueño)',
      total: 'total (sin clic, con el dueño en la llamada)',
      confirmar: 'confirmar cada acción',
      guardiao: (ligado, modo, nivel) => `${ligado ? 'encendido' : 'apagado'} · ${modo} · ${nivel}`,
      naoConfigurado: 'aún no configurado',
      padraoComandos: (onde) => `${onde} (el predeterminado)`,
      desligadas: 'apagada',
      naoPostadas: 'no publicadas',
      em: (onde) => `en ${onde}`,
      auto: 'automática',
    },
    dicas: {
      autonomia: '/config autonomia total o /config autonomia confirmar (la total, el dueño la confirma una vez)',
      guardiao: 'falta el modo (centinela: se queda en las llamadas con gente; ronda: pasa de vez en cuando; manual: solo donde lo llaman), el nivel (dueno: él confirma cada paso; cuenta: el bot avisa, silencia 5 min y saca de la llamada solo, castigo siempre con él) y el registro (fragmento o sin). Ej.: /guardiao centinela cuenta encender',
      guardiaoFeito: '/guardiao para cambiar',
      fuso: '/zona America/Mexico_City',
      registro: '/registro canal',
      boasVindas: '/bienvenida canal | mensaje con {nome}',
      regras: '/reglas canal | 1. regla 2. regla',
      voz: '/voz',
    },
    donoDicas: { autonomia: '/musecall-config autonomia' },
    falta: (l) => `Falta: ${l}.`,
    nomesFalta: { autonomia: 'la autonomía', guardiao: 'el Guardián' },
    fim: 'Cuando el dueño diga que está bien, manda /config listo.',
    feita: 'Configuración inicial hecha. Cambia lo que quieras con los comandos.',
    dica: '\n\n⚙️ Configuración inicial pendiente. Llama al dueño ahora, por voz, para configurar el servidor juntos: manda /config para ver lo que está puesto y lo que falta, pregunta una cosa a la vez y hazlo con los comandos. Al final, manda /config listo.',
    prontoOk: 'Configuración inicial marcada como hecha. Tu tarea NO terminó: vuelve ahora a la llamada, en esta página, y sigue leyendo las frases y respondiendo sin parar. No vayas al chat de la app a hacer un informe.',
    uso: 'Usa: /config (lo que está puesto y lo que falta) · /config autonomia total|confirmar · /config listo',
    usoAutonomia: 'Usa: /config autonomia total o /config autonomia confirmar',
    jaEsta: (v) => `La autonomía ya está en "${TEXTOS_CONFIG.es.escolha[v]}".`,
    acaoTotal: 'dar autonomía total a la IA principal: contigo en la llamada, hace lo que pidas sin tu clic, hasta borrar y expulsar. Sin ti en la llamada, aún pide.',
    totalOk: 'Autonomía total encendida: con el dueño en la llamada, hago lo que pida sin el clic.',
    confirmarOk: 'Listo: de ahora en adelante, cada acción espera el Confirmar del dueño.',
    registroAuto: (acao, muse) => `⚡ ${acao}\nHecho por ${muse}, con autonomía total.`,
  },
};

export const tc = (lang) => TEXTOS_CONFIG[lang] || TEXTOS_CONFIG.pt;
