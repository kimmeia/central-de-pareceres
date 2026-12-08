// Testa a função «equipe» no Node, com a Supabase simulada (nada sai do computador).
// Rodar: node testes/teste-equipe.mjs
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const BASE = 'https://exemplo.supabase.co';
const ADM = '11111111-1111-4111-8111-111111111111';
const ED = '22222222-2222-4222-8222-222222222222';
const OUTRO = '33333333-3333-4333-8333-333333333333';
const NOVO = '44444444-4444-4444-8444-444444444444';

const ambiente = {
  SUPABASE_URL: BASE,
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_teste' }),
};
globalThis.__CP_TESTE__ = true;
globalThis.Deno = { env: { get: (k) => ambiente[k] } };

const perfis = {
  [ADM]: { id: ADM, email: 'adm@exemplo.invalid', nome: 'Adm', papel: 'admin', todas: true, instituicoes: [], ativo: true },
  [ED]: { id: ED, email: 'ed@exemplo.invalid', nome: 'Ed', papel: 'editar', todas: true, instituicoes: [], ativo: true },
  [OUTRO]: { id: OUTRO, email: 'outro@exemplo.invalid', nome: 'Outro', papel: 'ver', todas: true, instituicoes: [], ativo: true },
};
let chamadas = [];

const json = (status, corpo) => new Response(corpo === undefined ? '' : JSON.stringify(corpo), { status });
globalThis.fetch = async (url, init = {}) => {
  const metodo = init.method || 'GET';
  const cab = init.headers || {};
  const corpo = init.body ? JSON.parse(init.body) : undefined;
  chamadas.push({ url, metodo, cab, corpo });
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') {
    if (cab.Authorization === 'Bearer tok-adm') return json(200, { id: ADM });
    if (cab.Authorization === 'Bearer tok-ed') return json(200, { id: ED });
    return json(401, { msg: 'invalid JWT' });
  }
  if (u.pathname === '/rest/v1/perfis') {
    assert.equal(cab.apikey, 'sb_secret_teste');
    assert.equal(cab.Authorization, undefined);
    const id = (u.searchParams.get('id') || '').replace('eq.', '');
    if (metodo === 'GET') return json(200, perfis[id] ? [perfis[id]] : []);
    if (metodo === 'PATCH') return json(200, perfis[id] ? [Object.assign({}, perfis[id], corpo)] : []);
  }
  if (u.pathname === '/auth/v1/admin/users' && metodo === 'POST') {
    assert.equal(cab.apikey, 'sb_secret_teste');
    assert.equal(cab.Authorization, undefined);
    if (corpo.email === 'existe@exemplo.invalid') {
      return json(422, { code: 422, error_code: 'email_exists', msg: 'A user with this email address has already been registered' });
    }
    return json(200, { id: NOVO, email: corpo.email });
  }
  if (u.pathname.startsWith('/auth/v1/admin/users/') && metodo === 'PUT') {
    assert.equal(cab.apikey, 'sb_secret_teste');
    return json(200, { id: u.pathname.split('/').pop() });
  }
  return json(404, { msg: 'rota não simulada: ' + metodo + ' ' + u.pathname });
};

const arquivo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'functions', 'equipe', 'index.ts');
const { tratar } = await import(pathToFileURL(arquivo).href);

async function pedir(corpo, o = {}) {
  chamadas = [];
  const cab = { 'Content-Type': 'application/json', apikey: 'sb_publishable_teste', origin: o.origem || 'https://kimmeia.github.io' };
  if (o.token !== null) cab.Authorization = 'Bearer ' + (o.token || 'tok-adm');
  const r = await tratar(new Request('https://x.invalid/functions/v1/equipe', {
    method: o.metodo || 'POST', headers: cab, body: o.metodo === 'OPTIONS' ? undefined : JSON.stringify(corpo),
  }));
  const t = await r.text();
  return { status: r.status, corpo: t ? JSON.parse(t) : null, cab: r.headers };
}

let ok = 0;
async function caso(nome, fn) {
  await fn();
  ok++;
  console.log('ok  ' + nome);
}

await caso('OPTIONS responde ao site com CORS', async () => {
  const r = await pedir(null, { metodo: 'OPTIONS' });
  assert.equal(r.status, 204);
  assert.equal(r.cab.get('access-control-allow-origin'), 'https://kimmeia.github.io');
});
await caso('origem estranha não ganha CORS', async () => {
  const r = await pedir({ acao: 'senha', id: OUTRO, senha: 'senha-teste' }, { origem: 'https://golpe.invalid' });
  assert.equal(r.cab.get('access-control-allow-origin'), null);
});
await caso('sem login: 401', async () => {
  const r = await pedir({ acao: 'criar' }, { token: null });
  assert.equal(r.status, 401);
});
await caso('login inválido: 401', async () => {
  const r = await pedir({ acao: 'criar' }, { token: 'lixo' });
  assert.equal(r.status, 401);
});
await caso('quem confere o login é a chave pública de quem chamou', async () => {
  await pedir({ acao: 'criar' }, { token: 'lixo' });
  assert.equal(chamadas[0].cab.apikey, 'sb_publishable_teste');
});
await caso('quem não é administração: 403', async () => {
  const r = await pedir({ acao: 'criar', email: 'a@b.co', senha: 'senha-teste', nome: 'A', papel: 'ver' }, { token: 'tok-ed' });
  assert.equal(r.status, 403);
  assert.ok(!chamadas.some((c) => c.url.includes('/admin/')));
});
await caso('cria usuário confirmado, com papel no app_metadata', async () => {
  const r = await pedir({ acao: 'criar', email: ' Maria@Exemplo.invalid ', senha: 'senha-teste', nome: '  Maria  Teste ', papel: 'editar', todas: false, instituicoes: ['hgf', 'HGF!', 'hgf'] });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  const c = chamadas.find((x) => x.url.endsWith('/auth/v1/admin/users'));
  assert.equal(c.corpo.email, 'maria@exemplo.invalid');
  assert.equal(c.corpo.email_confirm, true);
  assert.deepEqual(c.corpo.app_metadata, { papel: 'editar', todas: false, instituicoes: ['hgf'] });
  assert.deepEqual(c.corpo.user_metadata, { nome: 'Maria Teste' });
  assert.equal(r.corpo.usuario.id, NOVO);
});
await caso('administração nova fica com todas as instituições', async () => {
  await pedir({ acao: 'criar', email: 'b@exemplo.invalid', senha: 'senha-teste', nome: 'B', papel: 'admin', todas: false, instituicoes: ['hgf'] });
  const c = chamadas.find((x) => x.url.endsWith('/auth/v1/admin/users'));
  assert.deepEqual(c.corpo.app_metadata, { papel: 'admin', todas: true, instituicoes: [] });
});
await caso('e-mail repetido: mensagem em português', async () => {
  const r = await pedir({ acao: 'criar', email: 'existe@exemplo.invalid', senha: 'senha-teste', nome: 'X', papel: 'ver' });
  assert.equal(r.status, 400);
  assert.equal(r.corpo.erro, 'Já existe um usuário com este e-mail.');
});
await caso('senha curta não chega à Supabase', async () => {
  const r = await pedir({ acao: 'criar', email: 'c@exemplo.invalid', senha: '12345', nome: 'C', papel: 'ver' });
  assert.equal(r.status, 400);
  assert.ok(!chamadas.some((c) => c.url.includes('/admin/')));
});
await caso('editar sem instituição nenhuma: recusa', async () => {
  const r = await pedir({ acao: 'criar', email: 'd@exemplo.invalid', senha: 'senha-teste', nome: 'D', papel: 'editar', todas: false, instituicoes: [] });
  assert.equal(r.status, 400);
});
await caso('redefinir senha de outra pessoa', async () => {
  const r = await pedir({ acao: 'senha', id: OUTRO, senha: 'nova-senha' });
  assert.equal(r.status, 200);
  const c = chamadas.find((x) => x.metodo === 'PUT');
  assert.ok(c.url.endsWith('/auth/v1/admin/users/' + OUTRO));
  assert.deepEqual(c.corpo, { password: 'nova-senha' });
});
await caso('redefinir senha de quem não existe: 404', async () => {
  const r = await pedir({ acao: 'senha', id: NOVO, senha: 'nova-senha' });
  assert.equal(r.status, 404);
});
await caso('não tira a própria administração', async () => {
  const r = await pedir({ acao: 'alterar', id: ADM, papel: 'editar' });
  assert.equal(r.status, 400);
  assert.ok(!chamadas.some((c) => c.metodo === 'PATCH'));
});
await caso('muda papel e instituições de outra pessoa', async () => {
  const r = await pedir({ acao: 'alterar', id: OUTRO, nome: 'Outro Nome', papel: 'editar', todas: false, instituicoes: ['hgf'] });
  assert.equal(r.status, 200);
  const c = chamadas.find((x) => x.metodo === 'PATCH');
  assert.deepEqual(c.corpo, { nome: 'Outro Nome', papel: 'editar', todas: false, instituicoes: ['hgf'] });
});
await caso('não desativa o próprio acesso', async () => {
  const r = await pedir({ acao: 'ativo', id: ADM, ativo: false });
  assert.equal(r.status, 400);
});
await caso('desativa: bloqueia o login e marca o perfil', async () => {
  const r = await pedir({ acao: 'ativo', id: OUTRO, ativo: false });
  assert.equal(r.status, 200);
  assert.deepEqual(chamadas.find((x) => x.metodo === 'PUT').corpo, { ban_duration: '876000h' });
  assert.deepEqual(chamadas.find((x) => x.metodo === 'PATCH').corpo, { ativo: false });
});
await caso('reativa', async () => {
  await pedir({ acao: 'ativo', id: OUTRO, ativo: true });
  assert.deepEqual(chamadas.find((x) => x.metodo === 'PUT').corpo, { ban_duration: 'none' });
});
await caso('ação desconhecida: 400', async () => {
  const r = await pedir({ acao: 'apagar-tudo', id: OUTRO });
  assert.equal(r.status, 400);
});
await caso('sem SUPABASE_SECRET_KEYS, usa a chave antiga', async () => {
  delete ambiente.SUPABASE_SECRET_KEYS;
  ambiente.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_teste';
  const r = await pedir({ acao: 'senha', id: OUTRO, senha: 'outra-senha' });
  assert.equal(r.status, 200);
});

console.log('\n' + ok + ' conferências da função «equipe» passaram.');
