// O pessoal mudou de call: o bot vai junto, com a mesma sala. Os links dos Muses
// continuam os mesmos e ninguém precisa usar /musecall de novo.
//
// Vai junto quando a call esvazia e pelo menos metade de quem saiu no último
// minuto está numa mesma call, ou quando alguém arrasta o próprio bot. Sem o
// arrasto, só entra em call aberta a todo o servidor ou na de origem (onde usaram
// o /musecall), e só se quem mudou for pelo menos metade de quem está lá: ninguém
// passa a ser ouvido por um bot que não chamou. A call é sempre avisada.
//
// O caminho fica em canais[origem].em, e acaba quando o bot sai da call.
export const JANELA = 60 * 1000;

export const TEXTOS_ACOMPANHAR = {
  pt: {
    voz: 'MuseCall veio junto com vocês. A transcrição continua nesta call.',
    texto: '🎙 **O MuseCall veio junto pra esta call.** O que é falado aqui vira texto e vai pros Muses, com os mesmos links de antes. Pra tirar o bot: `/musecall-sair`.',
  },
  en: {
    voz: 'MuseCall came along with you. The transcript continues in this call.',
    texto: '🎙 **MuseCall came along to this call.** What’s said here becomes text and goes to the Muses, with the same links as before. To remove the bot: `/musecall-sair`.',
  },
  es: {
    voz: 'MuseCall vino con ustedes. La transcripción sigue en esta llamada.',
    texto: '🎙 **MuseCall vino a esta llamada.** Lo que se habla aquí se vuelve texto y va a los Muses, con los mismos enlaces de antes. Para sacar el bot: `/musecall-sair`.',
  },
};
export const tAcompanhar = (lang) => TEXTOS_ACOMPANHAR[lang] || TEXTOS_ACOMPANHAR.en;

// A configuração que vale numa call: a da sala que está nela agora, ou a dela mesma.
export const origemDe = (canais, id) => Object.keys(canais).find((k) => canais[k].em === id) || id;

// mudar(est, voz): leva a sala. aberta(voz), podeEntrar(voz), humanosNa(voz).
export function criarAcompanhar({ canais, pontes, euId, humanosNa, aberta, podeEntrar, mudar, log = () => {}, espera = 3000, agora = Date.now }) {
  const daGuild = (gid) => [...pontes.values()].find((e) => e.voz.guild.id === gid && e.conexao && !e.soGuarda);

  function destino(est) {
    const g = est.voz.guild;
    if (humanosNa(est.voz) > 0) return null;
    const saiu = [...(est.sairam || new Map())].filter(([, h]) => agora() - h < JANELA).map(([uid]) => uid);
    const onde = new Map();
    for (const uid of saiu) {
      const voz = g.voiceStates.cache.get(uid)?.channel;
      if (voz && voz.id !== est.voz.id) onde.set(voz, (onde.get(voz) || 0) + 1);
    }
    const [voz, n] = [...onde].sort((a, b) => b[1] - a[1])[0] || [];
    if (!voz || n * 2 < saiu.length || n * 2 < humanosNa(voz)) return null;
    if (voz.id === g.afkChannelId || !podeEntrar(voz)) return null;
    return aberta(voz) || canais[voz.id] === est.cfg ? voz : null;
  }

  async function ir(est, voz) {
    if (est.mudando || pontes.get(est.voz.id) !== est) return;
    log('mudaram de call: indo junto |', est.voz.id, '->', voz.id);
    est.sairam = new Map();
    await mudar(est, voz);
  }

  function aoMudarVoz(antes, depois) {
    if (antes.channelId === depois.channelId) return; // só mutou, abriu a câmera…
    const est = daGuild(depois.guild.id);
    if (!est || est.mudando) return;
    if (depois.id === euId()) {
      // Arrastaram o bot: quem pode mover escolheu a call.
      if (antes.channelId === est.voz.id && depois.channel && podeEntrar(depois.channel)) ir(est, depois.channel).catch((e) => log('acompanhar falhou', e.message));
      return;
    }
    if (depois.member?.user?.bot) return;
    est.sairam ||= new Map();
    if (antes.channelId === est.voz.id) est.sairam.set(depois.id, agora());
    if (depois.channelId === est.voz.id) est.sairam.delete(depois.id);
    // Espera um pouco: quem arrasta o pessoal arrasta um de cada vez.
    clearTimeout(est.relogioMudar);
    est.relogioMudar = setTimeout(() => {
      const voz = pontes.get(est.voz.id) === est && !est.mudando && destino(est);
      if (voz) ir(est, voz).catch((e) => log('acompanhar falhou', e.message));
    }, espera);
  }
  return { aoMudarVoz, destino };
}
