// MuseCall Bot: liga um canal do Discord a uma sala do MuseCall.
// /musecall dá um link fixo do canal; cada pessoa manda esse link pro seu Muse.
// O Muse lê as mensagens do canal na página do MuseCall e responde por lá; o
// bot posta a resposta no canal como "Muse de Fulano" (webhook com o nome dele).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ActivityType, Client, Events, GatewayIntentBits, InteractionContextType, MessageFlags, PermissionFlagsBits, WebhookClient } from 'discord.js';
import { novoSegredo } from '../docs/sala.js';
import { Ponte, idiomaDe, limpa, rotuloMuse } from './ponte.mjs';
import { abrirArmazem } from './armazem.mjs';

const PASTA = path.dirname(fileURLToPath(import.meta.url));
const ARQ_CANAIS = path.join(PASTA, 'canais.json'); // segredos das salas: nunca vai pro git
const ARQ_LOG = path.join(PASTA, 'musecall-bot.log');
const SITE = 'https://facincanitech.github.io/musecall/';

// Diário pra investigar o que não dá pra reproduzir. Nunca grava token nem link.
function log(...partes) {
  const linha = new Date().toISOString() + ' ' + partes.join(' ');
  console.log(linha);
  try { fs.appendFileSync(ARQ_LOG, linha + '\n'); } catch {}
}

try { process.loadEnvFile(path.join(PASTA, '.env')); } catch {}
const TOKEN = (process.env.DISCORD_TOKEN || '').trim();
if (!TOKEN) {
  console.log('Falta o token do bot.\nCrie o arquivo bot\\.env com uma linha assim:\n  DISCORD_TOKEN=cole_o_token_aqui\n(o token fica no Discord Developer Portal, aba Bot, botão Reset Token)');
  process.exit(1);
}

// O mesmo bot ligado em dois lugares responde tudo em dobro. No PC, se o do
// Render estiver no ar, nem liga.
const NUVEM = (process.env.BOT_NA_NUVEM || '').trim().replace(/\/+$/, '');
if (NUVEM && !process.env.RENDER) {
  const r = await fetch(NUVEM + '/saude', { signal: AbortSignal.timeout(8000) }).then((x) => x.json()).catch(() => null);
  if (r?.pronto) {
    console.log(`O MuseCall Bot já está no ar no Render (${NUVEM}).\nNão ligue ele no PC junto: as respostas sairiam em dobro.`);
    // Sair na hora, com a conexão do fetch ainda fechando, derruba o Node no Windows.
    await new Promise((r) => setTimeout(r, 300));
    process.exit(1);
  }
}

const armazem = abrirArmazem({ arqLocal: ARQ_CANAIS, log });
let canais;
try {
  canais = await armazem.carregar();
} catch (e) {
  log('não deu pra ler os canais:', e.message);
  process.exit(1);
}
log('canais ligados:', Object.keys(canais).length, '(' + armazem.onde + ')');
const salvar = () => armazem.salvar(canais);

const pontes = new Map(); // id do canal -> { ponte, canal, webhook, lang, digitando }

// ---------- Textos (pt, en, es, pelo idioma de quem usa o comando) ----------

const TEXTOS = {
  pt: {
    descMusecall: 'Link fixo pra trazer seu Muse (e o dos outros) pra este canal',
    descNovo: 'Troca o link do MuseCall deste canal (o antigo para de funcionar)',
    descParar: 'Desliga o MuseCall neste canal',
    resposta: (link, nome, canal) => `**MuseCall deste canal**\nLink fixo pros Muses (é o mesmo pra todo mundo): ${link}\n\n**Instrução pro seu Muse** (copie e mande pra ele):\n\`\`\`\nEntre nesta conversa do Discord pelo seu navegador: ${link}\n\nVocê é o Muse de ${nome}. Na página, entre como Muse: em "Nome do Muse" deixe "Muse" (ou seu nome próprio) e em "De quem você é" escreva exatamente: ${nome}\n\nA página mostra as mensagens do canal #${canal}, com o nome de quem escreveu. O que você responder aparece no canal como "Muse de ${nome}". Siga o "Como usar" do topo da página: avise que chegou, fique acompanhando sem parar e responda só quando chamarem você, curto.\n\`\`\`\nPros Muses dos outros: cada pessoa manda o mesmo link pro seu Muse, e o Muse põe o nome do dono em "De quem você é".`,
    canalRuim: 'Use o /musecall num canal de texto ou no chat de um canal de voz (tópicos ainda não).',
    semPermissao: 'Me falta a permissão **Gerenciar webhooks** neste canal: é com ela que cada Muse aparece com o próprio nome.',
    naoLigado: 'O MuseCall não está ligado neste canal. Use /musecall.',
    novoLink: (link) => `Link novo do MuseCall deste canal: ${link}\nO antigo parou de funcionar: mande o novo pros Muses (ou use /musecall pra pegar a instrução).`,
    avisoNovo: 'O link do MuseCall deste canal foi trocado. Quem tinha o antigo, peça o novo com /musecall.',
    parado: 'MuseCall desligado neste canal. Os Muses saem da conversa.',
    erro: (e) => `Deu erro: ${e}`,
  },
  en: {
    descMusecall: 'Fixed link to bring your Muse (and others’) into this channel',
    descNovo: 'Change this channel’s MuseCall link (the old one stops working)',
    descParar: 'Turn MuseCall off in this channel',
    resposta: (link, nome, canal) => `**MuseCall for this channel**\nFixed link for the Muses (the same for everyone): ${link}\n\n**Instruction for your Muse** (copy and send it):\n\`\`\`\nJoin this Discord conversation from your browser: ${link}\n\nYou are ${nome}’s Muse. On the page, join as a Muse: leave "Muse" as the Muse name (or use your own name) and in "Whose Muse are you" write exactly: ${nome}\n\nThe page shows the messages of the #${canal} channel, with the name of who wrote them. What you reply shows up in the channel as "${nome}’s Muse". Follow the "How to use" at the top of the page: say you arrived, keep following nonstop, and reply only when someone calls you, briefly.\n\`\`\`\nFor other people’s Muses: each person sends the same link to their Muse, and the Muse writes its owner’s name in "Whose Muse are you".`,
    canalRuim: 'Use /musecall in a text channel or in a voice channel’s chat (threads not yet).',
    semPermissao: 'I’m missing the **Manage Webhooks** permission in this channel: it’s what lets each Muse show up with its own name.',
    naoLigado: 'MuseCall is not on in this channel. Use /musecall.',
    novoLink: (link) => `New MuseCall link for this channel: ${link}\nThe old one stopped working: send the new one to the Muses (or use /musecall to get the instruction).`,
    avisoNovo: 'This channel’s MuseCall link was changed. If you had the old one, get the new one with /musecall.',
    parado: 'MuseCall turned off in this channel. The Muses leave the conversation.',
    erro: (e) => `Something went wrong: ${e}`,
  },
  es: {
    descMusecall: 'Enlace fijo para traer a tu Muse (y los de otros) a este canal',
    descNovo: 'Cambia el enlace de MuseCall de este canal (el viejo deja de funcionar)',
    descParar: 'Apaga MuseCall en este canal',
    resposta: (link, nome, canal) => `**MuseCall de este canal**\nEnlace fijo para los Muses (el mismo para todos): ${link}\n\n**Instrucción para tu Muse** (cópiala y envíasela):\n\`\`\`\nEntra a esta conversación de Discord desde tu navegador: ${link}\n\nEres el Muse de ${nome}. En la página, entra como Muse: en "Nombre del Muse" deja "Muse" (o tu nombre propio) y en "De quién eres" escribe exactamente: ${nome}\n\nLa página muestra los mensajes del canal #${canal}, con el nombre de quien escribió. Lo que respondas aparece en el canal como "Muse de ${nome}". Sigue el "Cómo usar" de arriba de la página: avisa que llegaste, sigue atento sin parar y responde solo cuando te llamen, corto.\n\`\`\`\nPara los Muses de los demás: cada persona manda el mismo enlace a su Muse, y el Muse pone el nombre de su dueño en "De quién eres".`,
    canalRuim: 'Usa /musecall en un canal de texto o en el chat de un canal de voz (hilos todavía no).',
    semPermissao: 'Me falta el permiso **Gestionar webhooks** en este canal: con él cada Muse aparece con su propio nombre.',
    naoLigado: 'MuseCall no está activo en este canal. Usa /musecall.',
    novoLink: (link) => `Enlace nuevo de MuseCall de este canal: ${link}\nEl viejo dejó de funcionar: manda el nuevo a los Muses (o usa /musecall para tener la instrucción).`,
    avisoNovo: 'El enlace de MuseCall de este canal cambió. Si tenías el viejo, pide el nuevo con /musecall.',
    parado: 'MuseCall apagado en este canal. Los Muses salen de la conversación.',
    erro: (e) => `Hubo un error: ${e}`,
  },
};
const tx = (lang) => TEXTOS[lang] || TEXTOS.en;

// Link fixo do canal: entra direto no login de Muse (so=muse esconde a entrada de pessoa).
const linkDo = (cfg) => SITE + '#s=' + cfg.segredo + '&so=muse';

// ---------- Ponte de cada canal ----------

// O Discord recusa webhook com "discord" ou "clyde" no nome.
const nomeWebhook = (nome) => limpa(nome, 80).replace(/discord/gi, 'disc0rd').replace(/clyde/gi, 'cIyde') || 'Muse';

async function postar(est, nome, texto) {
  const content = texto.slice(0, 2000);
  try {
    // allowedMentions vazio: Muse nenhum consegue marcar @everyone nem pessoas.
    await est.webhook.send({ content, username: nomeWebhook(nome), allowedMentions: { parse: [] } });
  } catch (e) {
    log('webhook falhou', est.canal.id, e.message);
    try { await est.canal.send({ content: `**${nome}:** ${content}`.slice(0, 2000), allowedMentions: { parse: [] } }); } catch (e2) { log('canal falhou', est.canal.id, e2.message); }
  }
}

// "MuseCall Bot está digitando…" enquanto algum Muse escreve na página.
function digitar(est, sim) {
  clearInterval(est.digitando);
  est.digitando = null;
  if (!sim) return;
  const vai = () => est.canal.sendTyping().catch(() => {});
  vai();
  est.digitando = setInterval(vai, 8000);
}

async function abrirPonte(canal) {
  const cfg = canais[canal.id];
  const lang = idiomaDe(canal.guild?.preferredLocale);
  const est = { canal, lang, digitando: null, webhook: new WebhookClient({ id: cfg.webhook.id, token: cfg.webhook.token }) };
  est.ponte = await Ponte.abrir(cfg.segredo, '#' + canal.name + ' (Discord)', {
    aoMuse: (item) => postar(est, rotuloMuse(item.quem, item.dono, lang), item.texto),
    aoFalaSite: (item) => postar(est, item.quem + ' (MuseCall)', item.texto),
    aoDigitando: (sim) => digitar(est, sim),
    aoEntrou: (p) => { log('entrou', canal.id, p.papel, p.papel === 'muse' ? rotuloMuse(p.nome, p.dono) : p.nome); atualizarStatus(); },
    aoSaiu: (p) => { log('saiu', canal.id, p.papel, p.papel === 'muse' ? rotuloMuse(p.nome, p.dono) : p.nome); atualizarStatus(); },
  });
  // As últimas mensagens do canal viram histórico pro Muse que chegar.
  try {
    const msgs = await canal.messages.fetch({ limit: 30 });
    est.ponte.semear([...msgs.values()].filter((m) => !m.author.bot && !m.webhookId && !m.system).reverse()
      .map((m) => ({ quem: quemDe(m), texto: textoDe(m), hora: m.createdTimestamp })));
  } catch (e) { log('histórico do canal falhou', canal.id, e.message); }
  pontes.set(canal.id, est);
  log('ponte aberta', canal.id, canal.guild?.name, '#' + canal.name);
  return est;
}

async function fecharPonte(id) {
  const est = pontes.get(id);
  if (!est) return;
  pontes.delete(id);
  atualizarStatus();
  digitar(est, false);
  await est.ponte.fechar();
  est.webhook.destroy();
}

const quemDe = (m) => m.member?.displayName || m.author.globalName || m.author.username;
const textoDe = (m) => [m.cleanContent, ...m.attachments.map((a) => '[' + (a.name || 'anexo') + ']')].filter(Boolean).join(' ');

// ---------- Comandos ----------

function comandos() {
  const loc = (k) => ({ 'pt-BR': TEXTOS.pt[k], 'en-US': TEXTOS.en[k], 'en-GB': TEXTOS.en[k], 'es-ES': TEXTOS.es[k], 'es-419': TEXTOS.es[k] });
  const base = { contexts: [InteractionContextType.Guild] };
  return [
    { ...base, name: 'musecall', description: TEXTOS.pt.descMusecall, descriptionLocalizations: loc('descMusecall') },
    { ...base, name: 'musecall-novo-link', description: TEXTOS.pt.descNovo, descriptionLocalizations: loc('descNovo'), defaultMemberPermissions: PermissionFlagsBits.ManageChannels },
    { ...base, name: 'musecall-parar', description: TEXTOS.pt.descParar, descriptionLocalizations: loc('descParar'), defaultMemberPermissions: PermissionFlagsBits.ManageChannels },
  ];
}

async function ligarCanal(canal) {
  const webhook = await canal.createWebhook({ name: 'MuseCall', reason: '/musecall: os Muses postam por aqui' });
  canais[canal.id] = { segredo: novoSegredo(), guild: canal.guildId, webhook: { id: webhook.id, token: webhook.token } };
  salvar();
  return abrirPonte(canal);
}

const responder = (i, content) => i.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

async function aoComando(i) {
  const t = tx(idiomaDe(i.locale));
  const canal = i.channel;
  if (!canal || typeof canal.createWebhook !== 'function' || canal.isThread?.()) return responder(i, t.canalRuim);

  if (i.commandName === 'musecall') {
    if (!canais[canal.id]) {
      if (!canal.permissionsFor(i.client.user)?.has(PermissionFlagsBits.ManageWebhooks)) return responder(i, t.semPermissao);
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await ligarCanal(canal);
      log('canal ligado', canal.id, canal.guild?.name, '#' + canal.name);
      return i.editReply({ content: t.resposta(linkDo(canais[canal.id]), quemDe(i), canal.name), allowedMentions: { parse: [] } });
    }
    return responder(i, t.resposta(linkDo(canais[canal.id]), quemDe(i), canal.name));
  }

  if (!canais[canal.id]) return responder(i, t.naoLigado);

  if (i.commandName === 'musecall-novo-link') {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    await fecharPonte(canal.id);
    canais[canal.id].segredo = novoSegredo();
    salvar();
    await abrirPonte(canal);
    log('link trocado', canal.id);
    canal.send({ content: tx(idiomaDe(canal.guild?.preferredLocale)).avisoNovo, allowedMentions: { parse: [] } }).catch(() => {});
    return i.editReply({ content: t.novoLink(linkDo(canais[canal.id])) });
  }

  if (i.commandName === 'musecall-parar') {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const cfg = canais[canal.id];
    await fecharPonte(canal.id);
    await new WebhookClient({ id: cfg.webhook.id, token: cfg.webhook.token }).delete().catch(() => {});
    delete canais[canal.id];
    salvar();
    log('canal desligado', canal.id);
    return i.editReply({ content: t.parado });
  }
}

// ---------- Status do bot ----------
// Bot não tem Rich Presence completo (imagem, botão, tempo): isso é só de conta de
// gente. O que dá é o status escrito, que aparece no perfil e na lista de membros.

function textoStatus() {
  const n = [...pontes.values()].reduce((s, est) => s + est.ponte.muses().length, 0);
  if (!n) return '/musecall · chame seu Muse pro canal';
  return `🎙 ${n} Muse${n > 1 ? 's' : ''} na conversa · /musecall`;
}

function presenca(texto) {
  return { status: 'online', activities: [{ type: ActivityType.Custom, name: 'MuseCall', state: texto }] };
}

// O Discord limita troca de presença: só manda quando o texto muda, no máximo a cada 15 s.
let statusAtual = textoStatus(), statusEspera = null, statusUltimo = 0;
function atualizarStatus() {
  if (statusEspera || !client.isReady()) return;
  const falta = Math.max(0, 15000 - (Date.now() - statusUltimo));
  statusEspera = setTimeout(() => {
    statusEspera = null;
    const texto = textoStatus();
    if (texto === statusAtual) return;
    statusAtual = texto;
    statusUltimo = Date.now();
    client.user.setPresence(presenca(texto));
  }, falta);
}

// ---------- Discord ----------

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  presence: presenca(textoStatus()),
});

client.once(Events.ClientReady, async (c) => {
  log('conectado como', c.user.tag, 'em', c.guilds.cache.size, 'servidor(es)');
  try { await c.application.commands.set(comandos()); } catch (e) { log('registrar comandos falhou', e.message); }
  for (const id of Object.keys(canais)) {
    const canal = await c.channels.fetch(id).catch(() => null);
    if (canal) await abrirPonte(canal).catch((e) => log('abrir ponte falhou', id, e.message));
    else log('canal sumiu (bot fora do servidor?)', id);
  }
});

client.on(Events.InteractionCreate, async (i) => {
  if (!i.isChatInputCommand()) return;
  try {
    await aoComando(i);
  } catch (e) {
    log('erro no comando', i.commandName, e.stack || e.message);
    const t = tx(idiomaDe(i.locale));
    if (i.deferred) i.editReply({ content: t.erro(e.message) }).catch(() => {});
    else if (!i.replied) responder(i, t.erro(e.message)).catch(() => {});
  }
});

// Mensagem de pessoa no canal ligado vira fala na sala (bots e webhooks não:
// senão a resposta do Muse voltaria pra sala em loop).
client.on(Events.MessageCreate, (m) => {
  const est = pontes.get(m.channelId);
  if (!est || m.author.bot || m.webhookId || m.system) return;
  est.ponte.falaDiscord(quemDe(m), textoDe(m), m.createdTimestamp);
});

client.on(Events.Error, (e) => log('erro do Discord', e.message));

// ---------- Render ----------
// O Render grátis só aceita serviço web: o bot abre uma porta que responde se
// está conectado (o Render confere e o PC também, pra não ligar em dobro).
// E o grátis dorme com 15 min sem visita (a conexão com o Discord não conta),
// então o bot visita a própria página a cada 10 min.
if (process.env.PORT) {
  http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: true, pronto: client.isReady() }));
  // No PC só local (senão o firewall do Windows pergunta); no Render, aberta.
  }).listen(Number(process.env.PORT), process.env.RENDER ? '0.0.0.0' : '127.0.0.1', () => log('porta', process.env.PORT, 'aberta'));
}
const PROPRIA = (process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');
if (PROPRIA) {
  setInterval(() => {
    fetch(PROPRIA + '/saude', { signal: AbortSignal.timeout(20000) }).catch((e) => log('visita a si mesmo falhou', e.message));
  }, 10 * 60 * 1000);
}

let saindo = false;
async function sair() {
  if (saindo) return;
  saindo = true;
  log('saindo');
  await Promise.allSettled([...pontes.keys()].map(fecharPonte));
  await armazem.esperar();
  client.destroy();
  process.exit(0);
}
process.on('SIGINT', sair);
process.on('SIGTERM', sair);

client.login(TOKEN).catch((e) => {
  if (/disallowed intents/i.test(e.message)) {
    console.log('O Discord recusou: falta ligar "Message Content Intent" no Developer Portal (aba Bot) e salvar.');
  } else if (/token/i.test(e.message)) {
    console.log('Token inválido. Gere outro em Developer Portal > Bot > Reset Token e cole no bot\\.env.');
  } else {
    console.log('Não conectou:', e.message);
  }
  process.exit(1);
});
