// MuseGuard: o segundo bot, opcional, que faz a Sentinela e a Ronda do Guardião.
// Com ele no servidor, o MuseCall fica com os Muses numa call e o MuseGuard vigia
// as outras. Ele só ouve e fala: quem muta, tira, registra e obedece ao
// /musecall-guardiao é o MuseCall. Por isso não precisa de nenhum Intent
// privilegiado, e só pede ver, conectar, falar e escrever.
// Sem GUARDIAO_TOKEN, ou fora do servidor, o MuseCall ronda sozinho, como antes.
import { Client, Events, GatewayIntentBits, PermissionFlagsBits as P } from 'discord.js';

const PERMISSOES = P.ViewChannel | P.Connect | P.Speak | P.SendMessages;

export function criarMuseGuard({ token, log = () => {}, Cliente = Client }) {
  if (!token) return { tem: () => false, pode: () => false, canal: () => null, adaptador: () => null, convite: () => '', nome: () => '', euId: () => null, ligar: async () => {}, desligar: () => {} };
  const client = new Cliente({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  client.on(Events.Error, (e) => log('MuseGuard: erro do Discord', e.message));
  client.once(Events.ClientReady, (c) => log('MuseGuard conectado como', c.user.tag, 'em', c.guilds.cache.size, 'servidor(es)'));
  client.on(Events.GuildCreate, (g) => log('MuseGuard entrou no servidor', g.id));
  const guild = (gid) => (client.isReady() ? client.guilds.cache.get(gid) : null) || null;
  const canal = (voz) => guild(voz.guild.id)?.channels.cache.get(voz.id) || null; // a mesma call, vista por ele
  return {
    tem: (gid) => !!guild(gid),
    canal,
    pode: (voz) => { const c = canal(voz), eu = c?.guild.members.me; return !!eu && !!c.permissionsFor(eu)?.has([P.ViewChannel, P.Connect, P.Speak]); },
    adaptador: (gid) => guild(gid)?.voiceAdapterCreator || null,
    // O nome vem do Discord: trocou lá, a frase da call muda junto.
    nome: () => client.user?.globalName || client.user?.username || '',
    euId: () => client.user?.id || null,
    convite: () => (client.user ? `https://discord.com/oauth2/authorize?client_id=${client.user.id}&scope=bot&permissions=${PERMISSOES}` : ''),
    // Token errado não derruba o MuseCall.
    ligar: () => client.login(token).then(() => {}, (e) => log('MuseGuard não conectou:', /token/i.test(e.message) ? 'token inválido' : e.message)),
    desligar: () => client.destroy(),
  };
}
