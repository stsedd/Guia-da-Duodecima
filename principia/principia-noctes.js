/* Noctes Romanae (01/01/2027): a biblioteca de pesquisas da comunidade, em janela própria.
   Os textos ficam em noctes-textos.js. Duas telas: o acervo e a leitura de um estudo.
   Link direto: principia.html?abrir=noctes&estudo=<id>. */
(() => {
  'use strict';
  const DADOS = window.NOCTES_ROMANAE, NOME = 'Noctes Romanae';
  const corpo = document.querySelector('#noctesBody');
  if (!DADOS || !corpo) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const puro = h => { const t = document.createElement('template'); t.innerHTML = h; return t.content.textContent.replace(/\s+/g, ' ').trim(); };
  const estudos = DADOS.estudos;
  for (const e of estudos) { e.texto = puro(e.html); e.minutos = Math.max(1, Math.round(e.texto.split(' ').length / 200)); }
  const por = id => estudos.find(e => e.id === id);
  const S = { aberto: null, assunto: '', busca: '', rolagem: 0 };
  let pedido = null;
  // Lido já no carregamento: a abertura por endereço limpa a URL logo depois.
  try { const q = new URLSearchParams(location.search); if (q.get('abrir') === 'noctes') pedido = q.get('estudo'); } catch {}

  const rolo = () => corpo.querySelector('.nx-rolo');
  const fontesHTML = e => (e.fontes || []).map(g => `<div><h3>${esc(g.grupo)}</h3><ul>${g.itens.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a></li>`).join('')}</ul></div>`).join('');
  const credito = e => `<p class="nx-meta">${e.curto ? 'Nota' : 'Pesquisa'} de <b>${esc(e.pesquisa)}</b><br>${esc(e.assunto)}${e.curto ? '' : `, ${e.minutos} min de leitura`}</p>`;
  const abre = (e, tag) => `<${tag}><button type="button" data-nx="abrir" data-id="${esc(e.id)}">${esc(e.titulo)}</button></${tag}>`;

  function entrada(e, destaque) {
    if (e.curto) return `<article class="nx-nota" data-nota="${esc(e.id)}"><div><h3>${esc(e.titulo)}</h3>${credito(e)}</div><div>${e.html}${e.fontes?.length ? `<details><summary>Fontes</summary>${fontesHTML(e)}</details>` : ''}</div></article>`;
    const img = e.imagem ? `<figure><img src="${esc(e.imagem.src)}" alt="${esc(e.imagem.alt || '')}"${e.imagem.foco ? ` style="object-position:${esc(e.imagem.foco)}"` : ''}></figure>` : '';
    if (destaque) return `<article class="nx-destaque${img ? '' : ' sem-imagem'}" data-nx="abrir" data-id="${esc(e.id)}"><div>${abre(e, 'h2')}${e.subtitulo ? `<p class="nx-sub">${esc(e.subtitulo)}</p>` : ''}<p>${esc(e.resumo)}</p>${credito(e)}</div>${img}</article>`;
    return `<article class="nx-item" data-nx="abrir" data-id="${esc(e.id)}">${img}${abre(e, 'h3')}<p>${esc(e.resumo)}</p>${credito(e)}</article>`;
  }
  function lista() {
    const q = norm(S.busca).split(/\s+/).filter(Boolean);
    const achados = estudos.filter(e => (!S.assunto || e.assunto === S.assunto)
      && q.every(t => norm([e.titulo, e.subtitulo, e.pesquisa, e.assunto, e.texto].join(' ')).includes(t)));
    if (!achados.length) return '<p class="nx-vazio">Nenhuma pesquisa encontrada. Tente outra palavra ou outro assunto.</p>';
    // A mais nova abre a página; com busca ou filtro, todas têm o mesmo peso.
    const capa = !S.assunto && !q.length && !achados[0].curto ? achados[0] : null;
    const resto = achados.filter(e => e !== capa);
    return (capa ? entrada(capa, true) : '') + (resto.length ? `<div class="nx-lista">${resto.map(e => entrada(e)).join('')}</div>` : '');
  }

  function acervo() {
    S.aberto = null;
    const usados = DADOS.ASSUNTOS.filter(a => estudos.some(e => e.assunto === a));
    // Com uma pesquisa só, não há o que filtrar.
    const filtros = estudos.length > 1 ? `<div class="nx-filtros"><div role="group" aria-label="Assuntos">${['', ...usados].map(a => `<button type="button" data-nx="assunto" data-v="${esc(a)}" aria-pressed="${S.assunto === a}">${esc(a || 'Tudo')}</button>`).join('')}</div><input type="search" data-nx-busca placeholder="Buscar no acervo" aria-label="Buscar no acervo" value="${esc(S.busca)}" autocomplete="off"></div>` : '<hr class="nx-fio">';
    corpo.innerHTML = `<div class="nx-rolo content nx" tabindex="-1"><div class="nx-capa" aria-hidden="true"><img src="assets/principia/noctes/capa.webp" alt="" decoding="async"></div>
<header class="nx-topo"><h1>${NOME}</h1><p>Estudos, notas e curiosidades sobre a história, a religião e a vida em Roma, escritos por quem vive nela. Uma biblioteca feita aos poucos, pelas mãos dos próprios romanos.</p></header>
${filtros}<div class="nx-acervo" aria-live="polite">${lista()}</div></div>`;
  }

  function leitura(e) {
    S.aberto = e.id;
    const t = document.createElement('template');
    t.innerHTML = e.html;
    const secoes = [...t.content.querySelectorAll('h2')].map((h, i) => { h.id = `nx-${e.id}-${i + 1}`; h.tabIndex = -1; return [h.id, h.textContent]; });
    const nFontes = (e.fontes || []).reduce((n, g) => n + g.itens.length, 0);
    if (nFontes) secoes.push([`nx-${e.id}-fontes`, 'Fontes']);
    const indice = secoes.map(([id, n]) => `<button type="button" data-nx="ir" data-id="${id}">${esc(n)}</button>`).join('');
    corpo.innerHTML = `<nav class="nx-indice" aria-label="Neste estudo"><b>Neste estudo</b>${indice}</nav>
<div class="nx-rolo content nx" tabindex="-1"><header class="nx-art-topo"><button class="nx-volta" type="button" data-nx="acervo">← ${NOME}</button><h1 tabindex="-1">${esc(e.titulo)}</h1>${e.subtitulo ? `<p>${esc(e.subtitulo)}</p>` : ''}</header>
<div class="nx-ficha"><div>Pesquisa de<b>${esc(e.pesquisa)}</b></div><div>Assunto<b>${esc(e.assunto)}</b></div><div>Leitura<b>${e.minutos} ${e.minutos === 1 ? 'minuto' : 'minutos'}</b></div>${nFontes ? `<div>Fontes<b>${nFontes}</b></div>` : ''}<button type="button" data-nx="link">Copiar link</button></div>
<details class="nx-indice-cel"><summary>Neste estudo</summary>${indice}</details>
<article class="nx-texto"></article>
${nFontes ? `<section class="nx-fontes"><h2 id="nx-${e.id}-fontes" tabindex="-1">Fontes</h2><div>${fontesHTML(e)}</div></section>` : ''}</div>`;
    corpo.querySelector('.nx-texto').append(t.content);
    marcar();
    rolo().addEventListener('scroll', marcar, { passive: true });
  }
  function marcar() {
    const r = rolo(), bs = [...corpo.querySelectorAll('.nx-indice button')];
    if (!r || !bs.length) return;
    const topo = r.getBoundingClientRect().top + 120;
    let atual = null;
    for (const b of bs) { const h = document.getElementById(b.dataset.id); if (h && h.getBoundingClientRect().top <= topo) atual = b; }
    if (r.scrollTop + r.clientHeight >= r.scrollHeight - 4) atual = bs[bs.length - 1];
    bs.forEach(b => b === atual ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
  }

  function mostrar(id) {
    const e = por(id);
    if (e && !e.curto) {
      if (!S.aberto && rolo()) S.rolagem = rolo().scrollTop;
      leitura(e);
      rolo().scrollTop = 0;
      corpo.querySelector('.nx-art-topo h1')?.focus({ preventScroll: true });
      return;
    }
    if (e) { S.assunto = S.busca = ''; }
    acervo();
  }
  async function abrir(id) {
    mostrar(id);
    await window.PRINCIPIA?.api?.openUtil('noctes', null);
    irNota(id);
  }
  // Nota curta não tem página: a janela abre no acervo, já na altura dela.
  const irNota = id => corpo.querySelector(`[data-nota="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' });
  const avisar = m => window.PRINCIPIA?.api?.toast?.(m);

  corpo.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-nx]');
    if (!el || ev.target.closest('a')) return;
    const a = el.dataset.nx;
    if (a === 'abrir') mostrar(el.dataset.id);
    else if (a === 'acervo') { const y = S.rolagem; acervo(); rolo().scrollTop = y; rolo().focus({ preventScroll: true }); }
    else if (a === 'assunto') {
      S.assunto = el.dataset.v;
      corpo.querySelectorAll('[data-nx="assunto"]').forEach(b => b.setAttribute('aria-pressed', String(b === el)));
      corpo.querySelector('.nx-acervo').innerHTML = lista();
    } else if (a === 'ir') {
      const h = document.getElementById(el.dataset.id), r = rolo();
      if (!h) return;
      el.closest('details')?.removeAttribute('open');
      r.scrollTo({ top: r.scrollTop + h.getBoundingClientRect().top - r.getBoundingClientRect().top - 24, behavior: window.PRINCIPIA?.api?.reduced?.() ? 'auto' : 'smooth' });
      h.focus({ preventScroll: true });
    } else if (a === 'link') {
      const url = `${location.origin}${location.pathname}?abrir=noctes&estudo=${encodeURIComponent(S.aberto)}`;
      try { await navigator.clipboard.writeText(url); avisar('Link copiado.'); } catch { avisar('Não foi possível copiar o link.'); }
    }
  });
  corpo.addEventListener('input', ev => {
    if (!ev.target.matches('[data-nx-busca]')) return;
    S.busca = ev.target.value;
    corpo.querySelector('.nx-acervo').innerHTML = lista();
  });

  const P = window.PRINCIPIA = window.PRINCIPIA || {};
  P.hooks = P.hooks || {};
  P.hooks.noctes = { open() { if (pedido) { const id = pedido; pedido = null; mostrar(id); setTimeout(() => irNota(id), 500); } else if (!corpo.childElementCount) acervo(); } };
  window.NoctesRomanae = { abrir };
})();
