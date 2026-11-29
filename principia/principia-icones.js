/* ==========================================================================
   GUIA DA DUODÉCIMA · Ícones livres na área de trabalho (desktop e tablet)

   - Arraste um ícone para mudar de lugar (no tablet: segure o ícone e arraste).
   - Preferências › Ícones: "Alinhar à grade" (encaixa nas casas, sem sobrepor)
     ou "Livre" (fica exatamente onde soltar). "Reorganizar ícones" volta ao padrão.
   - No celular nada muda (lá os apps ficam na tela inicial).
   - As posições ficam neste aparelho (localStorage "principia_icones_v1").
   ========================================================================== */
(() => {
  'use strict';

  const CHAVE = 'principia_icones_v1';
  const CELULA_L = 106, CELULA_A = 112, MARGEM = 6;

  function start() {
    const P = window.PRINCIPIA;
    const A = P && P.api;
    if (!A) return;
    const { isMobile, toast } = A;
    const html = document.documentElement;
    const cols = [document.getElementById('osIconsLeft'), document.getElementById('osIconsRight')].filter(Boolean);
    if (!cols.length) return;

    let D = { modo: 'grade', pos: {} };
    try { const s = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (s && typeof s === 'object') D = { modo: s.modo === 'livre' ? 'livre' : 'grade', pos: s.pos || {} }; } catch {}
    const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(D)); } catch {} };
    const personalizado = () => Object.keys(D.pos).length > 0;
    const icones = () => cols.flatMap(c => [...c.querySelectorAll(':scope > .os-ico[data-app]')]);
    const topo = () => (document.getElementById('osBar')?.offsetHeight || 40) + 12;

    /* ---------- geometria ---------- */
    function limitar(p, el) {
      const w = el?.offsetWidth || 104, h = el?.offsetHeight || 110;
      return {
        x: Math.round(Math.min(Math.max(p.x, MARGEM), innerWidth - w - MARGEM)),
        y: Math.round(Math.min(Math.max(p.y, topo()), innerHeight - h - MARGEM))
      };
    }
    const casa = p => ({
      c: Math.max(0, Math.round((p.x - MARGEM) / CELULA_L)),
      r: Math.max(0, Math.round((p.y - topo()) / CELULA_A))
    });
    const deCasa = ({ c, r }) => ({ x: MARGEM + c * CELULA_L, y: topo() + r * CELULA_A });
    const maxCasa = () => ({ c: Math.max(0, Math.floor((innerWidth - 104 - MARGEM) / CELULA_L)), r: Math.max(0, Math.floor((innerHeight - 110 - topo() - MARGEM) / CELULA_A)) });
    // Grade: a casa mais próxima que esteja livre (procura em anéis ao redor).
    function casaLivre(alvo, ocupadas) {
      const m = maxCasa();
      const ok = ({ c, r }) => c >= 0 && r >= 0 && c <= m.c && r <= m.r && !ocupadas.has(c + ':' + r);
      const a = { c: Math.min(alvo.c, m.c), r: Math.min(alvo.r, m.r) };
      if (ok(a)) return a;
      for (let raio = 1; raio < 40; raio++) {
        for (let dc = -raio; dc <= raio; dc++) for (let dr = -raio; dr <= raio; dr++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== raio) continue;
          const t = { c: a.c + dc, r: a.r + dr };
          if (ok(t)) return t;
        }
      }
      return a;
    }
    function ocupadasMenos(id) {
      const s = new Set();
      for (const [k, p] of Object.entries(D.pos)) { if (k === id) continue; const q = casa(p); s.add(q.c + ':' + q.r); }
      return s;
    }

    /* ---------- aplicar ---------- */
    let aplicando = false;
    function aplicar() {
      aplicando = true;
      const ativo = personalizado() && !isMobile();
      html.classList.toggle('os-icones-livres', ativo);
      for (const el of icones()) {
        const p = D.pos[el.dataset.app];
        if (ativo && p) {
          const q = limitar(p, el);
          el.style.left = q.x + 'px';
          el.style.top = q.y + 'px';
        } else {
          el.style.left = ''; el.style.top = '';
        }
      }
      aplicando = false;
    }
    // Primeira vez: guarda onde cada ícone está hoje (nas colunas) antes de soltar.
    function fotografar() {
      for (const el of icones()) {
        if (D.pos[el.dataset.app] || el.offsetParent === null) continue;
        const r = el.getBoundingClientRect();
        D.pos[el.dataset.app] = { x: Math.round(r.left), y: Math.round(r.top) };
      }
      if (D.modo === 'grade') encaixarTodos();
    }
    function encaixarTodos() {
      const ocupadas = new Set();
      for (const id of Object.keys(D.pos)) {
        const q = casaLivre(casa(D.pos[id]), ocupadas);
        ocupadas.add(q.c + ':' + q.r);
        D.pos[id] = deCasa(q);
      }
    }

    /* ---------- arrastar ---------- */
    let arr = null;          // { el, id, dx, dy, x0, y0, ativo, timer, toque }
    let engolirClique = false;
    function comecar(ev) {
      if (isMobile() || ev.button > 0) return;
      const el = ev.target.closest('.os-ico[data-app]');
      if (!el || !cols.some(c => c.contains(el))) return;
      const r = el.getBoundingClientRect();
      arr = { el, id: el.dataset.app, dx: ev.clientX - r.left, dy: ev.clientY - r.top, x0: ev.clientX, y0: ev.clientY, ativo: false, toque: ev.pointerType === 'touch', pid: ev.pointerId };
      // Toque: só arrasta depois de segurar; um toque rápido continua abrindo o app.
      if (arr.toque) arr.timer = setTimeout(() => { if (arr && !arr.ativo) ativar(); }, 380);
    }
    function ativar() {
      if (!personalizado()) fotografar();
      arr.ativo = true;
      html.classList.add('os-icones-livres');
      aplicar();
      arr.el.classList.add('is-arrastando');
      try { arr.el.setPointerCapture(arr.pid); } catch {}
      if (navigator.vibrate && arr.toque) try { navigator.vibrate(12); } catch {}
    }
    function mover(ev) {
      if (!arr || ev.pointerId !== arr.pid) return;
      const dist = Math.hypot(ev.clientX - arr.x0, ev.clientY - arr.y0);
      if (!arr.ativo) {
        if (arr.toque) { if (dist > 10) { clearTimeout(arr.timer); arr = null; } return; }
        if (dist < 6) return;
        ativar();
      }
      ev.preventDefault();
      const q = limitar({ x: ev.clientX - arr.dx, y: ev.clientY - arr.dy }, arr.el);
      arr.el.style.left = q.x + 'px';
      arr.el.style.top = q.y + 'px';
    }
    function soltar(ev) {
      if (!arr || (ev && ev.pointerId !== arr.pid)) return;
      clearTimeout(arr.timer);
      const a = arr;
      arr = null;
      if (!a.ativo) return;
      a.el.classList.remove('is-arrastando');
      let p = { x: parseFloat(a.el.style.left) || 0, y: parseFloat(a.el.style.top) || 0 };
      if (D.modo === 'grade') p = deCasa(casaLivre(casa(p), ocupadasMenos(a.id)));
      D.pos[a.id] = limitar(p, a.el);
      salvar();
      aplicar();
      // O clique global da Principia (captura na janela) roda antes de qualquer outro e ignora
      // alvos marcados com data-os-engine: marca o ícone só durante o clique que vem do soltar.
      engolirClique = true;
      a.el.setAttribute('data-os-engine', '');
      setTimeout(() => { engolirClique = false; a.el.removeAttribute('data-os-engine'); }, 60);
    }
    document.addEventListener('pointerdown', comecar, true);
    document.addEventListener('pointermove', mover, { passive: false });
    document.addEventListener('pointerup', soltar, true);
    document.addEventListener('pointercancel', soltar, true);
    // Depois de arrastar, o "clique" de soltar não abre o app (roda antes do clique global da Principia).
    window.addEventListener('click', ev => {
      if (!engolirClique) return;
      engolirClique = false;
      ev.preventDefault();
      ev.stopPropagation();
    }, true);
    // Ícones arrastáveis não devem iniciar o "arrastar link/imagem" do navegador.
    document.addEventListener('dragstart', ev => { if (ev.target.closest?.('.os-icons .os-ico')) ev.preventDefault(); }, true);

    /* ---------- Preferências ---------- */
    const prefs = document.querySelector('[data-win="prefs"]');
    function syncPrefs() {
      prefs?.querySelectorAll('[data-icones-modo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.iconesModo === D.modo)));
    }
    prefs?.addEventListener('click', e => {
      const m = e.target.closest('[data-icones-modo]');
      if (m) {
        D.modo = m.dataset.iconesModo === 'livre' ? 'livre' : 'grade';
        if (D.modo === 'grade' && personalizado()) encaixarTodos();
        salvar(); aplicar(); syncPrefs();
        toast(D.modo === 'grade' ? 'Ícones alinhados à grade.' : 'Ícones livres: solte onde quiser.');
        return;
      }
      if (e.target.closest('[data-icones-reset]')) {
        D.pos = {};
        salvar(); aplicar();
        toast('Ícones de volta ao lugar padrão.');
      }
    });
    syncPrefs();

    // A Principia redesenha os ícones (ex.: ao trocar de conta): reaplica as posições.
    const obs = new MutationObserver(() => { if (!aplicando) aplicar(); });
    cols.forEach(c => obs.observe(c, { childList: true }));
    let t = 0;
    addEventListener('resize', () => { clearTimeout(t); t = setTimeout(aplicar, 120); });
    aplicar();
  }

  if (window.PRINCIPIA && window.PRINCIPIA.api) start();
  else window.addEventListener('principia:ready', start, { once: true });
})();
