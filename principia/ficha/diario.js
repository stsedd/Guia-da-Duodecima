/* GUIA DA DUODÉCIMA · Ficha · aba Diário (identidade, capa, retrato, história e notas). */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc } = FG;
    const acoes = FG.acoes;
    const S = FG.S;

    FG.abas.diario = {
      render(c) {
        const { s } = c;
        const h = s.history || {};
        const campo = (path, rotulo, valor, extra = '') => `<label class="fg-field"><span>${rotulo}</span><input data-a="campo" data-render data-path="${path}" value="${esc(valor || '')}" ${extra}></label>`;
        const texto = (path, rotulo, valor, ph, linhas = 5) => `<label class="fg-field fg-wide"><span>${rotulo}</span><textarea data-a="campo" data-vivo data-path="${path}" rows="${linhas}" placeholder="${esc(ph)}">${esc(valor || '')}</textarea></label>`;
        return `<div class="fg-cols2">
          <div class="fg-sec">
            <div style="display:flex;flex-direction:column;gap:8px"><span class="fg-kicker">Identidade</span><h2 class="fg-h fg-h--big">Diário</h2></div>
            <div class="fg-form">
              ${campo('name', 'Nome do personagem', s.name, 'maxlength="80"')}
              ${campo('player', 'Jogador(a)', s.player, 'maxlength="60"')}
              <label class="fg-field fg-wide"><span>Frase da capa</span><input data-a="campo" data-render data-path="history.tagline" value="${esc(h.tagline || '')}" maxlength="140" placeholder="Uma linha que apresente o personagem"></label>
              ${campo('history.origin', 'Origem', h.origin, 'placeholder="Cidade, região, contexto…"')}
              ${campo('history.age', 'Idade', h.age)}
              ${campo('history.birth', 'Nascimento', h.birth)}
              ${campo('history.residence', 'Residência', h.residence)}
              ${campo('history.affiliation', 'Afiliação / coorte / grupo', h.affiliation)}
              ${S.M.isMortal() ? '' : campo('divineParentName', 'Progenitor divino (se não for o deus do kit)', s.divineParentName, 'maxlength="80" placeholder="Ex.: Hécate, Brigid, Freya"')}
            </div>
            <div class="fg-sec-head"><b class="fg-label">Capa e retrato</b></div>
            <div class="fg-imgpick">${h.portraitUrl ? `<img src="${FG.src(h.portraitUrl)}" alt="Retrato">` : ''}${h.bannerUrl ? `<img class="fg-banner-prev" src="${FG.src(h.bannerUrl)}" alt="Capa" style="object-position:${Number(h.bannerPositionX ?? 50)}% ${Number(h.bannerPositionY ?? 50)}%">` : ''}<button class="fg-btn fg-btn--sm" type="button" data-a="imagens">Trocar capa e retrato</button></div>
            <p class="fg-muted" style="font-size:12.5px">Também fica no topo da ficha, ao lado de "Tema". Sem capa, a ficha usa a arte do grupo do seu deus.</p>
          </div>
          <div class="fg-sec fg-diary">
            <div class="fg-form">
              ${texto('history.description', 'Descrição', h.description, 'Aparência, personalidade ou apresentação…', 4)}
              ${texto('history.summary', 'Resumo da história', h.summary, 'Lore, passado, acontecimentos importantes…', 7)}
              ${texto('history.goals', 'Objetivos', h.goals, 'Objetivos atuais, promessas, missões pessoais…', 4)}
              ${texto('history.relationships', 'Vínculos e relações', h.relationships, 'Aliados, família, rivalidades, relações importantes…', 4)}
              ${texto('history.milestones', 'Marcos da campanha', h.milestones, 'Missões, títulos, decisões, acontecimentos que você quer lembrar…', 4)}
              ${texto('notes', 'Anotações da mesa', s.notes, 'Tudo o que precisa ficar à mão durante as cenas…', 8)}
            </div>
          </div>
        </div>`;
      }
    };

    acoes['img-historia'] = async el => {
      const f = el.files?.[0];
      if (!f) return;
      const banner = el.dataset.campo === 'bannerUrl';
      try {
        // Enquadrador (21/12/2026): antes de salvar, a pessoa arrasta e aproxima a imagem na moldura.
        // A capa usa a proporção da capa desta janela, então o que se enquadra é o que aparece.
        const GE = window.GUIA_ENQUADRADOR;
        let url;
        if (GE) {
          const capaEl = FG.janelaAtual?.()?.win?.querySelector('.fg-capa');
          const r = capaEl?.getBoundingClientRect?.();
          const prop = banner ? (r && r.width && r.height ? r.width / r.height : 4.5) : 1;
          const saiu = await GE.abrir(f, banner
            ? { titulo: 'Capa da ficha', proporcao: prop, saida: 1800, limite: 600 * 1024 }
            : { titulo: 'Retrato', proporcao: 1, redondo: true, saida: 640, limite: 250 * 1024 });
          el.value = '';
          if (!saiu) return;
          url = await new Promise((ok, erro) => { const lr = new FileReader(); lr.onload = () => ok(lr.result); lr.onerror = () => erro(new Error('Não consegui ler a imagem enquadrada. Tente de novo.')); lr.readAsDataURL(saiu.blob); });
        } else url = await FG.imagem(f, banner ? 1800 : 640, banner ? 900 : 640, 0.84);
        const h = S.M.state.history;
        h[el.dataset.campo] = url;
        if (banner) { h.bannerPositionX = 50; h.bannerPositionY = 50; h.bannerScale = 100; }
        FG.salvar(); FG.render();
      } catch (e) { window.PRINCIPIA.api.toast(e.message || String(e)); }
    };
    acoes['img-historia-tirar'] = el => { S.M.state.history[el.dataset.campo] = ''; FG.salvar(); FG.render(); };

    /* ------------------------------------------------ Capa e retrato (13/12/2026)
       Na primeira página, ao lado de "Tema": um painel com o retrato e a capa.
       A capa se ajusta arrastando a própria prévia (e com o zoom), numa prévia
       do mesmo formato da capa desta janela, então o que se vê é o que fica. */
    const n = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    FG.estiloCapa = h => {
      const x = n(h.bannerPositionX, 50), y = n(h.bannerPositionY, 50), z = Math.max(100, Math.min(300, n(h.bannerScale, 100)));
      return `object-position:${x}% ${y}%;transform-origin:${x}% ${y}%${z !== 100 ? `;transform:scale(${z / 100})` : ''}`;
    };
    FG.gavetas.imagens = ({ s }) => {
      const h = s.history || (s.history = {});
      const ro = S.rec?.temporaria;
      // A prévia copia a proporção da capa desta janela.
      const capaEl = FG.janelaAtual?.()?.win?.querySelector('.fg-capa');
      const r = capaEl?.getBoundingClientRect?.();
      const prop = r && r.width && r.height ? (r.width / r.height).toFixed(3) : '4.5';
      const capa = h.bannerUrl
        ? `<div class="fgc-ed" data-capa-ed style="aspect-ratio:${prop}" title="Arraste para enquadrar"><img src="${FG.src(h.bannerUrl)}" alt="Capa" style="${FG.estiloCapa(h)}" draggable="false"><span class="fgc-dica">Arraste para enquadrar</span></div>`
        : `<div class="fgc-ed is-vazia" style="aspect-ratio:${prop}"><span>Sem capa: a ficha usa a arte do grupo do seu deus.</span></div>`;
      const ret = h.portraitUrl ? `<img src="${FG.src(h.portraitUrl)}" alt="Retrato">` : `<span>${esc((s.name || '?').trim().slice(0, 1).toUpperCase())}</span>`;
      const arq = (campo, rot) => `<label class="fg-btn fg-btn--sm${ro ? ' is-off' : ''}" style="cursor:pointer">${rot}<input type="file" accept="image/*,.heic,.heif" data-a="img-historia" data-campo="${campo}" hidden${ro ? ' disabled' : ''}></label>`;
      return `<div class="fg-drawer-body">
        <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Aparência</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${FG.ICO.close}</button></div>
        <h3>Capa e retrato</h3>
        <section class="fgt-sec"><b class="fg-label">Retrato</b>
          <div class="fgc-ret"><span class="fgc-ret-img">${ret}</span><div class="fg-actions">${arq('portraitUrl', h.portraitUrl ? 'Trocar retrato' : 'Enviar retrato')}${h.portraitUrl && !ro ? '<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="img-historia-tirar" data-campo="portraitUrl">Tirar</button>' : ''}</div></div>
          <p class="fg-muted">Dica: também dá para tocar no retrato da ficha para trocar.</p>
        </section>
        <section class="fgt-sec"><b class="fg-label">Capa</b>
          ${capa}
          ${h.bannerUrl && !ro ? `<div class="fg-form">
            <label class="fg-field fg-wide"><span>Zoom</span><input type="range" min="100" max="300" step="5" data-a="campo" data-tipo="int" data-vivo data-render data-path="history.bannerScale" data-capa-zoom value="${Math.max(100, Math.min(300, n(h.bannerScale, 100)))}"></label>
          </div>
          <input type="hidden" data-a="campo" data-tipo="int" data-render data-path="history.bannerPositionX" data-capa-x value="${n(h.bannerPositionX, 50)}">
          <input type="hidden" data-a="campo" data-tipo="int" data-render data-path="history.bannerPositionY" data-capa-y value="${n(h.bannerPositionY, 50)}">` : ''}
          <div class="fg-actions">${arq('bannerUrl', h.bannerUrl ? 'Trocar capa' : 'Enviar capa')}${h.bannerUrl && !ro ? '<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="capa-centro">Centralizar</button><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="img-historia-tirar" data-campo="bannerUrl">Tirar</button>' : ''}</div>
          <p class="fg-muted">A capa mantém o mesmo formato ao esticar a janela, então o enquadramento não muda. Fotos de celular (inclusive HEIC do iPhone) são reduzidas antes de salvar.</p>
        </section>
      </div>`;
    };
    acoes.imagens = () => FG.abrirGaveta('imagens', {});
    acoes['capa-centro'] = () => { const h = S.M.state.history; h.bannerPositionX = 50; h.bannerPositionY = 50; h.bannerScale = 100; FG.salvar(); FG.render(); };

    // Arrastar a prévia da capa: muda o enquadramento ao vivo (na prévia e na capa da ficha) e salva ao soltar.
    if (!FG.__capaArraste) {
      FG.__capaArraste = true;
      document.addEventListener('pointerdown', ev => {
        const ed = ev.target.closest?.('[data-capa-ed]');
        if (!ed || ev.button > 0) return;
        const gaveta = ed.closest('.fg-drawer-body');
        const inX = gaveta?.querySelector('[data-capa-x]'), inY = gaveta?.querySelector('[data-capa-y]');
        if (!inX || !inY) return;
        ev.preventDefault();
        const img = ed.querySelector('img');
        const win = ed.closest('.os-ficha');
        const heroImg = win?.querySelector('.fg-capa .fg-hero-img:not(.is-art)');
        const caixa = ed.getBoundingClientRect();
        const zoom = Number(gaveta.querySelector('[data-capa-zoom]')?.value || 100) / 100;
        const iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
        // Quanto da imagem sobra para fora da caixa (com object-fit: cover e o zoom).
        const k = Math.max(caixa.width / iw, caixa.height / ih);
        const sobraX = Math.max(1, iw * k * zoom - caixa.width), sobraY = Math.max(1, ih * k * zoom - caixa.height);
        const x0 = Number(inX.value), y0 = Number(inY.value), px = ev.clientX, py = ev.clientY;
        ed.setPointerCapture?.(ev.pointerId);
        ed.classList.add('is-arrastando');
        const aplicar = (x, y) => {
          const st = `object-position:${x}% ${y}%;transform-origin:${x}% ${y}%${zoom !== 1 ? `;transform:scale(${zoom})` : ''}`;
          img.setAttribute('style', st);
          if (heroImg) heroImg.setAttribute('style', st);
        };
        let x = x0, y = y0;
        const mover = e => {
          x = Math.round(Math.max(0, Math.min(100, x0 - (e.clientX - px) / sobraX * 100)));
          y = Math.round(Math.max(0, Math.min(100, y0 - (e.clientY - py) / sobraY * 100)));
          aplicar(x, y);
        };
        const soltar = () => {
          ed.removeEventListener('pointermove', mover);
          ed.removeEventListener('pointerup', soltar);
          ed.removeEventListener('pointercancel', soltar);
          ed.classList.remove('is-arrastando');
          if (x === x0 && y === y0) return;
          inX.value = x; inY.value = y;
          inX.dispatchEvent(new Event('change', { bubbles: true }));
          inY.dispatchEvent(new Event('change', { bubbles: true }));
        };
        ed.addEventListener('pointermove', mover);
        ed.addEventListener('pointerup', soltar);
        ed.addEventListener('pointercancel', soltar);
      }, true);
      // Zoom ao vivo enquanto arrasta o controle (salva ao soltar).
      document.addEventListener('input', ev => {
        const z = ev.target.closest?.('[data-capa-zoom]');
        if (!z) return;
        const gaveta = z.closest('.fg-drawer-body');
        const x = gaveta.querySelector('[data-capa-x]')?.value ?? 50, y = gaveta.querySelector('[data-capa-y]')?.value ?? 50;
        const st = FG.estiloCapa({ bannerPositionX: x, bannerPositionY: y, bannerScale: z.value });
        gaveta.querySelector('[data-capa-ed] img')?.setAttribute('style', st);
        z.closest('.os-ficha')?.querySelector('.fg-capa .fg-hero-img:not(.is-art)')?.setAttribute('style', st);
      }, true);
    }
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
