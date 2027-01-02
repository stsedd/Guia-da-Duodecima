/* ==========================================================================
   PRINCIPIA · interface de terminal do Guia da Duodécima
   Área de trabalho, janelas, menus, busca, Tabularium e tela inicial do celular.
   O conteúdo continua vindo do motor do Guia (GUIA_CONTENT, GUIA_SEARCH, Core);
   esta camada só decide como ele é apresentado.
   ========================================================================== */
(() => {
  'use strict';

  const P = window.PRINCIPIA = window.PRINCIPIA || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement;
  const body = document.body;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const wait = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));
  /* Espera uma animação terminar, sem travar se o navegador pausar animações (aba em segundo plano). */
  const settle = (anim, ms) => Promise.race([anim.finished.catch(() => {}), wait(ms + 150)]);
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  const mqMobile = matchMedia('(max-width: 759px)');
  const isMobile = () => mqMobile.matches;
  // Mesma regra do <head> de principia.html: no celular o boot completo só roda se a pessoa pediu ('full').
  /* Teclado no celular (11/12/2026): no iPhone o teclado não encolhe a página, só a parte visível.
     As janelas (iMessage, notas, ficha) passam a ter a altura da parte visível, para o campo de
     digitação e o botão de enviar ficarem acima do teclado. No desktop nada muda. */
  if (window.visualViewport) {
    const vv = window.visualViewport;
    /* App instalado no iPhone (30/12/2026): a página fica mais curta que a tela, e sobrava uma faixa vazia embaixo.
       --falta guarda essa diferença, para os fundos chegarem até o fim da tela. */
    const medirFalta = () => {
      const raiz = document.documentElement;
      if (raiz.classList.contains('teclado-aberto')) return;
      const f = navigator.standalone === true && mqMobile.matches && innerWidth < innerHeight ? Math.max(screen.width, screen.height) - raiz.clientHeight : 0;
      raiz.style.setProperty('--falta', (f > 10 && f <= 80 ? f : 0) + 'px');
    };
    medirFalta();
    addEventListener('resize', medirFalta);
    addEventListener('pageshow', medirFalta);
    let ultimo = '';
    // No iPhone (Safari e navegador do Discord) o innerHeight acompanha a parte visível, então a referência é a
    // altura do layout, que não muda com o teclado (11/12/2026: a primeira versão comparava com innerHeight e
    // nunca percebia o teclado no iOS).
    const digitando = () => { const el = document.activeElement; return !!el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|file|color)$/i.test(el.type))); };
    const ajustar = () => {
      const base = Math.max(document.documentElement.clientHeight || 0, innerHeight || 0);
      const teclado = mqMobile.matches && digitando() && base - vv.height > 120;
      const val = teclado ? `${Math.round(vv.height)}|${Math.round(vv.offsetTop)}` : '';
      if (val === ultimo) return;
      const abriu = teclado && !ultimo;
      ultimo = val;
      const raiz = document.documentElement;
      // Medido antes de encolher: quem estava no fim da conversa continua no fim.
      const msgs = document.querySelector('.os-win.is-open .im-msgs');
      const noFim = msgs && msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 240;
      raiz.classList.toggle('teclado-aberto', teclado);
      if (teclado) {
        // O fundo da janela continua por trás do teclado (--vv-resto), em vez de aparecer a tela inicial.
        // Nas janelas, e não na raiz: na raiz cada aviso do teclado recalculava a página inteira (30/12/2026).
        const v = { '--vv-h': vv.height + 'px', '--vv-top': vv.offsetTop + 'px', '--vv-resto': Math.max(0, Math.round(base - vv.offsetTop - vv.height)) + 'px' };
        for (const w of document.querySelectorAll('.os-win')) for (const k in v) w.style.setProperty(k, v[k]);
      } else for (const w of document.querySelectorAll('.os-win')) for (const k of ['--vv-h', '--vv-top', '--vv-resto']) w.style.removeProperty(k);
      if (!teclado) medirFalta();
      if (noFim) msgs.scrollTop = msgs.scrollHeight;
      if (abriu) requestAnimationFrame(() => {
        // Conversa: o fim da conversa e o campo de digitação ficam à vista acima do teclado.
        if (noFim) msgs.scrollTop = msgs.scrollHeight;
        document.activeElement?.scrollIntoView?.({ block: 'nearest' });
      });
    };
    // Enquanto o teclado sobe chegam vários avisos por quadro: um ajuste por quadro basta.
    // O relógio garante o ajuste mesmo se o navegador segurar os quadros durante a animação do teclado.
    let quadro = 0, relogio = 0;
    const fazer = () => { cancelAnimationFrame(quadro); clearTimeout(relogio); quadro = relogio = 0; ajustar(); };
    const noQuadro = () => { if (!relogio) { quadro = requestAnimationFrame(fazer); relogio = setTimeout(fazer, 40); } };
    vv.addEventListener('resize', noQuadro);
    vv.addEventListener('scroll', noQuadro);
    document.addEventListener('focusin', () => setTimeout(noQuadro, 60));
    document.addEventListener('focusout', () => setTimeout(noQuadro, 120));
  }
  const bootCelular = () => matchMedia('(max-width: 759px), (pointer: coarse) and (max-width: 1024px)').matches;
  const reduced = () => html.dataset.motion === 'reduce';
  const store = {
    get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} }
  };
  const session = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch {} },
    del(k) { try { sessionStorage.removeItem(k); } catch {} }
  };

  function roman(n) {
    n = Math.floor(n);
    if (!(n > 0 && n < 4000)) return String(n);
    const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let out = '';
    for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
    return out;
  }

  /* Data no calendário romano (Kalendae, Nonae, Idus), com contagem inclusiva. */
  function romanDate(d) {
    const M = ['Ian.', 'Feb.', 'Mart.', 'Apr.', 'Mai.', 'Iun.', 'Iul.', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
    const m = d.getMonth(), day = d.getDate();
    const nonae = [2, 4, 6, 9].includes(m) ? 7 : 5;
    const idus = nonae + 8;
    const before = (n, mark, month) => n === 2 ? `prid. ${mark} ${month}` : `a.d. ${roman(n)} ${mark} ${month}`;
    if (day === 1) return `Kal. ${M[m]}`;
    if (day < nonae) return before(nonae - day + 1, 'Non.', M[m]);
    if (day === nonae) return `Non. ${M[m]}`;
    if (day < idus) return before(idus - day + 1, 'Id.', M[m]);
    if (day === idus) return `Id. ${M[m]}`;
    const last = new Date(d.getFullYear(), m + 1, 0).getDate();
    return before(last - day + 2, 'Kal.', M[(m + 1) % 12]);
  }

  /* ---------- Ícones vetoriais ---------- */
  const SVG = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    note: '<path d="M7 3.5h7.5L19 8v12.5H7z"/><path d="M14.5 3.5V8H19M10 12.5h6M10 16h6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    ext: '<path d="M7 17 17 7M9 7h8v8"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
    power: '<path d="M12 3.5v7"/><path d="M6.6 7.2a7.5 7.5 0 1 0 10.8 0"/>',
    desktop: '<rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
    imagem: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 15.5-4.8-4.8-8.7 8.8"/>',
    folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2H10l2 2h6.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    open: '<path d="M14 4.5h5.5V10M19.5 4.5 12 12"/><path d="M18.5 14v4.5a1 1 0 0 1-1 1h-12a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1H10"/>',
    book: '<path d="M4.5 5.5A2 2 0 0 1 6.5 3.5h12v15h-12a2 2 0 0 0-2 2z"/><path d="M4.5 20.5a2 2 0 0 1 2-2h12v2h-12"/>',
    close: '<path d="m7 7 10 10M17 7 7 17"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 5.3h3"/><path d="M9.5 10.5h5M9.5 13.5h3.2"/>',
    user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1.2-3.6 3.9-5.4 7-5.4s5.8 1.8 7 5.4"/>',
    laurel: '<path d="M8 4.5h8v4.2a4 4 0 0 1-8 0z"/><path d="M8 6H5.5v1.2a3 3 0 0 0 3 3M16 6h2.5v1.2a3 3 0 0 1-3 3"/><path d="M12 12.7v3.3M8.5 19.5h7M9.6 19.5l.7-3.5h3.4l.7 3.5"/>',
    shield: '<path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.5 7 9 4.1-1.5 7-4.8 7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    // Tenda do contubernium (party da mesa).
    tenda: '<path d="M3 19.5 12 5l9 14.5z"/><path d="M12 5v3M9.2 19.5 12 14l2.8 5.5"/>',
    // Trilha de habilidades (Kits Divinos, prévia dos Donos).
    trilha: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M6 16V9a3 3 0 0 1 3-3h7M8 18h8"/>',
    // Acta Diurna (21/12/2026): o mural de Roma, um códice com linhas.
    acta: '<path d="M6.5 4.5h10a2 2 0 0 1 2 2v13h-10a2 2 0 0 1-2-2z"/><path d="M6.5 17.5a2 2 0 0 1 2-2h10M10 8.5h5.5M10 11.5h5.5"/>',
    // Pena (Notae): diferente do documento do Leia-me.
    quill: '<path d="M19.5 4.5C12.8 5 8.2 9.6 7 16.6L5.5 20"/><path d="M7.1 16.2c5-.4 9.3-4.6 10.6-9.6"/><path d="M10.3 12.6h4.2"/>'
  };
  const svg = (name, cls = 'os-svg') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${SVG[name] || ''}</svg>`;

  /* ---------- Apps ---------- */
  /* Canal antigo do iMessage no Discord (o app agora é a janela "imessage"; o link fica dentro dela). */
  const IMESSAGE_URL = 'https://discord.com/channels/1498461819902234624/1498486495668080761';
  // ?v= muda quando os ícones mudam, para ninguém ficar com a imagem antiga no cache.
  const ICON = n => `assets/principia/icons/${n}.webp?v=2`;
  /* As 11 abas vêm de principia-estrutura.js; sem ela, ficam as 7 páginas do motor. */
  const EST = window.PRINCIPIA_ESTRUTURA || null;
  const PAGES = EST?.order || ['sistema', 'combate', 'crafting', 'magia', 'deuses', 'roma', 'domus'];
  const HOME = PAGES[0];
  const APPS = {
    personagem: { kind: 'page', title: 'Character Archive', short: 'Archive', art: ICON('sistema'), tilt: -3 },
    cursus: { kind: 'page', title: 'Cursus Honorum', short: 'Cursus', art: ICON('cursus'), tilt: 2 },
    familiares: { kind: 'page', title: 'Familiares', art: ICON('familiares'), tilt: -2 },
    'casa-do-lobo': { kind: 'page', title: 'A Casa do Lobo', short: 'Casa do Lobo', art: ICON('casa-do-lobo'), tilt: 3 },
    'roma-hoje': { kind: 'page', title: 'Roma', art: ICON('roma'), tilt: -2 },
    extras: { kind: 'page', title: 'Infos Extras e Mecânicas', short: 'Extras', art: ICON('extras'), tilt: 2 },
    sistema: { kind: 'page', title: 'Sistema', art: ICON('sistema'), tilt: -3 },
    combate: { kind: 'page', title: 'Combate', art: ICON('combate'), tilt: 2 },
    crafting: { kind: 'page', title: 'Crafting', art: ICON('crafting'), tilt: -2 },
    magia: { kind: 'page', title: 'Magia', art: ICON('magia'), tilt: 3 },
    deuses: { kind: 'page', title: 'Deuses e Devoção', short: 'Deuses', art: ICON('deuses'), tilt: -3 },
    roma: { kind: 'page', title: 'Sobre Roma', short: 'Roma', art: ICON('roma'), tilt: 2 },
    domus: { kind: 'page', title: 'Domus Memoriae', short: 'Domus', art: ICON('domus'), tilt: -2 },
    tabularium: { kind: 'win', win: 'tabularium', title: 'Tabularium', art: ICON('tabularium'), tilt: 3 },
    mapa: { kind: 'menu', menu: 'mapas', title: 'Mapas', route: EST ? ['casa-do-lobo', 'mapa-acampamento'] : ['roma', 'mapa-acampamento'], art: ICON('mapa'), tilt: -2 },
    minhaficha: { kind: 'win', win: 'ficha', title: 'Minhas Fichas', short: 'Ficha', art: ICON('ficha'), tilt: -2 },
    imessage: { kind: 'win', win: 'imessage', title: 'iMessage', custom: 'phone', glyph: 'phone', tilt: -2 },
    // Acta Diurna: o ícone só aparece com a classe on-acta (o banco decide quem entra; ver principia-acta.js).
    acta: { kind: 'win', win: 'acta', title: 'Acta Diurna', short: 'Acta', glyph: 'acta', tilt: 2 },
    // Noctes Romanae (01/01/2027): pesquisas da comunidade, com crédito aos personagens.
    noctes: { kind: 'page', title: 'Noctes Romanae', short: 'Noctes', art: ICON('noctes'), tilt: 2 },
    notes: { kind: 'win', win: 'notes', title: 'Notae · Bloco de notas', short: 'Notae', glyph: 'quill', tilt: 0 },
    leiame: { kind: 'win', win: 'leiame', title: 'Leia-me', glyph: 'note', tilt: -3 },
    prefs: { kind: 'win', win: 'prefs', title: 'Preferências', short: 'Ajustes', glyph: 'gear', tilt: 2 },
    papel: { kind: 'win', win: 'papel', title: 'Papel de parede', short: 'Fundo', glyph: 'imagem', tilt: -2 },
    sobre: { kind: 'win', win: 'sobre', title: 'Sobre', glyph: 'info', tilt: 0 },
    conta: { kind: 'win', win: 'conta', title: 'Minha Conta', short: 'Conta', glyph: 'user', tilt: 2 },
    famae: { kind: 'win', win: 'famae', title: 'Tabula Famae', short: 'Famae', glyph: 'laurel', tilt: -2 },
    praetorium: { kind: 'win', win: 'praetorium', title: 'Praetorium', glyph: 'shield', tilt: 3 },
    contubernium: { kind: 'win', win: 'contubernium', title: 'Mesa', glyph: 'tenda', tilt: -2 },
    buscar: { kind: 'action', action: 'search', title: 'Buscar', glyph: 'search', tilt: 0 }
  };
  const pagesData = () => window.GUIA_CONTENT || {};
  const appTitle = id => (APPS[id]?.kind === 'page' && pagesData()[id]?.title) || APPS[id]?.title || id;
  const shortTitle = id => APPS[id]?.short || appTitle(id);

  const content = $('#content');
  const scroller = $('#osScroller');
  const desktop = $('#osDesktop');
  const reader = $('#osReader');
  const dropdown = $('#osDropdown');
  const searchInput = $('#globalSearch');
  const spot = $('#osSpot');

  /* Celular do iMessage: desenho próprio no estilo da legião. */
  const PHONE_ART = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect class="os-phone-body" x="12" y="4.5" width="23" height="39" rx="5.5"/><rect class="os-phone-screen" x="14.6" y="9.5" width="17.8" height="29" rx="2.2"/><rect class="os-phone-speaker" x="20.5" y="6.4" width="6" height="1.5" rx=".75"/><g class="os-phone-bubble"><path d="M19.5 15h14a4 4 0 0 1 4 4v6.2a4 4 0 0 1-4 4h-6.8l-5.2 4.3v-4.3h-2a4 4 0 0 1-4-4V19a4 4 0 0 1 4-4z"/><circle cx="22.2" cy="22.1" r="1.6"/><circle cx="26.5" cy="22.1" r="1.6"/><circle cx="30.8" cy="22.1" r="1.6"/></g></svg>';
  function artHTML(a) {
    const ext = a.kind === 'external' ? `<span class="os-ico-ext">${svg('ext')}</span>` : '';
    if (a.custom === 'phone') return `<span class="os-ico-art os-ico-art--phone">${PHONE_ART}${ext}</span>`;
    if (a.art) return `<span class="os-ico-art" style="background-image:url('${a.art}')">${ext}</span>`;
    return `<span class="os-ico-art os-ico-art--glyph">${svg(a.glyph)}${ext}</span>`;
  }
  /* Versão pequena do ícone (busca e menus). */
  const miniArt = id => APPS[id].art ? `<img src="${APPS[id].art}" alt="" loading="lazy" decoding="async">` : `<span class="os-mini-glyph">${svg(APPS[id].glyph)}</span>`;

  function iconHTML(id, i, opts = {}) {
    const a = APPS[id];
    if (!a) return '';
    const label = opts.short ? shortTitle(id) : appTitle(id);
    const art = artHTML(a);
    const attrs = `class="os-ico" data-app="${id}" style="--i:${i};--tilt:${a.tilt || 0}deg"`;
    if (a.kind === 'external') {
      return `<a ${attrs} href="${a.href}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)} (abre em nova aba)">${art}<span class="os-ico-label">${esc(label)}</span></a>`;
    }
    return `<button type="button" ${attrs} aria-label="${esc(label)}">${art}<span class="os-ico-label">${esc(label)}</span></button>`;
  }

  function renderShell() {
    // Esquerda: os arquivos do Guia e os apps de uso do jogador; direita: utilitários.
    $('#osIconsLeft').innerHTML = [...PAGES, 'imessage', 'acta', 'minhaficha'].map((k, i) => iconHTML(k, i)).join('');
    $('#osIconsRight').innerHTML = ['tabularium', 'notes', 'famae', 'mapa', 'papel', 'contubernium', 'praetorium'].map((k, i) => iconHTML(k, i + 2)).join('');
    // Tela inicial do celular (11/12/2026): apps agrupados por uso, em vez de 20 ícones de mesmo peso.
    // Nenhum app saiu: o que não está num grupo vai para "Ferramentas".
    const REGRAS = ['personagem', 'combate', 'magia', 'deuses', 'crafting', 'familiares', 'cursus', 'extras', 'sistema', 'roma'];
    const ROMA = ['roma-hoje', 'casa-do-lobo', 'domus', 'noctes', 'mapa', 'acta'];
    const regras = REGRAS.filter(k => PAGES.includes(k));
    const roma = ROMA.filter(k => ['mapa', 'acta'].includes(k) || PAGES.includes(k));
    const resto = PAGES.filter(k => !regras.includes(k) && !roma.includes(k));
    const grupos = [['Regras e sistema', regras], ['Roma e comunidade', roma], ['Ferramentas', [...resto, 'tabularium', 'notes', 'contubernium', 'conta', 'prefs', 'papel', 'praetorium']]];
    let n = 0;
    $('#osHomeGrid').innerHTML = grupos.filter(([, l]) => l.length).map(([t, l]) => `<h2 class="os-home-grupo">${esc(t)}</h2>` + l.map(k => iconHTML(k, n++, { short: true })).join('')).join('');
    $('#osDock').innerHTML = ['minhaficha', 'imessage', 'buscar', 'famae'].map((k, i) => iconHTML(k, i + 10, { short: true })).join('');
    if (store.get('principia_seen')) $('#osHome')?.classList.add('ja-visitou');
    const casa = $('#osHome');
    if (casa && !casa.dataset.rola) {
      casa.dataset.rola = '1';
      casa.addEventListener('scroll', () => html.classList.toggle('home-rolada', casa.scrollTop > 24), { passive: true });
    }
    $('#osReaderTabs').innerHTML = PAGES.map(k => `<button class="os-reader-tab" type="button" data-app="${k}" title="${esc(appTitle(k))}">${miniArt(k)}<span>${esc(shortTitle(k))}</span></button>`).join('');
    $('#osSpotApps').innerHTML = [...PAGES, 'minhaficha', 'famae', 'conta', 'tabularium', 'mapa', 'imessage', 'acta', 'leiame', 'notes', 'papel', 'contubernium', 'praetorium'].map(k => APPS[k].kind === 'external'
      ? `<a class="os-spot-app" href="${APPS[k].href}" target="_blank" rel="noopener noreferrer" data-app="${k}">${miniArt(k)}${esc(appTitle(k))}<span class="os-spot-ext">↗</span></a>`
      : `<button class="os-spot-app" type="button" data-app="${k}">${miniArt(k)}${esc(appTitle(k))}</button>`).join('');
    paintBadges();
  }

  /* Selos de notificação (vermelho com número) nos ícones de um app: P.api.badge('imessage', 3). */
  const BADGES = {};
  function paintBadges() {
    $$('.os-ico[data-app],.os-bar-btn[data-app]').forEach(el => {
      const n = BADGES[el.dataset.app] || 0;
      let b = el.querySelector(':scope > .os-badge, :scope > .os-ico-art > .os-badge');
      if (!n) { b?.remove(); return; }
      if (!b) {
        b = document.createElement('span');
        b.className = 'os-badge';
        b.setAttribute('aria-hidden', 'true');
        (el.querySelector(':scope > .os-ico-art') || el).append(b);
      }
      b.textContent = n > 99 ? '99+' : String(n);
    });
  }
  function badge(app, n) {
    BADGES[app] = Math.max(0, parseInt(n, 10) || 0);
    paintBadges();
    selosFora();
  }

  /* Selo fora da página (11/12/2026): no ícone do app instalado (barra de tarefas/dock, como o
     Discord), no ícone da aba e no título "(3) …". Soma os selos de todos os apps. */
  const iconeLink = document.querySelector('link[rel="icon"]');
  const iconeOriginal = iconeLink?.href || '';
  let iconeImg = null, totalFora = -1;
  const RE_TITULO = /^\(\d+\+?\) /;
  function tituloComSelo() {
    const base = document.title.replace(RE_TITULO, '');
    const t = totalFora > 0 ? `(${totalFora > 99 ? '99+' : totalFora}) ${base}` : base;
    if (document.title !== t) document.title = t;
  }
  function iconeComSelo() {
    if (!iconeLink || !iconeOriginal) return;
    if (totalFora <= 0) { iconeLink.href = iconeOriginal; return; }
    const desenhar = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      try { g.drawImage(iconeImg, 0, 0, 64, 64); } catch {}
      const txt = totalFora > 9 ? '9+' : String(totalFora);
      g.beginPath(); g.arc(44, 20, 19, 0, Math.PI * 2); g.fillStyle = '#e5172f'; g.fill();
      g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
      g.fillStyle = '#fff'; g.font = `800 ${txt.length > 1 ? 20 : 26}px Inter, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(txt, 44, 21);
      try { iconeLink.href = c.toDataURL('image/png'); } catch {}
    };
    if (iconeImg?.complete) desenhar();
    else { iconeImg = new Image(); iconeImg.onload = desenhar; iconeImg.onerror = desenhar; iconeImg.src = iconeOriginal; }
  }
  function selosFora() {
    const total = Object.values(BADGES).reduce((s, n) => s + n, 0);
    if (total === totalFora) return;
    totalFora = total;
    try {
      if ('setAppBadge' in navigator) (total ? navigator.setAppBadge(total) : navigator.clearAppBadge()).catch?.(() => {});
    } catch {}
    tituloComSelo();
    iconeComSelo();
  }
  // Se alguma parte do site trocar o título, o número volta na frente.
  const tituloEl = document.querySelector('title');
  if (tituloEl) new MutationObserver(() => { if (totalFora > 0 && !RE_TITULO.test(document.title)) tituloComSelo(); }).observe(tituloEl, { childList: true, characterData: true, subtree: true });

  /* ---------- Índice de arquivos (menus e Tabularium) ---------- */
  let archiveCache = null;
  let archiveStamp = 0;
  function invalidateArchive() { archiveStamp++; }
  /* Título visível da seção (o data-title do motor guarda palavras-chave para a busca). */
  function headingOf(el) {
    const h = el.querySelector(':scope > .section-head h2,:scope > header h2,h2,h1');
    if (!h) return '';
    const c = h.cloneNode(true);
    c.querySelectorAll('.copy-anchor-btn,.section-rule').forEach(x => x.remove());
    return c.textContent.replace(/\s+/g, ' ').trim();
  }
  function titleOf(el) {
    return headingOf(el) || el.dataset?.title?.trim() || el.id.replace(/-/g, ' ');
  }
  function parsePage(key, page) {
    const tpl = document.createElement('template');
    tpl.innerHTML = page.html || '';
    const secs = [...tpl.content.children].filter(el => el.matches('.section[id],section[id]'));
    const folder = { key, title: page.title || appTitle(key), files: [], groups: [] };
    if (key === 'deuses') {
      const deityEls = secs.filter(el => el.id.startsWith('deus-'));
      const deityName = el => (el.querySelector('.deity-title h2')?.textContent || el.dataset.title || titleOf(el)).replace(/\s+/g, ' ').trim();
      const deityMap = new Map(deityEls.map(el => [el.id, deityName(el)]));
      const groupEls = secs.filter(el => el.classList.contains('pantheon-section'));
      folder.files = secs.filter(el => !el.id.startsWith('deus-') && !el.classList.contains('pantheon-section')).map(el => ({ id: el.id, title: titleOf(el) }));
      folder.groups = groupEls.map(g => {
        const ids = [...new Set($$('a[href*="deus-"]', g).map(a => (a.getAttribute('href') || '').split(/[#:]/).pop()).filter(id => deityMap.has(id)))];
        return { id: g.id, title: titleOf(g), files: ids.map(id => ({ id, title: deityMap.get(id) })) };
      });
      const grouped = new Set(folder.groups.flatMap(g => g.files.map(f => f.id)));
      const orphans = deityEls.filter(el => !grouped.has(el.id));
      if (orphans.length) folder.groups.push({ id: 'outros', title: 'Outras divindades', files: orphans.map(el => ({ id: el.id, title: deityMap.get(el.id) })), virtual: true });
      // id do Core → slug usado nas âncoras do Guia (#deus-<slug>, <slug>-ativa-<n>).
      folder.coreSlugs = new Map(deityEls.filter(el => el.dataset.coreId).map(el => [el.dataset.coreId, el.id.replace(/^deus-/, '')]));
    } else {
      folder.files = secs.map(el => ({ id: el.id, title: titleOf(el) }));
    }
    folder.count = folder.files.length + folder.groups.reduce((n, g) => n + g.files.length + (g.virtual ? 0 : 1), 0);
    return folder;
  }
  function getArchive() {
    if (archiveCache && archiveCache.stamp === archiveStamp) return archiveCache.data;
    const pages = pagesData();
    const data = PAGES.filter(k => pages[k]).map(k => parsePage(k, pages[k]));
    archiveCache = { stamp: archiveStamp, data };
    return data;
  }
  const findFolder = key => getArchive().find(f => f.key === key);

  /* ==========================================================================
     Gerenciador de janelas
     ========================================================================== */
  const WM = (() => {
    const wins = {};
    let z = 200;
    const MIN = { reader: [640, 460], tabularium: [520, 380], leiame: [380, 320], prefs: [380, 380], papel: [360, 360], sobre: [340, 360], viewer: [320, 260], ficha: [420, 480], conta: [360, 400], famae: [380, 420], praetorium: [560, 440], notes: [460, 360], imessage: [380, 420], acta: [360, 440], contubernium: [420, 460] };
    let saved = {};
    try { saved = JSON.parse(store.get('principia_wins', '{}')) || {}; } catch { saved = {}; }
    const barH = () => isMobile() ? 0 : ($('#osBar')?.offsetHeight || 40);
    // Fichas abertas em janelas extras (ficha-2, ficha-3…) seguem as medidas da Minhas Fichas.
    const base = id => /^ficha-\d+$/.test(id) ? 'ficha' : id;

    function defaultRect(id) {
      const vw = innerWidth, vh = innerHeight, bar = barH(), g = 14;
      const extra = /^ficha-(\d+)$/.exec(id);
      if (extra) {
        // Em cascata a partir da direita, para não cobrir por inteiro a ficha principal nem a anterior.
        const k = (Number(extra[1]) - 2) % 6, dy = k * 30;
        const w = Math.round(Math.min(960, vw - g * 2)), h = Math.round(Math.min(900, vh - bar - g * 2 - dy));
        return { x: Math.max(g, Math.round(vw - w - g - k * 34)), y: bar + g + dy, w, h };
      }
      if (id === 'reader') {
        if (vw < 1100) return { x: g, y: bar + g, w: vw - g * 2, h: vh - bar - g * 2 };
        const w = Math.min(1300, vw - 236);
        return { x: Math.round((vw - w) / 2), y: bar + g, w, h: vh - bar - g * 2 };
      }
      const sizes = { tabularium: [920, 620], leiame: [580, 640], prefs: [520, 640], papel: [720, 620], sobre: [420, 560], ficha: [1240, 900], conta: [560, 760], famae: [760, 800], praetorium: [1080, 820], notes: [780, 560], imessage: [960, 680], acta: [1120, 860], contubernium: [1180, 800], viewer: [Math.min(1100, vw * .82), Math.min(860, (vh - bar) * .88)] };
      const shift = { tabularium: 26, leiame: 70, prefs: 110, sobre: 0, viewer: 0, ficha: 0, conta: -60, famae: 40, praetorium: 0 }[id] || 0;
      const [w0, h0] = sizes[id] || [620, 480];
      const w = Math.round(Math.min(w0, vw - g * 2)), h = Math.round(Math.min(h0, vh - bar - g * 2));
      return { x: Math.round((vw - w) / 2 + shift), y: Math.round(bar + Math.max(g, (vh - bar - h) / 2 - 10) + shift * .35), w, h };
    }
    function clampRect(r, id) {
      const vw = innerWidth, vh = innerHeight, bar = barH();
      const [mw, mh] = MIN[base(id)] || [320, 240];
      const w = Math.max(Math.min(mw, vw - 16), Math.min(r.w, vw - 8));
      const h = Math.max(Math.min(mh, vh - bar - 16), Math.min(r.h, vh - bar - 8));
      const x = Math.min(Math.max(r.x, -(w - 140)), vw - 140);
      const y = Math.min(Math.max(r.y, bar), vh - 56);
      return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
    }
    const maxRect = () => { const bar = barH(); return { x: 0, y: bar, w: innerWidth, h: innerHeight - bar }; };

    function apply(w) {
      // Janelas que o usuário não moveu nem redimensionou acompanham o tamanho da tela.
      if (!w.rect || !w.custom) w.rect = defaultRect(w.id);
      const r = w.max ? maxRect() : (w.rect = clampRect(w.rect, w.id));
      const s = w.el.style;
      s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px';
      w.el.classList.toggle('is-max', !!w.max);
      const maxBtn = w.el.querySelector('[data-win-action="max"]');
      if (maxBtn) { const l = w.max ? 'Restaurar' : 'Maximizar'; maxBtn.setAttribute('aria-label', l); maxBtn.title = l; }
    }
    function save() {
      const out = {};
      for (const w of Object.values(wins)) out[w.id] = { rect: w.custom ? w.rect : null, max: !!w.max, custom: !!w.custom };
      store.set('principia_wins', JSON.stringify(out));
    }
    function rectOf(src) {
      if (!src) return null;
      if (src.getBoundingClientRect) {
        const art = src.querySelector?.('.os-ico-art,.os-doc,.os-folder,img') || src;
        const r = art.getBoundingClientRect();
        return r.width && r.height ? r : null;
      }
      return src.width ? src : null;
    }
    function front(id) {
      const w = wins[id];
      if (!w) return;
      if (z > 900) {
        Object.values(wins).filter(x => x.open).sort((a, b) => (+a.el.style.zIndex || 0) - (+b.el.style.zIndex || 0)).forEach((x, i) => { x.el.style.zIndex = 200 + i; });
        z = 200 + Object.keys(wins).length;
      }
      w.el.style.zIndex = ++z;
      for (const x of Object.values(wins)) x.el.classList.toggle('is-front', x === w);
    }
    function topmost() {
      return Object.values(wins).filter(w => w.open).sort((a, b) => (+b.el.style.zIndex || 0) - (+a.el.style.zIndex || 0))[0] || null;
    }

    /* No celular a janela cobre a tela toda: parada, a tela inicial atrás dela não precisa ser desenhada
       (30/12/2026). Volta antes de qualquer animação de fechar. */
    const cobrir = sim => html.classList.toggle('janela-cobre', !!sim && isMobile() && !!topmost());
    mqMobile.addEventListener('change', () => cobrir(true));

    async function open(id, opts = {}) {
      const w = wins[id];
      if (!w) return;
      const wasOpen = w.open;
      const wasMinimized = w.minimized;
      w.minimized = false;
      w.open = true;
      if (opts.from) w.from = opts.from;
      apply(w);
      w.el.classList.add('is-open');
      w.el.removeAttribute('aria-hidden');
      front(id);
      w.onState?.(true);
      if (wasOpen || wasMinimized || reduced()) { cobrir(true); return; }
      cobrir(false);
      const to = w.el.getBoundingClientRect();
      const from = rectOf(opts.from);
      const radius = getComputedStyle(w.el).borderRadius;
      let frames, duration;
      if (from) {
        const sx = from.width / to.width, sy = from.height / to.height;
        const dx = from.left - to.left, dy = from.top - to.top;
        frames = [
          { transformOrigin: '0 0', transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: 0, borderRadius: '42px' },
          { transformOrigin: '0 0', opacity: 1, offset: .3 },
          { transformOrigin: '0 0', transform: 'none', opacity: 1, borderRadius: radius }
        ];
        duration = isMobile() ? 460 : 540;
      } else {
        frames = [{ transform: 'translateY(16px) scale(.965)', opacity: 0 }, { transform: 'none', opacity: 1 }];
        duration = 320;
      }
      await settle(w.el.animate(frames, { duration, easing: 'cubic-bezier(.2,.9,.22,1)' }), duration);
      if (w.open) cobrir(true);
    }

    async function close(id, opts = {}) {
      const w = wins[id];
      if (!w || !w.open) return;
      cobrir(false);
      w.open = false;
      w.minimized = false;
      w.onState?.(false);
      if (!reduced()) {
        const fromR = w.el.getBoundingClientRect();
        const target = opts.to !== undefined ? opts.to : w.from;
        const toR = target && target.isConnected !== false && target.offsetParent !== null ? rectOf(target) : null;
        let frames, duration;
        if (toR) {
          const sx = toR.width / fromR.width, sy = toR.height / fromR.height;
          const dx = toR.left - fromR.left, dy = toR.top - fromR.top;
          frames = [
            { transformOrigin: '0 0', transform: 'none', opacity: 1 },
            { transformOrigin: '0 0', opacity: 1, offset: .55 },
            { transformOrigin: '0 0', transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: 0, borderRadius: '42px' }
          ];
          duration = 420;
        } else {
          frames = [{ transform: 'none', opacity: 1 }, { transform: 'translateY(14px) scale(.965)', opacity: 0 }];
          duration = 220;
        }
        const anim = w.el.animate(frames, { duration, easing: 'cubic-bezier(.5,0,.75,.15)', fill: 'forwards' });
        await settle(anim, duration);
        if (!w.open) { w.el.classList.remove('is-open', 'is-front'); }
        anim.cancel();
      }
      if (w.open) return;
      w.el.classList.remove('is-open', 'is-front');
      w.el.setAttribute('aria-hidden', 'true');
      const t = topmost();
      if (t) front(t.id);
      cobrir(true);
    }

    function minimize(id) {
      const w = wins[id];
      if (!w || !w.open) return;
      if (id === 'reader') rememberMinimizedPage();
      w.open = false;
      w.minimized = true;
      w.el.classList.remove('is-open', 'is-front');
      w.el.setAttribute('aria-hidden', 'true');
      w.onState?.(false);
      const t = topmost();
      if (t) front(t.id);
      cobrir(true);
    }

    function toggleMax(id) {
      const w = wins[id];
      if (!w || isMobile()) return;
      const first = w.el.getBoundingClientRect();
      w.max = !w.max;
      apply(w);
      save();
      if (reduced() || !w.open) return;
      const last = w.el.getBoundingClientRect();
      const sx = first.width / last.width, sy = first.height / last.height;
      const dx = first.left - last.left, dy = first.top - last.top;
      w.el.animate([
        { transformOrigin: '0 0', transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` },
        { transformOrigin: '0 0', transform: 'none' }
      ], { duration: 360, easing: 'cubic-bezier(.2,.9,.22,1)' });
    }

    function setupDrag(w, handle) {
      handle.addEventListener('pointerdown', e => {
        if (e.button !== 0 || isMobile()) return;
        if (e.target.closest('button,a,input,select,textarea')) return;
        front(w.id);
        const sx = e.clientX, sy = e.clientY;
        let r0 = null, moved = false, frame = 0;
        try { handle.setPointerCapture(e.pointerId); } catch {}
        const onMove = ev => {
          const dx = ev.clientX - sx, dy = ev.clientY - sy;
          if (!moved) {
            if (Math.hypot(dx, dy) < 4) return;
            moved = true;
            if (w.max) {
              const ratio = sx / innerWidth;
              const base = w.rect || defaultRect(w.id);
              w.max = false;
              w.custom = true;
              w.rect = { ...base, x: Math.round(sx - base.w * ratio), y: barH() };
              apply(w);
            }
            r0 = { ...w.rect };
            w.el.classList.add('is-dragging');
          }
          w.rect = clampRect({ ...r0, x: r0.x + dx, y: r0.y + dy }, w.id);
          if (!frame) frame = requestAnimationFrame(() => { frame = 0; w.el.style.left = w.rect.x + 'px'; w.el.style.top = w.rect.y + 'px'; });
        };
        const onUp = ev => {
          handle.removeEventListener('pointermove', onMove);
          handle.removeEventListener('pointerup', onUp);
          handle.removeEventListener('pointercancel', onUp);
          try { handle.releasePointerCapture(ev.pointerId); } catch {}
          if (!moved) return;
          w.el.classList.remove('is-dragging');
          w.custom = true;
          apply(w);
          if (ev.clientY <= barH() + 1 && w.el.querySelector('[data-win-action="max"]')) toggleMax(w.id);
          save();
        };
        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onUp);
        handle.addEventListener('pointercancel', onUp);
      });
      handle.addEventListener('dblclick', e => {
        if (e.target.closest('button,a,input')) return;
        if (w.el.querySelector('[data-win-action="max"]')) toggleMax(w.id);
      });
    }

    function setupResize(w, grip) {
      grip.addEventListener('pointerdown', e => {
        if (e.button !== 0 || isMobile() || w.max) return;
        e.preventDefault();
        e.stopPropagation();
        front(w.id);
        try { grip.setPointerCapture(e.pointerId); } catch {}
        const sx = e.clientX, sy = e.clientY, r0 = { ...w.rect };
        const [mw, mh] = MIN[base(w.id)] || [320, 240];
        let frame = 0;
        w.el.classList.add('is-dragging');
        const onMove = ev => {
          const nw = Math.max(mw, Math.min(innerWidth - r0.x - 4, r0.w + ev.clientX - sx));
          const nh = Math.max(mh, Math.min(innerHeight - r0.y - 4, r0.h + ev.clientY - sy));
          w.rect = { ...r0, w: Math.round(nw), h: Math.round(nh) };
          if (!frame) frame = requestAnimationFrame(() => { frame = 0; w.el.style.width = w.rect.w + 'px'; w.el.style.height = w.rect.h + 'px'; });
        };
        const onUp = ev => {
          grip.removeEventListener('pointermove', onMove);
          grip.removeEventListener('pointerup', onUp);
          grip.removeEventListener('pointercancel', onUp);
          try { grip.releasePointerCapture(ev.pointerId); } catch {}
          w.el.classList.remove('is-dragging');
          w.custom = true;
          save();
        };
        grip.addEventListener('pointermove', onMove);
        grip.addEventListener('pointerup', onUp);
        grip.addEventListener('pointercancel', onUp);
      });
    }

    function register(el) {
      const id = el.dataset.win;
      const w = wins[id] = { id, el, open: false, minimized: false, max: false, rect: null, from: null, custom: false };
      if (saved[id]) { w.custom = !!(saved[id].custom && saved[id].rect); w.rect = w.custom ? saved[id].rect : null; w.max = !!saved[id].max; }
      el.setAttribute('aria-hidden', 'true');
      apply(w);
      el.addEventListener('pointerdown', () => { if (w.open) front(id); }, true);
      $$('[data-win-action]', el).forEach(b => b.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const act = b.dataset.winAction;
        if (act === 'max') return toggleMax(id);
        if (act === 'min') return minimize(id);
        if (w.onClose) return w.onClose(act);
        close(id);
      }));
      const handle = $('[data-drag]', el);
      if (handle) setupDrag(w, handle);
      const grip = $('[data-resize]', el);
      if (grip) setupResize(w, grip);
      return w;
    }

    /* Posiciona uma janela num retângulo exato (usado para colocar Ficha e Guia lado a lado). */
    function place(id, rect, animate = true) {
      const w = wins[id];
      if (!w || isMobile()) return;
      const first = w.open ? w.el.getBoundingClientRect() : null;
      w.max = false;
      w.custom = true;
      w.rect = { ...rect };
      apply(w);
      save();
      if (!animate || !first || reduced()) return;
      const last = w.el.getBoundingClientRect();
      w.el.animate([
        { transformOrigin: '0 0', transform: `translate(${first.left - last.left}px,${first.top - last.top}px) scale(${first.width / last.width},${first.height / last.height})` },
        { transformOrigin: '0 0', transform: 'none' }
      ], { duration: 380, easing: 'cubic-bezier(.2,.9,.22,1)' });
    }
    const metrics = () => ({ bar: barH(), vw: innerWidth, vh: innerHeight });

    function relayout() { for (const w of Object.values(wins)) apply(w); }
    function reset() {
      store.del('principia_wins');
      for (const w of Object.values(wins)) { w.rect = null; w.max = false; w.custom = false; apply(w); }
    }
    // Janelas criadas depois (fichas extras) saem do registro quando fecham.
    function unregister(id) { delete wins[id]; save(); }
    return { wins, register, unregister, open, close, minimize, toggleMax, front, topmost, relayout, reset, place, metrics, get: id => wins[id], isOpen: id => !!wins[id]?.open };
  })();

  $$('.os-win[data-win]').forEach(el => WM.register(el));

  /* scrollIntoView pode tentar rolar contêineres com overflow oculto; a janela nunca rola. */
  for (const el of [...$$('.os-win'), $('.os-reader-body'), document.scrollingElement].filter(Boolean)) {
    el.addEventListener('scroll', () => { if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; } }, { passive: true });
  }
  document.addEventListener('scroll', () => { const s = document.scrollingElement; if (s && (s.scrollTop || s.scrollLeft)) { s.scrollTop = 0; s.scrollLeft = 0; } }, { passive: true });

  /* ==========================================================================
     Ponte com o motor do Guia
     ========================================================================== */
  const engineLink = $('#osEngineLink');
  const parseRoute = hash => {
    if (!hash || !hash.startsWith('#page:')) return null;
    const [raw, ...rest] = hash.slice(6).split(':');
    // Links antigos (#page:sistema:…, #page:roma:…) apontam para a aba nova da seção.
    const r = EST ? EST.route(raw, rest.join(':') || null) : { key: raw, anchor: rest.join(':') || null };
    return { key: pagesData()[r.key] ? r.key : HOME, anchor: r.anchor };
  };
  const engineKey = () => (/\bpage-([a-z0-9-]+)/.exec(content.className) || [])[1] || null;

  /* Dispara a navegação do próprio motor (o clique é tratado por app-v24.js). */
  function engineGo(key, anchor) {
    const samePage = engineKey() === key;
    engineLink.setAttribute('href', samePage && anchor ? '#' + anchor : `#page:${key}${anchor ? ':' + anchor : ''}`);
    engineLink.click();
  }

  let renderMarker = null;
  let afterRenderBusy = false;
  /* Detecta uma nova renderização de página (o motor troca todo o innerHTML). */
  function checkRender() {
    const marker = content.querySelector(':scope > .section[id],:scope > section[id]') || content.firstElementChild;
    if (!marker || marker === renderMarker) return false;
    renderMarker = marker;
    onRendered();
    return true;
  }
  let renderQueued = false;
  const queueRenderCheck = () => {
    if (renderQueued) return;
    renderQueued = true;
    // rAF não roda em abas em segundo plano: o timer garante a checagem mesmo assim.
    const run = () => { if (!renderQueued) return; renderQueued = false; checkRender(); };
    requestAnimationFrame(run);
    setTimeout(run, 120);
  };
  new MutationObserver(queueRenderCheck).observe(content, { childList: true });

  function onRendered() {
    const key = engineKey();
    try { window.dispatchEvent(new CustomEvent('principia:rendered', { detail: { key } })); } catch {}
    // Na área de trabalho, o motor renderiza uma página em segundo plano; o título da aba do
    // navegador continua sendo o do Guia (e nunca o de uma página antiga oculta).
    if (!WM.isOpen('reader') || EST?.hidden.includes(key)) document.title = 'Guia da Duodécima';
    if (key) setActive(key);
    markZoomable();
    updateSections();
    if (WM.isOpen('reader') && !afterRenderBusy) enterContent();
  }

  function enterContent() {
    if (reduced()) return;
    content.classList.remove('os-enter');
    void content.offsetWidth;
    content.classList.add('os-enter');
    clearTimeout(enterContent.t);
    enterContent.t = setTimeout(() => content.classList.remove('os-enter'), 1400);
    setupReveal();
  }

  let revealIO = null;
  function setupReveal() {
    revealIO?.disconnect();
    revealIO = null;
    if (reduced() || !('IntersectionObserver' in window)) return;
    // As posições vêm do próprio observador: medir cada seção aqui obrigava o navegador a montar a página inteira.
    const vistos = new WeakSet();
    revealIO = new IntersectionObserver(entries => {
      for (const en of entries) {
        const el = en.target;
        if (!vistos.has(el)) {
          vistos.add(el);
          const quadro = en.rootBounds;
          if (quadro && en.boundingClientRect.top > quadro.top + scroller.clientHeight * 1.02) el.classList.add('os-reveal');
          else revealIO?.unobserve(el);
        } else if (en.isIntersecting) { el.classList.add('is-in'); revealIO?.unobserve(el); }
      }
    }, { root: scroller, rootMargin: '0px 0px -8% 0px', threshold: 0 });
    for (const el of content.children) {
      if (el.hidden || el.classList.contains('is-in') || !el.matches('.section,section,.rules-section,.paper-card')) continue;
      revealIO.observe(el);
    }
  }

  function markZoomable() {
    const skip = '.section-banner-img,.opening-visual,.pantheon-art,.rules-banner img,.rules-page-banner img,.system-hero-media img,.guide-page-hero img,.section-visual img,[aria-hidden="true"] img,summary img,a img,button img';
    for (const img of content.querySelectorAll('img')) {
      if (img.matches(skip)) continue;
      img.classList.add('os-zoomable');
    }
  }

  /* ---------- Rotas ---------- */
  let opening = false;
  let closingReader = false;
  let currentKey = null;

  function setActive(key) {
    if (!key) return;
    currentKey = key;
    $('#osReaderTitle').textContent = EST?.hidden.includes(key) ? 'Guia da Duodécima' : appTitle(key);
    $('#osSplashImg').src = APPS[key]?.art || ICON('sistema');
    $('#osSplashTitle').textContent = appTitle(key);
    updateRunning();
  }

  const minimizedPages = new Map();
  const windowLabel = w => w.label ? String(typeof w.label === 'function' ? w.label() : w.label) : w.id === 'reader' ? (appTitle(currentKey || HOME)) : ({tabularium:'Tabularium', notes:'Notae', ficha:'Minhas Fichas', prefs:'Preferências', papel:'Papel de parede', leiame:'Leia-me', sobre:'Sobre', viewer:'Imagem', conta:'Minha Conta', famae:'Tabula Famae', praetorium:'Praetorium', acta:'Acta Diurna', imessage:'iMessage', contubernium:'Mesa'}[w.id] || w.id);
  // Minimizadas aparecem na barra de cima pelo nome e ícone, como uma barra de tarefas;
  // as que não cabem ficam no "+N", que abre a lista completa.
  const appDaJanela = id => Object.keys(APPS).find(k => APPS[k].kind === 'win' && APPS[k].win === id) || null;
  let taskbar = null;
  function renderTaskbar(itens) {
    const counter = $('#osMinimizedCount');
    if (!counter) return;
    if (!taskbar) {
      taskbar = document.createElement('div');
      taskbar.className = 'os-taskbar';
      taskbar.id = 'osTaskbar';
      taskbar.setAttribute('role', 'group');
      taskbar.setAttribute('aria-label', 'Janelas minimizadas');
      counter.before(taskbar);
    }
    const vis = itens.slice(0, isMobile() ? 1 : 4);
    taskbar.innerHTML = vis.map(it => `<button class="os-task" type="button" data-action="${it.acao}" ${it.attr} title="Voltar para ${esc(it.nome)}" aria-label="Voltar para ${esc(it.nome)}">${it.app ? miniArt(it.app) : `<span class="os-mini-glyph">${svg('open')}</span>`}<span>${esc(it.nome)}</span></button>`).join('');
    const resto = itens.length - vis.length;
    counter.hidden = resto <= 0;
    counter.textContent = '+' + resto;
    counter.title = `Mais ${resto} minimizada(s)`;
    counter.setAttribute('aria-label', counter.title);
  }
  function updateRunning() {
    const minimized = Object.values(WM.wins).filter(w => w.minimized && w.id !== 'reader');
    renderTaskbar([
      ...[...minimizedPages.keys()].map(k => ({ nome: shortTitle(k), app: APPS[k] ? k : null, acao: 'restore-page', attr: `data-page-key="${esc(k)}"` })),
      ...minimized.map(w => ({ nome: windowLabel(w), app: w.app || appDaJanela(w.id), acao: 'restore-window', attr: `data-window-id="${esc(w.id)}"` }))
    ]);
    const readerOpen = WM.isOpen('reader');
    $$('.os-ico[data-app]').forEach(ic => {
      const id = ic.dataset.app;
      const a = APPS[id];
      let on = false;
      if (a?.kind === 'page') on = (readerOpen && currentKey === id) || minimizedPages.has(id);
      else if (a?.kind === 'win') on = Object.values(WM.wins).some(w => (w.id === a.win || w.app === id) && (w.open || w.minimized));
      ic.classList.toggle('is-running', on);
    });
    $$('#osReaderTabs [data-app]').forEach(b => {
      const active = b.dataset.app === currentKey;
      b.classList.toggle('is-current', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
      if (active && readerOpen) {
        const nav = b.parentElement;
        const x = b.offsetLeft - nav.offsetLeft;
        if (x < nav.scrollLeft) nav.scrollLeft = x;
        else if (x + b.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = x + b.offsetWidth - nav.clientWidth;
      }
    });
  }

  function iconFor(key) {
    const sel = isMobile() ? `#osHomeGrid [data-app="${key}"],#osDock [data-app="${key}"]` : `#osIconsLeft [data-app="${key}"],#osIconsRight [data-app="${key}"]`;
    return $$(sel).find(el => el.offsetParent !== null) || null;
  }

  const readingPositions = new Map();
  function rememberMinimizedPage() {
    const key = engineKey();
    if (!key) return;
    const route = parseRoute(location.hash);
    const position = scroller.scrollTop;
    readingPositions.set(key, position);
    minimizedPages.set(key, { anchor: route?.key === key ? route.anchor : null, position });
  }
  function restoreMinimizedPage(key) {
    const saved = minimizedPages.get(key);
    if (!saved) return;
    return openPage(key, null);
  }
  async function openPage(key, anchor = null, opts = {}) {
    if (EST) ({ key, anchor } = EST.route(key, anchor));
    if (!pagesData()[key]) key = HOME;
    const previousKey = engineKey();
    const savedPage = minimizedPages.get(key);
    minimizedPages.delete(key);
    if (savedPage) readingPositions.set(key, savedPage.position);
    if (previousKey && previousKey !== key && (WM.isOpen('reader') || WM.get('reader')?.minimized)) readingPositions.set(previousKey, scroller.scrollTop);
    const restoreReading = () => { if (!anchor && (previousKey !== key || savedPage) && readingPositions.has(key)) { const y = readingPositions.get(key); requestAnimationFrame(() => { if (engineKey() === key) scroller.scrollTop = y; }); } };
    closeMenus();
    closeSpot();
    const r = WM.get('reader');
    if (r.minimized && engineKey() === key && !anchor) { await WM.open('reader'); restoreReading(); return; }
    if (!r.open) {
      opening = true;
      afterRenderBusy = true;
      const needsRender = engineKey() !== key || !!anchor || !parseRoute(location.hash);
      const willRender = engineKey() !== key || !!anchor;
      setActive(key);
      if (willRender && !reduced()) reader.classList.add('is-loading');
      const anim = WM.open('reader', { from: opts.from || iconFor(key) });
      // Renderiza enquanto a janela abre, sem atraso artificial adicional.
      if (needsRender) {
        if (willRender) engineGo(key, anchor);
        else { history.pushState({ key, anchor: null, scrollY: scroller.scrollTop }, '', `#page:${key}`); document.title = `${appTitle(key)} · Guia da Duodécima`; }
      }
      checkRender();
      await anim;
      afterRenderBusy = false;
      if (willRender) enterContent();
      reader.classList.remove('is-loading');
      opening = false;
      updateRunning();
      if (anchor) scrollToAnchorSoon(anchor);
      else restoreReading();
      return;
    }
    WM.front('reader');
    const sameKey = engineKey() === key;
    if (sameKey && !anchor) { pulseWindow(reader); return; }
    if (sameKey && anchor) { engineGo(key, anchor); return; }
    opening = true;
    afterRenderBusy = true;
    if (!reduced()) { scroller.classList.add('is-switching'); }
    engineGo(key, anchor);
    checkRender();
    scroller.classList.remove('is-switching');
    afterRenderBusy = false;
    enterContent();
    opening = false;
    if (anchor) scrollToAnchorSoon(anchor);
    else restoreReading();
  }

  /* Garante que a âncora fique visível depois que a janela abre (o motor pode ainda estar
     aplicando o foco da divindade ou a rolagem suave, remonta
     a página quando o Core chega, e a altura muda com as fontes).
     Rola só o leitor: scrollIntoView também move a janela, que volta a zero e desfaz o caminho.
     Para assim que a pessoa mexe na página. */
  let soltarAncora = null;
  function scrollToAnchorSoon(anchor) {
    soltarAncora?.();
    const tryScroll = () => {
      const t = content.querySelector('#' + CSS.escape(anchor));
      if (!t || t.offsetParent === null) return false;
      const top = t.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      const folga = t.matches('details') ? Math.max(0, (scroller.clientHeight - t.offsetHeight) / 2) : parseFloat(getComputedStyle(t).scrollMarginTop) || 0;
      if (Math.abs(top - folga) <= 40 || (t.matches('details') && top > 0 && top < scroller.clientHeight * .6)) return true;
      scroller.scrollTo({ top: scroller.scrollTop + top - folga, behavior: 'instant' });
      return true;
    };
    const gestos = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    const inicio = performance.now();
    const relogio = setInterval(() => { if (performance.now() - inicio > 12000) return soltar(); tryScroll(); }, 300);
    const primeira = setTimeout(tryScroll, 140);
    const soltar = () => {
      clearInterval(relogio);
      clearTimeout(primeira);
      gestos.forEach(g => window.removeEventListener(g, soltar, true));
      if (soltarAncora === soltar) soltarAncora = null;
    };
    soltarAncora = soltar;
    gestos.forEach(g => window.addEventListener(g, soltar, { capture: true, passive: true }));
  }

  function pulseWindow(el) {
    if (reduced()) return;
    el.animate([{ transform: 'none' }, { transform: 'scale(1.006)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }

  async function closeReader(opts = {}) {
    if (!WM.isOpen('reader') || closingReader) return;
    closingReader = true;
    if (!opts.fromRoute && parseRoute(location.hash)) history.pushState({ os: 'desktop' }, '', location.pathname + location.search);
    document.title = 'Guia da Duodécima';
    $('#sidebar')?.classList.remove('open');
    $('#scrim')?.classList.remove('show');
    await WM.close('reader', { to: iconFor(currentKey) });
    closingReader = false;
    updateRunning();
  }

  WM.get('reader').onClose = () => closeReader();
  WM.get('reader').onState = () => updateRunning();

  function onRoute() {
    const r = parseRoute(location.hash);
    if (r) {
      if (!WM.isOpen('reader') && !opening && !WM.get('reader')?.minimized) {
        setActive(r.key);
        WM.open('reader', { from: null }).then(() => { updateRunning(); if (r.anchor) scrollToAnchorSoon(r.anchor); });
        enterContent();
      }
      closeSpot();
    } else if (WM.isOpen('reader') && !opening && !closingReader) {
      closeReader({ fromRoute: true });
    }
    queueRenderCheck();
    updateCrumb();
  }
  window.addEventListener('principia:route', () => queueMicrotask(onRoute));
  window.addEventListener('popstate', () => setTimeout(onRoute, 0));

  /* ---------- Seções, migalhas e progresso ---------- */
  const crumbSec = $('#osCrumbSection');
  const copyBtn = $('#osCopyLink');
  function currentSection() {
    const a = $('#sectionNav a.active');
    if (a) return { text: a.textContent.trim(), id: a.dataset.sectionId || '' };
    const r = parseRoute(location.hash);
    if (r?.anchor) {
      const el = content.querySelector('#' + CSS.escape(r.anchor));
      if (el) {
        const deity = el.closest('.deity-detail');
        const head = deity?.querySelector('.deity-title h2') || el.querySelector('h2,h3,summary strong');
        let name = '';
        if (head) { const c = head.cloneNode(true); c.querySelectorAll('.copy-anchor-btn').forEach(x => x.remove()); name = c.textContent; }
        if (!name) name = el.dataset.title || '';
        return { text: name.replace(/\s+/g, ' ').trim(), id: r.anchor };
      }
    }
    return { text: '', id: '' };
  }
  function updateCrumb() {
    const cur = currentSection();
    const text = cur.text;
    copyBtn.dataset.copyAnchor = cur.id;
    if (crumbSec.textContent === text) return;
    if (reduced() || !crumbSec.textContent) { crumbSec.textContent = text; return; }
    crumbSec.classList.add('is-swap');
    clearTimeout(updateCrumb.t);
    updateCrumb.t = setTimeout(() => { crumbSec.textContent = text; crumbSec.classList.remove('is-swap'); }, 160);
  }
  /* Rotula os links do painel com o título visível de cada seção. */
  function relabelSectionNav() {
    for (const a of $$('#sectionNav a[data-section-id]')) {
      if (a.dataset.osLabel === a.dataset.sectionId) continue;
      const sec = content.querySelector('#' + CSS.escape(a.dataset.sectionId));
      const label = sec ? headingOf(sec) : '';
      a.dataset.osLabel = a.dataset.sectionId;
      if (label && label !== a.textContent.trim()) { a.title = a.textContent.trim(); a.textContent = label; }
    }
  }
  /* Capítulos do painel "Nesta página": agrupam as seções longas sem mudar a ordem nem os links.
     A chave é o id da primeira seção de cada capítulo. */
  const NAV_CHAPTERS = {
    personagem: { poderes: 'Quem é', criacao: 'Como funciona', estrangeiros: 'Além de Roma', 'boas-praticas': 'Mesa' },
    deuses: { panteoes: 'Panteão', afinidade: 'Afinidade & Devoção', 'dii-regales': 'Os grupos' },
    sistema: { poderes: 'Personagem', criacao: 'Mecânicas', hierarquia: 'Roma', familiares: 'Outros sistemas' },
    combate: { rolagens: 'Rolagens e turno', furtividade: 'Situações de combate', condicoes: 'Estados e morte' },
    magia: { introducao: 'Fundamentos', circulos: 'Círculos e conjuração', rituais: 'Práticas arcanas', 'alta-magia': 'Limites' },
    roma: { 'situacao-atual-roma': 'Agora', 'casa-lobo': 'Trajetória', 'mapa-acampamento': 'O Acampamento', estrangeiros: 'Além de Roma', liderancas: 'Roma hoje', 'juramentos-orcus': 'Religio' }
  };
  function groupSectionNav() {
    const nav = $('#sectionNav');
    const map = NAV_CHAPTERS[engineKey()];
    const links = $$('#sectionNav a[data-section-id]');
    const stamp = engineKey() + ':' + links.length;
    const wanted = !!map && links.length >= 6;
    if (nav.dataset.osGroups === stamp && (!wanted || nav.querySelector('.os-secnav-group'))) return;
    nav.querySelectorAll('.os-secnav-group').forEach(g => g.remove());
    nav.dataset.osGroups = stamp;
    if (!wanted) return;
    for (const a of links) {
      const label = map[a.dataset.sectionId];
      if (!label) continue;
      const g = document.createElement('div');
      g.className = 'os-secnav-group';
      g.setAttribute('role', 'presentation');
      g.textContent = label;
      a.before(g);
    }
  }
  new MutationObserver(() => { relabelSectionNav(); groupSectionNav(); updateCrumb(); }).observe($('#sectionNav'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });

  /* "Início da página" no painel e "Voltar ao topo" no fim das pesquisas da Noctes. */
  document.addEventListener('click', e => {
    if (!e.target.closest?.('[data-ir-topo]')) return;
    $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show');
    $('#menuBtn')?.setAttribute('aria-expanded', 'false');
    $('#toTop').click();
  });

  function updateSections() {
    const n = $$('#sectionNav a[data-section-id]').length;
    $('#osSideCount').textContent = n ? String(n) : '';
    $('#osSbSections').textContent = n ? `${n} ${n === 1 ? 'seção' : 'seções'}` : '';
  }

  /* Segurança: ao parar de rolar, nada que já passou pela tela fica escondido. */
  let revealSweepT = 0;
  function revealSweep() {
    // Tudo que vem antes da última seção já mostrada também passou pela tela.
    const todas = [...content.querySelectorAll(':scope > .os-reveal')];
    const ultima = todas.findLastIndex ? todas.findLastIndex(el => el.classList.contains('is-in')) : todas.map(el => el.classList.contains('is-in')).lastIndexOf(true);
    for (const el of todas.slice(0, Math.max(0, ultima))) if (!el.classList.contains('is-in')) { el.classList.add('is-in'); revealIO?.unobserve(el); }
  }
  let progFrame = 0;
  // --progress fica só na barra: uma variável na janela inteira obrigava o navegador a recalcular o estilo
  // de tudo a cada quadro de rolagem (a página dos deuses tem dezenas de milhares de elementos).
  const progBar = reader.querySelector('.os-progress');
  const progLabel = $('#osSbProgress');
  scroller.addEventListener('scroll', () => {
    clearTimeout(revealSweepT);
    revealSweepT = setTimeout(revealSweep, 260);
    if (progFrame) return;
    progFrame = requestAnimationFrame(() => {
      progFrame = 0;
      const max = scroller.scrollHeight - scroller.clientHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, scroller.scrollTop / max)) : 0;
      (progBar || reader).style.setProperty('--progress', p.toFixed(4));
      const txt = `${Math.round(p * 100)}% lido`;
      if (progLabel.textContent !== txt) progLabel.textContent = txt;
    });
  }, { passive: true });

  /* Espelha o selo do Core na barra de status da janela. */
  const coreStatus = $('#coreStatus');
  const sbCore = $('#osSbCore');
  function mirrorCore() {
    sbCore.className = coreStatus.className;
    sbCore.innerHTML = coreStatus.innerHTML;
  }
  new MutationObserver(mirrorCore).observe(coreStatus, { childList: true, subtree: true, attributes: true });
  mirrorCore();

  /* ---------- Visualizador de imagens ---------- */
  const viewerBody = $('#osViewerBody');
  const viewerImg = $('#osViewerImg');
  content.addEventListener('click', e => {
    const img = e.target.closest('img.os-zoomable');
    if (!img || e.defaultPrevented) return;
    e.preventDefault();
    viewerImg.src = img.currentSrc || img.src;
    viewerImg.alt = img.alt || '';
    $('#osViewerTitle').textContent = img.alt || 'Imagem';
    viewerBody.classList.remove('is-actual');
    viewerBody.scrollTo(0, 0);
    WM.open('viewer', { from: img });
  });
  // Abre uma imagem qualquer no visualizador (usado pelo menu Mapas).
  function verImagem(src, titulo) {
    viewerImg.src = src;
    viewerImg.alt = titulo || '';
    $('#osViewerTitle').textContent = titulo || 'Imagem';
    viewerBody.classList.remove('is-actual');
    viewerBody.scrollTo(0, 0);
    WM.open('viewer');
  }
  viewerBody.addEventListener('click', e => {
    if (e.target !== viewerImg) return;
    const actual = viewerBody.classList.toggle('is-actual');
    if (actual) {
      const r = viewerImg.getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      requestAnimationFrame(() => viewerBody.scrollTo({ left: viewerImg.offsetWidth * fx - viewerBody.clientWidth / 2, top: viewerImg.offsetHeight * fy - viewerBody.clientHeight / 2 }));
    }
  });

  /* ==========================================================================
     Busca (Spotlight) — usa o índice e os resultados do próprio motor
     ========================================================================== */
  const spotSuggest = $('#osSpotSuggest');
  let spotReturnFocus = null;
  function openSpot() {
    closeMenus();
    if (!spot.classList.contains('is-open')) {
      spotReturnFocus = document.activeElement;
      spot.classList.add('is-open');
      spot.setAttribute('aria-hidden', 'false');
    }
    spotSuggest.hidden = searchInput.value.trim().length >= 2;
    searchInput.focus({ preventScroll: true });
    searchInput.select();
  }
  function closeSpot() {
    if (!spot.classList.contains('is-open')) return;
    spot.classList.remove('is-open');
    spot.setAttribute('aria-hidden', 'true');
    if (searchInput.value) { searchInput.value = ''; searchInput.dispatchEvent(new Event('input')); }
    searchInput.blur();
    if (spotReturnFocus?.isConnected && !WM.isOpen('reader')) spotReturnFocus.focus?.({ preventScroll: true });
    spotReturnFocus = null;
  }
  spot.addEventListener('pointerdown', e => { if (e.target === spot) closeSpot(); });
  searchInput.addEventListener('focus', () => { if (!spot.classList.contains('is-open')) openSpot(); });
  searchInput.addEventListener('input', () => { spotSuggest.hidden = searchInput.value.trim().length >= 2; });
  searchInput.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeSpot(); return; }
    if (e.key === 'Enter') {
      const results = $('#searchResults');
      if (!results.hidden && !results.querySelector('.search-result.is-active')) results.querySelector('.search-result')?.click();
    }
  });

  /* ==========================================================================
     Menus da barra superior
     ========================================================================== */
  let openMenu = null;
  function menuItems(name) {
    if (name === 'principia') {
      return `
        <button class="os-dd-item" type="button" role="menuitem" data-app="sobre">${svg('info')}Sobre este terminal</button>
        <button class="os-dd-item" type="button" role="menuitem" data-app="prefs">${svg('gear')}Preferências…</button>
        <button class="os-dd-item" type="button" role="menuitem" data-app="papel">${svg('imagem')}Papel de parede…</button>
        <button class="os-dd-item" type="button" role="menuitem" data-app="leiame">${svg('note')}Leia-me</button>
        <button class="os-dd-item" type="button" role="menuitem" data-app="notes">${svg('quill')}Notae · Bloco de notas</button>
        <button class="os-dd-item" type="button" role="menuitem" data-app="tabularium">${svg('folder')}Tabularium</button>
        <button class="os-dd-item" type="button" role="menuitem" data-app="minhaficha"><img src="${APPS.minhaficha.art}" alt="">Minhas Fichas</button>
        <button class="os-dd-item" type="button" role="menuitem" data-app="imessage">${svg('phone')}iMessage</button>
        <div class="os-dd-sep" role="separator"></div>
        <button class="os-dd-item" type="button" role="menuitem" data-action="desktop">${svg('desktop')}Mostrar área de trabalho</button>
        <button class="os-dd-item" type="button" role="menuitem" data-action="reboot">${svg('power')}Reiniciar terminal</button>`;
    }
    if (name === 'mapas') {
      const MAPAS = [['assets/mapa-acampamento.webp', 'Mapa do Acampamento'], ['assets/nazzano/mapa-nazzano.webp', 'Mapa de Nazzano'], ['assets/mapa-panteoes.webp', 'Influência dos panteões']];
      const r = APPS.mapa.route;
      return MAPAS.map(([src, t]) => `<button class="os-dd-item" type="button" role="menuitem" data-action="ver-mapa" data-src="${src}" data-titulo="${esc(t)}"><img src="${src}" alt="" loading="lazy" decoding="async">${esc(t)}</button>`).join('') +
        `<div class="os-dd-sep" role="separator"></div><button class="os-dd-item" type="button" role="menuitem" data-go="${r[0]}|${r[1]}">${svg('open')}O Acampamento no Guia</button>`;
    }
    if (name === 'minimized') {
      return [...minimizedPages.keys()].map(key => `<button class="os-dd-item" type="button" role="menuitem" data-action="restore-page" data-page-key="${esc(key)}">${svg('open')}${esc(appTitle(key))}</button>`).join('') + Object.values(WM.wins).filter(w => w.minimized && w.id !== 'reader').map(w => `<button class="os-dd-item" type="button" role="menuitem" data-action="restore-window" data-window-id="${esc(w.id)}">${svg('open')}${esc(windowLabel(w))}</button>`).join('');
    }
    if (name === 'clock') {
      const d = new Date();
      const full = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const first = new Date(d.getFullYear(), d.getMonth(), 1).getDay();
      const count = new Date(d.getFullYear(), d.getMonth()+1, 0).getDate();
      const month = d.toLocaleDateString('pt-BR', {month:'long',year:'numeric'});
      const cells = Array.from({length:first}, () => '<span></span>').concat(Array.from({length:count}, (_,i) => `<span${i+1===d.getDate()?' class="is-today" aria-current="date"':''}>${i+1}</span>`)).join('');
      return `<div class="os-dd-cal"><small>CALENDÁRIO ROMANO</small><b>${esc(romanDate(d))} ${roman(d.getFullYear())}</b><p>${esc(full)}<br>ano ${roman(d.getFullYear() + 753)} ab urbe condita</p><div class="os-cal-month">${esc(month)}</div><div class="os-cal-grid" aria-label="${esc(month)}">${['D','S','T','Q','Q','S','S'].map(x=>'<strong>'+x+'</strong>').join('')}${cells}</div></div>`;
    }
    if (name === 'all') {
      return `<div class="os-dd-label">Arquivos do Guia</div>` +
        PAGES.map(k => `<button class="os-dd-item" type="button" role="menuitem" data-app="${k}"><img src="${APPS[k].art}" alt="">${esc(appTitle(k))}<em>${findFolder(k)?.count ?? ''}</em></button>`).join('') +
        `<div class="os-dd-sep" role="separator"></div>
         <button class="os-dd-item" type="button" role="menuitem" data-app="tabularium">${svg('folder')}Tabularium<em>todas as seções</em></button>
         <button class="os-dd-item" type="button" role="menuitem" data-app="mapa"><img src="${APPS.mapa.art}" alt="">Mapas</button>`;
    }
    if (name.startsWith('app:')) {
      const key = name.slice(4);
      const f = findFolder(key);
      const label = { sistema: 'ARCHIVVM · SISTEMA', crafting: 'ARS · PRODUÇÃO', roma: 'ROMA · LORE', domus: 'ROMA · MEMORIAE', noctes: 'BIBLIOTHECA', magia: 'ARS ARCANA', deuses: 'PANTHEON · ROMA', combate: 'ARCHIVVM' }[key] || 'ARCHIVVM';
      let out = `<div class="os-dd-head"><img src="${APPS[key].art}" alt=""><div><small>${esc(label)}</small><b>${esc(appTitle(key))}</b></div></div>
        <button class="os-dd-item os-dd-item--primary" type="button" role="menuitem" data-app="${key}">${svg('open')}Abrir ${esc(appTitle(key))}</button>
        <div class="os-dd-sep" role="separator"></div>`;
      if (!f) return out;
      if (f.files.length) {
        out += `<div class="os-dd-label">Seções</div>` + f.files.map((s, i) => `<button class="os-dd-item" type="button" role="menuitem" data-go="${key}|${esc(s.id)}"><i>${roman(i + 1)}</i>${esc(s.title)}</button>`).join('');
      }
      for (const g of f.groups) {
        out += `<div class="os-dd-label">${esc(g.title)}</div>`;
        if (!g.virtual) out += `<button class="os-dd-item" type="button" role="menuitem" data-go="${key}|${esc(g.id)}"><i>·</i>Visão geral</button>`;
        out += g.files.map(s => `<button class="os-dd-item" type="button" role="menuitem" data-go="${key}|${esc(s.id)}"><i>·</i>${esc(s.title)}</button>`).join('');
      }
      return out;
    }
    return '';
  }

  function showMenu(trigger, focusFirst = false) {
    const name = trigger.dataset.menu;
    if (openMenu) openMenu.trigger.setAttribute('aria-expanded', 'false');
    dropdown.innerHTML = menuItems(name);
    dropdown.hidden = false;
    dropdown.setAttribute('aria-label', trigger.textContent.trim() || 'Menu');
    dropdown.scrollTop = 0;
    const r = trigger.getBoundingClientRect();
    dropdown.style.top = Math.round(r.bottom + 6) + 'px';
    const w = dropdown.offsetWidth;
    const alignRight = name === 'clock' || name === 'minimized';
    let left = alignRight ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, innerWidth - w - 8));
    dropdown.style.left = left + 'px';
    dropdown.style.transformOrigin = alignRight ? 'top right' : 'top left';
    dropdown.style.animation = 'none';
    void dropdown.offsetWidth;
    dropdown.style.animation = '';
    trigger.setAttribute('aria-expanded', 'true');
    openMenu = { name, trigger };
    if (focusFirst) dropdown.querySelector('.os-dd-item')?.focus();
  }
  function closeMenus(restoreFocus = false) {
    if (!openMenu) return;
    openMenu.trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) openMenu.trigger.focus();
    openMenu = null;
    dropdown.hidden = true;
  }
  const bar = $('#osBar');
  bar.addEventListener('click', e => {
    const t = e.target.closest('[data-menu]');
    if (!t) return;
    e.preventDefault();
    if (openMenu?.trigger === t) closeMenus();
    else showMenu(t, e.detail === 0);
  });
  bar.addEventListener('pointerover', e => {
    const t = e.target.closest('[data-menu]');
    if (t && openMenu && openMenu.trigger !== t && e.pointerType === 'mouse' && t.dataset.menu !== 'clock' && openMenu.name !== 'clock') showMenu(t);
  });
  document.addEventListener('pointerdown', e => {
    if (openMenu && !e.target.closest('.os-dropdown,[data-menu]')) closeMenus();
  }, true);
  dropdown.addEventListener('keydown', e => {
    const items = $$('.os-dd-item', dropdown);
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenus(true); }
    else if (e.key === 'Tab') closeMenus();
  });

  /* ==========================================================================
     Tabularium (explorador de arquivos)
     ========================================================================== */
  const TAB = { path: [], filter: '' };
  const tree = $('#osTree');
  const files = $('#osFiles');
  const filesPath = $('#osFilesPath');
  const filter = $('#osFilter');
  const fileHTML = (key, id, title, sub) => `<button class="os-file" type="button" role="listitem" data-go="${key}|${esc(id)}"><span class="os-doc"><i></i></span><span>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
  const folderHTML = (path, title, count) => `<button class="os-file" type="button" role="listitem" data-tpath="${esc(path)}"><span class="os-folder"></span><span>${esc(title)}<small>${count} ${count === 1 ? 'item' : 'itens'}</small></span></button>`;
  function renderTabularium() {
    const data = getArchive();
    const total = data.reduce((n, f) => n + f.count, 0);
    const [k0, k1] = TAB.path;
    tree.innerHTML = `<button type="button" data-tpath="" aria-current="${!k0}">${svg('folder')}Todos<em>${total}</em></button>` +
      data.map(f => `<button type="button" data-tpath="${f.key}" aria-current="${k0 === f.key && !k1}"><img src="${APPS[f.key].art}" alt="">${esc(f.title)}<em>${f.count}</em></button>` +
        (f.key === k0 && f.groups.length ? f.groups.map(g => `<button class="os-tree-sub" type="button" data-tpath="${f.key}/${g.id}" aria-current="${k1 === g.id}">${esc(g.title)}<em>${g.files.length}</em></button>`).join('') : '')).join('');
    const q = norm(TAB.filter);
    let items = '';
    let crumbs = `<b>Tabularium</b>`;
    if (q) {
      const hits = [];
      for (const f of data) {
        for (const s of f.files) if (norm(s.title).includes(q)) hits.push(fileHTML(f.key, s.id, s.title, f.title));
        for (const g of f.groups) {
          if (!g.virtual && norm(g.title).includes(q)) hits.push(fileHTML(f.key, g.id, g.title, f.title));
          for (const s of g.files) if (norm(s.title).includes(q)) hits.push(fileHTML(f.key, s.id, s.title, `${f.title} · ${g.title}`));
        }
      }
      items = hits.join('') || `<div class="os-files-empty">Nenhum arquivo com “${esc(TAB.filter)}”.</div>`;
      crumbs += ` / busca`;
    } else if (!k0) {
      items = data.map(f => folderHTML(f.key, f.title, f.count)).join('');
    } else {
      const f = data.find(x => x.key === k0);
      if (f) {
        crumbs += ` / ${esc(f.title)}`;
        if (k1) {
          const g = f.groups.find(x => x.id === k1);
          if (g) {
            crumbs += ` / ${esc(g.title)}`;
            items = (g.virtual ? '' : fileHTML(f.key, g.id, `${g.title} — visão geral`)) + g.files.map(s => fileHTML(f.key, s.id, s.title)).join('');
          }
        } else {
          items = f.files.map(s => fileHTML(f.key, s.id, s.title)).join('') + f.groups.map(g => folderHTML(`${f.key}/${g.id}`, g.title, g.files.length)).join('');
        }
      }
    }
    filesPath.innerHTML = crumbs;
    files.innerHTML = items;
  }
  tree.addEventListener('click', e => {
    const b = e.target.closest('[data-tpath]');
    if (!b) return;
    TAB.path = b.dataset.tpath ? b.dataset.tpath.split('/') : [];
    TAB.filter = '';
    filter.value = '';
    renderTabularium();
  });
  files.addEventListener('click', e => {
    const b = e.target.closest('[data-tpath]');
    if (!b) return;
    TAB.path = b.dataset.tpath.split('/');
    renderTabularium();
    files.querySelector('.os-file')?.focus({ preventScroll: true });
  });
  filter.addEventListener('input', () => { TAB.filter = filter.value; renderTabularium(); });

  /* ==========================================================================
     Sobre e Preferências
     ========================================================================== */
  function renderAbout() {
    const st = window.DUODECIMA_CORE_STATE || {};
    const core = st.status === 'online' ? `CORE ${st.version || ''}` : st.status === 'fallback' ? `SNAPSHOT ${st.version || 'LOCAL'}` : 'sincronizando…';
    const data = getArchive();
    const sections = data.reduce((n, f) => n + f.count, 0);
    const rows = [
      ['Interface', PAGES.length + ' arquivos'],
      ['Guia', 'v2.8.2'],
      ['Regras', core.trim()],
      ['Arquivos', String(data.length)],
      ['Seções', sections.toLocaleString('pt-BR')],
      ['Registros de busca', (window.GUIA_SEARCH || []).length.toLocaleString('pt-BR')],
      ['Tema', (html.dataset.theme === 'light' ? 'Dia' : 'Noite') + (window.GUIA_TEMA ? ' · ' + GUIA_TEMA.nome(GUIA_TEMA.atual()) : '')]
    ];
    $('#osAboutList').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  }
  function syncPrefs() {
    const theme = html.dataset.theme === 'light' ? 'light' : 'dark';
    $$('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === theme)));
    const wall = html.dataset.wall || 'spqr';
    $$('[data-wall-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.wallSet === wall)));
    $('#osPrefMotion').checked = reduced();
    { const fx = $('#osPrefFxFicha'); if (fx) fx.checked = store.get('guia_efeitos_ficha', 'on') !== 'off'; }
    $('#osPrefBoot').checked = bootCelular() ? store.get('principia_boot', 'on') === 'full' : store.get('principia_boot', 'on') !== 'off';
    syncCor();
  }
  /* Cor do tema (principia/principia-tema.js): predefinidas + qualquer hex. */
  function syncCor() {
    const TEMA = window.GUIA_TEMA;
    if (!TEMA) return;
    const atual = TEMA.atual();
    const box = $('#osCores');
    if (box && !box.childElementCount) {
      box.innerHTML = TEMA.PREDEFINIDAS.map(p => `<button type="button" data-cor-set="${p.hex}" style="--c:${p.hex}" aria-pressed="false"><i aria-hidden="true"></i>${esc(p.nome)}</button>`).join('');
    }
    let achou = false;
    $$('[data-cor-set]').forEach(b => { const on = b.dataset.corSet === atual; achou ||= on; b.setAttribute('aria-pressed', String(on)); });
    const pick = $('#osCorPicker'), hex = $('#osCorHex');
    if (pick && pick.value !== atual) pick.value = atual;
    pick?.parentElement.style.setProperty('--c', achou ? 'transparent' : atual);
    if (hex && document.activeElement !== hex) { hex.value = atual; hex.parentElement.classList.remove('is-erro'); }
    const abs = $('#osCorAbsoluto');
    if (abs) abs.checked = !!TEMA.absoluto?.();
    const padrao = $('#osCorPadrao');
    if (padrao) padrao.hidden = TEMA.padrao();
  }
  const TEMA = window.GUIA_TEMA;
  if (TEMA) {
    $('#osCores')?.addEventListener('click', e => { const b = e.target.closest('[data-cor-set]'); if (b) TEMA.aplicar(b.dataset.corSet); });
    $('#osCorPicker')?.addEventListener('input', e => TEMA.previa(e.target.value));
    $('#osCorPicker')?.addEventListener('change', e => TEMA.aplicar(e.target.value));
    const hexIn = $('#osCorHex');
    hexIn?.addEventListener('input', () => {
      let v = hexIn.value.trim();
      if (v && v[0] !== '#') v = '#' + v;
      const ok = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
      if (ok && (v.length === 7 || v.length === 4)) TEMA.previa(v);
    });
    hexIn?.addEventListener('change', () => {
      let v = hexIn.value.trim();
      if (v && v[0] !== '#') v = '#' + v;
      const n = TEMA.normalizar(v);
      hexIn.parentElement.classList.toggle('is-erro', !n);
      if (n) { TEMA.aplicar(n); hexIn.value = n; }
    });
    hexIn?.addEventListener('blur', () => { if (!hexIn.parentElement.classList.contains('is-erro')) hexIn.value = TEMA.atual(); });
    $('#osCorPadrao')?.addEventListener('click', () => TEMA.aplicar(TEMA.PADRAO));
    $('#osCorAbsoluto')?.addEventListener('change', e => TEMA.definirAbsoluto?.(e.target.checked));
    document.addEventListener('guia:cor', () => { syncCor(); if (WM.isOpen('sobre')) renderAbout(); });
  }
  $('[data-win="prefs"]').addEventListener('click', e => {
    const t = e.target.closest('[data-theme-set]');
    if (t) { if ((html.dataset.theme === 'light' ? 'light' : 'dark') !== t.dataset.themeSet) $('#themeToggle').click(); syncPrefs(); return; }
    const w = e.target.closest('[data-wall-set]');
    if (w) {
      const v = w.dataset.wallSet;
      if (v === 'spqr') { delete html.dataset.wall; store.del('principia_wall'); }
      else { html.dataset.wall = v; store.set('principia_wall', v); }
      syncPrefs();
    }
  });
  $('#osPrefMotion').addEventListener('change', e => {
    if (e.target.checked) { html.dataset.motion = 'reduce'; store.set('principia_motion', 'reduce'); }
    else { delete html.dataset.motion; store.set('principia_motion', 'full'); }
  });
  $('#osPrefFxFicha')?.addEventListener('change', e => { store.set('guia_efeitos_ficha', e.target.checked ? 'on' : 'off'); document.dispatchEvent(new CustomEvent('guia:efeitos')); });
  $('#osPrefBoot').addEventListener('change', e => store.set('principia_boot', e.target.checked ? (bootCelular() ? 'full' : 'on') : 'off'));
  new MutationObserver(() => { syncPrefs(); if (WM.isOpen('sobre')) renderAbout(); }).observe(html, { attributes: true, attributeFilter: ['data-theme', 'data-wall'] });

  // Notae (caderno com várias notas e notas adesivas na área de trabalho): principia/principia-notas.js.

  async function openUtil(win, from) {
    if (WM.get(win)?.minimized) { await WM.open(win, { from }); return; }
    if (win === 'tabularium') renderTabularium();
    if (win === 'sobre') renderAbout();
    if (win === 'prefs') syncPrefs();
    if (win === 'leiame') store.set('principia_seen', '1');
    if (isMobile() && !store.get('principia_seen')) store.set('principia_seen', '1');   // celular: o "Leia-me" da tela inicial some depois do primeiro uso
    try { P.hooks?.[win]?.open?.(); } catch (err) { console.warn('[Principia]', err); }
    await WM.open(win, { from });
    updateRunning();
  }
  /* "Criar ficha" (barra de cima): abre a Minha Ficha já na criação de personagem. */
  async function criarFicha() {
    await openUtil('ficha', null);
    window.FichaGuia?.novaFicha?.();
  }

  /* Ficha e Guia lado a lado (desktop). No celular, as duas ficam em tela cheia e alternam. */
  const canTile =() => !isMobile() && innerWidth >= 1000;
  async function tileFichaGuia(key, anchor) {
    if (!canTile()) {
      // Celular/tela estreita: as duas janelas ocupam a tela inteira e alternam.
      if (key) return openPage(key, anchor || null);
      return openUtil('ficha', null);
    }
    const { bar, vw, vh } = WM.metrics();
    const g = 10, top = bar + g, h = vh - bar - g * 2;
    const left = Math.round(Math.min(600, Math.max(380, vw * .38)));
    WM.place('ficha', { x: g, y: top, w: left, h });
    WM.place('reader', { x: left + g * 2, y: top, w: vw - left - g * 3, h });
    const tasks = [];
    if (!WM.isOpen('ficha')) tasks.push(openUtil('ficha', null));
    if (!WM.isOpen('reader')) tasks.push(openPage(key || engineKey() || HOME, anchor || null));
    else if (key) tasks.push(openPage(key, anchor || null));
    await Promise.all(tasks);
  }
  /* Abre uma regra do Guia a partir da ficha, sem esconder a ficha no desktop. */
  function openBesideFicha(key, anchor) {
    if (!canTile()) return openPage(key, anchor);
    const r = WM.get('reader'), f = WM.get('ficha');
    const overlap = r.open && f.open && (() => {
      const a = r.el.getBoundingClientRect(), b = f.el.getBoundingClientRect();
      return a.left < b.right - 40 && b.left < a.right - 40;
    })();
    if (!r.open || overlap) return tileFichaGuia(key, anchor);
    return openPage(key, anchor);
  }

  for (const id of ['tabularium', 'leiame', 'prefs', 'papel', 'sobre', 'viewer', 'ficha', 'conta', 'famae', 'praetorium', 'notes', 'imessage', 'acta', 'contubernium']) {
    const w = WM.get(id);
    if (!w) continue;
    w.onState = () => updateRunning();
  }

  /* Aviso rápido no canto da tela (mesmo visual das notificações do Guia). */
  function toast(message) {
    let el = $('.os-toast');
    if (!el) { el = document.createElement('div'); el.className = 'guide-toast os-toast'; el.setAttribute('role', 'status'); document.body.append(el); }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2400);
  }


  /* ==========================================================================
     Cliques globais (fase de captura, antes do motor)
     ========================================================================== */
  function launch(id, el) {
    const a = APPS[id];
    if (!a) return;
    if (el?.classList.contains('os-ico')) {
      el.classList.remove('is-launching');
      void el.offsetWidth;
      el.classList.add('is-launching');
      setTimeout(() => el.classList.remove('is-launching'), 700);
    }
    closeMenus();
    if (id !== 'buscar') closeSpot();
    if (a.kind === 'page') return openPage(id, null, { from: el?.classList.contains('os-ico') ? el : iconFor(id) });
    if (a.kind === 'route') {
      const ok = findFolder(a.route[0])?.files.some(f => f.id === a.route[1]);
      return openPage(a.route[0], ok ? a.route[1] : null, { from: el });
    }
    if (a.kind === 'win') return openUtil(a.win, el?.classList.contains('os-ico') ? el : null);
    if (a.kind === 'action' && a.action === 'search') return openSpot();
    // Mapas: menu com os três mapas, cada um no visualizador de imagens.
    if (a.kind === 'menu' && el?.classList.contains('os-ico')) { setTimeout(() => { el.dataset.menu = a.menu; showMenu(el); }, 0); return; }
    if (a.kind === 'menu' && a.route) return openPage(a.route[0], a.route[1], { from: el });
  }

  window.addEventListener('click', e => {
    if (e.defaultPrevented || e.button > 0) return;
    const t = e.target;
    if (!(t instanceof Element) || t.closest('[data-os-engine]')) return;

    const appEl = t.closest('[data-app]');
    if (appEl) {
      if (APPS[appEl.dataset.app]?.kind === 'external') {
        if (appEl.classList.contains('os-ico')) { appEl.classList.remove('is-launching'); void appEl.offsetWidth; appEl.classList.add('is-launching'); }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      launch(appEl.dataset.app, appEl);
      return;
    }
    const go = t.closest('[data-go]');
    if (go) {
      e.preventDefault();
      e.stopPropagation();
      const [key, anchor] = go.dataset.go.split('|');
      const from = go.classList.contains('os-file') ? go : null;
      closeMenus();
      openPage(key, anchor || null, { from });
      return;
    }
    const act = t.closest('[data-action]');
    if (act) {
      const action = act.dataset.action;
      e.preventDefault();
      e.stopPropagation();
      closeMenus();
      if (action === 'search') openSpot();
      else if (action === 'close-search') closeSpot();
      else if (action === 'home') closeReader();
      else if (action === 'back') history.back();
      else if (action === 'forward') history.forward();
      else if (action === 'desktop') { for (const w of Object.values(WM.wins)) if (w.open) WM.minimize(w.id); }
      else if (action === 'restore-page') restoreMinimizedPage(act.dataset.pageKey);
      else if (action === 'restore-window') { const id = act.dataset.windowId; if (WM.get(id)?.minimized) WM.open(id); }
      else if (action === 'reboot') reboot();
      else if (action === 'reset-windows') WM.reset();
      else if (action === 'ficha-beside') tileFichaGuia();
      else if (action === 'to-guia') openPage(engineKey() || HOME);
      else if (action === 'criar-ficha') criarFicha();
      else if (action === 'ver-mapa') verImagem(act.dataset.src, act.dataset.titulo);
      return;
    }
    const skip = t.closest('.skip-link');
    if (skip) {
      e.preventDefault();
      e.stopPropagation();
      if (!WM.isOpen('reader')) openPage(engineKey() || HOME);
      setTimeout(() => content.focus({ preventScroll: true }), 400);
      return;
    }
    const link = t.closest('a[href^="#page:"]');
    if (link && !link.closest('.os-dropdown')) {
      e.preventDefault();
      e.stopPropagation();
      const [key, ...rest] = link.getAttribute('href').slice(6).split(':');
      openPage(key, rest.join(':') || null);
    }
  }, true);

  /* ---------- Teclado ---------- */
  window.addEventListener('keydown', e => {
    // Com o enquadrador ou um diálogo por cima de tudo, o teclado é dele: Esc não fecha a janela de trás
    // e "/" ou Ctrl+K não abrem a busca por cima (21/12/2026).
    if (document.querySelector('.enq')) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'k') { openSpot(); return; }
    const typing = e.target.closest?.('input,textarea,select,[contenteditable="true"]');
    if (!typing && k === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openSpot(); return; }
    if (e.key === 'Escape') {
      if (openMenu) { closeMenus(true); return; }
      if (spot.classList.contains('is-open')) { closeSpot(); return; }
      if ($('#sidebar').classList.contains('open')) { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); return; }
      // Esc fecha primeiro o que está aberto dentro da janela (menus, barras, visualizadores do iMessage).
      if (document.querySelector('.im-reagir-barra, .im-pop, .im-figcria, .im-foto-tela, .im-figs:not([hidden])')) return;
      const top = WM.topmost();
      if (top && top.id !== 'reader' && !typing) WM.close(top.id);
    }
  }, true);

  /* ---------- Relógio e data ---------- */
  function tick() {
    const d = new Date();
    const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const clock = $('#osClock');
    clock.textContent = hm;
    clock.title = `${romanDate(d)} ${roman(d.getFullYear())} · ${d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}`;
    clock.setAttribute('aria-label', `${hm}. ${clock.title}`);
    const wd = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    $('#osHomeDate').innerHTML = `${esc(wd.charAt(0).toUpperCase() + wd.slice(1))} · <b>${esc(romanDate(d))}</b>`;
  }
  tick();
  setInterval(tick, 15000);

  /* Clima real da região da legião (Nazzano, Itália), independente do fuso do visitante. */
  const weather = $('#osWeather');
  const weatherButton = weather?.querySelector('button');
  const weatherConditionEl = weather?.querySelector('.os-weather-condition');
  const weatherUpdatedEl = weather?.querySelector('.os-weather-updated');
  if (weatherButton) {
    const setWeatherOpen = open => {
      weather.classList.toggle('is-expanded', open);
      weatherButton.setAttribute('aria-expanded', String(open));
    };
    weatherButton.addEventListener('click', () => setWeatherOpen(!weather.classList.contains('is-expanded')));
    document.addEventListener('click', e => { if (!weather.contains(e.target)) setWeatherOpen(false); });
    weather.addEventListener('keydown', e => { if (e.key === 'Escape') { setWeatherOpen(false); weatherButton.blur(); } });
  }
  const weatherURL = 'https://api.open-meteo.com/v1/forecast?latitude=42.23&longitude=12.60&current=temperature_2m,weather_code,is_day&timezone=Europe%2FRome';
  function weatherCondition(code, day) {
    if (code === 0) return [day ? '☀' : '☾', day ? 'Ensolarado' : 'Céu limpo'];
    if (code === 1 || code === 2) return [day ? '⛅' : '☁', 'Parcialmente nublado'];
    if (code === 3) return ['☁', 'Nublado'];
    if (code === 45 || code === 48) return ['≋', 'Neblina'];
    if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return ['☂', 'Chuva ou garoa'];
    if ([71,73,75,77,85,86].includes(code)) return ['❄', 'Neve'];
    if ([95,96,99].includes(code)) return ['ϟ', 'Trovoada'];
    return ['☁', 'Condição não identificada'];
  }
  let weatherBusy = false;
  async function refreshWeather() {
    if (!weather || weatherBusy) return;
    weatherBusy = true;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 8000);
    try {
      const res = await fetch(weatherURL, { signal: abort.signal, cache: 'no-store' });
      if (!res.ok) throw new Error('Clima indisponível');
      const { current } = await res.json();
      if (!Number.isFinite(current?.temperature_2m) || !Number.isFinite(current?.weather_code)) throw new Error('Dados meteorológicos inválidos');
      const [symbol, description] = weatherCondition(current.weather_code, current.is_day === 1);
      const temp = Math.round(current.temperature_2m) + '°C';
      weather.querySelector('.os-weather-icon').textContent = symbol;
      weather.querySelector('.os-weather-temp').textContent = temp;
      weather.title = 'Nazzano, Itália · ' + description + ' · ' + temp + ' · dados: ' + String(current.time || '').replace('T', ' ') + ' (hora local) · Open-Meteo';
      weatherButton.setAttribute('aria-label', weather.title);
      weatherConditionEl.textContent = description;
      weatherUpdatedEl.textContent = 'Atualizado às ' + (String(current.time || '').split('T')[1] || '—') + ' · hora local';
      weatherUpdatedEl.dataset.last = weatherUpdatedEl.textContent;
      weather.dataset.updated = 'true';
      weather.classList.remove('is-stale');
    } catch (_) {
      weather.classList.add('is-stale');
      const label = weather.dataset.updated ? 'Nazzano · última leitura disponível (atualização indisponível)' : 'Clima de Nazzano indisponível';
      weatherButton.setAttribute('aria-label', label + (weather.dataset.updated ? ' · ' + weather.querySelector('.os-weather-temp').textContent : ''));
      if (!weather.dataset.updated) weatherConditionEl.textContent = 'Clima indisponível';
      weatherUpdatedEl.textContent = weather.dataset.updated ? (weatherUpdatedEl.dataset.last || '') + ' · sem atualização' : 'Tente novamente mais tarde';
      weather.title = weather.dataset.updated ? label + ' · ' + weather.title.replace(/^Nazzano · última leitura disponível \(atualização indisponível\) · /, '') : label;
    } finally {
      clearTimeout(timer);
      weatherBusy = false;
    }
  }
  refreshWeather();
  setInterval(refreshWeather, 15 * 60 * 1000);
  window.addEventListener('online', refreshWeather);

  /* ---------- Papel de parede com paralaxe ---------- */
  const wallArt = $('#osWallArt');
  let pFrame = 0, px = 0, py = 0;
  window.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || reduced() || isMobile()) return;
    px = (e.clientX / innerWidth - .5) * -16;
    py = (e.clientY / innerHeight - .5) * -11;
    if (!pFrame) pFrame = requestAnimationFrame(() => { pFrame = 0; wallArt.style.setProperty('--px', px.toFixed(1) + 'px'); wallArt.style.setProperty('--py', py.toFixed(1) + 'px'); });
  }, { passive: true });

  /* ---------- Relâmpago ---------- */
  function flash(x = 50, y = 30) {
    if (reduced()) return;
    const f = $('#osFlash');
    f.style.setProperty('--fx', x + '%');
    f.style.setProperty('--fy', y + '%');
    f.classList.remove('is-on');
    void f.offsetWidth;
    f.classList.add('is-on');
  }

  /* ---------- Redimensionamento ---------- */
  let resizeT = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { WM.relayout(); closeMenus(); }, 120); });
  mqMobile.addEventListener?.('change', () => { WM.relayout(); updateRunning(); });

  /* ---------- Atualizações do Core e camadas ---------- */
  Promise.allSettled([
    window.DUODECIMA_CORE_READY,
    window.DUODECIMA_GUIDE_STABILIZATION_READY,
    window.DUODECIMA_GUIDE_RULES_READY,
    window.DUODECIMA_GUIDE_TALENTS_READY,
    window.PRINCIPIA_ESTRUTURA_READY
  ]).then(() => {
    invalidateArchive();
    if (WM.isOpen('tabularium')) renderTabularium();
    if (WM.isOpen('sobre')) renderAbout();
  });
  // A montagem das abas pode acontecer de novo se alguma camada atualizar o conteúdo depois.
  window.addEventListener('principia:estrutura', () => {
    invalidateArchive();
    if (WM.isOpen('tabularium')) renderTabularium();
  });

  /* ==========================================================================
     Inicialização
     ========================================================================== */
  const bootEl = $('#osBoot');
  const waitOrSkip = (ms, skipped) => new Promise(resolve => {
    if (skipped()) return resolve();
    const end = performance.now() + Math.max(0, ms);
    const iv = setInterval(() => { if (skipped() || performance.now() >= end) { clearInterval(iv); resolve(); } }, 40);
  });

  async function runBoot(mode) {
    if (!bootEl || mode === 'none') return;
    let skip = false;
    const skipped = () => skip;
    const onSkip = () => { skip = true; };
    bootEl.addEventListener('pointerdown', onSkip);
    window.addEventListener('keydown', onSkip, { once: true });
    const log = $('#osBootLog');
    const barEl = $('#osBootBar');
    const status = $('#osBootStatus');
    const setBar = v => barEl.style.setProperty('--boot', String(v));
    const line = (label, value, warn = false) => {
      const p = document.createElement('p');
      p.innerHTML = `&gt; ${esc(label)} <i>${'.'.repeat(Math.max(3, 30 - label.length))}</i> <em class="${warn ? 'is-warn' : ''}">${esc(value)}</em>`;
      log.append(p);
      while (log.children.length > 7) log.firstElementChild.remove();
    };
    const since = () => performance.now() - (P.bootStartedAt || 0);
    setBar(.38);
    if (mode === 'full' && !reduced()) {
      await waitOrSkip(1500 - since(), skipped);
      line('abrindo arquivos do guia', `${Object.keys(pagesData()).length} arquivos`);
      setBar(.56);
      status.textContent = 'sincronizando com o duodécima core…';
      await waitOrSkip(300, skipped);
      await Promise.race([Promise.resolve(window.DUODECIMA_CORE_READY).catch(() => null), waitOrSkip(2400, skipped)]);
      const st = window.DUODECIMA_CORE_STATE || {};
      if (st.status === 'online') line('duodécima core', `core ${st.version || 'online'}`);
      else if (st.status === 'fallback') line('duodécima core', 'snapshot local', true);
      else line('duodécima core', 'em segundo plano', true);
      setBar(.8);
      await waitOrSkip(300, skipped);
      line('índice de busca', `${(window.GUIA_SEARCH || []).length.toLocaleString('pt-BR')} registros`);
      status.textContent = 'montando a área de trabalho…';
      await waitOrSkip(300, skipped);
      line('área de trabalho', 'pronta');
      setBar(1);
      await waitOrSkip(450, skipped);
    } else {
      setBar(1);
      status.textContent = 'pronto';
      await waitOrSkip(520 - since(), skipped);
    }
    bootEl.removeEventListener('pointerdown', onSkip);
    window.removeEventListener('keydown', onSkip);
  }

  function endBoot() {
    session.set('principia_booted', '1');
    if (bootEl) {
      bootEl.classList.add('is-done');
      setTimeout(() => { bootEl.hidden = true; }, 620);
    }
    flash(50, 38);
    desktop.classList.add('is-ready');
  }

  async function reboot() {
    minimizedPages.clear();
    // Janelas criadas depois (fichas extras) fecham de vez; as fixas só fecham.
    for (const w of Object.values(WM.wins)) {
      if (w.id === 'reader') continue;
      if (w.extra && w.onClose && (w.open || w.minimized)) w.onClose('close');
      else if (w.open) WM.close(w.id);
    }
    await closeReader();
    for (const w of Object.values(WM.wins)) w.minimized = false;
    updateRunning();
    if (!bootEl) return;
    desktop.classList.remove('is-ready');
    html.dataset.boot = store.get('principia_boot', 'on') === 'off' || (bootCelular() && store.get('principia_boot', 'on') !== 'full') ? 'short' : 'full';
    $$('p', $('#osBootLog')).slice(4).forEach(p => p.remove());
    $('#osBootBar').style.setProperty('--boot', '.08');
    $('#osBootStatus').textContent = 'abrindo os arquivos do guia…';
    bootEl.classList.remove('is-done');
    // Sair de display:none reinicia todas as animações CSS da sequência.
    bootEl.hidden = false;
    P.bootStartedAt = performance.now();
    await runBoot(html.dataset.boot);
    endBoot();
  }

  /* Páginas registradas só depois do Core (ex.: Combate, criada por guide-rules-v26.js):
     o motor não as reconhece na primeira leitura do link e cai no Sistema. Quando a página
     passa a existir, e se a pessoa ainda não navegou, a Principia abre o destino original. */
  async function resumeLatePage() {
    const h = P.initialHash || '';
    if (!h.startsWith('#page:')) return;
    const [rawKey, ...rest] = h.slice(6).split(':');
    if (!rawKey) return;
    const target = EST ? EST.route(rawKey, rest.join(':') || null) : { key: rawKey, anchor: rest.join(':') || null };
    const startKey = engineKey();
    if (startKey === target.key) return;
    await Promise.allSettled([window.DUODECIMA_CORE_READY, window.DUODECIMA_GUIDE_RULES_READY, window.PRINCIPIA_ESTRUTURA_READY]);
    await wait(60);
    const cur = engineKey();
    if (cur === target.key || !pagesData()[target.key]) return;
    // Só corrige se a pessoa ainda não navegou: o motor segue na página de reserva (ou na aba nova dela).
    const fallbacks = [startKey, HOME, 'sistema', EST?.route?.(startKey)?.key].filter(Boolean);
    if (!fallbacks.includes(cur)) return;
    engineGo(target.key, target.anchor);
    if (target.anchor) scrollToAnchorSoon(target.anchor);
  }

  async function init() {
    renderShell();
    const initial = parseRoute(P.initialHash);
    // Sem rota na URL, o terminal abre na área de trabalho (o motor já renderizou em segundo plano).
    if (!initial && parseRoute(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
    if (!initial) document.title = 'Guia da Duodécima';
    const key = engineKey();
    if (key) setActive(key);
    checkRender();
    updateCrumb();
    syncPrefs();
    await runBoot(html.dataset.boot);
    endBoot();
    // Atalho por endereço: principia.html?abrir=minhaficha (ou imessage, conta, famae…) abre o app direto.
    // Usado pelo aviso da Ficha Oficial antiga.
    let pedido = null;
    try { pedido = new URLSearchParams(location.search).get('abrir'); } catch {}
    if (pedido && !initial && APPS[pedido]?.kind === 'win') {
      try { history.replaceState(history.state, '', location.pathname + location.hash); } catch {}
      await wait(reduced() ? 0 : 300);
      launch(pedido, null);
      return;
    }
    if (initial) {
      await wait(reduced() ? 0 : 260);
      setActive(engineKey() || initial.key);
      if (initial.anchor) scrollToAnchorSoon(initial.anchor);   // já durante a abertura, que pode demorar
      await WM.open('reader', { from: iconFor(initial.key) });
      updateRunning();
      enterContent();
      resumeLatePage();
      return;
    }
    if (!store.get('principia_seen') && !isMobile() && innerWidth >= 1100) {
      await wait(700);
      if (!WM.isOpen('reader')) openUtil('leiame', null);
    }
  }

  init().catch(err => {
    console.error('[Principia] Falha na inicialização da interface.', err);
    if (bootEl) bootEl.hidden = true;
    desktop.classList.add('is-ready');
  });

  P.open = openPage;
  P.WM = WM;
  P.hooks = P.hooks || {};
  /* Janelas criadas pelos apps depois do carregamento (ex.: uma ficha em cada janela).
     label: nome na barra de tarefas (texto ou função) · app: ícone da área de trabalho que acende. */
  function registrarJanela(el, o = {}) {
    if (!el.isConnected) desktop.append(el);
    const w = WM.register(el);
    Object.assign(w, { extra: true, label: o.label || null, app: o.app || null, onClose: o.onClose || null });
    w.onState = () => updateRunning();
    el.addEventListener('scroll', () => { if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; } }, { passive: true });
    return w;
  }
  function removerJanela(id) {
    const w = WM.get(id);
    if (!w) return;
    WM.unregister(id);
    w.el.remove();
    updateRunning();
  }

  /* Interface usada por outros apps da Principia (ex.: principia/ficha/ficha.js). */
  P.api = {
    esc, svg, norm, store, WM, isMobile, reduced, toast,
    openPage, openUtil, openBeside: openBesideFicha, tile: tileFichaGuia, canTile,
    registrarJanela, removerJanela, updateRunning,
    engineKey: () => engineKey(),
    chapters: () => NAV_CHAPTERS,
    deitySlugs: () => findFolder('deuses')?.coreSlugs || new Map(),
    badge, IMESSAGE_DISCORD: IMESSAGE_URL
  };
  window.dispatchEvent(new CustomEvent('principia:ready'));
})();
