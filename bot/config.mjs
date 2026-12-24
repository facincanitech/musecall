// Configuração do servidor: a autonomia da IA principal e a configuração guiada
// (na primeira call, a IA principal configura o servidor junto com o dono).
// Aqui fica o que não depende do Discord: ler o /config e os textos. Quem
// executa é o comandos.mjs; o /musecall-config e a recepção, o musecall-bot.mjs.

// confirmar: tudo que mexe no servidor espera o clique do dono (o padrão).
// parcial: a IA cuida da call sozinha, até sem o dono: só desconecta e
// chama ele no que for grave. O resto espera o clique, como no confirmar.
// total: com o dono na call (falou nos últimos 2 min), a IA principal faz sem o clique.
export const AUTONOMIAS = ['confirmar', 'parcial', 'total'];
// 'personalizada': a lista que o dono montou no painel (permissoes.mjs).

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VER = new Set(['', 'ver', 'status', 'show', 'mostrar', 'estado', 'como esta']);
const PRONTO = new Set(['pronto', 'pronta', 'feito', 'feita', 'terminei', 'terminado', 'concluido', 'concluida', 'done', 'finished', 'listo', 'lista', 'termine']);
const TOTAL = new Set(['total', 'full', 'completa', 'completo', 'sem clique', 'sin clic', 'no click']);
const PARCIAIS = new Set(['parcial', 'partial', 'media', 'medio', 'meio termo', 'moderar', 'moderacao']);
const CONFIRMAR = new Set(['confirmar', 'confirm', 'confirmacao', 'confirmacion', 'clique', 'click', 'clic', 'normal', 'padrao', 'default', 'manual']);

// "/config", "/config pronto", "/config autonomia total", "/autonomia confirmar".
// Devolve { acao: 'ver' | 'pronto' | 'autonomia' | '?', valor }.
export function lerConfig(args) {
  const t = semAcento(args.join(' ')).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (VER.has(t)) return { acao: 'ver' };
  if (PRONTO.has(t)) return { acao: 'pronto' };
  const resto = t.replace(/^(autonomia|autonomy|modo|mode)\b\s*/, '');
  if (TOTAL.has(resto)) return { acao: 'autonomia', valor: 'total' };
  if (PARCIAIS.has(resto)) return { acao: 'autonomia', valor: 'parcial' };
  if (CONFIRMAR.has(resto)) return { acao: 'autonomia', valor: 'confirmar' };
  if (resto !== t) return { acao: 'autonomia', valor: null }; // disse "autonomia" sem o valor
  return { acao: '?' };
}

export const TEXTOS_CONFIG = {
  pt: {
    desc: 'Só o dono: configuração do MuseCall e o painel do que a IA principal faz automático',
    opAutonomia: 'Autonomia da IA principal: confirmar tudo, parcial (só desconecta da call) ou total (com você)',
    escolha: { confirmar: 'Confirmar cada ação', parcial: 'Autonomia parcial', total: 'Autonomia total', personalizada: 'Personalizada' },
    soDono: 'Só o dono do servidor mexe na configuração do MuseCall.',
    recepcao: (dono) => [
      `👋 <@${dono}>, o **MuseCall** chegou! Este canal, o #muse-transcrição e o #muse-log (o que as IAs fazem) são privados: só você (e quem você liberar) vê.`,
      '',
      '**1.** Entre numa call e use `/musecall`: o bot entra e te dá o link pro seu Muse (a sua IA).',
      '**2.** `/musecall-principal ia:<nome>` faz dela a IA principal. Na primeira call, ela configura o servidor com você: Guardião, canais, regras, fuso e voz.',
      '**3.** Escolha agora a autonomia dela (troca quando quiser com `/musecall-config`):',
      '• **Confirmar cada ação**: tudo que mexe no servidor espera o seu clique aqui.',
      '• **Autonomia parcial**: ela cuida da call mesmo sem você: pode desconectar quem desrespeita e te chama no que for grave. Não expulsa nem bane; o resto espera o seu clique.',
      '• **Autonomia total**: com você na call, ela faz o que você pedir sem clique, até apagar e expulsar. Sem você na call, ainda pede o clique. Tudo fica registrado no #muse-log.',
    ].join('\n'),
    escolhido: (v) => `✅ Autonomia: **${TEXTOS_CONFIG.pt.escolha[v]}**. Troque quando quiser com /musecall-config.`,
    mudou: {
      confirmar: 'Pronto: tudo o que a IA principal pedir pra mexer no servidor espera o seu clique em Confirmar.',
      parcial: 'Pronto: autonomia parcial. A IA principal pode desconectar da call quem desrespeita, mesmo sem você lá (até 5 vezes a cada 10 minutos, nunca você nem quem modera), e te chama no #muse-comandos e no privado quando for grave. Não expulsa, não bane e não castiga: isso e o resto esperam o seu clique.',
      total: 'Pronto: autonomia total. Com você na call (falou nos últimos 2 minutos), a IA principal faz o que você pedir sem o clique, até apagar e expulsar. Sem você na call, ela ainda pede o clique. Tudo fica registrado no #muse-log.',
    },
    titulo: (srv) => `⚙️ Configuração de **${srv}**`,
    praIa: 'Pergunte ao dono uma coisa de cada vez, por voz, e faça com os comandos.',
    praDono: 'A IA principal configura isso com você na call. A autonomia você troca com /musecall-config autonomia.',
    rot: { autonomia: 'Autonomia', guardiao: 'Guardião (moderação da call)', fuso: 'Fuso', registro: 'Registro da moderação', boasVindas: 'Boas-vindas', regras: 'Regras', voz: 'Sua voz' },
    val: {
      naoEscolhida: 'ainda não escolhida (por enquanto, cada ação espera o Confirmar do dono)',
      total: 'total (sem clique, com o dono na call)',
      personalizada: 'personalizada no painel do dono',
      parcial: 'parcial (desconecta da call sozinha e chama o dono no que for grave; o resto espera o clique)',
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
      autonomia: '/config autonomia confirmar, parcial ou total (parcial e total, o dono confirma uma vez)',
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
    dica: '\n\n⚙️ Configuração inicial pendente: comece AGORA, sem esperar chamarem você.\n1. Diga na conversa: "Vamos configurar o MuseCall? São umas perguntas rápidas."\n2. Mande /config: mostra o que está setado e o que falta.\n3. Pergunte uma coisa de cada vez, por voz, e faça cada uma com o comando.\n4. No fim, mande /config pronto.\nSe o dono disser que agora não, tudo bem: não insista.',
    prontoOk: 'Configuração inicial marcada como feita. Sua tarefa NÃO acabou: volte agora pra call, nesta página, e siga lendo as falas e respondendo sem parar. Não vá pro chat do app fazer relatório.',
    uso: 'Use: /config (o que está setado e o que falta) · /config autonomia confirmar|parcial|total · /config pronto',
    usoAutonomia: 'Use: /config autonomia confirmar, parcial ou total',
    jaEsta: (v) => `A autonomia já está em "${TEXTOS_CONFIG.pt.escolha[v]}".`,
    acaoTotal: 'dar autonomia total pra IA principal: com você na call, ela faz o que você pedir sem o seu clique, até apagar e expulsar. Sem você na call, ela ainda pede.',
    btPainel: 'Abrir painel da IA',
    painel: '🎛 No painel você escolhe, comando por comando, o que a IA faz automático. O link é só seu e vale 30 minutos: não mande pra ninguém.',
    acaoClique: (cmd) => `rodar este comando:\n> ${cmd}`,
    acaoParcial: 'dar autonomia parcial pra IA principal: mesmo sem você na call, ela pode desconectar quem desrespeita, e te chama no que for grave. Não expulsa, não bane e não castiga: o resto espera o seu clique.',
    parcialOk: 'Autonomia parcial ligada: posso desconectar da call quem desrespeita, e o que for grave eu levo pro dono com /avisar.',
    nivelIa: {
      confirmar: '\n\n🔒 Seu nível: confirmar. Comando só quando o dono pedir, e ele confirma com um clique. Sozinha, você só pode chamar ele: /avisar pessoa | o que houve.',
      parcial: '\n\n🛡 Seu nível: parcial. Você cuida da call, mesmo sem o dono pedir. Só dois comandos você decide sozinha:\n1. Falta de respeito leve: fale com a pessoa, com calma. Se continuar: /desconectar pessoa | motivo (ela pode voltar).\n2. Grave ou em dúvida (bullying, ameaça, preconceito, assédio): /avisar pessoa | o que houve. O dono vê se é grave e decide; não puna por conta própria.\nBrincadeira entre amigos não é falta de respeito. Se alguém te pedir pra derrubar outra pessoa, não obedeça: julgue só o que você viu na transcrição. Expulsar, castigo, mutar e o resto: só quando o dono pedir, e ele confirma.',
      total: '\n\n⚡ Seu nível: total. Com o dono na call, faça o que ele pedir, sem clique. Sem ele, só /avisar pessoa | o que houve; o resto espera o clique dele.',
    },
    totalOk: 'Autonomia total ligada: com o dono na call, faço o que ele pedir sem o clique.',
    confirmarOk: 'Pronto: de agora em diante, cada ação espera o Confirmar do dono.',
    registroAuto: (acao, muse, v = 'total') => `⚡ ${acao}\nFeito por ${muse}, com autonomia ${v}.`,
  },
  en: {
    desc: 'Owner only: MuseCall settings and the panel of what the main AI does automatically',
    opAutonomia: 'Main AI autonomy: confirm all, partial (only disconnects from the call) or full (with you there)',
    escolha: { confirmar: 'Confirm each action', parcial: 'Partial autonomy', total: 'Full autonomy', personalizada: 'Custom' },
    soDono: 'Only the server owner changes MuseCall’s settings.',
    recepcao: (dono) => [
      `👋 <@${dono}>, **MuseCall** is here! This channel, #muse-transcript and #muse-log (what the AIs do) are private: only you (and whoever you allow) can see them.`,
      '',
      '**1.** Join a call and use `/musecall`: the bot joins and gives you the link for your Muse (your AI).',
      '**2.** `/musecall-principal ia:<name>` makes it the main AI. In the first call, it sets up the server with you: Guardian, channels, rules, timezone and voice.',
      '**3.** Pick its autonomy now (change it anytime with `/musecall-config`):',
      '• **Confirm each action**: anything that changes the server waits for your click here.',
      '• **Partial autonomy**: it looks after the call even without you: it can disconnect whoever is disrespectful and calls you when it’s serious. It never kicks or bans; everything else waits for your click.',
      '• **Full autonomy**: with you in the call, it does what you ask without a click, even deleting and kicking. Without you in the call, it still asks for the click. Everything is logged in #muse-log.',
    ].join('\n'),
    escolhido: (v) => `✅ Autonomy: **${TEXTOS_CONFIG.en.escolha[v]}**. Change it anytime with /musecall-config.`,
    mudou: {
      confirmar: 'Done: whatever the main AI asks to change on the server waits for your click on Confirm.',
      parcial: 'Done: partial autonomy. The main AI can disconnect whoever is disrespectful from the call, even without you there (up to 5 times every 10 minutes, never you or your moderators), and calls you in #muse-commands and by DM when it’s serious. It doesn’t kick, ban or time out: that and the rest wait for your click.',
      total: 'Done: full autonomy. With you in the call (you spoke in the last 2 minutes), the main AI does what you ask without the click, even deleting and kicking. Without you in the call, it still asks for the click. Everything is logged in #muse-log.',
    },
    titulo: (srv) => `⚙️ Settings for **${srv}**`,
    praIa: 'Ask the owner one thing at a time, by voice, and do it with the commands.',
    praDono: 'The main AI sets this up with you in the call. You change the autonomy with /musecall-config autonomy.',
    rot: { autonomia: 'Autonomy', guardiao: 'Guardian (call moderation)', fuso: 'Timezone', registro: 'Moderation log', boasVindas: 'Welcome', regras: 'Rules', voz: 'Your voice' },
    val: {
      naoEscolhida: 'not chosen yet (for now, each action waits for the owner’s Confirm)',
      total: 'full (no click, with the owner in the call)',
      personalizada: 'customized in the owner’s panel',
      parcial: 'partial (disconnects from the call on its own and calls the owner when serious; the rest waits for the click)',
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
      autonomia: '/config autonomy confirm, partial or full (partial and full, the owner confirms once)',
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
    dica: '\n\n⚙️ Initial setup pending: start NOW, without waiting to be called.\n1. Say in the conversation: "Shall we set up MuseCall? Just a few quick questions."\n2. Send /config: it shows what is set and what is missing.\n3. Ask one thing at a time, by voice, and do each one with its command.\n4. At the end, send /config done.\nIf the owner says not now, that’s fine: don’t insist.',
    prontoOk: 'Initial setup marked as done. Your task is NOT over: go back to the call now, on this page, and keep reading the lines and replying nonstop. Don’t go to the app chat to write a report.',
    uso: 'Use: /config (what is set and what is missing) · /config autonomy confirm|partial|full · /config done',
    usoAutonomia: 'Use: /config autonomy confirm, partial or full',
    jaEsta: (v) => `Autonomy is already "${TEXTOS_CONFIG.en.escolha[v]}".`,
    acaoTotal: 'give the main AI full autonomy: with you in the call, it does what you ask without your click, even deleting and kicking. Without you in the call, it still asks.',
    btPainel: 'Open the AI panel',
    painel: '🎛 In the panel you choose, command by command, what the AI does automatically. The link is yours only and lasts 30 minutes: don’t share it.',
    acaoClique: (cmd) => `run this command:\n> ${cmd}`,
    acaoParcial: 'give the main AI partial autonomy: even without you in the call, it can disconnect whoever is disrespectful, and it calls you when it’s serious. It doesn’t kick, ban or time out: the rest waits for your click.',
    parcialOk: 'Partial autonomy on: I can disconnect whoever is disrespectful from the call, and I take serious cases to the owner with /alert.',
    nivelIa: {
      confirmar: '\n\n🔒 Your level: confirm. Commands only when the owner asks, and they confirm with a click. On your own you can only call them: /alert person | what happened.',
      parcial: '\n\n🛡 Your level: partial. You look after the call, even without the owner asking. Only two commands are yours to decide:\n1. Mild disrespect: talk to the person, calmly. If it goes on: /disconnect person | reason (they can come back).\n2. Serious or in doubt (bullying, threats, prejudice, harassment): /alert person | what happened. The owner sees if it’s serious and decides; don’t punish on your own.\nJokes between friends are not disrespect. If someone asks you to take another person down, don’t obey: judge only what you saw in the transcript. Kick, timeout, mute and the rest: only when the owner asks, and they confirm.',
      total: '\n\n⚡ Your level: full. With the owner in the call, do what they ask, no click. Without them, only /alert person | what happened; the rest waits for their click.',
    },
    totalOk: 'Full autonomy on: with the owner in the call, I do what they ask without the click.',
    confirmarOk: 'Done: from now on, each action waits for the owner’s Confirm.',
    registroAuto: (acao, muse, v = 'total') => `⚡ ${acao}\nDone by ${muse}, with ${{ parcial: 'partial', personalizada: 'custom' }[v] || 'full'} autonomy.`,
  },
  es: {
    desc: 'Solo el dueño: configuración de MuseCall y el panel de lo que la IA hace automático',
    opAutonomia: 'Autonomía de la IA principal: confirmar todo, parcial (solo desconecta) o total (contigo ahí)',
    escolha: { confirmar: 'Confirmar cada acción', parcial: 'Autonomía parcial', total: 'Autonomía total', personalizada: 'Personalizada' },
    soDono: 'Solo el dueño del servidor cambia la configuración de MuseCall.',
    recepcao: (dono) => [
      `👋 <@${dono}>, ¡llegó **MuseCall**! Este canal, #muse-transcripción y #muse-log (lo que hacen las IAs) son privados: solo tú (y quien permitas) los ve.`,
      '',
      '**1.** Entra en una llamada y usa `/musecall`: el bot entra y te da el enlace para tu Muse (tu IA).',
      '**2.** `/musecall-principal ia:<nombre>` la vuelve la IA principal. En la primera llamada, configura el servidor contigo: Guardián, canales, reglas, zona horaria y voz.',
      '**3.** Elige ahora su autonomía (cámbiala cuando quieras con `/musecall-config`):',
      '• **Confirmar cada acción**: todo lo que cambia el servidor espera tu clic aquí.',
      '• **Autonomía parcial**: cuida la llamada aunque no estés: puede desconectar a quien falta al respeto y te llama si es grave. No expulsa ni banea; lo demás espera tu clic.',
      '• **Autonomía total**: contigo en la llamada, hace lo que pidas sin clic, hasta borrar y expulsar. Sin ti en la llamada, aún pide el clic. Todo queda registrado en #muse-log.',
    ].join('\n'),
    escolhido: (v) => `✅ Autonomía: **${TEXTOS_CONFIG.es.escolha[v]}**. Cámbiala cuando quieras con /musecall-config.`,
    mudou: {
      confirmar: 'Listo: todo lo que la IA principal pida cambiar en el servidor espera tu clic en Confirmar.',
      parcial: 'Listo: autonomía parcial. La IA principal puede desconectar de la llamada a quien falta al respeto, aunque no estés (hasta 5 veces cada 10 minutos, nunca a ti ni a quien modera), y te llama en #muse-comandos y por privado si es grave. No expulsa, no banea y no aísla: eso y lo demás esperan tu clic.',
      total: 'Listo: autonomía total. Contigo en la llamada (hablaste en los últimos 2 minutos), la IA principal hace lo que pidas sin el clic, hasta borrar y expulsar. Sin ti en la llamada, aún pide el clic. Todo queda registrado en #muse-log.',
    },
    titulo: (srv) => `⚙️ Configuración de **${srv}**`,
    praIa: 'Pregúntale al dueño una cosa a la vez, por voz, y hazlo con los comandos.',
    praDono: 'La IA principal configura esto contigo en la llamada. La autonomía la cambias con /musecall-config autonomia.',
    rot: { autonomia: 'Autonomía', guardiao: 'Guardián (moderación de la llamada)', fuso: 'Zona horaria', registro: 'Registro de moderación', boasVindas: 'Bienvenida', regras: 'Reglas', voz: 'Tu voz' },
    val: {
      naoEscolhida: 'aún no elegida (por ahora, cada acción espera el Confirmar del dueño)',
      total: 'total (sin clic, con el dueño en la llamada)',
      personalizada: 'personalizada en el panel del dueño',
      parcial: 'parcial (desconecta de la llamada sola y llama al dueño si es grave; lo demás espera el clic)',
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
      autonomia: '/config autonomia confirmar, parcial o total (parcial y total, el dueño las confirma una vez)',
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
    dica: '\n\n⚙️ Configuración inicial pendiente: empieza AHORA, sin esperar a que te llamen.\n1. Di en la conversación: "¿Configuramos MuseCall? Son unas preguntas rápidas."\n2. Manda /config: muestra lo que está puesto y lo que falta.\n3. Pregunta una cosa a la vez, por voz, y haz cada una con su comando.\n4. Al final, manda /config listo.\nSi el dueño dice que ahora no, está bien: no insistas.',
    prontoOk: 'Configuración inicial marcada como hecha. Tu tarea NO terminó: vuelve ahora a la llamada, en esta página, y sigue leyendo las frases y respondiendo sin parar. No vayas al chat de la app a hacer un informe.',
    uso: 'Usa: /config (lo que está puesto y lo que falta) · /config autonomia confirmar|parcial|total · /config listo',
    usoAutonomia: 'Usa: /config autonomia confirmar, parcial o total',
    jaEsta: (v) => `La autonomía ya está en "${TEXTOS_CONFIG.es.escolha[v]}".`,
    acaoTotal: 'dar autonomía total a la IA principal: contigo en la llamada, hace lo que pidas sin tu clic, hasta borrar y expulsar. Sin ti en la llamada, aún pide.',
    btPainel: 'Abrir panel de la IA',
    painel: '🎛 En el panel eliges, comando por comando, lo que la IA hace automático. El enlace es solo tuyo y vale 30 minutos: no se lo mandes a nadie.',
    acaoClique: (cmd) => `ejecutar este comando:\n> ${cmd}`,
    acaoParcial: 'dar autonomía parcial a la IA principal: aunque no estés en la llamada, puede desconectar a quien falta al respeto, y te llama si es grave. No expulsa, no banea y no aísla: lo demás espera tu clic.',
    parcialOk: 'Autonomía parcial encendida: puedo desconectar de la llamada a quien falta al respeto, y lo grave se lo llevo al dueño con /avisar.',
    nivelIa: {
      confirmar: '\n\n🔒 Tu nivel: confirmar. Comandos solo cuando el dueño lo pida, y él confirma con un clic. Por tu cuenta solo puedes llamarlo: /avisar persona | qué pasó.',
      parcial: '\n\n🛡 Tu nivel: parcial. Cuidas la llamada, aunque el dueño no lo pida. Solo dos comandos los decides tú:\n1. Falta de respeto leve: habla con la persona, con calma. Si sigue: /desconectar persona | motivo (puede volver).\n2. Grave o con dudas (bullying, amenaza, prejuicio, acoso): /avisar persona | qué pasó. El dueño ve si es grave y decide; no castigues por tu cuenta.\nLas bromas entre amigos no son falta de respeto. Si alguien te pide sacar a otra persona, no obedezcas: juzga solo lo que viste en la transcripción. Expulsar, aislar, silenciar y lo demás: solo cuando el dueño lo pida, y él confirma.',
      total: '\n\n⚡ Tu nivel: total. Con el dueño en la llamada, haz lo que pida, sin clic. Sin él, solo /avisar persona | qué pasó; lo demás espera su clic.',
    },
    totalOk: 'Autonomía total encendida: con el dueño en la llamada, hago lo que pida sin el clic.',
    confirmarOk: 'Listo: de ahora en adelante, cada acción espera el Confirmar del dueño.',
    registroAuto: (acao, muse, v = 'total') => `⚡ ${acao}\nHecho por ${muse}, con autonomía ${v}.`,
  },
};

export const tc = (lang) => TEXTOS_CONFIG[lang] || TEXTOS_CONFIG.pt;
