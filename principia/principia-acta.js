/* ==========================================================================
   GUIA DA DUODÉCIMA · Acta Diurna (a rede social da Legião) · 21/12/2026

   - Cada jogador cria até 10 perfis (@, nome, bio, foto, capa). Ninguém sabe de quem é um perfil:
     só o próprio jogador e os Donos. O jogador pode anotar, só para ele, de qual personagem é.
   - Posts de até 280 caracteres com até 5 fotos; linha do tempo Todos e Seguindo; curtir, responder,
     repostar, seguir, bloquear, denunciar; sino de notificações por perfil.
   - Tudo o que se posta vale dentro do jogo. Data e hora reais.
   - O autor apaga os próprios posts; Mestres e Donos apagam qualquer um. Os Donos continuam vendo os
     apagados e podem ver de quem é cada perfil. Contas oficiais (Principia e coortes): só os Donos postam
     por enquanto.
   - Lançamento escondido: o banco decide quem entra (config.acta_acesso). Sem acesso, o ícone nem aparece
     (classe on-acta no <html>).
   - Quem decide tudo é o banco (funções acta_* em supabase/migrations/20261221150000_duodecima_acta_diurna.sql).
     Fotos pela Edge Function acta-fotos (Cloudflare R2, mesma cota do iMessage).
   ========================================================================== */
(() => {
  'use strict';

  const LIMITE = 280;
  const MAX_FOTOS = 5;
  const MAX_PERFIS = 10;
  const CHAVE_PERFIL = 'acta_perfil';
  const LIMITE_FOTO = 300 * 1024;
  const contar = t => [...String(t || '')].length;   // o banco conta caracteres, não unidades UTF-16

  const ICO = {
    voltar: '<path d="M15 5 8 12l7 7"/>',
    responder: '<path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5V16.5h0a2 2 0 0 1-2-2z"/>',
    repost: '<path d="M7 7h10l-2.5-2.5M17 17H7l2.5 2.5"/><path d="M7 7v4M17 17v-4"/>',
    curtir: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    mais: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
    sino: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    busca: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    perfis: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.9-3 3-4.6 5.5-4.6s4.6 1.6 5.5 4.6"/><circle cx="17" cy="8.5" r="2.6"/><path d="M15.8 13.6c2.3-.4 4.2 1.1 4.9 3.9"/>',
    escudo: '<path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.5 7 9 4.1-1.5 7-4.8 7-9V6z"/>',
    foto: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10.5" r="1.8"/><path d="m20.5 16-4.8-4.8-8.5 8.3"/>',
    oficial: '<path d="m12 3 2.2 2.1 3-.4.6 3 2.7 1.5-1.3 2.8 1.3 2.8-2.7 1.5-.6 3-3-.4L12 21l-2.2-2.1-3 .4-.6-3-2.7-1.5L4.8 12 3.5 9.2l2.7-1.5.6-3 3 .4z"/><path d="m8.8 12 2.2 2.2 4.2-4.2"/>',
    seta: '<path d="m7 10 5 5 5-5"/>',
    x: '<path d="m7 7 10 10M17 7 7 17"/>',
    lapis: '<path d="M4.5 19.5h4l10-10-4-4-10 10z"/><path d="m13 7 4 4"/>',
    cadeado: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'
  };
  const ic = (n, cls = 'ac-ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICO[n] || ''}</svg>`;

  function start() {
    const P = window.PRINCIPIA;
    const A = P && P.api;
    if (!A) return;
    const { esc, WM, toast } = A;
    const $ = (s, r = document) => r.querySelector(s);
    const html = document.documentElement;
    const win = $('.os-win[data-win="acta"]');
    const body = win && $('#actaBody', win);
    if (!body) return;

    const O = () => P.online || null;
    const S = () => O()?.estado || {};
    const sb = () => S().sb || null;
    const uid = () => S().session?.user?.id || null;
    const CFG = window.DUODECIMA_ONLINE || {};
    const FN = () => `${CFG.supabaseUrl}/functions/v1/acta-fotos`;

    function msgErro(e) {
      const m = e?.message || String(e || '');
      if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sem conexão com o servidor. Tente de novo.';
      return O()?.msgErro?.(e) || m || 'Algo deu errado.';
    }
    async function rpc(fn, args) {
      const c = sb();
      if (!c) throw new Error('As contas ainda estão carregando.');
      const { data, error } = await c.rpc(fn, args || {});
      if (error) throw error;
      return data;
    }
    const lerLocal = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
    const gravarLocal = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
    const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));

    /* ---------------------------------------------------------------- estado */
    const X = {
      acesso: null,            // { pode, modo, dono, staff }
      carregado: false, erro: null,
      perfis: [], perfil: lerLocal(CHAVE_PERFIL, null),
      tela: 'linha', pilha: [],
      aba: 'todos', itens: [], fim: false, carregando: false, novos: 0, topoEm: null,
      fio: null, fioId: null,
      alvo: null, alvoAba: 'posts', alvoItens: [], alvoFim: false,
      notifs: [], busca: '', resultados: [],
      editar: null,            // { id?: perfil existente } ou {} para novo
      rascunho: { texto: '', fotos: [], enviando: false },
      resposta: { texto: '', fotos: [], enviando: false },
      menu: null, trocando: false,
      adm: { denuncias: [], abertas: true, carregado: false }
    };
    const eu = () => X.perfis.find(p => p.id === X.perfil) || null;

    /* ---------------------------------------------------------------- formatação */
    const CORES = ['#b3121f', '#b8862c', '#3f7d4f', '#2f5f9e', '#6c3fa0', '#7a6a5a', '#9c4a1a', '#2a7a7a'];
    const corDe = s => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.codePointAt(0)) >>> 0; return CORES[h % CORES.length]; };
    const iniciais = n => [...String(n || '?').trim()].filter(c => /\p{L}|\p{N}/u.test(c)).slice(0, 2).join('').toUpperCase() || '?';
    function avatar(p, tam = '') {
      if (!p) return `<span class="ac-av ${tam}"></span>`;
      const fundo = `style="--ac-c:${corDe(p.arroba)}"`;
      return p.avatar
        ? `<span class="ac-av ${tam} tem-foto" ${fundo}><img data-foto="${esc(p.avatar)}" alt=""></span>`
        : `<span class="ac-av ${tam}" ${fundo}>${esc(iniciais(p.nome))}</span>`;
    }
    const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    function quando(iso) {
      const d = new Date(iso), s = (Date.now() - d.getTime()) / 1000;
      if (s < 60) return 'agora';
      if (s < 3600) return `${Math.floor(s / 60)} min`;
      if (s < 86400) return `${Math.floor(s / 3600)} h`;
      const ano = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
      return `${d.getDate()} ${MESES[d.getMonth()]}${ano}`;
    }
    const completo = iso => { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
    const numero = n => (n >= 10000 ? `${(n / 1000).toFixed(0)} mil` : n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')} mil` : String(n || 0));
    // Texto do post: quebra de linha, @menções (abrem o perfil), #hashtags e links.
    function texto(t) {
      return esc(t || '')
        .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, '<a href="$1" target="_blank" rel="noopener noreferrer nofollow">$1</a>')
        .replace(/(^|[^\w/.@])@([A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)/g, (tudo, antes, a) => a.length >= 2 && a.length <= 16 ? `${antes}<button type="button" class="ac-mencao" data-a="perfil" data-arroba="${a}">@${a}</button>` : tudo)
        .replace(/(^|[^\w&])#([\p{L}\p{N}_]{2,40})/gu, '$1<span class="ac-tag">#$2</span>')
        .replace(/\n/g, '<br>');
    }
    const nomeOficial = p => p?.oficial ? `<span class="ac-oficial" title="Conta oficial">${ic('oficial')}</span>` : '';

    /* ---------------------------------------------------------------- fotos (links assinados) */
    const FOTOS = new Map();          // id → { url, ate }
    const pedindo = new Set();
    let lote = null;
    async function tokenAtual() {
      try { const { data } = await sb().auth.getSession(); return data?.session?.access_token || S().session?.access_token || ''; }
      catch { return S().session?.access_token || ''; }
    }
    function pintarFotos(raiz = body) {
      const faltam = [];
      for (const img of raiz.querySelectorAll('img[data-foto]')) {
        const f = FOTOS.get(img.dataset.foto);
        if (f && f.ate > Date.now()) { if (img.getAttribute('src') !== f.url) img.src = f.url; }
        else if (!pedindo.has(img.dataset.foto)) faltam.push(img.dataset.foto);
      }
      if (faltam.length) pedirFotos(faltam);
    }
    function pedirFotos(ids) {
      ids.forEach(id => pedindo.add(id));
      clearTimeout(lote);
      lote = setTimeout(async () => {
        const todos = [...pedindo];
        pedindo.clear();
        for (let i = 0; i < todos.length; i += 60) {
          const parte = todos.slice(i, i + 60);
          try {
            const token = await tokenAtual();
            if (!token) return;
            const r = await fetch(FN(), { method: 'POST', headers: { Authorization: `Bearer ${token}`, apikey: CFG.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: parte }) });
            const d = await r.json().catch(() => null);
            if (!r.ok) throw new Error(d?.erro || 'fotos');
            const ate = Date.now() + Math.max(60, (d.validade || 3600) - 120) * 1000;
            for (const [id, f] of Object.entries(d.fotos || {})) FOTOS.set(id, { url: f.url, ate });
            if (d.aviso) toast(d.aviso);
          } catch (err) { console.warn('[Acta] fotos', err); }
        }
        pintarFotos();
      }, 40);
    }
    async function enviarFoto(blob, perfil, uso, aoProgredir) {
      const token = await tokenAtual();
      if (!token) throw new Error('Entre com o Discord para enviar fotos.');
      const form = new FormData();
      form.set('foto', blob, blob.type === 'image/webp' ? 'foto.webp' : 'foto.jpg');
      form.set('perfil', perfil); form.set('uso', uso); form.set('idem', novoId());
      return new Promise((ok, falha) => {
        const x = new XMLHttpRequest();
        x.open('POST', FN());
        x.setRequestHeader('Authorization', `Bearer ${token}`);
        x.setRequestHeader('apikey', CFG.supabaseKey);
        x.timeout = 60000;
        x.upload.onprogress = ev => { if (ev.lengthComputable) aoProgredir?.(ev.loaded / ev.total); };
        x.onload = () => {
          let d = null; try { d = JSON.parse(x.responseText); } catch {}
          if (x.status >= 200 && x.status < 300) return ok(d);
          falha(new Error(d?.erro || 'O envio da foto falhou. Tente de novo.'));
        };
        x.onerror = x.ontimeout = () => falha(new Error('A conexão caiu durante o envio da foto.'));
        x.send(form);
      });
    }
    // Fotos de post: lado maior até 1600 px, até 300 KB (como no iMessage).
    async function comprimir(arquivo) {
      const GI = window.GUIA_IMAGEM;
      const img = await GI.abrir(arquivo);
      const W = GI.largura(img), H = GI.altura(img);
      let lado = Math.min(1600, Math.max(W, H)), blob = null, w = 0, h = 0;
      for (let t = 0; t < 5 && !blob; t++) {
        const k = lado / Math.max(W, H);
        w = Math.max(1, Math.round(W * k)); h = Math.max(1, Math.round(H * k));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
        const gerar = (tipo, q) => new Promise(ok => c.toBlob(ok, tipo, q));
        let b = await gerar('image/webp', .82);
        if (!b || b.type !== 'image/webp') b = await gerar('image/jpeg', .82);
        for (let q = .72; b && b.size > LIMITE_FOTO - 4096 && q > .35; q -= .1) b = await gerar(b.type, q);
        if (b && b.size <= LIMITE_FOTO - 4096) blob = b; else lado = Math.round(lado * .75);
      }
      img.close?.();
      if (!blob) throw new Error('Não consegui deixar esta foto com até 300 KB. Tente outra.');
      return { blob, largura: w, altura: h, url: URL.createObjectURL(blob) };
    }

    /* ---------------------------------------------------------------- acesso e carga */
    async function conferirAcesso() {
      if (!uid() || !sb()) { X.acesso = null; aplicarAcesso(); return; }
      try { X.acesso = await rpc('acta_acesso'); } catch { X.acesso = null; }
      aplicarAcesso();
    }
    function aplicarAcesso() {
      const pode = !!X.acesso?.pode;
      html.classList.toggle('on-acta', pode);
      if (!pode && WM.isOpen('acta')) WM.close('acta');
      if (!pode) A.badge?.('acta', 0);
    }
    async function carregarPerfis() {
      X.perfis = await rpc('acta_meus');
      if (!X.perfis.some(p => p.id === X.perfil)) {
        X.perfil = (X.perfis.find(p => !p.oficial) || X.perfis[0])?.id || null;
        gravarLocal(CHAVE_PERFIL, X.perfil);
      }
      atualizarSelo();
    }
    async function recarregarTudo() {
      if (!X.acesso?.pode) return;
      X.erro = null;
      try {
        await carregarPerfis();
        X.carregado = true;
        if (eu()) await carregarLinha(true);
      } catch (err) { X.erro = msgErro(err); }
      render();
    }
    async function carregarLinha(doZero) {
      if (!eu() || X.carregando) return;
      X.carregando = true;
      if (doZero) render();
      try {
        const antes = doZero ? null : X.itens[X.itens.length - 1]?.em;
        const r = await rpc('acta_linha', { como: X.perfil, aba: X.aba, antes });
        X.itens = doZero ? r : X.itens.concat(r);
        X.fim = r.length < 30;
        if (doZero) { X.topoEm = X.itens[0]?.em || new Date().toISOString(); X.novos = 0; }
      } catch (err) { toast(msgErro(err)); }
      X.carregando = false;
      render();
    }
    async function atualizarSelo() {
      if (!X.acesso?.pode) return;
      try { A.badge?.('acta', await rpc('acta_nao_lidas')); } catch {}
    }
    // Conferência periódica: posts novos (aviso no topo) e o sino.
    setInterval(async () => {
      if (!X.acesso?.pode || document.hidden) return;
      atualizarSelo();
      if (!WM.isOpen('acta') || X.tela !== 'linha' || !eu() || !X.topoEm) return;
      try {
        const n = await rpc('acta_novos', { como: X.perfil, aba: X.aba, depois: X.topoEm });
        if (n !== X.novos) { X.novos = n; const b = $('.ac-novos', body); if (b) { b.hidden = !n; b.textContent = n === 1 ? '1 post novo' : `${n} posts novos`; } }
      } catch {}
    }, 45000);

    /* ---------------------------------------------------------------- navegação */
    function ir(tela, extra = {}) {
      X.pilha.push({ tela: X.tela, alvo: X.alvo, alvoAba: X.alvoAba, alvoItens: X.alvoItens, fioId: X.fioId, rolagem: $('.ac-rolo', body)?.scrollTop || 0 });
      X.menu = null; X.trocando = false;
      Object.assign(X, { tela }, extra);
      render();
      const r = $('.ac-rolo', body); if (r) r.scrollTop = 0;
    }
    function voltar() {
      const ant = X.pilha.pop();
      X.menu = null; X.trocando = false;
      if (!ant) { X.tela = 'linha'; render(); return; }
      Object.assign(X, { tela: ant.tela, alvo: ant.alvo, alvoAba: ant.alvoAba, alvoItens: ant.alvoItens, fioId: ant.fioId });
      render();
      const r = $('.ac-rolo', body); if (r) r.scrollTop = ant.rolagem || 0;
      if (X.tela === 'fio' && X.fioId) abrirFio(X.fioId, true);
    }
    function inicio() { X.pilha = []; X.tela = 'linha'; X.menu = null; X.trocando = false; carregarLinha(true); }

    async function abrirFio(id, sem) {
      if (!sem) ir('fio', { fioId: id, fio: null });
      try { X.fio = await rpc('acta_fio', { post: id, como: X.perfil }); }
      catch (err) { toast(msgErro(err)); if (!sem) voltar(); return; }
      if (X.tela === 'fio' && X.fioId === id) render();
    }
    async function abrirPerfil(alvo) {
      ir('perfil', { alvo: null, alvoAba: 'posts', alvoItens: [], alvoFim: false });
      try {
        X.alvo = await rpc('acta_perfil', { alvo, como: X.perfil });
        X.alvoItens = await rpc('acta_do_perfil', { perfil: X.alvo.id, como: X.perfil, aba: 'posts' });
        X.alvoFim = X.alvoItens.length < 30;
      } catch (err) { toast(msgErro(err)); voltar(); return; }
      render();
    }
    async function abaPerfil(aba, mais) {
      if (!X.alvo) return;
      if (!mais) { X.alvoAba = aba; X.alvoItens = []; render(); }
      try {
        const r = await rpc('acta_do_perfil', { perfil: X.alvo.id, como: X.perfil, aba: X.alvoAba, antes: mais ? X.alvoItens[X.alvoItens.length - 1]?.em : null });
        X.alvoItens = mais ? X.alvoItens.concat(r) : r;
        X.alvoFim = r.length < 30;
      } catch (err) { toast(msgErro(err)); }
      render();
    }
    async function abrirNotificacoes() {
      ir('notif', { notifs: null });
      try {
        X.notifs = await rpc('acta_notificacoes_de', { como: X.perfil });
        await rpc('acta_marcar_lidas', { como: X.perfil });
        const p = eu(); if (p) p.nao_lidas = 0;
        atualizarSelo();
      } catch (err) { toast(msgErro(err)); X.notifs = []; }
      render();
    }
    async function carregarAdm() {
      try { X.adm.denuncias = await rpc('acta_adm_denuncias', { abertas: X.adm.abertas }); X.adm.carregado = true; }
      catch (err) { toast(msgErro(err)); }
      render();
    }

    /* ---------------------------------------------------------------- pedaços da tela */
    function fotosHTML(fotos) {
      if (!fotos?.length) return '';
      const n = Math.min(fotos.length, 5);
      return `<div class="ac-fotos ac-fotos--${n}">${fotos.map(f => `<button type="button" class="ac-foto" data-a="ver-foto" data-id="${esc(f.id)}" aria-label="Ver foto"><img data-foto="${esc(f.id)}" alt="" ${n === 1 ? `style="aspect-ratio:${f.largura}/${f.altura}"` : ''}></button>`).join('')}</div>`;
    }
    function postHTML(p, o = {}) {
      if (!p) return '';
      if (p.oculto) return `<div class="ac-post ac-post--oculto">${p.apagado ? 'Este post foi apagado.' : 'Este post não está disponível.'}</div>`;
      const a = p.autor || {};
      const apagadoDono = p.apagado && X.acesso?.dono;
      const cab = o.por ? `<div class="ac-post-por">${ic('repost')}<button type="button" data-a="perfil" data-id="${esc(o.por.id)}">${esc(o.por.nome)} repostou</button></div>` : '';
      const resp = p.resposta_a && !o.semResposta ? `<div class="ac-respondendo">Respondendo a <button type="button" data-a="perfil" data-arroba="${esc(p.resposta_a.arroba)}">@${esc(p.resposta_a.arroba)}</button></div>` : '';
      return `<article class="ac-post${o.grande ? ' ac-post--grande' : ''}${apagadoDono ? ' is-apagado' : ''}" data-post="${p.id}"${o.grande ? '' : ' data-a="abrir-post"'} tabindex="0">
        ${cab}
        <div class="ac-post-linha">
          <button type="button" class="ac-post-av" data-a="perfil" data-id="${esc(a.id)}" aria-label="Perfil de @${esc(a.arroba)}">${avatar(a)}</button>
          <div class="ac-post-corpo">
            <header class="ac-post-cab">
              <button type="button" class="ac-nome" data-a="perfil" data-id="${esc(a.id)}"><b>${esc(a.nome)}</b>${nomeOficial(a)}<span>@${esc(a.arroba)}</span></button>
              ${o.grande ? '' : `<span class="ac-ponto">·</span><time datetime="${esc(p.em)}" title="${esc(completo(p.em))}">${esc(quando(p.em))}</time>`}
              ${apagadoDono ? `<span class="ac-selo-apagado">${p.apagado_pela_staff ? 'Apagado pela Staff' : 'Apagado pelo autor'}</span>` : ''}
              <button type="button" class="ac-mais" data-a="menu-post" data-id="${p.id}" aria-label="Mais opções" aria-haspopup="menu">${ic('mais')}</button>
            </header>
            ${resp}
            ${p.texto ? `<div class="ac-texto">${texto(p.texto)}</div>` : ''}
            ${fotosHTML(p.fotos)}
            ${o.grande ? `<div class="ac-quando-grande"><time datetime="${esc(p.em)}">${esc(completo(p.em))}</time></div>` : ''}
            ${p.apagado && !apagadoDono ? '' : `<footer class="ac-acoes">
              <button type="button" class="ac-acao" data-a="responder" data-id="${p.id}" aria-label="Responder (${p.n_respostas})">${ic('responder')}<span>${p.n_respostas ? numero(p.n_respostas) : ''}</span></button>
              <button type="button" class="ac-acao ac-acao--repost${p.eu_repostei ? ' is-on' : ''}" data-a="repostar" data-id="${p.id}" aria-pressed="${!!p.eu_repostei}" aria-label="Repostar (${p.n_repostes})"${p.apagado ? ' disabled' : ''}>${ic('repost')}<span>${p.n_repostes ? numero(p.n_repostes) : ''}</span></button>
              <button type="button" class="ac-acao ac-acao--curtir${p.eu_curti ? ' is-on' : ''}" data-a="curtir" data-id="${p.id}" aria-pressed="${!!p.eu_curti}" aria-label="Curtir (${p.n_curtidas})"${p.apagado ? ' disabled' : ''}>${ic('curtir')}<span>${p.n_curtidas ? numero(p.n_curtidas) : ''}</span></button>
            </footer>`}
          </div>
        </div>
      </article>`;
    }
    const itensHTML = itens => itens.map(i => postHTML(i.post, { por: i.tipo === 'repost' ? i.por : null })).join('');

    function comporHTML(qual, ph) {
      const r = X[qual];
      const n = contar(r.texto);
      const p = eu();
      return `<form class="ac-compor${r.enviando ? ' is-enviando' : ''}" data-compor="${qual}">
        ${p ? `<button type="button" class="ac-post-av" data-a="perfil" data-id="${esc(p.id)}" aria-label="Ver meu perfil" title="Ver meu perfil">${avatar(p)}</button>` : avatar(p)}
        <div class="ac-compor-campo">
          <textarea class="ac-compor-texto" data-compor-texto="${qual}" rows="${qual === 'resposta' ? 2 : 3}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">${esc(r.texto)}</textarea>
          ${r.fotos.length ? `<div class="ac-compor-fotos">${r.fotos.map((f, i) => `<figure><img src="${f.url}" alt="Foto ${i + 1}"><button type="button" data-a="tirar-foto" data-qual="${qual}" data-i="${i}" aria-label="Tirar a foto ${i + 1}">${ic('x')}</button></figure>`).join('')}</div>` : ''}
          <div class="ac-compor-barra">
            <label class="ac-compor-foto${r.fotos.length >= MAX_FOTOS ? ' is-off' : ''}" title="Fotos (até ${MAX_FOTOS})">${ic('foto')}<span class="ac-sr">Adicionar fotos</span>
              <input type="file" accept="image/*,.heic,.heif" multiple data-fotos="${qual}"${r.fotos.length >= MAX_FOTOS ? ' disabled' : ''}></label>
            <span class="ac-compor-info">${r.enviando ? esc(r.enviando) : r.fotos.length ? `${r.fotos.length}/${MAX_FOTOS} fotos` : ''}</span>
            <span class="ac-contador${n > LIMITE ? ' is-passou' : n > LIMITE - 20 ? ' is-quase' : ''}" aria-live="polite">${LIMITE - n}</span>
            <button type="submit" class="os-btn os-btn--primary ac-postar"${(!n && !r.fotos.length) || n > LIMITE || r.enviando ? ' disabled' : ''}>${qual === 'resposta' ? 'Responder' : 'Postar'}</button>
          </div>
        </div>
      </form>`;
    }

    function topoHTML() {
      const p = eu();
      const voltarBtn = X.pilha.length ? `<button type="button" class="ac-topo-btn" data-a="voltar" aria-label="Voltar">${ic('voltar')}</button>` : '';
      const titulo = { linha: '', fio: 'Post', perfil: X.alvo ? `@${X.alvo.arroba}` : 'Perfil', meus: 'Meus perfis', editar: X.editar?.id ? 'Editar perfil' : 'Novo perfil', notif: 'Notificações', busca: 'Buscar perfis', adm: 'Painel dos Donos' }[X.tela] || '';
      const naoLidas = p?.nao_lidas || 0;
      const outras = X.perfis.filter(x => x.id !== X.perfil).reduce((t, x) => t + (x.nao_lidas || 0), 0);
      return `<header class="ac-topo">
        ${voltarBtn}
        ${titulo ? `<b class="ac-topo-titulo">${esc(titulo)}</b>` : `<button type="button" class="ac-eu" data-a="trocar" aria-haspopup="menu" aria-expanded="${X.trocando}">${avatar(p, 'ac-av--p')}<span>${p ? '@' + esc(p.arroba) : 'Sem perfil'}</span>${outras ? `<i class="ac-pontinho" title="Outros perfis têm notificações"></i>` : ''}${ic('seta')}</button>`}
        <span class="ac-topo-esp"></span>
        ${p ? `<button type="button" class="ac-topo-btn" data-a="busca" aria-label="Buscar perfis" title="Buscar perfis">${ic('busca')}</button>
        <button type="button" class="ac-topo-btn" data-a="notif" aria-label="Notificações${naoLidas ? ` (${naoLidas} novas)` : ''}" title="Notificações">${ic('sino')}${naoLidas ? `<i class="ac-selo">${naoLidas > 99 ? '99+' : naoLidas}</i>` : ''}</button>` : ''}
        <button type="button" class="ac-topo-btn" data-a="meus" aria-label="Meus perfis" title="Meus perfis">${ic('perfis')}</button>
        ${X.acesso?.dono ? `<button type="button" class="ac-topo-btn" data-a="adm" aria-label="Painel dos Donos" title="Painel dos Donos">${ic('escudo')}</button>` : ''}
        ${X.trocando ? trocarHTML() : ''}
      </header>`;
    }
    function trocarHTML() {
      const atual = eu();
      return `<div class="ac-pop ac-pop--trocar" role="menu">
        ${atual ? `<button type="button" role="menuitem" class="ac-pop-eu" data-a="perfil" data-id="${esc(atual.id)}">${avatar(atual)}<span class="ac-pop-txt"><b>${esc(atual.nome)}${nomeOficial(atual)}</b><small>Ver meu perfil</small></span></button>
        <button type="button" role="menuitem" class="ac-pop-item" data-a="editar" data-id="${esc(atual.id)}">${ic('foto')}Trocar foto, capa e bio</button>
        <div class="ac-pop-sep" role="separator"></div>
        <small class="ac-pop-rotulo">Postar como</small>` : ''}
        ${X.perfis.map(p => `<button type="button" role="menuitem" class="ac-pop-perfil${p.id === X.perfil ? ' is-atual' : ''}" data-a="usar" data-id="${esc(p.id)}">${avatar(p, 'ac-av--p')}<span class="ac-pop-txt"><b>${esc(p.nome)}${nomeOficial(p)}</b><small>@${esc(p.arroba)}</small></span>${p.nao_lidas ? `<i class="ac-selo">${p.nao_lidas}</i>` : ''}</button>`).join('')}
        <button type="button" role="menuitem" class="ac-pop-item" data-a="meus">${ic('perfis')}Gerenciar perfis</button>
      </div>`;
    }

    function linhaHTML() {
      const p = eu();
      return `<div class="ac-abas" role="tablist">
          <button type="button" role="tab" class="ac-aba${X.aba === 'todos' ? ' is-on' : ''}" aria-selected="${X.aba === 'todos'}" data-a="aba" data-v="todos">Todos</button>
          <button type="button" role="tab" class="ac-aba${X.aba === 'seguindo' ? ' is-on' : ''}" aria-selected="${X.aba === 'seguindo'}" data-a="aba" data-v="seguindo">Seguindo</button>
        </div>
        ${p?.oficial ? `<p class="ac-aviso-oficial">${ic('oficial')} Você está postando como a conta oficial <b>@${esc(p.arroba)}</b>.</p>` : ''}
        ${comporHTML('rascunho', p?.oficial ? 'Escreva o comunicado oficial…' : 'O que está acontecendo em Roma?')}
        <button type="button" class="ac-novos" data-a="novos"${X.novos ? '' : ' hidden'}>${X.novos === 1 ? '1 post novo' : `${X.novos} posts novos`}</button>
        <div class="ac-feed">${X.itens.length ? itensHTML(X.itens) : X.carregando ? '' : `<div class="ac-vazio">${X.aba === 'seguindo' ? 'Siga alguns perfis para ver os posts deles aqui. Toque num @ ou use a busca.' : 'Nenhum post ainda. Que tal o primeiro?'}</div>`}</div>
        ${X.carregando ? '<div class="ac-carregando"><span class="on-spin" aria-hidden="true"></span></div>' : !X.fim && X.itens.length ? '<button type="button" class="os-btn os-btn--ghost ac-mais-itens" data-a="mais-linha">Carregar mais</button>' : ''}`;
    }
    function fioHTML() {
      const f = X.fio;
      if (!f) return '<div class="ac-carregando"><span class="on-spin" aria-hidden="true"></span></div>';
      return `${f.acima.length ? `<div class="ac-fio-acima">${f.acima.map(p => postHTML(p)).join('')}</div>` : ''}
        ${postHTML(f.post, { grande: true })}
        ${f.post.oculto || f.post.apagado ? '' : comporHTML('resposta', `Responder a @${f.post.autor?.arroba || ''}…`)}
        <div class="ac-feed">${f.respostas.map(p => postHTML(p, { semResposta: true })).join('') || '<div class="ac-vazio">Nenhuma resposta ainda.</div>'}</div>`;
    }
    function perfilHTML() {
      const a = X.alvo;
      if (!a) return '<div class="ac-carregando"><span class="on-spin" aria-hidden="true"></span></div>';
      const meu = !!a.meu;
      const botao = meu
        ? `<button type="button" class="os-btn os-btn--ghost" data-a="editar" data-id="${esc(a.id)}">Editar perfil</button>`
        : a.bloqueei
          ? `<button type="button" class="os-btn" data-a="bloquear" data-id="${esc(a.id)}" data-v="0">Desbloquear</button>`
          : `<button type="button" class="os-btn ${a.eu_sigo ? 'os-btn--ghost ac-seguindo' : 'os-btn--primary'}" data-a="seguir" data-id="${esc(a.id)}" data-v="${a.eu_sigo ? 0 : 1}">${a.eu_sigo ? '<span>Seguindo</span>' : 'Seguir'}</button>`;
      return `<section class="ac-perfil">
          <div class="ac-capa${meu && !a.capa ? ' is-vazia' : ''}">${a.capa ? `<img data-foto="${esc(a.capa)}" alt="">` : ''}${meu ? `<button type="button" class="ac-edit-capa-btn" data-a="foto-menu" data-uso="capa" data-id="${esc(a.id)}"${a.capa ? ' aria-haspopup="menu"' : ''}>${ic('foto')}${a.capa ? 'Editar capa' : 'Pôr capa'}</button>` : ''}</div>
          <div class="ac-perfil-topo">
            ${meu ? `<button type="button" class="ac-edit-av ac-perfil-av" data-a="foto-menu" data-uso="avatar" data-id="${esc(a.id)}" aria-label="${a.avatar ? 'Editar foto de perfil' : 'Pôr foto de perfil'}" title="${a.avatar ? 'Editar foto de perfil' : 'Pôr foto de perfil'}">${avatar(a, 'ac-av--g')}<span>${ic('foto')}</span></button>` : avatar(a, 'ac-av--g')}
            <div class="ac-perfil-botoes">${meu ? '' : `<button type="button" class="ac-topo-btn" data-a="menu-perfil" data-id="${esc(a.id)}" aria-label="Mais opções">${ic('mais')}</button>`}${botao}</div>
          </div>
          <h2 class="ac-perfil-nome">${esc(a.nome)}${nomeOficial(a)}</h2>
          <div class="ac-perfil-arroba">@${esc(a.arroba)}${a.me_segue ? '<span class="ac-segue-voce">Segue você</span>' : ''}${a.excluido ? '<span class="ac-selo-apagado">Perfil excluído</span>' : ''}</div>
          ${a.bio ? `<p class="ac-perfil-bio">${texto(a.bio)}</p>` : meu ? `<button type="button" class="ac-perfil-bio ac-perfil-sembio" data-a="editar" data-id="${esc(a.id)}">${ic('lapis')}Escreva uma bio para este perfil</button>` : ''}
          <div class="ac-perfil-num"><span><b>${numero(a.n_seguindo)}</b> seguindo</span><span><b>${numero(a.n_seguidores)}</b> seguidores</span><span><b>${numero(a.n_posts)}</b> posts</span></div>
          ${meu ? `<p class="ac-perfil-segredo">${ic('cadeado')}<span>Este perfil é seu. Só você e os Donos sabem disso.${a.oficial ? '' : a.id === X.perfil ? ' Você está postando com ele agora.' : ''}</span>${a.oficial || a.id === X.perfil ? '' : `<button type="button" class="os-btn os-btn--ghost" data-a="usar" data-id="${esc(a.id)}">Postar com ele</button>`}</p>` : ''}
        </section>
        <div class="ac-abas" role="tablist">
          ${[['posts', 'Posts'], ['respostas', 'Respostas'], ['midia', 'Mídia']].map(([k, n]) => `<button type="button" role="tab" class="ac-aba${X.alvoAba === k ? ' is-on' : ''}" aria-selected="${X.alvoAba === k}" data-a="aba-perfil" data-v="${k}">${n}</button>`).join('')}
        </div>
        <div class="ac-feed">${X.alvoItens.length ? itensHTML(X.alvoItens) : `<div class="ac-vazio">${a.bloqueei ? 'Você bloqueou este perfil.' : meu ? (X.alvoAba === 'midia' ? 'As fotos que você postar com este perfil aparecem aqui.' : X.alvoAba === 'respostas' ? 'Suas respostas a outros posts aparecem aqui.' : 'Você ainda não postou com este perfil.') : 'Nada por aqui ainda.'}</div>`}</div>
        ${!X.alvoFim && X.alvoItens.length ? '<button type="button" class="os-btn os-btn--ghost ac-mais-itens" data-a="mais-perfil">Carregar mais</button>' : ''}`;
    }
    function meusHTML() {
      const pessoais = X.perfis.filter(p => !p.oficial);
      const oficiais = X.perfis.filter(p => p.oficial);
      const card = p => `<div class="ac-meu${p.id === X.perfil ? ' is-atual' : ''}">
          ${avatar(p)}
          <button type="button" class="ac-meu-info" data-a="perfil" data-id="${esc(p.id)}" title="Ver perfil"><b>${esc(p.nome)}${nomeOficial(p)}</b><small>@${esc(p.arroba)}${p.personagem ? ` · ${esc((S().meus || []).find(c => c.id === p.personagem)?.nome || '')}` : ''}</small></button>
          ${p.nao_lidas ? `<i class="ac-selo">${p.nao_lidas}</i>` : ''}
          ${p.id === X.perfil ? '<span class="ac-usando">Usando</span>' : `<button type="button" class="os-btn os-btn--ghost" data-a="usar" data-id="${esc(p.id)}">Usar</button>`}
          <button type="button" class="ac-topo-btn" data-a="editar" data-id="${esc(p.id)}" aria-label="Editar @${esc(p.arroba)}">${ic('lapis')}</button>
        </div>`;
      return `<div class="ac-pagina">
        <p class="ac-explica">Seus perfis são só seus: ninguém sabe de quem é cada @. Os Donos conseguem ver, para moderação. Tudo o que um perfil posta vale dentro do jogo.</p>
        <div class="ac-lista">${pessoais.map(card).join('') || '<div class="ac-vazio">Você ainda não tem perfis.</div>'}</div>
        <button type="button" class="os-btn os-btn--primary ac-novo" data-a="novo"${pessoais.length >= MAX_PERFIS ? ' disabled' : ''}>Novo perfil (${pessoais.length}/${MAX_PERFIS})</button>
        ${oficiais.length ? `<h3 class="ac-sub">Contas oficiais</h3><div class="ac-lista">${oficiais.map(card).join('')}</div>` : ''}
      </div>`;
    }
    function editarHTML() {
      const e = X.editar || {};
      const p = e.id ? X.perfis.find(x => x.id === e.id) : null;
      const meusPersonagens = S().meus || [];
      const trava = p && !p.oficial && p.arroba_trocado_em && (Date.now() - new Date(p.arroba_trocado_em).getTime()) < 30 * 864e5;
      return `<form class="ac-pagina ac-form" data-form="perfil">
        ${p ? `<div class="ac-edit-capa"><div class="ac-capa">${p.capa ? `<img data-foto="${esc(p.capa)}" alt="">` : ''}</div>
          <button type="button" class="ac-edit-capa-btn" data-a="foto-menu" data-uso="capa" data-id="${esc(p.id)}">${ic('foto')}${p.capa ? 'Editar capa' : 'Pôr capa'}</button>
          <button type="button" class="ac-edit-av" data-a="foto-menu" data-uso="avatar" data-id="${esc(p.id)}" aria-label="${p.avatar ? 'Editar foto de perfil' : 'Pôr foto de perfil'}">${avatar(p, 'ac-av--g')}<span>${ic('foto')}</span></button></div>`
          : '<p class="ac-explica">A foto de perfil e a capa ficam liberadas logo depois de criar.</p>'}
        <label class="on-field"><span>@ (de 2 a 16 letras, números ou ponto)</span>
          <input name="arroba" required minlength="2" maxlength="17" pattern="@?[A-Za-z0-9]+(\.[A-Za-z0-9]+)*" title="Letras, números e ponto. O ponto não pode abrir, fechar nem vir repetido." value="${esc(p?.arroba || '')}" autocomplete="off" spellcheck="false" ${p?.oficial && !X.acesso?.dono ? 'readonly' : ''}></label>
        ${trava ? `<small class="ac-dica">O @ deste perfil foi trocado há menos de 30 dias. A próxima troca fica liberada em ${esc(new Date(new Date(p.arroba_trocado_em).getTime() + 30 * 864e5).toLocaleDateString('pt-BR'))}.</small>` : p && !p.oficial ? '<small class="ac-dica">O @ só pode ser trocado uma vez a cada 30 dias.</small>' : ''}
        <label class="on-field"><span>Nome</span><input name="nome" required maxlength="40" value="${esc(p?.nome || '')}"></label>
        <label class="on-field"><span>Bio</span><textarea name="bio" maxlength="160" rows="3">${esc(p?.bio || '')}</textarea></label>
        ${p?.oficial ? '' : `<label class="on-field"><span>De qual personagem é (só você vê)</span><select name="personagem"><option value="">Não dizer</option>${meusPersonagens.map(c => `<option value="${esc(c.id)}"${p?.personagem === c.id ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>`}
        <div class="ac-form-acoes">
          ${p && !p.oficial ? `<button type="button" class="os-btn os-btn--ghost ac-perigo" data-a="excluir-perfil" data-id="${esc(p.id)}">Excluir perfil</button>` : ''}
          <span class="ac-topo-esp"></span>
          <button type="submit" class="os-btn os-btn--primary">${p ? 'Salvar' : 'Criar perfil'}</button>
        </div>
      </form>`;
    }
    function notifHTML() {
      if (X.notifs === null) return '<div class="ac-carregando"><span class="on-spin" aria-hidden="true"></span></div>';
      const frase = { curtida: 'curtiu seu post', resposta: 'respondeu seu post', repost: 'repostou seu post', seguidor: 'começou a seguir você' };
      const icone = { curtida: 'curtir', resposta: 'responder', repost: 'repost', seguidor: 'perfis' };
      return `<div class="ac-lista ac-notifs">${X.notifs.map(n => `<button type="button" class="ac-notif ac-notif--${n.tipo}${n.lida ? '' : ' is-nova'}" ${n.post ? `data-a="abrir-post" data-post="${n.post.id}"` : `data-a="perfil" data-id="${esc(n.de.id)}"`}>
          <span class="ac-notif-ico">${ic(icone[n.tipo])}</span>
          <span class="ac-notif-corpo">${avatar(n.de, 'ac-av--p')}<span><b>${esc(n.de.nome)}</b> <small>@${esc(n.de.arroba)}</small> ${frase[n.tipo]}<time title="${esc(completo(n.em))}"> · ${esc(quando(n.em))}</time></span>
          ${n.post && n.post.texto ? `<em>${esc(n.post.texto)}</em>` : ''}</span>
        </button>`).join('') || '<div class="ac-vazio">Nenhuma notificação para este perfil.</div>'}</div>`;
    }
    function buscaHTML() {
      return `<div class="ac-pagina">
        <label class="on-field"><span>Buscar por @ ou nome</span><input type="search" data-busca value="${esc(X.busca)}" placeholder="@arroba ou nome" autocomplete="off" spellcheck="false"></label>
        <div class="ac-lista">${X.resultados.map(p => `<button type="button" class="ac-resultado" data-a="perfil" data-id="${esc(p.id)}">${avatar(p)}<span><b>${esc(p.nome)}${nomeOficial(p)}</b><small>@${esc(p.arroba)}</small>${p.bio ? `<em>${esc(p.bio)}</em>` : ''}</span></button>`).join('') || (X.busca ? '<div class="ac-vazio">Nenhum perfil encontrado.</div>' : '')}</div>
      </div>`;
    }
    function admHTML() {
      const modo = X.acesso?.modo || 'donos';
      const MODOS = [['desligada', 'Desligada', 'Ninguém entra, nem os Donos.'], ['donos', 'Só os Donos', 'Fase de teste: os jogadores nem veem o ícone.'],
                     ['convidados', 'Donos e convidados', 'Para testar com alguns jogadores.'], ['membros', 'Todos os membros', 'Lançamento: a Acta aparece para todo mundo.']];
      return `<div class="ac-pagina">
        <h3 class="ac-sub">Quem vê a Acta</h3>
        <div class="ac-modos">${MODOS.map(([k, n, d]) => `<label class="ac-modo${modo === k ? ' is-on' : ''}"><input type="radio" name="acta-modo" value="${k}" data-a="modo"${modo === k ? ' checked' : ''}><span><b>${n}</b><small>${d}</small></span></label>`).join('')}</div>
        <h3 class="ac-sub">Denúncias <label class="ac-filtro"><input type="checkbox" data-a="adm-todas"${X.adm.abertas ? '' : ' checked'}> mostrar resolvidas</label></h3>
        <div class="ac-lista">${!X.adm.carregado ? '<div class="ac-carregando"><span class="on-spin" aria-hidden="true"></span></div>' : X.adm.denuncias.map(d => `<div class="ac-denuncia${d.resolvida_em ? ' is-resolvida' : ''}">
            <div class="ac-den-cab"><b>@${esc(d.alvo.arroba)}</b> <small>de ${esc(d.alvo_dono?.discord || d.alvo_dono?.nome || '—')}${d.alvo_dono?.personagem ? ` · ${esc(d.alvo_dono.personagem)}` : ''}</small><time title="${esc(completo(d.em))}">${esc(quando(d.em))}</time></div>
            <p class="ac-den-motivo">${esc(d.motivo)}</p>
            <small class="ac-den-por">Denunciado por ${d.denunciante ? '@' + esc(d.denunciante.arroba) : 'perfil excluído'} (${esc(d.denunciante_discord || '—')})</small>
            ${d.post ? `<div class="ac-den-post">${postHTML(d.post)}</div>` : ''}
            ${d.resolvida_em ? '<span class="ac-usando">Resolvida</span>' : `<button type="button" class="os-btn os-btn--ghost" data-a="resolver" data-id="${d.id}">Marcar como resolvida</button>`}
          </div>`).join('') || '<div class="ac-vazio">Nenhuma denúncia aberta.</div>'}</div>
      </div>`;
    }
    function boasVindasHTML() {
      return `<div class="ac-pagina ac-boas">
        <div class="ac-boas-selo">${ic('oficial')}</div>
        <h2>Acta Diurna</h2>
        <p>O mural de Roma. Crie um perfil para postar, seguir e comentar. Ninguém vai saber que é você: o @ e o nome são o que os outros veem.</p>
        <p class="ac-explica">Você pode ter até ${MAX_PERFIS} perfis. Tudo o que um perfil posta vale dentro do jogo.</p>
      </div>${editarHTML()}`;
    }

    /* ---------------------------------------------------------------- render */
    /* Redesenhar a tela nunca apaga o que está sendo digitado (21/12/2026): antes de trocar o HTML,
       guarda o valor, o foco e o cursor de cada campo de texto da mesma tela; depois, devolve. */
    const chaveCampo = el => {
      const f = el.closest('form')?.dataset.form || el.closest('form')?.dataset.compor || '';
      return `${X.tela}|${X.editar?.id || ''}|${f}|${el.name || el.dataset.comporTexto || (el.matches('[data-busca]') ? 'busca' : '')}`;
    };
    function guardarCampos() {
      const r = { campos: new Map(), foco: null, sel: null };
      for (const el of body.querySelectorAll('input[type="text"], input:not([type]), input[name="arroba"], input[name="nome"], textarea, select')) {
        const k = chaveCampo(el);
        if (k.endsWith('|')) continue;
        // Post, resposta e busca já vivem no estado da Acta (X.rascunho, X.resposta, X.busca): o HTML
        // novo vem com o valor certo, inclusive vazio depois de postar. Só guarda o foco e o cursor.
        if (el.dataset.comporTexto || el.matches('[data-busca]')) {
          if (el === document.activeElement) { r.foco = k; try { r.sel = [el.selectionStart, el.selectionEnd]; } catch {} }
          continue;
        }
        r.campos.set(k, el.value);
        if (el === document.activeElement) { r.foco = k; try { r.sel = [el.selectionStart, el.selectionEnd]; } catch {} }
      }
      return r;
    }
    function devolverCampos(r) {
      if (!r) return;
      for (const el of body.querySelectorAll('input, textarea, select')) {
        const k = chaveCampo(el);
        if (r.campos.has(k) && el.value !== r.campos.get(k)) el.value = r.campos.get(k);
        if (k === r.foco && document.activeElement !== el) { el.focus({ preventScroll: true }); try { if (r.sel) el.setSelectionRange(Math.min(r.sel[0], el.value.length), Math.min(r.sel[1], el.value.length)); } catch {} }
      }
    }
    function render() {
      if (!uid()) { body.innerHTML = '<div class="on-empty"><p>Entre com o Discord para usar a Acta Diurna.</p></div>'; return; }
      if (!X.acesso?.pode) { body.innerHTML = '<div class="on-empty"><p>A Acta Diurna ainda não está aberta.</p></div>'; return; }
      if (X.erro) { body.innerHTML = `<div class="on-empty"><p>${esc(X.erro)}</p><button type="button" class="os-btn" data-a="recarregar">Tentar de novo</button></div>`; return; }
      if (!X.carregado) { body.innerHTML = '<div class="ac-carregando"><span class="on-spin" aria-hidden="true"></span></div>'; return; }
      const foco = document.activeElement?.dataset?.comporTexto || (document.activeElement?.matches?.('[data-busca]') ? 'busca' : null);
      const sel = foco ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
      const rolo = $('.ac-rolo', body)?.scrollTop || 0;
      const digitado = guardarCampos();
      let meio;
      if (!X.perfis.length) { X.editar = X.editar || {}; meio = boasVindasHTML(); }
      else meio = { linha: linhaHTML, fio: fioHTML, perfil: perfilHTML, meus: meusHTML, editar: editarHTML, notif: notifHTML, busca: buscaHTML, adm: admHTML }[X.tela]?.() || linhaHTML();
      body.innerHTML = `<div class="ac">${X.perfis.length ? topoHTML() : ''}<div class="ac-rolo">${meio}</div>${menuHTML()}</div>`;
      devolverCampos(digitado);
      const novoRolo = $('.ac-rolo', body);
      novoRolo.style.scrollBehavior = 'auto';   // volta à posição na hora, sem animar
      novoRolo.scrollTop = rolo;
      if (foco) {
        const el = foco === 'busca' ? $('[data-busca]', body) : $(`[data-compor-texto="${foco}"]`, body);
        if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(sel[0], sel[1]); } catch {} }
      }
      pintarFotos();
    }
    // Atualiza só o rodapé do compositor (contador e botão) enquanto a pessoa digita.
    function atualizarCompor(qual) {
      const f = $(`[data-compor="${qual}"]`, body);
      if (!f) return;
      const r = X[qual], n = contar(r.texto);
      const c = $('.ac-contador', f);
      c.textContent = LIMITE - n;
      c.className = `ac-contador${n > LIMITE ? ' is-passou' : n > LIMITE - 20 ? ' is-quase' : ''}`;
      $('.ac-postar', f).disabled = (!n && !r.fotos.length) || n > LIMITE || !!r.enviando;
    }

    /* ---------------------------------------------------------------- menus */
    function acharPost(id) {
      const n = Number(id);
      const listas = [X.itens.map(i => i.post), X.alvoItens.map(i => i.post), X.fio ? [...X.fio.acima, X.fio.post, ...X.fio.respostas] : []];
      for (const l of listas) { const p = l.find(x => x && x.id === n); if (p) return p; }
      return null;
    }
    function menuHTML() {
      const m = X.menu;
      if (!m) return '';
      const itens = [];
      if (m.tipo === 'post') {
        const p = acharPost(m.id);
        if (!p) return '';
        if (p.pode_apagar) itens.push(`<button type="button" role="menuitem" class="ac-perigo" data-a="apagar" data-id="${p.id}">${p.meu ? 'Apagar post' : 'Apagar post (Staff)'}</button>`);
        if (!p.meu) {
          itens.push(`<button type="button" role="menuitem" data-a="denunciar" data-id="${esc(p.autor.id)}" data-post="${p.id}">Denunciar post</button>`);
          itens.push(`<button type="button" role="menuitem" data-a="bloquear" data-id="${esc(p.autor.id)}" data-v="1">Bloquear @${esc(p.autor.arroba)}</button>`);
        }
        if (X.acesso?.dono) itens.push(`<button type="button" role="menuitem" data-a="quem" data-id="${esc(p.autor.id)}">De quem é @${esc(p.autor.arroba)}?</button>`);
      } else if (m.tipo === 'perfil' && X.alvo) {
        const a = X.alvo;
        itens.push(`<button type="button" role="menuitem" data-a="denunciar" data-id="${esc(a.id)}">Denunciar perfil</button>`);
        itens.push(a.bloqueei ? `<button type="button" role="menuitem" data-a="bloquear" data-id="${esc(a.id)}" data-v="0">Desbloquear</button>`
                              : `<button type="button" role="menuitem" data-a="bloquear" data-id="${esc(a.id)}" data-v="1">Bloquear @${esc(a.arroba)}</button>`);
        if (X.acesso?.dono) itens.push(`<button type="button" role="menuitem" data-a="quem" data-id="${esc(a.id)}">De quem é este perfil?</button>`);
      }
      if (m.tipo === 'foto') {
        const capa = m.uso === 'capa';
        itens.push(`<button type="button" role="menuitem" data-a="foto-perfil" data-uso="${m.uso}" data-id="${esc(m.id)}">${ic('foto')}${capa ? 'Trocar capa' : 'Trocar foto'}</button>`);
        itens.push(`<button type="button" role="menuitem" class="ac-perigo" data-a="tirar-midia" data-uso="${m.uso}" data-id="${esc(m.id)}">${ic('x')}${capa ? 'Tirar capa' : 'Tirar foto'}</button>`);
      }
      if (!itens.length) return '';
      return `<div class="ac-pop ac-pop--menu" role="menu" style="top:${m.y}px;left:${m.x}px">${itens.join('')}</div>`;
    }
    function abrirMenu(tipo, id, botao, extra = {}) {
      const r = botao.getBoundingClientRect(), b = body.getBoundingClientRect();
      X.menu = { ...extra, tipo, id, x: Math.max(8, Math.min(r.right - b.left - 220, b.width - 228)), y: r.bottom - b.top + 4 };
      render();
      $('.ac-pop--menu [role="menuitem"]', body)?.focus();
    }

    /* ---------------------------------------------------------------- diálogos simples */
    function perguntar(titulo, o = {}) {
      return new Promise(ok => {
        const voltarFoco = document.activeElement;
        const d = document.createElement('div');
        d.className = 'enq ac-dialogo';
        d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', titulo);
        d.innerHTML = `<form class="enq-caixa"><header class="enq-topo"><b>${esc(titulo)}</b>${o.texto ? `<small>${esc(o.texto)}</small>` : ''}</header>
          ${o.campo ? `<textarea class="ac-dialogo-campo" maxlength="${o.max || 500}" rows="4" placeholder="${esc(o.campo)}" required></textarea>` : ''}
          <footer class="enq-acoes"><button type="button" class="os-btn os-btn--ghost" data-x>Cancelar</button><button type="submit" class="os-btn ${o.perigo ? 'ac-btn-perigo' : 'os-btn--primary'}">${esc(o.ok || 'Confirmar')}</button></footer></form>`;
        document.body.append(d);
        const fim = v => { document.removeEventListener('keydown', tecla, true); d.remove(); voltarFoco?.focus?.({ preventScroll: true }); ok(v); };
        const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(null); } };
        document.addEventListener('keydown', tecla, true);
        d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) fim(null); });
        d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); fim(o.campo ? d.querySelector('textarea').value.trim() : true); });
        (d.querySelector('textarea') || d.querySelector('[type="submit"]')).focus();
      });
    }
    function verFoto(img) {
      const url = img?.currentSrc || img?.src;
      if (!url) return;
      const voltarFoco = document.activeElement;
      const t = document.createElement('div');
      t.className = 'im-foto-tela'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-modal', 'true'); t.setAttribute('aria-label', 'Foto');
      t.innerHTML = `<figure><img alt="Foto"></figure><button type="button" class="im-foto-x" aria-label="Fechar">×</button>`;
      $('img', t).src = url;
      const fechar = () => { document.removeEventListener('keydown', tecla, true); t.remove(); voltarFoco?.focus?.({ preventScroll: true }); };
      const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); } };
      t.addEventListener('click', fechar);
      document.addEventListener('keydown', tecla, true);
      document.body.append(t);
      $('.im-foto-x', t).focus();
    }

    /* ---------------------------------------------------------------- ações */
    function trocarPost(id, novo) {
      const n = Number(id);
      const troca = p => (p && p.id === n ? Object.assign(p, novo) : p);
      X.itens.forEach(i => troca(i.post));
      X.alvoItens.forEach(i => troca(i.post));
      if (X.fio) { X.fio.acima.forEach(troca); troca(X.fio.post); X.fio.respostas.forEach(troca); }
    }
    async function postar(qual) {
      const r = X[qual];
      if (r.enviando) return;
      const t = r.texto.trim();
      if ((!t && !r.fotos.length) || contar(t) > LIMITE) return;
      const como = X.perfil;
      try {
        const ids = [];
        for (let i = 0; i < r.fotos.length; i++) {
          const f = r.fotos[i];
          if (!f.id) {
            r.enviando = r.fotos.length > 1 ? `Enviando foto ${i + 1} de ${r.fotos.length}…` : 'Enviando a foto…';
            atualizarInfo(qual);
            const d = await enviarFoto(f.blob, como, 'post', fr => { r.enviando = `Enviando foto ${i + 1}… ${Math.round(fr * 100)}%`; atualizarInfo(qual); });
            f.id = d.foto.id;
            FOTOS.set(f.id, { url: f.url, ate: Date.now() + 3600e3 });
          }
          ids.push(f.id);
        }
        r.enviando = 'Publicando…'; atualizarInfo(qual);
        const post = await rpc('acta_postar', { como, texto: t, fotos: ids, responde: qual === 'resposta' ? X.fio?.post?.id : null });
        X[qual] = { texto: '', fotos: [], enviando: false };
        if (qual === 'resposta' && X.fio) { X.fio.respostas.push(post); X.fio.post.n_respostas = (X.fio.post.n_respostas || 0) + 1; }
        else { X.itens.unshift({ tipo: 'post', em: post.em, post }); }
        render();
        // Sem aviso "Post publicado.": o post aparece na hora no topo da linha (ou no fio), que já é a confirmação.
      } catch (err) {
        r.enviando = false;
        render();
        toast(msgErro(err));
      }
    }
    function atualizarInfo(qual) {
      const f = $(`[data-compor="${qual}"]`, body);
      if (!f) return;
      f.classList.toggle('is-enviando', !!X[qual].enviando);
      const i = $('.ac-compor-info', f); if (i) i.textContent = X[qual].enviando || '';
      const b = $('.ac-postar', f); if (b) b.disabled = true;
    }
    async function adicionarFotos(qual, arquivos) {
      const r = X[qual];
      const livres = MAX_FOTOS - r.fotos.length;
      const lista = [...arquivos].filter(f => !f.type || /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name || ''));
      if (!lista.length) return toast('Escolha fotos (JPG, PNG, WebP ou HEIC).');
      if (lista.length > livres) toast(`Cada post leva até ${MAX_FOTOS} fotos.`);
      for (const arq of lista.slice(0, livres)) {
        try { r.fotos.push(await comprimir(arq)); }
        catch (err) { toast(/300 KB/.test(err?.message || '') ? err.message : 'Não consegui abrir uma das fotos. Tente outra.'); }
      }
      render();
    }
    async function salvarPerfil(form) {
      const fd = new FormData(form);
      const dados = { arroba: String(fd.get('arroba') || '').replace(/^@/, '').trim(), nome: String(fd.get('nome') || '').trim(), bio: String(fd.get('bio') || ''), personagem: fd.get('personagem') || null };
      const id = X.editar?.id;
      const botao = form.querySelector('[type="submit"]');
      botao.disabled = true;
      try {
        if (id) {
          await rpc('acta_editar_perfil', { perfil: id, ...dados });
          await carregarPerfis();
          toast('Perfil salvo.');
          voltar();
        } else {
          const p = await rpc('acta_criar_perfil', dados);
          await carregarPerfis();
          X.perfil = p.id; gravarLocal(CHAVE_PERFIL, p.id);
          toast(`@${p.arroba} criado. Agora escolha a foto e a capa.`);
          X.pilha = []; X.tela = 'linha';
          await carregarLinha(true);
          ir('editar', { editar: { id: p.id } });
        }
      } catch (err) { botao.disabled = false; toast(msgErro(err)); }
    }
    async function trocarFotoPerfil(uso, perfilId) {
      const id = perfilId || X.editar?.id;
      if (!id || !window.GUIA_ENQUADRADOR) return;
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*,.heic,.heif';
      inp.addEventListener('change', async () => {
        const arq = inp.files?.[0];
        if (!arq) return;
        const r = await window.GUIA_ENQUADRADOR.abrir(arq, uso === 'capa'
          ? { titulo: 'Enquadrar a capa', proporcao: 3, saida: 1500 }
          : { titulo: 'Enquadrar a foto de perfil', proporcao: 1, redondo: true, saida: 480 });
        if (!r) return;
        toast('Enviando…');
        try {
          const d = await enviarFoto(r.blob, id, uso);
          FOTOS.set(d.foto.id, { url: URL.createObjectURL(r.blob), ate: Date.now() + 3600e3 });
          await carregarPerfis();
          const novo = X.perfis.find(q => q.id === id);
          if (novo && X.alvo?.id === id) { X.alvo.avatar = novo.avatar; X.alvo.capa = novo.capa; }
          render();
          toast(uso === 'capa' ? 'Capa trocada.' : 'Foto de perfil trocada.');
        } catch (err) { toast(msgErro(err)); }
      });
      inp.click();
    }

    const ACOES = {
      recarregar: () => recarregarTudo(),
      voltar: () => voltar(),
      trocar: () => { X.trocando = !X.trocando; X.menu = null; render(); },
      usar: el => { X.perfil = el.dataset.id; gravarLocal(CHAVE_PERFIL, X.perfil); X.trocando = false; inicio(); },
      meus: () => ir('meus'),
      novo: () => ir('editar', { editar: {} }),
      editar: el => ir('editar', { editar: { id: el.dataset.id } }),
      busca: () => ir('busca', { busca: '', resultados: [] }),
      notif: () => abrirNotificacoes(),
      adm: () => { ir('adm'); carregarAdm(); },
      aba: el => { if (X.aba !== el.dataset.v) { X.aba = el.dataset.v; X.itens = []; carregarLinha(true); } },
      'aba-perfil': el => abaPerfil(el.dataset.v),
      'mais-linha': () => carregarLinha(false),
      'mais-perfil': () => abaPerfil(X.alvoAba, true),
      novos: () => { $('.ac-rolo', body).scrollTop = 0; carregarLinha(true); },
      'abrir-post': el => abrirFio(Number(el.dataset.post)),
      perfil: el => abrirPerfil(el.dataset.id || el.dataset.arroba),
      responder: el => { abrirFio(Number(el.dataset.id)); setTimeout(() => $('[data-compor-texto="resposta"]', body)?.focus(), 400); },
      'ver-foto': (el) => verFoto($('img', el)),
      'tirar-foto': el => { const r = X[el.dataset.qual]; const f = r.fotos.splice(Number(el.dataset.i), 1)[0]; if (f?.url && !f.id) URL.revokeObjectURL(f.url); render(); },
      'menu-post': el => abrirMenu('post', Number(el.dataset.id), el),
      'menu-perfil': el => abrirMenu('perfil', el.dataset.id, el),
      'foto-perfil': el => { X.menu = null; trocarFotoPerfil(el.dataset.uso, el.dataset.id); },
      // Com foto (ou capa) já posta, abre o menu Trocar / Tirar; sem, vai direto escolher a imagem.
      'foto-menu': el => {
        const p = X.perfis.find(q => q.id === el.dataset.id);
        const tem = el.dataset.uso === 'capa' ? p?.capa : p?.avatar;
        if (!tem) return trocarFotoPerfil(el.dataset.uso, el.dataset.id);
        abrirMenu('foto', el.dataset.id, el, { uso: el.dataset.uso });
      },
      async 'tirar-midia'(el) {
        const id = el.dataset.id, capa = el.dataset.uso === 'capa';
        X.menu = null;
        try {
          await rpc('acta_tirar_midia', { perfil: id, uso: el.dataset.uso });
          await carregarPerfis();
          if (X.alvo?.id === id) { if (capa) X.alvo.capa = null; else X.alvo.avatar = null; }
          toast(capa ? 'Capa removida.' : 'Foto de perfil removida.');
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async curtir(el) {
        const id = Number(el.dataset.id), p = acharPost(id);
        if (!p) return;
        const ligar = !p.eu_curti;
        trocarPost(id, { eu_curti: ligar, n_curtidas: Math.max(0, (p.n_curtidas || 0) + (ligar ? 1 : -1)) });
        render();
        try { trocarPost(id, await rpc('acta_curtir', { como: X.perfil, post: id, ligar })); }
        catch (err) { trocarPost(id, { eu_curti: !ligar, n_curtidas: p.n_curtidas + (ligar ? -1 : 1) }); toast(msgErro(err)); }
        render();
      },
      async repostar(el) {
        const id = Number(el.dataset.id), p = acharPost(id);
        if (!p) return;
        const ligar = !p.eu_repostei;
        try {
          trocarPost(id, await rpc('acta_repostar', { como: X.perfil, post: id, ligar }));
          toast(ligar ? 'Repostado.' : 'Repost desfeito.');
          if (!ligar) X.itens = X.itens.filter(i => !(i.tipo === 'repost' && i.post.id === id && i.por?.id === X.perfil));
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async seguir(el) {
        const ligar = el.dataset.v === '1';
        try {
          const r = await rpc('acta_seguir', { como: X.perfil, alvo: el.dataset.id, ligar });
          if (X.alvo?.id === el.dataset.id) Object.assign(X.alvo, r);
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async bloquear(el) {
        X.menu = null;
        const ligar = el.dataset.v === '1';
        if (ligar && !(await perguntar('Bloquear este perfil?', { texto: 'Os posts dele somem da sua linha do tempo, e ele não consegue seguir, curtir, responder nem repostar este seu perfil. Ele não é avisado.', ok: 'Bloquear', perigo: true }))) return render();
        try {
          await rpc('acta_bloquear', { como: X.perfil, alvo: el.dataset.id, ligar });
          toast(ligar ? 'Perfil bloqueado.' : 'Perfil desbloqueado.');
          if (X.alvo?.id === el.dataset.id) { X.alvo.bloqueei = ligar; if (ligar) { X.alvo.eu_sigo = false; X.alvo.me_segue = false; } }
          if (ligar) X.itens = X.itens.filter(i => i.post.autor.id !== el.dataset.id && i.por?.id !== el.dataset.id);
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async denunciar(el) {
        X.menu = null; render();
        const motivo = await perguntar('Denunciar', { texto: 'A denúncia vai para os Donos, que conseguem ver de quem é o perfil. Conte o que aconteceu.', campo: 'O que aconteceu?', ok: 'Enviar denúncia' });
        if (!motivo) return;
        try { await rpc('acta_denunciar', { como: X.perfil, alvo: el.dataset.id, post: el.dataset.post ? Number(el.dataset.post) : null, motivo }); toast('Denúncia enviada aos Donos.'); }
        catch (err) { toast(msgErro(err)); }
      },
      async apagar(el) {
        X.menu = null; render();
        const id = Number(el.dataset.id), p = acharPost(id);
        if (!(await perguntar('Apagar este post?', { texto: p?.meu ? 'Ele some para todo mundo. Os Donos continuam vendo, para moderação.' : 'Apagar como Staff: o post some para todo mundo e os Donos continuam vendo.', ok: 'Apagar', perigo: true }))) return;
        try {
          await rpc('acta_apagar', { post: id });
          if (X.acesso?.dono) trocarPost(id, { apagado: true, apagado_pela_staff: !p?.meu });
          else {
            X.itens = X.itens.filter(i => i.post.id !== id);
            X.alvoItens = X.alvoItens.filter(i => i.post.id !== id);
            if (X.fio) { X.fio.respostas = X.fio.respostas.filter(r => r.id !== id); if (X.fio.post.id === id) Object.assign(X.fio.post, { oculto: true, apagado: true }); }
          }
          toast('Post apagado.');
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async quem(el) {
        X.menu = null; render();
        try {
          const d = await rpc('acta_adm_dono', { perfil: el.dataset.id });
          const texto = d.oficial ? 'Conta oficial: só os Donos postam por ela.'
            : `Discord: ${d.discord || '—'}${d.nome ? ` (${d.nome})` : ''}${d.personagem ? ` · personagem: ${d.personagem}` : ''}${d.outros?.length ? ` · outros perfis: ${d.outros.map(o => '@' + o.arroba).join(', ')}` : ''}`;
          await perguntar('De quem é este perfil', { texto, ok: 'Fechar' });
        } catch (err) { toast(msgErro(err)); }
      },
      async 'excluir-perfil'(el) {
        if (!(await perguntar('Excluir este perfil?', { texto: 'O perfil e os posts dele somem para todo mundo, e o @ fica livre. Não dá para desfazer.', ok: 'Excluir', perigo: true }))) return;
        try {
          await rpc('acta_excluir_perfil', { perfil: el.dataset.id });
          await carregarPerfis();
          toast('Perfil excluído.');
          X.pilha = []; X.tela = 'meus'; render();
          if (eu()) carregarLinha(true);
        } catch (err) { toast(msgErro(err)); }
      },
      async resolver(el) {
        try { await rpc('acta_adm_resolver', { denuncia: Number(el.dataset.id) }); await carregarAdm(); toast('Denúncia resolvida.'); }
        catch (err) { toast(msgErro(err)); }
      },
      'adm-todas': el => { X.adm.abertas = !el.checked; carregarAdm(); },
      async modo(el) {
        const v = el.value;
        const nomes = { desligada: 'desligar a Acta para todos', donos: 'deixar a Acta só para os Donos', convidados: 'abrir a Acta para os convidados', membros: 'abrir a Acta para todos os membros' };
        if (!(await perguntar('Mudar quem vê a Acta?', { texto: `Você vai ${nomes[v]}.`, ok: 'Mudar', perigo: v === 'membros' || v === 'desligada' }))) return render();
        try { await rpc('acta_adm_acesso', { modo: v }); X.acesso.modo = v; toast('Acesso da Acta atualizado.'); }
        catch (err) { toast(msgErro(err)); }
        render();
      }
    };

    body.addEventListener('click', e => {
      const alvo = e.target.closest?.('[data-a]');
      // Clique fora fecha os menus.
      if ((X.menu || X.trocando) && !e.target.closest?.('.ac-pop') && !alvo?.matches('[data-a="trocar"], [data-a="menu-post"], [data-a="menu-perfil"]')) {
        X.menu = null; X.trocando = false;
        if (!alvo) return render();
      }
      if (!alvo || !body.contains(alvo)) return;
      if (alvo.matches('input[type="radio"], input[type="checkbox"]')) return;   // tratados no change
      if (alvo.tagName === 'A' || e.target.closest('a')) return;
      // Num post, só o espaço vazio abre o fio; botões e links dentro dele fazem a própria ação.
      if (alvo.dataset.a === 'abrir-post' && e.target.closest('button, a, img[data-foto], .ac-foto') && e.target.closest('[data-a]') !== alvo) return;
      if (alvo.dataset.a === 'abrir-post' && window.getSelection?.()?.toString()) return;
      e.preventDefault();
      e.stopPropagation();
      ACOES[alvo.dataset.a]?.(alvo, e);
    });
    body.addEventListener('change', e => {
      const t = e.target;
      if (t.matches('[data-fotos]')) { adicionarFotos(t.dataset.fotos, t.files || []); t.value = ''; }
      else if (t.matches('input[data-a="modo"]')) ACOES.modo(t);
      else if (t.matches('input[data-a="adm-todas"]')) ACOES['adm-todas'](t);
    });
    let buscaT = null;
    body.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.comporTexto) {
        X[t.dataset.comporTexto].texto = t.value;
        atualizarCompor(t.dataset.comporTexto);
        t.style.height = 'auto'; t.style.height = `${Math.min(280, t.scrollHeight)}px`;
      } else if (t.matches('[data-busca]')) {
        X.busca = t.value;
        clearTimeout(buscaT);
        buscaT = setTimeout(async () => {
          try { X.resultados = X.busca.trim() ? await rpc('acta_buscar_perfis', { termo: X.busca }) : []; } catch (err) { toast(msgErro(err)); }
          if (X.tela === 'busca') render();
        }, 250);
      }
    });
    body.addEventListener('submit', e => {
      const f = e.target;
      e.preventDefault();
      if (f.dataset.compor) postar(f.dataset.compor);
      else if (f.dataset.form === 'perfil') salvarPerfil(f);
    });
    body.addEventListener('keydown', e => {
      if (e.key === 'Escape' && (X.menu || X.trocando)) { e.preventDefault(); e.stopPropagation(); X.menu = null; X.trocando = false; render(); return; }
      // Ctrl/Cmd + Enter publica.
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.dataset?.comporTexto) { e.preventDefault(); postar(e.target.dataset.comporTexto); return; }
      // Enter num post focado abre o fio.
      if (e.key === 'Enter' && e.target.matches?.('.ac-post[data-a="abrir-post"]')) { e.preventDefault(); abrirFio(Number(e.target.dataset.post)); }
    });
    // Colar ou arrastar imagens no compositor.
    body.addEventListener('paste', e => {
      const ta = e.target.closest?.('[data-compor-texto]');
      if (!ta) return;
      const arqs = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type));
      if (!arqs.length || (e.clipboardData.getData('text/plain') || '').trim()) return;
      e.preventDefault();
      adicionarFotos(ta.dataset.comporTexto, arqs);
    });
    body.addEventListener('dragover', e => { if (e.target.closest?.('.ac-compor') && [...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
    body.addEventListener('drop', e => {
      const f = e.target.closest?.('.ac-compor');
      if (!f || !e.dataTransfer?.files?.length) return;
      e.preventDefault();
      adicionarFotos(f.dataset.compor, e.dataTransfer.files);
    });

    /* ---------------------------------------------------------------- integração */
    let contaDe;
    async function aoMudarConta() {
      const quem = uid() || null;
      if (quem !== contaDe) {
        contaDe = quem;
        Object.assign(X, { acesso: null, carregado: false, erro: null, perfis: [], itens: [], pilha: [], tela: 'linha', menu: null, trocando: false });
        FOTOS.clear();
      }
      const antes = JSON.stringify(X.acesso);
      await conferirAcesso();
      if (X.acesso?.pode && !X.carregado && quem) recarregarTudo();
      else if (WM.isOpen('acta') && JSON.stringify(X.acesso) !== antes) render();   // mesma conta, mesmo acesso: não redesenha
    }
    window.addEventListener('duodecima:conta', aoMudarConta);
    P.hooks = P.hooks || {};
    P.hooks.acta = { open() { render(); if (X.acesso?.pode) { if (!X.carregado) recarregarTudo(); else if (X.tela === 'linha' && eu()) carregarLinha(true); } } };
    P.acta = { estado: X, recarregar: recarregarTudo, conferirAcesso };
    if (uid()) aoMudarConta();
  }

  if (window.PRINCIPIA && window.PRINCIPIA.api) start();
  else window.addEventListener('principia:ready', start, { once: true });
})();
