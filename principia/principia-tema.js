/* ==========================================================================
   GUIA DA DUODÉCIMA · Cor do tema (29/11/2026)
   --------------------------------------------------------------------------
   O vermelho da Legião continua sendo o padrão e, nele, nada é tocado.
   Com outra cor escolhida (predefinida ou por hex), este módulo:
     1. reescreve no CSSOM as cores da família do vermelho em todas as folhas
        do próprio site (mesmo seletor, mesma ordem, mesma especificidade),
        guardando o texto original de cada regra para desfazer;
     2. deixa os neutros quentes (fundos, linhas, papel) em preto e branco de
        verdade, com um pouco mais de contraste;
     3. recolore só os pixels vermelhos do papel de parede SPQR (a colagem por
        cima fica intacta). Ícones, marcas e artes HQ não mudam.
   Cores com significado fixo (vida, sanidade, alertas, cores escolhidas pelo
   jogador em notas e conversas) ficam fora — ver EXCLUIR.
   Precisa rodar DEPOIS dos <link rel="stylesheet"> do <head>: assim as folhas
   já estão carregadas e a troca acontece antes da primeira pintura.
   ========================================================================== */
(function () {
  'use strict';
  const html = document.documentElement;
  const CHAVE = 'guia_cor';
  const PADRAO = '#d3112a';

  const PREDEFINIDAS = [
    { id: 'legiao', nome: 'Legião', hex: '#d3112a' },
    { id: 'azul', nome: 'Azul', hex: '#2f6fde' },
    { id: 'rosa', nome: 'Rosa', hex: '#e0559b' },
    { id: 'verde', nome: 'Verde', hex: '#2e9e5b' },
    { id: 'roxo', nome: 'Roxo', hex: '#8a4fe0' },
    { id: 'ciano', nome: 'Ciano', hex: '#129aa6' },
    { id: 'ambar', nome: 'Âmbar', hex: '#d9771f' }
  ];

  /* Regras com cor de significado próprio: não acompanham o tema. */
  const EXCLUIR = /\[data-im-tema|\.os-badge|\.im-ponto|\.im-n(?![\w-])|\.im-cor-|\.nt-cor-|\.on-badge--|\.sanity-scale|\.affinity-axis|\.kind-|\.pt(?![\w-])/;
  const PROPS_FIXAS = /^--(tone-|band|pt-hp|im-c|nt-c|fg-ok|fg-warn|fg-blue|fg-gold)/;

  /* Acompanham a cor: o papel de parede da área de trabalho e os ícones dos
     apps. Marcas e artes HQ ficam nas cores originais (pedido de 29/11: tema,
     não filtro). Nos ícones só o vermelho forte do fundo muda (ICONE), para
     pele, bronze e madeira dos personagens não pegarem a cor. */
  const IMG_TEMA = /assets\/principia\/(wallpaper-spqr|icons\/)/;
  const ICONE = /assets\/principia\/icons\//;

  /* ------------------------------------------------------------------ cor */
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const delin = c => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return v * 255; };
  function oklab(r, g, b) {
    r = lin(r); g = lin(g); b = lin(b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function linDeOklab(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  const lch = (r, g, b) => { const [L, a, bb] = oklab(r, g, b); const h = Math.atan2(bb, a) * 180 / Math.PI; return { L, C: Math.hypot(a, bb), h: h < 0 ? h + 360 : h }; };
  const dentro = v => v.every(x => x >= -0.0005 && x <= 1.0005);
  /* OKLCH → sRGB, reduzindo o croma até caber na tela. */
  function deLch(L, C, h) {
    L = Math.min(1, Math.max(0, L));
    const hr = h * Math.PI / 180, ca = Math.cos(hr), sa = Math.sin(hr);
    let v = linDeOklab(L, C * ca, C * sa);
    if (!dentro(v)) {
      let lo = 0, hi = C;
      for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; dentro(linDeOklab(L, mid * ca, mid * sa)) ? lo = mid : hi = mid; }
      v = linDeOklab(L, lo * ca, lo * sa);
    }
    return v.map(x => Math.round(Math.min(255, Math.max(0, delin(Math.min(1, Math.max(0, x)))))));
  }
  const hexRgb = hex => {
    let h = String(hex || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  };
  const rgbHex = (r, g, b) => '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
  const distH = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

  const BASE = lch(...hexRgb(PADRAO));
  let T = null;          // matiz-alvo: { L, C, h, dL, kC, kN }
  let corAtual = null;   // hex normalizado ou null (= Legião)
  // Preto e branco absolutos (30/11/2026): fundos escuros viram preto puro e papel claro, branco puro.
  // Vale com qualquer cor, até com o vermelho padrão (aí só os neutros mudam; imagens ficam como estão).
  const CHAVE_ABS = 'guia_absoluto';
  let absoluto = false;
  const ativo = () => !!(corAtual || absoluto);

  function prepararAlvo(hex) {
    const t = lch(...hexRgb(hex));
    const cinza = t.C < 0.03;
    T = {
      L: t.L, C: t.C, h: cinza ? BASE.h : t.h, cinza,
      dL: Math.max(-0.15, Math.min(0.1, t.L - BASE.L)),
      kC: t.C / BASE.C,
      kN: Math.min(1, t.C / BASE.C)
    };
  }

  /* Neutros (fundos, linhas, papel, texto): perdem o tom quente da Legião e
     viram preto e branco de verdade — escuros um pouco mais escuros, claros um
     pouco mais claros, meio-tons quase iguais (as linhas continuam visíveis). */
  const contraste = L => L <= 0.4 ? L * 0.85 : L >= 0.8 ? 1 - (1 - L) * 0.7 : 0.34 + (L - 0.4) * 1.3;
  // Absoluto: o fundo base (tinta) vira preto puro e o papel, branco puro; superfícies (cartões, campos,
  // barras) ganham degraus de cinza neutro para não sumirem no fundo.
  // 12/12/2026: antes as superfícies (janelas, cartões, barras) iam para cinza carvão (#171717–#3d3d3d).
  // Agora todo fundo escuro vira #101010 (preto suave, pedido do mesmo dia); só linhas e bordas ficam em cinza neutro.
  // Claros: papel e texto principal viram branco puro.
  const PRETO_L = 0.173;    // claridade (OKLab) de #101010
  const extremo = L => L <= 0.27 ? PRETO_L : L <= 0.42 ? 0.3 + (L - 0.27) / 0.15 * 0.18 : L >= 0.9 ? 1 : L >= 0.8 ? 0.9 + (L - 0.8) / 0.1 * 0.1 : contraste(L);

  /* Transforma uma cor. imagem = true: só a família do vermelho (a arte fica);
     imagem = 'icone': só o vermelho forte (fundo dos ícones), com faixa estreita. */
  function mapear(r, g, b, imagem) {
    const c = lch(r, g, b);
    let w, L2 = c.L, C2, h2 = T.h;
    // Absoluto: fundos escuros com tom de vinho (até o croma de um bordô apagado) também viram neutros.
    const neutroAbs = absoluto && !imagem && c.L < 0.34 && c.C < 0.1;
    if (c.C < 0.05 || neutroAbs) {
      if (imagem) return null;
      if (!absoluto && c.C >= 0.008 && !(c.h <= 105 || c.h >= 340)) return null;   // neutros frios têm cor própria
      if (c.L <= 0.001 || c.L >= 0.999) return null;                    // preto e branco puros
      w = 1; C2 = absoluto || c.C < 0.008 ? 0 : c.C * 0.08; L2 = absoluto ? extremo(c.L) : contraste(c.L);
    } else {
      const d = distH(c.h, BASE.h);
      if (imagem === 'icone') {
        const wh = d <= 16 ? 1 : d >= 28 ? 0 : (28 - d) / 12;
        const wc = c.C >= 0.1 ? 1 : c.C <= 0.06 ? 0 : (c.C - 0.06) / 0.04;
        w = wh * wc;
      } else w = d <= 22 ? 1 : d >= 38 ? 0 : (38 - d) / 16;
      if (!w) return null;
      const peso = Math.min(1, c.C / BASE.C);
      if (T.cinza) {
        // 12/12/2026: cor escolhida preta, branca ou cinza → a família do vermelho vira esse neutro de verdade,
        // sem guardar tom de vinho (antes ficava um marrom acinzentado). Vermelhos mais claros ou mais escuros
        // que o da Legião mantêm a mesma diferença de claridade em relação à cor escolhida.
        C2 = 0;
        // O "preto" do Guia é #101010 (pedido de 12/12): nada da família do vermelho fica mais escuro que isso.
        L2 = Math.min(1, Math.max(PRETO_L, T.L + (c.L - BASE.L)));
      } else {
        C2 = c.C * T.kC;
        L2 = c.L + T.dL * peso;
      }
    }
    let out = deLch(L2, C2, h2);
    if (w < 1) out = out.map((x, i) => Math.round([r, g, b][i] * (1 - w) + x * w));
    return out;
  }

  /* ------------------------------------------------------ texto de CSS */
  const RE_COR = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*([\d.]+%?)\s*)?\)/gi;
  const RE_COR_T = new RegExp(RE_COR.source, 'i');
  const cacheTexto = new Map();
  function corTexto(m, hex, r, g, b, a) {
    const k = m.toLowerCase();
    if (cacheTexto.has(k)) return cacheTexto.get(k);
    let alfa = '';
    if (hex) {
      if (hex.length === 3 || hex.length === 4) hex = hex.split('').map(c => c + c).join('');
      r = parseInt(hex.slice(0, 2), 16); g = parseInt(hex.slice(2, 4), 16); b = parseInt(hex.slice(4, 6), 16);
      if (hex.length === 8) alfa = (parseInt(hex.slice(6, 8), 16) / 255).toFixed(3);
    } else { r = +r; g = +g; b = +b; if (a != null) alfa = a; }
    const n = mapear(r, g, b, false);
    let saida = m;
    if (n) saida = alfa !== '' ? `rgba(${n[0]}, ${n[1]}, ${n[2]}, ${alfa})` : (hex ? rgbHex(...n) : `rgb(${n[0]}, ${n[1]}, ${n[2]})`);
    cacheTexto.set(k, saida);
    return saida;
  }
  /* Divide "a: b; c: d" respeitando aspas e parênteses (data: URIs têm ';'). */
  function declaracoes(txt) {
    const out = []; let ini = 0, prof = 0, aspas = '';
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (aspas) { if (ch === '\\') i++; else if (ch === aspas) aspas = ''; continue; }
      if (ch === '"' || ch === "'") aspas = ch;
      else if (ch === '(') prof++;
      else if (ch === ')') prof = Math.max(0, prof - 1);
      else if (ch === ';' && !prof) { out.push(txt.slice(ini, i)); ini = i + 1; }
    }
    if (txt.slice(ini).trim()) out.push(txt.slice(ini));
    return out;
  }
  function reescrever(txt, sel, base) {
    const fixa = EXCLUIR.test(sel);
    let mudou = false;
    const partes = declaracoes(txt).map(d => {
      const p = d.indexOf(':');
      if (p < 0) return d;
      const nome = d.slice(0, p).trim();
      let val = d.slice(p + 1);
      if (!fixa && !PROPS_FIXAS.test(nome)) {
        const novo = val.replace(RE_COR, corTexto);
        if (novo !== val) { val = novo; mudou = true; }
      }
      if (corAtual && IMG_TEMA.test(val)) {
        const novo = val.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (m, q, u) => {
          if (!IMG_TEMA.test(u)) return m;
          const a = IMG.abs(u, base);
          const pronta = IMG.pronta(a);
          if (pronta) return `url("${pronta}")`;
          IMG.pedir(a);
          return 'none';   // até a cópia recolorida chegar: só a cor de fundo (já no tema)
        });
        if (novo !== val) { val = novo; mudou = true; }
      }
      return d.slice(0, p + 1) + val;
    });
    return mudou ? partes.join(';') : null;
  }

  /* ------------------------------------------------------------- CSSOM */
  const originais = new Map();   // CSSStyleRule → cssText original
  const folhasVistas = new WeakSet();
  function regras(lista, fn) {
    for (const r of lista) {
      if (r.style && r.style.cssText) fn(r);
      if (r.cssRules && r.cssRules.length) regras(r.cssRules, fn);
    }
  }
  function folhasDoSite() {
    const out = [];
    for (const s of document.styleSheets) {
      if (s.href && new URL(s.href, location.href).origin !== location.origin) continue;
      try { if (s.cssRules) out.push(s); } catch (_) { /* outra origem */ }
    }
    return out;
  }
  function aplicarFolha(folha) {
    folhasVistas.add(folha);
    try {
      regras(folha.cssRules, r => {
        const orig = originais.has(r) ? originais.get(r) : r.style.cssText;
        if (!ativo()) {
          if (originais.has(r) && r.style.cssText !== orig) r.style.cssText = orig;
          return;
        }
        if (!RE_COR_T.test(orig) && !IMG_TEMA.test(orig)) return;
        const sel = r.selectorText || (r.keyText ? (r.parentRule && r.parentRule.name) || '' : '');
        const novo = reescrever(orig, sel, folha.href || document.baseURI);
        if (!originais.has(r)) originais.set(r, orig);
        const alvo = novo == null ? orig : novo;
        if (r.style.cssText !== alvo) r.style.cssText = alvo;
      });
    } catch (_) { /* folha inacessível */ }
  }
  function aplicarCss() { folhasDoSite().forEach(aplicarFolha); }

  /* ----------------------------------------------------------- imagens */
  const IMG = (() => {
    const prontas = new Map();   // url absoluta → blob: (para a cor atual)
    const fila = new Map();
    let luts = null;   // uma tabela por modo: papel de parede (true) e ícone
    const abs = (u, base) => { try { return new URL(u, base || document.baseURI).href; } catch (_) { return u; } };
    function pixel(lut, modo, r, g, b) {
      const q = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      let v = lut[q];
      if (v === -1) {
        const cr = (r >> 2) * 4 + 2, cg = (g >> 2) * 4 + 2, cb = (b >> 2) * 4 + 2;
        const n = mapear(cr, cg, cb, modo);
        v = n ? ((n[0] - cr + 256) << 18) | ((n[1] - cg + 256) << 9) | (n[2] - cb + 256) : 0;
        lut[q] = v;
      }
      return v;
    }
    async function recolorir(url) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0);
      const dados = cx.getImageData(0, 0, cv.width, cv.height);
      const p = dados.data;
      const icone = ICONE.test(url), modo = icone ? 'icone' : true, lut = icone ? luts.icone : luts.papel;
      for (let i = 0; i < p.length; i += 4) {
        if (!p[i + 3]) continue;
        const v = pixel(lut, modo, p[i], p[i + 1], p[i + 2]);
        if (!v) continue;
        p[i] += ((v >> 18) & 511) - 256;
        p[i + 1] += ((v >> 9) & 511) - 256;
        p[i + 2] += (v & 511) - 256;
      }
      cx.putImageData(dados, 0, 0);
      return new Promise(res => cv.toBlob(res, 'image/webp', 0.9));
    }
    /* Cópias recoloridas ficam no Cache Storage (por cor): a partir da segunda
       visita a troca é instantânea. Só a cor em uso é guardada. */
    const CACHE = 'guia-tema-v3';
    const temCache = 'caches' in window && window.isSecureContext;
    const chave = (a, cor) => a + (a.includes('?') ? '&' : '?') + 'tema=' + cor.slice(1);
    async function obter(a, cor) {
      if (temCache) {
        try {
          const r = await caches.match(chave(a, cor), { cacheName: CACHE });
          if (r) return await r.blob();
        } catch (_) {}
      }
      const blob = await recolorir(a);
      if (temCache && blob && cor === corAtual) {
        try { (await caches.open(CACHE)).put(chave(a, cor), new Response(blob, { headers: { 'Content-Type': 'image/webp' } })); } catch (_) {}
      }
      return blob;
    }
    async function limparCache() {
      if (!temCache) return;
      try {
        for (const n of await caches.keys()) if (n.startsWith('guia-tema-') && n !== CACHE) caches.delete(n);   // versões antigas (ícones/HQ)
        const c = await caches.open(CACHE);
        const manter = corAtual ? 'tema=' + corAtual.slice(1) : null;
        for (const req of await c.keys()) if (!manter || !req.url.endsWith(manter)) c.delete(req);
      } catch (_) {}
    }
    let lote = null;
    function avisar() {
      if (lote) return;
      lote = setTimeout(() => { lote = null; aplicarCss(); varrerDom(document.body); }, 30);
    }
    /* Arrastando o seletor, os pedidos esperam a cor parar antes de recolorir. */
    const espera = new Set();
    let relogio = 0, arrastando = 0;
    /* Uma imagem por vez, cedendo a vez à página entre elas: papel de parede,
       marcas e ícones primeiro; artes HQ (maiores) depois. */
    let rodando = false;
    function comecar() {
      relogio = 0;
      espera.forEach(a => { if (!prontas.has(a)) fila.set(a, /\/hq\//.test(a) ? 1 : 0); });
      espera.clear();
      if (!rodando) rodar();
    }
    async function rodar() {
      rodando = true;
      while (fila.size) {
        const cor = corAtual;
        let a = null;
        for (const [u, p] of fila) { if (!p) { a = u; break; } }
        if (!a) a = fila.keys().next().value;
        try {
          const blob = await obter(a, cor);
          if (cor === corAtual) { prontas.set(a, blob ? URL.createObjectURL(blob) : a); avisar(); }
        } catch (_) {
          if (cor === corAtual) { prontas.set(a, a); avisar(); }   // falhou: fica a original
        }
        fila.delete(a);
        await new Promise(r => setTimeout(r, 0));
      }
      rodando = false;
    }
    return {
      abs,
      pronta: (u, base) => corAtual ? prontas.get(abs(u, base)) || null : null,
      pedir(u, base) {
        if (!corAtual) return;
        const a = abs(u, base);
        if (prontas.has(a) || fila.has(a) || espera.has(a)) return;
        espera.add(a);
        if (!relogio) relogio = setTimeout(comecar, performance.now() < arrastando ? 220 : 0);
      },
      arrastar() { arrastando = performance.now() + 400; },
      reiniciar() {
        prontas.forEach(b => { if (b.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(b), 4000); });
        prontas.clear(); fila.clear(); espera.clear();
        clearTimeout(relogio); relogio = 0;
        luts = { papel: new Int32Array(1 << 18).fill(-1), icone: new Int32Array(1 << 18).fill(-1) };
        clearTimeout(this.limpeza);
        this.limpeza = setTimeout(limparCache, 3000);
      }
    };
  })();

  /* Enquanto a cópia recolorida não fica pronta, a imagem some (aparece a cor
     de fundo já no tema) em vez de piscar em vermelho. */
  const estiloBase = document.createElement('style');
  estiloBase.id = 'guia-tema-espera';
  estiloBase.textContent = '[data-tema-espera]{background-image:none!important}img[data-tema-espera]{opacity:0!important}';
  document.head.appendChild(estiloBase);

  /* <img src> e style="background-image:url(…)" montados pelo JS. */
  function esperar(el, sim) {
    if (sim) { if (!el.hasAttribute('data-tema-espera')) el.setAttribute('data-tema-espera', ''); }
    else if (el.hasAttribute('data-tema-espera')) el.removeAttribute('data-tema-espera');
  }
  function trocarNo(el) {
    if (el.nodeType !== 1) return;
    if (el.tagName === 'IMG') {
      const orig = el.dataset.temaSrc || el.getAttribute('src') || '';
      if (!IMG_TEMA.test(orig)) return;
      if (!corAtual) { esperar(el, false); if (el.dataset.temaSrc) { el.src = orig; delete el.dataset.temaSrc; } return; }
      const pronta = IMG.pronta(orig);
      if (pronta) { el.dataset.temaSrc = orig; if (el.getAttribute('src') !== pronta) el.src = pronta; esperar(el, false); }
      else { IMG.pedir(orig); esperar(el, true); }
      return;
    }
    const st = el.dataset.temaStyle || el.getAttribute('style') || '';
    if (!IMG_TEMA.test(st)) return;
    if (!corAtual) { esperar(el, false); if (el.dataset.temaStyle) { el.setAttribute('style', st); delete el.dataset.temaStyle; } return; }
    let falta = false;
    const novo = st.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (m, q, u) => {
      if (!IMG_TEMA.test(u)) return m;
      const pronta = IMG.pronta(u);
      if (!pronta) { IMG.pedir(u); falta = true; return m; }
      return `url('${pronta}')`;
    });
    esperar(el, falta);
    if (!falta) {
      el.dataset.temaStyle = st;
      if (el.getAttribute('style') !== novo) el.setAttribute('style', novo);
    }
  }
  function varrerDom(raiz) {
    if (!raiz) return;
    if (raiz.nodeType === 1) trocarNo(raiz);
    if (raiz.querySelectorAll) raiz.querySelectorAll('img[src*="assets/principia/"],img[data-tema-src],[style*="assets/principia/"],[data-tema-style]').forEach(trocarNo);
  }

  let mo = null;
  function observar() {
    if (mo || !document.body) return;
    mo = new MutationObserver(lista => {
      for (const m of lista) {
        if (m.type === 'childList') {
          m.addedNodes.forEach(n => {
            if (n.nodeType !== 1) return;
            if (n.tagName === 'STYLE' || n.tagName === 'LINK') { novaFolha(n); return; }
            if (corAtual || n.querySelector?.('[data-tema-src],[data-tema-style]')) varrerDom(n);
          });
        } else if (m.type === 'attributes') {
          const el = m.target;
          if (m.attributeName === 'src' && el.dataset.temaSrc && !String(el.getAttribute('src')).startsWith('blob:')) delete el.dataset.temaSrc;
          if (m.attributeName === 'style' && el.dataset.temaStyle && !/blob:/.test(el.getAttribute('style') || '')) delete el.dataset.temaStyle;
          if (corAtual) trocarNo(el);
        }
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style'] });
  }
  function novaFolha(n) {
    const ir = () => { if (n.sheet && !folhasVistas.has(n.sheet) && ativo()) aplicarFolha(n.sheet); };
    if (n.tagName === 'LINK') n.addEventListener('load', ir, { once: true });
    ir();
    // <style> cujo texto é trocado depois (camadas do motor)
    if (n.tagName === 'STYLE') new MutationObserver(() => { if (ativo() && n.sheet) aplicarFolha(n.sheet); }).observe(n, { childList: true, characterData: true, subtree: true });
  }

  /* -------------------------------------------------------------- API */
  function normalizar(hex) {
    const rgb = hexRgb(hex);
    return rgb ? rgbHex(...rgb) : null;
  }
  function aplicar(hex, { salvar = true } = {}) {
    let n = normalizar(hex);
    if (n === PADRAO) n = null;
    if (n === corAtual) return;
    corAtual = n;
    cacheTexto.clear();
    IMG.reiniciar();
    if (n) html.dataset.cor = n; else delete html.dataset.cor;
    if (n || absoluto) prepararAlvo(n || PADRAO); else T = null;
    if (salvar) { try { n ? localStorage.setItem(CHAVE, n) : localStorage.removeItem(CHAVE); } catch (_) {} }
    aplicarCss();
    if (document.body) varrerDom(document.body);
    observar();
    document.dispatchEvent(new CustomEvent('guia:cor', { detail: { hex: n || PADRAO, padrao: !n } }));
  }
  function definirAbsoluto(on, { salvar = true } = {}) {
    on = !!on;
    if (on === absoluto) return;
    absoluto = on;
    cacheTexto.clear();
    if (on) html.dataset.absoluto = ''; else delete html.dataset.absoluto;
    if (corAtual || absoluto) prepararAlvo(corAtual || PADRAO); else T = null;
    if (salvar) { try { on ? localStorage.setItem(CHAVE_ABS, '1') : localStorage.removeItem(CHAVE_ABS); } catch (_) {} }
    aplicarCss();
    observar();
    document.dispatchEvent(new CustomEvent('guia:cor', { detail: { hex: corAtual || PADRAO, padrao: !corAtual, absoluto } }));
  }
  /* Arrastar o seletor de cor dispara dezenas de eventos: um por quadro basta. */
  let pendente = null, quadro = 0;
  function previa(hex) {
    IMG.arrastar();
    pendente = hex;
    if (quadro) return;
    quadro = requestAnimationFrame(() => { quadro = 0; aplicar(pendente); });
  }

  window.GUIA_TEMA = {
    PREDEFINIDAS, PADRAO,
    atual: () => corAtual || PADRAO,
    padrao: () => !corAtual,
    aplicar, previa, normalizar,
    absoluto: () => absoluto, definirAbsoluto,
    nome(hex) { const n = normalizar(hex) || PADRAO; return PREDEFINIDAS.find(p => p.hex === n)?.nome || 'Personalizada'; },
    mapear: hex => { const rgb = hexRgb(hex); if (!rgb || !corAtual) return hex; const n = mapear(...rgb, false); return n ? rgbHex(...n) : hex; }
  };

  let salvo = null;
  try {
    salvo = localStorage.getItem(CHAVE);
    if (localStorage.getItem(CHAVE_ABS) === '1') { absoluto = true; html.dataset.absoluto = ''; }
  } catch (_) {}
  if (salvo) aplicar(salvo, { salvar: false });
  else if (absoluto) { prepararAlvo(PADRAO); aplicarCss(); }
  if (document.body) observar(); else document.addEventListener('DOMContentLoaded', () => { observar(); if (corAtual) varrerDom(document.body); }, { once: true });
  window.addEventListener('storage', e => {
    if (e.key === CHAVE) aplicar(e.newValue || PADRAO, { salvar: false });
    if (e.key === CHAVE_ABS) definirAbsoluto(e.newValue === '1', { salvar: false });
  });
})();
