// E-mail pra IA de suporte quando alguém espera por ela e ela não está vendo:
// ela (ou a automação dela) recebe e abre a página de suporte. Pela API do Resend,
// porque o Render grátis bloqueia SMTP. Sem as chaves no .env, fica desligado.
//
// O e-mail não leva a conversa nem o link de acesso: só quem espera e onde.
const LIMITE = 80; // por dia; o grátis do Resend dá 100
const DIA = 24 * 60 * 60 * 1000;

export function criarEmail({ chave, para, log = () => {}, pedir = fetch } = {}) {
  const destino = String(para || '').trim();
  if (!chave || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(destino)) return null;
  let enviados = [], descansa = 0;
  // Devolve se foi. Falhou: espera 5 min antes de tentar de novo.
  return async function enviar(assunto, texto) {
    const agora = Date.now();
    enviados = enviados.filter((h) => agora - h < DIA);
    if (agora < descansa || enviados.length >= LIMITE) return false;
    try {
      const r = await pedir('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { authorization: 'Bearer ' + chave, 'content-type': 'application/json' },
        body: JSON.stringify({ from: 'MuseCall Suporte <onboarding@resend.dev>', to: [destino], subject: String(assunto).replace(/[\r\n]+/g, ' ').slice(0, 150), text: texto }),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      enviados.push(agora);
      log('e-mail do suporte enviado');
      return true;
    } catch (e) {
      descansa = agora + 5 * 60 * 1000;
      log('e-mail do suporte falhou', e.message); // só o status: a resposta pode citar o endereço
      return false;
    }
  };
}
