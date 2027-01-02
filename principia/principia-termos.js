/* GUIA DA DUODÉCIMA · Termos clicáveis
   Condições (Cego, Agarrado…) e termos de regra (Concentração, Vantagem, Descanso…) viram botões
   discretos no texto do Guia e da ficha. Tocar abre um balão com o começo da regra, tirado do próprio
   Guia (nada é escrito aqui), e "Abrir no Guia". Cada termo é marcado uma vez por parágrafo, e nunca
   dentro da própria definição, de títulos, botões, links ou campos. */
(() => {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Termos de regra → seção do Guia que os define.
  const REGRAS = [
    ['concentracao', 'Concentração', 'magia', 'concentracao', 'concentra[çc][ãa]o'],
    ['ritual', 'Ritual', 'magia', 'rituais', 'rituais|ritual'],
    ['ataque-magico', 'Ataque mágico', 'magia', 'combate-magico', 'ataques? m[áa]gicos?'],
    ['truque', 'Truques', 'magia', 'cantrips', 'truques?'],
    ['circulo-superior', 'Círculo superior', 'magia', 'circulo-superior', 'c[íi]rculos? superior(?:es)?'],
    ['sacrificio', 'Sacrifício de atributos', 'magia', 'sacrificio', 'sacrif[íi]cios? de atributos?'],
    ['vantagem', 'Vantagem e desvantagem', 'personagem', 'd20', 'desvantagem|vantagem'],
    ['descanso', 'Descanso', 'personagem', 'descanso', 'descansos? (?:curtos?|longos?)'],
    ['resistencia', 'Testes de resistência', 'combate', 'rolagens', 'testes? de resist[êe]ncia|resist[êe]ncia de (?:For[çc]a|Destreza|Constitui[çc][ãa]o|Intelig[êe]ncia|F[ée]|Carisma)'],
    ['morte', 'Testes contra a morte', 'combate', 'morte', 'testes? contra a morte'],
    ['proficiencia', 'Proficiência e expertise', 'personagem', 'prof', 'profici[êe]ncia|expertise']
  ];

  /* ---------- Glossário (montado do conteúdo do Guia quando ele existe) ---------- */
  let glossario = null, regex = null;
  function frag(html) { const d = (window.__duoInerte || document).createElement('div'); d.innerHTML = html || ''; return d; }
  function trechoDe(el, max = 520) {
    if (!el) return '';
    const partes = [];
    let n = 0;
    for (const p of el.querySelectorAll(':scope p, :scope li, :scope > div:not(.section-head)')) {
      if (p.closest('.section-head, summary, .copy-anchor-btn')) continue;
      const t = p.textContent.replace(/\s+/g, ' ').trim();
      if (!t || partes.includes(t)) continue;
      partes.push(t);
      n += t.length;
      if (n >= max) break;
    }
    let s = partes.join('\n');
    if (s.length > max + 120) s = s.slice(0, max).replace(/\s+\S*$/, '') + '…';
    return s;
  }
  function montar() {
    const G = window.GUIA_CONTENT;
    if (!G?.combate?.html) return false;
    glossario = new Map();
    const comb = frag(G.combate.html);
    const formas = [];
    for (const d of comb.querySelectorAll('#condicoes details[id^="cond-"]')) {
      const nome = d.querySelector('summary')?.textContent.replace(/\s+/g, ' ').trim();
      if (!nome) continue;
      const clone = d.cloneNode(true);
      clone.querySelector('summary')?.remove();
      const texto = clone.textContent.replace(/\s+/g, ' ').trim();
      glossario.set(d.id, { id: d.id, titulo: nome, tipo: 'Condição', texto: texto.length > 620 ? texto.slice(0, 600).replace(/\s+\S*$/, '') + '…' : texto, pagina: 'combate', ancora: d.id });
      // Masculino/feminino e plural: Agarrado, Agarrada, Agarrados, Agarradas.
      const base = nome.normalize('NFC');
      const variantes = /o$/i.test(base) ? `${base.slice(0, -1)}(?:o|a|os|as)` : /el$/i.test(base) ? `${base}|${base.slice(0, -2)}eis` : base;
      formas.push([d.id, variantes]);
    }
    const paginas = {};
    for (const [id, titulo, pagina, ancora, padrao] of REGRAS) {
      const f = paginas[pagina] || (paginas[pagina] = frag(G[pagina]?.html));
      const sec = f.querySelector(`#${CSS.escape(ancora)}`);
      if (!sec) continue;
      glossario.set(id, { id, titulo, tipo: 'Regra', texto: trechoDe(sec), pagina, ancora });
      formas.push([id, padrao]);
    }
    // Nomes mais longos primeiro (para "descanso curto" ganhar de "descanso").
    formas.sort((a, b) => b[1].length - a[1].length);
    regex = new RegExp(`(?<![\\p{L}\\p{N}])(?:${formas.map(([id, p]) => `(?<${id.replace(/[^a-z0-9]/g, '_')}>${p})`).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    regex.ids = formas.map(([id]) => id);
    return true;
  }

  /* ---------- Marcar o texto ---------- */
  const PULAR = 'a, button, summary, h1, h2, h3, h4, h5, input, textarea, select, code, label, [role="button"], .tm-termo, .tm-balao, .mg-carta, .fg-card, .fg-icard, #condicoes, .section-head, [contenteditable="true"], .im-bolha';
  const BLOCO = 'p, li, dd, td, small, span, div';
  function idDoGrupo(m) {
    for (const [k, v] of Object.entries(m.groups || {})) if (v !== undefined) return regex.ids.find(id => id.replace(/[^a-z0-9]/g, '_') === k);
    return null;
  }
  function marcar(raiz) {
    if (!raiz || (!glossario && !montar())) return;
    const andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (!n.nodeValue || n.nodeValue.length < 3) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (!p || p.closest(PULAR)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nos = [];
    for (let n = andar.nextNode(); n; n = andar.nextNode()) nos.push(n);
    const usadosPorBloco = new WeakMap();
    for (const no of nos) {
      const bloco = no.parentElement.closest(BLOCO) || no.parentElement;
      // Dentro da própria definição o termo não vira link.
      const dono = no.parentElement.closest('[id]');
      const usados = usadosPorBloco.get(bloco) || new Set();
      usadosPorBloco.set(bloco, usados);
      const txt = no.nodeValue;
      regex.lastIndex = 0;
      let m, ultimo = 0, partes = null;
      while ((m = regex.exec(txt))) {
        const id = idDoGrupo(m);
        const g = id && glossario.get(id);
        if (!g || usados.has(id) || (dono && (dono.id === g.ancora || dono.closest(`#${CSS.escape(g.ancora)}`)))) continue;
        usados.add(id);
        (partes ||= []).push(document.createTextNode(txt.slice(ultimo, m.index)));
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tm-termo';
        b.dataset.termo = id;
        b.textContent = m[0];
        b.setAttribute('aria-label', `${m[0]}: ver a regra`);
        partes.push(b);
        ultimo = m.index + m[0].length;
      }
      if (!partes) continue;
      partes.push(document.createTextNode(txt.slice(ultimo)));
      no.replaceWith(...partes);
    }
  }

  /* ---------- Balão ---------- */
  let balao = null;
  function fechar() { if (balao) { balao.el.remove(); balao.volta?.focus?.({ preventScroll: true }); balao = null; } }
  function abrir(botao) {
    const g = glossario?.get(botao.dataset.termo);
    if (!g) return;
    fechar();
    const casa = botao.closest('.os-win') || document.body;
    const el = document.createElement('div');
    el.className = 'tm-balao';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', g.titulo);
    el.innerHTML = `<div class="tm-balao-cab"><span class="tm-balao-tipo">${esc(g.tipo)}</span><b>${esc(g.titulo)}</b><button type="button" class="tm-balao-x" data-tm-fechar aria-label="Fechar">×</button></div>
      <div class="tm-balao-texto">${g.texto.split('\n').map(t => `<p>${esc(t)}</p>`).join('') || '<p>Veja a regra no Guia.</p>'}</div>
      <div class="tm-balao-pe"><button type="button" class="tm-balao-ir" data-tm-ir>Abrir no Guia ›</button></div>`;
    casa.appendChild(el);
    // Posição: embaixo do termo (ou em cima, se não couber), dentro da janela.
    const r = botao.getBoundingClientRect(), c = casa.getBoundingClientRect(), b = el.getBoundingClientRect();
    const larg = Math.min(b.width, c.width - 16);
    let x = Math.min(Math.max(r.left - c.left + r.width / 2 - larg / 2, 8), c.width - larg - 8);
    let y = r.bottom - c.top + 8;
    if (y + b.height > c.height - 8 && r.top - c.top - b.height - 8 > 8) y = r.top - c.top - b.height - 8;
    el.style.left = x + 'px';
    el.style.top = Math.max(8, Math.min(y, c.height - b.height - 8)) + 'px';
    if (casa === document.body) el.classList.add('is-tela');
    balao = { el, volta: botao, g };
    el.querySelector('[data-tm-ir]')?.focus({ preventScroll: true });
  }
  function irParaGuia() {
    const g = balao?.g;
    if (!g) return;
    const dentroDaFicha = balao.volta?.closest('.os-ficha');
    fechar();
    const A = window.PRINCIPIA?.api;
    if (dentroDaFicha && window.FichaGuia?.abrirRegra) window.FichaGuia.abrirRegra(g.pagina, g.ancora);
    else if (A?.openPage) A.openPage(g.pagina, g.ancora);
    else location.hash = `#page:${g.pagina}:${g.ancora}`;
  }
  document.addEventListener('click', e => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (balao && balao.el.contains(t)) {
      if (t.closest('[data-tm-fechar]')) fechar();
      else if (t.closest('[data-tm-ir]')) irParaGuia();
      return;
    }
    const termo = t.closest('.tm-termo');
    if (termo) { e.preventDefault(); e.stopPropagation(); if (balao?.volta === termo) fechar(); else abrir(termo); return; }
    if (balao) fechar();
  }, true);
  document.addEventListener('keydown', e => { if (balao && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); } }, true);
  document.addEventListener('scroll', e => { if (balao && !balao.el.contains(e.target)) fechar(); }, true);

  /* ---------- Onde marcar: páginas do Guia, carta de magia aberta e gavetas/abas da ficha ---------- */
  const RAIZES = '.os-reader #content, .mg-modal .mg-texto, .os-ficha .fg-drawer-body, .os-ficha .fg-pane';
  // Cada filho direto da raiz é marcado uma vez (data-tm-ok); quando o Guia ou a ficha redesenham,
  // os filhos novos chegam sem a marca e entram na fila. Em lotes, para páginas grandes não travarem.
  let fila = 0;
  const pendentes = [];
  function varrer() {
    fila = 0;
    if (!glossario && !montar()) { fila = setTimeout(varrer, 1500); return; }
    for (const r of document.querySelectorAll(RAIZES)) {
      const filhos = r.children.length ? [...r.children] : [r];
      for (const f of filhos) if (!f.hasAttribute('data-tm-ok') && !pendentes.includes(f)) pendentes.push(f);
    }
    lote();
  }
  function lote() {
    const fim = performance.now() + 12;
    while (pendentes.length && performance.now() < fim) {
      const el = pendentes.shift();
      if (!el.isConnected || el.hasAttribute('data-tm-ok')) continue;
      el.setAttribute('data-tm-ok', '');
      marcar(el);
    }
    if (pendentes.length) setTimeout(lote, 16);
  }
  const agendar = () => { if (!fila) fila = setTimeout(varrer, 120); };
  new MutationObserver(muts => {
    // Ignora o que este módulo mesmo mexeu (botões de termo, texto quebrado e balão).
    if (muts.every(m => [...m.addedNodes].every(n => n.nodeType === 3 || n.classList?.contains('tm-termo') || n.classList?.contains('tm-balao')))) return;
    agendar();
  }).observe(document.documentElement, { childList: true, subtree: true });
  agendar();

  window.TermosGuia = { marcar, glossario: () => glossario || (montar() && glossario), refazer: () => { glossario = null; regex = null; } };
})();
