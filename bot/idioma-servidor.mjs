// O idioma do que o bot escreve nos canais do servidor. Muito servidor brasileiro
// está em inglês no Discord: vale o que o dono escolheu no #muse-principal e, sem
// escolha, o de quem usou o /musecall primeiro. Só sem nada disso, o do Discord.
//
// Mudou (ou o bot só aprendeu depois de criar os canais): traduz os nomes, os
// tópicos e as mensagens com botões que já estão lá. O que o dono enfeitou no nome
// ("💬muse-transcript") fica: só a parte do bot muda. Canal renomeado por
// completo não é mexido.
import { idiomaDe } from './ponte.mjs';
import { fusoPadrao } from './acoes.mjs';

export const IDIOMAS = { pt: 'Português', en: 'English', es: 'Español' };
const LOCALE = { pt: 'pt-BR', en: 'en-US', es: 'es-419' };

export function nomeTraduzido(atual, nomes, lang) {
  const velho = Object.values(nomes).sort((a, b) => b.length - a.length).find((n) => atual.includes(n));
  return velho ? atual.replace(velho, nomes[lang]) : atual;
}

// nomes: { transcricao: { pt: { nome, topico }, en, es }, ... } (a chave é a de s.canais).
export function criarIdioma({ servidores, salvarServidores, canais, salvarCanais, pontes, nomes, refazer = [], log = () => {} }) {
  const daCall = (guild) => Object.values(canais).find((c) => c.guild === guild.id && c.lang)?.lang;
  const de = (guild) => servidores[guild.id]?.idioma || daCall(guild) || idiomaDe(guild.preferredLocale);
  // O horário também segue: servidor brasileiro em inglês não está em Nova York.
  const fuso = (guild) => servidores[guild.id]?.fuso || fusoPadrao(idiomaDe(guild.preferredLocale) === de(guild) ? guild.preferredLocale : LOCALE[de(guild)]);

  const andando = new Map();
  // Traduz o que já existe, uma vez por mudança. Uma de cada vez por servidor.
  function arrumar(guild) {
    const vez = (andando.get(guild.id) || Promise.resolve()).then(() => traduzir(guild)).catch((e) => log('traduzir os canais falhou', guild.id, e.message));
    andando.set(guild.id, vez);
    return vez;
  }
  async function traduzir(guild) {
    const s = servidores[guild.id];
    if (!s?.canais) return;
    // Fixa o que aprendeu: outra pessoa, em outra língua, não vira o servidor todo.
    if (!s.idioma && daCall(guild)) { s.idioma = daCall(guild); salvarServidores(); }
    const lang = de(guild);
    if ((s.canais.idioma || idiomaDe(guild.preferredLocale)) === lang) return;
    for (const [chave, t] of Object.entries(nomes)) {
      const canal = s.canais[chave] && guild.channels.cache.get(s.canais[chave]);
      if (!canal) continue;
      const nome = nomeTraduzido(canal.name, Object.fromEntries(Object.entries(t).map(([l, x]) => [l, x.nome])), lang);
      const topico = t[lang].topico && (!canal.topic || canal.topic.includes('MuseCall') || Object.values(t).some((x) => x.topico === canal.topic)) ? t[lang].topico : undefined;
      if (nome === canal.name && (topico === undefined || topico === canal.topic)) continue;
      await canal.edit({ ...(nome !== canal.name ? { name: nome } : {}), ...(topico !== undefined ? { topic: topico } : {}), reason: 'MuseCall: idioma do servidor' })
        .catch((e) => log('traduzir canal falhou', chave, e.message));
    }
    for (const f of refazer) await f(guild, lang).catch((e) => log('traduzir mensagem falhou', e.message));
    s.canais.idioma = lang;
    salvarServidores();
    log('canais traduzidos pra', lang, '| servidor', guild.id);
  }

  // O dono escolheu: vale pros canais e pras calls (voz, transcrição e avisos).
  function mudar(guild, lang) {
    if (!IDIOMAS[lang]) return null;
    (servidores[guild.id] ||= {}).idioma = lang;
    salvarServidores();
    for (const c of Object.values(canais)) if (c.guild === guild.id) c.lang = lang;
    salvarCanais();
    for (const est of pontes.values()) if (est.voz.guild.id === guild.id) { est.lang = lang; est.vozDe?.clear(); }
    return arrumar(guild);
  }
  return { de, fuso, arrumar, mudar };
}
