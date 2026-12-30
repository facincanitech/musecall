// Planos do MuseCall, por servidor: Grátis e Plus (R$ 29,90/mês).
// Grátis: o bot na call, as vozes básicas, a transcrição, a fila e a escolha da
//   voz no /musecall-voz. Nenhum comando de IA, sem IA principal nem Guardião.
// Plus: a IA moderadora (os outros comandos da IA principal: organização, eventos,
//   sorteios, backup…), o Guardião e a ata. Vozes básicas.
// Pro (guardado pro futuro: não vende nem aparece): tudo do Plus e as vozes
//   naturais, com limite por mês (cota.mjs).
// Servidor novo entra no Grátis. Os 7 dias de teste do Plus, quem libera é o dono do
// MuseCall, no painel (o servidor pede por ticket). Servidor parceiro (PARCEIROS no .env, ids separados por vírgula, ou marcado no painel) tem o
// Plus sem pagar. O pagamento (pagamento.mjs) soma 30 dias por vez, sozinho.

export const TESTE = 7 * 24 * 3600 * 1000;
export const UM_DIA = 24 * 3600 * 1000;
export const NIVEIS_PAGOS = ['pro', 'plus'];
export const PRECOS = { plus: 29.9, pro: 59.9 };
export const NOMES = { plus: 'Plus', pro: 'Pro' };

export const lerParceiros = (texto) => new Set(String(texto || '').split(/[\s,;]+/).filter((x) => /^\d{5,25}$/.test(x)));

// Parceiro: o painel manda (plano.parceiro true ou false); sem nada lá, vale o .env.
export const ehParceiro = (s, gid, parceiros) => s?.plano?.parceiro ?? parceiros.has(gid);

// s: servidores[id]. Devolve { tipo: 'pro'|'parceiro'|'plus'|'teste'|'gratis', ate?, testeUsado? }.
export function planoDe(s, gid, parceiros, agora = Date.now()) {
  const p = s?.plano || {};
  if (p.pro?.ate > agora) return { tipo: 'pro', ate: p.pro.ate };
  if (ehParceiro(s, gid, parceiros)) return { tipo: 'parceiro' };
  if (p.plus?.ate > agora) return { tipo: 'plus', ate: p.plus.ate };
  if (p.teste?.fim > agora) return { tipo: 'teste', ate: p.teste.fim };
  return { tipo: 'gratis', testeUsado: !!p.teste };
}

export const temComandos = (pl) => pl.tipo !== 'gratis';
// O convite do Grátis só pede o que a call usa; o do Plus pede Administrador.
export const PERMISSOES_GRATIS = '540134416';
export const PERMISSOES_PLUS = '3124049587858559';
export const convitePlus = (app, gid) => `https://discord.com/oauth2/authorize?client_id=${app}&scope=bot%20applications.commands&permissions=${PERMISSOES_PLUS}&guild_id=${gid}&disable_guild_select=true`;
export const temVozNatural = (pl) => pl.tipo === 'pro';

// Soma dias pagos. Ninguém perde dia trocando de plano: o Pro vale primeiro, e o
// Plus que sobrar continua depois dele. Devolve até quando vai o plano somado.
export function somarDias(p, nivel, dias, via, agora = Date.now()) {
  const d = dias * UM_DIA, ate = (n) => p[n]?.ate || 0;
  if (nivel === 'pro') {
    if (ate('plus') > agora) p.plus = { ...p.plus, ate: ate('plus') + d, avisou: null };
    p.pro = { ate: Math.max(agora, ate('pro')) + d, via };
  } else {
    p.plus = { ate: Math.max(agora, ate('pro'), ate('plus')) + d, via };
  }
  return p[nivel].ate;
}

// Pagamento devolvido: tira os dias dele (e adianta o Plus que esperava o Pro).
export function tirarDias(p, nivel, dias, agora = Date.now()) {
  const d = dias * UM_DIA;
  if (!p[nivel]) return;
  if (nivel === 'pro' && p.plus?.ate > agora) p.plus.ate -= Math.min(d, Math.max(0, p.pro.ate - agora));
  p[nivel].ate -= d;
}

// Servidor sem direito ao teste (SEM_TESTE no .env): conta como já usado, sem avisos.
export function semTeste(s) {
  s.plano ||= {};
  s.plano.teste ||= { inicio: 0, fim: 0 };
  s.plano.avisos = { ...s.plano.avisos, umDia: 1, acabou: 1 };
}

// Aviso do teste que está na hora (cada um uma vez): 'umDia' (falta 1 dia) ou
// 'acabou'. Marca como dado. Sem teste, ou com plano pago, nada.
export function avisoDoTeste(s, agora = Date.now()) {
  const p = s?.plano;
  if (!p?.teste || NIVEIS_PAGOS.some((n) => p[n]?.ate > agora)) return null;
  p.avisos ||= {};
  if (agora >= p.teste.fim) {
    if (p.avisos.acabou) return null;
    p.avisos.acabou = agora;
    return 'acabou';
  }
  if (p.teste.fim - agora <= UM_DIA && !p.avisos.umDia) {
    p.avisos.umDia = agora;
    return 'umDia';
  }
  return null;
}

// O mesmo pros pagos: { nivel, qual: 'tresDias'|'acabou' }, uma vez por vencimento.
// Parceiro tem o Plus sem pagar: o vencimento do Plus não importa pra ele.
export function avisoDoPago(s, parceiro = false, agora = Date.now()) {
  const p = s?.plano;
  for (const nivel of NIVEIS_PAGOS) {
    const pago = p?.[nivel];
    if (!pago?.ate || (nivel === 'plus' && parceiro)) continue;
    const falta = pago.ate - agora;
    const qual = falta <= 0 ? 'acabou' : falta <= 3 * UM_DIA ? 'tresDias' : null;
    if (!qual || falta < -3 * UM_DIA || pago.avisou === qual) continue;
    pago.avisou = qual;
    return { nivel, qual };
  }
  return null;
}

// ---------- Textos (pt, en, es) ----------

const dataEm = (lang, fuso) => (h) => new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : lang === 'es' ? 'es-ES' : 'pt-BR', { timeZone: fuso, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(h);
const diasAte = (ate, agora) => Math.max(1, Math.ceil((ate - agora) / UM_DIA));

export const TEXTOS_PLANO = {
  pt: {
    desc: 'Plano do MuseCall neste servidor: Grátis ou Plus, e o teste de 7 dias do Plus',
    status: (pl, data, agora) => ({
      pro: `Plano: **Pro**, até ${data(pl.ate)}.`,
      parceiro: 'Plano: **Plus** (servidor parceiro do MuseCall).',
      plus: `Plano: **Plus**, até ${data(pl.ate)}.`,
      teste: `Plano: **Plus em teste**, até ${data(pl.ate)} (falta${diasAte(pl.ate, agora) > 1 ? 'm' : ''} ${diasAte(pl.ate, agora)} dia${diasAte(pl.ate, agora) > 1 ? 's' : ''}).`,
      gratis: 'Plano: **Grátis**. Bot na call, uma voz diferente por Muse, transcrição e fila de fala. Aqui o bot só entra na call e fala: nenhum comando funciona.',
    })[pl.tipo],
    oQuePlus: '**Plus** (R$ 29,90/mês por servidor): IA moderadora (os comandos da IA principal), Guardião da call, ata, organização, eventos, sorteios e backup, com as vozes básicas. O bot entra como administrador.',
    oQuePro: (vende) => '**Pro** (R$ 59,90/mês por servidor): tudo do Plus e voz natural por Muse (**3 h de fala por mês** por servidor; depois, voz básica até o mês virar).' + (vende ? '' : ' Em breve.'),
    podeTestar: 'Dá pra testar o Plus por **7 dias grátis**: aperte **Pedir teste grátis**, e a equipe do MuseCall libera.',
    testeUsado: 'O teste de 7 dias deste servidor já foi usado.',
    assinar: 'A assinatura pelo Mercado Pago (Pix ou cartão) chega em breve.',
    assinarJa: 'Pra assinar: botão **Planos** no #muse-painel (ou /musecall-plano), escolha o plano e pague no Mercado Pago, por Pix ou cartão. Ele liga sozinho assim que o pagamento cai. São 30 dias por vez, sem cobrança automática: eu aviso antes de vencer.',
    trocaPro: 'Se passar pro Pro, os dias de Plus que sobram não se perdem: voltam a valer depois dele.',
    btAssinar: (n, preco) => `Assinar o ${n} (R$ ${preco.toFixed(2).replace('.', ',')})`, btRenovar: (n, preco) => `Renovar o ${n} por 30 dias (R$ ${preco.toFixed(2).replace('.', ',')})`, btPagar: 'Abrir o Mercado Pago',
    linkPronto: (n) => `Pague o **${n}** por aqui (o link vale por 3 dias, só pra este servidor). Ele liga sozinho.`, linkErro: 'O Mercado Pago não respondeu agora. Tente de novo daqui a pouco.',
    usoVoz: (min, horas) => `Voz natural este mês: ${min} min de ${horas} h.`,
    pagoCaiu: (n, data) => `✅ Pagamento recebido: **${n}** até ${data}. Obrigado!`,
    pagoDevolvido: (n) => `O pagamento do ${n} foi devolvido, e os 30 dias dele saíram do plano.`,
    pagoTresDias: (n, data) => `⏳ O ${n} deste servidor vence em ${data}. Pra renovar: /musecall-plano. Os 30 dias novos somam no fim.`,
    pagoAcabou: (n, sobrou) => `⌛ O ${n} venceu e o servidor ${sobrou ? 'segue no **Plus**' : 'voltou pro Grátis'}. Pra ligar de novo: /musecall-plano.`,
    vozAcabou: (horas) => `🔈 As ${horas} h de voz natural deste mês acabaram. Os Muses seguem na voz básica até o mês virar.`,
    bloqueado: '🔒 **O MuseCall Plus está bloqueado neste servidor.** Nenhum comando nem botão dele funciona até o plano ser liberado.\n\nPra ligar: clique em **Assinar** e pague por Pix ou cartão. Assim que o pagamento cai, ele liga sozinho. São 30 dias por vez, sem cobrança automática.',
    vaiPlus: 'O Muse principal, os comandos e o Guardião são de outro bot, o **MuseCall Plus**. Este aqui, o MuseCall Free, só entra na call e fala.', btPlus: 'Conhecer o MuseCall Plus',
    darAdm: '🔑 **Falta um passo:** no Plus o bot entra como administrador, pra cuidar de todos os canais. Abra o link e autorize, sem tirar o bot:', btAdm: 'Dar administrador ao bot',
    btTeste: 'Pedir teste grátis',
    principalGratis: '💎 O Muse principal é do plano **Plus**, e este servidor está no Grátis (só a call). Pra conversar agora, use 🎙️ **Chamar Muse padrão**.',
    testeEntrada: '🎁 Este servidor pode testar o **Plus por 7 dias grátis**: todos os comandos da IA principal, o Guardião, a ata e o backup. Clique no botão pra pedir: a equipe do MuseCall libera e eu aviso aqui. Sem o teste, ele fica no Grátis: bot na call, vozes, transcrição e fila. O botão também está em /musecall-plano.',
    testeComecou: (data) => `✅ Teste do Plus liberado: vale até ${data}. A IA principal já usa os comandos de moderação, e o Guardião pode ser ligado com /musecall-guardiao.`,
    avisoUmDia: (data) => `⏳ O teste do Plus deste servidor acaba amanhã (${data}). Depois, a IA moderadora, o Guardião e a ata param; o resto continua no Grátis.`,
    avisoAcabou: '⌛ O teste do Plus acabou e o servidor voltou pro Grátis: bot na call, vozes, transcrição e fila continuam. A IA moderadora, o Guardião e a ata pararam. Pra ter acesso completo aos comandos, precisa assinar o Plus (R$ 29,90/mês por servidor).',
  },
  en: {
    desc: 'MuseCall plan on this server: Free or Plus, and the 7-day Plus trial',
    status: (pl, data, agora) => ({
      pro: `Plan: **Pro**, until ${data(pl.ate)}.`,
      parceiro: 'Plan: **Plus** (MuseCall partner server).',
      plus: `Plan: **Plus**, until ${data(pl.ate)}.`,
      teste: `Plan: **Plus trial**, until ${data(pl.ate)} (${diasAte(pl.ate, agora)} day${diasAte(pl.ate, agora) > 1 ? 's' : ''} left).`,
      gratis: 'Plan: **Free**. Bot in the call, a different voice per Muse, transcription and speaking queue. Here the bot only joins the call and talks: no command works.',
    })[pl.tipo],
    oQuePlus: '**Plus** (R$ 29.90/month per server): moderator AI (the main AI’s commands), call Guardian, minutes, organization, events, giveaways and backup, with the basic voices. The bot joins as administrator.',
    oQuePro: (vende) => '**Pro** (R$ 59.90/month per server): everything in Plus and a natural voice per Muse (**3 h of speech a month** per server; after that, basic voice until the month turns).' + (vende ? '' : ' Coming soon.'),
    podeTestar: 'You can try Plus **free for 7 days**: press **Ask for a free trial**, and the MuseCall team turns it on.',
    testeUsado: 'This server already used its 7-day trial.',
    assinar: 'Subscribing through Mercado Pago (Pix or card) is coming soon.',
    assinarJa: 'To subscribe: the **Plans** button in #muse-panel (or /musecall-plano), pick the plan and pay on Mercado Pago, by Pix or card. It turns on by itself once the payment lands. It’s 30 days at a time, with no automatic charge: I’ll remind you before it ends.',
    trocaPro: 'If you move to Pro, your remaining Plus days aren’t lost: they count again after it.',
    btAssinar: (n, preco) => `Get ${n} (R$ ${preco.toFixed(2)})`, btRenovar: (n, preco) => `Renew ${n} for 30 days (R$ ${preco.toFixed(2)})`, btPagar: 'Open Mercado Pago',
    linkPronto: (n) => `Pay for **${n}** here (the link is valid for 3 days, only for this server). It turns on by itself.`, linkErro: 'Mercado Pago didn’t respond just now. Try again in a moment.',
    usoVoz: (min, horas) => `Natural voice this month: ${min} min of ${horas} h.`,
    pagoCaiu: (n, data) => `✅ Payment received: **${n}** until ${data}. Thank you!`,
    pagoDevolvido: (n) => `The ${n} payment was refunded, so its 30 days were removed from the plan.`,
    pagoTresDias: (n, data) => `⏳ This server’s ${n} ends on ${data}. To renew: /musecall-plano. The new 30 days are added at the end.`,
    pagoAcabou: (n, sobrou) => `⌛ ${n} has ended and the server is ${sobrou ? 'still on **Plus**' : 'back on Free'}. To turn it on again: /musecall-plano.`,
    vozAcabou: (horas) => `🔈 This month’s ${horas} h of natural voice are used up. The Muses keep talking in the basic voice until the month turns.`,
    bloqueado: '🔒 **MuseCall Plus is locked on this server.** None of its commands or buttons work until the plan is on.\n\nTo turn it on: press **Get Plus** and pay by Pix or card. Once the payment lands, it turns on by itself. It’s 30 days at a time, with no automatic charge.',
    vaiPlus: 'The main Muse, the commands and the Guardian belong to another bot, **MuseCall Plus**. This one, MuseCall Free, only joins the call and talks.', btPlus: 'See MuseCall Plus',
    darAdm: '🔑 **One step left:** on Plus the bot joins as administrator, to look after every channel. Open the link and authorize, without removing the bot:', btAdm: 'Make the bot administrator',
    btTeste: 'Ask for a free trial',
    principalGratis: '💎 The main Muse is on the **Plus** plan, and this server is on Free (just the call). To talk now, use the button that brings your **regular Muse**.',
    testeEntrada: '🎁 This server can try **Plus free for 7 days**: every main AI command, the Guardian, minutes and backup. Press the button to ask: the MuseCall team turns it on and I’ll tell you here. Without the trial, the server stays on Free: bot in the call, voices, transcription and queue. The button is also in /musecall-plano.',
    testeComecou: (data) => `✅ Plus trial is on: it lasts until ${data}. The main AI can now use the moderation commands, and the Guardian can be turned on with /musecall-guardiao.`,
    avisoUmDia: (data) => `⏳ This server’s Plus trial ends tomorrow (${data}). After that, the moderator AI, the Guardian and the minutes stop; the rest stays on Free.`,
    avisoAcabou: '⌛ The Plus trial ended and the server is back on Free: bot in the call, voices, transcription and queue keep working. The moderator AI, the Guardian and the minutes stopped. Plus access to the commands needs the Plus subscription (R$ 29.90/month per server).',
  },
  es: {
    desc: 'Plan de MuseCall en este servidor: Gratis o Plus, y la prueba de 7 días del Plus',
    status: (pl, data, agora) => ({
      pro: `Plan: **Pro**, hasta ${data(pl.ate)}.`,
      parceiro: 'Plan: **Plus** (servidor socio de MuseCall).',
      plus: `Plan: **Plus**, hasta ${data(pl.ate)}.`,
      teste: `Plan: **Plus en prueba**, hasta ${data(pl.ate)} (falta${diasAte(pl.ate, agora) > 1 ? 'n' : ''} ${diasAte(pl.ate, agora)} día${diasAte(pl.ate, agora) > 1 ? 's' : ''}).`,
      gratis: 'Plan: **Gratis**. Bot en la llamada, una voz distinta por Muse, transcripción y cola de habla. Aquí el bot solo entra en la llamada y habla: ningún comando funciona.',
    })[pl.tipo],
    oQuePlus: '**Plus** (R$ 29,90/mes por servidor): IA moderadora (los comandos de la IA principal), Guardián de la llamada, acta, organización, eventos, sorteos y respaldo, con las voces básicas. El bot entra como administrador.',
    oQuePro: (vende) => '**Pro** (R$ 59,90/mes por servidor): todo lo del Plus y voz natural por Muse (**3 h de habla al mes** por servidor; después, voz básica hasta que cambie el mes).' + (vende ? '' : ' Muy pronto.'),
    podeTestar: 'Puedes probar el Plus **7 días gratis**: pulsa **Pedir prueba gratis**, y el equipo de MuseCall la activa.',
    testeUsado: 'La prueba de 7 días de este servidor ya se usó.',
    assinar: 'La suscripción por Mercado Pago (Pix o tarjeta) llega pronto.',
    assinarJa: 'Para suscribirte: botón **Planes** en #muse-panel (o /musecall-plano), elige el plan y paga en Mercado Pago, por Pix o tarjeta. Se enciende solo cuando entra el pago. Son 30 días cada vez, sin cobro automático: aviso antes de que venza.',
    trocaPro: 'Si pasas al Pro, los días de Plus que quedan no se pierden: vuelven a valer después.',
    btAssinar: (n, preco) => `Suscribir el ${n} (R$ ${preco.toFixed(2).replace('.', ',')})`, btRenovar: (n, preco) => `Renovar el ${n} 30 días (R$ ${preco.toFixed(2).replace('.', ',')})`, btPagar: 'Abrir Mercado Pago',
    linkPronto: (n) => `Paga el **${n}** aquí (el enlace vale 3 días, solo para este servidor). Se enciende solo.`, linkErro: 'Mercado Pago no respondió ahora. Inténtalo en un momento.',
    usoVoz: (min, horas) => `Voz natural este mes: ${min} min de ${horas} h.`,
    pagoCaiu: (n, data) => `✅ Pago recibido: **${n}** hasta ${data}. ¡Gracias!`,
    pagoDevolvido: (n) => `El pago del ${n} fue devuelto, y sus 30 días salieron del plan.`,
    pagoTresDias: (n, data) => `⏳ El ${n} de este servidor vence el ${data}. Para renovar: /musecall-plano. Los 30 días nuevos se suman al final.`,
    pagoAcabou: (n, sobrou) => `⌛ El ${n} venció y el servidor ${sobrou ? 'sigue en el **Plus**' : 'volvió al Gratis'}. Para encenderlo de nuevo: /musecall-plano.`,
    vozAcabou: (horas) => `🔈 Se acabaron las ${horas} h de voz natural de este mes. Los Muses siguen con la voz básica hasta que cambie el mes.`,
    bloqueado: '🔒 **MuseCall Plus está bloqueado en este servidor.** Ninguno de sus comandos ni botones funciona hasta que el plan esté activo.\n\nPara encenderlo: pulsa **Suscribirse** y paga por Pix o tarjeta. Cuando llega el pago, se enciende solo. Son 30 días por vez, sin cobro automático.',
    vaiPlus: 'El Muse principal, los comandos y el Guardián son de otro bot, **MuseCall Plus**. Este, MuseCall Free, solo entra en la llamada y habla.', btPlus: 'Conocer MuseCall Plus',
    darAdm: '🔑 **Falta un paso:** en el Plus el bot entra como administrador, para cuidar todos los canales. Abre el enlace y autoriza, sin sacar el bot:', btAdm: 'Dar administrador al bot',
    btTeste: 'Pedir prueba gratis',
    principalGratis: '💎 El Muse principal es del plan **Plus**, y este servidor está en el Gratis (solo la llamada). Para conversar ahora, usa 🎙️ **Traer Muse normal**.',
    testeEntrada: '🎁 Este servidor puede probar el **Plus 7 días gratis**: todos los comandos de la IA principal, el Guardián, el acta y el respaldo. Pulsa el botón para pedirla: el equipo de MuseCall la activa y te aviso aquí. Sin la prueba, queda en el Gratis: bot en la llamada, voces, transcripción y cola. El botón también está en /musecall-plano.',
    testeComecou: (data) => `✅ Prueba del Plus activada: vale hasta ${data}. La IA principal ya usa los comandos de moderación, y el Guardián se puede encender con /musecall-guardiao.`,
    avisoUmDia: (data) => `⏳ La prueba del Plus de este servidor termina mañana (${data}). Después, la IA moderadora, el Guardián y el acta paran; lo demás sigue en el Gratis.`,
    avisoAcabou: '⌛ Terminó la prueba del Plus y el servidor volvió al Gratis: bot en la llamada, voces, transcripción y cola siguen. La IA moderadora, el Guardián y el acta pararon. Para tener acceso completo a los comandos, hay que suscribirse al Plus (R$ 29,90/mes por servidor).',
  },
};

export const tp = (lang) => TEXTOS_PLANO[lang] || TEXTOS_PLANO.pt;

// O texto do /musecall-plano (e do /plano da IA): o plano, o que tem nos pagos e
// o que dá pra fazer agora.
// vende: { plus, pro }, quais já dá pra assinar.
export function textoPlano(pl, lang, fuso, agora = Date.now(), vende = {}) {
  const t = tp(lang);
  const linhas = [t.status(pl, dataEm(lang, fuso), agora)], assinar = vende.plus ? t.assinarJa : t.assinar;
  if (pl.tipo === 'gratis') {
    linhas.push(t.oQuePlus, ...(vende.pro ? [t.oQuePro(true)] : []));
    linhas.push(pl.testeUsado ? t.testeUsado + ' ' + assinar : t.podeTestar);
  } else if (pl.tipo === 'teste') {
    linhas.push(...(vende.pro ? [t.oQuePro(true)] : []), assinar);
  } else if (pl.tipo !== 'pro') {
    if (vende.pro) linhas.push(t.oQuePro(true));
    if (vende.pro && pl.tipo === 'plus') linhas.push(t.trocaPro);
  }
  return linhas.join('\n');
}

export const dataDoPlano = (lang, fuso, h) => dataEm(lang, fuso)(h);
