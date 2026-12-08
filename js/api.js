/* Central de Pareceres: conversa com a Supabase (login, dados e equipe), sem biblioteca.
 * Chave pública no cabeçalho «apikey»; depois do login, o token da pessoa em «Authorization».
 * A sessão fica no localStorage deste navegador e se renova sozinha antes de vencer. */
(function (g) {
  'use strict';
  const CFG = g.CP_CONFIG;
  const CHAVE_SESSAO = 'cp.sessao.v1';
  const POR_PAGINA = 1000; // limite de linhas por pedido do PostgREST
  let sessao = ler();
  let renovando = null;
  let aoSair = null;
  let avisouSaida = false; // a tela de entrar já foi chamada (evita chamar 3 vezes no mesmo tropeço)
  const SEM_REDE = 'Sem conexão com o servidor. Confira a internet.';

  function ler() {
    try {
      const s = JSON.parse(g.localStorage.getItem(CHAVE_SESSAO) || 'null');
      return s && s.access_token && s.refresh_token ? s : null;
    } catch (e) {
      return null;
    }
  }
  function gravar(s) {
    sessao = s;
    try {
      if (s) g.localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
      else g.localStorage.removeItem(CHAVE_SESSAO);
    } catch (e) { /* navegador sem localStorage: fica só na memória */ }
  }
  function agora() { return Math.floor(Date.now() / 1000); }
  function deResposta(r) {
    return {
      access_token: r.access_token,
      refresh_token: r.refresh_token,
      expires_at: r.expires_at || agora() + (r.expires_in || 3600),
      user: { id: r.user && r.user.id, email: r.user && r.user.email },
    };
  }

  function ErroApi(msg, extra) {
    const e = new Error(msg);
    Object.assign(e, extra || {});
    return e;
  }
  const MSG_AUTH = {
    invalid_credentials: 'E-mail ou senha não conferem.',
    user_banned: 'Este acesso foi desativado. Fale com a administração.',
    email_not_confirmed: 'Este e-mail ainda não foi confirmado. Fale com a administração.',
    weak_password: 'Senha fraca: use pelo menos 6 caracteres.',
    same_password: 'A senha nova precisa ser diferente da atual.',
    over_request_rate_limit: 'Muitas tentativas seguidas. Espere um minuto e tente de novo.',
    over_email_send_rate_limit: 'Muitas tentativas seguidas. Espere um minuto e tente de novo.',
    reauthentication_needed: 'Por segurança, saia e entre de novo antes de trocar a senha.',
  };
  function mensagem(d, status) {
    if (d && typeof d === 'object') {
      if (d.erro) return d.erro; // função «equipe»
      if (d.error_code && MSG_AUTH[d.error_code]) return MSG_AUTH[d.error_code];
      if (d.code === '42501') return 'Sem permissão para isso. Fale com a administração.';
    }
    if (status === 429) return MSG_AUTH.over_request_rate_limit;
    if (status === 401) return 'Sua sessão acabou. Entre de novo.';
    if (status >= 500) return 'O servidor não respondeu direito (erro ' + status + '). Tente de novo.';
    return 'Não deu certo (erro ' + status + '). Tente de novo.';
  }

  async function chamar(metodo, caminho, corpo, o) {
    o = o || {};
    const cab = { apikey: CFG.chave };
    if (corpo !== undefined) cab['Content-Type'] = 'application/json';
    if (!o.semLogin) {
      const tk = await tokenValido();
      if (!tk) { sessaoAcabou(); throw ErroApi('Sua sessão acabou. Entre de novo.', { status: 401, sessao: true }); }
      cab.Authorization = 'Bearer ' + tk;
    }
    Object.assign(cab, o.cab || {});
    let r;
    try {
      r = await g.fetch(CFG.url + caminho, { method: metodo, headers: cab, body: corpo === undefined ? undefined : JSON.stringify(corpo), cache: 'no-store' });
    } catch (e) {
      throw ErroApi(SEM_REDE, { rede: true });
    }
    const txt = await r.text();
    let d = null;
    if (txt) { try { d = JSON.parse(txt); } catch (e) { d = { msg: txt }; } }
    if (!r.ok) {
      if (r.status === 401 && !o.semLogin) {
        // token recusado: renova uma vez e tenta de novo; recusou de novo = a sessão acabou
        if (!o.repetiu) {
          const rr = await renovar(true);
          if (rr === true) return chamar(metodo, caminho, corpo, Object.assign({}, o, { repetiu: true }));
          if (rr === 'rede') throw ErroApi(SEM_REDE, { rede: true });
        }
        sessaoAcabou();
        throw ErroApi('Sua sessão acabou. Entre de novo.', { status: 401, sessao: true });
      }
      throw ErroApi(mensagem(d, r.status), {
        status: r.status,
        codigo: d && (d.code || d.error_code),
        motivo: d && d.message,
        dica: d && d.hint,
        dados: d,
      });
    }
    return d;
  }

  // Outra aba pode ter renovado a sessão: usa a mais nova do localStorage.
  function sincronizar() {
    const s = ler();
    if (s && (!sessao || s.expires_at > sessao.expires_at || s.refresh_token !== sessao.refresh_token)) sessao = s;
    if (!s) sessao = null;
  }
  async function tokenValido() {
    sincronizar();
    if (!sessao) return null;
    if (sessao.expires_at - agora() > 90) return sessao.access_token;
    const rr = await renovar(false);
    if (rr === 'rede') throw ErroApi(SEM_REDE, { rede: true }); // não derruba a sessão por falta de internet
    return rr === true && sessao ? sessao.access_token : null;
  }
  // true = renovou (ou nem precisava); false = a sessão acabou; 'rede' = sem internet ou servidor fora, tenta depois
  function renovar(forcar) {
    if (renovando) return renovando;
    renovando = (async function () {
      try {
        sincronizar();
        if (!sessao) return false;
        if (!forcar && sessao.expires_at - agora() > 90) return true;
        const usado = sessao.refresh_token;
        let r;
        try {
          r = await g.fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', {
            method: 'POST',
            headers: { apikey: CFG.chave, 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: usado }),
            cache: 'no-store',
          });
        } catch (e) {
          // sem internet: segue com o token que ainda vale (se o banco já recusou o token, «forcar», espera a rede voltar)
          return !forcar && sessao && sessao.expires_at > agora() ? true : 'rede';
        }
        if (!r.ok) {
          sincronizar(); // outra aba pode ter renovado no mesmo instante
          if (sessao && sessao.refresh_token !== usado) return true;
          if (r.status >= 500 || r.status === 429) return !forcar && sessao && sessao.expires_at > agora() ? true : 'rede';
          gravar(null);
          return false;
        }
        gravar(deResposta(await r.json()));
        return true;
      } finally {
        setTimeout(function () { renovando = null; }, 0);
      }
    })();
    return renovando;
  }
  function sessaoAcabou() {
    gravar(null);
    if (avisouSaida) return;
    avisouSaida = true;
    if (aoSair) aoSair('Sua sessão acabou. Entre de novo.');
  }

  async function paginado(caminho) {
    let todos = [];
    for (let desde = 0; ; desde += POR_PAGINA) {
      const parte = await chamar('GET', caminho + (caminho.indexOf('?') >= 0 ? '&' : '?') + 'limit=' + POR_PAGINA + '&offset=' + desde);
      todos = todos.concat(parte || []);
      if (!parte || parte.length < POR_PAGINA) return todos;
    }
  }
  const CAMPOS_ITEM = 'id,instituicao_id,dados,versao,atualizado_em';

  g.CPApi = {
    temSessao: function () { sincronizar(); return !!sessao; },
    meuId: function () { return sessao && sessao.user ? sessao.user.id : null; },
    aoSair: function (fn) { aoSair = fn; },

    entrar: async function (email, senha) {
      const r = await chamar('POST', '/auth/v1/token?grant_type=password', { email: email, password: senha }, { semLogin: true });
      gravar(deResposta(r));
      avisouSaida = false;
      return sessao.user;
    },
    sair: async function () {
      const tk = sessao && sessao.access_token;
      gravar(null);
      if (!tk) return;
      try {
        await g.fetch(CFG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.chave, Authorization: 'Bearer ' + tk } });
      } catch (e) { /* já saiu deste navegador */ }
    },
    trocarMinhaSenha: function (senha) { return chamar('PUT', '/auth/v1/user', { password: senha }); },

    carregar: async function () {
      const id = g.CPApi.meuId();
      const res = await Promise.all([
        chamar('GET', '/rest/v1/perfis?select=id,email,nome,papel,todas,instituicoes,ativo&id=eq.' + encodeURIComponent(id)),
        chamar('GET', '/rest/v1/instituicoes?select=id,sigla,nome,cor,origem,criado_em,atualizado_em&order=criado_em.asc'),
        paginado('/rest/v1/itens?select=' + CAMPOS_ITEM + '&order=id.asc'),
      ]);
      return { perfil: res[0] && res[0][0] ? res[0][0] : null, instituicoes: res[1] || [], itens: res[2] };
    },
    instituicoes: function () {
      return chamar('GET', '/rest/v1/instituicoes?select=id,sigla,nome,cor,origem,criado_em,atualizado_em&order=criado_em.asc');
    },
    itensDa: function (inst) {
      return paginado('/rest/v1/itens?select=' + CAMPOS_ITEM + '&instituicao_id=eq.' + encodeURIComponent(inst) + '&order=id.asc');
    },
    item: async function (id) {
      const r = await chamar('GET', '/rest/v1/itens?select=' + CAMPOS_ITEM + '&id=eq.' + encodeURIComponent(id));
      return r && r[0] ? r[0] : null;
    },
    mudancasDesde: function (iso) {
      return paginado('/rest/v1/itens?select=' + CAMPOS_ITEM + '&atualizado_em=gt.' + encodeURIComponent(iso) + '&order=atualizado_em.asc,id.asc');
    },
    salvarItens: function (lista) { return chamar('POST', '/rest/v1/rpc/salvar_itens', { lista: lista }); },
    importar: function (inst, lista, origem) {
      return chamar('POST', '/rest/v1/rpc/importar_planilha', { p_inst: inst, p_lista: lista, p_origem: origem });
    },
    criarInstituicao: async function (linha) {
      const r = await chamar('POST', '/rest/v1/instituicoes', linha, { cab: { Prefer: 'return=representation' } });
      return r && r[0] ? r[0] : null;
    },

    equipe: function () { return chamar('POST', '/rest/v1/rpc/equipe', {}); },
    equipeAcao: function (corpo) { return chamar('POST', '/functions/v1/equipe', corpo); },
  };

  // Outra aba saiu ou entrou: acompanha.
  g.addEventListener('storage', function (e) {
    if (e.key !== CHAVE_SESSAO) return;
    const antes = !!sessao;
    sincronizar();
    if (sessao) { avisouSaida = false; return; }
    if (antes && !avisouSaida) { avisouSaida = true; if (aoSair) aoSair('Você saiu em outra aba.'); }
  });
})(window);
