// Pagamento do Plus e do Pro pelo Mercado Pago (Pix, cartão ou saldo), sem ninguém no meio:
// o /musecall-plano dá o link; pagou, o plano liga por 30 dias sozinho.
// - Cada link leva o servidor e o plano (external_reference). O aviso do Mercado Pago só
//   traz o número do pagamento: o bot busca ele na API e confere tudo lá. Aviso falso
//   não libera nada.
// - Se o aviso se perder, a conferência de 10 em 10 min acha o pagamento.
// - Devolvido ou contestado: os 30 dias saem.
// - Só vende com a credencial de verdade (a de teste aceita cartão de mentira).
// No diário, nunca quem pagou: só o número do pagamento e o servidor.
import { randomUUID } from 'node:crypto';
import { NOMES, PRECOS, UM_DIA, somarDias, tirarDias } from './planos.mjs';

export const DIAS = 30;
const API = 'https://api.mercadopago.com';
const REF = /^musecall:(\d{5,25}):(plus|pro)$/;

export function criarPagamento({ token, urlBot, servidores, salvarServidores, temServidor = () => true, aoMudar = () => {}, log = () => {}, buscar = fetch }) {
  token = String(token || '').trim();
  let real = false;
  const pedir = async (caminho, corpo, chave) => {
    const r = await buscar(API + caminho, {
      method: corpo ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), body: corpo ? JSON.stringify(corpo) : undefined,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(chave ? { 'X-Idempotency-Key': chave } : {}) },
    });
    if (!r.ok) throw new Error('Mercado Pago: HTTP ' + r.status);
    return r.json();
  };

  // A credencial é de verdade? Conferido ao ligar (e de novo se a API falhou).
  async function conferir() {
    if (!token) return false;
    const eu = await pedir('/users/me');
    real = !(eu.tags || []).includes('test_user') && !token.startsWith('TEST-');
    log('Mercado Pago:', real ? 'credencial de verdade' : 'credencial de TESTE (não vende)');
    return real;
  }

  async function criarLink(gid, nivel) {
    if (!PRECOS[nivel]) throw new Error('plano desconhecido');
    const j = await pedir('/checkout/preferences', {
      items: [{ id: nivel + '-30', title: `MuseCall ${NOMES[nivel]}, ${DIAS} dias`, quantity: 1, currency_id: 'BRL', unit_price: PRECOS[nivel] }],
      external_reference: `musecall:${gid}:${nivel}`, metadata: { preco: PRECOS[nivel] },
      notification_url: urlBot + '/pagamento/aviso?source_news=webhooks',
      back_urls: { success: 'https://facincanitech.github.io/musecall/', pending: 'https://facincanitech.github.io/musecall/', failure: 'https://facincanitech.github.io/musecall/' },
      // Sem boleto (leva dias) e sem parcelar uma mensalidade.
      payment_methods: { installments: 1, excluded_payment_types: [{ id: 'ticket' }] },
      expires: true, expiration_date_to: new Date(Date.now() + 3 * UM_DIA).toISOString(),
    }, `${gid}-${nivel}-${Date.now()}`);
    if (!/^https:\/\/([\w-]+\.)*mercadopago\.com(\.br)?\//.test(j.init_point || '')) throw new Error('Mercado Pago: sem link');
    return j.init_point;
  }

  // Pix direto, com o QR code pra mostrar no site. Vale 30 min.
  async function criarPix(gid, nivel, email) {
    if (!PRECOS[nivel]) throw new Error('plano desconhecido');
    const j = await pedir('/v1/payments', {
      transaction_amount: PRECOS[nivel], description: `MuseCall ${NOMES[nivel]}, ${DIAS} dias`, payment_method_id: 'pix', payer: { email },
      external_reference: `musecall:${gid}:${nivel}`, metadata: { preco: PRECOS[nivel] },
      notification_url: urlBot + '/pagamento/aviso?source_news=webhooks',
      date_of_expiration: new Date(Date.now() + 30 * 60 * 1000).toISOString().replace('Z', '+00:00'),
    }, randomUUID());
    const d = j.point_of_interaction?.transaction_data;
    if (!d?.qr_code || !d.qr_code_base64) throw new Error('Mercado Pago: sem QR code');
    return { codigo: d.qr_code, qr: d.qr_code_base64, vence: Date.now() + 30 * 60 * 1000 };
  }

  // p: o pagamento como a API devolve. Cada um vale uma vez só.
  function aplicar(p, agora = Date.now()) {
    const [, gid, nivel] = REF.exec(p?.external_reference || '') || [];
    if (!gid || !/^\d+$/.test(String(p.id))) return null;
    const plano = servidores[gid]?.plano;
    const feito = plano?.pagamentos?.[p.id];
    if (p.status === 'approved') {
      if (feito || (!servidores[gid] && !temServidor(gid))) return null;
      if (p.live_mode === false || p.currency_id !== 'BRL' || !(p.transaction_amount >= Number(p.metadata?.preco || PRECOS[nivel]))) {
        log('pagamento recusado na conferência', p.id, '| servidor', gid);
        return null;
      }
      const pl = ((servidores[gid] ||= {}).plano ||= {});
      const ate = somarDias(pl, nivel, DIAS, 'mercadopago', agora);
      (pl.pagamentos ||= {})[p.id] = { em: agora, nivel };
      salvarServidores();
      log('pagamento', p.id, `aprovado: ${NOMES[nivel]} +${DIAS}`, 'dias | servidor', gid);
      aoMudar(gid, 'pago', nivel, ate);
      return 'pago';
    }
    if (['refunded', 'charged_back'].includes(p.status) && feito && !feito.devolvido) {
      feito.devolvido = true;
      tirarDias(plano, nivel, DIAS, agora);
      salvarServidores();
      log('pagamento', p.id, `devolvido: ${NOMES[nivel]} -${DIAS}`, 'dias | servidor', gid);
      aoMudar(gid, 'devolvido', nivel);
      return 'devolvido';
    }
    return null;
  }

  const verUm = async (id) => aplicar(await pedir('/v1/payments/' + id));

  // Os que mudaram nos últimos 7 dias: pega o que o aviso perdeu.
  async function verTodos() {
    if (!real && !(await conferir())) return 0;
    let n = 0;
    for (let de = 0; de < 500; de += 50) {
      const j = await pedir(`/v1/payments/search?sort=date_last_updated&criteria=desc&range=date_last_updated&begin_date=NOW-7DAYS&end_date=NOW&limit=50&offset=${de}`);
      const lista = j.results || [];
      for (const p of lista) if (aplicar(p)) n++;
      if (lista.length < 50) break;
    }
    return n;
  }

  // POST /pagamento/aviso. Responde na hora (o Mercado Pago repete se demorar).
  // Aberto a qualquer um: no máximo 60 consultas por minuto.
  let minuto = 0, vistos = 0;
  async function atender(req, res) {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/pagamento/aviso') return false;
    let txt = '';
    for await (const c of req) { txt += c; if (txt.length > 5000) break; }
    res.writeHead(200);
    res.end();
    let corpo = {};
    try { corpo = JSON.parse(txt) || {}; } catch { /* vem na URL também */ }
    const tipo = corpo.type || url.searchParams.get('type');
    const id = String(corpo.data?.id || url.searchParams.get('data.id') || '');
    if (!real || req.method !== 'POST' || tipo !== 'payment' || !/^\d{1,20}$/.test(id)) return true;
    const m = Math.floor(Date.now() / 60000);
    if (m !== minuto) { minuto = m; vistos = 0; }
    if (++vistos <= 60) verUm(id).catch((e) => log('aviso de pagamento falhou', e.message));
    return true;
  }

  return { conferir, criarLink, criarPix, aplicar, verTodos, atender, real: () => real };
}
