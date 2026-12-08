/* Central de Pareceres: as telas (HTML e JavaScript puro, sem biblioteca).
 * Contas e leitura da planilha: núcleo (js/nucleo.js, window.CPN). Banco e login: js/api.js (window.CPApi).
 * Cada mudança grava sozinha: a fila manda para o servidor com a versão do item, e se outra
 * pessoa mudou o mesmo item antes, fica a versão dela e a tela avisa. */
(function () {
  'use strict';
  const C = window.CPN;
  const API = window.CPApi;
  const HOJE = C.HOJE_ISO;
  const PAPEL_NOME = { admin: 'Administração', editar: 'Pode editar', ver: 'Só vê' };
  const SO_VER = 'Você só pode ver. Para mudar, peça à administração.';
  const ETAPA = {};
  C.ETAPAS.forEach(function (e) { ETAPA[e.id] = e; });
  const ORDEM_RES = ['fav', 'aguard', 'descl', 'desf', 'sem'];
  const LIC_NOME = { final: 'Finalizado', fracas: 'Fracassado', sem: 'Sem resultado ainda' };
  const AMOSTRA_NOME = { entregue: 'Entregue', pedida: 'Pedida, esperando a empresa', nao_entregue: 'Não entregue', desclassificar: 'Desclassificar', com: 'Com controle de entrega' };
  const AVISO_NOME = { atrasado: 'Pareceres atrasados', prazo: 'Prazo da amostra', devolver: 'Para devolver', semdata: 'Sem data de análise', diverg: 'Diferença entre as abas', sempessoa: 'Análise sem parecerista', semnome: 'Parecer sem nome' };
  const TITULO = { painel: 'Painel', fluxo: 'Fluxo', itens: 'Itens', instituicoes: 'Instituições', cadastros: 'Clínicas e pessoas', equipe: 'Equipe' };
  const CORES_INST = ['#0e7490', '#047857', '#b45309', '#be123c', '#1d4ed8', '#6d28d9'];
  const LIM_COL = 20;
  const LIM_LISTA = 60;

  /* ── utilidades ── */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function n0(x) { return Number(x || 0).toLocaleString('pt-BR'); }
  function n1(x) { return Number(x || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function pct(x) { return x == null || isNaN(x) ? '—' : n1(x * 100) + '%'; }
  function pl(n, um, varios) { return n0(n) + ' ' + (n === 1 ? um : varios); }
  function hash(s) { let h = 7; const t = String(s); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return Math.abs(h); }
  const TONS = [['#ede7ff', '#5b21b6'], ['#dcf5e7', '#047857'], ['#fff1db', '#b45309'], ['#e0ecff', '#1d4ed8'], ['#ffe4ea', '#be123c'], ['#e0f4f8', '#0e7490'], ['#f3e8ff', '#7e22ce'], ['#ecf3dc', '#4d7c0f']];
  function tom(nome) { return TONS[hash(C.chave(nome)) % TONS.length]; }
  function iniciais(nome) {
    const ws = String(nome || '?').replace(/^Dra?\.\s+/i, '').split(/[\s/]+/).filter(function (w) { return w && !/^(de|da|do|das|dos|e)$/i.test(w); });
    if (!ws.length) return '?';
    if (ws.length === 1) return ws[0].slice(0, 2).toUpperCase();
    return (ws[0].charAt(0) + ws[ws.length - 1].charAt(0)).toUpperCase();
  }
  function horaOrd(h) { if (!h) return ''; const m = String(h).match(/^(\d+)/); return m ? m[1].padStart(2, '0') + String(h).slice(m[1].length) : h; }
  function limparHora(h) {
    const m = String(h || '').trim().match(/^(\d{1,2})\s*[hH:]?\s*(\d{2})?/);
    if (!m) return null;
    return Number(m[1]) + 'h' + (m[2] && m[2] !== '00' ? m[2] : '');
  }
  function ler(caminho) { return caminho.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, E); }
  function definir(caminho, valor) {
    const p = caminho.split('.');
    let o = E;
    for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = valor;
  }

  /* ── ícones (traço, 24×24) ── */
  const P = {
    painel: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    fluxo: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
    lista: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    predio: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    pessoas: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    convidar: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
    busca: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    sino: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    mais: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    baixar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    importar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    seta: '<path d="m9 18 6-6-6-6"/>',
    baixo: '<path d="m6 9 6 6 6-6"/>',
    menu: '<path d="M4 12h16"/><path d="M4 6h16"/><path d="M4 18h16"/>',
    relogio: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    ok: '<path d="M20 6 9 17l-5-5"/>',
    calendario: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    editar: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    mover: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    caixa: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    devolver: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    planilha: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/>',
    cadeado: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    olho: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    medico: '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
    bandeira: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    historico: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    texto: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    pregao: '<path d="m14 13-7.5 7.5c-.83.83-2.17.83-3 0a2.12 2.12 0 0 1 0-3L11 10"/><path d="m16 16 6-6"/><path d="m8 8 6-6"/><path d="m9 7 8 8"/><path d="m21 11-8-8"/>',
    lixo: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  };
  function ic(n, t) { t = t || 18; return '<svg width="' + t + '" height="' + t + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || '') + '</svg>'; }

  /* ── estado da tela ── */
  function vazioFk() { return { texto: '', clinica: '', pessoa: '', res: '', soAviso: false }; }
  function vazioFl() { return { texto: '', clinica: '', pessoa: '', empresa: '', res: '', aviso: '', motivo: '', amostra: '', lic: '' }; }
  function estadoInicial() {
    return {
      insts: [], inst: '', pagina: 'painel', aba: 'geral', pop: null, menu: false, buscaAberta: false, busca: '',
      fk: vazioFk(), fl: vazioFl(), segm: 'andamento', limLista: LIM_LISTA, limCol: {}, colCel: 'analise',
      cadAba: 'clinicas', todasCli: false, todasPes: false, ficha: null, janela: null,
      eu: null, equipe: null, equipeCarregando: false, equipeErro: null,
      logado: false, carregando: false, falhaCarga: null, destaque: [], arrastando: null, prazoPadrao: 7,
    };
  }
  const E = estadoInicial();
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function limCol(e) { return E.limCol[e] || LIM_COL; }
  function limparFiltros() { E.fk = vazioFk(); E.fl = vazioFl(); E.limLista = LIM_LISTA; E.limCol = {}; }

  /* ── dados ── */
  function instDe(id) { for (const i of E.insts) if (i.id === id) return i; return null; }
  function siglaDe(id) { const i = instDe(id); return i ? i.sigla : ''; }
  function itensAtuais() {
    if (E.inst === 'todas') { let t = []; E.insts.forEach(function (i) { t = t.concat(i.itens); }); return t; }
    const i = instDe(E.inst);
    return i ? i.itens : [];
  }
  function itemPorId(id) { for (const i of E.insts) for (const it of i.itens) if (it.id === id) return it; return null; }
  function nomeEscopo() { return E.inst === 'todas' ? 'todas as instituições' : siglaDe(E.inst); }
  function ligarDivergencias(itens, rel) {
    const mapa = {};
    itens.forEach(function (it) { mapa[it.id] = it; });
    rel.divergencias.forEach(function (d) { const it = mapa[d.id]; if (it) (it.diverg = it.diverg || []).push({ campo: d.campo, pareceres: d.pareceres, amostras: d.amostras }); });
  }
  function prazoTipico(itens) {
    const ds = itens.filter(function (it) { return it.amostra && it.amostra.solicitada && it.amostra.prazo; })
      .map(function (it) { return C.dias(it.amostra.prazo, it.amostra.solicitada); })
      .filter(function (d) { return d > 0 && d < 90; }).sort(function (a, b) { return a - b; });
    return ds.length ? ds[Math.floor(ds.length / 2)] : 7;
  }
  /* ── do banco para a tela e de volta ── */
  // Item na tela = «dados» do banco + id, instituição (inst) e versão (_v). Campo com «_» não vai para o banco.
  function paraItem(linha) {
    const it = Object.assign({}, linha.dados || {});
    it.id = linha.id; it.inst = linha.instituicao_id; it._v = linha.versao;
    if (!Array.isArray(it.hist)) it.hist = [];
    if (!Array.isArray(it.pareceristas)) it.pareceristas = [];
    if (!it.item || typeof it.item !== 'object') it.item = C.normItem('');
    if (!it.materialCurto) it.materialCurto = C.materialCurto(it.material || '');
    return it;
  }
  function paraServidor(it) {
    const dados = {};
    Object.keys(it).forEach(function (k) { if (k !== 'id' && k !== 'inst' && k.charAt(0) !== '_') dados[k] = it[k]; });
    return { id: it.id, instituicao_id: it.inst, dados: dados, versao: it._v == null ? null : it._v };
  }
  function instDaLinha(r) { return { id: r.id, sigla: r.sigla, nome: r.nome, cor: r.cor, itens: [], origem: r.origem || null, _em: r.atualizado_em }; }
  let marcaMudancas = null; // maior «atualizado_em» visto (hora do servidor)
  function verHora(iso) { if (iso && (!marcaMudancas || iso > marcaMudancas)) marcaMudancas = iso; }
  function aplicarCarga(r) {
    const por = {};
    E.insts = r.instituicoes.map(function (l) { const i = instDaLinha(l); por[i.id] = i; verHora(l.atualizado_em); return i; });
    r.itens.forEach(function (l) { const i = por[l.instituicao_id]; if (i) i.itens.push(paraItem(l)); verHora(l.atualizado_em); });
    let guardada = '';
    try { guardada = localStorage.getItem('cp.inst') || ''; } catch (e) { /* sem localStorage */ }
    if (!instDe(E.inst) && E.inst !== 'todas') E.inst = (instDe(guardada) || guardada === 'todas') ? guardada : '';
    if (!E.inst) E.inst = E.insts.length ? E.insts[0].id : 'todas';
    let todos = [];
    E.insts.forEach(function (i) { todos = todos.concat(i.itens); });
    E.prazoPadrao = prazoTipico(todos);
  }

  /* ── quem pode o quê (o banco confere de novo: isto só arruma a tela) ── */
  function souAdmin() { return !!(E.eu && E.eu.ativo && E.eu.papel === 'admin'); }
  function podeEditar(instId) {
    const p = E.eu;
    if (!p || !p.ativo) return false;
    if (p.papel === 'admin') return true;
    return p.papel === 'editar' && (p.todas || (p.instituicoes || []).indexOf(instId) >= 0);
  }
  function instsEditaveis() { return E.insts.filter(function (i) { return podeEditar(i.id); }); }
  function podeEditarEscopo() { return E.inst === 'todas' ? instsEditaveis().length > 0 : podeEditar(E.inst); }
  function podeCriarInst() { const p = E.eu; return !!p && p.ativo && (p.papel === 'admin' || (p.papel === 'editar' && !!p.todas)); }

  function registrar(it, txt) {
    it.hist.push({ d: HOJE, quem: E.eu ? (E.eu.nome || E.eu.email) : '', txt: txt });
    delete it._b;
    gravar(it);
  }

  /* ── leitura de cada item ── */
  function avisosDe(it) {
    const out = C.avisos(it).slice();
    if (C.etapa(it) === 'analise' && it.analise && it.analise.iso && C.dias(it.analise.iso) >= 0 && !it.pareceristas.length) out.push({ tom: 'alerta', tipo: 'sempessoa', txt: 'Ninguém definido para analisar' });
    if (it.diverg && it.diverg.length) out.push({ tom: 'info', tipo: 'diverg', txt: 'As 2 abas da planilha não batem' });
    return out;
  }
  function tomDe(it) {
    const a = avisosDe(it);
    if (a.some(function (x) { return x.tom === 'atraso'; })) return 'atraso';
    if (a.some(function (x) { return x.tom === 'alerta'; })) return 'alerta';
    return it.lic === 'final' ? 'ok' : '';
  }
  function avisoCurto(a) {
    if (a.tipo === 'atrasado') return 'Atrasado: análise ' + a.txt.replace(/^.*foi /, '');
    if (a.tipo === 'prazo') return a.txt.replace('Prazo da amostra ', 'Prazo ');
    if (a.tipo === 'devolver') return 'Devolver a amostra';
    return a.txt;
  }
  function linhaEstado(it) {
    const a = avisosDe(it).filter(function (x) { return x.tom !== 'info' && x.tipo !== 'sempessoa'; });
    if (a.length) return { tom: a[0].tom, ic: a[0].tom === 'atraso' ? 'relogio' : 'alerta', txt: avisoCurto(a[0]) };
    const e = C.etapa(it);
    if (e === 'amostra') return { ic: 'calendario', txt: it.amostra && it.amostra.prazo ? 'Prazo ' + C.fmtCurta(it.amostra.prazo) : 'Sem prazo' };
    if (e === 'analise') {
      if (it.analise && it.analise.catalogo) return { ic: 'texto', txt: 'Análise por catálogo' };
      if (it.analise && it.analise.iso) { const d = C.dias(it.analise.iso); return { tom: d <= 1 ? 'info' : '', ic: 'calendario', txt: 'Análise ' + C.quando(it.analise.iso) + (it.analise.hora ? ', ' + it.analise.hora : '') }; }
      return { ic: 'calendario', txt: 'Sem data' };
    }
    if (e === 'parecer') return { ic: 'bandeira', txt: 'Esperando a licitação' };
    if (it.lic === 'final') return { tom: 'ok', ic: 'ok', txt: it.contrato ? 'Contrato ' + it.contrato : 'Finalizado' };
    return { ic: 'bandeira', txt: 'Fracassado' };
  }
  function chaveBusca(it) {
    if (!it._b) it._b = C.chave([it.material, it.empresa, it.nup, it.pe, it.clinica, it.pareceristas.join(' '), it.item.rotulo, it.contrato || '', it.ata || ''].join(' '));
    return it._b;
  }
  function casa(it, texto) {
    if (!texto || !texto.trim()) return true;
    const b = chaveBusca(it);
    return C.chave(texto).split(' ').filter(Boolean).every(function (w) { return b.indexOf(w) >= 0; });
  }
  function contarAvisos(itens) {
    const c = { atrasado: 0, prazoV: 0, prazoP: 0, devolver: 0, semdata: 0, diverg: 0, sempessoa: 0 };
    itens.forEach(function (it) {
      avisosDe(it).forEach(function (a) {
        if (a.tipo === 'prazo') c[a.tom === 'atraso' ? 'prazoV' : 'prazoP']++;
        else if (c[a.tipo] != null) c[a.tipo]++;
      });
    });
    return c;
  }

  /* ── pedaços de tela ── */
  function seloRes(it, curto) {
    if (!it.res) return '';
    const m = { fav: ['selo-fav', 'Favorável'], desf: ['selo-desf', 'Desfavorável'], descl: ['selo-descl', 'Desclassificada'], aguard: ['selo-aguard', curto ? 'Aguardando' : 'Aguardando parecer'] }[it.res];
    return '<span class="selo ' + m[0] + '">' + m[1] + '</span>';
  }
  function seloLic(it) {
    if (it.lic === 'final') return '<span class="selo selo-final">Finalizado</span>';
    if (it.lic === 'fracas') return '<span class="selo selo-fracas">Fracassado</span>';
    return '';
  }
  function seloCli(nome) { const t = tom(nome); return '<span class="selo selo-cli" style="--c-bg:' + t[0] + ';--c-fg:' + t[1] + '">' + esc(nome) + '</span>'; }
  function avatar(nome, tam) {
    const t = tom(nome);
    return '<span class="av" title="' + esc(nome) + '" style="background:' + t[1] + (tam ? ';width:' + tam + 'px;height:' + tam + 'px;font-size:' + Math.round(tam * 0.36) + 'px' : '') + '">' + esc(iniciais(nome)) + '</span>';
  }
  function bola(inst) {
    if (!inst) return '<span class="bola" style="background:#1d1730">' + ic('predio', 13) + '</span>';
    const s = inst.sigla.slice(0, 3);
    return '<span class="bola" style="background:' + inst.cor + (s.length > 2 ? ';font-size:9px' : '') + '">' + esc(s) + '</span>';
  }
  function redonda(acao, icone, txt, extra) { return '<button data-acao="' + acao + '"' + (extra ? ' ' + extra : '') + '><span>' + ic(icone, 22) + '</span>' + txt + '</button>'; }
  function cabPagina(titulo, sub, acoes) { return '<div class="pg-cab"><div><h1>' + titulo + '</h1><p>' + sub + '</p></div>' + (acoes ? '<div class="acoes">' + acoes + '</div>' : '') + '</div>'; }
  function cartao(o) {
    return '<section class="cartao' + (o.cls ? ' ' + o.cls : '') + '">' +
      '<div class="cartao-cab"><h3>' + o.titulo + '</h3>' + (o.acao ? '<button class="cartao-acao" ' + o.acao[0] + '>' + o.acao[1] + '</button>' : '') + '</div>' +
      '<div class="cartao-corpo">' + o.corpo + '</div>' +
      (o.rodape ? '<div class="cartao-rodape"' + (o.rodapeTom ? ' data-tom="' + o.rodapeTom + '"' : '') + '>' + o.rodape + '</div>' : '') + '</section>';
  }
  function vazio(txt) { return '<div class="vazio">' + txt + '</div>'; }
  function pilha(partes, total) {
    const vis = partes.filter(function (p) { return p.v > 0; });
    return '<div class="pilha" role="img" aria-label="' + esc(vis.map(function (p) { return p.nome + ' ' + p.v; }).join(', ')) + '">' +
      vis.map(function (p) { return '<span style="flex:' + p.v + ' 1 0;background:' + p.cor + '" data-dica="' + esc(p.nome + ': ' + n0(p.v) + ' (' + pct(p.v / total) + ')') + '"></span>'; }).join('') + '</div>';
  }
  function legenda(partes, total, acao) {
    return '<div class="legenda">' + partes.map(function (p) {
      return '<button data-acao="' + acao + '" data-v="' + p.k + '"><span class="pt" style="background:' + p.cor + '"></span><span class="nm">' + p.nome + '</span><span class="vv">' + n0(p.v) + '</span><span class="pc">' + (total ? pct(p.v / total) : '') + '</span></button>';
    }).join('') + '</div>';
  }
  function legendaLinha() { return '<div class="legenda-linha">' + ORDEM_RES.map(function (k) { return '<span><i style="background:' + C.RES[k].cor + '"></i>' + C.RES[k].nome + '</span>'; }).join('') + '</div>'; }
  function barrasRes(lista, acao) {
    const max = Math.max.apply(null, lista.map(function (x) { return x.total; }).concat([1]));
    return '<div class="barras">' + lista.map(function (x) {
      return '<button class="barra" data-acao="' + acao + '" data-v="' + esc(x.nome) + '"><span class="nm" title="' + esc(x.nome) + '">' + esc(x.nome) + '</span>' +
        '<span class="trilho" style="width:' + (x.total / max * 100).toFixed(1) + '%">' + ORDEM_RES.filter(function (k) { return x[k] > 0; }).map(function (k) {
          return '<span style="flex:' + x[k] + ' 1 0;background:' + C.RES[k].cor + '" data-dica="' + esc(x.nome + ' · ' + C.RES[k].nome + ': ' + n0(x[k])) + '"></span>';
        }).join('') + '</span><span class="vv">' + n0(x.total) + '</span></button>';
    }).join('') + '</div>';
  }
  function barrasSimples(lista, cor, acao, unidade) {
    const max = Math.max.apply(null, lista.map(function (x) { return x.total; }).concat([1]));
    return '<div class="barras">' + lista.map(function (x) {
      return '<button class="barra" data-acao="' + acao + '" data-v="' + esc(x.v != null ? x.v : x.nome) + '"><span class="nm" title="' + esc(x.nome) + '">' + esc(x.nome) + '</span>' +
        '<span class="trilho" style="width:' + (x.total / max * 100).toFixed(1) + '%"><span style="flex:1 1 0;background:' + cor + '" data-dica="' + esc(x.nome + ': ' + n0(x.total) + ' ' + unidade) + '"></span></span><span class="vv">' + n0(x.total) + '</span></button>';
    }).join('') + '</div>';
  }
  function linhaItem(it, o) {
    o = o || {};
    const est = linhaEstado(it);
    return '<button class="linha" data-acao="ficha" data-id="' + it.id + '">' +
      (o.hora ? '<span class="hora"><b>' + esc(o.hora[0]) + '</b><small>' + esc(o.hora[1]) + '</small></span>' : '<span class="ic" data-tom="' + (est.tom || '') + '">' + ic(est.ic, 17) + '</span>') +
      '<span class="tx"><b>' + esc(it.materialCurto) + '</b><small>' + esc(o.sub || (it.empresa + ' · ' + it.clinica)) + '</small></span>' +
      (o.vv != null ? '<span class="vv"' + (o.vvTom ? ' data-tom="' + o.vvTom + '"' : '') + '>' + o.vv + '</span>' : '') +
      '<span class="seta">' + ic('seta', 16) + '</span></button>';
  }
  function linhaConta(o) {
    return '<button class="linha" data-acao="' + o.acao + '" data-v="' + esc(o.v || '') + '"><span class="ic" data-tom="' + (o.tom || '') + '">' + ic(o.ic, 17) + '</span>' +
      '<span class="tx"><b>' + o.t + '</b><small>' + o.s + '</small></span><span class="vv"' + (o.tom === 'atraso' ? ' data-tom="atraso"' : '') + '>' + n0(o.val) + '</span><span class="seta">' + ic('seta', 16) + '</span></button>';
  }
  function resumoRes(x) {
    const p = [];
    if (x.fav) p.push(pl(x.fav, 'favorável', 'favoráveis'));
    if (x.aguard) p.push(n0(x.aguard) + ' aguardando');
    if (x.descl) p.push(pl(x.descl, 'desclassificada', 'desclassificadas'));
    if (x.desf) p.push(pl(x.desf, 'desfavorável', 'desfavoráveis'));
    return p.slice(0, 3).join(' · ') || 'sem resultado ainda';
  }
  function opcoes(lista, atual, vazioTxt) {
    return '<option value="">' + vazioTxt + '</option>' + lista.map(function (x) {
      const v = Array.isArray(x) ? x[0] : x, t = Array.isArray(x) ? x[1] : x;
      return '<option value="' + esc(v) + '"' + (v === atual ? ' selected' : '') + '>' + esc(t) + '</option>';
    }).join('');
  }
  function filtroSelect(campo, atual, lista, vazioTxt) {
    return '<span class="filtro" data-ligado="' + (!!atual) + '"><select id="cp-' + campo.replace(/\./g, '-') + '" data-campo="' + campo + '" aria-label="' + esc(vazioTxt) + '">' + opcoes(lista, atual, vazioTxt) + '</select>' + ic('baixo', 15) + '</span>';
  }
  function buscaPilula(campo, valor, ph) {
    return '<label class="busca-pilula">' + ic('busca', 18) + '<input id="cp-' + campo.replace(/\./g, '-') + '" type="search" data-campo="' + campo + '" value="' + esc(valor) + '" placeholder="' + ph + '" autocomplete="off"></label>';
  }
  function unicos(itens, fn) {
    const s = new Set();
    itens.forEach(function (it) { [].concat(fn(it)).forEach(function (v) { if (v) s.add(v); }); });
    return Array.from(s).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
  }
  const RES_OPCOES = [['fav', 'Favorável'], ['aguard', 'Aguardando'], ['descl', 'Desclassificada'], ['desf', 'Desfavorável'], ['sem', 'Sem resultado']];
  function temFiltro(f) { return Object.keys(f).some(function (k) { return !!f[k]; }); }

  /* ── menu e topo ── */
  function htmlMenu() {
    const inst = instDe(E.inst);
    const itens = itensAtuais();
    const nAtraso = itens.filter(function (it) { return tomDe(it) === 'atraso'; }).length;
    const total = E.insts.reduce(function (s, i) { return s + i.itens.length; }, 0);
    const item = function (pg, icone, nome, cont, tomCont) {
      return '<button class="cp-item" data-acao="ir" data-pagina="' + pg + '" data-ativo="' + (E.pagina === pg) + '">' + ic(icone, 19) + '<span>' + nome + '</span>' + (cont ? '<span class="cont"' + (tomCont ? ' data-tom="' + tomCont + '"' : '') + '>' + cont + '</span>' : '') + '</button>';
    };
    let pop = '';
    if (E.pop === 'inst') {
      pop = '<div class="cp-pop cp-pop-inst">' + E.insts.map(function (i) {
        return '<button class="op" data-acao="usar-inst" data-id="' + i.id + '" data-ativa="' + (E.inst === i.id) + '">' + bola(i) + '<span>' + esc(i.sigla) + '</span><small>' + n0(i.itens.length) + '</small></button>';
      }).join('') + '<button class="op" data-acao="usar-inst" data-id="todas" data-ativa="' + (E.inst === 'todas') + '">' + bola(null) + '<span>Todas juntas</span><small>' + n0(total) + '</small></button>' +
        (podeCriarInst() ? '<hr><button class="op" data-acao="nova-inst"><span class="bola" style="background:#f1ebfe;color:#5b21b6">' + ic('mais', 14) + '</span><span>Nova instituição</span></button>' : '') + '</div>';
    }
    const eu = E.eu || {};
    const nomeEu = eu.nome || eu.email || '';
    const nAtivos = E.equipe ? E.equipe.filter(function (p) { return p.ativo; }).length : '';
    return '<div class="cp-marca"><span class="cp-logo">CP</span><div><b>Central de Pareceres</b><small>Amostras e pareceres</small></div></div>' +
      '<div class="cp-inst-wrap"><button class="cp-inst" data-acao="pop" data-pop="inst" aria-expanded="' + (E.pop === 'inst') + '" title="Trocar de instituição">' + bola(inst) +
      '<span class="nome">' + (inst ? esc(inst.sigla) + '<small>' + esc(inst.nome) + '</small>' : (E.insts.length ? 'Todas juntas' : 'Nenhuma ainda') + '<small>' + pl(E.insts.length, 'instituição', 'instituições') + '</small>') + '</span>' + ic('baixo', 16) + '</button>' + pop + '</div>' +
      '<nav class="cp-nav">' + item('painel', 'painel', 'Painel') + item('fluxo', 'fluxo', 'Fluxo', nAtraso || '', 'atraso') + item('itens', 'lista', 'Itens') +
      '<div class="cp-grupo">Cadastros</div>' + item('instituicoes', 'predio', 'Instituições', E.insts.length) + item('cadastros', 'pessoas', 'Clínicas e pessoas') +
      (instsEditaveis().length ? '<button class="cp-item" data-acao="importar">' + ic('importar', 19) + '<span>Importar planilha</span></button>' : '') +
      '<div class="cp-grupo">Conta</div>' + (souAdmin() ? item('equipe', 'convidar', 'Equipe', nAtivos) : '') +
      '<button class="cp-item" data-acao="minha-senha">' + ic('cadeado', 19) + '<span>Minha senha</span></button></nav>' +
      '<div class="cp-rodape"><span class="cp-av">' + esc((nomeEu.charAt(0) || '?').toUpperCase()) + '</span><div><b>' + esc(nomeEu) + '</b><small>' + (PAPEL_NOME[eu.papel] || '') + '</small></div>' +
      '<button class="sair" data-acao="sair" title="Sair" aria-label="Sair">' + ic('sair', 18) + '</button></div>';
  }
  function notificacoes(itens) {
    const c = contarAvisos(itens);
    const out = [];
    itens.filter(function (it) { return C.etapa(it) === 'analise' && it.analise && it.analise.iso && C.dias(it.analise.iso) >= 0 && C.dias(it.analise.iso) <= 2; })
      .sort(function (a, b) { return (a.analise.iso + horaOrd(a.analise.hora)).localeCompare(b.analise.iso + horaOrd(b.analise.hora)); })
      .forEach(function (it) {
        out.push({ ic: 'calendario', t: 'Análise ' + C.quando(it.analise.iso) + (it.analise.hora ? ', ' + it.analise.hora : ''), s: esc(it.clinica + ' · ' + it.empresa) + (it.pareceristas.length ? '' : ' · <em class="falta">sem parecerista</em>'), acao: 'ficha', id: it.id });
      });
    if (c.atrasado) out.push({ tom: 'atraso', ic: 'relogio', t: pl(c.atrasado, 'parecer atrasado', 'pareceres atrasados'), s: 'A análise já passou e o resultado não veio', acao: 'lista-aviso', v: 'atrasado' });
    if (c.prazoV) out.push({ tom: 'atraso', ic: 'caixa', t: pl(c.prazoV, 'amostra fora do prazo', 'amostras fora do prazo'), s: 'A empresa não entregou a tempo', acao: 'lista-aviso', v: 'prazo' });
    if (c.devolver) out.push({ tom: 'alerta', ic: 'devolver', t: pl(c.devolver, 'amostra para devolver', 'amostras para devolver'), s: 'A devolução foi pedida e não saiu', acao: 'lista-aviso', v: 'devolver' });
    if (c.semdata) out.push({ tom: 'alerta', ic: 'calendario', t: pl(c.semdata, 'item sem data de análise', 'itens sem data de análise'), s: 'Estão em análise, sem dia marcado', acao: 'lista-aviso', v: 'semdata' });
    if (c.diverg) out.push({ ic: 'info', t: pl(c.diverg, 'item com diferença entre as abas', 'itens com diferença entre as abas'), s: 'A planilha tinha o mesmo item com dados diferentes', acao: 'lista-aviso', v: 'diverg' });
    return out;
  }
  function htmlTopo() {
    const notas = notificacoes(itensAtuais());
    let popB = '';
    if (E.pop === 'busca' && E.busca.trim()) {
      const achados = itensAtuais().filter(function (it) { return casa(it, E.busca); });
      popB = '<div class="cp-pop cp-pop-busca">' + (achados.length ? '' : '<div class="vazio">Nada encontrado para «' + esc(E.busca) + '».</div>') +
        achados.slice(0, 6).map(function (it) {
          return '<button class="res" data-acao="ficha" data-id="' + it.id + '">' + avatar(it.clinica, 34) + '<span><b>' + esc(it.materialCurto) + '</b><small>' + esc(it.empresa) + ' · Pregão ' + esc(it.pe || '—') + ' · ' + ETAPA[C.etapa(it)].nome + '</small></span></button>';
        }).join('') + (achados.length ? '<button class="todos" data-acao="busca-lista">' + (achados.length > 6 ? 'Ver os ' + n0(achados.length) + ' itens na lista' : 'Ver na lista') + '</button>' : '') + '</div>';
    }
    let popS = '';
    if (E.pop === 'sino') {
      popS = '<div class="cp-pop cp-pop-sino"><h3>Avisos</h3>' + (notas.length ? '' : vazio('Nenhum aviso agora.')) + notas.map(function (n) {
        return '<button class="nt" data-acao="' + n.acao + '"' + (n.v ? ' data-v="' + n.v + '"' : '') + (n.id ? ' data-id="' + n.id + '"' : '') + '><span class="ic" data-tom="' + (n.tom || '') + '">' + ic(n.ic, 17) + '</span><span><b>' + n.t + '</b><small>' + n.s + '</small></span></button>';
      }).join('') + '</div>';
    }
    return '<button class="hamb" data-acao="abrir-menu" aria-label="Abrir o menu">' + ic('menu', 20) + '</button>' +
      '<div class="titulo-cel">' + TITULO[E.pagina] + '</div>' +
      '<div class="cp-busca">' + ic('busca', 18) + '<input id="cp-busca" type="search" data-campo="busca" placeholder="Buscar material, empresa, pregão, NUP, parecerista…" value="' + esc(E.busca) + '" autocomplete="off">' + popB + '</div>' +
      '<div class="espaco"></div>' + htmlSalvo() +
      '<button class="cp-sino lupa-cel" data-acao="abrir-busca" aria-label="Buscar">' + ic('busca', 19) + '</button>' +
      (instsEditaveis().length ? '<button class="btn btn-roxo btn-novo-topo" data-acao="novo">' + ic('mais', 18) + 'Novo pedido</button>' : '') +
      '<div class="sino-wrap"><button class="cp-sino" data-acao="pop" data-pop="sino" aria-label="Avisos">' + ic('sino', 19) + (notas.length ? '<i>' + notas.length + '</i>' : '') + '</button>' + popS + '</div>';
  }

  /* ── Painel ── */
  function faixaPainel(n, inst, itens) {
    const abas = [['geral', 'Geral'], ['amostras', 'Amostras'], ['licitacao', 'Licitação'], ['pareceristas', 'Pareceristas']];
    return '<section class="faixa faixa-painel"><div class="fx-topo"><div>' +
      '<div class="fx-rot">' + C.fmtLonga(HOJE) + '</div>' +
      '<h1 class="fx-titulo">' + (inst ? 'Painel · ' + esc(inst.sigla) : 'Painel · todas as instituições') + '</h1>' +
      '<p class="fx-sub">' + (itens.length ? pl(n.total, 'item', 'itens') + ' em ' + pl(n.pregoes, 'pregão', 'pregões') + (inst && inst.origem ? ' · planilha importada em ' + C.fmt(inst.origem.em) : '') : 'Ainda sem itens') + '</p>' +
      (itens.length ? '<div class="fx-grande">' + n0(n.emAndamento) + '<small>em andamento</small></div>' : '') +
      '</div><div class="redondas">' + redonda('novo', 'mais', 'Novo pedido') + redonda('importar', 'importar', 'Importar') + redonda('baixar-tudo', 'baixar', 'Baixar') + redonda('ir', 'fluxo', 'Fluxo', 'data-pagina="fluxo"') + '</div></div>' +
      (itens.length ? '<div class="fx-abas" role="tablist">' + abas.map(function (a) { return '<button role="tab" data-acao="aba" data-v="' + a[0] + '" data-ativa="' + (E.aba === a[0]) + '">' + a[1] + '</button>'; }).join('') + '</div>' : '') +
      '</section>';
  }
  function mesaDe(n, itens) {
    const c = contarAvisos(itens);
    const ana = n.res.fav + n.res.desf;
    const conc = n.lic.final + n.lic.fracas;
    const prox = n.proximas[0];
    if (E.aba === 'amostras') return [
      { rot: 'Com controle de entrega', cor: '#8b5cf6', val: n0(n.amostra.total), dica: n0(n.amostra.entregue) + ' entregues', a: 'data-acao="lista-amostra" data-v="com"' },
      { rot: 'Fora do prazo', cor: '#d92d5b', val: n0(c.prazoV), dica: c.prazoV ? 'A empresa não entregou a tempo' : 'Nenhuma', tom: c.prazoV ? 'atraso' : '', a: 'data-acao="lista-aviso" data-v="prazo"' },
      { rot: 'Do pedido à análise', cor: '#1d4ed8', val: n.tempoMedio == null ? '—' : n1(n.tempoMedio) + ' dias', dica: 'Média de ' + pl(n.tempos.length, 'amostra', 'amostras'), a: 'data-acao="lista-amostra" data-v="com"' },
      { rot: 'Para devolver', cor: '#d97706', val: n0(n.devol.pendente), dica: n0(n.devol.devolvida) + ' já devolvidas', a: 'data-acao="lista-aviso" data-v="devolver"' },
    ];
    if (E.aba === 'licitacao') return [
      { rot: 'Finalizados', cor: '#16865a', val: n0(n.lic.final), dica: pl(n.contratos.length, 'contrato', 'contratos'), a: 'data-acao="lista-lic" data-v="final"' },
      { rot: 'Fracassados', cor: '#d92d5b', val: n0(n.lic.fracas), dica: (conc ? pct(n.lic.fracas / conc) : '—') + ' dos que têm resultado', a: 'data-acao="lista-lic" data-v="fracas"' },
      { rot: 'Esperando a licitação', cor: '#1d4ed8', val: n0(n.etapas.parecer), dica: 'Parecer pronto, sem resultado', a: 'data-acao="ir-col" data-v="parecer"' },
      { rot: 'Pregões', cor: '#7c3aed', val: n0(n.pregoes), dica: pl(n.total, 'item', 'itens'), a: 'data-acao="ir" data-pagina="itens"' },
    ];
    if (E.aba === 'pareceristas') return [
      { rot: 'Pareceristas', cor: '#7c3aed', val: n0(n.pareceristas.length), dica: n.pareceristas[0] ? 'Mais pareceres: ' + n.pareceristas[0].nome : '', a: 'data-acao="ir" data-pagina="cadastros" data-cad="pareceristas"' },
      { rot: 'Aguardando parecer', cor: '#8b5cf6', val: n0(n.res.aguard), dica: 'Com o parecerista agora', a: 'data-acao="lista-res" data-v="aguard"' },
      { rot: 'Parecer sem nome', cor: '#d97706', val: n0(n.semParecerista), dica: 'Resultado sem quem fez', a: 'data-acao="lista-sem-nome"' },
      { rot: 'Desfavoráveis', cor: '#d92d5b', val: n0(n.res.desf), dica: (ana ? pct(n.res.desf / ana) : '—') + ' dos analisados', a: 'data-acao="lista-res" data-v="desf"' },
    ];
    return [
      { rot: 'Aprovação técnica', cor: C.RES.fav.cor, val: pct(n.aprovacao), dica: n0(n.res.fav) + ' favoráveis de ' + n0(ana) + ' analisadas', a: 'data-acao="lista-res" data-v="fav"' },
      { rot: 'Em análise', cor: C.RES.aguard.cor, val: n0(n.etapas.analise), dica: prox ? 'Próxima: ' + C.quando(prox.analise.iso) + (prox.analise.hora ? ', ' + prox.analise.hora : '') : 'Nenhuma marcada', a: 'data-acao="ir-col" data-v="analise"' },
      { rot: 'Pareceres atrasados', cor: C.RES.desf.cor, val: n0(c.atrasado), dica: c.atrasado ? 'A análise passou, sem resultado' : 'Nenhum', tom: c.atrasado ? 'atraso' : '', a: 'data-acao="lista-aviso" data-v="atrasado"' },
      { rot: 'Desclassificadas', cor: C.RES.descl.cor, val: n0(n.res.descl), dica: n0(n.motivos['Não entregou a amostra'] || 0) + ' não entregaram a amostra', a: 'data-acao="lista-res" data-v="descl"' },
    ];
  }
  function gradeGeral(n, itens) {
    const ana = n.res.fav + n.res.desf;
    const partes = ORDEM_RES.map(function (k) { return { k: k, nome: C.RES[k].nome, cor: C.RES[k].cor, v: n.res[k] }; });
    let h = '';
    if (E.inst === 'todas' && E.insts.length > 1) {
      const porInst = E.insts.map(function (i) { const x = { nome: i.sigla, total: 0, fav: 0, desf: 0, descl: 0, aguard: 0, sem: 0 }; i.itens.forEach(function (it) { x.total++; x[it.res || 'sem']++; }); return x; });
      h += cartao({ cls: 's3', titulo: 'Por instituição', corpo: legendaLinha() + barrasRes(porInst, 'usar-inst-nome') });
    }
    h += cartao({ cls: 's2', titulo: 'Resultado dos pareceres', acao: ['data-acao="ir" data-pagina="itens"', 'Ver itens'],
      corpo: '<div class="heroi"><span class="v">' + pct(n.aprovacao) + '</span><span class="t">de aprovação técnica: <b>' + n0(n.res.fav) + ' de ' + n0(ana) + '</b> amostras analisadas tiveram parecer favorável</span></div>' + pilha(partes, n.total) + legenda(partes, n.total, 'lista-res') });
    const semana = [];
    for (let i = 0; i < 7; i++) semana.push(C.somaDias(HOJE, i));
    const marcadas = itens.filter(function (it) { return C.etapa(it) === 'analise' && it.analise && it.analise.iso; });
    const semData = itens.filter(function (it) { return avisosDe(it).some(function (a) { return a.tipo === 'semdata'; }); }).length;
    h += cartao({ titulo: 'Próximas análises',
      corpo: '<div class="semana">' + semana.map(function (d, i) { return '<div data-hoje="' + (i === 0) + '"><span>' + C.SEMANA[C.diaSemana(d)] + '</span><b>' + d.slice(8) + '</b>' + (marcadas.some(function (it) { return it.analise.iso === d; }) ? '<i></i>' : '') + '</div>'; }).join('') + '</div>' +
        '<div class="linhas">' + (n.proximas.length ? n.proximas.slice(0, 4).map(function (it) { return linhaItem(it, { hora: [cap(C.quando(it.analise.iso)), it.analise.hora || 'sem hora'], sub: it.clinica + ' · ' + it.empresa + (it.pareceristas.length ? '' : ' · sem parecerista') }); }).join('') : vazio('Nenhuma análise marcada daqui para frente.')) +
        (semData ? linhaConta({ tom: 'alerta', ic: 'calendario', t: 'Sem data marcada', s: 'Em análise, mas sem dia', val: semData, acao: 'lista-aviso', v: 'semdata' }) : '') + '</div>',
      rodape: pl(n.proximas.length, 'análise marcada', 'análises marcadas') + '<button data-acao="ir-col" data-v="analise">Ver no Fluxo ' + ic('seta', 14) + '</button>' });
    h += cartao({ cls: 's2', titulo: 'Por clínica', corpo: legendaLinha() + barrasRes(E.todasCli ? n.clinicas : n.clinicas.slice(0, 8), 'lista-clinica'),
      rodape: n.clinicas.length > 8 ? (E.todasCli ? 'Todas as ' + n.clinicas.length + ' clínicas' : 'As 8 com mais itens') + '<button data-acao="todas-cli">' + (E.todasCli ? 'Mostrar menos' : 'Ver as ' + n.clinicas.length) + '</button>' : '' });
    const c = contarAvisos(itens);
    const at = [
      c.atrasado && { tom: 'atraso', ic: 'relogio', t: 'Pareceres atrasados', s: 'A análise passou e o resultado não veio', val: c.atrasado, acao: 'lista-aviso', v: 'atrasado' },
      c.prazoV && { tom: 'atraso', ic: 'caixa', t: 'Amostra fora do prazo', s: 'A empresa não entregou a tempo', val: c.prazoV, acao: 'lista-aviso', v: 'prazo' },
      c.sempessoa && { tom: 'alerta', ic: 'medico', t: 'Análise sem parecerista', s: 'Marcada, mas ninguém definido', val: c.sempessoa, acao: 'lista-aviso', v: 'sempessoa' },
      c.devolver && { tom: 'alerta', ic: 'devolver', t: 'Amostras para devolver', s: 'Devolução pedida e não feita', val: c.devolver, acao: 'lista-aviso', v: 'devolver' },
      c.diverg && { ic: 'info', t: 'Diferenças da planilha', s: 'Mesmo item com dados diferentes', val: c.diverg, acao: 'lista-aviso', v: 'diverg' },
    ].filter(Boolean);
    h += cartao({ titulo: 'Precisa de atenção', corpo: '<div class="linhas">' + (at.length ? at.map(linhaConta).join('') : vazio('Nada atrasado agora.')) + '</div>' });
    h += cartao({ titulo: 'Etapas do fluxo', corpo: barrasSimples(C.ETAPAS.map(function (e) { return { nome: e.nome, total: n.etapas[e.id], v: e.id }; }), '#7c3aed', 'ir-col', 'itens'), rodape: 'Clique numa etapa para abrir no Fluxo' });
    const mot = Object.keys(n.motivos).map(function (k) { return { nome: k, total: n.motivos[k] }; }).sort(function (a, b) { return b.total - a.total; });
    h += cartao({ titulo: 'Por que desclassificou', corpo: mot.length ? barrasSimples(mot, C.RES.descl.cor, 'lista-motivo', 'itens') : vazio('Nenhuma desclassificação.'), rodape: pl(n.res.descl, 'desclassificada', 'desclassificadas') });
    h += cartao({ titulo: 'Empresas com mais itens',
      corpo: '<div class="linhas">' + n.empresas.slice(0, 5).map(function (x) { return '<button class="linha" data-acao="lista-empresa" data-v="' + esc(x.nome) + '"><span class="ic">' + esc(iniciais(x.nome)) + '</span><span class="tx"><b>' + esc(x.nome) + '</b><small>' + resumoRes(x) + '</small></span><span class="vv">' + n0(x.total) + '</span></button>'; }).join('') + '</div>',
      rodape: pl(n.empresas.length, 'empresa', 'empresas') + '<button data-acao="ir" data-pagina="cadastros" data-cad="empresas">Ver todas ' + ic('seta', 14) + '</button>' });
    return h;
  }
  function gradeAmostras(n, itens) {
    const am = n.amostra;
    const partes = [['entregue', 'Entregue', '#16865a'], ['pedida', 'Esperando', '#8b5cf6'], ['desclassificar', 'Desclassificar', '#d97706'], ['nao_entregue', 'Não entregue', '#d92d5b']].map(function (p) { return { k: p[0], nome: p[1], cor: p[2], v: am[p[0]] }; });
    let h = cartao({ cls: 's2', titulo: 'Situação das amostras',
      corpo: am.total ? '<div class="heroi"><span class="v">' + n0(am.total) + '</span><span class="t">amostras com controle de entrega (pedido, prazo e situação)</span></div>' + pilha(partes, am.total) + legenda(partes, am.total, 'lista-amostra') : vazio('Nenhuma amostra com controle de entrega ainda.') });
    const pend = itens.filter(function (it) { return C.etapa(it) === 'amostra'; }).sort(function (a, b) { return ((a.amostra && a.amostra.prazo) || '9').localeCompare((b.amostra && b.amostra.prazo) || '9'); });
    h += cartao({ titulo: 'Esperando a amostra', corpo: '<div class="linhas">' + (pend.length ? pend.slice(0, 5).map(function (it) { return linhaItem(it, { sub: it.empresa + ' · ' + (it.amostra && it.amostra.prazo ? 'prazo ' + C.fmt(it.amostra.prazo) : 'sem prazo') }); }).join('') : vazio('Nenhuma amostra pendente.')) + '</div>' });
    const dev = itens.filter(function (it) { return it.devolucao && it.devolucao.solicitada && !it.devolucao.devolvida; });
    const datas = unicos(dev, function (it) { return it.devolucao.solicitada; });
    h += cartao({ cls: 's2', titulo: 'Devoluções',
      corpo: '<div class="heroi"><span class="v">' + n0(n.devol.pendente) + '</span><span class="t">para devolver · <b>' + n0(n.devol.devolvida) + '</b> já devolvidas' + (datas.length === 1 ? ' · todas pedidas em ' + C.fmt(datas[0]) : '') + '</span></div><div class="linhas">' +
        dev.slice(0, 4).map(function (it) { return linhaItem(it, { sub: it.empresa + ' · pedida em ' + C.fmt(it.devolucao.solicitada) }); }).join('') + '</div>',
      rodape: dev.length > 4 ? 'Mostrando 4 de ' + dev.length + '<button data-acao="lista-aviso" data-v="devolver">Ver todas ' + ic('seta', 14) + '</button>' : '' });
    h += cartao({ titulo: 'Do pedido à análise',
      corpo: n.tempos.length ? '<div class="heroi"><span class="v">' + n1(n.tempoMedio) + '</span><span class="t">dias em média, do pedido da amostra até a análise</span></div><div class="linhas">' +
        n.tempos.slice().sort(function (a, b) { return b.dias - a.dias; }).slice(0, 4).map(function (x) { return linhaItem(x.it, { sub: x.it.empresa, vv: n0(x.dias) + ' d' }); }).join('') + '</div>' : vazio('Precisa de itens com as 2 datas.'),
      rodape: 'Conta só ' + pl(n.tempos.length, 'amostra', 'amostras') + ' com as 2 datas' });
    return h;
  }
  function gradeLicitacao(n, itens) {
    const conc = n.lic.final + n.lic.fracas;
    const partes = [['final', 'Finalizado', '#16865a'], ['fracas', 'Fracassado', '#d92d5b'], ['sem', 'Sem resultado ainda', '#d6d1e3']].map(function (p) { return { k: p[0], nome: p[1], cor: p[2], v: n.lic[p[0]] }; });
    let h = cartao({ cls: 's2', titulo: 'Resultado da licitação',
      corpo: '<div class="heroi"><span class="v">' + (conc ? pct(n.lic.final / conc) : '—') + '</span><span class="t">das licitações com resultado foram finalizadas: <b>' + n0(n.lic.final) + ' de ' + n0(conc) + '</b></span></div>' + pilha(partes, n.total) + legenda(partes, n.total, 'lista-lic') });
    h += cartao({ titulo: 'Contratos', corpo: '<div class="linhas">' + (n.contratos.length ? n.contratos.slice(0, 5).map(function (x) {
      return '<button class="linha" data-acao="lista-texto" data-v="' + esc(x.num) + '"><span class="ic" data-tom="ok">' + ic('texto', 17) + '</span><span class="tx"><b>Contrato ' + esc(x.num) + '</b><small>' + esc(x.empresas.join(', ')) + '</small></span><span class="vv">' + n0(x.itens) + '</span></button>';
    }).join('') : vazio('Nenhum contrato ainda.')) + '</div>', rodape: pl(n.contratos.length, 'contrato', 'contratos') + ' · número = itens' });
    h += cartao({ cls: 's2', titulo: 'Fracassados por clínica', corpo: n.fracassadosPorClinica.length ? barrasSimples(n.fracassadosPorClinica, '#d92d5b', 'lista-fracas-cli', 'fracassados') : vazio('Nenhum fracassado.') });
    const anos = {};
    itens.forEach(function (it) { const m = (it.pe || '').match(/(20\d\d)/) || (it.nup || '').match(/\/(20\d\d)-/); const y = m ? m[1] : 'Sem ano'; anos[y] = anos[y] || { pe: new Set(), itens: 0 }; anos[y].pe.add(it.pe || it.nup); anos[y].itens++; });
    h += cartao({ titulo: 'Pregões por ano', corpo: '<div class="linhas">' + Object.keys(anos).sort().reverse().map(function (y) {
      return '<button class="linha" data-acao="lista-texto" data-v="' + esc(y === 'Sem ano' ? '' : y + '/') + '"><span class="ic">' + ic('pregao', 17) + '</span><span class="tx"><b>' + y + '</b><small>' + pl(anos[y].pe.size, 'pregão', 'pregões') + '</small></span><span class="vv">' + n0(anos[y].itens) + '</span></button>';
    }).join('') + '</div>', rodape: 'Número da direita = itens' });
    return h;
  }
  function gradePessoas(n, itens) {
    let h = cartao({ cls: 's2', titulo: 'Pareceres por pessoa', corpo: legendaLinha() + barrasRes(E.todasPes ? n.pareceristas : n.pareceristas.slice(0, 10), 'lista-pessoa'),
      rodape: n.pareceristas.length > 10 ? (E.todasPes ? 'Todas as ' + n.pareceristas.length + ' pessoas' : 'As 10 com mais pareceres') + '<button data-acao="todas-pes">' + (E.todasPes ? 'Mostrar menos' : 'Ver as ' + n.pareceristas.length) + '</button>' : '' });
    const ag = itens.filter(function (it) { return it.res === 'aguard'; }).sort(function (a, b) { return ((b.analise && b.analise.iso) || '').localeCompare((a.analise && a.analise.iso) || ''); });
    h += cartao({ titulo: 'Aguardando parecer', corpo: '<div class="linhas">' + (ag.length ? ag.slice(0, 5).map(function (it) { return linhaItem(it, { sub: (it.pareceristas.length ? it.pareceristas.join(', ') : 'Sem parecerista') + ' · ' + it.clinica }); }).join('') : vazio('Nenhum aguardando.')) + '</div>',
      rodape: ag.length > 5 ? 'Mostrando 5 de ' + ag.length + '<button data-acao="lista-res" data-v="aguard">Ver todos ' + ic('seta', 14) + '</button>' : '' });
    h += cartao({ cls: 's2', titulo: 'Em análise por clínica', corpo: n.analisePorClinica.length ? barrasSimples(n.analisePorClinica, C.RES.aguard.cor, 'fluxo-cli', 'em análise') : vazio('Nada em análise.') });
    const semNome = itens.filter(function (it) { return (it.res === 'fav' || it.res === 'desf' || it.res === 'descl') && !it.pareceristas.length; });
    h += cartao({ titulo: 'Parecer sem nome', corpo: '<div class="linhas">' + (semNome.length ? semNome.slice(0, 5).map(function (it) { return linhaItem(it, { sub: C.RES[it.res].nome + ' · ' + it.empresa }); }).join('') : vazio('Todos têm o nome de quem fez.')) + '</div>', rodape: 'Resultado lançado sem quem fez o parecer' });
    return h;
  }
  function vazioInst(inst) {
    if (!E.insts.length) {
      return '<section class="cartao vazio-inst"><div class="vazio-grande"><span class="ic">' + ic('predio', 28) + '</span><h3>Nenhuma instituição ainda</h3>' +
        (podeCriarInst() ? '<p>Comece criando a primeira (por exemplo, o hospital) e trazendo a planilha dela.</p><div class="bts"><button class="btn btn-roxo" data-acao="nova-inst">' + ic('mais', 17) + 'Nova instituição</button></div>'
          : '<p>Ainda não há instituição liberada para você. Fale com a administração.</p>') + '</div></section>';
    }
    const pode = inst ? podeEditar(inst.id) : instsEditaveis().length > 0;
    return '<section class="cartao vazio-inst"><div class="vazio-grande"><span class="ic">' + ic('planilha', 28) + '</span><h3>' + (inst ? 'O ' + esc(inst.sigla) + ' ainda não tem itens' : 'Nenhum item ainda') + '</h3>' +
      (pode ? '<p>Importe a planilha desta instituição ou crie o primeiro pedido de amostra.</p><div class="bts"><button class="btn btn-roxo" data-acao="importar">' + ic('importar', 17) + 'Importar planilha</button><button class="btn btn-claro" data-acao="novo">' + ic('mais', 17) + 'Novo pedido</button></div>'
        : '<p>Quando a equipe trouxer os itens, eles aparecem aqui.</p>') + '</div></section>';
  }
  function paginaPainel() {
    const itens = itensAtuais();
    const inst = E.inst === 'todas' ? null : instDe(E.inst);
    const n = C.numeros(itens);
    let h = faixaPainel(n, inst, itens);
    if (!itens.length) return h + vazioInst(inst);
    h += '<div class="mesa">' + mesaDe(n, itens).map(function (m) {
      return '<button ' + m.a + '><div class="rot"><span class="pt" style="background:' + m.cor + '"></span>' + m.rot + '</div><div class="val">' + m.val + '</div><div class="dica"' + (m.tom ? ' data-tom="' + m.tom + '"' : '') + ' title="' + esc(m.dica) + '">' + esc(m.dica) + '</div></button>';
    }).join('') + '</div>';
    const g = E.aba === 'amostras' ? gradeAmostras : E.aba === 'licitacao' ? gradeLicitacao : E.aba === 'pareceristas' ? gradePessoas : gradeGeral;
    return h + '<div class="grade">' + g(n, itens) + '</div>';
  }

  /* ── Fluxo (Kanban) ── */
  function cartaoKanban(it) {
    const est = linhaEstado(it);
    const e = C.etapa(it);
    let pessoas = it.pareceristas.slice(0, 2).map(function (p) { return avatar(p); }).join('');
    if (it.pareceristas.length > 2) pessoas += '<span class="av" style="background:#a29bb5">+' + (it.pareceristas.length - 2) + '</span>';
    const semPessoa = !it.pareceristas.length && avisosDe(it).some(function (a) { return a.tipo === 'sempessoa'; });
    return '<article class="kc' + (E.destaque.indexOf(it.id) >= 0 ? ' novo-brilho' : '') + '" draggable="' + podeEditar(it.inst) + '" tabindex="0" role="button" data-acao="ficha" data-id="' + it.id + '">' +
      '<span class="filete" data-tom="' + tomDe(it) + '"></span>' +
      '<h4>' + esc(it.materialCurto) + '</h4><div class="emp">' + esc(it.empresa) + '</div>' +
      '<div class="pg">' + (E.inst === 'todas' ? esc(siglaDe(it.inst)) + ' · ' : '') + 'Pregão ' + esc(it.pe || '—') + ' · ' + esc(it.item.rotulo) + '</div>' +
      '<div class="tags">' + seloCli(it.clinica) + (it.res && it.res !== 'aguard' ? seloRes(it) : '') + seloLic(it) + (semPessoa ? '<span class="selo selo-alerta">Sem parecerista</span>' : '') + '</div>' +
      '<div class="rod"><span data-tom="' + (est.tom || '') + '">' + ic(est.ic, 14) + esc(est.txt) + '</span><span class="av-grupo">' + pessoas + '</span></div></article>';
  }
  function filtrarFluxo(itens) {
    const f = E.fk;
    return itens.filter(function (it) {
      return casa(it, f.texto) && (!f.clinica || it.clinica === f.clinica) && (!f.pessoa || it.pareceristas.indexOf(f.pessoa) >= 0) &&
        (!f.res || (it.res || 'sem') === f.res) && (!f.soAviso || avisosDe(it).some(function (a) { return a.tom !== 'info'; }));
    });
  }
  function ordenarColuna(e, lista) {
    const dataDe = function (it) { return it.analise && it.analise.iso ? it.analise.iso + ' ' + horaOrd(it.analise.hora) : ''; };
    if (e === 'amostra') return lista.sort(function (a, b) { return ((a.amostra && a.amostra.prazo) || '9').localeCompare((b.amostra && b.amostra.prazo) || '9'); });
    if (e === 'analise') {
      const grupo = function (it) { if (it.analise && it.analise.iso) return C.dias(it.analise.iso) >= 0 ? 0 : 1; return it.analise && it.analise.catalogo ? 3 : 2; };
      return lista.sort(function (a, b) { return grupo(a) - grupo(b) || dataDe(a).localeCompare(dataDe(b)); });
    }
    return lista.sort(function (a, b) { return dataDe(b).localeCompare(dataDe(a)) || (a.pe || '').localeCompare(b.pe || ''); });
  }
  function paginaFluxo() {
    const todos = itensAtuais();
    const lista = filtrarFluxo(todos);
    const col = { amostra: [], analise: [], parecer: [], encerrado: [] };
    lista.forEach(function (it) { col[C.etapa(it)].push(it); });
    const podeMexer = E.inst === 'todas' ? instsEditaveis().length > 0 : podeEditar(E.inst);
    let h = cabPagina('Fluxo', podeMexer ? 'Arraste o cartão para a próxima etapa: o sistema pede só o que falta.' : 'Veja em que etapa está cada item. Toque no cartão para abrir a ficha.', '<button class="btn btn-claro" data-acao="importar">' + ic('importar', 17) + 'Importar</button><button class="btn btn-roxo" data-acao="novo">' + ic('mais', 17) + 'Novo pedido</button>');
    h += '<div class="kb-barra">' + buscaPilula('fk.texto', E.fk.texto, 'Buscar no fluxo…') + '<div class="filtros">' +
      filtroSelect('fk.clinica', E.fk.clinica, unicos(todos, function (it) { return it.clinica; }), 'Todas as clínicas') +
      filtroSelect('fk.pessoa', E.fk.pessoa, unicos(todos, function (it) { return it.pareceristas; }), 'Todos os pareceristas') +
      filtroSelect('fk.res', E.fk.res, RES_OPCOES, 'Qualquer resultado') +
      '<button class="chave" data-acao="alternar" data-campo="fk.soAviso" data-ligada="' + E.fk.soAviso + '"><i></i>Só com aviso</button>' +
      (temFiltro(E.fk) ? '<button class="limpar" data-acao="limpar" data-v="fk">Limpar</button>' : '') + '</div>' +
      '<span class="contador">' + (lista.length === todos.length ? pl(todos.length, 'item', 'itens') : n0(lista.length) + ' de ' + pl(todos.length, 'item', 'itens')) + '</span></div>';
    h += '<div class="kb-abas" role="tablist">' + C.ETAPAS.map(function (e) { return '<button data-acao="col-cel" data-v="' + e.id + '" data-ativa="' + (E.colCel === e.id) + '">' + e.nome + '<span>' + n0(col[e.id].length) + '</span></button>'; }).join('') + '</div>';
    h += '<div class="kb-colunas">' + C.ETAPAS.map(function (e) {
      const cards = ordenarColuna(e.id, col[e.id]);
      const lim = limCol(e.id);
      return '<section class="kb-coluna" data-etapa="' + e.id + '" data-ativa="' + (E.colCel === e.id) + '">' +
        '<div class="kb-coluna-topo"><span class="pt" style="background:' + e.cor + '"></span><b>' + e.nome + '</b><span class="n">' + n0(cards.length) + '</span></div>' +
        '<div class="kb-coluna-dica">' + e.dica + '</div>' +
        (cards.length ? cards.slice(0, lim).map(cartaoKanban).join('') : '<div class="kb-vazia">Nenhum item aqui' + (temFiltro(E.fk) ? ' com esses filtros' : '') + '</div>') +
        (cards.length > lim ? '<button class="kb-mais" data-acao="mais-col" data-v="' + e.id + '">Mostrar mais ' + Math.min(LIM_COL, cards.length - lim) + ' (faltam ' + n0(cards.length - lim) + ')</button>' : '') +
        (e.id === 'amostra' ? '<button class="kb-add" data-acao="novo">' + ic('mais', 16) + 'Novo pedido de amostra</button>' : '') + '</section>';
    }).join('') + '</div>';
    return h;
  }

  /* ── Itens (lista) ── */
  const SEGM = {
    andamento: ['Em andamento', function (it) { return C.etapa(it) !== 'encerrado'; }],
    aviso: ['Com aviso', function (it) { return avisosDe(it).length > 0; }],
    encerrados: ['Encerrados', function (it) { return C.etapa(it) === 'encerrado'; }],
    todos: ['Todos', function () { return true; }],
  };
  function passaLista(it, f, semRes) {
    if (!casa(it, f.texto)) return false;
    if (f.clinica && it.clinica !== f.clinica) return false;
    if (f.pessoa && it.pareceristas.indexOf(f.pessoa) < 0) return false;
    if (f.empresa && it.empresa !== f.empresa) return false;
    if (!semRes && f.res && (it.res || 'sem') !== f.res) return false;
    if (f.aviso) {
      if (f.aviso === 'semnome') { if (!((it.res === 'fav' || it.res === 'desf' || it.res === 'descl') && !it.pareceristas.length)) return false; }
      else if (!avisosDe(it).some(function (a) { return a.tipo === f.aviso; })) return false;
    }
    if (f.motivo && it.motivo !== f.motivo) return false;
    if (f.amostra && !(it.amostra && (f.amostra === 'com' || it.amostra.status === f.amostra))) return false;
    if (f.lic && (it.lic || 'sem') !== f.lic) return false;
    return true;
  }
  function itensDaLista() { return itensAtuais().filter(SEGM[E.segm][1]).filter(function (it) { return passaLista(it, E.fl); }); }
  function chipsEspeciais() {
    const f = E.fl, ch = [];
    if (f.aviso) ch.push(['fl.aviso', AVISO_NOME[f.aviso] || f.aviso]);
    if (f.motivo) ch.push(['fl.motivo', 'Motivo: ' + f.motivo]);
    if (f.amostra) ch.push(['fl.amostra', 'Amostra: ' + AMOSTRA_NOME[f.amostra]]);
    if (f.lic) ch.push(['fl.lic', 'Licitação: ' + LIC_NOME[f.lic]]);
    if (f.res === 'sem') ch.push(['fl.res', 'Sem resultado']);
    return ch.map(function (c) { return '<button class="chip-filtro" data-acao="tirar-filtro" data-campo="' + c[0] + '" title="Tirar este filtro">' + esc(c[1]) + ic('x', 14) + '</button>'; }).join('');
  }
  function linhaLista(it) {
    const est = linhaEstado(it);
    const e = ETAPA[C.etapa(it)];
    return '<button class="li" data-acao="ficha" data-id="' + it.id + '">' +
      '<span class="cl" style="background:' + tom(it.clinica)[1] + '" title="' + esc(it.clinica) + '">' + esc(iniciais(it.clinica)) + '</span>' +
      '<span class="pr"><b>' + esc(it.materialCurto) + '</b><small>' + esc(it.empresa) + ' · ' + esc(it.item.rotulo) + ' · ' + esc(it.clinica) + '</small></span>' +
      '<span class="co">' + e.nome + '<small' + (est.tom ? ' data-tom="' + est.tom + '"' : '') + '>' + esc(est.txt) + '</small></span>' +
      '<span class="co">' + (seloRes(it, true) || '<span class="selo selo-sem">Sem resultado</span>') + '</span>' +
      '<span class="co">' + (it.pareceristas.length ? esc(it.pareceristas[0]) + (it.pareceristas.length > 1 ? '<small>+ ' + esc(it.pareceristas.slice(1).join(', ')) + '</small>' : '') : '<small>—</small>') + '</span>' +
      '<span class="seta">' + ic('seta', 16) + '</span>' +
      '<span class="co cel"><small' + (est.tom ? ' data-tom="' + est.tom + '"' : '') + '>' + e.nome + ' · ' + esc(est.txt) + '</small></span></button>';
  }
  function listaAgrupada(lista) {
    if (!lista.length) return '<div class="lista"><div class="vazio" style="padding:40px 16px">Nenhum item com esses filtros.</div></div>';
    const grupos = new Map();
    lista.forEach(function (it) { const k = it.inst + '|' + (it.pe || it.nup || '—'); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(it); });
    // pregão mais novo primeiro: «2026/0001» e «20260001» contam igual (só os 8 primeiros dígitos)
    const ordem = function (k) { const pe = k.split('|').slice(1).join('|'); return k.split('|')[0] + '|' + (pe.replace(/\D/g, '').slice(0, 8) || '0'); };
    const chaves = Array.from(grupos.keys()).sort(function (a, b) { return ordem(b).localeCompare(ordem(a)) || b.localeCompare(a); });
    let h = '<div class="lista"><div class="li-cab"><span></span><span>Item</span><span>Etapa</span><span>Resultado</span><span>Parecerista</span><span></span></div>';
    let mostrados = 0;
    for (const k of chaves) {
      if (mostrados >= E.limLista) break;
      const its = grupos.get(k).sort(function (a, b) { return a.item.rotulo.localeCompare(b.item.rotulo, 'pt-BR', { numeric: true }); });
      const a = its[0];
      const clinicas = unicos(its, function (x) { return x.clinica; });
      h += '<div class="li-grupo">' + (E.inst === 'todas' ? esc(siglaDe(a.inst)) + ' · ' : '') + 'Pregão ' + esc(a.pe || '—') + '<small>NUP ' + esc(a.nup || '—') + ' · ' + esc(clinicas.join(', ')) + ' · ' + pl(its.length, 'item', 'itens') + '</small></div>';
      for (const it of its) { if (mostrados >= E.limLista) break; h += linhaLista(it); mostrados++; }
    }
    const resta = lista.length - mostrados;
    return h + '<div class="lista-pe">' + (resta > 0 ? '<button class="btn btn-claro" data-acao="mais-lista">Mostrar mais (faltam ' + n0(resta) + ')</button>' : '<span class="contador" style="margin:0">Fim da lista · ' + pl(lista.length, 'item', 'itens') + '</span>') + '</div></div>';
  }
  function paginaItens() {
    const todos = itensAtuais();
    const noSeg = todos.filter(SEGM[E.segm][1]);
    const semRes = noSeg.filter(function (it) { return passaLista(it, E.fl, true); });
    const lista = semRes.filter(function (it) { return !E.fl.res || (it.res || 'sem') === E.fl.res; });
    let h = '<section class="faixa faixa-lista"><div class="fx-topo"><div><div class="fx-rot">Itens · ' + esc(nomeEscopo()) + '</div><h1 class="fx-titulo">Todos os itens</h1><p class="fx-sub">Por pregão, do pedido da amostra ao contrato. Clique num item para abrir a ficha.</p></div>' +
      '<div class="redondas">' + redonda('novo', 'mais', 'Novo pedido') + redonda('baixar', 'baixar', 'Baixar') + redonda('importar', 'importar', 'Importar') + '</div></div></section>';
    h += '<div class="lista-nums">' + ['fav', 'aguard', 'descl', 'desf'].map(function (k) {
      return '<button data-acao="filtro-res" data-v="' + k + '" data-ativo="' + (E.fl.res === k) + '"><div class="rot"><i style="background:' + C.RES[k].cor + '"></i>' + C.RES[k].nome + '</div><div class="val">' + n0(semRes.filter(function (it) { return it.res === k; }).length) + '</div></button>';
    }).join('') + '</div>';
    h += '<div class="lista-barra"><div class="segm" role="tablist">' + Object.keys(SEGM).map(function (k) {
      return '<button data-acao="segm" data-v="' + k + '" data-ativa="' + (E.segm === k) + '">' + SEGM[k][0] + '<span>' + n0(todos.filter(SEGM[k][1]).length) + '</span></button>';
    }).join('') + '</div>' + buscaPilula('fl.texto', E.fl.texto, 'Buscar nos itens…') + '<div class="filtros">' +
      filtroSelect('fl.clinica', E.fl.clinica, unicos(todos, function (it) { return it.clinica; }), 'Todas as clínicas') +
      filtroSelect('fl.pessoa', E.fl.pessoa, unicos(todos, function (it) { return it.pareceristas; }), 'Todos os pareceristas') +
      filtroSelect('fl.empresa', E.fl.empresa, unicos(todos, function (it) { return it.empresa; }), 'Todas as empresas') + chipsEspeciais() +
      (temFiltro(E.fl) ? '<button class="limpar" data-acao="limpar" data-v="fl">Limpar filtros</button>' : '') + '</div>' +
      '<span class="contador">' + pl(lista.length, 'item', 'itens') + '</span><button class="btn btn-branco" data-acao="baixar">' + ic('baixar', 17) + 'Baixar planilha</button></div>';
    return h + listaAgrupada(lista);
  }

  /* ── Instituições, cadastros e acesso ── */
  function cartaoInst(i) {
    const n = C.numeros(i.itens);
    const c = contarAvisos(i.itens);
    return '<button class="inst-cartao" data-acao="abrir-inst" data-id="' + i.id + '" data-ativa="' + (E.inst === i.id) + '">' +
      '<div class="topo"><span class="letra" style="background:' + i.cor + (i.sigla.length > 2 ? ';font-size:14px' : '') + '">' + esc(i.sigla.slice(0, 3)) + '</span><div class="nm"><b>' + esc(i.sigla) + '</b><small>' + esc(i.nome) + '</small></div></div>' +
      (i.itens.length ? '<div class="prog"><span><span style="width:' + ((n.aprovacao || 0) * 100).toFixed(1) + '%"></span></span><b>' + pct(n.aprovacao) + ' aprovação</b></div>' +
        '<div class="info"><span><b>' + n0(n.total) + '</b> itens</span><span><b>' + n0(n.pregoes) + '</b> pregões</span><span><b>' + n0(n.etapas.analise) + '</b> em análise</span>' + (c.atrasado ? '<span style="color:#c81e4b"><b>' + n0(c.atrasado) + '</b> atrasados</span>' : '') + '</div>'
        : '<div class="info">Ainda sem itens</div>') +
      '<div class="orig">' + ic('planilha', 15) + '<span>' + (i.origem ? 'Planilha importada em ' + C.fmt(i.origem.em) + ' (' + n0(i.origem.linhas) + ' linhas)' : 'Sem planilha importada') + '</span></div></button>';
  }
  function paginaInstituicoes() {
    return cabPagina('Instituições', 'Cada instituição tem os seus itens. No menu, troque de instituição ou veja todas juntas.',
      '<button class="btn btn-claro" data-acao="usar-inst" data-id="todas">' + ic('painel', 17) + 'Painel de todas</button><button class="btn btn-roxo" data-acao="nova-inst">' + ic('mais', 17) + 'Nova instituição</button>') +
      (E.insts.length || podeCriarInst() ? '<div class="inst-grade">' + E.insts.map(cartaoInst).join('') + '<button class="inst-nova" data-acao="nova-inst"><span>' + ic('mais', 22) + '</span>Nova instituição<small>Do zero ou com a planilha dela</small></button></div>' : vazioInst(null));
  }
  function paginaCadastros() {
    const n = C.numeros(itensAtuais());
    const abas = [['clinicas', 'Clínicas', n.clinicas, 'clinica', 'lista-clinica'], ['pareceristas', 'Pareceristas', n.pareceristas, 'pessoa', 'lista-pessoa'], ['empresas', 'Empresas', n.empresas, 'empresa', 'lista-empresa']];
    const a = abas.filter(function (x) { return x[0] === E.cadAba; })[0] || abas[0];
    return cabPagina('Clínicas e pessoas', 'As listas de onde você escolhe em vez de digitar. Corrija um nome aqui e ele muda em todos os itens.', '') +
      '<div class="lista-barra"><div class="segm" role="tablist">' + abas.map(function (x) { return '<button data-acao="cad-aba" data-v="' + x[0] + '" data-ativa="' + (a[0] === x[0]) + '">' + x[1] + '<span>' + x[2].length + '</span></button>'; }).join('') + '</div></div>' +
      '<section class="cartao"><div class="cartao-corpo">' + (a[2].length ? a[2].map(function (x) {
        return '<div class="pessoa">' + avatar(x.nome, 38) + '<div class="tx"><b>' + esc(x.nome) + '</b><small>' + pl(x.total, 'item', 'itens') + ' · ' + resumoRes(x) + '</small></div>' +
          '<button class="cartao-acao" data-acao="' + a[4] + '" data-v="' + esc(x.nome) + '">Ver itens</button><button class="cartao-acao" data-acao="renomear" data-tipo="' + a[3] + '" data-nome="' + esc(x.nome) + '">' + ic('editar', 14) + 'Corrigir</button></div>';
      }).join('') : vazio('Nada aqui ainda.')) + '</div></section>';
  }
  const PAPEIS = [
    ['ver', 'olho', 'Só vê', 'Vê o painel, o fluxo e as fichas e baixa a planilha'],
    ['editar', 'editar', 'Pode editar', 'Cria pedidos, move cartões, registra parecer e importa planilha'],
    ['admin', 'cadeado', 'Administração', 'Tudo, mais criar instituição e cuidar da equipe (logins e senhas)'],
  ];
  function ondePode(p) {
    if (p.papel === 'admin' || p.todas) return 'todas as instituições';
    const s = (p.instituicoes || []).map(siglaDe).filter(Boolean);
    return s.length ? s.join(', ') : 'nenhuma instituição';
  }
  function paginaEquipe() {
    if (!souAdmin()) return cabPagina('Equipe', 'Só a administração cuida da equipe.', '');
    const acoes = '<button class="btn btn-roxo" data-acao="novo-usuario">' + ic('mais', 17) + 'Novo usuário</button>';
    const sub = 'Quem entra no sistema. Você cria o login e a senha de cada pessoa e passa para ela; não precisa confirmar e-mail.';
    if (!E.equipe) {
      if (!E.equipeCarregando && !E.equipeErro) carregarEquipe();
      return cabPagina('Equipe', sub, acoes) + '<section class="cartao"><div class="cartao-corpo">' +
        (E.equipeErro ? '<div class="erro-form">' + esc(E.equipeErro) + '</div><button class="btn btn-claro" data-acao="recarregar-equipe" style="margin-top:12px">Tentar de novo</button>' : vazio('Carregando a equipe…')) + '</div></section>';
    }
    const corpo = E.equipe.map(function (p) {
      const souEu = E.eu && p.id === E.eu.id;
      const ultimo = p.ultimo_acesso ? 'último acesso em ' + C.fmt(String(p.ultimo_acesso).slice(0, 10)) : 'ainda não entrou';
      return '<div class="pessoa" data-ativo="' + p.ativo + '">' + avatar(p.nome || p.email, 38) +
        '<div class="tx"><b>' + esc(p.nome || p.email) + (souEu ? ' <span class="selo selo-eu">você</span>' : '') + (p.ativo ? '' : ' <span class="selo selo-off">desativado</span>') + '</b>' +
        '<small>' + esc(p.email) + '</small><small>' + (PAPEL_NOME[p.papel] || '') + ' · ' + ondePode(p) + ' · ' + ultimo + '</small></div>' +
        '<div class="pessoa-acoes">' + (souEu
          ? '<button class="cartao-acao" data-acao="minha-senha">' + ic('cadeado', 14) + 'Minha senha</button>'
          : '<button class="cartao-acao" data-acao="senha-de" data-id="' + p.id + '" aria-label="Redefinir a senha de ' + esc(p.nome || p.email) + '">' + ic('cadeado', 14) + 'Redefinir senha</button>' +
            '<button class="cartao-acao" data-acao="editar-usuario" data-id="' + p.id + '" aria-label="Editar ' + esc(p.nome || p.email) + '">' + ic('editar', 14) + 'Editar</button>' +
            '<button class="cartao-acao" data-acao="ativo-usuario" data-id="' + p.id + '" aria-label="' + (p.ativo ? 'Desativar' : 'Reativar') + ' o acesso de ' + esc(p.nome || p.email) + '">' + (p.ativo ? ic('x', 14) + 'Desativar' : ic('ok', 14) + 'Reativar') + '</button>') +
        '</div></div>';
    }).join('');
    const nAtivos = E.equipe.filter(function (p) { return p.ativo; }).length;
    return cabPagina('Equipe', sub, acoes) + '<div class="grade">' +
      cartao({ cls: 's2', titulo: pl(nAtivos, 'pessoa com acesso', 'pessoas com acesso'), corpo: corpo || vazio('Ninguém ainda.') }) +
      cartao({ titulo: 'O que cada um pode', corpo: '<div class="linhas">' + PAPEIS.map(function (p) { return '<div class="linha"><span class="ic">' + ic(p[1], 17) + '</span><span class="tx"><b>' + p[2] + '</b><small style="white-space:normal">' + p[3] + '</small></span></div>'; }).join('') + '</div>',
        rodape: 'Tudo o que cada um faz fica no histórico do item' }) + '</div>';
  }
  function paginaCarregando() {
    if (E.falhaCarga) {
      return '<section class="cartao vazio-inst"><div class="vazio-grande"><span class="ic">' + ic('alerta', 28) + '</span><h3>Não deu para abrir os dados</h3><p>' + esc(E.falhaCarga) + '</p>' +
        '<div class="bts"><button class="btn btn-roxo" data-acao="recarregar-tudo">Tentar de novo</button></div></div></section>';
    }
    return '<section class="cartao vazio-inst"><div class="vazio-grande"><span class="ic">' + ic('relogio', 28) + '</span><h3>Abrindo os dados…</h3><p>Só um instante.</p></div></section>';
  }
  function htmlPagina() {
    if (E.carregando || E.falhaCarga) return paginaCarregando();
    if (E.pagina === 'equipe') return paginaEquipe();
    if (E.pagina === 'instituicoes') return paginaInstituicoes();
    if (!E.insts.length) return cabPagina(TITULO[E.pagina] || 'Painel', '', '') + vazioInst(null);
    if (E.pagina === 'fluxo') return paginaFluxo();
    if (E.pagina === 'itens') return paginaItens();
    if (E.pagina === 'cadastros') return paginaCadastros();
    return paginaPainel();
  }

  /* ── Ficha do item (gaveta) ── */
  function bloco(icone, titulo, corpo) { return '<section class="bloco"><h3>' + ic(icone, 17) + titulo + '</h3>' + corpo + '</section>'; }
  function dados(pares) { return '<dl class="dados">' + pares.filter(Boolean).map(function (p) { return '<dt>' + p[0] + '</dt><dd>' + p[1] + '</dd>'; }).join('') + '</dl>'; }
  function devolucaoLinha(it) {
    const d = it.devolucao;
    if (!d) return null;
    const txt = d.devolvida ? 'Devolvida' + (d.forma ? ' · ' + d.forma : '') : d.solicitada ? 'Pedida em ' + C.fmt(d.solicitada) + ', ainda não devolvida' : 'Sem data';
    return ['Devolução', esc(txt) + (d.nota ? '<small>' + esc(d.nota) + '</small>' : '')];
  }
  function analiseTxt(it) {
    if (!it.analise) return '<span class="falta">Sem data marcada</span>';
    if (it.analise.catalogo) return 'Por catálogo';
    if (it.analise.texto) return esc(it.analise.texto);
    const d = C.dias(it.analise.iso);
    return C.fmt(it.analise.iso) + (it.analise.hora ? ', ' + it.analise.hora : '') + '<small>' + (d === 0 ? 'Hoje' : d === 1 ? 'Amanhã' : d === -1 ? 'Ontem' : d > 0 ? 'Daqui a ' + d + ' dias' : 'Há ' + (-d) + ' dias') + '</small>';
  }
  function linhaTempo(it) {
    const ev = [];
    const tem = function (o) { return it.origem.indexOf(o) >= 0; };
    if (tem('pareceres')) ev.push({ d: it.importadoEm, tom: 'sistema', txt: 'Veio da planilha: aba «' + ((it.abas && it.abas.pareceres) || 'Pareceres') + '», linha ' + it.linhas.pareceres });
    if (tem('amostras')) ev.push({ d: it.importadoEm, tom: 'sistema', txt: (tem('pareceres') ? 'Também estava na aba «' : 'Veio da planilha: aba «') + ((it.abas && it.abas.amostras) || 'Amostras') + '», linha ' + it.linhas.amostras + (tem('pareceres') ? ': as 2 linhas viraram este item' : '') });
    if (it.amostra && it.amostra.solicitada) ev.push({ d: it.amostra.solicitada, txt: 'Amostra pedida à empresa' });
    if (it.amostra && it.amostra.prazo) ev.push({ d: it.amostra.prazo, txt: 'Prazo para entregar a amostra' });
    if (it.analise && it.analise.iso) ev.push({ d: it.analise.iso, txt: 'Análise' + (it.analise.hora ? ' às ' + it.analise.hora : '') + (it.pareceristas.length ? ' · ' + it.pareceristas.join(', ') : '') });
    if (it.devolucao && it.devolucao.solicitada) ev.push({ d: it.devolucao.solicitada, txt: 'Devolução da amostra pedida' });
    it.hist.forEach(function (x, i) { ev.push({ d: x.d, tom: 'agora', txt: x.txt + ' · por ' + x.quem, ord: 1000 + i }); });
    ev.sort(function (a, b) { return a.d.localeCompare(b.d) || (a.ord || 0) - (b.ord || 0); });
    return '<div class="linha-tempo">' + ev.map(function (x) {
      return '<div><i' + (x.tom ? ' data-tom="' + x.tom + '"' : '') + '></i><span>' + C.fmt(x.d) + '</span><b>' + esc(x.txt) + (x.d > HOJE ? ' (previsto)' : '') + '</b></div>';
    }).join('') + '</div>';
  }
  function botaoAviso(a, it) {
    const b = function (acao, para, txt) { return '<button class="mini" data-acao="' + acao + '" data-id="' + it.id + '"' + (para ? ' data-para="' + para + '"' : '') + '>' + txt + '</button>'; };
    if (a.tipo === 'atrasado') return b('mover', 'parecer', 'Registrar parecer');
    if (a.tipo === 'semdata') return b('mover', 'analise', 'Marcar a análise');
    if (a.tipo === 'sempessoa') return b('mover', 'analise', 'Definir');
    if (a.tipo === 'prazo') return b('mover', 'analise', 'Chegou');
    if (a.tipo === 'devolver') return b('devolvida', null, 'Já devolvi');
    return '';
  }
  function htmlFicha(it) {
    const e = C.etapa(it);
    const idx = C.ETAPAS.map(function (x) { return x.id; }).indexOf(e);
    const pode = podeEditar(it.inst);
    let h = '<div class="veu" data-acao="fechar"></div><aside class="gaveta" role="dialog" aria-modal="true" aria-label="Ficha do item" data-editar="' + (pode ? 'sim' : 'nao') + '">';
    h += '<div class="gaveta-cab"><div class="sup">' + ic('pregao', 15) + '<span>' + esc(siglaDe(it.inst)) + ' · Pregão ' + esc(it.pe || '—') + ' · ' + esc(it.item.rotulo) + '</span><button class="fechar" data-acao="fechar" aria-label="Fechar">' + ic('x', 18) + '</button></div>' +
      '<h2>' + esc(it.materialCurto) + '</h2><div class="emp">' + esc(it.empresa) + '</div><div class="tags">' + seloCli(it.clinica) + seloRes(it) + seloLic(it) + '</div>' +
      '<div class="etapas">' + C.ETAPAS.map(function (x, i) {
        const feito = i < idx || e === 'encerrado';
        const fracas = i === 3 && it.lic === 'fracas';
        return '<button data-acao="mover" data-id="' + it.id + '" data-para="' + x.id + '" data-feito="' + feito + '" data-atual="' + (i === idx) + '"' + (fracas ? ' data-fim="fracas"' : '') + ' title="' + (i === idx ? 'Etapa atual' : 'Mover para «' + x.nome + '»') + '"><span>' + (fracas ? ic('x', 13) : feito ? ic('ok', 14) : '') + '</span>' + x.nome + '</button>';
      }).join('') + '</div></div>';
    h += '<div class="gaveta-corpo">';
    avisosDe(it).forEach(function (a) {
      if (a.tipo === 'diverg') return;
      h += '<div class="aviso-linha" data-tom="' + a.tom + '">' + ic(a.tom === 'atraso' ? 'relogio' : 'alerta', 17) + '<span>' + esc(a.txt) + '</span>' + botaoAviso(a, it) + '</div>';
    });
    (it.diverg || []).forEach(function (d, i) {
      h += '<div class="aviso-linha aviso-diverg" data-tom="info">' + ic('info', 17) + '<span>As 2 abas da planilha não batem no <b>' + esc(d.campo.toLowerCase()) + '</b>. Qual vale?</span><span class="opcoes">' +
        '<button data-acao="diverg" data-id="' + it.id + '" data-i="' + i + '" data-lado="pareceres">' + esc(d.pareceres) + '<small>aba Pareceres</small></button>' +
        '<button data-acao="diverg" data-id="' + it.id + '" data-i="' + i + '" data-lado="amostras">' + esc(d.amostras) + '<small>aba Amostras</small></button></span></div>';
    });
    const blocos = {
      analise: bloco('medico', 'Análise e parecer', dados([
        ['Data da análise', analiseTxt(it)],
        ['Parecerista', it.pareceristas.length ? it.pareceristas.map(esc).join('<br>') : '<span class="falta">Ninguém definido</span>'],
        ['Resultado', it.res ? C.RES[it.res].nome + (it.motivo ? '<small>' + esc(it.motivo) + '</small>' : '') : '<span class="falta">Ainda sem parecer</span>'],
      ])),
      amostra: it.amostra ? bloco('caixa', 'Amostra', dados([
        ['Pedida em', it.amostra.solicitada ? C.fmt(it.amostra.solicitada) : '—'],
        ['Prazo para entregar', it.amostra.prazo ? C.fmt(it.amostra.prazo) : '—'],
        ['Situação', AMOSTRA_NOME[it.amostra.status] || '—'],
        it.amostra.obs ? ['Observação', esc(it.amostra.obs)] : null,
        devolucaoLinha(it),
      ])) : bloco('caixa', 'Amostra', '<p class="nota">Na planilha, este item só estava na aba de pareceres (sem pedido nem prazo de amostra).</p>' + (it.devolucao ? dados([devolucaoLinha(it)]) : '')),
      pedido: bloco('pregao', 'Pedido', dados([
        ['Pregão', esc(it.pe || '—')], ['NUP', esc(it.nup || '—')], ['Item', esc(it.item.rotulo)], it.ata ? ['Ata', esc(it.ata)] : null,
        ['Clínica', esc(it.clinica) + (it.clinicaDeduzida ? '<small>Estava em branco: veio do mesmo NUP</small>' : '')],
        ['Empresa', esc(it.empresa)],
      ])),
      material: bloco('texto', 'Material', '<div class="texto-material">' + esc(it.material || 'Sem descrição') + '</div>'),
      licitacao: bloco('bandeira', 'Licitação', dados([['Resultado', it.lic ? LIC_NOME[it.lic] : '<span class="falta">Ainda sem resultado</span>'], ['Contrato', it.contrato ? esc(it.contrato) : '—']])),
      historico: bloco('historico', 'Histórico', linhaTempo(it)),
    };
    const ordem = e === 'amostra' ? ['amostra', 'pedido', 'material', 'analise', 'licitacao', 'historico'] : e === 'encerrado' ? ['licitacao', 'analise', 'pedido', 'material', 'amostra', 'historico'] : ['analise', 'amostra', 'pedido', 'material', 'licitacao', 'historico'];
    h += ordem.map(function (k) { return blocos[k]; }).join('') + '</div>';
    const prim = { amostra: ['analise', 'A amostra chegou'], analise: ['parecer', 'Registrar parecer'], parecer: ['encerrado', 'Resultado da licitação'] }[e];
    if (!pode) return h + '<div class="gaveta-pe gaveta-so-ver">' + ic('olho', 16) + '<span>Você só pode ver este item.</span></div></aside>';
    h += '<div class="gaveta-pe"><button class="btn btn-branco" data-acao="editar" data-id="' + it.id + '">' + ic('editar', 16) + 'Editar</button><button class="btn btn-claro" data-acao="mover-escolher" data-id="' + it.id + '">' + ic('mover', 16) + 'Mover</button>' +
      (prim ? '<button class="btn btn-roxo" data-acao="mover" data-id="' + it.id + '" data-para="' + prim[0] + '">' + prim[1] + '</button>' : '') + '</div></aside>';
    return h;
  }

  /* ── janelas ── */
  function janelaHTML(titulo, sub, corpo, pe, largura) {
    return '<div class="veu" data-acao="fechar-janela"></div><div class="janela" role="dialog" aria-modal="true"' + (largura ? ' style="width:' + largura + 'px"' : '') + '>' +
      '<div class="janela-cab"><div><h2>' + titulo + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><button class="fechar" data-acao="fechar-janela" aria-label="Fechar">' + ic('x', 18) + '</button></div>' +
      '<div class="janela-corpo">' + corpo + '</div><div class="janela-pe">' + pe + '</div></div>';
  }
  function campo(rot, ctrl, dica, cls) { return '<div class="campo' + (cls ? ' ' + cls : '') + '"><span class="rot">' + rot + '</span>' + ctrl + (dica ? '<small>' + dica + '</small>' : '') + '</div>'; }
  function idCampo(nome) { return 'cp-j-' + nome.replace(/\./g, '-'); }
  function entrada(nome, valor, o) {
    o = o || {};
    return '<input id="' + idCampo(nome) + '" name="' + nome + '" type="' + (o.tipo || 'text') + '" value="' + esc(valor == null ? '' : valor) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.lista ? ' list="' + o.lista + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + ' autocomplete="off">';
  }
  function selecao(nome, valor, ops) {
    return '<select id="' + idCampo(nome) + '" name="' + nome + '">' + ops.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(valor == null ? '' : valor) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
  }
  function escolhas(nome, valor, ops, cols) {
    return '<div class="escolhas"' + (cols ? ' style="grid-template-columns:repeat(' + cols + ',minmax(0,1fr))"' : '') + '>' + ops.map(function (o) {
      return '<button type="button" data-acao="escolher" data-nome="' + nome + '" data-v="' + o[0] + '" data-ativo="' + (valor === o[0]) + '">' + (o[2] ? '<i style="background:' + o[2] + '"></i>' : '') + o[1] + (o[3] ? '<small>' + o[3] + '</small>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function listasDeDados() {
    const todos = [];
    E.insts.forEach(function (i) { i.itens.forEach(function (it) { todos.push(it); }); });
    const dl = function (id, vals) { return '<datalist id="' + id + '">' + vals.map(function (v) { return '<option value="' + esc(v) + '"></option>'; }).join('') + '</datalist>'; };
    return dl('cp-dl-pessoas', unicos(todos, function (it) { return it.pareceristas; })) + dl('cp-dl-clinicas', unicos(todos, function (it) { return it.clinica; })) + dl('cp-dl-empresas', unicos(todos, function (it) { return it.empresa; }));
  }
  function erroHTML(j) { return j.erro ? '<div class="erro-form">' + esc(j.erro) + '</div>' : ''; }
  function rodapeJanela(txt, extra, perigo) {
    const env = !!(E.janela && E.janela.enviando);
    return (extra || '') + '<button class="btn btn-branco" data-acao="fechar-janela"' + (env ? ' disabled' : '') + '>Cancelar</button><button class="btn ' + (perigo ? 'btn-vermelho' : 'btn-roxo') + '" data-acao="salvar"' + (env ? ' disabled aria-busy="true"' : '') + '>' + (env ? 'Salvando…' : txt) + '</button>';
  }
  function campoSenha(nome, valor, ver, rot, dica) {
    return campo(rot, '<div class="senha-caixa"><input id="' + idCampo(nome) + '" name="' + nome + '" type="' + (ver ? 'text' : 'password') + '" value="' + esc(valor || '') + '" aria-label="' + esc(rot) + '" autocomplete="new-password" spellcheck="false">' +
      '<button type="button" class="ver-senha" data-acao="ver-senha" aria-label="' + (ver ? 'Esconder' : 'Mostrar') + ' a senha" title="' + (ver ? 'Esconder' : 'Mostrar') + ' a senha">' + ic('olho', 17) + '</button></div>', dica);
  }
  const ORDEM_ETAPA = { amostra: 0, analise: 1, parecer: 2, encerrado: 3 };
  function valoresMover(it, para) {
    if (para === 'amostra') return { prazo: (it.amostra && it.amostra.prazo) || C.somaDias(HOJE, E.prazoPadrao) };
    if (para === 'analise') return { amostra: it.analise && it.analise.catalogo ? 'catalogo' : 'entregue', data: (it.analise && it.analise.iso) || '', hora: (it.analise && it.analise.hora) || '', pessoas: it.pareceristas.join('; ') };
    if (para === 'parecer') return { res: (it.res === 'fav' || it.res === 'desf' || it.res === 'descl') ? it.res : '', motivo: it.motivo || '', pessoas: it.pareceristas.join('; ') };
    return { lic: it.lic || '', contrato: it.contrato || '' };
  }
  function htmlMover(j) {
    const it = itemPorId(j.id);
    if (!it) return '';
    const atual = C.etapa(it);
    const sub = esc(it.materialCurto) + ' · ' + esc(it.empresa);
    if (!j.para) {
      return janelaHTML('Mover para qual etapa?', sub, '<div class="escolhas" style="grid-template-columns:repeat(2,minmax(0,1fr))">' + C.ETAPAS.map(function (e) {
        return '<button type="button" data-acao="escolher-etapa" data-v="' + e.id + '" data-ativo="' + (e.id === atual) + '"><i style="background:' + e.cor + '"></i>' + e.nome + '<small>' + (e.id === atual ? 'Etapa atual' : e.dica) + '</small></button>';
      }).join('') + '</div>', '<button class="btn btn-branco" data-acao="fechar-janela">Cancelar</button>');
    }
    const v = j.v;
    const voltando = ORDEM_ETAPA[j.para] < ORDEM_ETAPA[atual];
    const pessoas = campo('Parecerista', entrada('pessoas', v.pessoas, { ph: 'Escolha na lista ou escreva', lista: 'cp-dl-pessoas' }), 'Mais de um? Separe com ;');
    let titulo, corpo = '', nota = '';
    if (j.para === 'amostra') {
      titulo = 'Voltar para «Amostra pedida»';
      corpo = campo('Novo prazo para entregar', entrada('prazo', v.prazo, { tipo: 'date' }));
      nota = 'O resultado do parecer e o da licitação ficam em branco.';
    } else if (j.para === 'analise') {
      titulo = atual === 'amostra' ? 'A amostra chegou' : atual === 'analise' ? 'Marcar a análise' : 'Voltar para «Em análise»';
      corpo = escolhas('amostra', v.amostra, [['entregue', 'Amostra entregue', '#16865a'], ['catalogo', 'Por catálogo', '#8b5cf6']], 2) +
        (v.amostra === 'catalogo' ? '' : '<div class="grade-campos">' + campo('Dia da análise', entrada('data', v.data, { tipo: 'date' })) + campo('Hora', entrada('hora', v.hora, { ph: 'Ex.: 9h' })) + '</div>') + pessoas;
      if (voltando) nota = 'O resultado volta para «Aguardando parecer».';
    } else if (j.para === 'parecer') {
      titulo = 'Registrar o parecer';
      corpo = escolhas('res', v.res, [['fav', 'Favorável', C.RES.fav.cor], ['desf', 'Desfavorável', C.RES.desf.cor], ['descl', 'Desclassificada', C.RES.descl.cor]]) +
        (v.res === 'descl' ? campo('Motivo', selecao('motivo', v.motivo || C.MOTIVOS[0], C.MOTIVOS.map(function (m) { return [m, m]; }))) : '') + pessoas;
      if (voltando) nota = 'O resultado da licitação fica em branco.';
    } else {
      titulo = 'Resultado da licitação';
      corpo = escolhas('lic', v.lic, [['final', 'Finalizado', '#16865a', 'Virou contrato'], ['fracas', 'Fracassado', '#d92d5b', 'Ninguém levou']], 2) + (v.lic === 'final' ? campo('Número do contrato', entrada('contrato', v.contrato, { ph: 'Ex.: 123/2026' }), 'Se já souber') : '');
    }
    if (nota) corpo += '<div class="nota-form">' + nota + '</div>';
    corpo += erroHTML(j) + listasDeDados();
    return janelaHTML(titulo, sub, corpo, rodapeJanela(j.para === atual ? 'Salvar' : 'Mover para «' + ETAPA[j.para].nome + '»'));
  }
  function valoresEditar(it) {
    return { material: it.material, empresa: it.empresa, clinica: it.clinica, pe: it.pe, nup: it.nup, item: it.item.rotulo,
      data: (it.analise && it.analise.iso) || '', hora: (it.analise && it.analise.hora) || '', pessoas: it.pareceristas.join('; '),
      res: it.res || '', motivo: it.motivo || '', lic: it.lic || '', contrato: it.contrato || '' };
  }
  function htmlEditar(j) {
    const it = itemPorId(j.id);
    if (!it) return '';
    const v = j.v;
    const corpo = '<div class="grade-campos">' +
      '<div class="campo todo"><span class="rot">Material</span><textarea id="cp-j-material" name="material">' + esc(v.material) + '</textarea></div>' +
      campo('Empresa', entrada('empresa', v.empresa, { lista: 'cp-dl-empresas' })) + campo('Clínica', entrada('clinica', v.clinica, { lista: 'cp-dl-clinicas' })) +
      campo('Pregão', entrada('pe', v.pe)) + campo('NUP', entrada('nup', v.nup)) +
      campo('Item ou grupo', entrada('item', v.item, { ph: 'Ex.: Grupo 01 · Item 01' })) + campo('Resultado do parecer', selecao('res', v.res, [['', 'Sem resultado'], ['aguard', 'Aguardando parecer'], ['fav', 'Favorável'], ['desf', 'Desfavorável'], ['descl', 'Desclassificada']])) +
      campo('Dia da análise', entrada('data', v.data, { tipo: 'date' })) + campo('Hora', entrada('hora', v.hora, { ph: 'Ex.: 9h' })) +
      campo('Parecerista', entrada('pessoas', v.pessoas, { lista: 'cp-dl-pessoas' }), 'Mais de um? Separe com ;', 'todo') +
      (v.res === 'descl' ? campo('Motivo', selecao('motivo', v.motivo || C.MOTIVOS[0], C.MOTIVOS.map(function (m) { return [m, m]; })), '', 'todo') : '') +
      campo('Resultado da licitação', selecao('lic', v.lic, [['', 'Sem resultado ainda'], ['final', 'Finalizado'], ['fracas', 'Fracassado']])) + campo('Contrato', entrada('contrato', v.contrato)) +
      '</div>' + erroHTML(j) + listasDeDados();
    return janelaHTML('Editar o item', esc(it.materialCurto) + ' · ' + esc(it.empresa), corpo, rodapeJanela('Salvar'), 660);
  }
  function instPadrao() {
    const eds = instsEditaveis();
    return E.inst !== 'todas' && podeEditar(E.inst) ? E.inst : (eds[0] ? eds[0].id : '');
  }
  function novoPedido() {
    return { tipo: 'novo', v: { inst: instPadrao(), pe: '', nup: '', clinica: '', solicitada: HOJE, prazo: C.somaDias(HOJE, E.prazoPadrao) }, linhas: [{ item: '', empresa: '', material: '' }] };
  }
  function htmlNovo(j) {
    const v = j.v;
    let corpo = '';
    const eds = instsEditaveis();
    if (eds.length > 1) corpo += campo('Instituição', selecao('inst', v.inst, eds.map(function (i) { return [i.id, i.sigla + ' · ' + i.nome]; })));
    corpo += '<div class="grade-campos">' + campo('Pregão', entrada('pe', v.pe, { ph: 'Ex.: 2026/0001' })) + campo('NUP', entrada('nup', v.nup, { ph: 'Ex.: 00000.000000/2026-00' })) +
      campo('Clínica', entrada('clinica', v.clinica, { lista: 'cp-dl-clinicas', ph: 'Escolha na lista' }), '', 'todo') +
      campo('Pedida em', entrada('solicitada', v.solicitada, { tipo: 'date' })) + campo('Prazo para entregar', entrada('prazo', v.prazo, { tipo: 'date' }), E.prazoPadrao + ' dias: o prazo mais comum na sua planilha') + '</div>';
    corpo += '<div class="campo"><span class="rot">Itens deste pregão</span><div class="itens-novos">' + j.linhas.map(function (l, i) {
      return '<div class="item-novo">' + entrada('l.' + i + '.item', l.item, { ph: 'Item' }) + entrada('l.' + i + '.empresa', l.empresa, { ph: 'Empresa', lista: 'cp-dl-empresas' }) + entrada('l.' + i + '.material', l.material, { ph: 'Material', cls: 'mat' }) +
        '<button type="button" class="tirar" data-acao="tirar-linha" data-i="' + i + '" aria-label="Tirar este item"' + (j.linhas.length < 2 ? ' disabled' : '') + '>' + ic('x', 16) + '</button></div>';
    }).join('') + '</div><button type="button" class="limpar" data-acao="mais-linha" style="align-self:flex-start;padding:6px 0">+ Outro item</button></div>';
    corpo += erroHTML(j) + listasDeDados();
    return janelaHTML('Novo pedido de amostra', 'Um pregão, um ou mais itens. Cada item vira um cartão no Fluxo.', corpo, rodapeJanela('Criar pedidos'), 680);
  }
  function relatorioHTML(rel, nItens) {
    const L = [];
    const abas = rel.abas.filter(function (a) { return a.tipo; }).map(function (a) { return '«' + a.nome + '» (' + n0(a.linhas) + ')'; }).join(' e ');
    L.push(['', 'ok', n0(rel.linhas) + ' linhas lidas', 'Abas: ' + abas]);
    L.push(['', 'ok', pl(nItens, 'item', 'itens') + ' no sistema', rel.juntados ? pl(rel.juntados, 'item estava', 'itens estavam') + ' nas 2 abas e virou 1 só' : 'Cada linha virou um item']);
    if (rel.divergencias.length) L.push(['alerta', 'alerta', pl(rel.divergencias.length, 'diferença', 'diferenças') + ' entre as 2 abas', 'Ficam marcadas na ficha para você escolher qual vale']);
    if (rel.horasEmTexto) L.push(['info', 'calendario', pl(rel.horasEmTexto, 'data com a hora no texto', 'datas com a hora no texto'), 'Viraram data e hora (ex.: «10/03/2026 - 9H»)']);
    if (rel.catalogo) L.push(['info', 'texto', pl(rel.catalogo, '«CATÁLOGO» no lugar da data', '«CATÁLOGO» no lugar da data'), 'Viraram «análise por catálogo»']);
    if (rel.espacos) L.push(['info', 'editar', pl(rel.espacos, 'célula com espaço sobrando', 'células com espaço sobrando'), 'Arrumadas sozinhas']);
    if (rel.pareceristasSeparados) L.push(['info', 'pessoas', pl(rel.pareceristasSeparados, 'célula com 2 pareceristas', 'células com 2 pareceristas'), 'Separados em nomes']);
    if (rel.prefixoEmpresa) L.push(['info', 'predio', pl(rel.prefixoEmpresa, 'empresa com «EMPRESA» no nome', 'empresas com «EMPRESA» no nome'), 'A palavra saiu do nome']);
    if (rel.clinicaDeduzida) L.push(['info', 'medico', pl(rel.clinicaDeduzida, 'clínica em branco', 'clínicas em branco'), 'Completadas pela clínica do mesmo NUP']);
    if (rel.repetidos) L.push(['alerta', 'alerta', pl(rel.repetidos, 'linha repetida', 'linhas repetidas'), 'Mesmo NUP, item e empresa: ficaram separadas para você conferir']);
    rel.avisos.forEach(function (a) { L.push(['alerta', 'alerta', 'Aba deixada de fora', a]); });
    const fora = [];
    rel.abas.forEach(function (a) { if (a.tipo) a.fora.forEach(function (f) { if (fora.indexOf(f) < 0) fora.push(f); }); });
    if (fora.length) L.push(['info', 'info', 'Colunas que o sistema não usa', fora.join(', ')]);
    return '<div class="relat">' + L.map(function (l) { return '<div><span class="ic" data-tom="' + l[0] + '">' + ic(l[1], 16) + '</span><span class="tx">' + l[2] + '<small>' + esc(l[3]) + '</small></span></div>'; }).join('') + '</div>';
  }
  function htmlImportar(j) {
    const eds = instsEditaveis();
    const alvo = instDe(j.v.inst) || eds[0];
    if (!alvo) return janelaHTML('Importar planilha', '', '<div class="erro-form">' + esc(SO_VER) + '</div>', '<button class="btn btn-branco" data-acao="fechar-janela">Fechar</button>', 520);
    let corpo = campo('Para qual instituição', selecao('inst', alvo.id, eds.map(function (i) { return [i.id, i.sigla + ' · ' + i.nome]; })));
    let pe;
    if (!j.res) {
      corpo += '<label class="soltar" data-soltar="1" data-sobre="false"><span class="ic">' + ic('planilha', 24) + '</span><b>Solte aqui a planilha (.xlsx)</b><small>Ou clique para escolher. As colunas são achadas pelo nome: NUP, pregão, item, empresa…</small><input type="file" accept=".xlsx" hidden data-arquivo="1"></label>' +
        (j.lendo ? vazio('Lendo a planilha…') : '') + erroHTML(j);
      pe = '<button class="btn btn-branco" data-acao="fechar-janela">Cancelar</button>';
    } else {
      corpo += '<div class="nota-form">' + ic('planilha', 15) + ' ' + esc(j.res.planilha.arquivo) + '</div>' + relatorioHTML(j.res.rel, j.res.itens.length);
      if (alvo.itens.length) corpo += '<div class="aviso-linha" data-tom="alerta">' + ic('alerta', 17) + '<span>Os ' + n0(alvo.itens.length) + ' itens que o ' + esc(alvo.sigla) + ' tem hoje serão trocados pelos da planilha.</span></div>';
      corpo += erroHTML(j);
      pe = '<button class="btn btn-branco" data-acao="importar-outra"' + (j.enviando ? ' disabled' : '') + '>Outra planilha</button><button class="btn btn-roxo" data-acao="salvar"' + (j.enviando ? ' disabled aria-busy="true"' : '') + '>' + (j.enviando ? 'Importando…' : 'Importar ' + pl(j.res.itens.length, 'item', 'itens')) + '</button>';
    }
    return janelaHTML('Importar planilha', 'Leia a planilha de uma instituição. Antes de entrar, você vê o que vai mudar.', corpo, pe, 620);
  }
  function htmlNovaInst(j) {
    const v = j.v;
    const corpo = '<div class="grade-campos">' + campo('Nome', entrada('nome', v.nome, { ph: 'Ex.: Hospital Regional' }), '', 'todo') + campo('Sigla', entrada('sigla', v.sigla, { ph: 'Ex.: HR' }), 'Até 4 letras') +
      campo('Cor', '<div class="chips cores">' + CORES_INST.map(function (c) { return '<button type="button" data-acao="escolher" data-nome="cor" data-v="' + c + '" data-ativo="' + (v.cor === c) + '" style="--cor:' + c + '" aria-label="Cor"></button>'; }).join('') + '</div>') + '</div>' +
      campo('Como começar', escolhas('comeco', v.comeco, [['importar', 'Com a planilha dela', '#6d28d9', 'Você escolhe o arquivo .xlsx'], ['zero', 'Do zero', '#a29bb5', 'Os pedidos entram um a um']], 2)) + erroHTML(j);
    return janelaHTML('Nova instituição', 'Cada instituição tem os seus itens e o seu painel.', corpo, rodapeJanela('Criar instituição'), 560);
  }
  function htmlUsuario(j) {
    const v = j.v;
    const novo = !j.id;
    let corpo = '<div class="grade-campos">' + campo('Nome', entrada('nome', v.nome, { ph: 'Como aparece no histórico' }), '', novo ? '' : 'todo');
    if (novo) {
      corpo += campo('E-mail (é o login)', entrada('email', v.email, { tipo: 'email', ph: 'nome@exemplo.com' })) + '</div>' +
        campoSenha('senha', v.senha, j.ver, 'Senha', 'Pelo menos 6 caracteres. Passe para a pessoa; ela pode trocar depois em «Minha senha».');
    } else {
      corpo += '</div><div class="nota-form">' + ic('cadeado', 15) + ' Login: ' + esc(v.email) + '</div>';
    }
    corpo += campo('O que pode fazer', escolhas('papel', v.papel, PAPEIS.map(function (p) { return [p[0], p[2], '', p[3]]; }), 3));
    if (v.papel !== 'admin') {
      corpo += campo('Em quais instituições', escolhas('todas', v.todas, [['sim', 'Todas', '', 'Inclusive as que forem criadas depois'], ['nao', 'Só algumas', '', 'Escolha abaixo']], 2));
      if (v.todas === 'nao') {
        corpo += E.insts.length ? '<div class="chips">' + E.insts.map(function (i) {
          return '<button type="button" data-acao="alternar-inst" data-id="' + i.id + '" data-ativo="' + (v.insts.indexOf(i.id) >= 0) + '">' + esc(i.sigla) + '</button>';
        }).join('') + '</div>' : vazio('Crie uma instituição primeiro.');
        if (v.papel === 'editar') corpo += '<small class="dica-campo">Com «Só algumas», a pessoa edita essas instituições, mas não cria instituição nova.</small>';
      }
    }
    corpo += erroHTML(j);
    return janelaHTML(novo ? 'Novo usuário' : 'Editar ' + esc(v.nome || v.email), novo ? 'A pessoa entra com este e-mail e esta senha. Não precisa confirmar e-mail.' : 'Mude o nome, o que a pessoa pode fazer e onde.', corpo, rodapeJanela(novo ? 'Criar usuário' : 'Salvar'), 600);
  }
  function htmlSenha(j) {
    const minha = j.tipo === 'minha-senha';
    let corpo = campoSenha('senha', j.v.senha, j.ver, 'Senha nova', 'Pelo menos 6 caracteres.');
    if (minha) corpo += campoSenha('senha2', j.v.senha2, j.ver, 'Repita a senha nova', '');
    else corpo += '<div class="nota-form">' + ic('info', 15) + ' A senha antiga para de valer. Passe a nova para a pessoa; ela pode trocar depois em «Minha senha».</div>';
    corpo += erroHTML(j);
    return janelaHTML(minha ? 'Minha senha' : 'Redefinir a senha de ' + esc(j.nome), minha ? 'Troque a senha com que você entra.' : esc(j.email), corpo, rodapeJanela(minha ? 'Trocar a senha' : 'Redefinir a senha'), 480);
  }
  function htmlAtivo(j) {
    const corpo = j.ativo
      ? '<p class="nota">' + esc(j.nome) + ' volta a entrar com o mesmo e-mail e a mesma senha.</p>'
      : '<p class="nota">' + esc(j.nome) + ' não consegue mais entrar. O que a pessoa já fez continua no histórico dos itens. Dá para reativar depois.</p>';
    return janelaHTML(j.ativo ? 'Reativar o acesso?' : 'Desativar o acesso?', esc(j.email), corpo + erroHTML(j), rodapeJanela(j.ativo ? 'Reativar' : 'Desativar', '', !j.ativo), 460);
  }
  function htmlRenomear(j) {
    const nomes = { clinica: 'a clínica', pessoa: 'o parecerista', empresa: 'a empresa' };
    const n = contarUso(j.alvo, j.nome);
    const corpo = campo('Nome certo', entrada('novo', j.v.novo), 'Se já existir outro com esse nome, os dois viram um só.') + erroHTML(j);
    return janelaHTML('Corrigir ' + nomes[j.alvo], '«' + esc(j.nome) + '» aparece em ' + pl(n, 'item', 'itens') + '.', corpo, rodapeJanela('Corrigir em ' + pl(n, 'item', 'itens')), 520);
  }
  function htmlJanela(j) {
    if (j.tipo === 'mover') return htmlMover(j);
    if (j.tipo === 'editar') return htmlEditar(j);
    if (j.tipo === 'novo') return htmlNovo(j);
    if (j.tipo === 'importar') return htmlImportar(j);
    if (j.tipo === 'nova-inst') return htmlNovaInst(j);
    if (j.tipo === 'renomear') return htmlRenomear(j);
    if (j.tipo === 'usuario') return htmlUsuario(j);
    if (j.tipo === 'senha' || j.tipo === 'minha-senha') return htmlSenha(j);
    if (j.tipo === 'ativo') return htmlAtivo(j);
    return '';
  }
  function pessoaDe(id) { return (E.equipe || []).filter(function (p) { return p.id === id; })[0] || null; }
  function abrirJanela(tipo, o) {
    E.pop = null;
    if (tipo === 'mover') { const it = itemPorId(o.id); if (!it) return; E.janela = { tipo: 'mover', id: o.id, para: o.para || null, v: o.para ? valoresMover(it, o.para) : {} }; }
    else if (tipo === 'editar') { const it2 = itemPorId(o.id); if (!it2) return; E.janela = { tipo: 'editar', id: o.id, v: valoresEditar(it2) }; }
    else if (tipo === 'novo') E.janela = novoPedido();
    else if (tipo === 'importar') E.janela = { tipo: 'importar', v: { inst: o.inst || instPadrao() } };
    else if (tipo === 'nova-inst') E.janela = { tipo: 'nova-inst', v: { nome: '', sigla: '', cor: CORES_INST[E.insts.length % CORES_INST.length], comeco: 'importar' } };
    else if (tipo === 'renomear') E.janela = { tipo: 'renomear', alvo: o.tipo, nome: o.nome, v: { novo: o.nome } };
    else if (tipo === 'usuario') {
      const p = o.id ? pessoaDe(o.id) : null;
      if (o.id && !p) return;
      E.janela = p
        ? { tipo: 'usuario', id: p.id, v: { nome: p.nome, email: p.email, papel: p.papel, todas: p.todas ? 'sim' : 'nao', insts: (p.instituicoes || []).slice() } }
        : { tipo: 'usuario', v: { nome: '', email: '', senha: '', papel: 'editar', todas: 'sim', insts: [] } };
    } else if (tipo === 'senha') {
      const p2 = pessoaDe(o.id);
      if (!p2) return;
      E.janela = { tipo: 'senha', id: p2.id, nome: p2.nome || p2.email, email: p2.email, v: { senha: '' } };
    } else if (tipo === 'minha-senha') E.janela = { tipo: 'minha-senha', v: { senha: '', senha2: '' } };
    else if (tipo === 'ativo') {
      const p3 = pessoaDe(o.id);
      if (!p3) return;
      E.janela = { tipo: 'ativo', id: p3.id, nome: p3.nome || p3.email, email: p3.email, ativo: !p3.ativo, v: {} };
    }
  }
  function erro(msg) { E.janela.erro = msg; renderCamada(); }

  /* ── gravar (na memória) ── */
  function separarPessoas(txt) { return String(txt || '').split(';').map(function (s) { return s.trim(); }).filter(Boolean).map(C.nomePessoa); }
  function salvarMover(j) {
    const it = itemPorId(j.id);
    const v = j.v;
    const antes = C.etapa(it);
    if (j.para === 'parecer' && !v.res) return erro('Escolha o resultado do parecer.');
    if (j.para === 'encerrado' && !v.lic) return erro('Escolha o resultado da licitação.');
    if (j.para === 'analise' && v.amostra !== 'catalogo' && !v.data) return erro('Informe o dia da análise (ou escolha «Por catálogo»).');
    const pessoas = separarPessoas(v.pessoas);
    delete it.fase;
    let txt;
    if (j.para === 'amostra') {
      it.res = null; it.motivo = null; it.lic = null; it.contrato = null; it.analise = null;
      it.amostra = Object.assign({ solicitada: HOJE, analise: null, obs: null }, it.amostra || {}, { status: 'pedida', prazo: v.prazo || null });
      txt = 'Voltou para «Amostra pedida»' + (v.prazo ? ', prazo ' + C.fmt(v.prazo) : '');
    } else if (j.para === 'analise') {
      if (it.amostra && v.amostra !== 'catalogo') it.amostra.status = 'entregue';
      it.analise = v.amostra === 'catalogo' ? { catalogo: true } : { iso: v.data, hora: limparHora(v.hora) };
      it.pareceristas = pessoas;
      if (!it.res || ORDEM_ETAPA[antes] > 1) { it.res = 'aguard'; it.motivo = null; it.lic = null; it.contrato = null; }
      txt = v.amostra === 'catalogo' ? 'Análise por catálogo' : 'Análise marcada para ' + C.fmt(v.data) + (it.analise.hora ? ', ' + it.analise.hora : '');
      if (pessoas.length) txt += ' · parecerista: ' + pessoas.join(', ');
    } else if (j.para === 'parecer') {
      it.res = v.res; it.motivo = v.res === 'descl' ? (v.motivo || C.MOTIVOS[0]) : null; it.pareceristas = pessoas;
      if (!it.analise) it.analise = { iso: HOJE, hora: null };
      it.lic = null; it.contrato = null;
      txt = 'Parecer: ' + C.RES[v.res].nome + (it.motivo ? ' (' + it.motivo + ')' : '') + (pessoas.length ? ' · ' + pessoas.join(', ') : '');
    } else {
      it.lic = v.lic; it.contrato = v.lic === 'final' ? (String(v.contrato || '').trim() || null) : null;
      txt = v.lic === 'final' ? 'Licitação finalizada' + (it.contrato ? ', contrato ' + it.contrato : '') : 'Licitação fracassada';
    }
    if (C.etapa(it) !== j.para) it.fase = j.para;
    registrar(it, txt);
    E.janela = null;
    E.destaque = [it.id];
    setTimeout(function () { E.destaque = []; }, 2600);
    render({ mesmaFicha: true });
    avisar(antes === j.para ? 'Salvo' : 'Movido para «' + ETAPA[j.para].nome + '»');
  }
  function salvarEditar(j) {
    const it = itemPorId(j.id);
    const v = j.v;
    const mud = [];
    const troca = function (nome, atual, novo, aplicar) { if (String(atual == null ? '' : atual) !== String(novo == null ? '' : novo)) { aplicar(); mud.push(nome); } };
    const material = String(v.material || '').trim();
    troca('material', it.material, material, function () { it.material = material; it.materialCurto = C.materialCurto(material); });
    const emp = String(v.empresa || '').trim().toUpperCase() || 'SEM EMPRESA';
    troca('empresa', it.empresa, emp, function () { it.empresa = emp; });
    const cli = String(v.clinica || '').trim() || 'Sem clínica';
    troca('clínica', it.clinica, cli, function () { it.clinica = cli; it.clinicaDeduzida = false; });
    const pe = C.normPE(v.pe);
    troca('pregão', it.pe, pe, function () { it.pe = pe; });
    troca('NUP', it.nup, String(v.nup || '').trim(), function () { it.nup = String(v.nup || '').trim(); });
    const item = C.normItem(v.item);
    troca('item', it.item.rotulo, item.rotulo, function () { it.item = item; });
    const anAntes = it.analise && it.analise.iso ? it.analise.iso + '|' + (it.analise.hora || '') : (it.analise && it.analise.catalogo ? 'cat' : '');
    const anDepois = v.data ? v.data + '|' + (limparHora(v.hora) || '') : (anAntes === 'cat' ? 'cat' : '');
    troca('dia da análise', anAntes, anDepois, function () { it.analise = v.data ? { iso: v.data, hora: limparHora(v.hora) } : null; });
    const pessoas = separarPessoas(v.pessoas);
    troca('parecerista', it.pareceristas.join('; '), pessoas.join('; '), function () { it.pareceristas = pessoas; });
    troca('resultado', it.res || '', v.res || '', function () { it.res = v.res || null; });
    const motivo = v.res === 'descl' ? (v.motivo || C.MOTIVOS[0]) : '';
    troca('motivo', it.motivo || '', motivo, function () { it.motivo = motivo || null; });
    troca('licitação', it.lic || '', v.lic || '', function () { it.lic = v.lic || null; });
    const contrato = String(v.contrato || '').trim();
    troca('contrato', it.contrato || '', contrato, function () { it.contrato = contrato || null; });
    E.janela = null;
    if (!mud.length) { renderCamada(); avisar('Nada mudou'); return; }
    delete it.fase;
    registrar(it, 'Editou: ' + mud.join(', '));
    render({ mesmaFicha: true });
    avisar('Item salvo');
  }
  function salvarNovo(j) {
    const v = j.v;
    const linhas = j.linhas.filter(function (l) { return String(l.material || '').trim() || String(l.empresa || '').trim(); });
    if (!String(v.pe || '').trim() && !String(v.nup || '').trim()) return erro('Informe o pregão ou o NUP.');
    if (!String(v.clinica || '').trim()) return erro('Informe a clínica.');
    if (!linhas.length) return erro('Preencha pelo menos um item (empresa ou material).');
    const inst = instDe(v.inst);
    if (!inst || !podeEditar(inst.id)) return erro(SO_VER);
    const novos = linhas.map(function (l) {
      const num = String(l.item || '').trim();
      const it = {
        id: novoId(inst.id), inst: inst.id, ata: null, nup: String(v.nup || '').trim(), pe: C.normPE(v.pe),
        item: C.normItem(/^\d+$/.test(num) ? 'ITEM ' + num : num), material: String(l.material || '').trim(), empresa: C.normEmpresa(l.empresa),
        clinica: C.normClinica(v.clinica) || String(v.clinica).trim(), analise: null, res: null, motivo: null, pareceristas: [], lic: null, contrato: null, devolucao: null,
        amostra: { solicitada: v.solicitada || HOJE, prazo: v.prazo || null, status: 'pedida', analise: null, obs: null },
        origem: ['novo'], linhas: {}, abas: {}, hist: [], importadoEm: HOJE,
      };
      it.materialCurto = C.materialCurto(it.material);
      registrar(it, 'Criou o pedido de amostra');
      return it;
    });
    inst.itens = inst.itens.concat(novos);
    E.janela = null; E.ficha = null; E.inst = E.inst === 'todas' ? 'todas' : inst.id; E.pagina = 'fluxo'; E.colCel = 'amostra'; E.fk = vazioFk();
    E.destaque = novos.map(function (x) { return x.id; });
    setTimeout(function () { E.destaque = []; }, 2600);
    render({ topo: true });
    setTimeout(function () { anel('.kc[data-id="' + novos[0].id + '"]', 3000); }, 60);
    avisar(pl(novos.length, 'pedido criado', 'pedidos criados') + ' em «Amostra pedida»');
  }
  async function aplicarImport(j) {
    const alvo = instDe(j.v.inst);
    if (!alvo || !podeEditar(alvo.id)) return erro(SO_VER);
    j.enviando = true; j.erro = null; renderCamada();
    try {
      await descarregar(true); // o que estava na fila grava antes da troca
      const r = C.montarItens(j.res.planilha, alvo.id);
      ligarDivergencias(r.itens, r.rel);
      const origem = { arquivo: j.res.planilha.arquivo, em: HOJE, linhas: r.rel.linhas, por: E.eu ? (E.eu.nome || E.eu.email) : '' };
      const lista = r.itens.map(function (it) { const s = paraServidor(it); return { id: s.id, dados: s.dados }; });
      await API.importar(alvo.id, lista, origem);
      r.itens.forEach(function (it) { it._v = 1; });
      alvo.itens = r.itens;
      alvo.origem = origem;
      FILA.pend.forEach(function (it, id) { if (it.inst === alvo.id) FILA.pend.delete(id); });
      E.janela = null; E.ficha = null; E.inst = alvo.id; E.pagina = 'painel'; E.aba = 'geral'; limparFiltros();
      lembrarInst();
      render({ topo: true });
      avisar(pl(r.itens.length, 'item importado', 'itens importados') + ' no ' + alvo.sigla);
    } catch (e) {
      if (E.janela !== j) return;
      j.enviando = false;
      j.erro = e && e.motivo === 'sem_permissao' ? SO_VER : (e && e.message) || 'Não deu para importar. Tente de novo.';
      renderCamada();
    }
  }
  async function salvarNovaInst(j) {
    const v = j.v;
    const nome = String(v.nome || '').trim(), sigla = String(v.sigla || '').trim().toUpperCase().slice(0, 4);
    if (!podeCriarInst()) return erro('Só a administração cria instituição.');
    if (!nome) return erro('Escreva o nome da instituição.');
    if (!sigla) return erro('Escreva a sigla (até 4 letras).');
    if (E.insts.some(function (i) { return i.sigla === sigla; })) return erro('Já existe uma instituição com a sigla ' + sigla + '.');
    const base = (C.chave(sigla).toLowerCase().replace(/[^a-z0-9]/g, '') || 'inst').slice(0, 20);
    j.enviando = true; j.erro = null; renderCamada();
    let linha = null;
    try {
      for (let n = 1; n <= 6 && !linha; n++) {
        const id = n === 1 ? base : base + '-' + n;
        if (instDe(id)) continue;
        try {
          linha = await API.criarInstituicao({ id: id, sigla: sigla, nome: nome.slice(0, 120), cor: v.cor || CORES_INST[0] });
        } catch (e) {
          if (!(e && (e.status === 409 || e.codigo === '23505'))) throw e; // id já usado por outra pessoa: tenta o próximo
        }
      }
      if (!linha) throw new Error('Não deu para criar a instituição. Tente outra sigla.');
    } catch (e) {
      if (E.janela !== j) return;
      j.enviando = false;
      j.erro = e && e.codigo === '42501' ? 'Só a administração cria instituição.' : (e && e.message) || 'Não deu para criar. Tente de novo.';
      renderCamada();
      return;
    }
    const inst = instDaLinha(linha);
    verHora(linha.atualizado_em);
    E.insts.push(inst);
    E.inst = inst.id; limparFiltros(); lembrarInst();
    if (v.comeco === 'importar') { E.pagina = 'painel'; abrirJanela('importar', { inst: inst.id }); }
    else { E.janela = null; E.pagina = 'painel'; }
    render({ topo: true });
    avisar('Instituição ' + sigla + ' criada');
  }
  function contarUso(alvo, nome) {
    let n = 0;
    itensAtuais().filter(function (it) { return podeEditar(it.inst); }).forEach(function (it) {
      if (alvo === 'clinica' && it.clinica === nome) n++;
      else if (alvo === 'pessoa' && it.pareceristas.indexOf(nome) >= 0) n++;
      else if (alvo === 'empresa' && it.empresa === nome) n++;
    });
    return n;
  }
  function salvarRenomear(j) {
    const novo = String(j.v.novo || '').trim();
    if (!novo) return erro('Escreva o nome.');
    if (novo === j.nome) { E.janela = null; renderCamada(); return; }
    let n = 0;
    itensAtuais().filter(function (it) { return podeEditar(it.inst); }).forEach(function (it) {
      let mudou = false;
      if (j.alvo === 'clinica' && it.clinica === j.nome) { it.clinica = novo; mudou = true; }
      if (j.alvo === 'empresa' && it.empresa === j.nome) { it.empresa = novo.toUpperCase(); mudou = true; }
      if (j.alvo === 'pessoa' && it.pareceristas.indexOf(j.nome) >= 0) {
        it.pareceristas = it.pareceristas.map(function (p) { return p === j.nome ? novo : p; }).filter(function (p, i, a) { return a.indexOf(p) === i; });
        mudou = true;
      }
      if (mudou) { n++; registrar(it, 'Nome corrigido: «' + j.nome + '» virou «' + novo + '»'); }
    });
    E.janela = null;
    render();
    avisar('Corrigido em ' + pl(n, 'item', 'itens'));
  }
  function salvarJanela() {
    const j = E.janela;
    if (!j) return;
    if (j.tipo === 'mover') return salvarMover(j);
    if (j.tipo === 'editar') return salvarEditar(j);
    if (j.tipo === 'novo') return salvarNovo(j);
    if (j.tipo === 'importar' && j.res) return aplicarImport(j);
    if (j.tipo === 'nova-inst') return salvarNovaInst(j);
    if (j.tipo === 'renomear') return salvarRenomear(j);
    if (j.tipo === 'usuario') return salvarUsuario(j);
    if (j.tipo === 'senha' || j.tipo === 'minha-senha') return salvarSenha(j);
    if (j.tipo === 'ativo') return salvarAtivo(j);
  }
  function resolverDiverg(d) {
    const it = itemPorId(d.id);
    if (!it || !it.diverg) return;
    if (!podeEditar(it.inst)) { avisar(SO_VER, 'erro'); return; }
    const i = Number(d.i);
    const dv = it.diverg[i];
    if (!dv) return;
    const val = dv[d.lado];
    if (dv.campo === 'Pregão') it.pe = val;
    else if (dv.campo === 'Empresa') it.empresa = val;
    it.diverg.splice(i, 1);
    registrar(it, 'Escolheu ' + (dv.campo === 'Pregão' ? 'o pregão' : 'a empresa') + ' «' + val + '», da aba ' + (d.lado === 'pareceres' ? 'Pareceres' : 'Amostras'));
    render({ mesmaFicha: true });
    avisar('Pronto: vale «' + val + '»');
  }
  function marcarDevolvida(id) {
    const it = itemPorId(id);
    if (!it || !it.devolucao) return;
    if (!podeEditar(it.inst)) { avisar(SO_VER, 'erro'); return; }
    it.devolucao.devolvida = true;
    registrar(it, 'Amostra devolvida à empresa');
    render({ mesmaFicha: true });
    avisar('Devolução registrada');
  }
  function lembrarInst() { try { localStorage.setItem('cp.inst', E.inst); } catch (e) { /* sem localStorage */ } }
  function novoId(instId) {
    let rnd = '';
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(new Uint8Array(6)).forEach(function (b) { rnd += b.toString(36).padStart(2, '0'); });
    else rnd = Math.random().toString(36).slice(2, 12);
    return (instId + '-n' + Date.now().toString(36) + rnd).slice(0, 80);
  }

  /* ── equipe (só a administração; o servidor confere de novo) ── */
  async function carregarEquipe() {
    E.equipeCarregando = true; E.equipeErro = null;
    try {
      const lista = await API.equipe();
      E.equipe = (lista || []).map(function (p) { return Object.assign({}, p, { instituicoes: p.instituicoes || [] }); });
    } catch (e) {
      if (e && e.sessao) { E.equipeCarregando = false; return; }
      E.equipeErro = (e && e.message) || 'Não deu para abrir a equipe.';
    }
    E.equipeCarregando = false;
    if (E.pagina === 'equipe') render(); else render({ semConteudo: true });
  }
  async function enviarJanela(j, fn) {
    if (j.enviando) return;
    j.enviando = true; j.erro = null; renderCamada();
    try {
      await fn();
    } catch (e) {
      if (E.janela !== j) return;
      j.enviando = false;
      j.erro = (e && e.message) || 'Não deu certo. Tente de novo.';
      renderCamada();
    }
  }
  function salvarUsuario(j) {
    const v = j.v;
    const nome = String(v.nome || '').replace(/\s+/g, ' ').trim();
    const email = String(v.email || '').trim().toLowerCase();
    if (!nome) return erro('Escreva o nome.');
    if (!j.id && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro('Escreva um e-mail válido.');
    if (!j.id && String(v.senha || '').length < 6) return erro('A senha precisa de pelo menos 6 caracteres.');
    const todas = v.papel === 'admin' || v.todas !== 'nao';
    if (!todas && !v.insts.length) return erro('Escolha pelo menos uma instituição.');
    return enviarJanela(j, async function () {
      const corpo = { nome: nome, papel: v.papel, todas: todas, instituicoes: todas ? [] : v.insts.slice() };
      if (j.id) await API.equipeAcao(Object.assign({ acao: 'alterar', id: j.id }, corpo));
      else await API.equipeAcao(Object.assign({ acao: 'criar', email: email, senha: v.senha }, corpo));
      E.janela = null; E.equipe = null; E.equipeErro = null;
      if (j.id && E.eu && j.id === E.eu.id) E.eu.nome = nome;
      render();
      avisar(j.id ? 'Usuário salvo' : 'Usuário criado. Passe o e-mail e a senha para a pessoa.');
    });
  }
  function salvarSenha(j) {
    const s = String(j.v.senha || '');
    if (s.length < 6) return erro('A senha precisa de pelo menos 6 caracteres.');
    if (j.tipo === 'minha-senha' && s !== String(j.v.senha2 || '')) return erro('As duas senhas não estão iguais.');
    return enviarJanela(j, async function () {
      if (j.tipo === 'minha-senha') await API.trocarMinhaSenha(s);
      else await API.equipeAcao({ acao: 'senha', id: j.id, senha: s });
      E.janela = null; renderCamada();
      avisar(j.tipo === 'minha-senha' ? 'Senha trocada' : 'Senha de ' + j.nome + ' redefinida');
    });
  }
  function salvarAtivo(j) {
    return enviarJanela(j, async function () {
      await API.equipeAcao({ acao: 'ativo', id: j.id, ativo: j.ativo });
      E.janela = null; E.equipe = null; E.equipeErro = null;
      render();
      avisar(j.ativo ? 'Acesso de ' + j.nome + ' reativado' : 'Acesso de ' + j.nome + ' desativado');
    });
  }

  /* ── fila de gravação: cada mudança vai sozinha para o banco ── */
  const FILA = { pend: new Map(), rodando: null, timer: 0, falhas: 0, estado: 'ok' };
  function gravar(it) {
    FILA.pend.set(it.id, it);
    agendar(400);
    pintarSalvo();
  }
  function agendar(ms) { clearTimeout(FILA.timer); FILA.timer = setTimeout(function () { descarregar(false); }, ms); }
  function descarregar(forcar) {
    if (FILA.rodando) return FILA.rodando.then(function () { return forcar ? descarregar(true) : null; });
    if (!FILA.pend.size || !E.logado) return Promise.resolve();
    clearTimeout(FILA.timer);
    FILA.rodando = enviarLote().finally(function () { FILA.rodando = null; pintarSalvo(); });
    return FILA.rodando.then(function () { if (forcar && FILA.pend.size && FILA.estado !== 'erro') return descarregar(true); });
  }
  async function enviarLote() {
    const lote = Array.from(FILA.pend.values());
    FILA.pend.clear();
    FILA.estado = 'salvando'; pintarSalvo();
    try {
      const r = await API.salvarItens(lote.map(paraServidor));
      (r || []).forEach(function (x) { const it = itemPorId(x.id); if (it) it._v = x.versao; });
      FILA.falhas = 0;
      FILA.estado = 'ok';
      if (FILA.pend.size) agendar(50);
    } catch (e) {
      lote.forEach(function (it) { if (!FILA.pend.has(it.id)) FILA.pend.set(it.id, it); });
      if (e && e.motivo === 'conflito' && e.dica) {
        FILA.pend.delete(e.dica);
        FILA.estado = 'ok';
        await trazerDoServidor(e.dica, 'Outra pessoa mudou este item ao mesmo tempo. Ficou a versão dela: confira.');
        if (FILA.pend.size) agendar(50);
      } else if (e && e.codigo === '23505') {
        // item novo que já tinha chegado ao banco (a resposta se perdeu): pega a versão de lá e segue
        for (const it of lote) {
          if (it._v != null) continue;
          try { const l = await API.item(it.id); if (l) it._v = l.versao; } catch (x) { /* tenta de novo depois */ }
        }
        FILA.estado = 'ok';
        agendar(50);
      } else if (e && e.sessao) {
        FILA.estado = 'erro'; // grava quando a pessoa entrar de novo
      } else if (e && (e.rede || e.status >= 500 || e.status === 429)) {
        FILA.falhas++;
        FILA.estado = 'erro';
        agendar(Math.min(60000, 2000 * Math.pow(2, FILA.falhas - 1)));
      } else {
        // recusado pelo banco (sem permissão ou dado inválido): volta ao que está gravado
        FILA.pend.clear();
        FILA.estado = 'ok';
        avisar(e && e.motivo === 'sem_permissao' ? SO_VER : 'O banco recusou a mudança: ' + ((e && e.message) || 'erro'), 'erro');
        recarregarDados();
      }
    }
  }
  function substituirItem(id, linha) {
    for (const i of E.insts) {
      const k = i.itens.findIndex(function (x) { return x.id === id; });
      if (k >= 0) { if (linha) i.itens[k] = paraItem(linha); else i.itens.splice(k, 1); return; }
    }
    const dest = linha && instDe(linha.instituicao_id);
    if (dest) dest.itens.push(paraItem(linha));
  }
  async function trazerDoServidor(id, msg) {
    try {
      const l = await API.item(id);
      substituirItem(id, l);
      if (l) verHora(l.atualizado_em);
      render({ mesmaFicha: true });
      if (msg) avisar(msg, 'erro');
    } catch (e) { /* a vigia traz depois */ }
  }
  function htmlSalvo() {
    const st = FILA.estado === 'erro' ? 'erro' : (FILA.pend.size || FILA.rodando) ? 'salvando' : 'ok';
    const txt = st === 'erro' ? 'Sem conexão: tentando salvar' : st === 'salvando' ? 'Salvando…' : 'Tudo salvo';
    return '<span class="cp-salvo" data-estado="' + st + '" title="' + txt + '">' + ic(st === 'erro' ? 'alerta' : st === 'salvando' ? 'relogio' : 'ok', 15) + '<span>' + txt + '</span></span>';
  }
  function pintarSalvo() {
    const el = elTopo && elTopo.querySelector('.cp-salvo');
    if (el) el.outerHTML = htmlSalvo();
  }

  /* ── vigia: a cada minuto (e quando a aba volta), traz o que a equipe mudou ── */
  let vigiaTimer = 0, vigiando = false;
  function ligarVigia() { clearInterval(vigiaTimer); vigiaTimer = setInterval(vigiar, 60000); }
  function menosDoisMin(iso) {
    const t = Date.parse(String(iso).replace(/(\.\d{3})\d+/, '$1'));
    return new Date((isNaN(t) ? Date.now() : t) - 120000).toISOString();
  }
  async function vigiar() {
    if (!E.logado || !E.eu || E.carregando || vigiando || document.hidden) return;
    if (C.hojeLocal() !== HOJE && !FILA.pend.size && !FILA.rodando && !E.janela) { location.reload(); return; }
    if (E.janela || E.arrastando || FILA.pend.size || FILA.rodando) return;
    vigiando = true;
    try {
      const desde = menosDoisMin(marcaMudancas || new Date(Date.now() - 600000).toISOString());
      const res = await Promise.all([API.instituicoes(), API.mudancasDesde(desde)]);
      const linhasInst = res[0] || [], mud = res[1] || [];
      let mudou = false;
      const recarregar = [];
      linhasInst.forEach(function (l) {
        let i = instDe(l.id);
        if (!i) { i = instDaLinha(l); E.insts.push(i); recarregar.push(i); mudou = true; }
        else if (l.atualizado_em !== i._em) {
          if (JSON.stringify(l.origem || null) !== JSON.stringify(i.origem || null)) recarregar.push(i); // planilha nova
          i.sigla = l.sigla; i.nome = l.nome; i.cor = l.cor; i.origem = l.origem || null; i._em = l.atualizado_em;
          mudou = true;
        }
        verHora(l.atualizado_em);
      });
      const vistas = linhasInst.map(function (l) { return l.id; });
      const antes = E.insts.length;
      E.insts = E.insts.filter(function (i) { return vistas.indexOf(i.id) >= 0; }); // perdeu o acesso
      if (E.insts.length !== antes) {
        mudou = true;
        if (!instDe(E.inst) && E.inst !== 'todas') E.inst = E.insts.length ? E.insts[0].id : 'todas';
      }
      for (const i of recarregar) {
        const ls = await API.itensDa(i.id);
        i.itens = ls.map(paraItem);
        ls.forEach(function (l) { verHora(l.atualizado_em); });
      }
      mud.forEach(function (l) {
        verHora(l.atualizado_em);
        if (recarregar.some(function (i) { return i.id === l.instituicao_id; }) || FILA.pend.has(l.id)) return;
        const it = itemPorId(l.id);
        if (it && it._v >= l.versao) return;
        substituirItem(l.id, l);
        mudou = true;
      });
      if (mudou && !E.janela && !E.arrastando) render();
    } catch (e) {
      /* sem internet: tenta na próxima */
    } finally {
      vigiando = false;
    }
  }

  /* ── entrar, abrir e sair ── */
  async function abrirSistema() {
    E.logado = true; E.carregando = true; E.falhaCarga = null;
    render({ topo: true });
    try {
      if (FILA.pend.size) await descarregar(true); // o que ficou de antes da sessão cair grava primeiro
      const r = await API.carregar();
      if (!r.perfil || !r.perfil.ativo) {
        await API.sair();
        mostrarEntrar(r.perfil ? 'Este acesso foi desativado. Fale com a administração.' : 'Seu acesso ainda não está pronto. Fale com a administração.');
        return;
      }
      E.eu = r.perfil;
      aplicarCarga(r);
      E.carregando = false;
      render({ topo: true });
      ligarVigia();
      if (FILA.pend.size) descarregar(false);
    } catch (e) {
      if (e && e.sessao) return; // a tela de entrar já apareceu
      E.carregando = false;
      E.falhaCarga = (e && e.message) || 'Erro ao abrir os dados.';
      render({ topo: true });
    }
  }
  async function recarregarDados() {
    try {
      const r = await API.carregar();
      if (!r.perfil || !r.perfil.ativo) { await API.sair(); mostrarEntrar('Este acesso foi desativado. Fale com a administração.'); return; }
      E.eu = r.perfil;
      aplicarCarga(r);
      render();
    } catch (e) { /* a vigia tenta depois */ }
  }
  function mostrarEntrar(msg) {
    clearInterval(vigiaTimer);
    const novo = estadoInicial();
    Object.keys(novo).forEach(function (k) { E[k] = novo[k]; });
    FILA.pend.clear(); FILA.estado = 'ok'; FILA.falhas = 0; clearTimeout(FILA.timer);
    marcaMudancas = null;
    entrarVisivel = false;
    render({ topo: true });
    if (msg) erroEntrar(msg);
    focar('#cp-ent-email');
  }
  function sessaoAcabou(msg) {
    // guarda o que ainda não foi salvo: grava quando a mesma pessoa entrar de novo
    clearInterval(vigiaTimer);
    E.logado = false; E.janela = null;
    entrarVisivel = false;
    render({ semConteudo: true });
    erroEntrar(msg + (FILA.pend.size ? ' O que você mudou agora há pouco grava quando você entrar.' : ''));
    focar('#cp-ent-email');
  }
  function erroEntrar(msg) {
    const el = raiz.querySelector('#cp-ent-erro');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  async function entrar(form) {
    const email = String(form.email.value || '').trim();
    const senha = String(form.senha.value || '');
    if (!email || !senha) { erroEntrar('Preencha o e-mail e a senha.'); return; }
    const bt = form.querySelector('button[type="submit"]');
    bt.disabled = true; bt.textContent = 'Entrando…'; erroEntrar('');
    try {
      const antes = E.eu ? E.eu.id : null;
      await API.entrar(email, senha);
      if (!antes || antes !== API.meuId()) {
        // outra pessoa neste navegador: nada da anterior fica
        const novo = estadoInicial();
        Object.keys(novo).forEach(function (k) { E[k] = novo[k]; });
        FILA.pend.clear(); FILA.estado = 'ok'; marcaMudancas = null;
      }
      form.senha.value = '';
      await abrirSistema();
    } catch (e) {
      erroEntrar((e && e.message) || 'Não deu para entrar. Tente de novo.');
    } finally {
      bt.disabled = false; bt.textContent = 'Entrar';
    }
  }
  async function sair() {
    if (FILA.pend.size || FILA.rodando) {
      await descarregar(true);
      if (FILA.pend.size) { avisar('Ainda não salvou tudo. Confira a internet e tente sair de novo.', 'erro'); return; }
    }
    await API.sair();
    mostrarEntrar('');
  }

  /* ── planilha .xlsx lida no navegador (mesma regra do exporta_planilha.py) ── */
  async function abrirZip(u8, filtro) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let fim = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; } }
    if (fim < 0) throw new Error('O arquivo não parece uma planilha do Excel (.xlsx).');
    const total = dv.getUint16(fim + 10, true);
    let p = dv.getUint32(fim + 16, true);
    const dec = new TextDecoder('utf-8');
    const out = {};
    for (let k = 0; k < total; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const metodo = dv.getUint16(p + 10, true);
      const tam = dv.getUint32(p + 20, true);
      const nLen = dv.getUint16(p + 28, true), xLen = dv.getUint16(p + 30, true), cLen = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const nome = dec.decode(u8.subarray(p + 46, p + 46 + nLen));
      p += 46 + nLen + xLen + cLen;
      if (!filtro(nome)) continue;
      const ini = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const bruto = u8.subarray(ini, ini + tam);
      let bytes;
      if (metodo === 0) bytes = bruto;
      else if (metodo === 8) {
        if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador não abre .xlsx aqui. Use o Chrome ou o Edge atualizados.');
        bytes = new Uint8Array(await new Response(new Blob([bruto]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      } else throw new Error('A planilha usa uma compressão que o navegador não abre.');
      out[nome] = dec.decode(bytes);
    }
    return out;
  }
  function colIdx(ref) { let n = 0; for (const ch of String(ref || '').replace(/[^A-Z]/gi, '').toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
  async function planilhaDoArquivo(file) {
    const u8 = new Uint8Array(await file.arrayBuffer());
    const arq = await abrirZip(u8, function (n) { return /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/i.test(n); });
    if (!arq['xl/workbook.xml']) throw new Error('O arquivo não parece uma planilha do Excel (.xlsx).');
    const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const xml = function (s) { return new DOMParser().parseFromString(s, 'application/xml'); };
    const tags = function (el, nome) { return Array.prototype.slice.call(el.getElementsByTagNameNS('*', nome)); };
    const filho = function (el, nome) { for (const c of el.children) if (c.localName === nome) return c; return null; };
    const shared = arq['xl/sharedStrings.xml'] ? tags(xml(arq['xl/sharedStrings.xml']), 'si').map(function (si) { return tags(si, 't').map(function (t) { return t.textContent; }).join(''); }) : [];
    const rels = {};
    if (arq['xl/_rels/workbook.xml.rels']) tags(xml(arq['xl/_rels/workbook.xml.rels']), 'Relationship').forEach(function (r) { rels[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const abas = [];
    for (const s of tags(xml(arq['xl/workbook.xml']), 'sheet')) {
      let alvo = rels[s.getAttributeNS(NS_R, 'id') || s.getAttribute('r:id')];
      if (!alvo) continue;
      alvo = alvo.charAt(0) === '/' ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, '');
      if (!arq[alvo]) continue;
      const linhas = {};
      let maxCol = 0;
      for (const row of tags(xml(arq[alvo]), 'row')) {
        const cel = {};
        let tem = false;
        for (const c of tags(row, 'c')) {
          const t = c.getAttribute('t');
          let val;
          if (t === 'inlineStr') { const is = filho(c, 'is'); val = is ? tags(is, 't').map(function (x) { return x.textContent; }).join('') : ''; }
          else { const v = filho(c, 'v'); if (!v) continue; val = t === 's' ? (shared[Number(v.textContent)] || '') : v.textContent; }
          const ci = colIdx(c.getAttribute('r'));
          cel[ci] = val; tem = true;
          if (ci > maxCol) maxCol = ci;
        }
        if (tem) linhas[Number(row.getAttribute('r'))] = cel;
      }
      const nums = Object.keys(linhas).map(Number).sort(function (a, b) { return a - b; });
      let cab = null;
      for (const r of nums.slice(0, 10)) { if (Object.keys(linhas[r]).some(function (k) { return /\bNUP\b/i.test(String(linhas[r][k])); })) { cab = r; break; } }
      if (cab == null) continue;
      const cabecalho = [];
      for (let i = 0; i <= maxCol; i++) cabecalho.push(String(linhas[cab][i] == null ? '' : linhas[cab][i]).split(/\s+/).filter(Boolean).join(' '));
      while (cabecalho.length && !cabecalho[cabecalho.length - 1]) cabecalho.pop();
      const corpo = [];
      for (const r of nums) {
        if (r <= cab) continue;
        const vals = [];
        for (let i = 0; i < cabecalho.length; i++) vals.push(String(linhas[r][i] == null ? '' : linhas[r][i]));
        if (vals.some(function (x) { return x.trim() && x.trim() !== '-'; })) corpo.push({ linha: r, v: vals });
      }
      abas.push({ nome: s.getAttribute('name'), cabecalho: cabecalho, linhas: corpo });
    }
    return { arquivo: file.name, abas: abas };
  }
  async function lerArquivo(file) {
    const j = E.janela;
    if (!j || j.tipo !== 'importar') return;
    j.lendo = true; j.erro = null; renderCamada();
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('Escolha um arquivo .xlsx (Excel).');
      const planilha = await planilhaDoArquivo(file);
      if (!planilha.abas.length) throw new Error('Não achei a linha de títulos com «NUP» nas 10 primeiras linhas de nenhuma aba.');
      const r = C.montarItens(planilha, j.v.inst);
      j.res = { planilha: planilha, itens: r.itens, rel: r.rel };
    } catch (e) { j.erro = (e && e.message) || String(e); }
    j.lendo = false;
    renderCamada();
  }

  /* ── baixar a planilha (CSV que abre no Excel) ── */
  function celCSV(v) { const s = String(v == null ? '' : v); return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function baixarCSV(itens, tipo) {
    const cab = ['Instituição', 'NUP', 'Pregão', 'Item', 'Material', 'Empresa', 'Clínica', 'Etapa', 'Dia da análise', 'Hora', 'Parecerista', 'Resultado do parecer', 'Motivo', 'Resultado da licitação', 'Contrato', 'Amostra pedida em', 'Prazo da amostra', 'Situação da amostra', 'Devolução', 'Avisos'];
    const lin = itens.map(function (it) {
      const d = it.devolucao;
      return [siglaDe(it.inst), it.nup, it.pe, it.item.rotulo, it.material, it.empresa, it.clinica, ETAPA[C.etapa(it)].nome,
        it.analise && it.analise.iso ? C.fmt(it.analise.iso) : (it.analise && it.analise.catalogo ? 'Por catálogo' : ''), (it.analise && it.analise.hora) || '',
        it.pareceristas.join('; '), it.res ? C.RES[it.res].nome : '', it.motivo || '', it.lic ? LIC_NOME[it.lic] : '', it.contrato || '',
        it.amostra && it.amostra.solicitada ? C.fmt(it.amostra.solicitada) : '', it.amostra && it.amostra.prazo ? C.fmt(it.amostra.prazo) : '', it.amostra ? AMOSTRA_NOME[it.amostra.status] : '',
        d ? (d.devolvida ? 'Devolvida' : d.solicitada ? 'Pedida em ' + C.fmt(d.solicitada) : (d.nota || '')) : '',
        avisosDe(it).map(function (a) { return a.txt; }).join('; ')];
    });
    const csv = '﻿' + [cab].concat(lin).map(function (l) { return l.map(celCSV).join(';'); }).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'central-de-pareceres-' + C.chave(nomeEscopo()).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + tipo + '-' + HOJE + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
    avisar('Planilha baixada: ' + pl(itens.length, 'item', 'itens') + ' (abre no Excel)');
  }

  /* ── tela de entrar ── */
  function htmlEntrar() {
    return '<div class="ent-lado"><span class="cp-logo">CP</span><div style="position:relative;z-index:1"><h1>Central de Pareceres</h1><p>Amostras e pareceres técnicos de todas as instituições, num lugar só.</p>' +
      '<ul><li><span>' + ic('ok', 15) + '</span>Do pedido da amostra ao contrato</li><li><span>' + ic('ok', 15) + '</span>Números na hora, sem fórmula</li><li><span>' + ic('ok', 15) + '</span>Cada pessoa da equipe com o seu login</li></ul></div>' +
      '<small style="opacity:.75;position:relative;z-index:1">DITEC</small></div>' +
      '<form class="ent-form" data-form="entrar" novalidate><div><h2>Entrar</h2><p class="sub">Com o seu e-mail e a sua senha.</p>' +
      '<div class="campo"><label for="cp-ent-email">E-mail</label><input id="cp-ent-email" name="email" type="email" autocomplete="username" spellcheck="false"></div>' +
      '<div class="campo"><label for="cp-ent-senha">Senha</label><div class="senha-caixa"><input id="cp-ent-senha" name="senha" type="password" autocomplete="current-password">' +
      '<button type="button" class="ver-senha" data-acao="ver-senha-entrar" aria-label="Mostrar a senha" title="Mostrar a senha">' + ic('olho', 17) + '</button></div></div>' +
      '<div class="erro-form" id="cp-ent-erro" role="alert" hidden></div>' +
      '<button class="btn btn-roxo" type="submit">Entrar</button><p class="ent-nota">Esqueceu a senha? Peça para a administração trocar.</p></div></form>';
  }

  /* ── desenhar ── */
  let tela, raiz, elMenu, elTopo, elConteudo, elCamada, elToast, elEntrar, dica, tToast;
  let chaveFicha = '', chaveJanela = '', entrarVisivel = false;
  function renderCamada(o) {
    o = o || {};
    const cf = E.ficha || '';
    const cj = E.janela ? E.janela.tipo + ':' + (E.janela.id || '') + ':' + (E.janela.para || '') : '';
    const g = elCamada.querySelector('.gaveta-corpo'), jc = elCamada.querySelector('.janela-corpo');
    const rolG = g ? g.scrollTop : 0, rolJ = jc ? jc.scrollTop : 0;
    let h = '';
    if (E.ficha) { const it = itemPorId(E.ficha); if (it) h += '<div class="cam-ficha" data-fixa="' + (cf === chaveFicha ? '1' : '0') + '">' + htmlFicha(it) + '</div>'; else E.ficha = null; }
    if (E.janela) h += '<div class="cam-janela" data-fixa="' + (cj === chaveJanela ? '1' : '0') + '">' + htmlJanela(E.janela) + '</div>';
    elCamada.innerHTML = h;
    const g2 = elCamada.querySelector('.gaveta-corpo'), j2 = elCamada.querySelector('.janela-corpo');
    if (g2 && cf === chaveFicha && (o.mesmaFicha || cj === chaveJanela)) g2.scrollTop = rolG;
    if (j2 && cj === chaveJanela) j2.scrollTop = rolJ;
    chaveFicha = cf; chaveJanela = cj;
  }
  function render(o) {
    o = o || {};
    const at = document.activeElement;
    const foco = at && raiz.contains(at) && at.id ? { id: at.id, ini: at.selectionStart, fim: at.selectionEnd } : null;
    const rolar = elConteudo.scrollTop;
    const mesmaPagina = raiz.getAttribute('data-pagina') === E.pagina;
    raiz.setAttribute('data-menu', E.menu ? 'aberto' : '');
    raiz.setAttribute('data-busca', E.buscaAberta ? 'aberta' : '');
    raiz.setAttribute('data-pagina', E.pagina);
    raiz.setAttribute('data-editar', podeEditarEscopo() ? 'sim' : 'nao');
    raiz.setAttribute('data-criar-inst', podeCriarInst() ? 'sim' : 'nao');
    elMenu.innerHTML = htmlMenu();
    elTopo.innerHTML = htmlTopo();
    if (!o.semConteudo) {
      elConteudo.innerHTML = htmlPagina();
      elConteudo.scrollTop = mesmaPagina && !o.topo ? rolar : 0;
    }
    renderCamada(o);
    elEntrar.hidden = E.logado;
    elMenu.inert = !E.logado; // com a tela de entrar aberta, o resto não recebe foco nem leitor de tela
    raiz.querySelector('.cp-main').inert = !E.logado;
    if (!E.logado && !entrarVisivel) elEntrar.innerHTML = htmlEntrar();
    entrarVisivel = !E.logado;
    if (foco) {
      const el = raiz.querySelector('#' + foco.id);
      if (el && el !== document.activeElement) { el.focus(); try { if (foco.ini != null) el.setSelectionRange(foco.ini, foco.fim); } catch (e) { /* campo sem seleção */ } }
    }
  }
  function avisar(txt, tomAviso) {
    elToast.innerHTML = '<span>' + ic(tomAviso === 'erro' ? 'alerta' : 'ok', 16) + '</span>' + esc(txt);
    elToast.setAttribute('data-tom', tomAviso || '');
    elToast.setAttribute('data-vis', 'true');
    clearTimeout(tToast);
    tToast = setTimeout(function () { elToast.setAttribute('data-vis', 'false'); }, 2800);
  }
  function rolarAte(el) {
    let p = el.parentElement;
    while (p && p !== raiz) {
      const st = getComputedStyle(p);
      if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 2) {
        const s = p.getBoundingClientRect().height / p.offsetHeight || 1;
        const r = el.getBoundingClientRect(), rp = p.getBoundingClientRect();
        const alvo = p.scrollTop + (r.top - rp.top) / s - Math.max(16, (p.clientHeight - r.height / s) / 3);
        p.scrollTo({ top: Math.max(0, alvo), behavior: 'smooth' });
        return;
      }
      p = p.parentElement;
    }
  }
  function anel(sel, ms) {
    const el = raiz.querySelector(sel);
    if (!el) return false;
    rolarAte(el);
    el.classList.remove('anel');
    void el.offsetWidth;
    el.classList.add('anel');
    setTimeout(function () { el.classList.remove('anel'); }, ms || 4500);
    return true;
  }
  function irPara(p) { E.pagina = p; E.menu = false; E.pop = null; E.ficha = null; E.janela = null; E.buscaAberta = false; render({ topo: true }); }
  function listaCom(f) { E.fl = Object.assign(vazioFl(), f); E.segm = 'todos'; E.limLista = LIM_LISTA; irPara('itens'); }
  function focar(sel) { setTimeout(function () { const el = raiz.querySelector(sel); if (el) el.focus(); }, 0); }

  /* ── ações ── */
  function executar(a, d) {
    const j = E.janela;
    const editaItem = function (id) {
      const it = itemPorId(id);
      if (it && !podeEditar(it.inst)) { avisar(SO_VER, 'erro'); return false; }
      return !!it;
    };
    switch (a) {
      case 'ir':
        if (d.cad) E.cadAba = d.cad;
        if (d.pagina === 'equipe') { E.equipe = null; E.equipeErro = null; }
        irPara(d.pagina); return;
      case 'aba': E.aba = d.v; render(); return;
      case 'pop': E.pop = E.pop === d.pop ? null : d.pop; render({ semConteudo: true }); return;
      case 'usar-inst': E.inst = d.id; E.pop = null; E.menu = false; limparFiltros(); lembrarInst(); if (E.pagina === 'instituicoes' || E.pagina === 'equipe') E.pagina = 'painel'; render({ topo: true }); return;
      case 'usar-inst-nome': { const i = E.insts.filter(function (x) { return x.sigla === d.v; })[0]; if (i) { E.inst = i.id; limparFiltros(); lembrarInst(); render({ topo: true }); } return; }
      case 'abrir-inst': E.inst = d.id; limparFiltros(); lembrarInst(); irPara('painel'); return;
      case 'abrir-menu': E.menu = true; render({ semConteudo: true }); return;
      case 'fechar-menu': E.menu = false; render({ semConteudo: true }); return;
      case 'abrir-busca': E.buscaAberta = true; render({ semConteudo: true }); focar('#cp-busca'); return;
      case 'busca-lista': { const t = E.busca; E.busca = ''; listaCom({ texto: t }); return; }
      case 'ficha': E.ficha = d.id; E.pop = null; E.buscaAberta = false; E.menu = false; render({ semConteudo: true }); return;
      case 'fechar': E.ficha = null; render({ semConteudo: true }); return;
      case 'fechar-janela': if (j && j.enviando) return; E.janela = null; renderCamada(); return;
      case 'novo': if (!instsEditaveis().length) { avisar(SO_VER, 'erro'); return; } abrirJanela('novo', {}); E.menu = false; render({ semConteudo: true }); return;
      case 'importar': if (!instsEditaveis().length) { avisar(SO_VER, 'erro'); return; } abrirJanela('importar', {}); E.menu = false; render({ semConteudo: true }); return;
      case 'nova-inst': if (!podeCriarInst()) { avisar('Só a administração cria instituição.', 'erro'); return; } abrirJanela('nova-inst', {}); E.menu = false; render({ semConteudo: true }); return;
      case 'baixar': baixarCSV(itensDaLista(), 'itens'); return;
      case 'baixar-tudo': baixarCSV(itensAtuais(), 'tudo'); return;
      case 'lista-res': listaCom({ res: d.v }); return;
      case 'lista-aviso': listaCom({ aviso: d.v }); return;
      case 'lista-clinica': listaCom({ clinica: d.v }); return;
      case 'lista-pessoa': listaCom({ pessoa: d.v }); return;
      case 'lista-empresa': listaCom({ empresa: d.v }); return;
      case 'lista-motivo': listaCom({ res: 'descl', motivo: d.v }); return;
      case 'lista-amostra': listaCom({ amostra: d.v }); return;
      case 'lista-lic': listaCom({ lic: d.v }); return;
      case 'lista-texto': listaCom({ texto: d.v }); return;
      case 'lista-fracas-cli': listaCom({ clinica: d.v, lic: 'fracas' }); return;
      case 'lista-sem-nome': listaCom({ aviso: 'semnome' }); return;
      case 'ir-col': E.fk = vazioFk(); E.colCel = d.v; irPara('fluxo'); anel('.kb-coluna[data-etapa="' + d.v + '"] .kb-coluna-topo'); return;
      case 'fluxo-cli': E.fk = vazioFk(); E.fk.clinica = d.v; E.colCel = 'analise'; irPara('fluxo'); return;
      case 'segm': E.segm = d.v; E.limLista = LIM_LISTA; render(); return;
      case 'filtro-res': E.fl.res = E.fl.res === d.v ? '' : d.v; E.limLista = LIM_LISTA; render(); return;
      case 'alternar': definir(d.campo, !ler(d.campo)); E.limCol = {}; render(); return;
      case 'limpar': E[d.v] = d.v === 'fk' ? vazioFk() : vazioFl(); E.limLista = LIM_LISTA; E.limCol = {}; render(); return;
      case 'tirar-filtro': definir(d.campo, ''); E.limLista = LIM_LISTA; render(); return;
      case 'mais-lista': E.limLista += 80; render(); return;
      case 'mais-col': E.limCol[d.v] = limCol(d.v) + LIM_COL; render(); return;
      case 'col-cel': E.colCel = d.v; render(); return;
      case 'todas-cli': E.todasCli = !E.todasCli; render(); return;
      case 'todas-pes': E.todasPes = !E.todasPes; render(); return;
      case 'cad-aba': E.cadAba = d.v; render(); return;
      case 'mover': if (!editaItem(d.id)) return; abrirJanela('mover', { id: d.id, para: d.para }); renderCamada(); return;
      case 'mover-escolher': if (!editaItem(d.id)) return; abrirJanela('mover', { id: d.id }); renderCamada(); return;
      case 'escolher-etapa': if (j) { j.para = d.v; j.v = valoresMover(itemPorId(j.id), d.v); j.erro = null; renderCamada(); } return;
      case 'escolher': if (j) { j.v[d.nome] = d.v; j.erro = null; renderCamada(); } return;
      case 'editar': if (!editaItem(d.id)) return; abrirJanela('editar', { id: d.id }); renderCamada(); return;
      case 'diverg': resolverDiverg(d); return;
      case 'devolvida': marcarDevolvida(d.id); return;
      case 'salvar': if (j && j.enviando) return; salvarJanela(); return;
      case 'mais-linha': if (j) { j.linhas.push({ item: '', empresa: '', material: '' }); renderCamada(); focar('#' + idCampo('l.' + (j.linhas.length - 1) + '.item')); } return;
      case 'tirar-linha': if (j && j.linhas.length > 1) { j.linhas.splice(Number(d.i), 1); renderCamada(); } return;
      case 'importar-outra': if (j && !j.enviando) { j.res = null; j.erro = null; renderCamada(); } return;
      case 'renomear': if (!podeEditarEscopo()) { avisar(SO_VER, 'erro'); return; } abrirJanela('renomear', { tipo: d.tipo, nome: d.nome }); renderCamada(); return;
      case 'novo-usuario': abrirJanela('usuario', {}); renderCamada(); focar('#cp-j-nome'); return;
      case 'editar-usuario': abrirJanela('usuario', { id: d.id }); renderCamada(); return;
      case 'senha-de': abrirJanela('senha', { id: d.id }); renderCamada(); focar('#cp-j-senha'); return;
      case 'ativo-usuario': abrirJanela('ativo', { id: d.id }); renderCamada(); return;
      case 'minha-senha': abrirJanela('minha-senha', {}); E.menu = false; render({ semConteudo: true }); focar('#cp-j-senha'); return;
      case 'ver-senha': if (j) { j.ver = !j.ver; renderCamada(); } return;
      case 'alternar-inst': if (j && j.v.insts) { const k = j.v.insts.indexOf(d.id); if (k >= 0) j.v.insts.splice(k, 1); else j.v.insts.push(d.id); j.erro = null; renderCamada(); } return;
      case 'ver-senha-entrar': { const s = raiz.querySelector('#cp-ent-senha'); if (s) { s.type = s.type === 'password' ? 'text' : 'password'; s.focus(); } return; }
      case 'recarregar-equipe': E.equipe = null; E.equipeErro = null; render(); return;
      case 'recarregar-tudo': abrirSistema(); return;
      case 'sair': sair(); return;
      default: return;
    }
  }
  function guardarCampo(t) {
    const j = E.janela;
    const m = t.name.match(/^l\.(\d+)\.(\w+)$/);
    if (m) { if (j.linhas && j.linhas[Number(m[1])]) j.linhas[Number(m[1])][m[2]] = t.value; }
    else j.v[t.name] = t.value;
  }
  function temArquivo(e) { return !!(e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0); }
  function limparArraste() {
    E.arrastando = null;
    raiz.querySelectorAll('[data-arrastando]').forEach(function (x) { x.removeAttribute('data-arrastando'); });
    raiz.querySelectorAll('.kb-coluna[data-alvo]').forEach(function (x) { x.removeAttribute('data-alvo'); });
  }
  function posDica(e) {
    const x = Math.min(e.clientX + 14, window.innerWidth - dica.offsetWidth - 8);
    const y = e.clientY - dica.offsetHeight - 12;
    dica.style.left = Math.max(8, x) + 'px';
    dica.style.top = (y < 8 ? e.clientY + 18 : y) + 'px';
  }
  function ligarEventos() {
    raiz.addEventListener('click', function (e) {
      const alvo = e.target.closest('[data-acao]');
      const acao = alvo && raiz.contains(alvo) ? alvo.getAttribute('data-acao') : null;
      let mudou = false;
      if (E.pop && !e.target.closest('.cp-pop') && !(E.pop === 'busca' && e.target.closest('.cp-busca')) && acao !== 'pop') { E.pop = null; mudou = true; }
      if (E.buscaAberta && !e.target.closest('.cp-busca') && acao !== 'abrir-busca') { E.buscaAberta = false; mudou = true; }
      if (!acao) { if (mudou) render({ semConteudo: true }); return; }
      e.preventDefault();
      executar(acao, alvo.dataset);
    });
    document.addEventListener('keydown', function (e) { // no documento: depois que uma janela fecha, o foco cai no <body>
      if (e.key === 'Escape') {
        if (E.pop) E.pop = null; else if (E.janela) E.janela = null; else if (E.ficha) E.ficha = null; else if (E.menu) E.menu = false; else if (E.buscaAberta) E.buscaAberta = false; else return;
        render({ semConteudo: true });
        return;
      }
      if (e.key === 'Enter' && e.target.id === 'cp-busca' && E.busca.trim()) { e.preventDefault(); executar('busca-lista', {}); return; }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.hasAttribute('data-acao')) { e.preventDefault(); executar(e.target.getAttribute('data-acao'), e.target.dataset); }
    });
    raiz.addEventListener('input', function (e) {
      const t = e.target;
      if (t.hasAttribute('data-campo')) {
        const caminho = t.getAttribute('data-campo');
        definir(caminho, t.value);
        if (caminho === 'busca') { E.pop = t.value.trim() ? 'busca' : null; render({ semConteudo: true }); return; }
        E.limLista = LIM_LISTA; E.limCol = {};
        render();
        return;
      }
      if (t.name && E.janela && t.closest('.janela')) guardarCampo(t);
    });
    raiz.addEventListener('change', function (e) {
      const t = e.target;
      if (t.hasAttribute('data-arquivo')) { const f = t.files && t.files[0]; if (f) lerArquivo(f); return; }
      if (t.tagName === 'SELECT' && t.name && E.janela && t.closest('.janela')) { guardarCampo(t); renderCamada(); }
    });
    raiz.addEventListener('dragstart', function (e) {
      const kc = e.target.closest && e.target.closest('.kc');
      if (!kc) return;
      const itA = itemPorId(kc.getAttribute('data-id'));
      if (!itA || !podeEditar(itA.inst)) { e.preventDefault(); return; }
      E.arrastando = kc.getAttribute('data-id');
      kc.setAttribute('data-arrastando', 'true');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', E.arrastando); } catch (x) { /* navegador antigo */ }
      dica.hidden = true;
    });
    raiz.addEventListener('dragover', function (e) {
      const sol = e.target.closest('[data-soltar]');
      if (sol && temArquivo(e)) { e.preventDefault(); sol.setAttribute('data-sobre', 'true'); return; }
      const col = e.target.closest('.kb-coluna');
      if (col && E.arrastando) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const it = itemPorId(E.arrastando);
        raiz.querySelectorAll('.kb-coluna[data-alvo]').forEach(function (x) { if (x !== col) x.removeAttribute('data-alvo'); });
        if (it && C.etapa(it) !== col.getAttribute('data-etapa')) col.setAttribute('data-alvo', 'true');
      }
    });
    raiz.addEventListener('dragleave', function (e) {
      const sol = e.target.closest('[data-soltar]');
      if (sol && !sol.contains(e.relatedTarget)) sol.setAttribute('data-sobre', 'false');
      const col = e.target.closest('.kb-coluna');
      if (col && !col.contains(e.relatedTarget)) col.removeAttribute('data-alvo');
    });
    raiz.addEventListener('drop', function (e) {
      const sol = e.target.closest('[data-soltar]');
      if (sol && temArquivo(e)) { e.preventDefault(); sol.setAttribute('data-sobre', 'false'); const f = e.dataTransfer.files[0]; if (f) lerArquivo(f); return; }
      const col = e.target.closest('.kb-coluna');
      if (col && E.arrastando) {
        e.preventDefault();
        const id = E.arrastando;
        limparArraste();
        const para = col.getAttribute('data-etapa');
        const it = itemPorId(id);
        if (it && C.etapa(it) !== para) { abrirJanela('mover', { id: id, para: para }); renderCamada(); }
      }
    });
    raiz.addEventListener('dragend', limparArraste);
    window.addEventListener('dragover', function (e) { if (temArquivo(e)) e.preventDefault(); });
    window.addEventListener('drop', function (e) { if (temArquivo(e)) e.preventDefault(); });
    raiz.addEventListener('mouseover', function (e) {
      const el = e.target.closest('[data-dica]');
      if (!el) { dica.hidden = true; return; }
      dica.textContent = el.getAttribute('data-dica');
      dica.hidden = false;
      posDica(e);
    });
    raiz.addEventListener('mousemove', function (e) { if (!dica.hidden) posDica(e); });
    raiz.addEventListener('mouseleave', function () { dica.hidden = true; });
  }
  function montar(alvo) {
    tela = alvo;
    tela.innerHTML ='<div class="cp"><aside class="cp-menu"></aside><div class="cp-fundo-menu" data-acao="fechar-menu"></div><main class="cp-main"><header class="cp-topo"></header><div class="cp-conteudo"></div></main>' +
      '<div class="cp-camada"></div><div class="cp-toast" role="status" aria-live="polite"></div><div class="cp-entrar" hidden></div></div>';
    raiz = tela.firstChild;
    elMenu = raiz.querySelector('.cp-menu');
    elTopo = raiz.querySelector('.cp-topo');
    elConteudo = raiz.querySelector('.cp-conteudo');
    elCamada = raiz.querySelector('.cp-camada');
    elToast = raiz.querySelector('.cp-toast');
    elEntrar = raiz.querySelector('.cp-entrar');
    dica = document.createElement('div');
    dica.className = 'cp-dica';
    dica.hidden = true;
    document.body.appendChild(dica);
    ligarEventos();
    raiz.addEventListener('submit', function (e) {
      const f = e.target;
      if (f && f.getAttribute('data-form') === 'entrar') { e.preventDefault(); entrar(f); }
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) vigiar(); });
    window.addEventListener('beforeunload', function (e) {
      if (FILA.pend.size || FILA.rodando) { e.preventDefault(); e.returnValue = ''; }
    });
    API.aoSair(sessaoAcabou);
    if (API.temSessao()) abrirSistema();
    else { render({ topo: true }); focar('#cp-ent-email'); }
  }

  const alvo = document.getElementById('cp-app');
  if (alvo) montar(alvo);
})();
