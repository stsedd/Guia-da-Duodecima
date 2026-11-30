/* GUIA DA DUODÉCIMA · Cartas de magia
   Um componente só para as magias do catálogo (principia/catalogo-magias.js) e do grimório da ficha:
   - carta(): a carta pequena (moldura na cor da escola, círculo, custo, ação/alcance/duração, V S M);
   - detalhe(): a carta inteira, com os campos em grade e o texto em parágrafos e listas;
   - secaoGuia(): a vitrine da página Magia do Guia (busca, círculos e escolas), com uma carta aberta
     por cima ao tocar. Usa só os dados que já estão no catálogo. */
(() => {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const semAcento = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const semPonto = v => String(v || '').trim().replace(/\.\s*$/, '');
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  // Escolas: cor da moldura e símbolo. As cores seguem os tons de atributo do Guia onde dá.
  const ESCOLAS = {
    abjuracao: { nome: 'Abjuração', cor: '#4da3d9', icone: svg('<path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"/><path d="M9 12l2 2 4-4"/>') },
    adivinhacao: { nome: 'Adivinhação', cor: '#d8aa4d', icone: svg('<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>') },
    conjuracao: { nome: 'Conjuração', cor: '#9d7bd1', icone: svg('<circle cx="12" cy="12" r="8"/><path d="M12 4l2.2 5.8L20 12l-5.8 2.2L12 20l-2.2-5.8L4 12l5.8-2.2z"/>') },
    encantamento: { nome: 'Encantamento', cor: '#d75b9f', icone: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M12 9.5c1.2-1 3-.6 3 1"/>') },
    evocacao: { nome: 'Evocação', cor: '#e2333e', icone: svg('<path d="M12 2.5c1 3.6 5.5 5.6 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.6 1.4-4.3 2.6-5.4.2 1.7 1.1 2.8 2.4 3.2-.2-3.1-.7-5.6.5-8.3z"/><path d="M12 21a2.2 2.2 0 0 1-2.2-2.2c0-1.5 1.3-2.3 2.2-3.6.9 1.3 2.2 2.1 2.2 3.6A2.2 2.2 0 0 1 12 21z"/>') },
    ilusao: { nome: 'Ilusão', cor: '#5fc2b8', icone: svg('<path d="M4 5.5c3.2 1.6 12.8 1.6 16 0V11c0 5-3.6 8.5-8 8.5S4 16 4 11z"/><path d="M8 11.2c.8-.7 1.9-.7 2.6 0M13.4 11.2c.7-.7 1.8-.7 2.6 0M9.5 15c1.5 1 3.5 1 5 0"/>') },
    necromancia: { nome: 'Necromancia', cor: '#7cb36f', icone: svg('<path d="M12 3a7 7 0 0 0-7 7c0 2.5 1.3 4.2 3 5.2V19h8v-3.8c1.7-1 3-2.7 3-5.2a7 7 0 0 0-7-7z"/><circle cx="9.3" cy="10.5" r="1.4"/><circle cx="14.7" cy="10.5" r="1.4"/><path d="M10.5 19v-2M13.5 19v-2"/>') },
    transmutacao: { nome: 'Transmutação', cor: '#d08a4a', icone: svg('<path d="M12 3.5l8 14H4z"/><path d="M7.2 12.4h9.6"/><circle cx="12" cy="13.6" r="2.2"/>') }
  };
  const NEUTRA = { nome: '', cor: '#b8a9a2', icone: svg('<path d="M12 3l2.4 6.1L21 9.7l-5 4.3 1.6 6.5L12 17l-5.6 3.5L8 14 3 9.7l6.6-.6z"/>') };
  const chaveEscola = nome => semAcento(semPonto(nome)).replace(/[^a-z]/g, '');
  const escolaDe = nome => ESCOLAS[chaveEscola(nome)] || NEUTRA;

  const ICO = {
    acao: svg('<path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12z"/>'),
    alcance: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
    duracao: svg('<path d="M7 3h10M7 21h10M8 3c0 4 8 5 8 9s-8 5-8 9M16 3c0 4-8 5-8 9s8 5 8 9"/>'),
    cadeado: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    certo: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>')
  };
  const titulo = n => Number(n) ? `${n}º círculo` : 'Truque';
  const tituloGrupo = n => Number(n) ? `${n}º círculo` : 'Truques';

  // Rótulos curtos para a carta pequena (a carta inteira mostra o texto completo).
  function acaoCurta(v) {
    const t = semPonto(v);
    if (!t) return '';
    if (/^uma a[cç][aã]o para preparar/i.test(t)) return 'Preparar';
    if (/^uma a[cç][aã]o/i.test(t)) return '1 ação';
    if (/^duas a[cç][oõ]es|^turno completo/i.test(t)) return '2 ações';
    if (/^rea[cç][aã]o/i.test(t)) return 'Reação';
    if (/^a[cç][aã]o b[oô]nus/i.test(t)) return 'Ação bônus';
    return numeros(t.split(/[,;(]|\s+ou\s+/i)[0].trim());
  }
  // "Vinte e quatro horas" → "24 horas", "Até dez minutos" → "até 10 min": cabe no rodapé da carta.
  const NUM = [['sessenta', 60], ['trinta', 30], ['vinte e quatro', 24], ['vinte', 20], ['doze', 12], ['dez', 10], ['nove', 9], ['oito', 8], ['sete', 7], ['seis', 6], ['cinco', 5], ['quatro', 4], ['tr[eê]s', 3], ['dois', 2], ['duas', 2], ['um', 1], ['uma', 1]];
  function numeros(t) {
    let s = String(t || '');
    for (const [p, n] of NUM) s = s.replace(new RegExp(`(^|\\s)${p}(?=\\s+(?:minutos?|horas?|dias?|turnos?|rodadas?|semanas?|meses|m[eê]s|anos?|milhas?|a[cç][oõ]es|a[cç][aã]o)\\b)`, 'gi'), `$1${n}`);
    return s.replace(/\bminutos?\b/gi, 'min');
  }
  function alcanceCurto(v) {
    const t = semPonto(v);
    if (!t) return '';
    const antes = numeros(t.split(/,|\s+ou\s+/i)[0].trim());
    if (/^\d/.test(antes)) { const m = t.match(/([\d.,]+)\s*metros?/i); return m ? m[1] + ' m' : antes; }
    return antes;
  }
  // Na carta pequena vale a primeira alternativa ("até 3 turnos; se fora de combate…" → "até 3 turnos").
  const duracaoCurta = v => numeros(semPonto(v)).split(/;|,|\s+ou\s+/i)[0].trim()
    .replace(/\s+(?:fora de|em) combate$/i, '')
    .replace(/^até o in[ií]cio do pr[oó]ximo turno.*/i, 'próx. turno').replace(/^instant[aâ]nea$/i, 'Instant.').replace(/^até /i, 'até ');
  function custoDe(v, circulo) {
    const t = semPonto(v);
    const n = t.match(/^(\d+)/), r = t.match(/ou\s+(\d+)\s+como\s+ritual/i);
    return { n: n ? Number(n[1]) : (Number(circulo) ? null : 0), ritual: r ? Number(r[1]) : null };
  }
  const realcar = t => esc(t).replace(/\b(\d+d\d+(?:\s*\+\s*\d+)?)\b/g, '<b>$1</b>');
  // "· " abre parágrafo, "• " vira item de lista; o resto é parágrafo comum.
  function corpoHtml(body) {
    const linhas = String(body || '').split('\n').map(l => l.trim()).filter(Boolean);
    let out = '', lista = [];
    const fechar = () => { if (lista.length) { out += `<ul>${lista.map(x => `<li>${realcar(x)}</li>`).join('')}</ul>`; lista = []; } };
    for (const l of linhas) {
      if (/^[•\-–]\s/.test(l)) { lista.push(l.replace(/^[•\-–]\s*/, '')); continue; }
      fechar();
      out += `<p>${realcar(l.replace(/^·\s*/, ''))}</p>`;
    }
    fechar();
    return out;
  }
  function resumoDe(body) {
    const primeira = String(body || '').split('\n').map(l => l.trim()).find(Boolean) || '';
    return primeira.replace(/^[·•]\s*/, '');
  }

  // Dados de uma magia do catálogo, já prontos para as duas cartas.
  function dados(m) {
    const f = m.fields || {};
    const escola = escolaDe(f.Escola);
    const acaoTxt = f['Ações'] || f['Tempo de conjuração'] || '';
    const comp = String(f.Componentes || '');
    const custo = custoDe(f['Custo de energia'], m.circle);
    return {
      id: m.id, catalogId: m.id, name: m.name, en: m.en || '', circle: Number(m.circle) || 0,
      escola, escolaNome: escola.nome || semPonto(f.Escola),
      acao: acaoCurta(acaoTxt), alcance: alcanceCurto(f.Alcance), duracao: duracaoCurta(f['Duração']),
      completo: { acao: semPonto(acaoTxt), alcance: semPonto(f.Alcance), duracao: semPonto(f['Duração']) },
      custo: custo.n, custoRitual: custo.ritual, ritual: custo.ritual !== null,
      comps: { v: /verbal/i.test(comp), s: /som[aá]tic/i.test(comp), m: /material/i.test(comp) },
      conc: /^sim/i.test(String(f['Concentração'] || '')),
      resumo: resumoDe(m.body), body: m.body || '',
      campos: Object.entries(f).filter(([k]) => k !== 'Escola')
    };
  }
  // Magia do grimório da ficha: usa o catálogo quando veio dele; senão monta com o que a ficha tem.
  function daFicha(sp, custoFicha) {
    const cat = sp.catalogId && window.CatalogoMagias?.porId?.get(sp.catalogId);
    if (cat) {
      const d = dados(cat);
      return { ...d, id: sp.id, name: sp.name || d.name, circle: Number(sp.circle ?? d.circle) || 0, conc: !!sp.concentration || d.conc, ritual: !!sp.ritual || d.ritual, comps: sp.components || d.comps, custo: custoFicha ?? d.custo };
    }
    const notas = String(sp.notes || '');
    return {
      id: sp.id, catalogId: '', name: sp.name || 'Magia', en: '', sub: sp.source ? 'Origem: ' + sp.source : '', circle: Number(sp.circle) || 0,
      escola: NEUTRA, escolaNome: '',
      acao: '', alcance: '', duracao: '', custo: custoFicha ?? null, custoRitual: null, ritual: !!sp.ritual,
      comps: sp.components || {}, conc: !!sp.concentration,
      resumo: resumoDe(notas), body: notas, campos: []
    };
  }

  /* ---------- Carta pequena ----------
     opcoes: tag ('button' | 'article' | 'div'), attrs (texto já escapado), selo (HTML de um selo extra),
     classe, mini (versão menor, para gavetas). */
  function carta(d, o = {}) {
    const tag = o.tag || 'button';
    const custo = d.custo ? `<span class="mg-custo" title="${d.custo} de Energia${d.custoRitual ? ` (${d.custoRitual} como ritual)` : ''}"><b>${d.custo}</b><small>EN</small></span>` : '';
    const stats = [[ICO.acao, d.acao, 'Ação', d.completo?.acao], [ICO.alcance, d.alcance, 'Alcance', d.completo?.alcance], [ICO.duracao, d.duracao, 'Duração', d.completo?.duracao]].filter(x => x[1]);
    const comps = ['v', 's', 'm'].map(k => `<i class="${d.comps?.[k] ? 'on' : ''}" title="${{ v: 'Verbal', s: 'Somático', m: 'Material' }[k]}">${k.toUpperCase()}</i>`).join('');
    const tags = `${d.conc ? '<em title="Concentração">Conc.</em>' : ''}${d.ritual ? '<em>Ritual</em>' : ''}`;
    const tipo = tag === 'button' ? ' type="button"' : '';
    return `<${tag} class="mg-carta${o.mini ? ' is-mini' : ''}${o.classe ? ' ' + o.classe : ''}"${tipo} style="--mg-cor:${d.escola.cor}"${o.attrs ? ' ' + o.attrs : ''}>
      <span class="mg-carta-in">
        <span class="mg-carta-top"><span class="mg-circ">${titulo(d.circle)}</span>${custo}</span>
        <span class="mg-selo">${d.escola.icone}</span>
        <span class="mg-nome">${tag === 'article' ? `<h3>${esc(d.name)}</h3>` : `<b>${esc(d.name)}</b>`}${d.en ? `<i lang="en">${esc(d.en)}</i>` : d.sub ? `<i>${esc(d.sub)}</i>` : ''}</span>
        ${d.escolaNome ? `<span class="mg-escola">${esc(d.escolaNome)}</span>` : ''}
        ${d.resumo ? `<span class="mg-resumo">${esc(d.resumo)}</span>` : ''}
        <span class="mg-pe">
          ${stats.length ? `<span class="mg-stats">${stats.map(([i, v, r, todo]) => `<span title="${r}: ${esc(todo || v)}">${i}<span>${esc(v)}</span></span>`).join('')}</span>` : ''}
          <span class="mg-linha"><span class="mg-comp">${comps}</span><span class="mg-tags">${tags}</span></span>
        </span>
      </span>
      ${o.selo || ''}
    </${tag}>`;
  }

  /* ---------- Carta inteira ---------- */
  function detalhe(d, o = {}) {
    const custo = d.custo === null || d.custo === undefined ? '' : d.custo === 0 ? 'Sem custo' : `${d.custo} de Energia${d.custoRitual ? ` · ${d.custoRitual} como ritual` : ''}`;
    const campos = d.campos.length
      ? `<dl class="mg-campos">${d.campos.map(([k, v]) => `<div${String(v).length > 60 ? ' class="is-largo"' : ''}><dt>${esc(k)}</dt><dd>${esc(semPonto(v))}</dd></div>`).join('')}</dl>`
      : `<dl class="mg-campos">${[['Componentes', ['v', 's', 'm'].filter(k => d.comps?.[k]).map(k => ({ v: 'Verbal', s: 'Somático', m: 'Material' }[k])).join(', ') || '—'], ['Concentração', d.conc ? 'Sim' : 'Não'], ['Ritual', d.ritual ? 'Pode ser ritual' : 'Não']].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
    return `<article class="mg-det" style="--mg-cor:${d.escola.cor}">
      <header class="mg-det-cab">
        <span class="mg-selo">${d.escola.icone}</span>
        <div class="mg-det-tit">
          <span class="mg-det-kicker">${esc(titulo(d.circle))}${d.escolaNome ? ' · ' + esc(d.escolaNome) : ''}</span>
          <h3>${esc(d.name)}</h3>
          ${d.en ? `<i lang="en">${esc(d.en)}</i>` : d.sub ? `<i>${esc(d.sub)}</i>` : ''}
        </div>
        ${custo ? `<span class="mg-det-custo">${esc(custo)}</span>` : ''}
      </header>
      ${o.acoes ? `<div class="mg-det-acoes">${o.acoes}</div>` : ''}
      ${campos}
      <div class="mg-texto">${corpoHtml(d.body) || '<p class="mg-vazio">Sem descrição.</p>'}</div>
    </article>`;
  }

  /* ---------- Filtros da vitrine (como no 5e.tools: incluir / excluir por opção) ----------
     Cada carta leva em data-f as marcas "faceta:valor" que vêm dos campos do catálogo. */
  const RES = [['for', /forca/], ['des', /destreza/], ['con', /constitui/], ['int', /intelig/], ['fe', /\bfe\b|sabedoria/], ['car', /carisma/]];
  function facetas(m) {
    const f = m.fields || {};
    const t = v => semAcento(semPonto(v));
    const out = new Set([`circ:${Number(m.circle) || 0}`, `escola:${chaveEscola(f.Escola)}`]);
    const ac = t(f['Ações'] || f['Tempo de conjuração']);
    out.add('acao:' + (/^reacao/.test(ac) ? 'reacao' : /preparar/.test(ac) ? 'preparar' : /turno completo|duas acoes/.test(ac) ? '2acoes' : /^uma acao/.test(ac) ? '1acao' : 'longo'));
    for (const p of t(f.Alcance).split(',')[0].split(/\s+ou\s+/)) {
      const a = p.trim();
      out.add('alc:' + (/^pessoal/.test(a) ? 'pessoal' : /^toque/.test(a) ? 'toque' : /^curto/.test(a) ? 'curto' : /^medio/.test(a) ? 'medio' : /^muito longo/.test(a) ? 'muitolongo' : /^longo/.test(a) ? 'longo' : 'outro'));
    }
    const du = t(f['Duração']);
    const dur = [/instant/.test(du) && 'inst', /turno|rodada/.test(du) && 'turnos', /minut/.test(du) && 'min', /hora/.test(du) && 'horas', /\bdias?\b|semana|\bmes(es)?\b|\banos?\b/.test(du) && 'dias'].filter(Boolean);
    if (!dur.length || /ate ser|variavel|especial|permanente/.test(du)) dur.push('especial');
    dur.forEach(x => out.add('dur:' + x));
    if (/^sim/.test(t(f['Concentração']))) out.add('conc:sim');
    if (/ritual/.test(t(f['Custo de energia'])) || /ritual/.test(ac)) out.add('rit:sim');
    const comp = t(f.Componentes);
    if (/verbal/.test(comp)) out.add('comp:v');
    if (/somatic/.test(comp)) out.add('comp:s');
    if (/material/.test(comp)) out.add('comp:m');
    const res = t([f['Resistência'], f['Resistência secundária']].filter(Boolean).join(' '));
    const achadas = RES.filter(([, re]) => re.test(res));
    if (achadas.length) achadas.forEach(([k]) => out.add('res:' + k)); else out.add('res:nenhuma');
    const corpo = semAcento(m.body);
    if (/\d+d\d+[^.;\n]{0,45}\bdano\b|\bde dano\b/.test(corpo)) out.add('tag:dano');
    if (f['Área'] || f['Área máxima']) out.add('tag:area');
    if (/ataque magico/.test(corpo)) out.add('tag:ataque');
    return [...out];
  }
  const FACETAS = [
    ['circ', 'Círculo'],
    ['escola', 'Escola'],
    ['acao', 'Tempo de conjuração', [['1acao', '1 ação'], ['2acoes', '2 ações'], ['reacao', 'Reação'], ['preparar', 'Preparar'], ['longo', 'Mais de um turno']]],
    ['alc', 'Alcance', [['pessoal', 'Pessoal'], ['toque', 'Toque'], ['curto', 'Curto'], ['medio', 'Médio'], ['longo', 'Longo'], ['muitolongo', 'Muito longo'], ['outro', 'Outros']]],
    ['dur', 'Duração', [['inst', 'Instantânea'], ['turnos', 'Em turnos'], ['min', 'Minutos'], ['horas', 'Horas'], ['dias', 'Dias ou mais'], ['especial', 'Especial']]],
    ['comp', 'Componentes', [['v', 'Verbal'], ['s', 'Somático'], ['m', 'Material']]],
    ['res', 'Resistência', [['for', 'Força'], ['des', 'Destreza'], ['con', 'Constituição'], ['int', 'Inteligência'], ['fe', 'Fé'], ['car', 'Carisma'], ['nenhuma', 'Sem resistência']]],
    ['conc', 'Concentração', [['sim', 'Exige concentração']]],
    ['rit', 'Ritual', [['sim', 'Pode ser ritual']]],
    ['tag', 'Efeito', [['dano', 'Causa dano'], ['area', 'Em área'], ['ataque', 'Ataque mágico']]]
  ];
  // Como a etiqueta de uma opção excluída se lê (o padrão é "sem …").
  const EXCLUI = { 'conc:sim': 'Sem concentração', 'rit:sim': 'Não pode ser ritual', 'tag:dano': 'Sem dano', 'tag:area': 'Sem área', 'tag:ataque': 'Sem ataque mágico', 'res:nenhuma': 'Com resistência' };
  const ICO_FILTRO = svg('<path d="M4 5h16M7 12h10M10 19h4"/>');
  const ICO_SETA = svg('<path d="M6 9l6 6 6-6"/>');

  // Círculos recolhidos ficam lembrados neste navegador. Na primeira visita, só os Truques abertos.
  const CHAVE_FECHADOS = 'guia_magias_fechados';
  function lerFechados() {
    try { const v = JSON.parse(localStorage.getItem(CHAVE_FECHADOS) || 'null'); if (Array.isArray(v)) return new Set(v.map(String)); } catch { /* sem armazenamento */ }
    return new Set(['1', '2', '3', '4', '5']);
  }
  let fechados = lerFechados();
  const fechadosNaBusca = new Set(); // com filtro ativo, todo grupo com resultado abre; isto guarda o que a pessoa fechou ali
  const salvarFechados = () => { try { localStorage.setItem(CHAVE_FECHADOS, JSON.stringify([...fechados])); } catch { /* sem armazenamento */ } };

  /* ---------- Página Magia do Guia: vitrine de cartas ---------- */
  function secaoGuia() {
    const C = window.CatalogoMagias;
    if (!C) return '';
    const todas = C.grupos.flat();
    const total = todas.length;
    const marcas = new Map(todas.map(m => [m.id, facetas(m)]));
    const conta = new Map();
    for (const lista of marcas.values()) for (const x of lista) conta.set(x, (conta.get(x) || 0) + 1);
    const escolas = Object.entries(ESCOLAS).filter(([k]) => conta.has('escola:' + k));
    const opcoes = ([k, , ops]) => k === 'circ' ? C.grupos.map((g, i) => [String(i), tituloGrupo(i)])
      : k === 'escola' ? escolas.map(([e, x]) => [e, x.nome, x.cor]) : ops;
    const chips = FACETAS.map(fc => {
      const ops = opcoes(fc).filter(([v]) => conta.get(`${fc[0]}:${v}`));
      if (!ops.length) return '';
      return `<div class="mg-faceta" role="group" aria-label="${fc[1]}"><span class="mg-faceta-nome">${fc[1]}</span><div class="mg-chips">${ops.map(([v, nome, cor]) => `<button type="button" class="mg-chip" data-mg-f="${fc[0]}:${v}" data-estado="" data-nome="${esc(nome)}"${cor ? ` style="--mg-cor:${cor}"` : ''} aria-label="${esc(fc[1])}: ${esc(nome)}">${cor ? '<span class="mg-ponto" aria-hidden="true"></span>' : ''}<i class="mg-i-inc" aria-hidden="true">✓</i><i class="mg-i-exc" aria-hidden="true">−</i>${esc(nome)}<small>${conta.get(`${fc[0]}:${v}`)}</small></button>`).join('')}</div></div>`;
    }).join('');
    const grupos = C.grupos.map((lista, i) => {
      if (!lista.length) return '';
      const custo = dados(lista[0]).custo;
      const fechado = fechados.has(String(i));
      return `<div class="mg-grupo${fechado ? ' is-fechado' : ''}" data-mg-grupo="${i}">
        <button type="button" class="mg-grupo-h" data-mg-alterna aria-expanded="${!fechado}" aria-controls="mg-grade-${i}">
          <span class="mg-grupo-tit">${tituloGrupo(i)}</span>
          <small><span data-mg-gconta>${lista.length} ${lista.length === 1 ? 'magia' : 'magias'}</span>${i ? (custo ? ` · ${custo} EN` : '') : ' · sem custo'}</small>
          <span class="mg-grupo-acao"><span data-mg-grotulo>${fechado ? 'Mostrar' : 'Ocultar'}</span>${ICO_SETA}</span>
        </button>
        <div class="mg-grade" id="mg-grade-${i}">${lista.map(m => {
          const d = dados(m);
          const busca = semAcento([m.name, m.en, d.escolaNome].join(' '));
          return carta(d, { tag: 'article', attrs: `id="magia-${esc(m.id)}" data-mg-id="${esc(m.id)}" data-f="${esc(marcas.get(m.id).join(' '))}" data-mg-busca="${esc(busca)}" tabindex="0" role="button" aria-label="${esc(m.name)}, ${esc(titulo(d.circle))}. Abrir a carta"`, selo: `<span class="mg-oculto" hidden>${esc(m.body)}</span>` });
        }).join('')}</div>
      </div>`;
    }).join('');
    return `<section class="section searchable mg-vitrine" id="magias-disponiveis" data-title="Magias disponíveis">
      <div class="section-head"><div><small>Magia</small><h2>Magias disponíveis</h2></div></div>
      <p class="mg-intro">${total} magias da Duodécima, separadas por círculo. Toque no círculo para mostrar ou ocultar as cartas e numa carta para ler inteira. Em Minhas Fichas, o grimório importa estas mesmas cartas.</p>
      <div class="mg-filtros">
        <div class="mg-barra">
          <label class="mg-busca"><span class="mg-sr">Buscar magia</span><input type="search" data-mg-busca-campo placeholder="Buscar por nome, em português ou inglês" autocomplete="off" spellcheck="false"></label>
          <button type="button" class="mg-btn" data-mg-painel aria-expanded="false" aria-controls="mg-painel">${ICO_FILTRO}Filtros<b class="mg-btn-n" data-mg-nfiltros hidden></b></button>
          <button type="button" class="mg-btn mg-btn--ghost" data-mg-todos>Mostrar todos</button>
        </div>
        <div class="mg-ativos" data-mg-ativos hidden></div>
        <div class="mg-painel" id="mg-painel" data-mg-painel-corpo hidden>
          <p class="mg-dica">Um toque <b>inclui</b>, o segundo <b>exclui</b> e o terceiro limpa. Num mesmo filtro, vale qualquer opção marcada; entre filtros diferentes, valem todos juntos.</p>
          <div class="mg-facetas">${chips}</div>
          <div class="mg-painel-pe"><button type="button" class="mg-btn mg-btn--ghost" data-mg-limpar>Limpar filtros</button><button type="button" class="mg-btn" data-mg-painel>Ver <span data-mg-conta-btn>${total} magias</span></button></div>
        </div>
        <span class="mg-conta" data-mg-conta aria-live="polite">${total} magias</span>
      </div>
      <div class="mg-lista">${grupos}</div>
      <p class="mg-nada" data-mg-nada hidden>Nenhuma magia com esses filtros. <button type="button" class="mg-limpar" data-mg-limpar>Limpar filtros</button></p>
    </section>`;
  }

  /* ---------- Interação da vitrine (delegada: a página é redesenhada pelo motor) ---------- */
  function vitrineDe(el) { return el.closest('.mg-vitrine'); }
  const marcasDe = new WeakMap();
  const tokens = c => { let s = marcasDe.get(c); if (!s) { s = new Set(String(c.dataset.f || '').split(' ')); marcasDe.set(c, s); } return s; };
  const plural = n => `${n} ${n === 1 ? 'magia' : 'magias'}`;
  function filtrar(v) {
    const q = semAcento(v.querySelector('[data-mg-busca-campo]')?.value || '').trim();
    const regras = new Map();
    const marcados = [...v.querySelectorAll('.mg-chip[data-estado="inc"], .mg-chip[data-estado="exc"]')];
    for (const ch of marcados) {
      const k = ch.dataset.mgF.split(':')[0];
      const r = regras.get(k) || { inc: [], exc: [] };
      r[ch.dataset.estado].push(ch.dataset.mgF);
      regras.set(k, r);
    }
    const filtrando = !!q || regras.size > 0;
    if (!filtrando) fechadosNaBusca.clear();
    let n = 0, abertos = 0, visiveis = 0;
    v.querySelectorAll('.mg-grupo').forEach(g => {
      let ng = 0;
      const cartas = g.querySelectorAll('[data-mg-id]');
      cartas.forEach(c => {
        let ok = !q || c.dataset.mgBusca.includes(q);
        if (ok) for (const r of regras.values()) {
          const t = tokens(c);
          if ((r.inc.length && !r.inc.some(x => t.has(x))) || r.exc.some(x => t.has(x))) { ok = false; break; }
        }
        c.hidden = !ok;
        if (ok) ng++;
      });
      g.hidden = !ng;
      n += ng;
      const circ = g.dataset.mgGrupo;
      const fechado = filtrando ? fechadosNaBusca.has(circ) : fechados.has(circ);
      g.classList.toggle('is-fechado', fechado);
      const b = g.querySelector('[data-mg-alterna]');
      b?.setAttribute('aria-expanded', String(!fechado));
      const rot = g.querySelector('[data-mg-grotulo]');
      if (rot) rot.textContent = fechado ? 'Mostrar' : 'Ocultar';
      const gc = g.querySelector('[data-mg-gconta]');
      if (gc) gc.textContent = filtrando && ng !== cartas.length ? `${ng} de ${cartas.length}` : plural(cartas.length);
      if (ng) { visiveis++; if (!fechado) abertos++; }
    });
    v.querySelectorAll('[data-mg-conta]').forEach(x => { x.textContent = plural(n); });
    v.querySelectorAll('[data-mg-conta-btn]').forEach(x => { x.textContent = plural(n); });
    const nada = v.querySelector('[data-mg-nada]');
    if (nada) nada.hidden = n > 0;
    const todos = v.querySelector('[data-mg-todos]');
    if (todos) { todos.textContent = abertos === visiveis && visiveis ? 'Ocultar todos' : 'Mostrar todos'; todos.hidden = !visiveis; }
    // Etiquetas do que está filtrado, com × para tirar cada uma.
    const nf = v.querySelector('[data-mg-nfiltros]');
    if (nf) { nf.textContent = String(marcados.length); nf.hidden = !marcados.length; }
    const ativos = v.querySelector('[data-mg-ativos]');
    if (ativos) {
      ativos.hidden = !marcados.length;
      const rotulo = ch => ch.dataset.estado === 'exc' ? (EXCLUI[ch.dataset.mgF] || `sem ${ch.dataset.nome}`) : ch.dataset.nome;
      ativos.innerHTML = marcados.length ? marcados.map(ch => `<button type="button" class="mg-ativo${ch.dataset.estado === 'exc' ? ' is-exc' : ''}" data-mg-tirar="${esc(ch.dataset.mgF)}"${ch.getAttribute('style') ? ` style="${esc(ch.getAttribute('style'))}"` : ''} aria-label="Tirar o filtro: ${esc(rotulo(ch))}">${esc(rotulo(ch))}<i aria-hidden="true">×</i></button>`).join('') + '<button type="button" class="mg-limpar" data-mg-limpar>Limpar</button>' : '';
    }
  }
  function marcarChip(ch, estado) {
    ch.dataset.estado = estado;
    const base = ch.getAttribute('aria-label').replace(/ \((incluído|excluído)\)$/, '');
    ch.setAttribute('aria-label', estado ? `${base} (${estado === 'inc' ? 'incluído' : 'excluído'})` : base);
  }
  // Ao voltar para a página Magia, o motor põe de novo o HTML montado na abertura: reaplica o que está lembrado.
  const sincronizar = () => document.querySelectorAll('.mg-vitrine:not([data-mg-pronta])').forEach(v => { v.dataset.mgPronta = '1'; fechados = lerFechados(); filtrar(v); });
  new MutationObserver(() => { if (document.querySelector('.mg-vitrine:not([data-mg-pronta])')) sincronizar(); }).observe(document.documentElement, { childList: true, subtree: true });
  let aberta = null;
  function fecharModal() {
    if (!aberta) return;
    const { el, volta } = aberta;
    aberta = null;
    el.remove();
    volta?.focus?.({ preventScroll: true });
  }
  function abrirModal(cartaEl) {
    const C = window.CatalogoMagias;
    const m = C?.porId?.get(cartaEl.dataset.mgId);
    if (!m) return;
    const v = vitrineDe(cartaEl);
    const visiveis = [...v.querySelectorAll('[data-mg-id]')].filter(c => !c.hidden && !c.closest('[hidden]'));
    const i = visiveis.indexOf(cartaEl);
    const volta = aberta?.volta || cartaEl;
    if (aberta) { aberta.el.remove(); aberta = null; }
    const casa = cartaEl.closest('.os-win') || document.body;
    const el = document.createElement('div');
    el.className = 'mg-modal' + (casa === document.body ? ' is-tela' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', m.name);
    el.innerHTML = `<div class="mg-modal-fundo" data-mg-fechar></div>
      <div class="mg-modal-caixa">
        <div class="mg-modal-barra">
          <button type="button" class="mg-modal-btn" data-mg-ir="-1"${i <= 0 ? ' disabled' : ''} aria-label="Magia anterior">‹</button>
          <span>${i + 1} de ${visiveis.length}</span>
          <button type="button" class="mg-modal-btn" data-mg-ir="1"${i >= visiveis.length - 1 ? ' disabled' : ''} aria-label="Próxima magia">›</button>
          <button type="button" class="mg-modal-btn mg-modal-x" data-mg-fechar aria-label="Fechar">×</button>
        </div>
        <div class="mg-modal-corpo content">${detalhe(dados(m))}</div>
      </div>`;
    casa.appendChild(el);
    aberta = { el, volta, lista: visiveis, i };
    el.querySelector('.mg-modal-x')?.focus({ preventScroll: true });
  }
  document.addEventListener('click', e => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (aberta && aberta.el.contains(t)) {
      if (t.closest('[data-mg-fechar]')) { fecharModal(); return; }
      const ir = t.closest('[data-mg-ir]');
      if (ir) { const alvo = aberta.lista[aberta.i + Number(ir.dataset.mgIr)]; if (alvo) abrirModal(alvo); }
      return;
    }
    const v = vitrineDe(t);
    if (!v) return;
    const chip = t.closest('.mg-chip');
    if (chip) { marcarChip(chip, { '': 'inc', inc: 'exc', exc: '' }[chip.dataset.estado || '']); filtrar(v); return; }
    const tirar = t.closest('[data-mg-tirar]');
    if (tirar) { const ch = v.querySelector(`.mg-chip[data-mg-f="${CSS.escape(tirar.dataset.mgTirar)}"]`); if (ch) marcarChip(ch, ''); filtrar(v); return; }
    if (t.closest('[data-mg-limpar]')) {
      v.querySelectorAll('.mg-chip[data-estado="inc"], .mg-chip[data-estado="exc"]').forEach(ch => marcarChip(ch, ''));
      const campo = v.querySelector('[data-mg-busca-campo]');
      if (campo) campo.value = '';
      filtrar(v);
      return;
    }
    if (t.closest('[data-mg-painel]')) {
      const corpo = v.querySelector('[data-mg-painel-corpo]');
      const abrir = corpo.hidden;
      corpo.hidden = !abrir;
      v.querySelectorAll('.mg-barra [data-mg-painel]').forEach(b => b.setAttribute('aria-expanded', String(abrir)));
      if (!abrir) v.querySelector('.mg-barra [data-mg-painel]')?.focus({ preventScroll: true });
      return;
    }
    const filtrando = () => !!v.querySelector('[data-mg-busca-campo]')?.value.trim() || !!v.querySelector('.mg-chip[data-estado="inc"], .mg-chip[data-estado="exc"]');
    const alterna = t.closest('[data-mg-alterna]');
    if (alterna) {
      const circ = alterna.closest('.mg-grupo').dataset.mgGrupo;
      const conjunto = filtrando() ? fechadosNaBusca : fechados;
      if (conjunto.has(circ)) conjunto.delete(circ); else conjunto.add(circ);
      if (conjunto === fechados) salvarFechados();
      filtrar(v);
      return;
    }
    if (t.closest('[data-mg-todos]')) {
      const grupos = [...v.querySelectorAll('.mg-grupo:not([hidden])')];
      const fechar = grupos.every(g => !g.classList.contains('is-fechado'));
      const conjunto = filtrando() ? fechadosNaBusca : fechados;
      grupos.forEach(g => { if (fechar) conjunto.add(g.dataset.mgGrupo); else conjunto.delete(g.dataset.mgGrupo); });
      if (conjunto === fechados) salvarFechados();
      filtrar(v);
      return;
    }
    const c = t.closest('[data-mg-id]');
    if (c) abrirModal(c);
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t instanceof Element && t.matches('[data-mg-busca-campo]') && vitrineDe(t)) filtrar(vitrineDe(t));
  });
  document.addEventListener('keydown', e => {
    if (aberta) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharModal(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const alvo = aberta.lista[aberta.i + (e.key === 'ArrowRight' ? 1 : -1)];
        if (alvo) { e.preventDefault(); abrirModal(alvo); }
      }
      return;
    }
    const t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t instanceof Element && t.matches('.mg-vitrine [data-mg-id]')) { e.preventDefault(); abrirModal(t); }
  }, true);
  // Trocar de página com uma carta aberta fecha a carta. O Guia também reescreve o endereço ao rolar
  // (marca a seção atual), então só conta quando a página muda ou a vitrine sai da tela.
  const paginaDe = url => (String(url || location.hash).match(/#page:([^:&]+)/) || [])[1] || '';
  window.addEventListener('principia:route', e => {
    if (!aberta) return;
    const vit = aberta.lista[0]?.closest('.mg-vitrine');
    if (!vit?.isConnected || (paginaDe(e.detail?.url) && paginaDe(e.detail?.url) !== 'magia')) fecharModal();
  });

  window.CartasMagia = { ESCOLAS, NEUTRA, escolaDe, chaveEscola, dados, daFicha, carta, detalhe, secaoGuia, titulo, tituloGrupo, semAcento, icone: ICO };
})();
