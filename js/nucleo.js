/* Central de Pareceres: o núcleo, sem tela.
 * Lê a planilha (linhas cruas), arruma os valores, junta Amostras e Pareceres num item só e calcula os números.
 * Roda no navegador (o app e a importação) e no Node (testes/teste-nucleo.js). Nada aqui grava nada. */
(function (g) {
  'use strict';

  // Hoje no relógio de quem usa (os testes fixam a data com globalThis.CP_HOJE).
  function hojeLocal() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const HOJE_ISO = g.CP_HOJE || hojeLocal();

  /* ── texto ── */
  function semAcento(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function chave(s) { return semAcento(s).toUpperCase().replace(/\s+/g, ' ').trim(); }
  function limpa(s) { const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return t === '-' ? '' : t; }
  function tituloPalavra(w, i) {
    const minus = ['DE', 'DA', 'DO', 'DAS', 'DOS', 'E'];
    const W = chave(w);
    if (i > 0 && minus.includes(W)) return w.toLowerCase();
    if (/^[A-Za-zÀ-ÿ]\.?$/.test(w)) return w.toUpperCase();
    const l = w.toLowerCase();
    return l.charAt(0).toUpperCase() + l.slice(1);
  }
  function titulo(s) { return limpa(s).split(' ').map(tituloPalavra).join(' '); }

  /* ── datas: sempre 'AAAA-MM-DD', sem fuso ── */
  function serialParaISO(n) { return new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10); }
  function isoParaUTC(iso) { const p = iso.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }
  function dias(iso, base) { return Math.round((isoParaUTC(iso) - isoParaUTC(base || HOJE_ISO)) / 86400000); }
  function somaDias(iso, n) { return new Date(isoParaUTC(iso) + n * 86400000).toISOString().slice(0, 10); }
  const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const SEMANA_LONGA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function diaSemana(iso) { return new Date(isoParaUTC(iso)).getUTCDay(); }
  function fmt(iso) { if (!iso) return ''; const p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function fmtCurta(iso) { if (!iso) return ''; const p = iso.split('-'); return SEMANA[diaSemana(iso)] + ' ' + p[2] + '/' + p[1]; }
  function fmtLonga(iso) { const p = iso.split('-').map(Number); return SEMANA_LONGA[diaSemana(iso)] + ', ' + p[2] + ' de ' + MESES[p[1] - 1]; }
  function quando(iso) {
    const d = dias(iso);
    if (d === 0) return 'hoje';
    if (d === 1) return 'amanhã';
    if (d === -1) return 'ontem';
    return fmtCurta(iso);
  }

  /* ── colunas da planilha → campos ── */
  const CAMPOS = [
    ['ata', /^ATA\b/],
    ['nup', /\bNUP\b/],
    ['pe', /^PE\b|PREGAO/],
    ['item', /ITEM|GRUPO|LOTE/],
    ['material', /MATERIAL|DESCRICAO|OBJETO/],
    ['empresa', /EMPRESA|FORNECEDOR/],
    ['clinica', /CLINICA|SERVICO|ESPECIALIDADE/],
    ['dataSolic', /DATA DA SOLICITA|SOLICITADA EM/],
    ['prazo', /^PRAZO/],
    ['statusAmostra', /AMOSTRA ?\/ ?STATUS|STATUS DA AMOSTRA|^AMOSTRA$/],
    ['dataAnalise', /AGENDAD|DATA DE ANALISE|DATA DA ANALISE/],
    ['resultado', /RESULTADO DO PARECER|^PARECER$|^RESULTADO$|RESULTADO TECNICO/],
    ['parecerista', /PARECERISTA/],
    ['licitacao', /RESULTADO FINAL|RESULTADO DA LICITA|SITUACAO DA LICITA/],
    ['contrato', /CONTRATO/],
    ['devolucao', /DEVOLU/],
    ['obs', /INFORMAC|OBSERVA/],
  ];
  const NOME_CAMPO = {
    ata: 'Ata', nup: 'NUP', pe: 'Pregão', item: 'Item ou grupo', material: 'Material', empresa: 'Empresa', clinica: 'Clínica',
    dataSolic: 'Data do pedido', prazo: 'Prazo', statusAmostra: 'Situação da amostra', dataAnalise: 'Data da análise',
    resultado: 'Resultado do parecer', parecerista: 'Parecerista', licitacao: 'Resultado da licitação', contrato: 'Contrato',
    devolucao: 'Devolução', obs: 'Observação',
  };
  function mapearCabecalho(cab) {
    const mapa = {};
    cab.forEach(function (h, i) {
      const k = chave(h);
      if (!k) return;
      for (const par of CAMPOS) {
        if (mapa[par[0]] == null && par[1].test(k)) { mapa[par[0]] = i; break; }
      }
    });
    return mapa;
  }

  /* ── cada valor ── */
  function normPE(s) {
    let t = String(s == null ? '' : s).trim();
    if (/^\d+(\.\d+)?E\d+$/i.test(t)) t = String(Math.round(Number(t)));
    t = t.replace(/\s*\n\s*/g, ' · ').replace(/\s+/g, ' ').trim();
    return t === '-' ? '' : t;
  }
  function normItem(s) {
    const t = chave(s);
    const g1 = t.match(/\bGR(?:UPO)?\.?\s*(\d+)/), i1 = t.match(/\bITEM\s*(\d+)/), l1 = t.match(/\bLOTE\s*(\d+)/);
    const partes = [];
    if (g1) partes.push('Grupo ' + g1[1]);
    if (l1) partes.push('Lote ' + l1[1]);
    if (i1) partes.push('Item ' + i1[1]);
    return { rotulo: partes.join(' · ') || limpa(s) || 'Sem item', num: i1 ? i1[1] : (l1 ? l1[1] : (g1 ? 'G' + g1[1] : t)) };
  }
  function normEmpresa(s, rel) {
    let t = limpa(s);
    if (!t) return 'SEM EMPRESA';
    if (/^EMPRESA\s+/i.test(t)) { t = t.replace(/^EMPRESA\s+/i, ''); if (rel) rel.prefixoEmpresa++; }
    return t.toUpperCase();
  }
  function chaveEmpresa(e) {
    const fora = ['EMPRESA', 'COMERCIO', 'LTDA', 'DO', 'DE', 'DA', 'PRODUTOS', 'ME', 'EIRELI'];
    const w = chave(e).replace(/[^A-Z0-9 ]/g, '').split(' ').filter(function (x) { return x && !fora.includes(x); });
    return w[0] || chave(e);
  }
  const CLINICAS = {
    'HEMODINAMICA': 'Hemodinâmica', 'HEMODIALISE': 'Hemodiálise', 'ENGENHARIA CLINICA': 'Engenharia Clínica',
    'CENTRO CIRURGICO': 'Centro Cirúrgico', 'CME': 'CME', 'OTORRINO': 'Otorrino', 'BANCO DE OLHOS': 'Banco de Olhos',
    'TERAPIA OCUPACIONAL': 'Terapia Ocupacional', 'UTI': 'UTI',
  };
  function normClinica(s) {
    const t = chave(s);
    if (!t || t === '-') return '';
    return t.split(/\s*\/\s*/).map(function (p) { return CLINICAS[p] || titulo(p); }).join(' / ');
  }
  function normData(v) {
    const t = String(v == null ? '' : v).trim();
    if (!t || t === '-') return null;
    if (/^\d{5}(\.\d+)?$/.test(t)) return { iso: serialParaISO(Number(t)) };
    if (/CAT[AÁ]LOGO/i.test(t)) return { catalogo: true };
    const m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D*?(\d{1,2})\s*[Hh:]\s*(\d{2})?)?/);
    if (m) {
      const iso = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
      const hora = m[4] ? (Number(m[4]) + 'h' + (m[5] && m[5] !== '00' ? m[5] : '')) : null;
      return { iso: iso, hora: hora, emTexto: true };
    }
    return { texto: t };
  }
  const MOTIVOS = ['Não entregou a amostra', 'Atestado de capacidade', 'Proposta comercial', 'A pedido da empresa', 'Proposta diverge do pedido', 'Outro motivo'];
  function normResultado(v) {
    const t = chave(v);
    if (!t || t === '-') return { res: null };
    if (t.indexOf('FAVORAVEL') === 0) return { res: 'fav' };
    if (t.indexOf('DESFAVORAVEL') === 0) return { res: 'desf' };
    if (t.indexOf('DESCLASSIFICAD') === 0 || t.indexOf('NAO ENTREGOU') === 0) {
      let motivo = 'Outro motivo';
      if (/NAO ENTREGOU/.test(t)) motivo = 'Não entregou a amostra';
      else if (/ATESTADO/.test(t)) motivo = 'Atestado de capacidade';
      else if (/PROPOSTA/.test(t)) motivo = 'Proposta comercial';
      return { res: 'descl', motivo: motivo };
    }
    if (t.indexOf('AGUARD') === 0) return { res: 'aguard' };
    return { res: null, texto: limpa(v) };
  }
  function normStatusAmostra(v) {
    const t = chave(v);
    if (!t || t === '-') return 'pedida';
    if (t === 'ENTREGUE') return 'entregue';
    if (t.indexOf('NAO ENTREG') === 0) return 'nao_entregue';
    if (t.indexOf('DESCLASSIFIC') >= 0) return 'desclassificar';
    return 'pedida';
  }
  function motivoDaObs(obs) {
    const t = chave(obs);
    if (/SOLICIT\w* (A )?SUA DESCLASSIFICA/.test(t)) return 'A pedido da empresa';
    if (/PROPOSTA/.test(t)) return 'Proposta diverge do pedido';
    if (/DISPENSA/.test(t)) return 'Não entregou a amostra';
    return 'Outro motivo';
  }
  function normLicitacao(v) {
    const t = chave(v);
    if (!t || t === '-') return null;
    if (/FINALIZ|HOMOLOG|ADJUDIC/.test(t)) return 'final';
    if (/FRACASS|DESERT|CANCEL/.test(t)) return 'fracas';
    return null;
  }
  function normContrato(v) {
    const t = limpa(v);
    if (!t) return null;
    return t.replace(/^CONTRATO\s*(N[º°O.]*\s*)?/i, '').trim() || null;
  }
  function normDevolucao(v) {
    const original = String(v == null ? '' : v);
    const t = chave(original);
    if (!t || t === '-') return null;
    const r = {};
    if (/DEVOLVIDA/.test(t)) { r.devolvida = true; if (/POSTAGEM|REVERS/.test(t)) r.forma = 'Postagem reversa'; }
    const m = t.match(/SOLICITAD[OA]\s*(?:DIA|EM)?\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) r.solicitada = m[3] + '-' + m[2] + '-' + m[1];
    const resto = limpa(original.replace(/SOLICITAD[OA].*$/i, '').replace(/AMOSTRA DEVOLVIDA.*$/i, '').replace(/\/\s*$/, ''));
    if (resto) r.nota = resto;
    return Object.keys(r).length ? r : null;
  }
  function nomePessoa(s) {
    const t = limpa(s);
    if (chave(t) === 'DIRECAO TECNICA') return 'Direção Técnica';
    return t.split(' ').map(function (w, i) {
      const W = chave(w).replace(/\.$/, '');
      if (W === 'DR') return 'Dr.';
      if (W === 'DRA') return 'Dra.';
      return tituloPalavra(w, i);
    }).join(' ');
  }
  function normPareceristas(v, rel) {
    const t = limpa(v);
    if (!t) return [];
    const partes = String(v).split(/\s{3,}|\n|;|\s\/\s/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (partes.length > 1 && rel) rel.pareceristasSeparados++;
    return partes.map(nomePessoa);
  }
  const SIGLAS = ['CME', 'PVC', 'PTFE', 'LED', 'USB', 'RF', 'TP', 'NX', 'EVA', 'UV', 'HD', 'DBS', 'PEEK', 'STERRAD', 'OPME', 'SUS', 'EPI'];
  function frase(s) {
    return s.split(' ').map(function (w, i) {
      const W = chave(w).replace(/[^A-Z]/g, '');
      if (/\d/.test(w) || SIGLAS.includes(W)) return w.toUpperCase().replace(/(\d)MM\b/, '$1mm');
      const l = w.toLowerCase();
      return i === 0 ? l.charAt(0).toUpperCase() + l.slice(1) : l;
    }).join(' ');
  }
  function materialCurto(m) {
    const t = limpa(m);
    if (!t) return 'Sem descrição';
    const partes = t.split(/,(?!\d)|;| – | - |\(|:/).map(function (p) { return p.trim(); }).filter(Boolean);
    let corte = partes[0] || t;
    for (let i = 1; i < partes.length && corte.length < 22; i++) corte += ', ' + partes[i];
    if (corte.length < 12) corte = t.slice(0, 70);
    if (corte.length > 62) corte = corte.slice(0, 62).replace(/\s+\S*$/, '') + '…';
    return frase(corte);
  }

  /* ── planilha → itens ── */
  function relatorioVazio(arquivo) {
    return {
      arquivo: arquivo || 'planilha', abas: [], avisos: [], linhas: 0, itens: 0, juntados: 0, espacos: 0, prefixoEmpresa: 0,
      pareceristasSeparados: 0, horasEmTexto: 0, catalogo: 0, clinicaDeduzida: 0, divergencias: [], repetidos: 0,
    };
  }

  function montarItens(planilha, inst, opcoes) {
    opcoes = opcoes || {};
    const rel = relatorioVazio(planilha.arquivo);
    const regs = [];
    for (const aba of planilha.abas || []) {
      const mapa = mapearCabecalho(aba.cabecalho || []);
      const tipo = (mapa.resultado != null || mapa.parecerista != null) ? 'pareceres'
        : ((mapa.statusAmostra != null || mapa.prazo != null) ? 'amostras' : null);
      const reconhecidas = Object.keys(mapa).map(function (k) { return NOME_CAMPO[k]; });
      const fora = (aba.cabecalho || []).filter(function (h, i) { return h && !Object.values(mapa).includes(i); });
      rel.abas.push({ nome: aba.nome, tipo: tipo, linhas: (aba.linhas || []).length, reconhecidas: reconhecidas, fora: fora });
      if (!tipo || mapa.nup == null) { rel.avisos.push('A aba «' + aba.nome + '» não tem as colunas de pareceres ou de amostras e ficou de fora.'); continue; }
      for (const l of aba.linhas || []) {
        const v = function (c) { const i = mapa[c]; if (i == null) return ''; const x = l.v[i]; return x == null ? '' : String(x); };
        const r = { tipo: tipo, aba: aba.nome, linha: l.linha };
        for (const c of Object.keys(NOME_CAMPO)) {
          r[c] = v(c);
          if (r[c] && r[c].trim() && (r[c] !== r[c].trim() || /\s{2,}/.test(r[c].trim()))) rel.espacos++;
        }
        regs.push(r);
        rel.linhas++;
      }
    }
    const itens = [];
    const indice = new Map();
    let seq = opcoes.seqInicial || 1;
    function novo(r) {
      const it = {
        id: inst + '-' + (seq++), inst: inst, ata: null, nup: limpa(r.nup), pe: normPE(r.pe), item: normItem(r.item),
        material: limpa(r.material), empresa: normEmpresa(r.empresa, rel), clinica: normClinica(r.clinica),
        analise: null, res: null, motivo: null, pareceristas: [], lic: null, contrato: null, devolucao: null, amostra: null,
        origem: [], linhas: {}, hist: [], importadoEm: opcoes.importadoEm || HOJE_ISO,
      };
      it.materialCurto = materialCurto(it.material);
      return it;
    }
    function chaveDe(nup, item, empresa) { return chave(nup) + '|' + item.num + '|' + chaveEmpresa(empresa); }

    for (const r of regs.filter(function (x) { return x.tipo === 'pareceres'; })) {
      const it = novo(r);
      const ata = limpa(r.ata);
      it.ata = ata ? (/^\d+(\.0+)?$/.test(ata) ? String(Math.round(Number(ata))) : ata) : null;
      const da = normData(r.dataAnalise);
      if (da) {
        if (da.catalogo) { it.analise = { catalogo: true }; rel.catalogo++; }
        else if (da.iso) { it.analise = { iso: da.iso, hora: da.hora || null }; if (da.emTexto) rel.horasEmTexto++; }
        else if (da.texto) it.analise = { texto: da.texto };
      }
      const rr = normResultado(r.resultado);
      it.res = rr.res; it.motivo = rr.motivo || null;
      it.pareceristas = normPareceristas(r.parecerista, rel);
      it.lic = normLicitacao(r.licitacao);
      it.contrato = normContrato(r.contrato);
      it.devolucao = normDevolucao(r.devolucao);
      it.origem.push('pareceres'); it.linhas.pareceres = r.linha; it.abas = { pareceres: r.aba };
      const k = chaveDe(it.nup, it.item, it.empresa);
      if (indice.has(k)) rel.repetidos++;
      else indice.set(k, it);
      itens.push(it);
    }
    for (const r of regs.filter(function (x) { return x.tipo === 'amostras'; })) {
      const am = {
        solicitada: (normData(r.dataSolic) || {}).iso || null,
        prazo: (normData(r.prazo) || {}).iso || null,
        status: normStatusAmostra(r.statusAmostra),
        analise: (normData(r.dataAnalise) || {}).iso || null,
        obs: limpa(r.obs) || null,
      };
      const item = normItem(r.item);
      const k = chaveDe(limpa(r.nup), item, normEmpresa(r.empresa));
      let it = indice.get(k);
      if (it) {
        rel.juntados++;
        const pe2 = normPE(r.pe);
        if (pe2 && chave(pe2) !== chave(it.pe)) rel.divergencias.push({ id: it.id, campo: 'Pregão', pareceres: it.pe, amostras: pe2 });
        const emp2 = normEmpresa(r.empresa);
        if (chave(emp2) !== chave(it.empresa)) rel.divergencias.push({ id: it.id, campo: 'Empresa', pareceres: it.empresa, amostras: emp2 });
      } else {
        it = novo(r);
        it.abas = {};
        indice.set(k, it);
        itens.push(it);
      }
      it.amostra = am;
      it.origem.push('amostras'); it.linhas.amostras = r.linha; it.abas.amostras = r.aba;
      if (!it.analise && am.analise) it.analise = { iso: am.analise, hora: null };
      if (!it.res && am.status === 'desclassificar') { it.res = 'descl'; it.motivo = motivoDaObs(am.obs); }
    }
    // clínica que falta: a do mesmo pregão (NUP)
    const clinicaPorNup = new Map();
    for (const it of itens) if (it.clinica && !clinicaPorNup.has(it.nup)) clinicaPorNup.set(it.nup, it.clinica);
    for (const it of itens) {
      if (!it.clinica) {
        if (clinicaPorNup.has(it.nup)) { it.clinica = clinicaPorNup.get(it.nup); it.clinicaDeduzida = true; rel.clinicaDeduzida++; }
        else it.clinica = 'Sem clínica';
      }
    }
    rel.itens = itens.length;
    return { itens: itens, rel: rel, proximoSeq: seq };
  }

  /* ── etapa, avisos e rótulos ── */
  const ETAPAS = [
    { id: 'amostra', nome: 'Amostra pedida', dica: 'Esperando a empresa entregar', cor: '#d97706' },
    { id: 'analise', nome: 'Em análise', dica: 'Com o parecerista', cor: '#8b5cf6' },
    { id: 'parecer', nome: 'Parecer emitido', dica: 'Esperando o resultado da licitação', cor: '#1d4ed8' },
    { id: 'encerrado', nome: 'Encerrado', dica: 'Contrato ou fracassado', cor: '#16865a' },
  ];
  function etapa(it) {
    if (it.fase) return it.fase; // etapa escolhida à mão (cartão movido para trás) vale mais que a calculada
    if (it.lic) return 'encerrado';
    if (it.res === 'fav' || it.res === 'desf' || it.res === 'descl') return 'parecer';
    if (it.res === 'aguard' || it.origem.indexOf('pareceres') >= 0 || (it.amostra && it.amostra.status === 'entregue') || (it.analise && (it.analise.iso || it.analise.catalogo))) return 'analise';
    return 'amostra';
  }
  const RES = {
    fav: { nome: 'Favorável', cor: '#16865a' },
    aguard: { nome: 'Aguardando', cor: '#8b5cf6' },
    descl: { nome: 'Desclassificada', cor: '#d97706' },
    desf: { nome: 'Desfavorável', cor: '#d92d5b' },
    sem: { nome: 'Sem resultado', cor: '#d6d1e3' },
  };
  function avisos(it) {
    const e = etapa(it);
    const out = [];
    if (e === 'amostra' && it.amostra && it.amostra.prazo) {
      const d = dias(it.amostra.prazo);
      if (d < 0) out.push({ tom: 'atraso', tipo: 'prazo', txt: 'Prazo da amostra venceu há ' + (-d) + (d === -1 ? ' dia' : ' dias') });
      else if (d <= 3) out.push({ tom: 'alerta', tipo: 'prazo', txt: d === 0 ? 'Prazo da amostra vence hoje' : 'Prazo da amostra em ' + d + (d === 1 ? ' dia' : ' dias') });
    }
    if (e === 'analise') {
      if (!it.analise || (!it.analise.iso && !it.analise.catalogo)) out.push({ tom: 'alerta', tipo: 'semdata', txt: 'Sem data de análise' });
      else if (it.analise.iso && dias(it.analise.iso) < 0) out.push({ tom: 'atraso', tipo: 'atrasado', txt: 'Parecer atrasado: a análise foi há ' + (-dias(it.analise.iso)) + ' dias' });
    }
    if (it.devolucao && it.devolucao.solicitada && !it.devolucao.devolvida) out.push({ tom: 'alerta', tipo: 'devolver', txt: 'Devolver a amostra (pedida em ' + fmt(it.devolucao.solicitada) + ')' });
    return out;
  }

  /* ── números do painel ── */
  function numeros(itens) {
    const n = {
      total: itens.length, etapas: { amostra: 0, analise: 0, parecer: 0, encerrado: 0 },
      res: { fav: 0, desf: 0, descl: 0, aguard: 0, sem: 0 }, motivos: {}, lic: { final: 0, fracas: 0, sem: 0 },
      amostra: { total: 0, entregue: 0, nao_entregue: 0, desclassificar: 0, pedida: 0 },
      devol: { devolvida: 0, pendente: 0, sem: 0 },
      atrasos: { prazo: 0, atrasado: 0, semdata: 0, devolver: 0 },
      semParecerista: 0, pregoes: 0, contratos: [], clinicas: [], pareceristas: [], empresas: [],
      proximas: [], atrasadas: [], tempos: [], fracassadosPorClinica: [], analisePorClinica: [],
    };
    const pregoes = new Set(), contratos = new Map(), clinicas = new Map(), pessoas = new Map(), empresas = new Map();
    const fracas = new Map(), analiseCli = new Map();
    function conta(mapa, nome, r) {
      const x = mapa.get(nome) || { nome: nome, total: 0, fav: 0, desf: 0, descl: 0, aguard: 0, sem: 0, final: 0, fracas: 0 };
      x.total++; x[r]++;
      mapa.set(nome, x);
      return x;
    }
    for (const it of itens) {
      const e = etapa(it);
      n.etapas[e]++;
      pregoes.add(chave(it.pe || it.nup));
      const r = it.res || 'sem';
      n.res[r]++;
      if (it.res === 'descl') n.motivos[it.motivo || 'Outro motivo'] = (n.motivos[it.motivo || 'Outro motivo'] || 0) + 1;
      if (it.lic) n.lic[it.lic]++; else n.lic.sem++;
      if (it.contrato) {
        const c = contratos.get(it.contrato) || { num: it.contrato, itens: 0, empresas: [], pe: it.pe, nup: it.nup };
        c.itens++;
        if (c.empresas.indexOf(it.empresa) < 0) c.empresas.push(it.empresa);
        contratos.set(it.contrato, c);
      }
      if (it.amostra) {
        n.amostra.total++; n.amostra[it.amostra.status]++;
        if (it.amostra.solicitada && it.amostra.analise) n.tempos.push({ it: it, dias: dias(it.amostra.analise, it.amostra.solicitada) });
      }
      if (it.devolucao && it.devolucao.devolvida) n.devol.devolvida++;
      else if (it.devolucao && it.devolucao.solicitada) n.devol.pendente++;
      else n.devol.sem++;
      for (const a of avisos(it)) n.atrasos[a.tipo]++;
      const cli = conta(clinicas, it.clinica, r);
      if (it.lic) cli[it.lic]++;
      if ((it.res === 'fav' || it.res === 'desf' || it.res === 'descl') && it.pareceristas.length === 0) n.semParecerista++;
      for (const p of it.pareceristas) conta(pessoas, p, r);
      conta(empresas, it.empresa, r);
      if (it.lic === 'fracas') fracas.set(it.clinica, (fracas.get(it.clinica) || 0) + 1);
      if (e === 'analise') analiseCli.set(it.clinica, (analiseCli.get(it.clinica) || 0) + 1);
      if (e === 'analise' && it.analise && it.analise.iso) {
        if (dias(it.analise.iso) >= 0) n.proximas.push(it); else n.atrasadas.push(it);
      }
    }
    const porTotal = function (a, b) { return b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'); };
    n.pregoes = pregoes.size;
    n.contratos = Array.from(contratos.values()).sort(function (a, b) { return b.itens - a.itens; });
    n.clinicas = Array.from(clinicas.values()).sort(porTotal);
    n.pareceristas = Array.from(pessoas.values()).sort(porTotal);
    n.empresas = Array.from(empresas.values()).sort(porTotal);
    n.fracassadosPorClinica = Array.from(fracas.entries()).map(function (x) { return { nome: x[0], total: x[1] }; }).sort(porTotal);
    n.analisePorClinica = Array.from(analiseCli.entries()).map(function (x) { return { nome: x[0], total: x[1] }; }).sort(porTotal);
    const hh = function (h) { const m = String(h || '').match(/^(\d+)/); return m ? m[1].padStart(2, '0') + String(h).slice(m[1].length) : String(h || ''); };
    const ord = function (a, b) { return a.analise.iso.localeCompare(b.analise.iso) || hh(a.analise.hora).localeCompare(hh(b.analise.hora)); };
    n.proximas.sort(ord);
    n.atrasadas.sort(ord);
    const analisadas = n.res.fav + n.res.desf;
    n.analisadas = analisadas;
    n.aprovacao = analisadas ? n.res.fav / analisadas : null;
    n.tempoMedio = n.tempos.length ? n.tempos.reduce(function (s, x) { return s + x.dias; }, 0) / n.tempos.length : null;
    n.emAndamento = n.total - n.etapas.encerrado;
    return n;
  }

  g.CPN = {
    HOJE_ISO: HOJE_ISO, hojeLocal: hojeLocal, ETAPAS: ETAPAS, RES: RES, MOTIVOS: MOTIVOS, NOME_CAMPO: NOME_CAMPO,
    semAcento: semAcento, chave: chave, limpa: limpa, titulo: titulo, dias: dias, somaDias: somaDias, fmt: fmt, serialParaISO: serialParaISO,
    fmtCurta: fmtCurta, fmtLonga: fmtLonga, quando: quando, diaSemana: diaSemana, SEMANA: SEMANA,
    normPE: normPE, normItem: normItem, normEmpresa: normEmpresa, normClinica: normClinica, nomePessoa: nomePessoa,
    materialCurto: materialCurto, chaveEmpresa: chaveEmpresa, mapearCabecalho: mapearCabecalho,
    montarItens: montarItens, etapa: etapa, avisos: avisos, numeros: numeros,
  };
})(typeof window !== 'undefined' ? window : globalThis);
