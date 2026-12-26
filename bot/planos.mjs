// Planos do MuseCall, por servidor: Grátis e Full (R$ 59,90/mês). Servidor novo
// já entra com 7 dias de teste do Full, uma vez por servidor. Servidor parceiro (PARCEIROS no .env,
// ids separados por vírgula, ou marcado no painel) tem o Full sem pagar.
// O pagamento (pagamento.mjs) preenche plano.pago.ate sozinho: 30 dias por vez.
//
// Grátis: o bot na call, as vozes, a transcrição, a fila e o que qualquer IA usa
// (/ajuda, /canais, /voz, /plano). Full: a IA moderadora (os outros comandos da
// IA principal: organização, eventos, sorteios, backup…), o Guardião e a ata.
// As vozes naturais (Fish) são só do Full pago: nem teste nem parceiro.

export const TESTE = 7 * 24 * 3600 * 1000;
export const UM_DIA = 24 * 3600 * 1000;

export const lerParceiros = (texto) => new Set(String(texto || '').split(/[\s,;]+/).filter((x) => /^\d{5,25}$/.test(x)));

// s: servidores[id]. Devolve { tipo: 'parceiro'|'pago'|'teste'|'gratis', ate?, testeUsado? }.
export function planoDe(s, gid, parceiros, agora = Date.now()) {
  const p = s?.plano || {};
  if (parceiros.has(gid) || p.parceiro) return { tipo: 'parceiro' }; // pelo .env ou pelo painel
  if (p.pago?.ate > agora) return { tipo: 'pago', ate: p.pago.ate };
  if (p.teste?.fim > agora) return { tipo: 'teste', ate: p.teste.fim };
  return { tipo: 'gratis', testeUsado: !!p.teste };
}

export const temFull = (pl) => pl.tipo !== 'gratis';
export const temVozNatural = (pl) => pl.tipo === 'pago';

// O teste vale uma vez por servidor. Devolve se começou.
export function comecarTeste(s, agora = Date.now()) {
  s.plano ||= {};
  if (s.plano.teste) return false;
  s.plano.teste = { inicio: agora, fim: agora + TESTE };
  return true;
}

// Aviso do teste que está na hora (cada um uma vez): 'umDia' (falta 1 dia) ou
// 'acabou'. Marca como dado. Sem teste, ou com o Full pago, nada.
export function avisoDoTeste(s, agora = Date.now()) {
  const p = s?.plano;
  if (!p?.teste || p.pago?.ate > agora) return null;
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

// O mesmo pro Full pago: 'tresDias' ou 'acabou', uma vez por vencimento.
export function avisoDoPago(s, agora = Date.now()) {
  const p = s?.plano;
  if (!p?.pago?.ate || p.parceiro) return null;
  const falta = p.pago.ate - agora;
  const qual = falta <= 0 ? 'acabou' : falta <= 3 * UM_DIA ? 'tresDias' : null;
  if (!qual || falta < -3 * UM_DIA || p.pago.avisou === qual) return null;
  p.pago.avisou = qual;
  return qual;
}

// ---------- Textos (pt, en, es) ----------

const dataEm = (lang, fuso) => (h) => new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : lang === 'es' ? 'es-ES' : 'pt-BR', { timeZone: fuso, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(h);
const diasAte = (ate, agora) => Math.max(1, Math.ceil((ate - agora) / UM_DIA));

export const TEXTOS_PLANO = {
  pt: {
    desc: 'Plano do MuseCall neste servidor: Grátis ou Full, e o teste de 7 dias do Full',
    status: (pl, data, agora) => ({
      parceiro: 'Plano: **Full** (servidor parceiro do MuseCall).',
      pago: `Plano: **Full**, até ${data(pl.ate)}.`,
      teste: `Plano: **Full em teste**, até ${data(pl.ate)} (falta${diasAte(pl.ate, agora) > 1 ? 'm' : ''} ${diasAte(pl.ate, agora)} dia${diasAte(pl.ate, agora) > 1 ? 's' : ''}). A voz natural não entra no teste.`,
      gratis: 'Plano: **Grátis**. Bot na call, uma voz diferente por Muse, transcrição e fila de fala.',
    })[pl.tipo],
    oQueFull: 'No **Full** (R$ 59,90/mês por servidor): IA moderadora (os comandos da IA principal), Guardião da call, ata, organização, eventos, sorteios, backup e voz natural por Muse (**3 h de fala por mês** por servidor; depois, voz básica até o mês virar).',
    podeTestar: 'Dá pra testar o Full por **7 dias grátis**, uma vez por servidor (a voz natural fica só pra assinatura).',
    testeUsado: 'O teste de 7 dias deste servidor já foi usado.',
    assinar: 'A assinatura pelo Mercado Pago (Pix ou cartão) chega em breve.',
    assinarJa: 'Pra assinar, aperte o botão. Pix ou cartão, e o Full liga sozinho assim que o pagamento cai. São 30 dias por vez, sem cobrança automática: eu aviso antes de vencer.',
    btAssinar: 'Assinar o Full (R$ 59,90)', btRenovar: 'Renovar por 30 dias (R$ 59,90)', btPagar: 'Abrir o Mercado Pago',
    linkPronto: 'Pague por aqui (vale por 3 dias, só pra este servidor). O Full liga sozinho.', linkErro: 'O Mercado Pago não respondeu agora. Tente de novo daqui a pouco.',
    usoVoz: (min, horas) => `Voz natural este mês: ${min} min de ${horas} h.`,
    pagoCaiu: (data) => `✅ Pagamento recebido: **Full** ligado até ${data}. Obrigado!`,
    pagoDevolvido: 'O pagamento do Full foi devolvido, e os 30 dias dele saíram do plano.',
    pagoTresDias: (data) => `⏳ O Full deste servidor vence em ${data}. Pra renovar: /musecall-plano. Os 30 dias novos somam no fim.`,
    pagoAcabou: '⌛ O Full venceu e o servidor voltou pro Grátis. Pra ligar de novo: /musecall-plano.',
    vozAcabou: (horas) => `🔈 As ${horas} h de voz natural deste mês acabaram. Os Muses seguem na voz básica até o mês virar.`,
    btTeste: 'Começar teste de 7 dias do Full',
    soDonoTeste: 'Só o dono do servidor começa o teste.',
    principalGratis: '💎 Este servidor está no plano Grátis: a IA principal conversa e lê, mas os comandos de moderação e o Guardião são do Full. Teste o Full 7 dias grátis com /musecall-plano.',
    testeEntrada: (data) => `🎁 Este servidor já está com **7 dias grátis do Full**, até ${data}: todos os comandos da IA principal, o Guardião, a ata e o backup. Depois disso, pra ter acesso completo aos comandos e à voz natural por Muse, precisa assinar (R$ 59,90/mês por servidor). Sem assinar, ele fica no Grátis: bot na call, vozes, transcrição e fila. Pra ver o prazo: /musecall-plano.`,
    testeComecou: (data) => `✅ Teste do Full começou: vale até ${data}. A IA principal já usa os comandos de moderação, e o Guardião pode ser ligado com /musecall-guardiao.`,
    avisoUmDia: (data) => `⏳ O teste do Full deste servidor acaba amanhã (${data}). Depois, a IA moderadora, o Guardião e a ata param; o resto continua no Grátis.`,
    avisoAcabou: '⌛ O teste do Full acabou e o servidor voltou pro Grátis: bot na call, vozes, transcrição e fila continuam. A IA moderadora, o Guardião e a ata pararam. Pra ter acesso completo aos comandos e à voz natural por Muse, precisa assinar o Full (R$ 59,90/mês por servidor).',
  },
  en: {
    desc: 'MuseCall plan on this server: Free or Full, and the 7-day Full trial',
    status: (pl, data, agora) => ({
      parceiro: 'Plan: **Full** (MuseCall partner server).',
      pago: `Plan: **Full**, until ${data(pl.ate)}.`,
      teste: `Plan: **Full trial**, until ${data(pl.ate)} (${diasAte(pl.ate, agora)} day${diasAte(pl.ate, agora) > 1 ? 's' : ''} left). The natural voice isn’t part of the trial.`,
      gratis: 'Plan: **Free**. Bot in the call, a different voice per Muse, transcription and speaking queue.',
    })[pl.tipo],
    oQueFull: '**Full** (R$ 59.90/month per server): moderator AI (the main AI’s commands), call Guardian, minutes, organization, events, giveaways, backup and a natural voice per Muse (**3 h of speech a month** per server; after that, basic voice until the month turns).',
    podeTestar: 'You can try Full **free for 7 days**, once per server (the natural voice is subscription-only).',
    testeUsado: 'This server already used its 7-day trial.',
    assinar: 'Subscribing through Mercado Pago (Pix or card) is coming soon.',
    assinarJa: 'To subscribe, press the button. Pix or card, and Full turns on by itself once the payment lands. It’s 30 days at a time, with no automatic charge: I’ll remind you before it ends.',
    btAssinar: 'Get Full (R$ 59.90)', btRenovar: 'Renew for 30 days (R$ 59.90)', btPagar: 'Open Mercado Pago',
    linkPronto: 'Pay here (valid for 3 days, only for this server). Full turns on by itself.', linkErro: 'Mercado Pago didn’t respond just now. Try again in a moment.',
    usoVoz: (min, horas) => `Natural voice this month: ${min} min of ${horas} h.`,
    pagoCaiu: (data) => `✅ Payment received: **Full** is on until ${data}. Thank you!`,
    pagoDevolvido: 'The Full payment was refunded, so its 30 days were removed from the plan.',
    pagoTresDias: (data) => `⏳ This server’s Full ends on ${data}. To renew: /musecall-plano. The new 30 days are added at the end.`,
    pagoAcabou: '⌛ Full has ended and the server is back on Free. To turn it on again: /musecall-plano.',
    vozAcabou: (horas) => `🔈 This month’s ${horas} h of natural voice are used up. The Muses keep talking in the basic voice until the month turns.`,
    btTeste: 'Start the 7-day Full trial',
    soDonoTeste: 'Only the server owner starts the trial.',
    principalGratis: '💎 This server is on the Free plan: the main AI talks and reads, but the moderation commands and the Guardian are Full. Try Full free for 7 days with /musecall-plano.',
    testeEntrada: (data) => `🎁 This server already has **7 free days of Full**, until ${data}: every main AI command, the Guardian, minutes and backup. After that, full access to the commands and to a natural voice per Muse needs a subscription (R$ 59.90/month per server). Without it, the server stays on Free: bot in the call, voices, transcription and queue. Check the date with /musecall-plano.`,
    testeComecou: (data) => `✅ Full trial started: it lasts until ${data}. The main AI can now use the moderation commands, and the Guardian can be turned on with /musecall-guardiao.`,
    avisoUmDia: (data) => `⏳ This server’s Full trial ends tomorrow (${data}). After that, the moderator AI, the Guardian and the minutes stop; the rest stays on Free.`,
    avisoAcabou: '⌛ The Full trial ended and the server is back on Free: bot in the call, voices, transcription and queue keep working. The moderator AI, the Guardian and the minutes stopped. Full access to the commands and to a natural voice per Muse needs the Full subscription (R$ 59.90/month per server).',
  },
  es: {
    desc: 'Plan de MuseCall en este servidor: Gratis o Full, y la prueba de 7 días del Full',
    status: (pl, data, agora) => ({
      parceiro: 'Plan: **Full** (servidor socio de MuseCall).',
      pago: `Plan: **Full**, hasta ${data(pl.ate)}.`,
      teste: `Plan: **Full en prueba**, hasta ${data(pl.ate)} (falta${diasAte(pl.ate, agora) > 1 ? 'n' : ''} ${diasAte(pl.ate, agora)} día${diasAte(pl.ate, agora) > 1 ? 's' : ''}). La voz natural no entra en la prueba.`,
      gratis: 'Plan: **Gratis**. Bot en la llamada, una voz distinta por Muse, transcripción y cola de habla.',
    })[pl.tipo],
    oQueFull: 'En el **Full** (R$ 59,90/mes por servidor): IA moderadora (los comandos de la IA principal), Guardián de la llamada, acta, organización, eventos, sorteos, respaldo y voz natural por Muse (**3 h de habla al mes** por servidor; después, voz básica hasta que cambie el mes).',
    podeTestar: 'Puedes probar el Full **7 días gratis**, una vez por servidor (la voz natural es solo de la suscripción).',
    testeUsado: 'La prueba de 7 días de este servidor ya se usó.',
    assinar: 'La suscripción por Mercado Pago (Pix o tarjeta) llega pronto.',
    assinarJa: 'Para suscribirte, pulsa el botón. Pix o tarjeta, y el Full se enciende solo cuando entra el pago. Son 30 días cada vez, sin cobro automático: aviso antes de que venza.',
    btAssinar: 'Suscribir el Full (R$ 59,90)', btRenovar: 'Renovar 30 días (R$ 59,90)', btPagar: 'Abrir Mercado Pago',
    linkPronto: 'Paga aquí (vale 3 días, solo para este servidor). El Full se enciende solo.', linkErro: 'Mercado Pago no respondió ahora. Inténtalo en un momento.',
    usoVoz: (min, horas) => `Voz natural este mes: ${min} min de ${horas} h.`,
    pagoCaiu: (data) => `✅ Pago recibido: **Full** encendido hasta ${data}. ¡Gracias!`,
    pagoDevolvido: 'El pago del Full fue devuelto, y sus 30 días salieron del plan.',
    pagoTresDias: (data) => `⏳ El Full de este servidor vence el ${data}. Para renovar: /musecall-plano. Los 30 días nuevos se suman al final.`,
    pagoAcabou: '⌛ El Full venció y el servidor volvió al Gratis. Para encenderlo de nuevo: /musecall-plano.',
    vozAcabou: (horas) => `🔈 Se acabaron las ${horas} h de voz natural de este mes. Los Muses siguen con la voz básica hasta que cambie el mes.`,
    btTeste: 'Empezar la prueba de 7 días del Full',
    soDonoTeste: 'Solo el dueño del servidor empieza la prueba.',
    principalGratis: '💎 Este servidor está en el plan Gratis: la IA principal conversa y lee, pero los comandos de moderación y el Guardián son del Full. Prueba el Full 7 días gratis con /musecall-plano.',
    testeEntrada: (data) => `🎁 Este servidor ya tiene **7 días gratis del Full**, hasta ${data}: todos los comandos de la IA principal, el Guardián, el acta y el respaldo. Después, para tener acceso completo a los comandos y a la voz natural por Muse, hay que suscribirse (R$ 59,90/mes por servidor). Sin suscripción, queda en el Gratis: bot en la llamada, voces, transcripción y cola. Para ver el plazo: /musecall-plano.`,
    testeComecou: (data) => `✅ Empezó la prueba del Full: vale hasta ${data}. La IA principal ya usa los comandos de moderación, y el Guardián se puede encender con /musecall-guardiao.`,
    avisoUmDia: (data) => `⏳ La prueba del Full de este servidor termina mañana (${data}). Después, la IA moderadora, el Guardián y el acta paran; lo demás sigue en el Gratis.`,
    avisoAcabou: '⌛ Terminó la prueba del Full y el servidor volvió al Gratis: bot en la llamada, voces, transcripción y cola siguen. La IA moderadora, el Guardián y el acta pararon. Para tener acceso completo a los comandos y a la voz natural por Muse, hay que suscribirse al Full (R$ 59,90/mes por servidor).',
  },
};

export const tp = (lang) => TEXTOS_PLANO[lang] || TEXTOS_PLANO.pt;

// O texto do /musecall-plano (e do /plano da IA): o plano, o que tem no Full e o
// que dá pra fazer agora.
// vende: o pagamento está ligado.
export function textoPlano(pl, lang, fuso, agora = Date.now(), vende = false) {
  const t = tp(lang);
  const linhas = [t.status(pl, dataEm(lang, fuso), agora)], assinar = vende ? t.assinarJa : t.assinar;
  if (pl.tipo === 'gratis') {
    linhas.push(t.oQueFull);
    linhas.push(pl.testeUsado ? t.testeUsado + ' ' + assinar : t.podeTestar);
  } else if (pl.tipo === 'teste') {
    linhas.push(assinar);
  }
  return linhas.join('\n');
}

export const dataDoPlano = (lang, fuso, h) => dataEm(lang, fuso)(h);
