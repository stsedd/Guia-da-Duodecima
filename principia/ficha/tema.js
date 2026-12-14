/* ==========================================================================
   GUIA DA DUODÉCIMA · Tema da ficha (12/12/2026)

   Cada ficha escolhe três coisas, salvas dentro dela (state.appearance):
   - Fundo (guiaTema.base): Seguir o Guia, Escuro, Preto absoluto ou Claro.
   - Destaque (guiaAccent): as cores de grupo de sempre, o Rosa pastel (cor lisa, sem metal) ou
     um metal (Prata, Dourado, Bronze, Rosé, Lilás, Rubi).
   - Ambiente (guiaTema.ambiente): Nenhum, Luz, Estrelas, Brasas, Bolhas, Poeira dourada, Sombras,
     Pétalas ou Louros.

   Tudo vale só dentro da janela da ficha. As cores entram como variáveis no
   estilo da própria janela: o motor de cores do site (principia-tema.js) não
   reescreve estilos inline, então a ficha mantém o tema dela com qualquer tema
   do site. O ambiente fica só nas laterais da janela, nunca no meio do texto.
   As partículas são elementos com animação de CSS (só movimento e transparência),
   que o navegador anima sem JavaScript; ficam paradas com a janela fechada, com
   "Reduzir animações" (do Guia ou do aparelho) ou com "Efeitos animados nas fichas" desligado.
   ========================================================================== */
(() => {
  'use strict';

  const BASES = [
    { id: 'site', nome: 'Seguir o Guia', desc: 'Noite ou Dia, como o resto do site' },
    { id: 'escuro', nome: 'Escuro', desc: 'Cinza quase preto, neutro, sem tom de vinho', dia: false,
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
    bronze: { nome: 'Bronze', noite: ['#5a2e12', '#a8622c', '#d08a4e', '#ffd9b0'], dia: ['#43210b', '#77401a', '#a5612d', '#d49a66'], ink: '#1c0d04' },
    rose: { nome: 'Rosé', noite: ['#7a2f4c', '#c9668f', '#eea3c0', '#fff0f6'], dia: ['#561c34', '#8f3a5e', '#b8648a', '#e2a4bf'], ink: '#1c0710' },
    lilas: { nome: 'Lilás', noite: ['#4b3570', '#9478c4', '#c7b1ea', '#f6f0ff'], dia: ['#30204c', '#5c4588', '#8467b0', '#bba6de'], ink: '#120a1f' },
    rubi: { nome: 'Rubi', noite: ['#560812', '#ad1e2c', '#e2525e', '#ffd0d3'], dia: ['#46060d', '#8c1622', '#b8323f', '#e48e96'], ink: '#1c0508' }
  };
  const AMBIENTES = [
    { id: 'nenhum', nome: 'Nenhum', desc: 'Só o fundo' },
    { id: 'luz', nome: 'Luz', desc: 'Luz suave nas laterais e partículas lentas' },
    { id: 'estrelas', nome: 'Estrelas', desc: 'Estrelinhas cintilando nas bordas' },
    { id: 'brasas', nome: 'Brasas', desc: 'Fagulhas subindo de um calor no rodapé' },
    { id: 'bolhas', nome: 'Bolhas', desc: 'Bolhas subindo devagar' },
    { id: 'poeira', nome: 'Poeira dourada', desc: 'Pó de ouro flutuando, com brilhos' },
    { id: 'sombras', nome: 'Sombras', desc: 'Névoa escura rondando as bordas' },
    { id: 'petalas', nome: 'Pétalas', desc: 'Pétalas caindo devagar, girando' },
    { id: 'louros', nome: 'Louros', desc: 'Folhas de louro caindo; em ouro, prata ou bronze com esses metais' }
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
        // inkDia: tinta para o tom do fundo claro, quando difere da do escuro (ex.: Rosa pastel).
        st.setProperty('--fg-accent-ink', dia && acento.inkDia ? acento.inkDia : acento.ink);
      }
    }

    // Cartas (13/12/2026): acompanham o fundo e o destaque.
    cartas(win, { dia, metal: metal ? (dia ? metal.dia : metal.noite) : null, cor, legio: !metal && (!acento || acento.id === 'legio'), base: t.base, pastel: !metal && !!acento?.pastel });

    // Ambiente
    ambiente(win, t.ambiente, { cor, dia, metal: metal ? (dia ? metal.dia : metal.noite) : null, metalId: acento?.metal || '' });
  }

  /* --------------------------------------------------------------- cartas
     Ficha clara: cartas claras com texto escuro. Destaque colorido: cartas na cor, com texto branco.
     Metal: cartas escuras puxadas para o metal, com borda e detalhes no metal.
     Rosa pastel: cartas claras rosadas também no escuro.
     Escuro/Preto absoluto com o vermelho: cartas pretas neutras. Sem tema próprio: como sempre. */
  const PROPS_CD = ['--fg-cd-1', '--fg-cd-2', '--fg-card-ink', '--fg-card-muted', '--fg-cd-linha', '--fg-cd-borda', '--fg-cd-ouro', '--fg-cd-caixa', '--fg-cd-tinta'];
  const mistura = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
  const hex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
  function cartas(win, { dia, metal, cor, legio, base, pastel }) {
    const st = win.style, P = (k, v) => st.setProperty(k, v);
    const acc = hexRgb(cor), preto = [0, 0, 0], branco = [255, 255, 255];
    let tipo = '';
    if (dia) {
      tipo = 'claro';
      P('--fg-cd-1', '#ffffff'); P('--fg-cd-2', hex(mistura(acc, [246, 241, 235], 0.94)));
      P('--fg-card-ink', '#1d1719'); P('--fg-card-muted', '#5f565a');
      P('--fg-cd-linha', '#e2d9cf'); P('--fg-cd-caixa', 'rgba(0,0,0,.05)');
      P('--fg-cd-borda', metal ? metal[1] : rgba(acc, 0.35));
      P('--fg-cd-ouro', metal ? metal[1] : '#8a6312');
      P('--fg-cd-tinta', `linear-gradient(180deg,${rgba(acc, 0.35)},${rgba(mistura(acc, preto, 0.5), 0.75)})`);
    } else if (pastel) {
      // Rosa pastel no escuro (14/12/2026): cartas claras e rosadas com texto escuro. Na cor lisa com
      // texto branco, o pastel ficaria acinzentado e sem contraste.
      tipo = 'claro';
      P('--fg-cd-1', '#fff4f8'); P('--fg-cd-2', hex(mistura(acc, [255, 255, 255], 0.55)));
      P('--fg-card-ink', '#2a0f1b'); P('--fg-card-muted', '#6e4a59');
      P('--fg-cd-linha', '#efcfdb'); P('--fg-cd-caixa', 'rgba(90,20,50,.06)');
      P('--fg-cd-borda', rgba(acc, 0.9)); P('--fg-cd-ouro', '#a8456f');
      P('--fg-cd-tinta', `linear-gradient(180deg,${rgba(acc, 0.3)},${rgba(mistura(acc, [60, 10, 30], 0.55), 0.7)})`);
    } else if (metal) {
      tipo = 'metal';
      const s0 = hexRgb(metal[0]);
      P('--fg-cd-1', hex(mistura(s0, preto, 0.5))); P('--fg-cd-2', hex(mistura(s0, preto, 0.85)));
      P('--fg-card-ink', '#f7f3ee'); P('--fg-card-muted', 'rgba(255,255,255,.74)');
      P('--fg-cd-linha', 'rgba(255,255,255,.16)'); P('--fg-cd-caixa', 'rgba(255,255,255,.08)');
      P('--fg-cd-borda', metal[1]); P('--fg-cd-ouro', metal[2]);
      P('--fg-cd-tinta', `linear-gradient(180deg,${rgba(hexRgb(metal[1]), 0.4)},${rgba(mistura(s0, preto, 0.6), 0.85)})`);
    } else if (!legio) {
      tipo = 'cor';
      P('--fg-cd-1', hex(mistura(acc, preto, 0.3))); P('--fg-cd-2', hex(mistura(acc, preto, 0.62)));
      P('--fg-card-ink', '#ffffff'); P('--fg-card-muted', 'rgba(255,255,255,.84)');
      P('--fg-cd-linha', 'rgba(255,255,255,.24)'); P('--fg-cd-caixa', 'rgba(255,255,255,.12)');
      P('--fg-cd-borda', 'rgba(255,255,255,.3)'); P('--fg-cd-ouro', hex(mistura(acc, branco, 0.7)));
      P('--fg-cd-tinta', `linear-gradient(180deg,${rgba(acc, 0.45)},${rgba(mistura(acc, preto, 0.65), 0.85)})`);
    } else if (base === 'absoluto' || base === 'escuro') {
      tipo = 'neutro';
      PROPS_CD.forEach(p => st.removeProperty(p));
      P('--fg-cd-1', base === 'absoluto' ? '#121212' : '#18181a'); P('--fg-cd-2', base === 'absoluto' ? '#030303' : '#0b0b0c');
      P('--fg-cd-linha', '#333'); P('--fg-cd-tinta', 'linear-gradient(180deg,rgba(211,17,42,.5),rgba(40,0,6,.85))');
    }
    if (!tipo) { PROPS_CD.forEach(p => st.removeProperty(p)); delete win.dataset.fgCartas; }
    else win.dataset.fgCartas = tipo;
  }

  /* ------------------------------------------------------------- ambiente */
  const instancias = new Set();
  // Força das luzes de cada ambiente: [centro, meio].
  const INTENSIDADE = { luz: [0.36, 0.14], estrelas: [0.16, 0.06], brasas: [0.34, 0.12], bolhas: [0.18, 0.07], poeira: [0.26, 0.09], sombras: [0.5, 0.2], petalas: [0.14, 0.05], louros: [0.12, 0.05] };
  /* Cores de cada ambiente a partir do destaque (ou do metal) e do fundo claro/escuro. */
  function coresAmb(tipo, cor, dia, metal, metalId) {
    const rgb = hexRgb(cor);
    const brilho = metal ? hexRgb(metal[3]) : rgb;
    const ouro = metal ? hexRgb(metal[2]) : hexRgb(dia ? '#a07a24' : '#e6c66a');
    const fogo = dia ? [196, 84, 20] : [255, 122, 40];
    const mix = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
    // Sombras: no escuro, névoa fria com um toque do destaque (preto sobre preto não apareceria); no claro, quase preto.
    const sombra = dia ? [18, 16, 24] : mix([74, 72, 92], rgb, 0.22);
    // Pétalas são sempre rosadas, puxando para o destaque; louros, verde-oliva ou no metal escolhido.
    const rosa = metal && metal[1] ? mix(hexRgb(dia ? '#c2507e' : '#f2a2c2'), hexRgb(metal[2]), 0.35) : mix(hexRgb(dia ? '#c2507e' : '#f2a2c2'), rgb, 0.2);
    // Louro de metal só nos metais de coroa (ouro, prata, bronze); com os outros, folha verde.
    const folha = metal && ['dourado', 'prata', 'bronze'].includes(metalId) ? hexRgb(metal[dia ? 1 : 2]) : hexRgb(dia ? '#4f6b2a' : '#8fae55');
    const corAmb = tipo === 'brasas' ? fogo : tipo === 'poeira' ? ouro : tipo === 'sombras' ? sombra : tipo === 'petalas' ? rosa : tipo === 'louros' ? folha : rgb;
    return { rgb, brilho, ouro, fogo, sombra, rosa, folha, corAmb };
  }
  function ambiente(win, tipo, opc) {
    let a = win.__fgAmb;
    if (tipo === 'nenhum') {
      if (a) { a.ro?.disconnect(); a.el.remove(); instancias.delete(a); win.__fgAmb = null; }
      delete win.dataset.fgAmb;
      return;
    }
    if (!a) {
      const el = document.createElement('div');
      el.className = 'fg-amb';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<div class="fg-amb-lado is-e"></div><div class="fg-amb-lado is-d"></div>';
      const camada = win.querySelector(':scope > .fg-layer');
      win.insertBefore(el, camada || win.querySelector(':scope > .os-resize'));
      a = win.__fgAmb = { win, el, lados: [...el.querySelectorAll('.fg-amb-lado')], chave: '', alt: 0 };
      // A altura da janela muda (redimensionar, maximizar): as partículas que sobem são refeitas.
      let t = 0;
      a.ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { const h = a.el.clientHeight; if (h && Math.abs(h - a.alt) > a.alt * 0.15) semear(a); }, 250); });
      a.ro.observe(el);
      instancias.add(a);
    }
    const cores = coresAmb(tipo, opc.cor, opc.dia, opc.metal, opc.metalId), corAmb = cores.corAmb;
    // As luzes (CSS) usam a cor do destaque, sempre mais fracas no claro (as sombras, mais fortes).
    const k = tipo === 'sombras' ? (opc.dia ? 0.5 : 1) : opc.dia ? 0.6 : 1;
    const forca = INTENSIDADE[tipo] || INTENSIDADE.luz;
    a.el.style.setProperty('--fga-1', rgba(corAmb, forca[0] * k));
    a.el.style.setProperty('--fga-2', rgba(corAmb, forca[1] * k));
    a.el.style.setProperty('--fga-3', rgba(corAmb, 0));
    win.dataset.fgAmb = tipo;
    const chave = [tipo, opc.cor, opc.dia, opc.metal && opc.metal[2], opc.metalId, mqCel.matches].join('|');
    if (chave !== a.chave) {
      a.chave = chave; a.tipo = tipo; a.dia = opc.dia;
      const sp = imagens(chave, tipo, cores, opc.dia);
      a.el.style.setProperty('--fga-p', `url("${sp.p}")`);
      a.el.style.setProperty('--fga-q', `url("${sp.q || sp.p}")`);
      semear(a);
    }
  }

  /* Partículas em CSS: cada uma é um elemento com uma imagem pronta e uma animação de movimento e
     transparência. O navegador anima isso fora do JavaScript (no compositor), então rolar, digitar
     e clicar na ficha não disputam com o ambiente. Nada é redesenhado a cada quadro. */
  const rnd = (a, b) => a + Math.random() * (b - a);
  const f1 = n => Math.round(n * 10) / 10;
  function quantas(tipo) {
    const n = { luz: 7, estrelas: 8, brasas: 11, bolhas: 5, poeira: 10, sombras: 5, petalas: 7, louros: 6 }[tipo] || 7;
    return mqCel.matches ? Math.ceil(n / 2) : n;
  }
  function particula(tipo, esq, H) {
    // x: só na metade de fora da faixa, mais densa perto da borda.
    const x = f1(Math.pow(Math.random(), 1.5) * 55);
    const lado = esq ? `left:${x}%` : `right:${x}%`;
    let s, est, cls = 'fga-p', img = '';
    if (tipo === 'brasas') {
      s = rnd(12, 26); const d = rnd(3.2, 6);
      est = `bottom:-12px;--y:${Math.round(-H * rnd(0.45, 0.95))}px;--d:${f1(d)}s;--dl:${f1(-rnd(0, d))}s;--sw:${f1(rnd(6, 16))}px;--sd:${f1(rnd(0.8, 1.7))}s;--fd:${f1(rnd(0.25, 0.5))}s`;
      if (Math.random() < 0.45) img = 'q';
      cls += ' fga-sobe fga-brasa';
    } else if (tipo === 'bolhas') {
      s = rnd(18, 46); const d = rnd(10, 17);
      est = `bottom:-30px;--y:${Math.round(-H * rnd(0.5, 0.95))}px;--d:${f1(d)}s;--dl:${f1(-rnd(0, d))}s;--sw:${f1(rnd(5, 12))}px;--sd:${f1(rnd(2, 3.5))}s`;
      cls += ' fga-sobe fga-bolha';
    } else if (tipo === 'estrelas') {
      const luz = Math.random() < 0.3;
      s = luz ? rnd(8, 14) : rnd(16, 38); const d = rnd(2.6, 6.5);
      est = `top:${f1(rnd(2, 96))}%;--d:${f1(d)}s;--dl:${f1(-rnd(0, d))}s`;
      if (luz) img = 'q';
      cls += ' fga-pisca';
    } else if (tipo === 'sombras') {
      s = rnd(90, 190); const d = rnd(14, 24);
      est = `top:${f1(rnd(-5, 95))}%;--y:${Math.round(-rnd(40, 120))}px;--dx:${Math.round((esq ? 1 : -1) * rnd(10, 40))}px;--d:${f1(d)}s;--dl:${f1(-rnd(0, d))}s`;
      cls += ' fga-sombra';
    } else if (tipo === 'petalas' || tipo === 'louros') {
      s = tipo === 'louros' ? rnd(22, 38) : rnd(16, 28); const d = rnd(9, 16);
      const r0 = Math.round(rnd(0, 360));
      est = `top:-40px;--y:${Math.round(H * rnd(0.6, 1.05))}px;--r0:${r0}deg;--r1:${r0 + Math.round(rnd(160, 420) * (Math.random() < 0.5 ? -1 : 1))}deg;--d:${f1(d)}s;--dl:${f1(-rnd(0, d))}s;--sw:${f1(rnd(10, 26))}px;--sd:${f1(rnd(2.2, 3.8))}s`;
      if (Math.random() < 0.4) img = 'q';
      cls += ' fga-cai';
    } else if (tipo === 'poeira') {
      const brilha = Math.random() < 0.22;
      s = brilha ? rnd(20, 34) : rnd(8, 18); const d = rnd(10, 18);
      est = `top:${f1(rnd(10, 98))}%;--y:${Math.round(-rnd(30, 90))}px;--dx:${Math.round((esq ? 1 : -1) * rnd(6, 26))}px;--d:${f1(d)}s;--dl:${f1(-rnd(0, d))}s;--sd:${f1(rnd(2.2, 4.5))}s`;
      if (brilha) img = 'q';
      cls += ' fga-paira' + (brilha ? ' fga-brilha' : '');
    } else {
      s = rnd(16, 32); const d = rnd(9, 16);
      est = `top:${f1(rnd(12, 100))}%;--y:${Math.round(-rnd(70, 170))}px;--d:${f1(d)}s;--dl:${f1(-rnd(0, d))}s;--sw:${f1(rnd(4, 10))}px;--sd:${f1(rnd(3.5, 6.5))}s`;
      cls += ' fga-sobe fga-mote';
    }
    s = Math.round(s);
    return `<span class="${cls}" style="${lado};width:${s}px;height:${s}px;margin-${esq ? 'left' : 'right'}:${-s / 2}px;${est}"><i${img ? ' class="is-q"' : ''}></i></span>`;
  }
  function semear(a) {
    const H = a.el.clientHeight || a.win.clientHeight || 800;
    a.alt = H;
    const n = quantas(a.tipo);
    a.lados.forEach((l, i) => { let h = ''; for (let k = 0; k < n; k++) h += particula(a.tipo, i === 0, H); l.innerHTML = h; });
  }
  // As imagens das partículas são desenhadas uma vez por tema (e guardadas).
  const cacheImg = new Map();
  function imagens(chave, tipo, cores, dia) {
    if (cacheImg.has(chave)) return cacheImg.get(chave);
    const sp = sprites(tipo, cores, dia);
    const out = { p: sp.p.toDataURL('image/png'), q: sp.q ? sp.q.toDataURL('image/png') : null };
    cacheImg.set(chave, out);
    return out;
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
  // Névoa: várias manchas macias sobrepostas, para não parecer um círculo.
  function nevoa(rgb, dia) {
    return sprite(160, (x, m) => {
      const manchas = [[0.5, 0.5, 0.5, 0.55], [0.36, 0.42, 0.34, 0.45], [0.64, 0.56, 0.36, 0.4], [0.5, 0.68, 0.3, 0.35]];
      for (const [cx, cy, r, a] of manchas) {
        const g = x.createRadialGradient(cx * 160, cy * 160, 0, cx * 160, cy * 160, r * 160);
        g.addColorStop(0, rgba(rgb, a * (dia ? 0.8 : 1))); g.addColorStop(0.55, rgba(rgb, a * 0.35)); g.addColorStop(1, rgba(rgb, 0));
        x.fillStyle = g; x.fillRect(0, 0, 160, 160);
      }
    });
  }
  // Pétala: gota curva com degradê da base (mais escura) para a ponta (mais clara) e uma nervura leve.
  function petala(rgb, dia, v) {
    return sprite(64, (x, m) => {
      x.translate(m, m); x.rotate(v ? 0.5 : -0.3);
      const w = v ? 15 : 13, h = v ? 26 : 24;
      const g = x.createLinearGradient(0, h, 0, -h);
      const esc = rgb.map(c => Math.round(c * 0.72)), cla = rgb.map(c => Math.round(c + (255 - c) * 0.45));
      g.addColorStop(0, rgba(esc, 0.95)); g.addColorStop(0.55, rgba(rgb, 0.95)); g.addColorStop(1, rgba(cla, 0.95));
      x.fillStyle = g;
      x.beginPath(); x.moveTo(0, h); x.bezierCurveTo(w * 1.25, h * 0.35, w * 0.9, -h * 0.85, 0, -h * 0.62); x.bezierCurveTo(-w * 0.9, -h * 0.85, -w * 1.25, h * 0.35, 0, h); x.fill();
      x.strokeStyle = dia ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.28)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(0, h * 0.85); x.quadraticCurveTo(w * 0.15, 0, 0, -h * 0.45); x.stroke();
    });
  }
  // Folha de louro: lança alongada com nervura central; no metal, com um reflexo de um lado.
  function folhaLouro(rgb, dia, v) {
    return sprite(72, (x, m) => {
      x.translate(m, m); x.rotate(v ? 0.9 : -0.6);
      const w = 9, h = 30;
      const g = x.createLinearGradient(-w, 0, w, 0);
      const esc = rgb.map(c => Math.round(c * 0.6)), cla = rgb.map(c => Math.round(c + (255 - c) * 0.4));
      g.addColorStop(0, rgba(esc, 0.95)); g.addColorStop(0.5, rgba(rgb, 0.95)); g.addColorStop(0.62, rgba(cla, 0.95)); g.addColorStop(1, rgba(esc, 0.95));
      x.fillStyle = g;
      x.beginPath(); x.moveTo(0, -h); x.quadraticCurveTo(w * 1.6, -h * 0.1, 0, h); x.quadraticCurveTo(-w * 1.6, -h * 0.1, 0, -h); x.fill();
      x.strokeStyle = rgba(esc, 0.9); x.lineWidth = 1.1;
      x.beginPath(); x.moveTo(0, -h * 0.9); x.lineTo(0, h * 1.15); x.stroke();
    });
  }
  function sprites(tipo, c, dia) {
    if (tipo === 'brasas') return { p: brilhoRedondo(c.fogo, dia, '255,240,200'), q: brilhoRedondo(dia ? [150, 40, 10] : [255, 70, 20], dia, '255,200,120') };
    if (tipo === 'estrelas') return { p: estrela(c.brilho, dia), q: brilhoRedondo(c.rgb, dia) };
    if (tipo === 'bolhas') return { p: bolha(c.rgb, dia) };
    if (tipo === 'poeira') return { p: brilhoRedondo(c.ouro, dia, '255,246,214'), q: estrela(c.ouro, dia) };
    if (tipo === 'sombras') return { p: nevoa(c.sombra, dia) };
    if (tipo === 'petalas') return { p: petala(c.rosa, dia, 0), q: petala(c.rosa, dia, 1) };
    if (tipo === 'louros') return { p: folhaLouro(c.folha, dia, 0), q: folhaLouro(c.folha, dia, 1) };
    return { p: brilhoRedondo(c.rgb, dia) };   // luz
  }

  const marcarFx = () => { if (efeitosLigados()) delete html.dataset.fgEfeitos; else html.dataset.fgEfeitos = 'off'; };
  marcarFx();
  const reacordar = () => marcarFx();
  window.addEventListener('storage', e => { if (e.key === CHAVE_FX) reacordar(); });
  document.addEventListener('guia:efeitos', reacordar);
  mqCel.addEventListener?.('change', () => instancias.forEach(a => { a.chave = ''; }));

  /* Miniatura de cada ambiente para o seletor: o mesmo desenho das partículas, num quadro parado. */
  const cachePrev = new Map();
  function previa(tipo, { cor, dia, metal, metalId, fundo }) {
    const chave = [tipo, cor, dia, metal && metal[2], metalId, fundo].join('|');
    if (cachePrev.has(chave)) return cachePrev.get(chave);
    const W = 240, H = 120, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = fundo; x.fillRect(0, 0, W, H);
    if (tipo !== 'nenhum') {
      const cores = coresAmb(tipo, cor, dia, metal, metalId), corAmb = cores.corAmb;
      const k = tipo === 'sombras' ? (dia ? 0.5 : 1) : dia ? 0.55 : 1;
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
      const sp = sprites(tipo, cores, dia);
      x.globalCompositeOperation = dia || ['sombras', 'petalas', 'louros'].includes(tipo) ? 'source-over' : 'lighter';
      let semente = 7;
      const r = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
      const n = { luz: 8, estrelas: 9, brasas: 12, bolhas: 6, poeira: 14, sombras: 4, petalas: 8, louros: 6 }[tipo];
      for (let i = 0; i < n; i++) {
        const lado = i % 2, d = Math.pow(r(), 1.5) * W * 0.3, px = lado ? W - d : d;
        let py = r() * H, s = { luz: 5 + r() * 5, estrelas: 7 + r() * 9, brasas: 4 + r() * 5, bolhas: 7 + r() * 9, poeira: 3 + r() * 4, sombras: 34 + r() * 20, petalas: 8 + r() * 5, louros: 10 + r() * 5 }[tipo];
        if (tipo === 'brasas') py = H * 0.35 + r() * H * 0.65;
        let img = sp.p;
        if ((tipo === 'petalas' || tipo === 'louros') && i % 2) img = sp.q;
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
