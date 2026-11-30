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

  /* ---------- Página Magia do Guia: vitrine de cartas ---------- */
  function secaoGuia() {
    const C = window.CatalogoMagias;
    if (!C) return '';
    const total = C.grupos.reduce((t, g) => t + g.length, 0);
    const presentes = new Set(C.grupos.flat().map(m => chaveEscola(m.fields?.Escola)));
    const escolas = Object.entries(ESCOLAS).filter(([k]) => presentes.has(k));
    const grupos = C.grupos.map((lista, i) => lista.length ? `<div class="mg-grupo" data-mg-grupo="${i}">
        <h3 class="mg-grupo-h">${tituloGrupo(i)} <small>${lista.length} ${lista.length === 1 ? 'magia' : 'magias'}${i ? '' : ' · sem custo'}</small></h3>
        <div class="mg-grade">${lista.map(m => {
          const d = dados(m);
          const busca = semAcento([m.name, m.en, d.escolaNome].join(' '));
          return carta(d, { tag: 'article', attrs: `id="magia-${esc(m.id)}" data-mg-id="${esc(m.id)}" data-mg-circ="${d.circle}" data-mg-escola="${chaveEscola(m.fields?.Escola)}" data-mg-busca="${esc(busca)}" tabindex="0" role="button" aria-label="${esc(m.name)}, ${esc(titulo(d.circle))}. Abrir a carta"`, selo: `<span class="mg-oculto" hidden>${esc(m.body)}</span>` });
        }).join('')}</div>
      </div>` : '').join('');
    return `<section class="section searchable mg-vitrine" id="magias-disponiveis" data-title="Magias disponíveis">
      <div class="section-head"><div><small>Magia</small><h2>Magias disponíveis</h2></div></div>
      <p class="mg-intro">${total} magias da Duodécima, separadas por círculo. Toque numa carta para ler inteira; na Minhas Fichas, o grimório importa estas mesmas cartas.</p>
      <div class="mg-filtros">
        <label class="mg-busca"><span class="mg-sr">Buscar magia</span><input type="search" data-mg-busca-campo placeholder="Buscar por nome, em português ou inglês" autocomplete="off" spellcheck="false"></label>
        <div class="mg-pills" role="group" aria-label="Círculo">
          <button type="button" data-mg-circ-filtro="" aria-pressed="true">Todos <small>${total}</small></button>
          ${C.grupos.map((g, i) => g.length ? `<button type="button" data-mg-circ-filtro="${i}" aria-pressed="false">${tituloGrupo(i)} <small>${g.length}</small></button>` : '').join('')}
        </div>
        <div class="mg-pills mg-pills--escolas" role="group" aria-label="Escola">
          <button type="button" data-mg-escola-filtro="" aria-pressed="true">Todas as escolas</button>
          ${escolas.map(([k, e]) => `<button type="button" data-mg-escola-filtro="${k}" aria-pressed="false" style="--mg-cor:${e.cor}"><i aria-hidden="true"></i>${e.nome}</button>`).join('')}
        </div>
        <span class="mg-conta" data-mg-conta aria-live="polite">${total} magias</span>
      </div>
      <div class="mg-lista">${grupos}</div>
      <p class="mg-nada" data-mg-nada hidden>Nenhuma magia com esses filtros.</p>
    </section>`;
  }

  /* ---------- Interação da vitrine (delegada: a página é redesenhada pelo motor) ---------- */
  function vitrineDe(el) { return el.closest('.mg-vitrine'); }
  function filtrar(v) {
    const q = semAcento(v.querySelector('[data-mg-busca-campo]')?.value || '').trim();
    const circ = v.querySelector('[data-mg-circ-filtro][aria-pressed="true"]')?.dataset.mgCircFiltro ?? '';
    const esc_ = v.querySelector('[data-mg-escola-filtro][aria-pressed="true"]')?.dataset.mgEscolaFiltro ?? '';
    let n = 0;
    v.querySelectorAll('.mg-grupo').forEach(g => {
      let ng = 0;
      g.querySelectorAll('[data-mg-id]').forEach(c => {
        const ok = (circ === '' || c.dataset.mgCirc === circ) && (esc_ === '' || c.dataset.mgEscola === esc_) && (!q || c.dataset.mgBusca.includes(q));
        c.hidden = !ok;
        if (ok) ng++;
      });
      g.hidden = !ng;
      n += ng;
    });
    const conta = v.querySelector('[data-mg-conta]');
    if (conta) conta.textContent = `${n} ${n === 1 ? 'magia' : 'magias'}`;
    const nada = v.querySelector('[data-mg-nada]');
    if (nada) nada.hidden = n > 0;
  }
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
    const pill = t.closest('[data-mg-circ-filtro], [data-mg-escola-filtro]');
    if (pill && vitrineDe(pill)) {
      const attr = pill.hasAttribute('data-mg-circ-filtro') ? 'data-mg-circ-filtro' : 'data-mg-escola-filtro';
      pill.parentElement.querySelectorAll(`[${attr}]`).forEach(b => b.setAttribute('aria-pressed', String(b === pill)));
      filtrar(vitrineDe(pill));
      return;
    }
    const c = t.closest('.mg-vitrine [data-mg-id]');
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
