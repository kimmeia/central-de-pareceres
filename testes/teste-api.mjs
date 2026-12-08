// Testes da sessão em js/api.js (renovação, sem internet, sessão que acabou), sem servidor: o fetch é de mentira.
// Uso (na pasta app): node testes/teste-api.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const CODIGO = fs.readFileSync(path.join(AQUI, '..', 'js', 'api.js'), 'utf8');
const URL_BASE = 'https://exemplo.supabase.co';
let falhas = 0;

function montar(opcoes) {
  const guardado = new Map();
  if (opcoes.sessao) guardado.set('cp.sessao.v1', JSON.stringify(opcoes.sessao));
  const chamadas = [];
  const saidas = [];
  const janela = {
    CP_CONFIG: { url: URL_BASE, chave: 'sb_publishable_teste' },
    localStorage: {
      getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
      setItem: (k, v) => guardado.set(k, String(v)),
      removeItem: (k) => guardado.delete(k),
    },
    addEventListener: () => {},
    fetch: async (url, init) => {
      chamadas.push({ url: url.replace(URL_BASE, ''), metodo: init.method, auth: init.headers.Authorization || null });
      const r = opcoes.responder(url.replace(URL_BASE, ''), init, chamadas.length);
      if (r === 'rede') throw new TypeError('Failed to fetch');
      return { ok: r.status < 400, status: r.status, text: async () => JSON.stringify(r.corpo ?? null), json: async () => r.corpo };
    },
  };
  janela.window = janela;
  vm.runInNewContext(CODIGO, { window: janela, setTimeout, clearTimeout, Date, JSON, Math, Promise, Error, TypeError, Object, encodeURIComponent });
  janela.CPApi.aoSair((msg) => saidas.push(msg));
  return { api: janela.CPApi, chamadas, saidas, guardado };
}
const agora = () => Math.floor(Date.now() / 1000);
const vencida = { access_token: 'velho', refresh_token: 'r1', expires_at: agora() - 10, user: { id: 'u1', email: 'a@b.c' } };
const valendo = { access_token: 'bom', refresh_token: 'r1', expires_at: agora() + 3000, user: { id: 'u1', email: 'a@b.c' } };
const novaSessao = { access_token: 'novo', refresh_token: 'r2', expires_in: 3600, user: { id: 'u1', email: 'a@b.c' } };

async function caso(nome, fn) {
  try { await fn(); console.log('ok   ' + nome); } catch (e) { falhas++; console.log('FALHA ' + nome + ': ' + e.message); }
}
function igual(a, b, o) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((o || '') + ' esperava ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); }
async function erroDe(p) { try { await p; } catch (e) { return e; } throw new Error('esperava erro e deu certo'); }

await caso('token vencido e renovação recusada: sessão acaba e a tela de entrar é chamada 1 vez', async () => {
  const t = montar({ sessao: vencida, responder: (u) => (u.startsWith('/auth/v1/token') ? { status: 400, corpo: { error_code: 'refresh_token_not_found' } } : { status: 200, corpo: [] }) });
  const r = await Promise.allSettled([t.api.instituicoes(), t.api.instituicoes(), t.api.item('x')]);
  igual(r.map((x) => x.status), ['rejected', 'rejected', 'rejected']);
  igual(r.every((x) => x.reason.sessao === true), true, 'sessao');
  igual(t.saidas.length, 1, 'aoSair');
  igual(t.guardado.has('cp.sessao.v1'), false, 'sessão apagada');
});

await caso('token vencido e sem internet: erro de rede, sessão fica guardada e ninguém é deslogado', async () => {
  const t = montar({ sessao: vencida, responder: () => 'rede' });
  const e = await erroDe(t.api.instituicoes());
  igual(e.rede, true, 'rede');
  igual(t.saidas.length, 0, 'aoSair');
  igual(t.guardado.has('cp.sessao.v1'), true, 'sessão guardada');
});

await caso('token vencido e servidor fora (503): trata como sem internet', async () => {
  const t = montar({ sessao: vencida, responder: (u) => (u.startsWith('/auth/v1/token') ? { status: 503, corpo: {} } : { status: 200, corpo: [] }) });
  const e = await erroDe(t.api.instituicoes());
  igual(e.rede, true, 'rede');
  igual(t.saidas.length, 0, 'aoSair');
});

await caso('token vencido e renovação boa: segue com o token novo', async () => {
  const t = montar({ sessao: vencida, responder: (u) => (u.startsWith('/auth/v1/token') ? { status: 200, corpo: novaSessao } : { status: 200, corpo: [{ id: 'hgf' }] }) });
  const r = await t.api.instituicoes();
  igual(r, [{ id: 'hgf' }]);
  igual(t.chamadas.filter((c) => c.url.startsWith('/rest')).map((c) => c.auth), ['Bearer novo']);
  igual(JSON.parse(t.guardado.get('cp.sessao.v1')).refresh_token, 'r2', 'guardou a nova');
});

await caso('401 do banco com token valendo: renova uma vez e repete o pedido', async () => {
  const t = montar({ sessao: valendo, responder: (u, init) => {
    if (u.startsWith('/auth/v1/token')) return { status: 200, corpo: novaSessao };
    return init.headers.Authorization === 'Bearer bom' ? { status: 401, corpo: { message: 'JWT expired' } } : { status: 200, corpo: [{ id: 'ok' }] };
  } });
  igual(await t.api.instituicoes(), [{ id: 'ok' }]);
  igual(t.saidas.length, 0, 'aoSair');
});

await caso('401 do banco e renovação recusada: sessão acaba', async () => {
  const t = montar({ sessao: valendo, responder: (u) => (u.startsWith('/auth/v1/token') ? { status: 400, corpo: { error_code: 'user_banned' } } : { status: 401, corpo: { message: 'JWT expired' } }) });
  const e = await erroDe(t.api.instituicoes());
  igual(e.sessao, true, 'sessao');
  igual(t.saidas.length, 1, 'aoSair');
});

await caso('401 do banco e sem internet na renovação: erro de rede, sem deslogar', async () => {
  const t = montar({ sessao: valendo, responder: (u) => (u.startsWith('/auth/v1/token') ? 'rede' : { status: 401, corpo: { message: 'JWT expired' } }) });
  const e = await erroDe(t.api.instituicoes());
  igual(e.rede, true, 'rede');
  igual(t.saidas.length, 0, 'aoSair');
});

await caso('401 de novo depois de renovar: sessão acaba (não fica em laço)', async () => {
  const t = montar({ sessao: valendo, responder: (u) => (u.startsWith('/auth/v1/token') ? { status: 200, corpo: novaSessao } : { status: 401, corpo: {} }) });
  const e = await erroDe(t.api.instituicoes());
  igual(e.sessao, true, 'sessao');
  igual(t.chamadas.filter((c) => c.url.startsWith('/rest')).length, 2, 'tentou 2 vezes');
  igual(t.saidas.length, 1, 'aoSair');
});

await caso('entrar de novo depois que a sessão acabou: o próximo fim de sessão avisa de novo', async () => {
  let fase = 1;
  const t = montar({ sessao: vencida, responder: (u) => {
    if (u.includes('grant_type=password')) return { status: 200, corpo: { access_token: 'x', refresh_token: 'r9', expires_in: -5, user: { id: 'u1', email: 'a@b.c' } } };
    if (u.startsWith('/auth/v1/token')) return { status: 400, corpo: {} };
    return { status: 200, corpo: [] };
  } });
  await erroDe(t.api.instituicoes());
  igual(t.saidas.length, 1, 'primeira saída');
  await t.api.entrar('a@b.c', 'segredo');
  fase = 2;
  await erroDe(t.api.instituicoes()); // token já vencido e a renovação recusa
  igual(t.saidas.length, 2, 'segunda saída');
  igual(fase, 2);
});

await caso('erro do banco com código: mensagem simples, motivo e dica guardados', async () => {
  const t = montar({ sessao: valendo, responder: () => ({ status: 400, corpo: { code: 'P0001', message: 'conflito', hint: 'hgf-1' } }) });
  const e = await erroDe(t.api.salvarItens([]));
  igual([e.motivo, e.dica, e.codigo, e.message], ['conflito', 'hgf-1', 'P0001', 'Não deu certo (erro 400). Tente de novo.']);
});

console.log(falhas ? '\n' + falhas + ' FALHA(S)' : '\nTUDO CERTO');
process.exit(falhas ? 1 : 0);
