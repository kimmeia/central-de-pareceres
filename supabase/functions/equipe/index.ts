// Central de Pareceres: a administração cuida da equipe.
// Ações: criar usuário (sem confirmar e-mail), redefinir senha, mudar o que a pessoa
// pode fazer e desativar ou reativar o acesso.
// Quem chama precisa estar logado e ser administração ativa: isso é conferido aqui
// dentro (a função sobe com verify_jwt desligado porque as chaves novas da Supabase
// não são JWT).

type Json = Record<string, unknown>;

const ORIGENS = ['https://kimmeia.github.io', 'http://127.0.0.1:5280', 'http://localhost:5280'];
const PAPEIS = ['admin', 'editar', 'ver'];
const SENHA_MIN = 6;
const SENHA_MAX = 72;
const BLOQUEIO = '876000h'; // 100 anos: desativado até alguém reativar
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID_INST = /^[a-z0-9-]{1,30}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function env(nome: string): string {
  return Deno.env.get(nome) ?? '';
}

function chaveSecreta(): string {
  const brutas = env('SUPABASE_SECRET_KEYS');
  if (brutas) {
    try {
      const k = JSON.parse(brutas);
      if (k && typeof k.default === 'string' && k.default) return k.default;
    } catch (_e) {
      // segue para a chave antiga
    }
  }
  return env('SUPABASE_SERVICE_ROLE_KEY');
}

function cabecalhos(origem: string | null): Record<string, string> {
  const h: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin',
  };
  if (origem && ORIGENS.includes(origem)) h['Access-Control-Allow-Origin'] = origem;
  return h;
}

function texto(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function listaInst(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const ok = v.filter((x) => typeof x === 'string' && ID_INST.test(x)) as string[];
  return Array.from(new Set(ok)).slice(0, 100);
}

async function lerJson(r: Response): Promise<Json | Json[] | null> {
  const t = await r.text();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch (_e) {
    return { msg: t };
  }
}

function erroAuth(d: unknown, padrao: string): string {
  const o = (d && typeof d === 'object' ? d : {}) as Json;
  const cod = String(o.error_code ?? o.code ?? '');
  const msg = String(o.msg ?? o.message ?? o.error_description ?? '');
  if (cod === 'email_exists' || /already (been )?registered/i.test(msg)) return 'Já existe um usuário com este e-mail.';
  if (cod === 'weak_password') return 'Senha fraca: use pelo menos ' + SENHA_MIN + ' caracteres.';
  if (cod === 'email_address_invalid' || (cod === 'validation_failed' && /email/i.test(msg))) return 'E-mail inválido.';
  if (cod === 'user_not_found') return 'Usuário não encontrado.';
  return padrao;
}

export async function tratar(req: Request): Promise<Response> {
  const cab = cabecalhos(req.headers.get('origin'));
  const responder = (status: number, corpo: Json) =>
    new Response(JSON.stringify(corpo), {
      status,
      headers: { ...cab, 'Content-Type': 'application/json; charset=utf-8' },
    });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cab });
  if (req.method !== 'POST') return responder(405, { erro: 'Use POST.' });

  const base = env('SUPABASE_URL');
  const secreta = chaveSecreta();
  if (!base || !secreta) return responder(500, { erro: 'Servidor sem configuração.' });

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return responder(401, { erro: 'Entre de novo para continuar.' });

  const admin = (metodo: string, caminho: string, corpo: Json) =>
    fetch(base + caminho, {
      method: metodo,
      headers: { apikey: secreta, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  const rest = (caminho: string, metodo = 'GET', corpo?: Json) =>
    fetch(base + '/rest/v1/' + caminho, {
      method: metodo,
      headers: { apikey: secreta, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  const perfilDe = async (id: string): Promise<Json | null> => {
    const r = await rest('perfis?select=id,email,nome,papel,todas,instituicoes,ativo&id=eq.' + encodeURIComponent(id));
    if (!r.ok) throw new Error('perfis ' + r.status);
    const linhas = (await lerJson(r)) as Json[] | null;
    return linhas && linhas.length ? linhas[0] : null;
  };

  try {
    // Quem está chamando?
    const rEu = await fetch(base + '/auth/v1/user', {
      headers: { apikey: req.headers.get('apikey') || secreta, Authorization: 'Bearer ' + token },
    });
    if (!rEu.ok) return responder(401, { erro: 'Sua sessão acabou. Entre de novo.' });
    const eu = (await lerJson(rEu)) as Json | null;
    const meuId = String(eu?.id ?? '');
    const meu = UUID.test(meuId) ? await perfilDe(meuId) : null;
    if (!meu || meu.ativo !== true || meu.papel !== 'admin') {
      return responder(403, { erro: 'Só a administração mexe na equipe.' });
    }

    let corpo: Json;
    try {
      corpo = (await req.json()) as Json;
    } catch (_e) {
      return responder(400, { erro: 'Pedido inválido.' });
    }
    if (!corpo || typeof corpo !== 'object') return responder(400, { erro: 'Pedido inválido.' });
    const acao = String(corpo.acao ?? '');

    if (acao === 'criar') {
      const email = texto(corpo.email, 200).toLowerCase();
      const senha = typeof corpo.senha === 'string' ? corpo.senha : '';
      const nome = texto(corpo.nome, 80);
      const papel = String(corpo.papel ?? '');
      let todas = corpo.todas !== false;
      let insts = listaInst(corpo.instituicoes);
      if (!nome) return responder(400, { erro: 'Escreva o nome.' });
      if (!EMAIL.test(email)) return responder(400, { erro: 'E-mail inválido.' });
      if (senha.length < SENHA_MIN) return responder(400, { erro: 'A senha precisa de pelo menos ' + SENHA_MIN + ' caracteres.' });
      if (senha.length > SENHA_MAX) return responder(400, { erro: 'Senha longa demais (até ' + SENHA_MAX + ' caracteres).' });
      if (!PAPEIS.includes(papel)) return responder(400, { erro: 'Escolha o que a pessoa pode fazer.' });
      if (papel === 'admin' || todas) {
        todas = true;
        insts = [];
      } else if (!insts.length) {
        return responder(400, { erro: 'Escolha pelo menos uma instituição.' });
      }
      const r = await admin('POST', '/auth/v1/admin/users', {
        email,
        password: senha,
        email_confirm: true,
        user_metadata: { nome },
        app_metadata: { papel, todas, instituicoes: insts },
      });
      const d = await lerJson(r);
      if (!r.ok) {
        return responder(r.status >= 500 ? 502 : 400, { erro: erroAuth(d, 'Não deu para criar o usuário.') });
      }
      const id = String((d as Json | null)?.id ?? '');
      return responder(200, { ok: true, usuario: { id, email, nome, papel, todas, instituicoes: insts, ativo: true } });
    }

    const id = String(corpo.id ?? '');
    if (!UUID.test(id)) return responder(400, { erro: 'Usuário inválido.' });

    if (acao === 'senha') {
      const senha = typeof corpo.senha === 'string' ? corpo.senha : '';
      if (senha.length < SENHA_MIN) return responder(400, { erro: 'A senha precisa de pelo menos ' + SENHA_MIN + ' caracteres.' });
      if (senha.length > SENHA_MAX) return responder(400, { erro: 'Senha longa demais (até ' + SENHA_MAX + ' caracteres).' });
      if (!(await perfilDe(id))) return responder(404, { erro: 'Usuário não encontrado.' });
      const r = await admin('PUT', '/auth/v1/admin/users/' + id, { password: senha });
      if (!r.ok) {
        const d = await lerJson(r);
        return responder(r.status >= 500 ? 502 : 400, { erro: erroAuth(d, 'Não deu para trocar a senha.') });
      }
      return responder(200, { ok: true });
    }

    if (acao === 'alterar') {
      const alvo = await perfilDe(id);
      if (!alvo) return responder(404, { erro: 'Usuário não encontrado.' });
      const mudar: Json = {};
      if ('nome' in corpo) {
        const nome = texto(corpo.nome, 80);
        if (!nome) return responder(400, { erro: 'Escreva o nome.' });
        mudar.nome = nome;
      }
      const papel = 'papel' in corpo ? String(corpo.papel) : String(alvo.papel);
      if (!PAPEIS.includes(papel)) return responder(400, { erro: 'Escolha o que a pessoa pode fazer.' });
      if (id === meuId && papel !== 'admin') {
        return responder(400, { erro: 'Você não pode tirar a sua própria administração.' });
      }
      if ('papel' in corpo) mudar.papel = papel;
      if (papel === 'admin') {
        mudar.todas = true;
        mudar.instituicoes = [];
      } else if ('todas' in corpo || 'instituicoes' in corpo) {
        const todas = corpo.todas !== false;
        const insts = todas ? [] : listaInst(corpo.instituicoes);
        if (!todas && !insts.length) return responder(400, { erro: 'Escolha pelo menos uma instituição.' });
        mudar.todas = todas;
        mudar.instituicoes = insts;
      }
      if (!Object.keys(mudar).length) return responder(400, { erro: 'Nada para mudar.' });
      const r = await rest('perfis?id=eq.' + encodeURIComponent(id), 'PATCH', mudar);
      if (!r.ok) return responder(502, { erro: 'Não deu para salvar. Tente de novo.' });
      const linhas = (await lerJson(r)) as Json[] | null;
      return responder(200, { ok: true, usuario: linhas && linhas[0] ? linhas[0] : null });
    }

    if (acao === 'ativo') {
      const ativo = corpo.ativo === true;
      if (id === meuId && !ativo) return responder(400, { erro: 'Você não pode desativar o seu próprio acesso.' });
      if (!(await perfilDe(id))) return responder(404, { erro: 'Usuário não encontrado.' });
      const r = await admin('PUT', '/auth/v1/admin/users/' + id, { ban_duration: ativo ? 'none' : BLOQUEIO });
      if (!r.ok) {
        const d = await lerJson(r);
        return responder(r.status >= 500 ? 502 : 400, { erro: erroAuth(d, 'Não deu para mudar o acesso.') });
      }
      const r2 = await rest('perfis?id=eq.' + encodeURIComponent(id), 'PATCH', { ativo });
      if (!r2.ok) return responder(502, { erro: 'Não deu para salvar. Tente de novo.' });
      return responder(200, { ok: true });
    }

    return responder(400, { erro: 'Ação desconhecida.' });
  } catch (e) {
    console.error('equipe:', e);
    return responder(500, { erro: 'Erro no servidor. Tente de novo.' });
  }
}

if (!(globalThis as Json).__CP_TESTE__) Deno.serve(tratar);
