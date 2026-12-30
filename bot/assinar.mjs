// A assinatura do MuseCall Plus pelo site (docs/assinar.html): o Pix com QR code na
// própria página ou o link do cartão. Quem libera é o pagamento conferido no
// Mercado Pago (pagamento.mjs), nunca esta página.
// - Só vende pra servidor onde o Plus já está: ninguém paga por nada.
// - O e-mail só vai pro Mercado Pago (o Pix exige): não fica guardado nem no diário.
const ORIGENS = ['https://facincanitech.github.io'];
const VALE_PIX = 25 * 60 * 1000; // o QR vale 30 min: até aqui, devolve o mesmo
const POR_MINUTO = 30; // consultas ao Mercado Pago, somando todo mundo

export function criarAssinar({ client, botsEm = () => [], planoDo, pagamento, preco, idiomaServ = () => 'pt', voltaPronta = async () => false, app = () => '', log = () => {}, origensExtra = [] }) {
  const origens = new Set([...ORIGENS, ...origensExtra]);
  const abertos = new Map(); // "servidor|e-mail" -> { hora, pix }
  const porIp = new Map();
  let minuto = 0, total = 0;

  const responder = (res, status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
    return true;
  };
  async function lerCorpo(req) {
    let txt = '';
    for await (const c of req) { txt += c; if (txt.length > 9000) throw new Error('grande'); }
    return JSON.parse(txt || '{}') || {};
  }
  function passou(req, limite) {
    const m = Math.floor(Date.now() / 60000);
    if (m !== minuto) { minuto = m; total = 0; porIp.clear(); }
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '?').split(',')[0].trim();
    const n = (porIp.get(ip) || 0) + 1;
    porIp.set(ip, n);
    return n <= limite;
  }
  function estado(gid) {
    const g = client.guilds.cache.get(gid);
    if (!g) return { bot: false, vende: pagamento.real(), preco };
    const pl = planoDo(gid);
    return { bot: true, nome: g.name, icone: g.iconURL?.({ size: 128 }) || null, lang: idiomaServ(g), liberado: pl.tipo !== 'gratis', plano: pl.tipo, ate: pl.ate || null, vende: pagamento.real(), preco };
  }

  return async function atender(req, res) {
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith('/assinar/')) return false;
    const o = req.headers.origin;
    if (o && origens.has(o)) {
      res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin');
      res.setHeader('access-control-allow-headers', 'content-type');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    if (!passou(req, 60)) return responder(res, 429, { erro: 'calma' });
    if (req.method === 'GET' && url.pathname === '/assinar/inicio') return responder(res, 200, { app: app(), volta: await voltaPronta().catch(() => false), preco, vende: pagamento.real() });
    if (req.method === 'GET' && url.pathname === '/assinar/estado') {
      const gid = url.searchParams.get('s') || '';
      return /^\d{5,25}$/.test(gid) ? responder(res, 200, estado(gid)) : responder(res, 400, { erro: 'servidor' });
    }
    if (req.method !== 'POST' || !['/assinar/lista', '/assinar/pix', '/assinar/cartao'].includes(url.pathname)) return responder(res, 404, { erro: 'nada' });
    let corpo;
    try { corpo = await lerCorpo(req); } catch { return responder(res, 400, { erro: 'pedido' }); }
    // Os servidores de quem entrou com o Discord: quais bots estão em cada um e o plano.
    if (url.pathname === '/assinar/lista') {
      const ids = (Array.isArray(corpo.ids) ? corpo.ids : []).slice(0, 200).map(String).filter((x) => /^\d{5,25}$/.test(x));
      const servidores = {};
      for (const id of ids) {
        const bots = botsEm(id);
        if (bots.length) { const pl = planoDo(id); servidores[id] = { bots, plano: pl.tipo, ate: pl.ate || null }; }
      }
      return responder(res, 200, { servidores });
    }
    const gid = String(corpo.servidor || '');
    const e = /^\d{5,25}$/.test(gid) ? estado(gid) : { bot: false };
    if (!e.bot) return responder(res, 409, { erro: 'semBot' });
    if (e.plano === 'parceiro') return responder(res, 409, { erro: 'jaTem' });
    if (!pagamento.real()) return responder(res, 503, { erro: 'semVenda' });
    const pix = url.pathname === '/assinar/pix';
    const email = String(corpo.email || '').trim().toLowerCase();
    if (pix && !/^[^\s@<>"]{1,64}@[^\s@<>"]{1,100}\.[a-z]{2,24}$/.test(email)) return responder(res, 400, { erro: 'email' });
    const chave = gid + '|' + email, antes = pix && abertos.get(chave);
    if (antes && Date.now() - antes.hora < VALE_PIX) return responder(res, 200, antes.pix);
    if (++total > POR_MINUTO) return responder(res, 429, { erro: 'calma' });
    try {
      if (!pix) return responder(res, 200, { url: await pagamento.criarLink(gid, 'plus') });
      const r = await pagamento.criarPix(gid, 'plus', email);
      for (const [k, x] of abertos) if (Date.now() - x.hora >= VALE_PIX) abertos.delete(k);
      abertos.set(chave, { hora: Date.now(), pix: r });
      log('Pix criado pelo site | servidor', gid);
      return responder(res, 200, r);
    } catch (err) {
      log('assinar pelo site falhou', pix ? 'pix' : 'cartão', err.message);
      return responder(res, 502, { erro: 'mercadopago' });
    }
  };
}
