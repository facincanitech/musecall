// Põe o MuseCall Bot no ar no Render grátis, ou atualiza:
//   node publicar.mjs
// Precisa no bot\.env: RENDER_API_KEY (Render > Account Settings > API Keys),
// DISCORD_TOKEN, SUPABASE_URL e SUPABASE_SECRET_KEY. Os segredos vão do .env
// direto para as variáveis do serviço, sem aparecer na tela.
// O Render pega o código do GitHub (repositório público): mande o push antes.
import { CHAVES_OUVIDO } from './ouvidos.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = path.dirname(fileURLToPath(import.meta.url));
const ARQ_ENV = path.join(PASTA, '.env');
process.loadEnvFile(ARQ_ENV);

const SERVICO = 'musecall-bot';
const REPO = 'https://github.com/facincanitech/musecall';
const REGIAO = 'virginia'; // perto do Discord (leste dos EUA)
const env = (k) => (process.env[k] || '').trim();

const CHAVE = env('RENDER_API_KEY');
if (!CHAVE) {
  console.log('Falta RENDER_API_KEY no bot\\.env (Render > Account Settings > API Keys > Create API Key).');
  process.exit(1);
}

function variaveis() {
  const v = {
    NODE_VERSION: '24',
    DISCORD_TOKEN: env('DISCORD_TOKEN'),
    SUPABASE_URL: env('SUPABASE_URL'),
    SUPABASE_SECRET_KEY: env('SUPABASE_SECRET_KEY'),
  };
  const faltam = Object.keys(v).filter((k) => !v[k]);
  if (faltam.length) {
    console.log('Faltam no bot\\.env:', faltam.join(', '));
    process.exit(1);
  }
  // Transcrição da call (a fila do ouvidos.mjs): sem nenhuma, o bot só fala.
  for (const k of CHAVES_OUVIDO) if (env(k)) v[k] = env(k);
  // Voz de cada Muse (Fish Audio, modelo grátis): sem ela, todos falam na voz do Edge.
  if (env('FISH_API_KEY')) v.FISH_API_KEY = env('FISH_API_KEY');
  // Servidores parceiros (Plus sem pagar), o servidor do suporte (/musecall-ticket)
  // e a senha do painel do site (docs/admin.html).
  for (const k of ['PARCEIROS', 'SEM_TESTE', 'SUPORTE_SERVIDOR', 'PAINEL_SENHA', 'RESEND_API_KEY', 'SUPORTE_EMAIL', 'GUARDIAO_TOKEN', 'MERCADOPAGO_ACCESS_TOKEN', 'FISH_MODELO']) if (env(k)) v[k] = env(k);
  console.log('Variáveis:', Object.keys(v).join(', '));
  return Object.entries(v).map(([key, value]) => ({ key, value }));
}

async function render(metodo, caminho, corpo) {
  const r = await fetch('https://api.render.com/v1' + caminho, {
    method: metodo,
    headers: { Authorization: 'Bearer ' + CHAVE, Accept: 'application/json', ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  if (!r.ok) {
    let msg = texto.slice(0, 300);
    try { msg = JSON.parse(texto).message || msg; } catch {}
    console.log(`O Render recusou ${metodo} ${caminho.split('?')[0]}: ${r.status} ${msg}`);
    process.exit(1);
  }
  return texto ? JSON.parse(texto) : null;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const desembrulha = (x, k) => (x && x[k]) || x;

async function acharServico(dono) {
  const lista = await render('GET', `/services?name=${SERVICO}&ownerId=${dono}&limit=20`) || [];
  return lista.map((x) => desembrulha(x, 'service')).find((s) => s.name === SERVICO) || null;
}

async function criarServico(dono) {
  const r = await render('POST', '/services', {
    type: 'web_service', name: SERVICO, ownerId: dono,
    repo: REPO, branch: 'main', autoDeployTrigger: 'commit',
    // Mudança só no site (docs/) não reinicia o bot: só o bot e o que ele usa do site.
    buildFilter: { paths: ['bot/**', 'docs/sala.js', 'docs/mqtt.js', 'docs/supa.js', 'docs/voz.js'], ignoredPaths: [] },
    envVars: variaveis(),
    serviceDetails: {
      runtime: 'node', plan: 'free', region: REGIAO, healthCheckPath: '/saude',
      envSpecificDetails: { buildCommand: 'cd bot && npm ci', startCommand: 'node bot/musecall-bot.mjs' },
    },
  });
  console.log(`Serviço criado no Render: ${SERVICO} (grátis, ${REGIAO})`);
  return desembrulha(r, 'service');
}

async function ultimaPublicacao(sid) {
  const lista = await render('GET', `/services/${sid}/deploys?limit=1`) || [];
  return lista.length ? desembrulha(lista[0], 'deploy') : {};
}

async function esperarLigar(sid, antes) {
  const inicio = Date.now();
  let visto = null;
  while (Date.now() - inicio < 20 * 60 * 1000) {
    const d = await ultimaPublicacao(sid);
    if (antes && d.id === antes) { await espera(5000); continue; }
    if (d.status !== visto) {
      console.log(`  [${Math.round((Date.now() - inicio) / 1000)}s] ${d.status}`);
      visto = d.status;
    }
    if (d.status === 'live') return true;
    if (['build_failed', 'update_failed', 'canceled', 'pre_deploy_failed', 'deactivated'].includes(d.status)) {
      console.log(`Falhou: veja o log em https://dashboard.render.com (serviço ${SERVICO} > Logs).`);
      return false;
    }
    await espera(10000);
  }
  console.log('Demorou mais de 20 min: veja no painel do Render.');
  return false;
}

// Guarda o endereço no .env: o bot do PC confere ele antes de ligar.
function lembrarEndereco(url) {
  let texto = fs.readFileSync(ARQ_ENV, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('BOT_NA_NUVEM=')).join('\n');
  fs.writeFileSync(ARQ_ENV, texto + '\nBOT_NA_NUVEM=' + url + '\n');
}

const donos = await render('GET', '/owners?limit=20') || [];
const dono = donos.length ? desembrulha(donos[0], 'owner').id : '';
if (!dono) {
  console.log('O Render não mostrou nenhum workspace para esta chave.');
  process.exit(1);
}

let servico = await acharServico(dono);
let antes = '';
if (servico) {
  antes = (await ultimaPublicacao(servico.id)).id || '';
  await render('PUT', `/services/${servico.id}/env-vars`, variaveis());
  await render('POST', `/services/${servico.id}/deploys`, { clearCache: 'do_not_clear' });
  console.log('Variáveis gravadas e publicação pedida.');
} else {
  servico = await criarServico(dono);
}

const url = (servico.serviceDetails?.url || `https://${SERVICO}.onrender.com`).replace(/\/+$/, '');
lembrarEndereco(url);
console.log(`Acompanhando ${url} ...`);
if (await esperarLigar(servico.id, antes)) {
  for (let i = 0; i < 12; i++) {
    const s = await fetch(url + '/saude', { signal: AbortSignal.timeout(30000) }).then((r) => r.json()).catch(() => null);
    if (s?.pronto) { console.log(`No ar e conectado no Discord: ${url}`); process.exit(0); }
    await espera(5000);
  }
  console.log(`No ar (${url}), mas ainda não conectou no Discord: veja o log no painel do Render.`);
}
