/* ==========================================================================
   GUIA DA DUODÉCIMA · Enquadrador de imagem (21/12/2026)

   Antes de salvar uma foto de perfil ou uma capa, a pessoa arrasta, aproxima, afasta e centraliza a
   imagem dentro da moldura. Funciona com mouse (arrastar e rodinha), toque (arrastar e pinça) e teclado
   (setas movem, + e − aproximam, Enter usa, Esc cancela).

   GUIA_ENQUADRADOR.abrir(arquivo, opções) → Promise<{ blob, largura, altura } | null>
     opções: { titulo, proporcao (largura ÷ altura; 1 = quadrado, 3 = capa), redondo (moldura em círculo),
               saida (largura final em px), limite (bytes; padrão 300 KB) }
     null = a pessoa cancelou. O resultado já sai recortado e comprimido (WebP, ou JPEG se o navegador não
     gerar WebP).

   Usado pela Acta Diurna (foto de perfil e capa), pela Ficha (retrato, capa e itens do Arsenal) e pelo iMessage (foto de perfil e do grupo), desde 21/12/2026.
   ========================================================================== */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ZOOM_MAX = 4;

  // Desenha a imagem num canvas de prévia (lado maior até 2400 px): é dele que sai o recorte.
  async function prepararFonte(arquivo) {
    const GI = window.GUIA_IMAGEM;
    if (!GI) throw new Error('O leitor de imagens do Guia ainda não carregou. Tente de novo.');
    const img = await GI.abrir(arquivo);
    const W = GI.largura(img), H = GI.altura(img);
    const k = Math.min(1, 2400 / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    img.close?.();
    return c;
  }

  async function comprimir(tela, limite) {
    const gerar = (tipo, q) => new Promise(ok => tela.toBlob(ok, tipo, q));
    let b = await gerar('image/webp', .86);
    if (!b || b.type !== 'image/webp') b = await gerar('image/jpeg', .86);
    for (let q = .76; b && b.size > limite && q > .3; q -= .08) b = await gerar(b.type, q);
    return b && b.size <= limite ? b : null;
  }

  function abrir(arquivo, o = {}) {
    const proporcao = Number(o.proporcao) > 0 ? Number(o.proporcao) : 1;
    const saida = Math.max(64, Math.round(o.saida || (proporcao >= 2 ? 1500 : 480)));
    const limite = (o.limite || 300 * 1024) - 4096;
    return new Promise(resolver => {
      const voltar = document.activeElement;
      const tela = document.createElement('div');
      tela.className = 'enq';
      tela.setAttribute('role', 'dialog');
      tela.setAttribute('aria-modal', 'true');
      tela.setAttribute('aria-label', o.titulo || 'Enquadrar imagem');
      tela.innerHTML = `
        <div class="enq-caixa">
          <header class="enq-topo"><b>${esc(o.titulo || 'Enquadrar imagem')}</b><small>Arraste para posicionar. Use a rodinha, a pinça ou o controle para aproximar.</small></header>
          <div class="enq-palco${o.redondo ? ' is-redondo' : ''}" style="aspect-ratio:${proporcao};width:min(100%, ${o.redondo ? '360px, ' : ''}calc(56dvh * ${proporcao}))" tabindex="0" aria-label="Moldura: arraste a imagem ou use as setas">
            <div class="enq-carregando"><span class="on-spin" aria-hidden="true"></span> Abrindo a imagem…</div>
          </div>
          <div class="enq-controles">
            <button type="button" class="enq-btn" data-enq="menos" aria-label="Afastar">−</button>
            <input type="range" class="enq-zoom" min="1" max="${ZOOM_MAX}" step="0.01" value="1" aria-label="Zoom">
            <button type="button" class="enq-btn" data-enq="mais" aria-label="Aproximar">+</button>
            <button type="button" class="os-btn os-btn--ghost enq-centro" data-enq="centro">Centralizar</button>
          </div>
          <footer class="enq-acoes">
            <button type="button" class="os-btn os-btn--ghost" data-enq="cancelar">Cancelar</button>
            <button type="button" class="os-btn os-btn--primary" data-enq="usar" disabled>Usar foto</button>
          </footer>
        </div>`;
      document.body.append(tela);
      const palco = tela.querySelector('.enq-palco');
      const zoomEl = tela.querySelector('.enq-zoom');
      const usarEl = tela.querySelector('[data-enq="usar"]');
      let fonte = null, cv = null;
      const E = { zoom: 1, x: 0, y: 0 };   // x, y = canto da imagem dentro da moldura, em px da tela

      const medida = () => ({ fw: palco.clientWidth, fh: palco.clientHeight });
      const base = () => { const { fw, fh } = medida(); return Math.max(fw / fonte.width, fh / fonte.height); };
      const escala = () => base() * E.zoom;
      function prender() {
        const { fw, fh } = medida(), s = escala();
        const dw = fonte.width * s, dh = fonte.height * s;
        E.x = Math.min(0, Math.max(fw - dw, E.x));
        E.y = Math.min(0, Math.max(fh - dh, E.y));
      }
      function desenhar() {
        if (!cv) return;
        prender();
        const s = escala();
        cv.style.width = `${fonte.width * s}px`;
        cv.style.height = `${fonte.height * s}px`;
        cv.style.transform = `translate(${E.x}px, ${E.y}px)`;
        zoomEl.value = String(E.zoom);
      }
      function centralizar() {
        const { fw, fh } = medida(), s = escala();
        E.x = (fw - fonte.width * s) / 2; E.y = (fh - fonte.height * s) / 2;
        desenhar();
      }
      // Muda o zoom mantendo parado o ponto (px, py) da moldura.
      function zoomEm(z, px, py) {
        const { fw, fh } = medida();
        if (px == null) { px = fw / 2; py = fh / 2; }
        const s0 = escala();
        const ix = (px - E.x) / s0, iy = (py - E.y) / s0;
        E.zoom = Math.min(ZOOM_MAX, Math.max(1, z));
        const s1 = escala();
        E.x = px - ix * s1; E.y = py - iy * s1;
        desenhar();
      }

      function fechar(res) {
        removeEventListener('resize', aoRedimensionar);
        document.removeEventListener('keydown', tecla, true);
        tela.classList.add('is-saindo');
        setTimeout(() => tela.remove(), 160);
        voltar?.focus?.({ preventScroll: true });
        resolver(res);
      }
      async function usar() {
        if (!fonte) return;
        usarEl.disabled = true; usarEl.textContent = 'Preparando…';
        const s = escala(), { fw, fh } = medida();
        // A moldura tem sempre a proporção pedida; sh sai de sw para o recorte nunca esticar a foto.
        const sx = -E.x / s, sy = -E.y / s, sw = fw / s, sh = Math.min(fh / s, sw / proporcao);
        let w = Math.min(saida, Math.round(sw)), h = Math.round(w / proporcao);
        let blob = null;
        for (let t = 0; t < 5 && !blob; t++) {
          const out = document.createElement('canvas');
          out.width = Math.max(1, w); out.height = Math.max(1, h);
          const g = out.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(fonte, sx, sy, sw, sh, 0, 0, out.width, out.height);
          blob = await comprimir(out, limite);
          if (!blob) { w = Math.round(w * .8); h = Math.round(w / proporcao); }
        }
        if (!blob) { usarEl.disabled = false; usarEl.textContent = 'Usar foto'; window.PRINCIPIA?.api?.toast?.('Não consegui deixar esta imagem leve o bastante. Tente outra.'); return; }
        fechar({ blob, largura: w, altura: h });
      }

      // Arrastar (mouse e toque) e pinça.
      const pontos = new Map();
      let pinca = null;
      palco.addEventListener('pointerdown', e => {
        if (!cv) return;
        try { palco.setPointerCapture(e.pointerId); } catch {}   // sem captura o arraste segue funcionando dentro da moldura
        pontos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pontos.size === 2) {
          const [a, b] = [...pontos.values()];
          pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), z: E.zoom };
        }
        palco.classList.add('is-arrastando');
      });
      palco.addEventListener('pointermove', e => {
        const p = pontos.get(e.pointerId);
        if (!p || !cv) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        pontos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pontos.size >= 2 && pinca) {
          const [a, b] = [...pontos.values()];
          const r = palco.getBoundingClientRect();
          zoomEm(pinca.z * Math.hypot(a.x - b.x, a.y - b.y) / pinca.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        } else {
          E.x += dx; E.y += dy; desenhar();
        }
      });
      const soltar = e => { pontos.delete(e.pointerId); if (pontos.size < 2) pinca = null; if (!pontos.size) palco.classList.remove('is-arrastando'); };
      // iPhone: a pinça na moldura aproxima a foto, nunca a página inteira.
      for (const g of ['gesturestart', 'gesturechange']) palco.addEventListener(g, e => e.preventDefault());
      palco.addEventListener('pointerup', soltar);
      palco.addEventListener('pointercancel', soltar);
      palco.addEventListener('wheel', e => {
        if (!cv) return;
        e.preventDefault();
        const r = palco.getBoundingClientRect();
        zoomEm(E.zoom * Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });
      zoomEl.addEventListener('input', () => cv && zoomEm(Number(zoomEl.value)));

      function tecla(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return fechar(null); }
        // Tab circula só dentro da caixa (não vai parar nas janelas de trás).
        if (e.key === 'Tab') {
          const itens = [...tela.querySelectorAll('button:not(:disabled), input, [tabindex="0"]')];
          const i = itens.indexOf(document.activeElement);
          if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === itens.length - 1)) {
            e.preventDefault(); itens[e.shiftKey ? itens.length - 1 : 0]?.focus();
          }
          return;
        }
        if (!cv) return;
        if (e.key === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); return usar(); }
        if (e.target === zoomEl) return;
        const passo = e.shiftKey ? 40 : 10;
        const mov = { ArrowLeft: [passo, 0], ArrowRight: [-passo, 0], ArrowUp: [0, passo], ArrowDown: [0, -passo] }[e.key];
        if (mov && e.target.closest?.('.enq-palco')) { e.preventDefault(); E.x += mov[0]; E.y += mov[1]; desenhar(); }
        if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomEm(E.zoom * 1.15); }
        if (e.key === '-') { e.preventDefault(); zoomEm(E.zoom / 1.15); }
      }
      document.addEventListener('keydown', tecla, true);
      // Ao redimensionar, mantém o mesmo ponto da imagem no centro.
      let ultimo = null;
      function aoRedimensionar() {
        if (!cv || !ultimo) return;
        const { fw, fh } = medida(), s = escala();
        E.x = fw / 2 - ultimo.cx * s; E.y = fh / 2 - ultimo.cy * s;
        desenhar();
      }
      addEventListener('resize', aoRedimensionar);
      const lembrar = () => { if (cv) { const { fw, fh } = medida(), s = escala(); ultimo = { cx: (fw / 2 - E.x) / s, cy: (fh / 2 - E.y) / s }; } };
      palco.addEventListener('pointerup', lembrar);
      palco.addEventListener('wheel', lembrar, { passive: true });
      zoomEl.addEventListener('change', lembrar);

      tela.addEventListener('click', e => {
        const b = e.target.closest?.('[data-enq]');
        if (!b) { if (e.target === tela) fechar(null); return; }
        const a = b.dataset.enq;
        if (a === 'cancelar') fechar(null);
        else if (a === 'usar') usar();
        else if (a === 'centro' && cv) { E.zoom = 1; centralizar(); lembrar(); }
        else if (a === 'mais' && cv) { zoomEm(E.zoom * 1.2); lembrar(); }
        else if (a === 'menos' && cv) { zoomEm(E.zoom / 1.2); lembrar(); }
      });

      prepararFonte(arquivo).then(c => {
        if (!tela.isConnected) return;
        fonte = c;
        cv = document.createElement('canvas');
        cv.width = c.width; cv.height = c.height;
        cv.getContext('2d').drawImage(c, 0, 0);
        cv.className = 'enq-img';
        palco.replaceChildren(cv);
        const mascara = document.createElement('div');
        mascara.className = 'enq-mascara';
        mascara.setAttribute('aria-hidden', 'true');
        palco.append(mascara);
        requestAnimationFrame(() => { centralizar(); lembrar(); usarEl.disabled = false; palco.focus({ preventScroll: true }); });
      }).catch(err => {
        window.PRINCIPIA?.api?.toast?.(err?.message || 'Não consegui abrir esta imagem. Tente outra (JPG, PNG, WebP ou HEIC).');
        fechar(null);
      });
    });
  }

  window.GUIA_ENQUADRADOR = { abrir };
})();
