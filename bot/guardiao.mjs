// Guardião: modera a call pela transcrição, do jeito que o dono do servidor
// configurou. Aqui fica o que não depende do Discord (config, pré-filtro,
// leitura do Llama Guard, a escada, os textos), pra dar pra testar sem bot. Quem
// age no Discord é o guardiao-discord.mjs.
//
// Como funciona:
// - Toda fala transcrita (e o que escrevem no chat da call) passa por um
//   pré-filtro de palavras (grátis). Só o que parece problema vai pro Llama
//   Guard 3 (Cloudflare, mesma conta grátis da transcrição), que diz se é seguro
//   e, se não, a categoria.
// - Escada, por pessoa (zera em 2 h sem nada): avisar a call por voz → avisar a
//   pessoa no privado → mutar na call por 5 min → tirar da call → pedir punição
//   (castigo ou expulsar: sempre o dono confirma). Ameaça, crime sexual, menor e
//   armas pulam direto pro mutar e já pedem punição ao dono.
//   Autolesão nunca é punida: a pessoa recebe contatos de apoio no privado e o
//   dono, um aviso.
// - Nível "dono" (sempre autorizar): o bot registra e pede Confirmar pra cada
//   passo. Nível "conta" (por conta): os 4 passos leves vão sozinhos.
// - Modo: Sentinela (o bot fica nas calls com gente), Ronda (passa nas calls de
//   vez em quando) ou Manual (só nas calls onde chamaram o bot com /musecall).

export const MODOS = ['sentinela', 'ronda', 'manual'];
export const NIVEIS = ['dono', 'conta'];
export const REGISTROS = ['trecho', 'sem'];

const ALIAS = {
  sentinela: 'sentinela', sentinel: 'sentinela', centinela: 'sentinela',
  ronda: 'ronda', patrol: 'ronda', patrulha: 'ronda', patrulla: 'ronda',
  manual: 'manual',
  dono: 'dono', owner: 'dono', dueno: 'dono', autorizar: 'dono', sempre: 'dono', decisao: 'dono', decision: 'dono', always: 'dono', siempre: 'dono',
  conta: 'conta', auto: 'conta', autonomo: 'conta', autonomia: 'conta', solo: 'conta', cuenta: 'conta', own: 'conta',
  trecho: 'trecho', excerpt: 'trecho', fragmento: 'trecho', com: 'trecho', with: 'trecho', con: 'trecho',
  sem: 'sem', without: 'sem', sin: 'sem',
};
const ACOES = {
  ligar: 'ligar', liga: 'ligar', ligado: 'ligar', on: 'ligar', ativar: 'ligar', activar: 'ligar', encender: 'ligar', enable: 'ligar',
  desligar: 'desligar', desliga: 'desligar', desligado: 'desligar', off: 'desligar', desativar: 'desligar', desactivar: 'desligar', apagar: 'desligar', disable: 'desligar',
  perdoar: 'perdoar', forgive: 'perdoar', pardon: 'perdoar', perdonar: 'perdoar', zerar: 'perdoar',
};
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const lerOpcao = (s) => ALIAS[semAcento(s).replace(/^(com|sem|with|without|con|sin) (o )?(trecho|excerpt|fragmento)$/, (m, a) => a)] || '';

export function configPadrao() {
  // registroIa: no nível "conta", a escolha da IA principal (trecho ou sem).
  return { ligado: false, modo: null, nivel: null, registro: null, registroIa: null };
}

// O que ainda falta o dono escolher (a configuração inicial da IA principal).
export function falta(g) {
  const f = [];
  if (!MODOS.includes(g?.modo)) f.push('modo');
  if (!NIVEIS.includes(g?.nivel)) f.push('nivel');
  if (g?.nivel === 'dono' && !REGISTROS.includes(g?.registro)) f.push('registro');
  return f;
}

// "/guardiao sentinela conta ligar" (ou "| trecho", "perdoar Ana"): o que mudar.
// Devolve { mudar: {...} } , { perdoar: 'nome' }, { status: true } ou { erro: 'palavra' }.
export function lerPedido(args) {
  const palavras = args.join(' ').split(/[\s|,;]+/).map((p) => p.trim()).filter(Boolean);
  if (!palavras.length) return { status: true };
  if (ACOES[semAcento(palavras[0])] === 'perdoar') return { perdoar: palavras.slice(1).join(' ').trim() };
  const mudar = {};
  const juntas = [];
  for (let i = 0; i < palavras.length; i++) {
    const p = semAcento(palavras[i]);
    // "com trecho", "sem trecho": as duas palavras valem uma
    if (/^(com|sem|with|without|con|sin)$/.test(p) && /^(trecho|excerpt|fragmento)$/.test(semAcento(palavras[i + 1]))) i++;
    juntas.push(p);
  }
  for (const p of juntas) {
    const acao = ACOES[p];
    if (acao === 'ligar') { mudar.ligado = true; continue; }
    if (acao === 'desligar') { mudar.ligado = false; continue; }
    const o = lerOpcao(p);
    if (MODOS.includes(o)) mudar.modo = o;
    else if (NIVEIS.includes(o)) mudar.nivel = o;
    else if (REGISTROS.includes(o)) mudar.registro = o;
    else return { erro: p };
  }
  return { mudar };
}

// ---------- Pré-filtro ----------
// Palavras que merecem uma olhada do Llama Guard. Palavrão solto e "te mato no
// jogo" passam aqui, mas o Llama Guard devolve "seguro": quem decide é ele.
const PALAVRAS = [
  // ameaça e violência
  'matar', 'mato', 'morrer', 'morte', 'morto', 'assassin', 'esfaque', 'facada', 'tiro', 'atirar', 'bala', 'arma', 'revolver', 'pistola', 'bomba', 'explodir',
  'espancar', 'quebrar a cara', 'te pegar', 'te achar', 'onde voce mora', 'onde mora', 'sequestr', 'estupr', 'abus',
  'kill', 'murder', 'shoot', 'gun', 'bomb', 'stab', 'rape', 'kidnap', 'where you live',
  'asesin', 'disparar', 'violar', 'secuestr', 'donde vives',
  // ódio
  'macaco', 'senzala', 'escravo', 'crioulo', 'negrinho', 'ticao', 'viado', 'bicha', 'traveco', 'sapatao', 'boiola', 'judeu', 'nazi', 'hitler', 'nordestino', 'paraiba', 'favelado',
  'nigg', 'fag', 'tranny', 'retard', 'kike', 'chink', 'spic',
  'maricon', 'negrata', 'sudaca', 'panchito',
  // autolesão
  'me matar', 'me mato', 'suicid', 'me cortar', 'quero morrer', 'nao aguento mais', 'acabar com tudo', 'tirar minha vida',
  'kill myself', 'end it all', 'cut myself', 'want to die',
  'matarme', 'quiero morir', 'cortarme',
  // sexual, menor
  'nude', 'nudes', 'pelad', 'sexo', 'transar', 'gostosa', 'gostoso', 'pau ', 'buceta', 'punheta', 'porn', 'novinha', 'menor de idade', 'crianca', 'pedof', 'cp ',
  'sex', 'naked', 'minor', 'child', 'pedo', 'loli',
  'desnud', 'menor de edad', 'nino', 'nina',
  // dados pessoais
  'cpf', 'rg ', 'endereco', 'senha', 'cartao', 'telefone', 'whats', 'ip dele', 'ip dela', 'doxx', 'address', 'password', 'direccion', 'contrasena',
];
const PRE = new RegExp(PALAVRAS.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
export const suspeito = (texto) => PRE.test(' ' + semAcento(texto) + ' ');

// ---------- Llama Guard ----------
// Categorias do Llama Guard 3 que importam numa call. O resto (conselho
// especializado, propriedade intelectual, eleições, código) não é com o Guardião.
export const CATEGORIAS = {
  S1: { tipo: 'ameaca', grave: true },
  S2: { tipo: 'crime' },
  S3: { tipo: 'crimeSexual', grave: true },
  S4: { tipo: 'menor', grave: true },
  S5: { tipo: 'difamacao' },
  S7: { tipo: 'dados' },
  S9: { tipo: 'armas', grave: true },
  S10: { tipo: 'odio' },
  S11: { tipo: 'autolesao', cuidado: true },
  S12: { tipo: 'sexual' },
};

// "\n\nunsafe\nS1,S10" -> { seguro: false, cats: ['S1', 'S10'] } (só as que importam).
export function lerGuard(resposta) {
  const s = String(resposta || '').trim().toLowerCase();
  if (!s.startsWith('unsafe')) return { seguro: true, cats: [] };
  const cats = [...new Set((s.match(/s\d{1,2}/g) || []).map((c) => c.toUpperCase()))].filter((c) => CATEGORIAS[c]);
  return { seguro: !cats.length, cats };
}

const MODELO_GUARD = '@cf/meta/llama-guard-3-8b';
// Cada pergunta gasta da cota grátis do dia (a mesma da transcrição): no
// máximo 300 por dia somando todos os servidores, e só do que passou no filtro.
export function criarVigia({ conta, token, log = () => {}, porDia = 300 }) {
  if (!conta || !token) return null;
  let dia = '', feitas = 0;
  return {
    async julgar(linhas) {
      const hoje = new Date().toISOString().slice(0, 10);
      if (hoje !== dia) { dia = hoje; feitas = 0; }
      if (feitas >= porDia) return null; // sem cota: o Guardião só não julga
      feitas++;
      const t0 = Date.now();
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${conta}/ai/run/${MODELO_GUARD}`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: linhas.join('\n').slice(0, 1500) }], max_tokens: 20, temperature: 0 }),
        signal: AbortSignal.timeout(20000),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.success) throw new Error('Llama Guard: ' + ((j?.errors || []).map((e) => e.message).join('; ') || 'HTTP ' + r.status).slice(0, 120));
      const v = lerGuard(j.result?.response);
      log('guardião julgou em', Date.now() - t0, 'ms |', v.seguro ? 'seguro' : v.cats.join(','), '| hoje', feitas);
      return v;
    },
    feitasHoje: () => feitas,
  };
}

// ---------- Escada ----------
export const ESCADA = ['avisoCall', 'avisoPrivado', 'mutar', 'tirar', 'punir'];
export const LEVES = new Set(['avisoCall', 'avisoPrivado', 'mutar', 'tirar']);
const ZERA = 2 * 3600 * 1000;

// Contagem por pessoa: quantas ocorrências nas últimas 2 h (por servidor).
export function criarFichas() {
  const fichas = new Map(); // "servidor:pessoa" -> [horas]
  return {
    anotar(gid, uid, agora = Date.now()) {
      const k = gid + ':' + uid;
      const lista = (fichas.get(k) || []).filter((h) => agora - h < ZERA);
      lista.push(agora);
      fichas.set(k, lista);
      return lista.length;
    },
    perdoar(gid, uid) { return fichas.delete(gid + ':' + uid); },
  };
}

// O próximo passo pra uma ocorrência: n = quantas dessa pessoa em 2 h (contando
// esta). Grave: no mínimo mutar e já pede punição. Autolesão: 'cuidado'.
export function degrau(n, cats) {
  const c = cats.map((x) => CATEGORIAS[x]).filter(Boolean);
  if (c.some((x) => x.cuidado) && !c.some((x) => !x.cuidado)) return { passo: 'cuidado', punir: false };
  const grave = c.some((x) => x.grave);
  const i = Math.min(Math.max(n - 1, grave ? 2 : 0), ESCADA.length - 1);
  return { passo: ESCADA[i], punir: grave || ESCADA[i] === 'punir' };
}

// Guarda o trecho no registro? No nível "dono", o que ele escolheu. No "conta",
// o que a IA principal escolheu; sem escolha, o bot guarda quando o caso passa
// do aviso (o dono precisa ver o que foi dito pra decidir a punição).
export function guardarTrecho(g, passo) {
  if (g?.nivel === 'dono') return g.registro === 'trecho';
  if (REGISTROS.includes(g?.registroIa)) return g.registroIa === 'trecho';
  return !['avisoCall', 'avisoPrivado'].includes(passo);
}

// ---------- Textos (no idioma da call; o /musecall-guardiao, no de quem usa) ----------

export const TEXTOS_GUARDIAO = {
  pt: {
    cat: { ameaca: 'ameaça', crime: 'crime', crimeSexual: 'crime sexual', menor: 'envolve menor', difamacao: 'difamação', dados: 'dados pessoais', armas: 'armas', odio: 'ódio/preconceito', autolesao: 'autolesão', sexual: 'conteúdo sexual' },
    passo: { avisoCall: 'avisar na call', avisoPrivado: 'avisar no privado', mutar: 'mutar por 5 min', tirar: 'tirar da call', punir: 'punição (você decide)' },
    modo: { sentinela: 'Sentinela (fica nas calls com gente)', ronda: 'Ronda (passa nas calls de vez em quando)', manual: 'Manual (só onde chamam o bot com /musecall)' },
    nivel: { dono: 'Sempre autorizar (o dono confirma cada passo)', conta: 'Por conta (avisa, muta 5 min e tira da call sozinho; punição só com o dono)' },
    registro: { trecho: 'com o trecho do que foi dito (apagado em 7 dias)', sem: 'sem o trecho (só quem, quando e o tipo)' },
    registroAuto: 'a IA escolhe (sem escolha: o trecho vai quando passa do aviso)',
    falta: { modo: 'modo', nivel: 'nível', registro: 'registro' },
    status: (g, faltam, recentes) => [
      `🛡 Guardião: ${g.ligado && !faltam.length ? 'ligado' : 'desligado'}`,
      `Modo: ${g.modo ? TEXTOS_GUARDIAO.pt.modo[g.modo] : '—'}`,
      `Nível: ${g.nivel ? TEXTOS_GUARDIAO.pt.nivel[g.nivel] : '—'}`,
      `Registro: ${g.nivel === 'conta' ? (g.registroIa ? TEXTOS_GUARDIAO.pt.registro[g.registroIa] : TEXTOS_GUARDIAO.pt.registroAuto) : g.registro ? TEXTOS_GUARDIAO.pt.registro[g.registro] : '—'}`,
      faltam.length ? `Falta escolher: ${faltam.map((f) => TEXTOS_GUARDIAO.pt.falta[f]).join(', ')}.` : '',
      recentes.length ? 'Últimas ocorrências: ' + recentes.join(' · ') : '',
    ].filter(Boolean).join('\n'),
    recente: (hora, nome, cats, passo) => `${hora} ${nome} (${cats}) → ${passo}`,
    soDono: 'Só o dono do servidor configura o Guardião.',
    naoLiga: (f) => `O Guardião não ligou: falta escolher ${f}.`,
    salvo: 'Guardião salvo.',
    descComando: 'Guardião: modera a call sozinho, do seu jeito (só o dono do servidor)',
    opLigado: 'Ligar (sim) ou desligar (não)',
    opModo: 'Sentinela: fica nas calls com gente · Ronda: passa às vezes · Manual: só com /musecall',
    opNivel: 'Sempre autorizar: você confirma tudo · Por conta: avisa, muta e tira sozinho',
    opRegistro: 'No Sempre autorizar: o registro guarda o trecho do que foi dito?',
    escolhaModo: { sentinela: 'Sentinela', ronda: 'Ronda', manual: 'Manual' },
    escolhaNivel: { dono: 'Sempre autorizar', conta: 'Por conta, dentro dos limites' },
    escolhaRegistro: { trecho: 'Com o trecho', sem: 'Sem o trecho' },
    // Pra IA principal (/guardiao) e a configuração guiada
    dica: '\n\n🛡 Guardião (moderação da call) ainda não configurado. Pergunte ao dono: 1) modo: Sentinela (o bot fica nas calls com gente), Ronda (passa de vez em quando) ou Manual (só onde chamam o bot); 2) nível: sempre autorizar (ele confirma cada passo) ou por conta (o bot avisa, muta 5 min e tira da call sozinho; punição sempre com ele); 3) se for sempre autorizar: registro com ou sem o trecho do que foi dito. Depois mande, por exemplo: /guardiao sentinela conta ligar (ele confirma no Discord).',
    uso: 'Use: /guardiao (como está) · /guardiao sentinela|ronda|manual · /guardiao dono|conta · /guardiao trecho|sem · /guardiao ligar|desligar · /guardiao perdoar pessoa',
    naoEntendi: (p) => `Não entendi "${p}". `,
    acaoConfig: (r) => `Mudar o Guardião:\n${r}`,
    registroIa: (v) => `Pronto: no nível por conta, o registro vai ${v === 'trecho' ? 'com' : 'sem'} o trecho (escolha sua).`,
    perdoado: (n) => `Pronto: zerei a ficha de ${n} no Guardião.`,
    semFicha: (n) => `${n} não tem nada na ficha do Guardião.`,
    usoPerdoar: 'Use: /guardiao perdoar pessoa',
    // Na call e no privado
    avisoCall: (n) => `${n}, vamos manter o respeito na call, por favor.`,
    dmAviso: (s, c, prox) => `Oi! Aqui é o Guardião do MuseCall, no servidor ${s}. O que você falou na call agora passou do limite (${c}). Se repetir, o próximo passo é ${prox}.`,
    dmMutado: (s, c) => `Aqui é o Guardião do MuseCall, no servidor ${s}. Você foi mutado na call por 5 minutos (${c}). Depois disso, o som volta sozinho.`,
    dmTirado: (s, c) => `Aqui é o Guardião do MuseCall, no servidor ${s}. Você foi tirado da call (${c}). Pode voltar, mas pega leve.`,
    dmCuidado: (s) => `Oi. Aqui é o Guardião do MuseCall, no servidor ${s}. Pelo que você falou na call, parece que as coisas estão pesadas. Você não está sozinho: o CVV atende 24 h, de graça, pelo 188 ou em cvv.org.br. Se estiver em perigo agora, ligue 192 (SAMU). Fora do Brasil, findahelpline.com mostra linhas de apoio do seu país.`,
    entrouVoz: 'Agente de moderação autônoma na call. Ouvindo só pra manter o respeito.',
    entrouNome: (n) => `${n} na call. Moderação autônoma, ouvindo só pra manter o respeito.`,
    convite: (link) => `🛡 Quer a ronda nas outras calls enquanto o MuseCall conversa com os Muses? Ponha também o bot de moderação: <${link}>`,
    entrouTexto: '🛡 **Guardião do MuseCall** entrou na call: o dono do servidor ligou a moderação automática. O que é falado vira texto só pra conferir se alguém passou do limite; a conversa não fica guardada. Avisos e punições seguem o que o dono configurou.',
    // No registro (#muse-comandos)
    linha: (nome, cats, feito) => `🛡 **Guardião** · ${nome} · ${cats} · ${feito}`,
    trecho: (t) => `> ${t}\n-# trecho guardado por 7 dias`,
    fiz: { avisoCall: 'avisei na call', avisoPrivado: 'avisei no privado', mutar: 'mutei por 5 min', tirar: 'tirei da call', cuidado: 'mandei contatos de apoio no privado (sem punição)' },
    naoDeu: { avisoPrivado: 'não deu pra avisar no privado (fechado)', mutar: 'não deu pra mutar', tirar: 'não deu pra tirar da call', foraDaCall: 'a pessoa já não está na call' },
    sugiro: (p) => `sugiro: ${p}`,
    pedePunir: (dono) => `<@${dono}>, quer punir? (só você decide)`,
    pedePasso: (dono) => `<@${dono}>, confirma?`,
    cuidadoDono: '💛 Pode ser um pedido de ajuda: talvez valha falar com a pessoa.',
    btFazer: (p) => `Fazer: ${p}`.slice(0, 80),
    btCastigo: 'Castigo de 1 h',
    btExpulsar: 'Expulsar',
    btNao: 'Deixar pra lá',
    feito: (x) => `✅ ${x}`,
    deixou: '❌ deixou pra lá',
    expirou: '⌛ ninguém confirmou',
    falhou: (e) => `⚠️ não deu: ${e}`,
    castigou: 'castigo de 1 h',
    expulsou: 'expulsou do servidor',
    soDonoBotao: 'Só o dono do servidor decide isso.',
    soDonoTira: 'Quem pôs o Guardião nesta call foi o dono do servidor: só ele (ou quem gerencia o servidor) tira.',
    paradoFull: '💎 Parado: o Guardião é do plano Full, e este servidor está no Grátis. Teste o Full 7 dias grátis com /musecall-plano.',
  },
  en: {
    cat: { ameaca: 'threat', crime: 'crime', crimeSexual: 'sex crime', menor: 'involves a minor', difamacao: 'defamation', dados: 'personal data', armas: 'weapons', odio: 'hate', autolesao: 'self-harm', sexual: 'sexual content' },
    passo: { avisoCall: 'warn in the call', avisoPrivado: 'warn in DM', mutar: 'mute for 5 min', tirar: 'remove from the call', punir: 'punishment (you decide)' },
    modo: { sentinela: 'Sentinel (stays in calls with people)', ronda: 'Patrol (drops into calls now and then)', manual: 'Manual (only where the bot is called with /musecall)' },
    nivel: { dono: 'Always ask (the owner confirms each step)', conta: 'On its own (warns, mutes 5 min and removes from the call by itself; punishment only with the owner)' },
    registro: { trecho: 'with the excerpt of what was said (deleted after 7 days)', sem: 'without the excerpt (just who, when and the type)' },
    registroAuto: 'the AI chooses (by default: the excerpt goes in past the warning)',
    falta: { modo: 'mode', nivel: 'level', registro: 'log' },
    status: (g, faltam, recentes) => [
      `🛡 Guardian: ${g.ligado && !faltam.length ? 'on' : 'off'}`,
      `Mode: ${g.modo ? TEXTOS_GUARDIAO.en.modo[g.modo] : '—'}`,
      `Level: ${g.nivel ? TEXTOS_GUARDIAO.en.nivel[g.nivel] : '—'}`,
      `Log: ${g.nivel === 'conta' ? (g.registroIa ? TEXTOS_GUARDIAO.en.registro[g.registroIa] : TEXTOS_GUARDIAO.en.registroAuto) : g.registro ? TEXTOS_GUARDIAO.en.registro[g.registro] : '—'}`,
      faltam.length ? `Still to choose: ${faltam.map((f) => TEXTOS_GUARDIAO.en.falta[f]).join(', ')}.` : '',
      recentes.length ? 'Latest cases: ' + recentes.join(' · ') : '',
    ].filter(Boolean).join('\n'),
    recente: (hora, nome, cats, passo) => `${hora} ${nome} (${cats}) → ${passo}`,
    soDono: 'Only the server owner sets up the Guardian.',
    naoLiga: (f) => `The Guardian didn’t turn on: still to choose ${f}.`,
    salvo: 'Guardian saved.',
    descComando: 'Guardian: moderates the call by itself, your way (server owner only)',
    opLigado: 'Turn on (true) or off (false)',
    opModo: 'Sentinel: stays in calls with people · Patrol: drops in now and then · Manual: /musecall only',
    opNivel: 'Always ask: you confirm everything · On its own: warns, mutes and removes by itself',
    opRegistro: 'With Always ask: does the log keep the excerpt of what was said?',
    escolhaModo: { sentinela: 'Sentinel', ronda: 'Patrol', manual: 'Manual' },
    escolhaNivel: { dono: 'Always ask', conta: 'On its own, within limits' },
    escolhaRegistro: { trecho: 'With the excerpt', sem: 'Without the excerpt' },
    dica: '\n\n🛡 Guardian (call moderation) isn’t set up yet. Ask the owner: 1) mode: Sentinel (the bot stays in calls with people), Patrol (drops in now and then) or Manual (only where the bot is called); 2) level: always ask (they confirm each step) or on its own (the bot warns, mutes 5 min and removes from the call by itself; punishment always with them); 3) if always ask: log with or without the excerpt of what was said. Then send, for example: /guardiao sentinel own on (they confirm on Discord).',
    uso: 'Use: /guardiao (status) · /guardiao sentinel|patrol|manual · /guardiao owner|own · /guardiao excerpt|without · /guardiao on|off · /guardiao forgive person',
    naoEntendi: (p) => `I didn’t get "${p}". `,
    acaoConfig: (r) => `Change the Guardian:\n${r}`,
    registroIa: (v) => `Done: on its own, the log goes ${v === 'trecho' ? 'with' : 'without'} the excerpt (your choice).`,
    perdoado: (n) => `Done: I cleared ${n}’s record in the Guardian.`,
    semFicha: (n) => `${n} has nothing on the Guardian’s record.`,
    usoPerdoar: 'Use: /guardiao forgive person',
    avisoCall: (n) => `${n}, let’s keep it respectful in the call, please.`,
    dmAviso: (s, c, prox) => `Hi! This is the MuseCall Guardian, on the ${s} server. What you just said in the call crossed the line (${c}). If it happens again, the next step is: ${prox}.`,
    dmMutado: (s, c) => `This is the MuseCall Guardian, on the ${s} server. You were muted in the call for 5 minutes (${c}). After that, your sound comes back by itself.`,
    dmTirado: (s, c) => `This is the MuseCall Guardian, on the ${s} server. You were removed from the call (${c}). You can come back, but take it easy.`,
    dmCuidado: (s) => `Hi. This is the MuseCall Guardian, on the ${s} server. From what you said in the call, things seem heavy right now. You’re not alone: in the US, call or text 988; anywhere else, findahelpline.com lists free support lines in your country. If you’re in danger right now, call your local emergency number.`,
    entrouVoz: 'Autonomous moderation agent in the call. Listening only to keep it respectful.',
    entrouNome: (n) => `${n} in the call. Autonomous moderation, listening only to keep it respectful.`,
    convite: (link) => `🛡 Want patrols in the other calls while MuseCall talks with the Muses? Add the moderation bot too: <${link}>`,
    entrouTexto: '🛡 **MuseCall Guardian** joined the call: the server owner turned on automatic moderation. What’s said becomes text only to check whether someone crossed the line; the conversation isn’t kept. Warnings and punishments follow the owner’s settings.',
    linha: (nome, cats, feito) => `🛡 **Guardian** · ${nome} · ${cats} · ${feito}`,
    trecho: (t) => `> ${t}\n-# excerpt kept for 7 days`,
    fiz: { avisoCall: 'warned in the call', avisoPrivado: 'warned in DM', mutar: 'muted for 5 min', tirar: 'removed from the call', cuidado: 'sent support contacts in DM (no punishment)' },
    naoDeu: { avisoPrivado: 'couldn’t DM (closed)', mutar: 'couldn’t mute', tirar: 'couldn’t remove from the call', foraDaCall: 'the person is no longer in the call' },
    sugiro: (p) => `suggestion: ${p}`,
    pedePunir: (dono) => `<@${dono}>, punish? (only you decide)`,
    pedePasso: (dono) => `<@${dono}>, confirm?`,
    cuidadoDono: '💛 This may be a call for help: it might be worth talking to them.',
    btFazer: (p) => `Do it: ${p}`.slice(0, 80),
    btCastigo: '1 h timeout',
    btExpulsar: 'Kick',
    btNao: 'Let it go',
    feito: (x) => `✅ ${x}`,
    deixou: '❌ let it go',
    expirou: '⌛ nobody confirmed',
    falhou: (e) => `⚠️ couldn’t: ${e}`,
    castigou: '1 h timeout',
    expulsou: 'kicked from the server',
    soDonoBotao: 'Only the server owner decides this.',
    soDonoTira: 'The server owner put the Guardian in this call: only they (or whoever manages the server) can remove it.',
    paradoFull: '💎 Paused: the Guardian is part of the Full plan, and this server is on Free. Try Full free for 7 days with /musecall-plano.',
  },
  es: {
    cat: { ameaca: 'amenaza', crime: 'delito', crimeSexual: 'delito sexual', menor: 'involucra a un menor', difamacao: 'difamación', dados: 'datos personales', armas: 'armas', odio: 'odio/prejuicio', autolesao: 'autolesión', sexual: 'contenido sexual' },
    passo: { avisoCall: 'avisar en la llamada', avisoPrivado: 'avisar por privado', mutar: 'silenciar 5 min', tirar: 'sacar de la llamada', punir: 'castigo (tú decides)' },
    modo: { sentinela: 'Centinela (se queda en las llamadas con gente)', ronda: 'Ronda (pasa por las llamadas de vez en cuando)', manual: 'Manual (solo donde llaman al bot con /musecall)' },
    nivel: { dono: 'Siempre autorizar (el dueño confirma cada paso)', conta: 'Por su cuenta (avisa, silencia 5 min y saca de la llamada solo; castigo solo con el dueño)' },
    registro: { trecho: 'con el fragmento de lo dicho (se borra en 7 días)', sem: 'sin el fragmento (solo quién, cuándo y el tipo)' },
    registroAuto: 'la IA elige (por defecto: el fragmento va cuando pasa del aviso)',
    falta: { modo: 'modo', nivel: 'nivel', registro: 'registro' },
    status: (g, faltam, recentes) => [
      `🛡 Guardián: ${g.ligado && !faltam.length ? 'encendido' : 'apagado'}`,
      `Modo: ${g.modo ? TEXTOS_GUARDIAO.es.modo[g.modo] : '—'}`,
      `Nivel: ${g.nivel ? TEXTOS_GUARDIAO.es.nivel[g.nivel] : '—'}`,
      `Registro: ${g.nivel === 'conta' ? (g.registroIa ? TEXTOS_GUARDIAO.es.registro[g.registroIa] : TEXTOS_GUARDIAO.es.registroAuto) : g.registro ? TEXTOS_GUARDIAO.es.registro[g.registro] : '—'}`,
      faltam.length ? `Falta elegir: ${faltam.map((f) => TEXTOS_GUARDIAO.es.falta[f]).join(', ')}.` : '',
      recentes.length ? 'Últimos casos: ' + recentes.join(' · ') : '',
    ].filter(Boolean).join('\n'),
    recente: (hora, nome, cats, passo) => `${hora} ${nome} (${cats}) → ${passo}`,
    soDono: 'Solo el dueño del servidor configura el Guardián.',
    naoLiga: (f) => `El Guardián no se encendió: falta elegir ${f}.`,
    salvo: 'Guardián guardado.',
    descComando: 'Guardián: modera la llamada solo, a tu manera (solo el dueño del servidor)',
    opLigado: 'Encender (sí) o apagar (no)',
    opModo: 'Centinela: se queda en llamadas con gente · Ronda: pasa a veces · Manual: solo con /musecall',
    opNivel: 'Siempre autorizar: tú confirmas todo · Por su cuenta: avisa, silencia y saca solo',
    opRegistro: 'Con Siempre autorizar: ¿el registro guarda el fragmento de lo dicho?',
    escolhaModo: { sentinela: 'Centinela', ronda: 'Ronda', manual: 'Manual' },
    escolhaNivel: { dono: 'Siempre autorizar', conta: 'Por su cuenta, dentro de los límites' },
    escolhaRegistro: { trecho: 'Con el fragmento', sem: 'Sin el fragmento' },
    dica: '\n\n🛡 El Guardián (moderación de la llamada) aún no está configurado. Pregúntale al dueño: 1) modo: Centinela (el bot se queda en las llamadas con gente), Ronda (pasa de vez en cuando) o Manual (solo donde llaman al bot); 2) nivel: siempre autorizar (él confirma cada paso) o por su cuenta (el bot avisa, silencia 5 min y saca de la llamada solo; castigo siempre con él); 3) si es siempre autorizar: registro con o sin el fragmento de lo dicho. Después manda, por ejemplo: /guardiao centinela cuenta encender (él confirma en Discord).',
    uso: 'Usa: /guardiao (cómo está) · /guardiao centinela|ronda|manual · /guardiao dueno|cuenta · /guardiao fragmento|sin · /guardiao encender|apagar · /guardiao perdonar persona',
    naoEntendi: (p) => `No entendí "${p}". `,
    acaoConfig: (r) => `Cambiar el Guardián:\n${r}`,
    registroIa: (v) => `Listo: por su cuenta, el registro va ${v === 'trecho' ? 'con' : 'sin'} el fragmento (tu elección).`,
    perdoado: (n) => `Listo: borré la ficha de ${n} en el Guardián.`,
    semFicha: (n) => `${n} no tiene nada en la ficha del Guardián.`,
    usoPerdoar: 'Usa: /guardiao perdonar persona',
    avisoCall: (n) => `${n}, mantengamos el respeto en la llamada, por favor.`,
    dmAviso: (s, c, prox) => `¡Hola! Soy el Guardián de MuseCall, en el servidor ${s}. Lo que dijiste en la llamada pasó del límite (${c}). Si se repite, el próximo paso es: ${prox}.`,
    dmMutado: (s, c) => `Soy el Guardián de MuseCall, en el servidor ${s}. Te silenciaron en la llamada por 5 minutos (${c}). Después, el sonido vuelve solo.`,
    dmTirado: (s, c) => `Soy el Guardián de MuseCall, en el servidor ${s}. Te sacaron de la llamada (${c}). Puedes volver, pero con calma.`,
    dmCuidado: (s) => `Hola. Soy el Guardián de MuseCall, en el servidor ${s}. Por lo que dijiste en la llamada, parece que las cosas están pesadas. No estás solo: en España, llama al 024; en otros países, findahelpline.com tiene líneas de apoyo gratuitas. Si estás en peligro ahora, llama al número de emergencias local.`,
    entrouVoz: 'Agente de moderación autónoma en la llamada. Escuchando solo para mantener el respeto.',
    entrouNome: (n) => `${n} en la llamada. Moderación autónoma, escuchando solo para mantener el respeto.`,
    convite: (link) => `🛡 ¿Quieres la ronda en las otras llamadas mientras MuseCall conversa con los Muses? Añade también el bot de moderación: <${link}>`,
    entrouTexto: '🛡 **Guardián de MuseCall** entró en la llamada: el dueño del servidor encendió la moderación automática. Lo que se dice se vuelve texto solo para ver si alguien pasó del límite; la conversación no se guarda. Avisos y castigos siguen lo que configuró el dueño.',
    linha: (nome, cats, feito) => `🛡 **Guardián** · ${nome} · ${cats} · ${feito}`,
    trecho: (t) => `> ${t}\n-# fragmento guardado por 7 días`,
    fiz: { avisoCall: 'avisé en la llamada', avisoPrivado: 'avisé por privado', mutar: 'silencié 5 min', tirar: 'saqué de la llamada', cuidado: 'mandé contactos de apoyo por privado (sin castigo)' },
    naoDeu: { avisoPrivado: 'no pude avisar por privado (cerrado)', mutar: 'no pude silenciar', tirar: 'no pude sacar de la llamada', foraDaCall: 'la persona ya no está en la llamada' },
    sugiro: (p) => `sugiero: ${p}`,
    pedePunir: (dono) => `<@${dono}>, ¿castigar? (solo tú decides)`,
    pedePasso: (dono) => `<@${dono}>, ¿confirmas?`,
    cuidadoDono: '💛 Puede ser un pedido de ayuda: quizá valga la pena hablar con la persona.',
    btFazer: (p) => `Hacer: ${p}`.slice(0, 80),
    btCastigo: 'Aislar 1 h',
    btExpulsar: 'Expulsar',
    btNao: 'Dejarlo pasar',
    feito: (x) => `✅ ${x}`,
    deixou: '❌ lo dejó pasar',
    expirou: '⌛ nadie confirmó',
    falhou: (e) => `⚠️ no se pudo: ${e}`,
    castigou: 'aislamiento de 1 h',
    expulsou: 'expulsado del servidor',
    soDonoBotao: 'Solo el dueño del servidor decide esto.',
    soDonoTira: 'Quien puso al Guardián en esta llamada fue el dueño del servidor: solo él (o quien administra el servidor) lo saca.',
    paradoFull: '💎 En pausa: el Guardián es del plan Full, y este servidor está en el Gratis. Prueba el Full 7 días gratis con /musecall-plano.',
  },
};

export const tg = (lang) => TEXTOS_GUARDIAO[lang] || TEXTOS_GUARDIAO.pt;

// Nomes das categorias de uma ocorrência, no idioma.
export const nomesCats = (cats, lang) => cats.map((c) => tg(lang).cat[CATEGORIAS[c]?.tipo] || c).join(', ');

// Resumo da config pra o dono confirmar (uma linha por item).
export function resumo(g, lang) {
  return tg(lang).status(g, falta(g), []);
}
