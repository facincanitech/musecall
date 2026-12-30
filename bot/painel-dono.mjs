// O painel de cada dono de servidor (docs/painel.html): o que a IA principal faz
// automático. Sem login: o /musecall-config, que só o dono usa, dá um link com
// uma chave que vale 30 min. A chave vai depois do # (não chega em servidor
// nenhum pela URL) e, a cada pedido, o bot confere se a pessoa ainda é a dona.
import { randomBytes } from 'node:crypto';
import { ITENS, NIVEIS, gravarPermissoes, nivelDe, permissoesDe, tPerm } from './permissoes.mjs';

const VALE = 30 * 60 * 1000;
const PAGINA = 'https://facincanitech.github.io/musecall/painel.html';

export function criarPainelDono({ client, servidores, salvarServidores, full = () => true, log = () => {}, origensExtra = [], vale = VALE }) {
  const origens = new Set(['https://facincanitech.github.io', ...origensExtra]);
  const chaves = new Map(); // chave -> { gid, uid, lang, ate }

  function link(gid, uid, lang) {
    for (const [k, c] of chaves) if (c.ate < Date.now() || (c.gid === gid && c.uid === uid)) chaves.delete(k); // link novo mata o anterior
    const chave = randomBytes(24).toString('base64url');
    chaves.set(chave, { gid, uid, lang, ate: Date.now() + vale });
    return PAGINA + '#k=' + chave;
  }

  const responder = (res, status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
    return true;
  };
  const lerCorpo = (req) => new Promise((ok, erro) => {
    let txt = '';
    req.on('data', (c) => { txt += c; if (txt.length > 4000) { erro(new Error('grande')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(txt || '{}')); } catch (e) { erro(e); } });
    req.on('error', erro);
  });

  function estado({ gid, lang }, guild) {
    const s = servidores[gid] || {}; const t = tPerm(lang);
    return {
      lang, servidor: guild.name, ia: s.principal?.ia || null, full: !!full(gid), nivel: nivelDe(s), permissoes: permissoesDe(s), niveis: NIVEIS,
      grupos: Object.entries(t.grupos).map(([g, nome]) => ({ nome, itens: ITENS.filter((i) => i.grupo === g).map((i) => ({ id: i.id, nome: t.itens[i.id][0], detalhe: t.itens[i.id][1] || '', travado: !!i.travado })) })),
    };
  }

  // Atende /meu-painel; devolve false se a URL não é daqui.
  async function atender(req, res) {
    if (new URL(req.url, 'http://x').pathname !== '/meu-painel') return false;
    const o = req.headers.origin;
    if (o && origens.has(o)) {
      res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin');
      res.setHeader('access-control-allow-headers', 'authorization, content-type');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    const chave = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const c = chaves.get(chave);
    const guild = c && client.guilds.cache.get(c.gid);
    if (!c || c.ate < Date.now() || !guild || guild.ownerId !== c.uid) { chaves.delete(chave); return responder(res, 401, { erro: 'link' }); }
    if (req.method === 'GET') return responder(res, 200, estado(c, guild));
    if (req.method !== 'POST') return responder(res, 405, { erro: 'metodo' });
    if (!full(c.gid)) return responder(res, 403, { erro: 'plano' }); // no Grátis não tem IA principal
    let corpo;
    try { corpo = await lerCorpo(req); } catch { return responder(res, 400, { erro: 'pedido' }); }
    if (!gravarPermissoes((servidores[c.gid] ||= {}), corpo?.permissoes)) return responder(res, 400, { erro: 'pedido' });
    salvarServidores();
    log('painel do dono: permissões da IA | servidor', c.gid, '|', nivelDe(servidores[c.gid]));
    return responder(res, 200, estado(c, guild));
  }
  return { link, atender };
}
