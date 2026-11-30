/* ==========================================================================
   GUIA DA DUODÉCIMA · Papel de parede (29/11/2026)
   - App "Papel de parede" (ícone na área de trabalho, menu do símbolo e
     botão direito na área de trabalho): escolhe o fundo com prévias grandes.
   - "Sua imagem": o jogador usa uma imagem própria. Ela é reduzida (até
     2560 px) e fica só neste aparelho, no IndexedDB "guia_papel".
   - A escolha fica em localStorage "principia_wall" (o <head> já lê essa chave,
     então o fundo certo aparece antes de tudo carregar).
   ========================================================================== */
(() => {
  'use strict';

  const OPCOES = [
    { id: 'spqr', nome: 'SPQR', nota: 'Colagem da Legião · acompanha a cor do tema' },
    { id: 'lacre', nome: 'Lacre', nota: 'Selo sobre a cor do tema' },
    { id: 'purpura', nome: 'Púrpura', nota: 'Selo sobre púrpura imperial' },
    { id: 'onix', nome: 'Ônix', nota: 'Escuro, com o selo discreto' }
  ];
  const DB = 'guia_papel', LOJA = 'arquivos', CHAVE_IMG = 'propria';
  const MAX_LADO = 2560;

  const html = document.documentElement;
  let urlPropria = null;

  /* ---------------------------------------------------------- IndexedDB */
  function abrirDb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function op(modo, fn) {
    const db = await abrirDb();
    return new Promise((res, rej) => {
      const tx = db.transaction(LOJA, modo);
      const req = fn(tx.objectStore(LOJA));
      tx.oncomplete = () => { db.close(); res(req?.result); };
      tx.onerror = () => { db.close(); rej(tx.error); };
    });
  }
  const lerImagem = () => op('readonly', s => s.get(CHAVE_IMG)).catch(() => null);
  const gravarImagem = blob => op('readwrite', s => s.put(blob, CHAVE_IMG));
  const apagarImagem = () => op('readwrite', s => s.delete(CHAVE_IMG)).catch(() => {});

  function usarBlob(blob) {
    if (urlPropria) URL.revokeObjectURL(urlPropria);
    urlPropria = blob ? URL.createObjectURL(blob) : null;
    if (urlPropria) html.style.setProperty('--wall-propria', `url("${urlPropria}")`);
    else html.style.removeProperty('--wall-propria');
  }

  /* Reduz e recodifica: fotos de celular de 10 MB viram ~300–600 KB. */
  async function preparar(arquivo) {
    const bmp = await createImageBitmap(arquivo);
    const k = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.86));
    return blob || new Promise(r => cv.toBlob(r, 'image/jpeg', 0.88));
  }

  function start() {
    const P = window.PRINCIPIA;
    const A = P && P.api;
    if (!A) return;
    const { esc, svg, store, toast, openUtil, isMobile } = A;
    const raiz = document.getElementById('osPapel');
    const input = document.getElementById('osPapelFile');
    let temPropria = false;

    const atual = () => html.dataset.wall || 'spqr';
    function definir(id) {
      if (id === 'spqr') { delete html.dataset.wall; store.del('principia_wall'); }
      else { html.dataset.wall = id; store.set('principia_wall', id); }
      render();
    }

    function render() {
      if (!raiz) return;
      const a = atual();
      const cartao = o => `<button class="os-papel-op" type="button" data-papel="${o.id}" aria-pressed="${a === o.id}">
          <i class="os-wall-sw os-wall-sw--${o.id}" aria-hidden="true"></i>
          <span>${esc(o.nome)}</span><small>${esc(o.nota)}</small></button>`;
      const propria = temPropria
        ? `<button class="os-papel-op" type="button" data-papel="propria" aria-pressed="${a === 'propria'}">
            <i class="os-wall-sw os-wall-sw--propria" aria-hidden="true"></i>
            <span>Sua imagem</span><small>Guardada só neste aparelho</small></button>`
        : `<button class="os-papel-op" type="button" data-papel-enviar>
            <span class="os-papel-vazio">${svg('imagem')}Usar uma imagem minha<small>${isMobile() ? 'Toque para escolher' : 'Clique ou arraste uma imagem para cá'}</small></span>
            <span>Sua imagem</span><small>JPG, PNG ou WebP · fica só neste aparelho</small></button>`;
      raiz.innerHTML = `
        <p class="os-papel-intro">Escolha o fundo da área de trabalho. A cor do tema fica em Preferências.</p>
        <div class="os-papel-grade" role="group" aria-label="Papel de parede">${OPCOES.map(cartao).join('')}${propria}</div>
        <div class="os-papel-acoes"${temPropria ? '' : ' hidden'}>
          <button class="os-btn" type="button" data-papel-enviar>Trocar minha imagem</button>
          <button class="os-btn" type="button" data-papel-remover>Remover minha imagem</button>
        </div>
        <p class="os-papel-nota">A imagem é reduzida para no máximo ${MAX_LADO} px e não sai do seu aparelho: em outro computador ou celular, escolha de novo.</p>`;
    }

    async function receber(arquivo) {
      if (!arquivo) return;
      if (!/^image\//.test(arquivo.type)) { toast('Escolha um arquivo de imagem (JPG, PNG ou WebP).'); return; }
      if (arquivo.size > 40 * 1024 * 1024) { toast('Imagem grande demais (máximo de 40 MB).'); return; }
      try {
        const blob = await preparar(arquivo);
        await gravarImagem(blob);
        usarBlob(blob);
        temPropria = true;
        definir('propria');
        toast('Papel de parede trocado.');
      } catch (err) {
        console.warn('[Papel de parede]', err);
        toast('Não consegui usar essa imagem. Tente outra.');
      }
    }

    raiz?.addEventListener('click', async e => {
      const b = e.target.closest('[data-papel]');
      if (b) { definir(b.dataset.papel); return; }
      if (e.target.closest('[data-papel-enviar]')) { input.value = ''; input.click(); return; }
      if (e.target.closest('[data-papel-remover]')) {
        await apagarImagem();
        usarBlob(null);
        temPropria = false;
        if (atual() === 'propria') definir('spqr'); else render();
        toast('Imagem removida deste aparelho.');
      }
    });
    input?.addEventListener('change', () => receber(input.files?.[0]));

    /* Arrastar uma imagem para a janela. */
    const win = document.querySelector('[data-win="papel"]');
    win?.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) { e.preventDefault(); raiz.classList.add('is-drop'); } });
    win?.addEventListener('dragleave', e => { if (!win.contains(e.relatedTarget)) raiz.classList.remove('is-drop'); });
    win?.addEventListener('drop', e => { e.preventDefault(); raiz.classList.remove('is-drop'); receber(e.dataTransfer?.files?.[0]); });

    /* Botão direito na área de trabalho (fora de ícones e janelas). */
    const menu = document.createElement('div');
    menu.className = 'os-ctx';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    menu.innerHTML = `
      <button class="os-dd-item" type="button" role="menuitem" data-ctx="papel">${svg('imagem')}Mudar papel de parede…</button>
      <button class="os-dd-item" type="button" role="menuitem" data-ctx="prefs">${svg('gear')}Cor do tema e preferências…</button>`;
    document.body.appendChild(menu);
    const fechar = () => { menu.hidden = true; };
    document.getElementById('osDesktop')?.addEventListener('contextmenu', e => {
      if (isMobile()) return;
      if (e.target.closest('.os-ico, .os-win, .os-bar, .os-dropdown, .os-spot, input, textarea, [contenteditable], a, button, .nt-fixa')) return;
      e.preventDefault();
      menu.hidden = false;
      const r = menu.getBoundingClientRect();
      menu.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px';
      menu.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px';
      menu.querySelector('button')?.focus({ preventScroll: true });
    });
    menu.addEventListener('click', e => {
      const b = e.target.closest('[data-ctx]');
      if (!b) return;
      fechar();
      openUtil(b.dataset.ctx);
    });
    document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target)) fechar(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') fechar(); });
    addEventListener('blur', fechar);
    addEventListener('resize', fechar);

    P.hooks = P.hooks || {};
    P.hooks.papel = { open: render };
    new MutationObserver(() => { if (raiz?.isConnected) render(); }).observe(html, { attributes: true, attributeFilter: ['data-wall'] });

    /* Imagem própria salva: carrega já (o <head> marcou data-wall="propria"). */
    lerImagem().then(blob => {
      temPropria = !!blob;
      if (blob) usarBlob(blob);
      else if (atual() === 'propria') definir('spqr');
      render();
    });
  }

  if (window.PRINCIPIA?.api) start();
  else window.addEventListener('principia:ready', start, { once: true });
})();
