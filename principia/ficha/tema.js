/* ==========================================================================
   GUIA DA DUODÉCIMA · Tema da ficha (12/12/2026)

   Cada ficha escolhe três coisas, salvas dentro dela (state.appearance):
   - Fundo (guiaTema.base): Seguir o Guia, Escuro, Preto absoluto ou Claro.
   - Destaque (guiaAccent): as cores de grupo de sempre ou um metal (Prata, Dourado, Bronze).
   - Ambiente (guiaTema.ambiente): Nenhum, Luz, Estrelas, Brasas, Bolhas ou Poeira dourada.

   Tudo vale só dentro da janela da ficha. As cores entram como variáveis no
   estilo da própria janela: o motor de cores do site (principia-tema.js) não
   reescreve estilos inline, então a ficha mantém o tema dela com qualquer tema
   do site. O ambiente desenha só nas laterais da janela, nunca no meio do texto,
   pausa com a janela fechada ou a aba escondida e fica parado com "Reduzir
   animações" (do Guia ou do aparelho) ou com "Efeitos animados nas fichas" desligado.
   ========================================================================== */
(() => {
  'use strict';

  const BASES = [
    { id: 'site', nome: 'Seguir o Guia', desc: 'Noite ou Dia, como o resto do site' },
    { id: 'escuro', nome: 'Escuro', desc: 'Grafite neutro, sem tom de vinho', dia: false,
      v: { bg: '#0c0c0d', chrome: '#141416', side: '#101012', line: '#29292d', ink: '#f2f2f3', muted: '#a3a3a9', soft: '#18181b', card: '#121214' } },
    { id: 'absoluto', nome: 'Preto absoluto', desc: 'Preto puro e branco puro', dia: false,
      v: { bg: '#000000', chrome: '#000000', side: '#000000', line: '#2e2e2e', ink: '#ffffff', muted: '#b3b3b3', soft: '#0b0b0b', card: '#050505' } },
    { id: 'claro', nome: 'Claro', desc: 'Papel claro, sempre', dia: true,
      v: { bg: '#f7f4ef', chrome: '#ece6dd', side: '#f1ece4', line: '#dcd3c7', ink: '#211b1d', muted: '#6f666a', soft: '#ece5db', card: '#150f11' } }
  ];
  // Tons de apoio (ok, aviso, energia, sanidade) de cada lado, para o Fundo fixo não herdar o do site.
  const APOIO = {
    noite: { gold: '#d9b45a', ok: '#4fc06c', warn: '#e0a145', blue: '#8fb3d9' },
    dia: { gold: '#a77a1e', ok: '#2f8a46', warn: '#a8650c', blue: '#3f6f9e' }
  };
  /* Metais: sombra, corpo, meio claro e reflexo. No claro, os mesmos metais mais fundos,
     para o texto em degradê continuar legível sobre o papel. */
  const METAIS = {
    prata: { nome: 'Prata', noite: ['#5f6670', '#a9b0b8', '#d4d9de', '#ffffff'], dia: ['#363c43', '#626a73', '#8d959e', '#c3c9cf'], ink: '#0d0f12' },
    dourado: { nome: 'Dourado', noite: ['#7a5a12', '#c9a13b', '#e6c66a', '#fff4cc'], dia: ['#4f3a08', '#866116', '#b08a2c', '#dcbf6b'], ink: '#1c1205' },
    bronze: { nome: 'Bronze', noite: ['#5a2e12', '#a8622c', '#d08a4e', '#ffd9b0'], dia: ['#43210b', '#77401a', '#a5612d', '#d49a66'], ink: '#1c0d04' }
  };
  const AMBIENTES = [
    { id: 'nenhum', nome: 'Nenhum', desc: 'Só o fundo' },
    { id: 'luz', nome: 'Luz', desc: 'Luz suave nas laterais e partículas lentas' },
    { id: 'estrelas', nome: 'Estrelas', desc: 'Estrelinhas cintilando nas bordas' },
    { id: 'brasas', nome: 'Brasas', desc: 'Fagulhas subindo de um calor no rodapé' },
    { id: 'bolhas', nome: 'Bolhas', desc: 'Bolhas subindo devagar' },
    { id: 'poeira', nome: 'Poeira dourada', desc: 'Pó de ouro flutuando, com brilhos' }
  ];
  const PADRAO = { base: 'site', ambiente: 'luz' };
  const CHAVE_FX = 'guia_efeitos_ficha';

  const html = document.documentElement;
  const mqMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const mqCel = matchMedia('(max-width: 759px)');
  const parado = () => mqMotion.matches || html.dataset.motion === 'reduce';
  const efeitosLigados = () => { try { return localStorage.getItem(CHAVE_FX) !== 'off'; } catch (_) { return true; } };

  const temaDe = s => {
    const t = s?.appearance?.guiaTema || {};
    return {
      base: BASES.some(b => b.id === t.base) ? t.base : PADRAO.base,
      ambiente: AMBIENTES.some(a => a.id === t.ambiente) ? t.ambiente : PADRAO.ambiente
    };
  };
  const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return [211, 17, 42]; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
  const gradMetal = (t, ang = 115) => `linear-gradient(${ang}deg,${t[0]} 0%,${t[1]} 20%,${t[2]} 36%,${t[3]} 47%,${t[2]} 55%,${t[1]} 72%,${t[0]} 100%)`;
  const PROPS = ['--os-win-bg', '--os-win-chrome', '--os-win-side', '--os-win-line', '--os-win-ink', '--os-win-muted', '--os-win-soft', '--fg-card',
    '--fg-gold', '--fg-ok', '--fg-warn', '--fg-blue', '--fg-accent', '--fg-accent-ink', '--fgm', '--fgm-anel', '--fgm-s', '--fgm-c', '--fgm-m', '--fgm-r', '--fgm-ink'];

  /* ------------------------------------------------------------- aplicar */
  // Chamado a cada desenho da ficha (ficha.js), com a janela, o estado e o destaque já resolvido.
  function aplicar(win, s, acento) {
    if (!win) return;
    const t = temaDe(s);
    const base = BASES.find(b => b.id === t.base);
    const siteDia = html.dataset.theme === 'light';
    const dia = base.v ? base.dia : siteDia;
    const st = win.style;
    const metal = acento?.metal ? METAIS[acento.metal] : null;

    // Fundo
    if (base.v) {
      const v = base.v, ap = dia ? APOIO.dia : APOIO.noite;
      st.setProperty('--os-win-bg', v.bg); st.setProperty('--os-win-chrome', v.chrome); st.setProperty('--os-win-side', v.side);
      st.setProperty('--os-win-line', v.line); st.setProperty('--os-win-ink', v.ink); st.setProperty('--os-win-muted', v.muted);
      st.setProperty('--os-win-soft', v.soft); st.setProperty('--fg-card', v.card);
      st.setProperty('--fg-gold', ap.gold); st.setProperty('--fg-ok', ap.ok); st.setProperty('--fg-warn', ap.warn); st.setProperty('--fg-blue', ap.blue);
      win.dataset.fgBase = t.base;
    } else {
      ['--os-win-bg', '--os-win-chrome', '--os-win-side', '--os-win-line', '--os-win-ink', '--os-win-muted', '--os-win-soft', '--fg-card', '--fg-gold', '--fg-ok', '--fg-warn', '--fg-blue'].forEach(p => st.removeProperty(p));
      delete win.dataset.fgBase;
    }
    win.dataset.fgDia = dia ? '1' : '0';

    // Destaque
    let cor;
    if (metal) {
      const tons = dia ? metal.dia : metal.noite;
      cor = tons[1];
      st.setProperty('--fg-accent', tons[dia ? 1 : 2]);
      st.setProperty('--fg-accent-ink', dia ? '#fff' : metal.ink);
      st.setProperty('--fgm', gradMetal(tons));
      st.setProperty('--fgm-anel', `conic-gradient(from 210deg,${tons[0]},${tons[3]} 12%,${tons[1]} 28%,${tons[0]} 42%,${tons[2]} 58%,${tons[3]} 66%,${tons[1]} 80%,${tons[0]})`);
      st.setProperty('--fgm-s', tons[0]); st.setProperty('--fgm-c', tons[1]); st.setProperty('--fgm-m', tons[2]); st.setProperty('--fgm-r', tons[3]);
      st.setProperty('--fgm-ink', metal.ink);
      win.dataset.fgMetal = acento.metal;
    } else {
      ['--fgm', '--fgm-anel', '--fgm-s', '--fgm-c', '--fgm-m', '--fgm-r', '--fgm-ink'].forEach(p => st.removeProperty(p));
      delete win.dataset.fgMetal;
      if (!acento || acento.id === 'legio') {
        // Vermelho da Legião segue a cor do tema do Guia; com Fundo fixo, usa o vermelho certo para o fundo.
        if (base.v) { st.setProperty('--fg-accent', dia ? '#b10e24' : '#d3112a'); st.setProperty('--fg-accent-ink', '#fff'); }
        else { st.removeProperty('--fg-accent'); st.removeProperty('--fg-accent-ink'); }
        cor = getComputedStyle(win).getPropertyValue('--fg-accent').trim() || (dia ? '#b10e24' : '#d3112a');
      } else {
        cor = dia ? acento.dia : acento.c;
        st.setProperty('--fg-accent', cor);
        st.setProperty('--fg-accent-ink', acento.ink);
      }
    }

    // Ambiente
    ambiente(win, t.ambiente, { cor, dia, metal: metal ? (dia ? metal.dia : metal.noite) : null });
  }

  /* ------------------------------------------------------------- ambiente */
  const instancias = new Set();
  // Força das luzes de cada ambiente: [centro, meio].
  const INTENSIDADE = { luz: [0.36, 0.14], estrelas: [0.16, 0.06], brasas: [0.34, 0.12], bolhas: [0.18, 0.07], poeira: [0.26, 0.09] };
  function ambiente(win, tipo, opc) {
    let a = win.__fgAmb;
    if (tipo === 'nenhum') {
      if (a) { a.el.remove(); instancias.delete(a); win.__fgAmb = null; }
      delete win.dataset.fgAmb;
      return;
    }
    if (!a) {
      const el = document.createElement('div');
      el.className = 'fg-amb';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<div class="fg-amb-lado is-e"><canvas></canvas></div><div class="fg-amb-lado is-d"><canvas></canvas></div>';
      const camada = win.querySelector(':scope > .fg-layer');
      win.insertBefore(el, camada || win.querySelector(':scope > .os-resize'));
      a = win.__fgAmb = { win, el, lados: [...el.querySelectorAll('.fg-amb-lado')].map((l, i) => ({ l, cv: l.firstChild, ctx: l.firstChild.getContext('2d'), esq: i === 0, w: 0, h: 0, ps: [] })), tipo: '', chave: '' };
      instancias.add(a);
    }
    const rgb = hexRgb(opc.cor);
    const brilho = opc.metal ? hexRgb(opc.metal[3]) : rgb;
    const ouro = opc.metal ? hexRgb(opc.metal[2]) : hexRgb(opc.dia ? '#a07a24' : '#e6c66a');
    // As luzes (CSS) usam a cor do destaque, sempre mais fracas no claro.
    const k = opc.dia ? 0.6 : 1;
    const fogo = opc.dia ? [196, 84, 20] : [255, 122, 40];
    const corAmb = tipo === 'brasas' ? fogo : tipo === 'poeira' ? ouro : rgb;
    const forca = INTENSIDADE[tipo] || INTENSIDADE.luz;
    a.el.style.setProperty('--fga-1', rgba(corAmb, forca[0] * k));
    a.el.style.setProperty('--fga-2', rgba(corAmb, forca[1] * k));
    a.el.style.setProperty('--fga-3', rgba(corAmb, 0));
    win.dataset.fgAmb = tipo;
    const chave = [tipo, opc.cor, opc.dia, opc.metal && opc.metal[2]].join('|');
    if (chave !== a.chave) {
      a.chave = chave; a.tipo = tipo; a.dia = opc.dia;
      a.cores = { rgb, brilho, ouro, fogo };
      a.sprites = sprites(tipo, a.cores, opc.dia);
      a.lados.forEach(L => { L.ps = []; });
      a.semear = true;
    }
    acordar();
  }

  /* Desenhos prontos (canvas pequenos) que cada partícula só carimba: barato e macio. */
  function sprite(tam, desenhar) {
    const c = document.createElement('canvas');
    c.width = c.height = tam;
    desenhar(c.getContext('2d'), tam / 2);
    return c;
  }
  function brilhoRedondo(rgb, dia, nucleo = '255,255,255') {
    return sprite(64, (x, m) => {
      const g = x.createRadialGradient(m, m, 0, m, m, m);
      g.addColorStop(0, dia ? rgba(rgb, 0.95) : `rgba(${nucleo},1)`);
      g.addColorStop(0.18, rgba(rgb, dia ? 0.75 : 0.9));
      g.addColorStop(0.45, rgba(rgb, dia ? 0.22 : 0.28));
      g.addColorStop(1, rgba(rgb, 0));
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    });
  }
  function estrela(rgb, dia) {
    return sprite(96, (x, m) => {
      const g = x.createRadialGradient(m, m, 0, m, m, m * 0.5);
      g.addColorStop(0, rgba(rgb, dia ? 0.5 : 0.55)); g.addColorStop(1, rgba(rgb, 0));
      x.fillStyle = g; x.fillRect(0, 0, 96, 96);
      // Quatro raios finos, o vertical mais longo, como um brilho de joia.
      x.fillStyle = dia ? rgba(rgb, 1) : '#fff';
      const raio = (cx, rx, ry) => { x.beginPath(); x.moveTo(cx, m - ry); x.quadraticCurveTo(cx + rx * 0.12, m - rx * 0.12, m + rx, m); x.quadraticCurveTo(cx + rx * 0.12, m + rx * 0.12, cx, m + ry); x.quadraticCurveTo(cx - rx * 0.12, m + rx * 0.12, m - rx, m); x.quadraticCurveTo(cx - rx * 0.12, m - rx * 0.12, cx, m - ry); x.fill(); };
      raio(m, m * 0.62, m * 0.92);
      const n = x.createRadialGradient(m, m, 0, m, m, m * 0.16);
      n.addColorStop(0, dia ? rgba(rgb, 1) : '#fff'); n.addColorStop(1, rgba(rgb, 0));
      x.fillStyle = n; x.beginPath(); x.arc(m, m, m * 0.16, 0, Math.PI * 2); x.fill();
    });
  }
  function bolha(rgb, dia) {
    return sprite(96, (x, m) => {
      const r = m * 0.86;
      const f = x.createRadialGradient(m - r * 0.25, m - r * 0.3, r * 0.1, m, m, r);
      f.addColorStop(0, rgba(rgb, dia ? 0.04 : 0.05)); f.addColorStop(0.82, rgba(rgb, dia ? 0.10 : 0.12)); f.addColorStop(1, rgba(rgb, dia ? 0.45 : 0.5));
      x.fillStyle = f; x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill();
      x.lineWidth = m * 0.05; x.strokeStyle = dia ? rgba(rgb, 0.7) : 'rgba(255,255,255,0.55)';
      x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.stroke();
      // Reflexo: um arco curto no alto e um pontinho, como luz de janela na bolha.
      x.lineCap = 'round'; x.lineWidth = m * 0.09; x.strokeStyle = dia ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.85)';
      x.beginPath(); x.arc(m, m, r * 0.68, Math.PI * 1.13, Math.PI * 1.42); x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.arc(m + r * 0.42, m + r * 0.38, m * 0.05, 0, Math.PI * 2); x.fill();
    });
  }
  function sprites(tipo, c, dia) {
    if (tipo === 'brasas') return { p: brilhoRedondo(c.fogo, dia, '255,240,200'), q: brilhoRedondo(dia ? [150, 40, 10] : [255, 70, 20], dia, '255,200,120') };
    if (tipo === 'estrelas') return { p: estrela(c.brilho, dia), q: brilhoRedondo(c.rgb, dia) };
    if (tipo === 'bolhas') return { p: bolha(c.rgb, dia) };
    if (tipo === 'poeira') return { p: brilhoRedondo(c.ouro, dia, '255,246,214'), q: estrela(c.ouro, dia) };
    return { p: brilhoRedondo(c.rgb, dia) };   // luz
  }

  /* Partículas: cada lado tem as suas, mais densas perto da borda de fora. */
  const rnd = (a, b) => a + Math.random() * (b - a);
  const naBorda = L => { const d = Math.pow(Math.random(), 1.6) * L.w; return L.esq ? d : L.w - d; };
  function quantas(tipo) {
    const n = { luz: 10, estrelas: 11, brasas: 18, bolhas: 7, poeira: 18 }[tipo] || 8;
    return mqCel.matches ? Math.ceil(n / 2) : n;
  }
  function nova(tipo, L, inicio) {
    const h = L.h, p = { x: naBorda(L), fase: rnd(0, Math.PI * 2) };
    if (tipo === 'brasas') Object.assign(p, { y: inicio ? rnd(h * 0.3, h) : h + rnd(4, 30), vy: -rnd(28, 66), osc: rnd(6, 16), fr: rnd(0.8, 1.8), t: rnd(2.6, 5.2), vida: 0, s: rnd(7, 14), quente: Math.random() < 0.55 });
    else if (tipo === 'bolhas') Object.assign(p, { y: inicio ? rnd(0, h) : h + rnd(10, 40), vy: -rnd(16, 34), osc: rnd(5, 12), fr: rnd(0.5, 1.1), s: rnd(10, 26), topo: rnd(0.04, 0.4) * h });
    else if (tipo === 'estrelas') Object.assign(p, { y: rnd(0, h), vy: -rnd(1, 3), s: rnd(9, 20), fr: rnd(0.35, 0.9), luz: Math.random() < 0.3 });
    else if (tipo === 'poeira') Object.assign(p, { y: rnd(0, h), vy: -rnd(2, 7), vx: (L.esq ? 1 : -1) * rnd(0.5, 3), s: rnd(5, 10), fr: rnd(0.4, 1.2), brilha: Math.random() < 0.22 });
    else Object.assign(p, { y: inicio ? rnd(0, h) : h + rnd(4, 20), vy: -rnd(6, 15), osc: rnd(4, 10), fr: rnd(0.2, 0.5), s: rnd(8, 16) });
    return p;
  }
  function passo(a, L, dt, t) {
    const { ctx, w, h } = L, tipo = a.tipo, sp = a.sprites;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = a.dia ? 'source-over' : 'lighter';
    const n = quantas(tipo);
    while (L.ps.length < n) L.ps.push(nova(tipo, L, a.semear || !dt));
    if (L.ps.length > n) L.ps.length = n;
    for (let i = 0; i < L.ps.length; i++) {
      const p = L.ps[i];
      let alfa = 1, s = p.s, x = p.x, img = sp.p;
      if (tipo === 'brasas') {
        p.vida += dt; p.y += p.vy * dt;
        x = p.x + Math.sin(t * p.fr + p.fase) * p.osc;
        const v = p.vida / p.t;
        alfa = (v < 0.12 ? v / 0.12 : 1 - Math.pow(Math.max(0, v - 0.12) / 0.88, 1.4)) * (0.72 + 0.28 * Math.sin(t * 13 + p.fase * 7));
        s = p.s * (1 - v * 0.55);
        if (!p.quente) img = sp.q;
        if (v >= 1 || p.y < -10) { L.ps[i] = nova(tipo, L, false); continue; }
      } else if (tipo === 'bolhas') {
        p.y += p.vy * dt;
        x = p.x + Math.sin(t * p.fr + p.fase) * p.osc;
        alfa = p.y < p.topo + 40 ? Math.max(0, (p.y - p.topo) / 40) : Math.min(1, (h + 20 - p.y) / 60);
        if (p.y <= p.topo) { L.ps[i] = nova(tipo, L, false); continue; }
      } else if (tipo === 'estrelas') {
        p.y += p.vy * dt;
        if (p.y < -20) p.y = h + 20;
        const c = Math.max(0, Math.sin(t * p.fr + p.fase));
        alfa = 0.12 + 0.88 * Math.pow(c, 3);
        s = p.s * (0.75 + 0.35 * Math.pow(c, 3));
        if (p.luz) { img = sp.q; s = p.s * 0.45; alfa = 0.25 + 0.5 * c; }
      } else if (tipo === 'poeira') {
        p.y += p.vy * dt; p.x += p.vx * dt;
        if (p.y < -10 || p.x < -10 || p.x > w + 10) { L.ps[i] = nova(tipo, L, true); L.ps[i].y = h + 6; continue; }
        const c = Math.max(0, Math.sin(t * p.fr + p.fase));
        alfa = 0.25 + 0.75 * c;
        if (p.brilha && c > 0.92) { img = sp.q; s = p.s * 3.2; alfa = (c - 0.92) / 0.08; }
      } else {
        p.y += p.vy * dt;
        x = p.x + Math.sin(t * p.fr + p.fase) * p.osc;
        alfa = Math.min(1, (h - p.y) / 80, p.y / 120) * (0.55 + 0.45 * Math.sin(t * 0.9 + p.fase));
        if (p.y < -10) { L.ps[i] = nova(tipo, L, false); continue; }
      }
      if (alfa <= 0.01) continue;
      ctx.globalAlpha = Math.min(1, alfa) * (a.dia ? 0.75 : 1);
      ctx.drawImage(img, x - s, p.y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
  }

  /* --------------------------------------------------------------- laço */
  let quadro = 0, ultimo = 0, relogio = 0;
  const visivel = a => a.win.isConnected && a.win.classList.contains('is-open') && document.visibilityState === 'visible';
  function medir(a) {
    const dpr = Math.min(window.devicePixelRatio || 1, mqCel.matches ? 1.25 : 1.75);
    for (const L of a.lados) {
      const r = L.l.getBoundingClientRect();
      const w = Math.round(r.width), h = Math.round(r.height);
      if (!w || !h) continue;
      if (w !== L.w || h !== L.h || L.dpr !== dpr) {
        L.w = w; L.h = h; L.dpr = dpr;
        L.cv.width = Math.round(w * dpr); L.cv.height = Math.round(h * dpr);
        L.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        L.ps = [];
        a.semear = true;
      }
    }
  }
  function laco(agora) {
    quadro = 0;
    // 30 quadros por segundo bastam para partículas lentas e economizam bateria.
    if (agora - ultimo < 32) { quadro = requestAnimationFrame(laco); return; }
    const dt = Math.min(0.1, (agora - ultimo) / 1000 || 0.033);
    ultimo = agora;
    const t = agora / 1000;
    const anima = !parado() && efeitosLigados();
    let algum = false;
    for (const a of instancias) {
      if (!visivel(a)) continue;
      if (!a.medidoEm || agora - a.medidoEm > 500) { medir(a); a.medidoEm = agora; }
      if (!anima) {
        // Parado: um quadro só, com as partículas espalhadas, e nada mais.
        if (!a.estatico) { a.lados.forEach(L => { L.ps = []; if (L.w) { a.semear = true; passo(a, L, 0, 7.3); } }); a.estatico = true; a.semear = false; }
        continue;
      }
      a.estatico = false;
      a.lados.forEach(L => { if (L.w) passo(a, L, a.semear ? 0 : dt, t); });
      a.semear = false;
      algum = true;
    }
    if (algum) quadro = requestAnimationFrame(laco);
    else { clearTimeout(relogio); relogio = setTimeout(acordar, 700); }   // janela fechada ou parada: confere de vez em quando
  }
  function acordar() {
    if (!instancias.size) return;
    if (!quadro) { ultimo = 0; quadro = requestAnimationFrame(laco); }
  }
  const marcarFx = () => { if (efeitosLigados()) delete html.dataset.fgEfeitos; else html.dataset.fgEfeitos = 'off'; };
  marcarFx();
  const reacordar = () => { marcarFx(); instancias.forEach(a => { a.estatico = false; }); acordar(); };
  document.addEventListener('visibilitychange', reacordar);
  mqMotion.addEventListener?.('change', reacordar);
  mqCel.addEventListener?.('change', reacordar);
  window.addEventListener('storage', e => { if (e.key === CHAVE_FX) reacordar(); });
  document.addEventListener('guia:efeitos', reacordar);
  new MutationObserver(reacordar).observe(html, { attributes: true, attributeFilter: ['data-motion'] });

  /* Miniatura de cada ambiente para o seletor: o mesmo desenho das partículas, num quadro parado. */
  const cachePrev = new Map();
  function previa(tipo, { cor, dia, metal, fundo }) {
    const chave = [tipo, cor, dia, metal && metal[2], fundo].join('|');
    if (cachePrev.has(chave)) return cachePrev.get(chave);
    const W = 240, H = 120, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = fundo; x.fillRect(0, 0, W, H);
    if (tipo !== 'nenhum') {
      const rgb = hexRgb(cor), brilho = metal ? hexRgb(metal[3]) : rgb, ouro = metal ? hexRgb(metal[2]) : hexRgb(dia ? '#a07a24' : '#e6c66a');
      const fogo = dia ? [196, 84, 20] : [255, 122, 40];
      const corAmb = tipo === 'brasas' ? fogo : tipo === 'poeira' ? ouro : rgb;
      const k = dia ? 0.55 : 1;
      for (const lado of [0, 1]) {
        // Cada lado num quadro à parte, que some em direção ao meio (como a máscara das laterais da janela).
        const t = document.createElement('canvas'); t.width = W; t.height = H;
        const y = t.getContext('2d'), gx = lado ? W : 0;
        const g = tipo === 'brasas' || tipo === 'bolhas' ? y.createLinearGradient(0, H, 0, H * 0.25) : y.createRadialGradient(gx, H * (lado ? 0.62 : 0.35), 0, gx, H * (lado ? 0.62 : 0.35), W * 0.42);
        g.addColorStop(0, rgba(corAmb, (INTENSIDADE[tipo]?.[0] || 0.3) * 1.2 * k)); g.addColorStop(1, rgba(corAmb, 0));
        y.fillStyle = g; y.fillRect(0, 0, W, H);
        const m = y.createLinearGradient(lado ? W : 0, 0, lado ? W * 0.5 : W * 0.5, 0);
        m.addColorStop(0, '#000'); m.addColorStop(0.3, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)');
        y.globalCompositeOperation = 'destination-in'; y.fillStyle = m; y.fillRect(0, 0, W, H);
        x.drawImage(t, 0, 0);
      }
      const sp = sprites(tipo, { rgb, brilho, ouro, fogo }, dia);
      x.globalCompositeOperation = dia ? 'source-over' : 'lighter';
      let semente = 7;
      const r = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
      const n = { luz: 8, estrelas: 9, brasas: 12, bolhas: 6, poeira: 14 }[tipo];
      for (let i = 0; i < n; i++) {
        const lado = i % 2, d = Math.pow(r(), 1.5) * W * 0.3, px = lado ? W - d : d;
        let py = r() * H, s = { luz: 5 + r() * 5, estrelas: 7 + r() * 9, brasas: 4 + r() * 5, bolhas: 7 + r() * 9, poeira: 3 + r() * 4 }[tipo];
        if (tipo === 'brasas') py = H * 0.35 + r() * H * 0.65;
        let img = sp.p;
        if (tipo === 'poeira' && i % 5 === 0) { img = sp.q; s *= 3; }
        if (tipo === 'brasas' && i % 2) img = sp.q;
        x.globalAlpha = (0.45 + r() * 0.55) * (dia ? 0.8 : 1);
        x.drawImage(img, px - s, py - s, s * 2, s * 2);
      }
    }
    const url = c.toDataURL('image/png');
    cachePrev.set(chave, url);
    return url;
  }

  window.FichaTema = { previa, BASES, METAIS, AMBIENTES, PADRAO, CHAVE_FX, temaDe, aplicar, gradMetal, efeitosLigados, parado };
})();
