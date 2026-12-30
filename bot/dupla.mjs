// Os dois bots, MuseCall Free e MuseCall Plus, no mesmo programa: o
// musecall-bot.mjs é carregado duas vezes, uma pra cada (veja CORPO lá).
// - Free: qualquer pessoa traz o Muse padrão pra call. Comando nenhum, nunca.
// - Plus: o Muse principal, os comandos e o Guardião, no servidor que assinou.
// Aqui fica o que os dois dividem: a config dos servidores (por isso usam os
// mesmos canais), a transcrição e um jeito de um achar o outro.
export const comum = { servidores: null, armazem: null, ouvido: undefined, canais: new Map() };
export const corpos = {}; // free, plus -> { client, pontes, ... }

export const clientesDe = () => [corpos.free?.client, corpos.plus?.client].filter(Boolean);
// O servidor visto por quem estiver nele (o Plus primeiro: é administrador).
export const guildDe = (gid) => corpos.plus?.client.guilds.cache.get(gid) || corpos.free?.client.guilds.cache.get(gid) || null;
// Pro painel do dono do MuseCall: os servidores dos dois, sem repetir.
export const clienteJunto = {
  guilds: { get cache() { return new Map(clientesDe().flatMap((c) => [...c.guilds.cache])); } },
  channels: { cache: { get: (id) => corpos.plus?.client.channels.cache.get(id) || corpos.free?.client.channels.cache.get(id) } },
};
// As calls dos dois (numa mesma call, a do Plus primeiro).
export const pontesJuntas = {
  get: (id) => corpos.plus?.pontes.get(id) || corpos.free?.pontes.get(id),
  values: () => [corpos.plus, corpos.free].filter(Boolean).flatMap((c) => [...c.pontes.values()]),
};
export const botsEm = (gid) => Object.entries(corpos).filter(([, c]) => c.client.guilds.cache.has(gid)).map(([n]) => n);

// Uma coisa de cada vez por servidor, entre os dois: não nasce canal em dobro.
export function emFila(gid, fazer) {
  const p = (comum.canais.get(gid) || Promise.resolve()).catch(() => {}).then(fazer);
  comum.canais.set(gid, p);
  p.catch(() => {}).finally(() => { if (comum.canais.get(gid) === p) comum.canais.delete(gid); });
  return p;
}

// Os tickets dos dois bots numa lista só, pra IA de suporte.
export const ticketsJuntos = (listas) => ({
  lista: async () => (await Promise.all(listas().map((t) => t.lista()))).flat().sort((a, b) => (a.espera || Infinity) - (b.espera || Infinity)),
  agir: async (corpo) => {
    let r = { status: 404, erro: 'Esse ticket não está mais aberto.' };
    for (const t of listas()) { r = await t.agir(corpo); if (r.status !== 404) return r; }
    return r;
  },
  fecharTodos: async () => { let n = 0; for (const t of listas()) n += await t.fecharTodos(); return n; },
});
