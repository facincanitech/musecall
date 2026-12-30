// Painel do dono do MuseCall: a página docs/admin.html fala com o bot por aqui.
// Mostra os servidores onde o bot está e troca o plano de cada um:
// Grátis, teste do Plus (mesmo se já usou), Plus ou Pro por N dias, ou parceiro.
// Entra com a senha do painel (PAINEL_SENHA no .env e no Render), que vai no
// cabeçalho Authorization (nunca na URL). 5 senhas erradas: o IP espera 15 min.
// Nada de segredo sai daqui: só ids, nomes, contagens e o plano.
import { createHash, timingSafeEqual } from 'node:crypto';
import { TESTE, UM_DIA, somarDias, tirarDias } from './planos.mjs';
import { usoDoMes } from './cota.mjs';

const ORIGENS = new Set(['https://facincanitech.github.io']);
const ERROS_MAX = 5;
const ESPERA = 15 * 60 * 1000;
const hash = (s) => createHash('sha256').update(String(s)).digest();

export function criarPainel({ botsEm = () => [], suporte = null, tickets = null, senha, client, servidores, salvarServidores, planoDo, vozPronta = () => false, pontes = new Map(), log = () => {}, aoLiberarTeste = () => {}, origensExtra = [] }) {
  if (!senha || String(senha).length < 20) return null; // senha curta: painel desligado
  const alvo = hash(senha);
  const origens = new Set([...ORIGENS, ...origensExtra]);
  const erros = new Map(); // ip -> { n, ate }

  function cors(req, res) {
    const o = req.headers.origin;
    if (!o || !origens.has(o)) return;
    res.setHeader('access-control-allow-origin', o);
    res.setHeader('vary', 'origin');
    res.setHeader('access-control-allow-headers', 'authorization, content-type');
    res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    res.setHeader('access-control-max-age', '600');
  }
  const responder = (res, status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
  };
  const ipDe = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();

  // Senha certa? Conta os erros por IP e trava depois de 5.
  function entrou(req) {
    const ip = ipDe(req);
    const e = erros.get(ip);
    if (e && e.n >= ERROS_MAX && Date.now() < e.ate) return 'travado';
    const veio = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (veio && timingSafeEqual(hash(veio), alvo)) { erros.delete(ip); return 'ok'; }
    const n = (e && Date.now() < e.ate ? e.n : 0) + 1;
    erros.set(ip, { n, ate: Date.now() + ESPERA });
    if (erros.size > 5000) erros.delete(erros.keys().next().value);
    log('painel: senha errada', n >= ERROS_MAX ? '(IP travado por 15 min)' : '');
    return 'errada';
  }

  function lista() {
    return [...client.guilds.cache.values()].map((g) => {
      const s = servidores[g.id] || {};
      const pl = planoDo(g.id);
      const call = [...pontes.values()].find((e) => e.voz.guild.id === g.id && e.conexao);
      return {
        id: g.id, bots: botsEm(g.id), nome: g.name, icone: g.iconURL?.({ size: 64 }) || null, membros: g.memberCount || 0, entrou: g.joinedTimestamp || null,
        plano: pl.tipo, ate: pl.ate || null, testeUsado: !!s.plano?.teste,
        principal: !!s.principal && pl.tipo !== 'gratis', guardiao: !!s.guardiao?.ligado && pl.tipo !== 'gratis', naCall: !!call, voz: { natural: Math.round(usoDoMes(s).natural / 60), basica: Math.round(usoDoMes(s).basica / 60) }, muses: call ? call.ponte.muses().length : 0,
      };
    }).sort((a, b) => b.membros - a.membros);
  }

  // acao: o plano novo. 'plus' ou 'pro' levam os dias, e somam se já for o atual.
  // 'pro' num parceiro ou num Plus: quando acabar, volta a valer o que ele tinha.
  function liberar(gid, acao, dias) {
    if (!client.guilds.cache.has(gid)) return { erro: 'Servidor não encontrado (o bot não está nele).' };
    const s = (servidores[gid] ||= {});
    const p = (s.plano ||= {});
    const agora = Date.now();
    // Tira o Pro; o Plus que esperava ele acabar começa agora.
    const semPro = () => { if (p.pro) tirarDias(p, 'pro', Math.max(0, p.pro.ate - agora) / UM_DIA, agora); delete p.pro; };
    if (acao === 'teste') {
      delete p.plus;
      delete p.pro;
      p.parceiro = false;
      p.teste = { inicio: agora, fim: agora + TESTE, via: 'painel' };
      p.avisos = {};
    } else if (acao === 'plus' || acao === 'pro') {
      const d = Math.round(Number(dias));
      if (!(d >= 1 && d <= 3660)) return { erro: 'Dias: de 1 a 3660.' };
      if (acao === 'plus') { semPro(); p.parceiro = false; }
      somarDias(p, acao, d, 'painel', agora);
    } else if (acao === 'parceiro') {
      semPro();
      p.parceiro = true;
    } else if (acao === 'gratis') {
      delete p.plus;
      delete p.pro;
      p.parceiro = false;
      if (p.teste && p.teste.fim > agora) p.teste.fim = agora;
    } else {
      return { erro: 'Ação desconhecida.' };
    }
    salvarServidores();
    log('painel:', acao, ['plus', 'pro'].includes(acao) ? '+' + Math.round(Number(dias)) + ' dias' : '', '| servidor', gid);
    if (acao === 'teste') aoLiberarTeste(gid, p.teste.fim);
    return { ok: true, plano: planoDo(gid) };
  }

  const lerCorpo = (req) => new Promise((ok, erro) => {
    let txt = '';
    req.on('data', (c) => { txt += c; if (txt.length > 2000) { erro(new Error('grande')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(txt || '{}')); } catch (e) { erro(e); } });
    req.on('error', erro);
  });

  // Atende /painel/...; devolve false se a URL não é do painel.
  return async function atender(req, res) {
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith('/painel/')) return false;
    cors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    const e = entrou(req);
    if (e === 'travado') { responder(res, 429, { erro: 'Muitas senhas erradas. Espere 15 minutos.' }); return true; }
    if (e !== 'ok') { responder(res, 401, { erro: 'Senha errada.' }); return true; }
    if (req.method === 'GET' && url.pathname === '/painel/servidores') { responder(res, 200, { servidores: lista(), vozPronta: vozPronta(), suporte: suporte?.resumo() || null }); return true; }
    if (req.method === 'POST' && url.pathname === '/painel/suporte' && suporte) {
      let corpo;
      try { corpo = await lerCorpo(req); } catch { responder(res, 400, { erro: 'Pedido inválido.' }); return true; }
      const r = corpo.acao === 'gerar' ? await suporte.gerar(corpo.nome) : corpo.acao === 'cortar' ? await suporte.cortar() : { erro: 'Ação desconhecida.' };
      responder(res, r.erro ? 400 : 200, r);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/painel/fechar-tickets' && tickets) {
      const n = await tickets.fecharTodos();
      log('painel: tickets encerrados', n);
      responder(res, 200, { ok: true, fechados: n });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/painel/plano') {
      let corpo;
      try { corpo = await lerCorpo(req); } catch { responder(res, 400, { erro: 'Pedido inválido.' }); return true; }
      const r = liberar(String(corpo.servidor || ''), String(corpo.acao || ''), corpo.dias);
      responder(res, r.erro ? 400 : 200, r);
      return true;
    }
    responder(res, 404, { erro: 'Não existe.' });
    return true;
  };
}
