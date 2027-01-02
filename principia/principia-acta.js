/* ==========================================================================
   GUIA DA DUODÉCIMA · Acta Diurna (a rede social da Legião) · 21/12/2026

   - Cada jogador cria até 10 perfis (@, nome, bio, foto, capa). Ninguém sabe de quem é um perfil:
     só o próprio jogador e os Donos. O jogador pode anotar, só para ele, de qual personagem é.
   - Posts de até 280 caracteres com até 5 fotos; linha do tempo Todos e Seguindo; reagir, responder,
     repostar, citar, salvar, fixar, enquete, sequência; seguir, silenciar, bloquear, denunciar; sino por perfil.
   - Tudo o que se posta vale dentro do jogo. Data e hora reais.
   - O autor apaga os próprios posts; Mestres e Donos apagam qualquer um. Os Donos continuam vendo os
     apagados e podem ver de quem é cada perfil. Contas oficiais (Principia e coortes): só os Donos postam
     por enquanto.
   - Lançamento escondido: o banco decide quem entra (config.acta_acesso). Sem acesso, o ícone nem aparece
     (classe on-acta no <html>).
   - Quem decide tudo é o banco (funções acta_* em supabase/migrations/20261221150000_duodecima_acta_diurna.sql e 20261229180000_duodecima_acta_v2.sql).
     Fotos pela Edge Function acta-fotos (Cloudflare R2, mesma cota do iMessage).
   ========================================================================== */
(() => {
  'use strict';

  const LIMITE = 280;
  const MAX_FOTOS = 5;
  const MAX_PERFIS = 10;
  const CHAVE_PERFIL = 'acta_perfil';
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
    cadeado: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    inicio: '<path d="M4 11 12 4.5 20 11"/><path d="M6 9.8V19h4.5v-5h3v5H18V9.8"/>',
    pessoa: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1-3.6 3.6-5.4 7-5.4s6 1.8 7 5.4"/>',
    salvar: '<path d="M7 4.5h10v15l-5-3.8-5 3.8z"/>',
    pena: '<path d="M4.5 19.5C6 11 11 5 19.5 4.5 19 12 14 15.5 7.5 15.5"/><path d="M4.5 19.5 13 10.5"/>',
    enquete: '<path d="M5 19V11M10 19V5M15 19v-6M20 19V8"/>',
    mais1: '<circle cx="12" cy="12" r="8"/><path d="M12 8.5v7M8.5 12h7"/>',
    fixar: '<path d="M9 4.5h6l-.8 6 3 3H6.8l3-3z"/><path d="M12 13.5v6"/>',
    link: '<path d="M10 14a3.5 3.5 0 0 0 5 0l3.5-3.5a3.5 3.5 0 0 0-5-5L12.3 6.7"/><path d="M14 10a3.5 3.5 0 0 0-5 0l-3.5 3.5a3.5 3.5 0 0 0 5 5l1.2-1.2"/>',
    mudo: '<path d="M5 10v4h3l4 3.5v-11L8 10z"/><path d="m16 10 4 4M20 10l-4 4"/>',
    bloquear: '<circle cx="12" cy="12" r="8"/><path d="m6.5 6.5 11 11"/>',
    emoji: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c.8 1.4 2 2.1 3.5 2.1s2.7-.7 3.5-2.1M9 9.5v.6M15 9.5v.6"/>',
    bandeira: '<path d="M6 20V4.5h11l-2.5 4 2.5 4H6"/>',
    arroba: '<circle cx="12" cy="12" r="3.5"/><path d="M15.5 8.5V13a2.5 2.5 0 0 0 5 0v-1a8.5 8.5 0 1 0-3.5 6.9"/>',
    citar: '<path d="M10 7H5v6h4c0 2-1 3.5-3 4M19 7h-5v6h4c0 2-1 3.5-3 4"/>'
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
      perfis: [], perfil: lerLocal(CHAVE_PERFIL, null), total: 0,
      tela: 'linha', pilha: [],
      aba: 'todos', itens: [], fim: false, carregando: false, novos: 0, topoEm: null, semAuto: false,
      fio: null, fioId: null, respondendo: null, abertos: new Set(),
      alvo: null, alvoAba: 'posts', alvoItens: [], alvoFim: false, ligados: null,
      notifs: [], notifFim: true, notifFiltro: '',
      busca: '', buscaAba: 'perfis', resultados: [], postsBusca: [], buscaFim: true,
      salvos: [], salvosFim: true, descobrir: null,
      editar: null,            // { id?: perfil existente } ou {} para novo
      citar: null,             // post que está sendo citado na tela de escrever
      rascunhos: new Map(),    // 'post' | 'r<id>' (resposta a um post) | 'c<id>' (citação)
      adm: { denuncias: [], abertas: true, carregado: false, convidados: [], termo: '' }
    };
    const eu = () => X.perfis.find(p => p.id === X.perfil) || null;
    // Um rascunho por post: a resposta começada num lugar nunca aparece em outro.
    function rasc(k) {
      if (!X.rascunhos.has(k)) X.rascunhos.set(k, { texto: '', fotos: [], extras: [], enquete: null, enviando: false });
      return X.rascunhos.get(k);
    }
    const REACOES = { curtir: ['❤️', 'Curtir'], louro: ['🌿', 'Louros'], riso: ['😂', 'Riso'], luto: ['🕯️', 'Luto'], furia: ['🔥', 'Fúria'] };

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
      const links = [];
      return window.PrincipiaLinks(esc(t || ''), h => `\u0000${links.push(h) - 1}\u0000`)
        .replace(/(^|[^\w/.@])@([A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)/g, (tudo, antes, a) => a.length >= 2 && a.length <= 16 ? `${antes}<button type="button" class="ac-mencao" data-a="perfil" data-arroba="${a}">@${a}</button>` : tudo)
        .replace(/(^|[^\w&])#([\p{L}\p{N}_]{2,40})/gu, '$1<button type="button" class="ac-tag" data-a="tag" data-tag="$2">#$2</button>')
        .replace(/\n/g, '<br>')
        .replace(/\u0000(\d+)\u0000/g, (_, i) => links[i]);
    }
    const nomeOficial = p => p?.oficial ? `<span class="ac-oficial" title="Conta oficial">${ic('oficial')}</span>` : '';

    /* ---------------------------------------------------------------- fotos (links assinados) */
    const FOTOS = new Map();          // id → { url, ate }
    const pedindo = new Set(), falhou = new Map();   // foto que não veio só é pedida de novo depois de 20 s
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
        else if (!pedindo.has(img.dataset.foto) && !(falhou.get(img.dataset.foto) > Date.now() - 20000)) faltam.push(img.dataset.foto);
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
          for (const id of parte) if (!FOTOS.has(id)) falhou.set(id, Date.now());
        }
        pintarFotos();
        document.querySelectorAll('.ac-visor').forEach(v => pintarFotos(v));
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
    // Fotos de post: inteiras, até 2048 px e 1 MB (principia-imagem.js, a mesma conta do iMessage).
    async function comprimir(arquivo) {
      const r = await window.GUIA_IMAGEM.comprimir(arquivo);
      return { ...r, url: URL.createObjectURL(r.blob) };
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
      ligarCanal();
    }
    async function carregarPerfis() {
      X.perfis = await rpc('acta_meus');
      if (!X.perfis.some(p => p.id === X.perfil)) {
        X.perfil = (X.perfis.find(p => !p.oficial) || X.perfis[0])?.id || null;
        gravarLocal(CHAVE_PERFIL, X.perfil);
      }
      X.total = X.perfis.reduce((t, p) => t + (p.nao_lidas || 0), 0);
      A.badge?.('acta', X.total);
    }
    async function recarregarTudo() {
      if (!X.acesso?.pode) return;
      X.erro = null;
      try {
        await carregarPerfis();
        X.carregado = true;
        if (eu()) { await carregarLinha(true); carregarDescobrir(); }
      } catch (err) { X.erro = msgErro(err); }
      render();
      abrirPedido();
    }
    let seqLinha = 0;
    async function carregarLinha(doZero) {
      if (!eu() || (X.carregando && !doZero)) return;
      const vez = ++seqLinha, como = X.perfil;
      X.carregando = true;
      if (doZero && !X.itens.length) render();
      try {
        const antes = doZero ? null : X.itens[X.itens.length - 1]?.em;
        const r = await rpc('acta_linha', { como, aba: X.aba, antes });
        if (vez !== seqLinha) return;   // trocou de aba ou de perfil no meio do caminho
        X.itens = doZero ? r : X.itens.concat(r);
        X.fim = r.length < 30;
        X.semAuto = false;
        if (doZero) { X.topoEm = X.itens[0]?.em || new Date().toISOString(); X.novos = 0; }
      } catch (err) { if (vez !== seqLinha) return; X.semAuto = true; toast(msgErro(err)); }
      X.carregando = false;
      if (X.tela === 'linha') render();
    }
    async function carregarDescobrir() {
      if (!eu()) return;
      const como = X.perfil;
      try { const r = await rpc('acta_descobrir', { como }); if (como === X.perfil) { X.descobrir = r; if (!digitando()) render(); } } catch {}
    }
    const digitando = () => body.contains(document.activeElement) && document.activeElement.matches('textarea, input:not([type="radio"]):not([type="checkbox"])');

    /* ---------------------------------------------------------------- ao vivo
       Um canal avisa só "algo mudou" (nunca quem mudou); cada um busca no banco o que pode ver.
       A conferência a cada 45 s continua como reserva, se o canal cair. */
    let canal = null, canalDe = null, vivoT = null;
    function ligarCanal() {
      const c = sb(), quem = X.acesso?.pode ? uid() : null;
      if (canalDe === quem) return;
      if (canal) { try { c?.removeChannel(canal); } catch {} canal = null; }
      canalDe = quem;
      if (!c || !quem) return;
      try {
        canal = c.channel('acta-mural', { config: { broadcast: { self: false } } })
          .on('broadcast', { event: 'mudou' }, () => { clearTimeout(vivoT); vivoT = setTimeout(atualizarVivo, 800 + Math.random() * 1200); })
          .subscribe();
      } catch {}
    }
    function avisarMudanca() { try { canal?.send({ type: 'broadcast', event: 'mudou', payload: {} }); } catch {} }
    let vivoRodando = false;
    async function atualizarVivo() {
      if (!X.acesso?.pode || document.hidden || vivoRodando) return;
      vivoRodando = true;
      try {
        const total = await rpc('acta_nao_lidas');
        if (total !== X.total) { await carregarPerfis(); pintarNav(); }
        if (!WM.isOpen('acta') || !eu()) return;
        if (X.topoEm) {
          const n = await rpc('acta_novos', { como: X.perfil, aba: X.aba, depois: X.topoEm });
          if (n !== X.novos) {
            X.novos = n;
            const b = $('.ac-novos', body); if (b) { b.hidden = !n; b.textContent = txtNovos(n); }
            pintarNav();
          }
        }
        if (X.tela === 'fio' && X.fioId && X.fio && !digitando() && !popAberto) {
          const id = X.fioId, como = X.perfil, f = await rpc('acta_fio', { post: id, como });
          if (X.tela === 'fio' && X.fioId === id && como === X.perfil && !digitando() && !popAberto && JSON.stringify(f) !== JSON.stringify(X.fio)) { X.fio = f; render(); }
        }
      } catch {} finally { vivoRodando = false; }
    }
    setInterval(atualizarVivo, 45000);
    const txtNovos = n => n === 1 ? '1 post novo' : `${n} posts novos`;

    /* ---------------------------------------------------------------- navegação
       Cada tela aberta entra na pilha e também no histórico do navegador: o "voltar" do celular ou do
       navegador volta uma tela da Acta e, no início, fecha a janela (sem sair do Guia). */
    const GUARDA = ['tela', 'alvo', 'alvoAba', 'alvoItens', 'alvoFim', 'fio', 'fioId', 'editar', 'citar', 'busca', 'buscaAba', 'resultados', 'postsBusca', 'buscaFim', 'ligados', 'salvos', 'salvosFim', 'respondendo'];
    const rolagem = () => $('.ac-rolo', body)?.scrollTop || 0;
    const rolarPara = y => { const r = $('.ac-rolo', body); if (r) r.scrollTop = y; };
    function ir(tela, extra = {}) {
      const s = { rolagem: rolagem() };
      for (const k of GUARDA) s[k] = X[k];
      X.pilha.push(s);
      Object.assign(X, { respondendo: null, citar: null, semAuto: false, tela }, extra);
      render();
      rolarPara(0);
      acertarHistorico();
    }
    function voltar(semHistorico) {
      const ant = X.pilha.pop();
      if (!ant) X.tela = 'linha';
      else for (const k of GUARDA) X[k] = ant[k];
      X.semAuto = false;
      render();
      rolarPara(ant?.rolagem || 0);
      if (!semHistorico) acertarHistorico();
      if (X.tela === 'fio' && X.fioId) carregarFio(X.fioId);
      else if (X.tela === 'perfil' && X.alvo) atualizarAlvo();
      else if (X.tela === 'linha' && !X.itens.length) carregarLinha(true);
    }
    // Início: some com a pilha toda. Já no início, sobe ao topo e atualiza.
    function inicio() {
      X.pilha = []; X.tela = 'linha'; X.respondendo = null; X.citar = null;
      render(); rolarPara(0);
      acertarHistorico();
      carregarLinha(true);
    }
    // Itens do menu fixo partem sempre do início, para "voltar" nunca virar uma escada.
    function doMenu(abrir, jaEsta) {
      if (jaEsta) { rolarPara(0); return; }
      if (X.pilha.length) { const base = X.pilha[0]; X.pilha = []; for (const k of GUARDA) X[k] = base[k]; X.tela = 'linha'; render(); rolarPara(base.rolagem || 0); }
      abrir();
    }

    let H = 0, acertando = false, esperaPop = null;
    const alvoH = () => WM.isOpen('acta') ? X.pilha.length + 1 : 0;
    async function acertarHistorico() {
      if (acertando) return;
      acertando = true;
      try {
        while (H !== alvoH()) {
          const n = alvoH();
          if (H < n) { H++; history.pushState({ ...(history.state || {}), acta: H }, ''); }
          else if (history.state?.acta !== H) H = n;   // outro app mexeu no histórico depois: não arrisca voltar
          else {
            await new Promise(ok => { esperaPop = ok; history.go(n - H); setTimeout(ok, 700); });
            esperaPop = null; H = n;
          }
        }
      } catch (err) { console.warn('[Acta] histórico', err); H = alvoH(); }
      acertando = false;
    }
    window.addEventListener('popstate', e => {
      if (!e.isTrusted) return;
      if (esperaPop) { e.stopImmediatePropagation(); esperaPop(); return; }
      if (!H) return;
      let n = e.state?.acta;
      if (typeof n !== 'number') n = WM.isOpen('reader') ? H - 1 : 0;
      if (n === H) return;   // o movimento foi de outro app
      e.stopImmediatePropagation();
      if ($('.enq') || $('.im-foto-tela')) fecharCamadas();
      if (n > H) { H = n; acertarHistorico(); return; }   // "avançar": não há o que reabrir
      H = n;
      if (n <= 0) { WM.close('acta'); return; }
      while (X.pilha.length + 1 > n) voltar(true);
    }, true);
    const fecharCamadas = () => document.dispatchEvent(new CustomEvent('acta:fechar'));

    async function carregarFio(id) {
      const como = X.perfil;
      let f;
      try { f = await rpc('acta_fio', { post: id, como }); }
      catch (err) { if (X.tela === 'fio' && X.fioId === id && !X.fio) { toast(msgErro(err)); voltar(); } return; }
      if (X.tela !== 'fio' || X.fioId !== id || como !== X.perfil) return;
      X.fio = f;
      render();
    }
    async function abrirFio(id, o = {}) {
      if (!(X.tela === 'fio' && X.fioId === id)) ir('fio', { fioId: id, fio: null });
      await carregarFio(id);
      if (o.foco && X.fioId === id) focarCompor(`r${id}`);
    }
    function focarCompor(chave) {
      const t = $(`[data-compor-texto="${chave}"]`, body);
      if (!t) return;
      t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length);
      t.closest('form').scrollIntoView({ block: 'nearest' });
    }
    async function abrirPerfil(alvo) {
      const chave = String(alvo).replace(/^@/, '').toLowerCase();
      if (X.tela === 'perfil' && X.alvo && (X.alvo.id === alvo || X.alvo.arroba.toLowerCase() === chave)) { rolarPara(0); return; }
      const pedido = {};
      ir('perfil', { alvo: null, alvoAba: 'posts', alvoItens: null, alvoFim: false, pedidoAlvo: pedido });
      const vale = () => X.tela === 'perfil' && X.pedidoAlvo === pedido && !X.alvo;
      try {
        const a = await rpc('acta_perfil', { alvo, como: X.perfil });
        const itens = await rpc('acta_do_perfil', { perfil: a.id, como: X.perfil, aba: 'posts' });
        if (!vale()) return;
        Object.assign(X, { alvo: a, alvoItens: itens, alvoFim: itens.length < 30 });
      } catch (err) { if (vale()) { toast(msgErro(err)); voltar(); } return; }
      render();
    }
    async function atualizarAlvo() {
      const id = X.alvo?.id;
      if (!id) return;
      try {
        const a = await rpc('acta_perfil', { alvo: id, como: X.perfil });
        if (X.alvo?.id !== id || JSON.stringify(a) === JSON.stringify(X.alvo)) return;
        X.alvo = a;
        if (X.tela === 'perfil' && !popAberto) render();
      } catch {}
    }
    async function abaPerfil(aba, mais) {
      const a = X.alvo;
      if (!a) return;
      if (!mais) { X.alvoAba = aba; X.alvoItens = null; render(); }
      try {
        const r = await rpc('acta_do_perfil', { perfil: a.id, como: X.perfil, aba, antes: mais ? X.alvoItens[X.alvoItens.length - 1]?.em : null });
        if (X.alvo?.id !== a.id || X.alvoAba !== aba) return;
        X.alvoItens = mais ? X.alvoItens.concat(r) : r;
        X.alvoFim = r.length < 30;
      } catch (err) { X.semAuto = true; X.alvoItens ||= []; toast(msgErro(err)); }
      render();
    }
    async function abrirNotificacoes(filtro = '') {
      if (X.tela !== 'notif') ir('notif', { notifs: null, notifFiltro: filtro });
      else { X.notifs = null; X.notifFiltro = filtro; render(); }
      const como = X.perfil;
      conferirAvisos();
      try {
        const r = await rpc('acta_notificacoes_de', { como, filtro: filtro || null });
        if (X.notifFiltro !== filtro || como !== X.perfil) return;
        X.notifs = r; X.notifFim = r.length < 40;
        await rpc('acta_marcar_lidas', { como });
        await carregarPerfis();
      } catch (err) { toast(msgErro(err)); X.notifs ||= []; X.notifFim = true; }
      if (X.tela === 'notif') render(); else pintarNav();
    }
    /* Avisos no aparelho (30/12/2026): a mesma permissão do iMessage, com liga e desliga só da Acta. */
    let avisosActa = null;   // true/false neste aparelho; null = ainda não sei
    const AV = () => P.imessage?.avisos;
    async function conferirAvisos() {
      const a = AV();
      if (!a) return;
      try { await a.pronto; avisosActa = a.estado() === 'ligado' && a.endpoint() ? await rpc('acta_push_estado', { endpoint: a.endpoint() }) : null; } catch { avisosActa = null; }
      if (X.tela === 'notif' && WM.isOpen('acta')) { const b = $('.ac-avisos', body); if (b) b.outerHTML = avisosHTML(); }
    }
    function avisosHTML() {
      const e = AV()?.estado?.() || 'sem-suporte';
      if (e === 'carregando') return '<div class="ac-avisos" hidden></div>';
      const ligado = e === 'ligado' && avisosActa === true;
      const txt = e === 'sem-suporte' ? 'Este navegador não recebe avisos.' : e === 'ios-instalar' ? 'No iPhone, instale o Principia na Tela de Início para receber avisos.'
        : e === 'negado' ? 'Os avisos estão bloqueados nas permissões do navegador.' : 'Respostas, menções e convites, mesmo com o site fechado.';
      return `<div class="ac-avisos"><span><b>Avisos neste aparelho</b><small>${txt}</small></span>${/^(sem-suporte|negado)$/.test(e) ? '' : `<button type="button" class="ac-chave" role="switch" aria-checked="${ligado}" aria-label="Avisos da Acta neste aparelho" data-a="avisos"><i></i></button>`}</div>`;
    }
    async function alternarAvisos() {
      const a = AV();
      if (!a) return;
      if (a.estado() !== 'ligado') {
        await a.alternar();   // pede a permissão (ou explica por que não dá)
        if (a.estado() !== 'ligado') return conferirAvisos();
        await rpc('acta_push_ligar', { endpoint: a.endpoint(), ligado: true });
      } else {
        const novo = avisosActa !== true;
        await rpc('acta_push_ligar', { endpoint: a.endpoint(), ligado: novo });
        toast(novo ? 'Avisos da Acta ligados neste aparelho.' : 'Avisos da Acta desligados. Os do iMessage continuam.');
      }
      await conferirAvisos();
    }
    async function maisNotificacoes() {

      try {
        const r = await rpc('acta_notificacoes_de', { como: X.perfil, antes: X.notifs[X.notifs.length - 1]?.id, filtro: X.notifFiltro || null });
        X.notifs = X.notifs.concat(r); X.notifFim = r.length < 40;
      } catch (err) { X.semAuto = true; toast(msgErro(err)); }
      if (X.tela === 'notif') render();
    }
    async function abrirSalvos() {
      ir('salvos', { salvos: null, salvosFim: true });
      await maisSalvos(true);
    }
    async function maisSalvos(doZero) {
      try {
        const r = await rpc('acta_salvos_de', { como: X.perfil, antes: doZero ? null : X.salvos[X.salvos.length - 1]?.em });
        X.salvos = doZero ? r : X.salvos.concat(r); X.salvosFim = r.length < 30;
      } catch (err) { X.semAuto = true; X.salvos ||= []; toast(msgErro(err)); }
      if (X.tela === 'salvos') render();
    }
    function abrirBusca(termo = '') {
      ir('busca', { busca: termo, buscaAba: termo.startsWith('#') ? 'posts' : 'perfis', resultados: [], postsBusca: [], buscaFim: true });
      if (termo) buscar(); else { $('[data-busca]', body)?.focus({ preventScroll: true }); carregarDescobrir(); }
    }
    async function buscar(mais) {
      const termo = X.busca.trim(), aba = X.buscaAba;
      if (!termo) { X.resultados = []; X.postsBusca = []; X.buscaFim = true; if (X.tela === 'busca') render(); return; }
      try {
        if (aba === 'perfis') {
          const r = await rpc('acta_buscar_perfis', { termo });
          if (X.busca.trim() !== termo || X.buscaAba !== aba) return;
          X.resultados = r;
        } else {
          const r = await rpc('acta_buscar_posts', { como: X.perfil, termo, antes: mais ? X.postsBusca[X.postsBusca.length - 1]?.post.id : null });
          if (X.busca.trim() !== termo || X.buscaAba !== aba) return;
          X.postsBusca = mais ? X.postsBusca.concat(r) : r; X.buscaFim = r.length < 30;
        }
      } catch (err) { X.semAuto = true; toast(msgErro(err)); }
      if (X.tela === 'busca') render();
    }
    async function abrirLigados(lista) {
      const a = X.alvo;
      if (!a) return;
      const l = { lista, de: a, itens: null };
      ir('ligados', { ligados: l });
      try { l.itens = await rpc('acta_ligados', { perfil: a.id, como: X.perfil, lista }); }
      catch (err) { toast(msgErro(err)); l.itens = []; }
      if (X.ligados === l) render();
    }
    async function carregarAdm() {
      try {
        [X.adm.denuncias, X.adm.convidados] = await Promise.all([rpc('acta_adm_denuncias', { abertas: X.adm.abertas }), rpc('acta_adm_convidados', { termo: X.adm.termo || null })]);
        X.adm.carregado = true;
      } catch (err) { toast(msgErro(err)); }
      if (X.tela === 'adm') render();
    }
    // Rolagem contínua: o botão "Carregar mais" fica no fim e se aperta sozinho quando chega perto.
    let maisEm = false;
    async function carregarMais() {
      if (maisEm) return;
      maisEm = true;
      try {
        if (X.tela === 'linha') await carregarLinha(false);
        else if (X.tela === 'perfil') await abaPerfil(X.alvoAba, true);
        else if (X.tela === 'notif') await maisNotificacoes();
        else if (X.tela === 'salvos') await maisSalvos();
        else if (X.tela === 'busca') await buscar(true);
      } finally { maisEm = false; vigiarFim(); }
    }
    let vigia = null;
    function vigiarFim() {
      vigia?.disconnect(); vigia = null;
      const b = $('.ac-mais-itens', body);
      if (!b || X.semAuto || !window.IntersectionObserver) return;
      vigia = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) carregarMais(); }, { root: $('.ac-rolo', body), rootMargin: '500px 0px' });
      vigia.observe(b);
    }
    const maisHTML = fim => fim ? '' : '<button type="button" class="os-btn os-btn--ghost ac-mais-itens" data-a="mais">Carregar mais</button>';

    // Link de um post ou perfil: principia.html?acta=p12 ou ?acta=@livia. Os avisos no aparelho mandam também
    // o perfil avisado (&perfil=…); o do convite manda ?acta=inicio.
    let pedido = null, pedidoPerfil = null;
    try {
      const q = new URLSearchParams(location.search);
      pedido = q.get('acta') || sessionStorage.getItem('acta_pedido');
      if (q.has('acta')) {
        sessionStorage.setItem('acta_pedido', pedido);   // sobrevive à ida e volta do login
        pedidoPerfil = q.get('perfil');
        q.delete('acta'); q.delete('perfil');
        history.replaceState(history.state, '', location.pathname + (q.size ? `?${q}` : '') + location.hash);
      }
    } catch {}
    async function abrirPedido() {
      if (!pedido || (!eu() && pedido !== 'inicio')) return;
      const v = pedido, de = pedidoPerfil; pedido = pedidoPerfil = null;
      try { sessionStorage.removeItem('acta_pedido'); } catch {}
      if (!/^(p\d{1,15}|@[A-Za-z0-9.]{2,16}|inicio)$/.test(v)) return;
      await A.openUtil('acta', null);
      if (v === 'inicio') return;
      if (de && de !== X.perfil && X.perfis.some(p => p.id === de)) { X.perfil = de; gravarLocal(CHAVE_PERFIL, de); X.itens = []; X.descobrir = null; }
      if (v[0] === '@') abrirPerfil(v.slice(1)); else abrirFio(Number(v.slice(1)));
    }
    navigator.serviceWorker?.addEventListener('message', async e => {
      if (e.data?.tipo !== 'acta-abrir') return;
      pedido = String(e.data.acta || ''); pedidoPerfil = e.data.perfil || null;
      if (!X.acesso?.pode) await conferirAcesso();   // convite recém-chegado com o site aberto
      if (X.acesso?.pode && (!X.carregado || !eu())) recarregarTudo(); else abrirPedido();
    });
    async function copiarLink(v) {
      const url = `${location.origin}${location.pathname}?acta=${v}`;
      try { await navigator.clipboard.writeText(url); toast('Link copiado.'); }
      catch { await perguntar('Link', { texto: 'Copie o endereço abaixo.', campo: 'Link', valor: url, ok: 'Fechar' }); }
    }

    /* ---------------------------------------------------------------- pedaços da tela */
    const girando = '<div class="ac-carregando"><span class="on-spin" aria-hidden="true"></span><span class="ac-sr">Carregando</span></div>';
    function fotosHTML(fotos) {
      if (!fotos?.length) return '';
      // Cada foto aparece inteira: numa linha, a largura de cada uma segue a proporção dela e a altura fica igual.
      const fs = fotos.slice(0, 5).map((f, i) => ({ f, i, r: Math.max(.2, Math.min(5, (Number(f.largura) || 4) / (Number(f.altura) || 3))) }));
      const n = fs.length, soma = l => l.reduce((t, x) => t + x.r, 0);
      const corte = n === 3 ? (soma(fs) > 2.2 && fs[0].r >= 1 ? 1 : 3) : n >= 4 ? 2 : n;
      const linhas = [fs.slice(0, corte), fs.slice(corte)].filter(l => l.length);
      // Foto em pé não passa de 640 px de altura, e foto pequena não é esticada além do tamanho dela.
      const teto = Math.min(...linhas.map(l => 640 * soma(l)), n === 1 ? Math.max(200, Number(fotos[0].largura) || 9999) : 9999);
      const foto = ({ f, i, r }) => `<button type="button" class="ac-foto" style="flex:${(r * 100).toFixed(2)} 1 0;aspect-ratio:${r.toFixed(4)}" data-a="ver-foto" data-id="${esc(f.id)}" data-desc="${esc(f.descricao || '')}" aria-label="${esc(f.descricao ? `Ver foto: ${f.descricao}` : `Ver foto ${i + 1}`)}"><img data-foto="${esc(f.id)}" alt="${esc(f.descricao || '')}"></button>`;
      return `<div class="ac-fotos" style="max-width:${Math.round(teto)}px">${linhas.map(l => `<div class="ac-fotos-linha">${l.map(foto).join('')}</div>`).join('')}</div>`;
    }
    function citaHTML(c) {
      if (!c) return '';
      if (c.oculto) return '<div class="ac-cita ac-cita--oculta">O post citado não está disponível.</div>';
      return `<div class="ac-cita" data-a="abrir-post" data-post="${c.id}" role="link" tabindex="0" aria-label="Post citado de @${esc(c.autor.arroba)}">
        <div class="ac-cita-cab">${avatar(c.autor, 'ac-av--pp')}<b>${esc(c.autor.nome)}</b>${nomeOficial(c.autor)}<span>@${esc(c.autor.arroba)} · ${esc(quando(c.em))}</span></div>
        ${c.texto ? `<div class="ac-texto">${window.PrincipiaLinks(esc(c.texto)).replace(/\n/g, '<br>')}</div>` : ''}${fotosHTML(c.fotos)}</div>`;
    }
    function falta(iso) {
      const m = Math.max(1, Math.ceil((new Date(iso) - Date.now()) / 60000));
      return m >= 2880 ? `${Math.round(m / 1440)} dias` : m >= 120 ? `${Math.round(m / 60)} horas` : m >= 60 ? '1 hora' : `${m} min`;
    }
    function enqueteHTML(p) {
      const e = p.enquete;
      if (!e) return '';
      const fim = e.encerrada || new Date(e.encerra_em) <= Date.now();
      const aberta = !fim && e.meu_voto == null && !p.apagado;
      const mostra = e.opcoes[0]?.votos != null;
      const maior = mostra ? Math.max(...e.opcoes.map(o => o.votos)) : 0;
      return `<div class="ac-enquete">${e.opcoes.map(o => {
        const pc = mostra && e.total ? Math.round(o.votos / e.total * 100) : 0;
        const barra = mostra ? `<i style="width:${pc}%"></i>` : '';
        const dentro = `${barra}<span>${esc(o.texto)}${e.meu_voto === o.n ? ' <em>seu voto</em>' : ''}</span>${mostra ? `<b>${pc}%</b>` : ''}`;
        return aberta ? `<button type="button" class="ac-opcao" data-a="votar" data-id="${p.id}" data-n="${o.n}">${dentro}</button>`
          : `<div class="ac-opcao is-fechada${mostra && maior && o.votos === maior ? ' is-maior' : ''}">${dentro}</div>`;
      }).join('')}<small>${e.total === 1 ? '1 voto' : `${numero(e.total)} votos`} · ${fim ? 'encerrada' : `termina em ${falta(e.encerra_em)}`}</small></div>`;
    }
    function acoesHTML(p) {
      if (p.apagado) return '';
      const minha = p.minha_reacao;
      const tipos = Object.entries(p.reacoes || {}).sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 3);
      const mistura = tipos.length > 1 || (tipos[0] && tipos[0] !== 'curtir');
      const resumo = tipos.map(t => `${REACOES[t]?.[1]}: ${p.reacoes[t]}`).join(', ');
      return `<footer class="ac-acoes">
        <button type="button" class="ac-acao" data-a="responder" data-id="${p.id}" aria-label="Responder (${p.n_respostas})" title="Responder">${ic('responder')}<span>${p.n_respostas ? numero(p.n_respostas) : ''}</span></button>
        <button type="button" class="ac-acao ac-acao--repost${p.eu_repostei ? ' is-on' : ''}" data-a="menu-repost" data-id="${p.id}" aria-haspopup="menu" aria-label="Repostar ou citar (${p.n_repostes})" title="Repostar ou citar">${ic('repost')}<span>${p.n_repostes ? numero(p.n_repostes) : ''}</span></button>
        <button type="button" class="ac-acao ac-acao--curtir${minha ? ' is-on' : ''}" data-a="curtir" data-id="${p.id}" aria-pressed="${!!minha}" aria-label="${minha ? `Tirar reação ${REACOES[minha][1]}` : 'Curtir'} (${p.n_curtidas})" title="${esc(resumo || 'Curtir (segure para outras reações)')}">${minha && minha !== 'curtir' ? `<span class="ac-emoji">${REACOES[minha][0]}</span>` : ic('curtir')}<span>${p.n_curtidas ? numero(p.n_curtidas) : ''}</span>${mistura ? `<span class="ac-mistura" aria-hidden="true">${tipos.filter(t => t !== minha).map(t => REACOES[t][0]).join('')}</span>` : ''}</button>
        <button type="button" class="ac-acao ac-acao--salvar${p.eu_salvei ? ' is-on' : ''}" data-a="salvar" data-id="${p.id}" aria-pressed="${!!p.eu_salvei}" aria-label="${p.eu_salvei ? 'Tirar dos salvos' : 'Salvar post'}" title="${p.eu_salvei ? 'Tirar dos salvos' : 'Salvar'}">${ic('salvar')}</button>
      </footer>`;
    }
    function postHTML(p, o = {}) {
      if (!p) return '';
      if (p.oculto) return `<div class="ac-post ac-post--oculto">${p.apagado ? 'Este post foi apagado.' : 'Este post não está disponível.'}</div>`;
      const a = p.autor || {};
      const apagadoDono = p.apagado && X.acesso?.dono;
      const cab = o.por ? `<div class="ac-post-por">${ic('repost')}<button type="button" data-a="perfil" data-id="${esc(o.por.id)}">${esc(o.por.nome)} repostou</button></div>`
        : o.fixado ? `<div class="ac-post-por">${ic('fixar')}<span>Fixado</span></div>` : '';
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
            ${enqueteHTML(p)}${fotosHTML(p.fotos)}${citaHTML(p.cita)}
            ${p.sequencia && o.naLinha ? `<button type="button" class="ac-ver-seq" data-a="abrir-post" data-post="${p.id}">Ver a sequência</button>` : ''}
            ${o.grande ? `<div class="ac-quando-grande"><time datetime="${esc(p.em)}">${esc(completo(p.em))}</time></div>` : ''}
            ${acoesHTML(p)}
          </div>
        </div>
      </article>`;
    }
    const itensHTML = itens => itens.map(i => postHTML(i.post, { por: i.tipo === 'repost' ? i.por : null, naLinha: true })).join('');

    // chave: 'post', 'r<id>' (resposta) ou 'c<id>' (citação).
    function comporHTML(chave, ph) {
      const r = rasc(chave), p = eu(), resposta = chave[0] === 'r';
      const passou = [r.texto, ...r.extras].some(t => contar(t) > LIMITE);
      const cont = t => { const n = contar(t); return `<span class="ac-contador${n > LIMITE ? ' is-passou' : n > LIMITE - 20 ? ' is-quase' : ''}">${LIMITE - n}</span>`; };
      return `<form class="ac-compor${r.enviando ? ' is-enviando' : ''}" data-compor="${chave}">
        ${avatar(p)}
        <div class="ac-compor-campo">
          <small class="ac-compor-como">${resposta ? 'Respondendo' : 'Postando'} como <b>@${esc(p?.arroba || '')}</b></small>
          <textarea class="ac-compor-texto" name="t0" data-compor-texto="${chave}" rows="${resposta ? 1 : 2}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">${esc(r.texto)}</textarea>
          ${r.fotos.length ? `<div class="ac-compor-fotos">${r.fotos.map((f, i) => `<figure><img src="${f.url}" alt="${esc(f.descricao || `Foto ${i + 1}`)}"><button type="button" class="ac-tirar" data-a="tirar-foto" data-qual="${chave}" data-i="${i}" aria-label="Tirar a foto ${i + 1}">${ic('x')}</button><button type="button" class="ac-desc${f.descricao ? ' is-on' : ''}" data-a="descrever-foto" data-qual="${chave}" data-i="${i}" aria-label="Descrever a foto ${i + 1}">${f.descricao ? 'Descrita' : 'Descrever'}</button></figure>`).join('')}</div>` : ''}
          ${r.enquete ? `<fieldset class="ac-enq-ed"><legend>Enquete</legend>${r.enquete.opcoes.map((o, i) => `<input name="op${i}" data-enq-op="${i}" maxlength="40" placeholder="Opção ${i + 1}${i > 1 ? ' (se quiser)' : ''}" aria-label="Opção ${i + 1}" value="${esc(o)}" autocomplete="off">`).join('')}
            <div><label>Duração <select name="horas" data-enq-horas>${[[24, '1 dia'], [72, '3 dias'], [168, '7 dias']].map(([h, n]) => `<option value="${h}"${r.enquete.horas === h ? ' selected' : ''}>${n}</option>`).join('')}</select></label><button type="button" class="ac-link" data-a="tirar-enquete" data-qual="${chave}">Tirar enquete</button></div></fieldset>` : ''}
          ${r.extras.map((t, i) => `<div class="ac-extra"><textarea class="ac-compor-texto" name="t${i + 1}" data-compor-texto="${chave}" data-extra="${i}" rows="1" placeholder="Continue a sequência…" aria-label="Post ${i + 2} da sequência">${esc(t)}</textarea>${cont(t)}<button type="button" class="ac-tirar-extra" data-a="tirar-extra" data-qual="${chave}" data-i="${i}" aria-label="Tirar o post ${i + 2} da sequência">${ic('x')}</button></div>`).join('')}
          <div class="ac-compor-barra">
            <label class="ac-compor-foto${r.fotos.length >= MAX_FOTOS || r.enquete ? ' is-off' : ''}" title="Fotos (até ${MAX_FOTOS})">${ic('foto')}<span class="ac-sr">Adicionar fotos</span>
              <input type="file" accept="image/*,.heic,.heif" multiple data-fotos="${chave}"${r.fotos.length >= MAX_FOTOS || r.enquete ? ' disabled' : ''}></label>
            ${chave === 'post' ? `<button type="button" class="ac-compor-foto" data-a="por-enquete" data-qual="${chave}" title="Enquete" aria-label="Fazer uma enquete"${r.enquete || r.fotos.length ? ' disabled' : ''}>${ic('enquete')}</button>` : ''}
            <button type="button" class="ac-compor-foto" data-a="por-extra" data-qual="${chave}" title="Continuar numa sequência" aria-label="Adicionar outro post à sequência"${r.extras.length >= 9 ? ' disabled' : ''}>${ic('mais1')}</button>
            <button type="button" class="ac-compor-foto ac-abre-emojis" data-a="emojis" data-qual="${chave}" title="Emojis" aria-label="Emojis" aria-expanded="${!!r.emojis}">${ic('emoji')}</button>
            <span class="ac-compor-info" aria-live="polite">${r.enviando ? esc(r.enviando) : r.extras.length ? `${r.extras.length + 1} posts` : ''}</span>
            ${cont(r.texto)}
            <button type="submit" class="os-btn os-btn--primary ac-postar"${podePostar(r) && !passou ? '' : ' disabled'}>${resposta ? 'Responder' : 'Postar'}</button>
          </div>
          ${r.emojis ? emojisHTML() : ''}
        </div>
      </form>`;
    }
    /* Emojis (02/01/2027): a mesma lista do iMessage, com os recentes em comum. Entram onde estava o cursor:
       no texto, num post da sequência ou numa opção da enquete. */
    const CHAVE_EMO = 'imsg_emojis_recentes', CAMPO_EMO = '[data-compor-texto], [data-enq-op]';
    const emosRecentes = () => { try { const l = JSON.parse(lerLocal(CHAVE_EMO, '[]')); return Array.isArray(l) ? l : []; } catch { return []; } };
    function emojisHTML() {
      const bloco = (t, l) => `<b class="im-emo-tit">${esc(t)}</b><div class="im-emo-lista">${l.map(e => `<button type="button" data-a="por-emoji" data-v="${esc(e)}" aria-label="${esc(e)}">${e}</button>`).join('')}</div>`;
      const rec = emosRecentes();
      return `<div class="ac-emojis" role="group" aria-label="Emojis">${rec.length ? bloco('Recentes', rec) : ''}${(window.GUIA_EMOJIS || []).map(([t, l]) => bloco(t, l.split(' '))).join('')}</div>`;
    }
    let cursorEmo = null;   // { chave, nome, ini, fim } do último campo usado
    body.addEventListener('focusout', e => {
      const c = e.target.matches?.(CAMPO_EMO) && e.target.closest('.ac-compor');
      if (c) cursorEmo = { chave: c.dataset.compor, nome: e.target.name, ini: e.target.selectionStart, fim: e.target.selectionEnd };
    });
    function porEmoji(el) {
      const form = el.closest('.ac-compor'), e = el.dataset.v;
      if (!form) return;
      const no = form.contains(document.activeElement) && document.activeElement.matches(CAMPO_EMO) ? document.activeElement : null;
      const g = !no && cursorEmo?.chave === form.dataset.compor ? cursorEmo : null;
      const campo = no || (g && form.querySelector(`[name="${g.nome}"]`)) || form.querySelector('[name="t0"]');
      const usa = g && campo.name === g.nome, n = campo.value.length;
      const ini = no ? no.selectionStart : usa ? Math.min(g.ini, n) : n, fim = no ? no.selectionEnd : usa ? Math.min(g.fim, n) : n;
      if (campo.maxLength > 0 && n - (fim - ini) + e.length > campo.maxLength) return toast('Não cabe mais nada nesta opção.');
      campo.setRangeText(e, ini, fim, 'end');
      cursorEmo = { chave: form.dataset.compor, nome: campo.name, ini: ini + e.length, fim: ini + e.length };
      if (!matchMedia('(pointer: coarse)').matches) { campo.focus({ preventScroll: true }); campo.setSelectionRange(cursorEmo.ini, cursorEmo.ini); }
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      gravarLocal(CHAVE_EMO, JSON.stringify([e, ...emosRecentes().filter(x => x !== e)].slice(0, 16)));
    }
    function abrirEmojis(el) {
      const r = rasc(el.dataset.qual), form = el.closest('.ac-compor');
      r.emojis = !r.emojis;
      el.setAttribute('aria-expanded', String(r.emojis));
      form.querySelector('.ac-emojis')?.remove();
      if (r.emojis) form.querySelector('.ac-compor-barra').insertAdjacentHTML('afterend', emojisHTML());
    }
    function podePostar(r) {
      if (r.enviando) return false;
      const t = r.texto.trim();
      if (!t && (!r.fotos.length || r.enquete)) return false;
      if ([r.texto, ...r.extras].some(x => contar(x.trim()) > LIMITE)) return false;
      return !r.enquete || r.enquete.opcoes.filter(o => o.trim()).length >= 2;
    }

    const NAV = [['inicio', 'inicio', 'Início'], ['busca', 'busca', 'Buscar'], ['notif', 'sino', 'Notificações'], ['salvos', 'salvar', 'Salvos'], ['meu-perfil', 'pessoa', 'Perfil']];
    function navHTML() {
      const p = eu(), noMeu = X.tela === 'perfil' && X.alvo?.id === X.perfil;
      const atual = { linha: 'inicio', busca: 'busca', notif: 'notif', salvos: 'salvos', adm: 'adm' }[X.tela] || (noMeu ? 'meu-perfil' : '');
      const n = p?.nao_lidas || 0;
      const item = ([a, i, nome]) => `<button type="button" class="ac-nav-item ac-nav--${a}${atual === a ? ' is-on' : ''}" data-a="${a}"${atual === a ? ' aria-current="page"' : ''} title="${nome}" aria-label="${nome}${a === 'notif' && n ? ` (${n} novas)` : ''}">
        <span class="ac-nav-ico">${ic(i)}${a === 'notif' && n ? `<i class="ac-selo">${n > 99 ? '99+' : n}</i>` : a === 'inicio' && X.novos ? '<i class="ac-pontinho"></i>' : ''}</span><span class="ac-nav-nome">${nome}</span></button>`;
      return `${NAV.map(item).join('')}${X.acesso?.dono ? item(['adm', 'escudo', 'Painel']) : ''}
        <button type="button" class="ac-nav-postar" data-a="compor" aria-label="Postar" title="Postar">${ic('pena')}<span class="ac-nav-nome">Postar</span></button>`;
    }
    function pintarNav() { const n = $('.ac-nav', body); if (n) n.innerHTML = navHTML(); const c = $('.ac-eu', body); if (c) c.outerHTML = euHTML(); }
    function euHTML() {
      const p = eu();
      const outras = X.perfis.some(x => x.id !== X.perfil && x.nao_lidas);
      return `<button type="button" class="ac-eu" data-a="trocar" aria-haspopup="menu" title="Você está usando @${esc(p?.arroba || '')}" aria-label="Usando @${esc(p?.arroba || '')}. Trocar de perfil">${avatar(p, 'ac-av--p')}<span>@${esc(p?.arroba || '')}</span>${outras ? '<i class="ac-pontinho" title="Outros perfis têm notificações"></i>' : ''}${ic('seta')}</button>`;
    }
    function topoHTML() {
      const titulo = { linha: 'Início', fio: 'Post', perfil: X.alvo ? X.alvo.nome : 'Perfil', meus: 'Meus perfis', editar: X.editar?.id ? 'Editar perfil' : 'Novo perfil', notif: 'Notificações', busca: 'Buscar', adm: 'Painel dos Donos',
                       salvos: 'Salvos', compor: X.citar ? 'Citar post' : 'Novo post', ligados: X.ligados ? `${X.ligados.lista === 'seguindo' ? 'Seguidos por' : 'Seguidores de'} @${X.ligados.de.arroba}` : '' }[X.tela] || '';
      return `<header class="ac-topo">
        ${X.pilha.length ? `<button type="button" class="ac-topo-btn" data-a="voltar" aria-label="Voltar" title="Voltar">${ic('voltar')}</button>` : `<button type="button" class="ac-topo-btn ac-topo-fechar" data-a="fechar-janela" aria-label="Fechar a Acta Diurna" title="Fechar">${ic('x')}</button>`}
        <b class="ac-topo-titulo">${esc(titulo)}</b><span class="ac-topo-esp"></span>${euHTML()}
      </header>`;
    }
    function trocarHTML() {
      const atual = eu();
      return `${atual ? `<button type="button" role="menuitem" class="ac-pop-eu" data-a="meu-perfil">${avatar(atual)}<span class="ac-pop-txt"><b>${esc(atual.nome)}${nomeOficial(atual)}</b><small>Ver meu perfil</small></span></button>
        <button type="button" role="menuitem" class="ac-pop-item" data-a="editar" data-id="${esc(atual.id)}">${ic('foto')}Trocar foto, capa e bio</button>
        <button type="button" role="menuitem" class="ac-pop-item" data-a="salvos">${ic('salvar')}Posts salvos</button>
        ${X.acesso?.dono ? `<button type="button" role="menuitem" class="ac-pop-item" data-a="adm">${ic('escudo')}Painel dos Donos</button>` : ''}
        <div class="ac-pop-sep" role="separator"></div><small class="ac-pop-rotulo">Usar o perfil</small>` : ''}
        ${X.perfis.map(p => `<button type="button" role="menuitem" class="ac-pop-perfil${p.id === X.perfil ? ' is-atual' : ''}" data-a="usar" data-id="${esc(p.id)}">${avatar(p, 'ac-av--p')}<span class="ac-pop-txt"><b>${esc(p.nome)}${nomeOficial(p)}</b><small>@${esc(p.arroba)}</small></span>${p.nao_lidas ? `<i class="ac-selo">${p.nao_lidas}</i>` : ''}</button>`).join('')}
        <button type="button" role="menuitem" class="ac-pop-item" data-a="meus">${ic('perfis')}Gerenciar perfis</button>`;
    }

    const emAltaHTML = () => X.descobrir?.em_alta?.length ? `<section class="ac-cartao"><h3>Em alta em Roma</h3>${X.descobrir.em_alta.map(t => `<button type="button" class="ac-alta" data-a="tag" data-tag="${esc(t.tag)}"><b>#${esc(t.tag)}</b><small>${numero(t.n)} posts nesta semana</small></button>`).join('')}</section>` : '';
    const seguirBtn = p => p.id === X.perfil ? '' : `<button type="button" class="os-btn ${p.eu_sigo ? 'os-btn--ghost ac-seguindo' : 'os-btn--primary'}" data-a="seguir" data-id="${esc(p.id)}" data-v="${p.eu_sigo ? 0 : 1}" aria-label="${p.eu_sigo ? 'Deixar de seguir' : 'Seguir'} @${esc(p.arroba)}">${p.eu_sigo ? '<span>Seguindo</span>' : 'Seguir'}</button>`;
    const pessoaHTML = (p, comBotao) => `<div class="ac-pessoa"><button type="button" class="ac-resultado" data-a="perfil" data-id="${esc(p.id)}">${avatar(p)}<span><b>${esc(p.nome)}${nomeOficial(p)}</b><small>@${esc(p.arroba)}</small>${p.bio ? `<em>${esc(p.bio)}</em>` : ''}</span></button>${comBotao ? seguirBtn(p) : ''}</div>`;
    const sugestoesHTML = () => X.descobrir?.sugestoes?.length ? `<section class="ac-cartao"><h3>Para seguir</h3>${X.descobrir.sugestoes.map(p => pessoaHTML(p, true)).join('')}</section>` : '';
    const ladoHTML = () => `<button type="button" class="ac-lado-busca" data-a="busca">${ic('busca')}Buscar na Acta</button>${emAltaHTML()}${sugestoesHTML()}`;

    function linhaHTML() {
      const p = eu();
      const aba = (k, n) => `<button type="button" role="tab" class="ac-aba${X.aba === k ? ' is-on' : ''}" aria-selected="${X.aba === k}" data-a="aba" data-v="${k}">${n}</button>`;
      return `<div class="ac-abas" role="tablist">${aba('todos', 'Todos')}${aba('seguindo', 'Seguindo')}</div>
        ${p?.oficial ? `<p class="ac-aviso-oficial">${ic('oficial')}<span>Você está postando como a conta oficial <b>@${esc(p.arroba)}</b>.</span></p>` : ''}
        ${comporHTML('post', p?.oficial ? 'Escreva o comunicado oficial…' : 'O que está acontecendo em Roma?')}
        <button type="button" class="ac-novos" data-a="novos"${X.novos ? '' : ' hidden'}>${txtNovos(X.novos)}</button>
        <div class="ac-feed">${X.itens.length ? itensHTML(X.itens) : X.carregando ? girando : `<div class="ac-vazio">${X.aba === 'seguindo' ? 'Siga alguns perfis para ver os posts deles aqui. Toque num @ ou use a busca.' : 'Nenhum post ainda. Que tal o primeiro?'}</div>`}</div>
        ${X.itens.length ? maisHTML(X.fim) : ''}`;
    }
    function comporTelaHTML() {
      const c = X.citar;
      return `${comporHTML(c ? `c${c.id}` : 'post', c ? 'Escreva um comentário…' : 'O que está acontecendo em Roma?')}${c ? `<div class="ac-citando">${citaHTML(c)}</div>` : ''}`;
    }
    /* O fio em árvore: cada resposta traz as dela logo abaixo, recuadas. */
    function fioHTML() {
      const f = X.fio;
      if (!f) return girando;
      const filhos = new Map();
      for (const r of f.respostas) { const k = r.resposta_a?.id; if (!filhos.has(k)) filhos.set(k, []); filhos.get(k).push(r); }
      const viva = r => !r.oculto || (filhos.get(r.id) || []).some(viva);
      const de = id => (filhos.get(id) || []).filter(viva);
      // Sequência do próprio autor: vem direto depois do post, antes das respostas.
      const seq = [];
      for (let atual = f.post; ;) {
        const prox = !atual.oculto && de(atual.id).find(r => !r.oculto && r.autor.id === atual.autor.id);
        if (!prox || f.acima.length) break;
        seq.push(prox); atual = prox;
      }
      const naSeq = new Set(seq.map(r => r.id));
      const ramo = (r, nivel) => {
        const fs = de(r.id).filter(x => !naSeq.has(x.id));
        const mostra = nivel >= 1 && fs.length > 2 && !X.abertos.has(r.id) ? fs.slice(0, 2) : fs;
        return `<div class="ac-ramo">${postHTML(r, { semResposta: true })}
          ${X.respondendo === r.id && !r.oculto ? comporHTML(`r${r.id}`, `Responder a @${r.autor.arroba}…`) : ''}
          ${fs.length ? `<div class="ac-ramos${nivel >= 3 ? ' is-raso' : ''}">${mostra.map(x => ramo(x, nivel + 1)).join('')}${fs.length > mostra.length ? `<button type="button" class="ac-ver-seq" data-a="ver-ramo" data-id="${r.id}">Ver mais ${fs.length - mostra.length} ${fs.length - mostra.length === 1 ? 'resposta' : 'respostas'}</button>` : ''}</div>` : ''}</div>`;
      };
      const raizes = [f.post, ...seq].flatMap(p => de(p.id)).filter(r => !naSeq.has(r.id));
      return `${f.acima.length ? `<div class="ac-fio-acima">${f.acima.map(p => postHTML(p)).join('')}</div>` : ''}
        ${postHTML(f.post, { grande: true })}
        ${seq.length ? `<div class="ac-seq">${seq.map(p => postHTML(p, { semResposta: true }) + (X.respondendo === p.id ? comporHTML(`r${p.id}`, `Responder a @${p.autor.arroba}…`) : '')).join('')}</div>` : ''}
        ${f.post.oculto || f.post.apagado ? '' : comporHTML(`r${f.post.id}`, `Responder a @${f.post.autor?.arroba || ''}…`)}
        <div class="ac-feed">${raizes.map(r => ramo(r, 0)).join('') || '<div class="ac-vazio">Nenhuma resposta ainda.</div>'}</div>`;
    }
    function perfilHTML() {
      const a = X.alvo;
      if (!a) return girando;
      // "Meu" aqui é só o perfil que você está usando agora. Outro perfil seu (ou uma conta oficial que você
      // administra) aparece como qualquer outro, com Seguir: editar fica no "Editar perfil" e no menu do @.
      const meu = !!a.meu && a.id === X.perfil;
      const botao = meu
        ? `<button type="button" class="os-btn os-btn--ghost" data-a="editar" data-id="${esc(a.id)}">Editar perfil</button>`
        : a.bloqueei
          ? `<button type="button" class="os-btn" data-a="bloquear" data-id="${esc(a.id)}" data-v="0">Desbloquear</button>`
          : seguirBtn(a);
      const itens = X.alvoItens, naAba = X.alvoAba;
      const vazio = a.bloqueei ? 'Você bloqueou este perfil.' : meu ? { midia: 'As fotos que você postar com este perfil aparecem aqui.', respostas: 'Suas respostas a outros posts aparecem aqui.', posts: 'Você ainda não postou com este perfil.' }[naAba] : { midia: 'Nenhuma foto ainda.', respostas: 'Nenhuma resposta ainda.', posts: 'Nenhum post ainda.' }[naAba];
      const fixo = naAba === 'posts' && a.fixado && !a.bloqueei ? a.fixado : null;
      const lista = !itens ? girando
        : naAba === 'midia' && itens.length ? `<div class="ac-album">${itens.flatMap(i => (i.post.fotos || []).map(f => `<button type="button" class="ac-foto" data-a="ver-foto" data-id="${esc(f.id)}" data-post="${i.post.id}" data-desc="${esc(f.descricao || '')}" aria-label="${esc(f.descricao || 'Ver foto')}"><img data-foto="${esc(f.id)}" alt="${esc(f.descricao || '')}"></button>`)).join('')}</div>`
        : (fixo ? postHTML(fixo, { fixado: true, naLinha: true }) : '') + (itens.length ? itensHTML(fixo ? itens.filter(i => i.tipo === 'repost' || i.post.id !== fixo.id) : itens) : fixo ? '' : `<div class="ac-vazio">${vazio}</div>`);
      return `<section class="ac-perfil">
          <div class="ac-capa">${a.capa ? `<img data-foto="${esc(a.capa)}" alt="">` : ''}</div>
          <div class="ac-perfil-topo">
            ${a.avatar ? `<button type="button" class="ac-post-av" data-a="ver-foto" data-id="${esc(a.avatar)}" aria-label="Ver a foto de perfil">${avatar(a, 'ac-av--g')}</button>` : avatar(a, 'ac-av--g')}
            <div class="ac-perfil-botoes"><button type="button" class="ac-topo-btn" data-a="menu-perfil" data-id="${esc(a.id)}" aria-label="Mais opções" aria-haspopup="menu">${ic('mais')}</button>${botao}</div>
          </div>
          <h2 class="ac-perfil-nome">${esc(a.nome)}${nomeOficial(a)}</h2>
          <div class="ac-perfil-arroba">@${esc(a.arroba)}${a.me_segue ? '<span class="ac-segue-voce">Segue você</span>' : ''}${a.silenciei ? '<span class="ac-segue-voce">Silenciado</span>' : ''}${a.excluido ? '<span class="ac-selo-apagado">Perfil excluído</span>' : ''}</div>
          ${a.bio ? `<p class="ac-perfil-bio">${texto(a.bio)}</p>` : meu ? `<button type="button" class="ac-perfil-bio ac-perfil-sembio" data-a="editar" data-id="${esc(a.id)}">${ic('lapis')}Escreva uma bio para este perfil</button>` : ''}
          <div class="ac-perfil-num"><button type="button" data-a="ligados" data-v="seguindo"><b>${numero(a.n_seguindo)}</b> seguindo</button><button type="button" data-a="ligados" data-v="seguidores"><b>${numero(a.n_seguidores)}</b> ${a.n_seguidores === 1 ? 'seguidor' : 'seguidores'}</button><span><b>${numero(a.n_posts)}</b> ${a.n_posts === 1 ? 'post' : 'posts'}</span></div>
          ${meu ? `<p class="ac-perfil-segredo">${ic(a.oficial ? 'oficial' : 'cadeado')}<span>${a.oficial ? `Você está postando como a conta oficial @${esc(a.arroba)}.` : 'Você está postando com este perfil. Só você e os Donos sabem que ele é seu.'}</span></p>` : ''}
        </section>
        <div class="ac-abas" role="tablist">
          ${[['posts', 'Posts'], ['respostas', 'Respostas'], ['midia', 'Mídia']].map(([k, n]) => `<button type="button" role="tab" class="ac-aba${naAba === k ? ' is-on' : ''}" aria-selected="${naAba === k}" data-a="aba-perfil" data-v="${k}">${n}</button>`).join('')}
        </div>
        <div class="ac-feed">${lista}</div>
        ${itens?.length ? maisHTML(X.alvoFim) : ''}`;
    }
    function ligadosHTML() {
      const l = X.ligados;
      if (!l?.itens) return girando;
      return `<div class="ac-pagina"><div class="ac-lista">${l.itens.map(p => pessoaHTML(p, true)).join('') || `<div class="ac-vazio">${l.lista === 'seguindo' ? 'Este perfil ainda não segue ninguém.' : 'Este perfil ainda não tem seguidores.'}</div>`}</div></div>`;
    }
    const salvosHTML = () => !X.salvos ? girando : `<p class="ac-explica ac-explica--topo">Só este perfil vê esta lista, e o autor não é avisado.</p><div class="ac-feed">${X.salvos.length ? itensHTML(X.salvos) : '<div class="ac-vazio">Nada salvo ainda. Toque no marcador embaixo de um post para guardar aqui.</div>'}</div>${X.salvos.length ? maisHTML(X.salvosFim) : ''}`;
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
    function gruposNotif() {
      const g = new Map();
      for (const n of X.notifs) {
        const k = n.tipo === 'curtida' || n.tipo === 'repost' ? `${n.tipo}|${n.post?.id}` : n.tipo === 'seguidor' ? `seg|${new Date(n.em).toDateString()}` : `u|${n.id}`;
        const e = g.get(k);
        if (!e) g.set(k, { ...n, quem: [n.de], emojis: new Set([n.reacao || 'curtir']) });
        else { if (!e.quem.some(q => q.id === n.de.id)) e.quem.push(n.de); e.emojis.add(n.reacao || 'curtir'); if (!n.lida) e.lida = false; }
      }
      return [...g.values()];
    }
    function notifHTML() {
      const filtro = `<div class="ac-abas" role="tablist">${[['', 'Todas'], ['mencoes', 'Menções e respostas']].map(([k, n]) => `<button type="button" role="tab" class="ac-aba${X.notifFiltro === k ? ' is-on' : ''}" aria-selected="${X.notifFiltro === k}" data-a="filtro-notif" data-v="${k}">${n}</button>`).join('')}</div>${avisosHTML()}`;
      if (!X.notifs) return filtro + girando;
      const FRASE = { curtida: ['reagiu ao seu post', 'reagiram ao seu post'], repost: ['repostou seu post', 'repostaram seu post'], seguidor: ['começou a seguir você', 'começaram a seguir você'], resposta: ['respondeu seu post'], mencao: ['mencionou você'], citacao: ['citou seu post'] };
      const ICONE = { curtida: 'curtir', resposta: 'responder', repost: 'repost', seguidor: 'perfis', mencao: 'arroba', citacao: 'citar' };
      const linha = n => {
        const q = n.quem, nomes = q.length === 1 ? `<b>${esc(q[0].nome)}</b> <small>@${esc(q[0].arroba)}</small>` : q.length === 2 ? `<b>${esc(q[0].nome)}</b> e <b>${esc(q[1].nome)}</b>` : `<b>${esc(q[0].nome)}</b> e mais ${q.length - 1}`;
        const frase = n.tipo === 'curtida' && n.emojis.size === 1 && n.emojis.has('curtir') ? (q.length > 1 ? 'curtiram seu post' : 'curtiu seu post') : FRASE[n.tipo][q.length > 1 ? 1 : 0];
        const so = n.tipo === 'curtida' && !(n.emojis.size === 1 && n.emojis.has('curtir'));
        const alvo = n.post ? `data-a="abrir-post" data-post="${n.post.id}"` : q.length > 1 ? 'data-a="meus-seguidores"' : `data-a="perfil" data-id="${esc(q[0].id)}"`;
        return `<button type="button" class="ac-notif ac-notif--${n.tipo}${n.lida ? '' : ' is-nova'}" ${alvo}>
          <span class="ac-notif-ico">${so ? `<span class="ac-emoji">${[...n.emojis].slice(0, 2).map(t => REACOES[t]?.[0] || '').join('')}</span>` : ic(ICONE[n.tipo])}</span>
          <span class="ac-notif-corpo"><span class="ac-notif-avs">${q.slice(0, 6).map(d => avatar(d, 'ac-av--p')).join('')}</span><span>${nomes} ${frase}<time title="${esc(completo(n.em))}"> · ${esc(quando(n.em))}</time></span>
          ${n.post?.texto ? `<em>${esc(n.post.texto)}</em>` : ''}</span>
        </button>`;
      };
      return `${filtro}<div class="ac-lista ac-notifs">${gruposNotif().map(linha).join('') || `<div class="ac-vazio">${X.notifFiltro ? 'Nenhuma menção ou resposta para este perfil.' : 'Nenhuma notificação para este perfil.'}</div>`}</div>${X.notifs.length ? maisHTML(X.notifFim) : ''}`;
    }
    function buscaHTML() {
      const aba = (k, n) => `<button type="button" role="tab" class="ac-aba${X.buscaAba === k ? ' is-on' : ''}" aria-selected="${X.buscaAba === k}" data-a="aba-busca" data-v="${k}">${n}</button>`;
      const t = X.busca.trim();
      const res = !t ? (emAltaHTML() + sugestoesHTML() ? `<div class="ac-pagina">${emAltaHTML()}${sugestoesHTML()}</div>` : '<div class="ac-vazio">Procure um @, um nome, uma palavra ou uma #hashtag.</div>')
        : X.buscaAba === 'perfis' ? `<div class="ac-pagina"><div class="ac-lista">${X.resultados.map(p => pessoaHTML(p)).join('') || '<div class="ac-vazio">Nenhum perfil encontrado.</div>'}</div></div>`
        : `<div class="ac-feed">${X.postsBusca.length ? itensHTML(X.postsBusca) : `<div class="ac-vazio">${contar(t) < 2 ? 'Escreva pelo menos 2 letras.' : 'Nenhum post encontrado.'}</div>`}</div>${X.postsBusca.length ? maisHTML(X.buscaFim) : ''}`;
      return `<div class="ac-busca"><input type="search" name="busca" data-busca value="${esc(X.busca)}" placeholder="Buscar perfis, posts ou #hashtags" aria-label="Buscar perfis, posts ou hashtags" autocomplete="off" spellcheck="false"></div>
        <div class="ac-abas" role="tablist">${aba('perfis', 'Perfis')}${aba('posts', 'Posts')}</div>${res}`;
    }
    function admHTML() {
      const modo = X.acesso?.modo || 'donos';
      const MODOS = [['desligada', 'Desligada', 'Ninguém entra, nem os Donos.'], ['donos', 'Só os Donos', 'Fase de teste: os jogadores nem veem o ícone.'],
                     ['convidados', 'Donos e convidados', 'Para testar com alguns jogadores.'], ['membros', 'Todos os membros', 'Lançamento: a Acta aparece para todo mundo.']];
      return `<div class="ac-pagina">
        <h3 class="ac-sub">Quem vê a Acta</h3>
        <div class="ac-modos">${MODOS.map(([k, n, d]) => `<label class="ac-modo${modo === k ? ' is-on' : ''}"><input type="radio" name="acta-modo" value="${k}" data-a="modo"${modo === k ? ' checked' : ''}><span><b>${n}</b><small>${d}</small></span></label>`).join('')}</div>
        <h3 class="ac-sub">Convidados</h3>
        <p class="ac-explica">Entram quando a Acta está em "Donos e convidados". Procure pelo nome do Discord.</p>
        <input class="ac-campo" type="search" name="convidar" data-convidar value="${esc(X.adm.termo)}" placeholder="Procurar um membro" aria-label="Procurar um membro para convidar" autocomplete="off">
        <div class="ac-lista ac-convidados">${X.adm.convidados.map(c => `<div class="ac-meu"><span class="ac-meu-info"><b>${esc(c.nome || c.discord || 'Sem nome')}</b><small>${esc(c.discord || '')}</small></span><button type="button" class="os-btn ${c.convidado ? 'os-btn--ghost' : 'os-btn--primary'}" data-a="convidar" data-id="${esc(c.id)}" data-v="${c.convidado ? 0 : 1}">${c.convidado ? 'Tirar convite' : 'Convidar'}</button></div>`).join('') || `<p class="ac-explica">${X.adm.termo ? 'Nenhum membro encontrado.' : 'Ninguém foi convidado ainda.'}</p>`}</div>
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
       guarda o valor, o foco e o cursor de cada campo da mesma tela; depois, devolve. */
    const NO_ESTADO = '[data-compor-texto], [data-busca], [data-enq-op], [data-enq-horas], [data-convidar]';   // estes já vivem no estado da Acta
    const chaveCampo = el => {
      const f = el.closest('form')?.dataset.form || el.closest('form')?.dataset.compor || '';
      return el.name ? `${X.tela}|${X.editar?.id || ''}|${f}|${el.name}` : '';
    };
    function guardarCampos() {
      const r = { campos: new Map(), foco: null, sel: null };
      for (const el of body.querySelectorAll('input:not([type="file"]):not([type="radio"]):not([type="checkbox"]), textarea, select')) {
        const k = chaveCampo(el);
        if (!k) continue;
        if (!el.matches(NO_ESTADO)) r.campos.set(k, el.value);
        if (el === document.activeElement) { r.foco = k; try { r.sel = [el.selectionStart, el.selectionEnd]; } catch {} }
      }
      return r;
    }
    function devolverCampos(r) {
      for (const el of body.querySelectorAll('input:not([type="file"]):not([type="radio"]):not([type="checkbox"]), textarea, select')) {
        const k = chaveCampo(el);
        if (!k) continue;
        if (r.campos.has(k) && el.value !== r.campos.get(k)) el.value = r.campos.get(k);
        if (k === r.foco) { el.focus({ preventScroll: true }); try { if (r.sel) el.setSelectionRange(Math.min(r.sel[0], el.value.length), Math.min(r.sel[1], el.value.length)); } catch {} }
      }
    }
    function altura(t) { t.style.height = 'auto'; t.style.height = `${Math.min(280, t.scrollHeight)}px`; }
    function render() {
      popAberto = null; sug = null;
      if (!uid()) { body.innerHTML = '<div class="on-empty"><p>Entre com o Discord para usar a Acta Diurna.</p></div>'; return; }
      if (!X.acesso?.pode) { body.innerHTML = '<div class="on-empty"><p>A Acta Diurna ainda não está aberta.</p></div>'; return; }
      if (X.erro) { body.innerHTML = `<div class="on-empty"><p>${esc(X.erro)}</p><button type="button" class="os-btn" data-a="recarregar">Tentar de novo</button></div>`; return; }
      if (!X.carregado) { body.innerHTML = girando; return; }
      const rolo = rolagem(), digitado = guardarCampos();
      let meio;
      if (!X.perfis.length) { X.editar = {}; meio = boasVindasHTML(); }
      else meio = ({ fio: fioHTML, perfil: perfilHTML, meus: meusHTML, editar: editarHTML, notif: notifHTML, busca: buscaHTML, adm: admHTML, salvos: salvosHTML, ligados: ligadosHTML, compor: comporTelaHTML }[X.tela] || linhaHTML)();
      const tem = X.perfis.length > 0;
      body.innerHTML = `<div class="ac"><div class="ac-corpo${tem ? '' : ' is-so'}">${tem ? `<nav class="ac-nav" aria-label="Acta Diurna">${navHTML()}</nav>` : ''}<div class="ac-centro">${tem ? topoHTML() : ''}<div class="ac-rolo">${meio}</div></div>${tem ? `<aside class="ac-lado" aria-label="Descobrir">${ladoHTML()}</aside>` : ''}</div></div>`;
      devolverCampos(digitado);
      body.querySelectorAll('.ac-compor-texto').forEach(t => { if (t.value) altura(t); });
      rolarPara(rolo);
      pintarFotos();
      vigiarFim();
    }
    // Troca só os botões do post (curtir, repostar, salvar), sem redesenhar a tela.
    function pintarPost(id) {
      const p = acharPost(id);
      if (!p) return;
      for (const el of body.querySelectorAll(`.ac-post[data-post="${Number(id)}"]`)) {
        const meu = s => [...el.querySelectorAll(s)].find(x => x.closest('.ac-post') === el);
        const f = meu('.ac-acoes'), e = meu('.ac-enquete');
        const foco = f?.contains(document.activeElement) ? document.activeElement.dataset.a : null;
        if (f) f.outerHTML = acoesHTML(p);
        if (e) e.outerHTML = enqueteHTML(p);
        if (foco) meu('.ac-acoes')?.querySelector(`[data-a="${foco}"]`)?.focus({ preventScroll: true });
      }
    }
    // Atualiza só o rodapé do compositor (contador e botão) enquanto a pessoa digita.
    function atualizarCompor(chave) {
      const f = $(`[data-compor="${chave}"]`, body);
      if (!f) return;
      const r = rasc(chave);
      const conta = (c, t) => { const n = contar(t); c.textContent = LIMITE - n; c.className = `ac-contador${n > LIMITE ? ' is-passou' : n > LIMITE - 20 ? ' is-quase' : ''}`; };
      conta($('.ac-compor-barra .ac-contador', f), r.texto);
      f.querySelectorAll('.ac-extra').forEach((el, i) => conta($('.ac-contador', el), r.extras[i] || ''));
      $('.ac-postar', f).disabled = !podePostar(r);
    }

    /* ---------------------------------------------------------------- menus */
    // Todas as cópias de posts em memória (a tela atual e as guardadas na pilha).
    function* todosPosts() {
      for (const e of [X, ...X.pilha]) {
        for (const l of [e.alvoItens, e.salvos, e.postsBusca, e === X ? X.itens : null]) if (l) for (const i of l) yield i.post;
        if (e.alvo?.fixado) yield e.alvo.fixado;
        if (e.fio) { yield* e.fio.acima; yield e.fio.post; yield* e.fio.respostas; }
      }
      for (const d of X.adm.denuncias) if (d.post) yield d.post;
    }
    function acharPost(id) {
      const n = Number(id);
      for (const p of todosPosts()) if (p?.id === n && !p.oculto) return p;
      return null;
    }
    function trocarPost(id, novo) { for (const p of todosPosts()) if (p?.id === Number(id)) Object.assign(p, novo); }

    let popAberto = null, sug = null;
    function fecharMenu(devolver) {
      if (!popAberto) return;
      const { el, botao } = popAberto;
      popAberto = null;
      el.remove();
      botao?.removeAttribute?.('aria-expanded');
      if (devolver) botao?.focus?.({ preventScroll: true });
    }
    function abrirMenu(conteudo, botao, cls = 'ac-pop--menu', focar = true) {
      const mesmo = popAberto?.botao === botao;
      fecharMenu();
      const raiz = $('.ac', body);
      if (mesmo || !conteudo || !raiz) return null;
      const el = document.createElement('div');
      el.className = `ac-pop ${cls}`; el.setAttribute('role', 'menu'); el.innerHTML = conteudo;
      raiz.append(el);
      const r = botao.getBoundingClientRect(), b = raiz.getBoundingClientRect();
      el.style.left = `${Math.max(8, Math.min((cls.includes('reagir') ? r.left - 60 : r.right - el.offsetWidth) - b.left, b.width - el.offsetWidth - 8))}px`;
      const abaixo = r.bottom - b.top + 4;
      const cima = cls.includes('reagir') || abaixo + el.offsetHeight > b.height - 8;
      el.style.top = `${cima ? Math.max(8, r.top - b.top - el.offsetHeight - 4) : abaixo}px`;
      botao.setAttribute('aria-expanded', 'true');
      popAberto = { el, botao };
      pintarFotos(el);
      if (focar) $('[role="menuitem"]', el)?.focus({ preventScroll: true });
      return el;
    }
    const mi = (a, dados, rotulo, icone, perigo) => `<button type="button" role="menuitem"${perigo ? ' class="ac-perigo"' : ''} data-a="${a}" ${dados}>${icone ? ic(icone) : ''}${esc(rotulo)}</button>`;
    function menuPost(p) {
      const a = p.autor, it = [];
      it.push(mi('copiar-link', `data-v="p${p.id}"`, 'Copiar link', 'link'));
      if (!p.apagado) it.push(mi('reagir-menu', `data-id="${p.id}"`, 'Outras reações', 'curtir'));
      if (a.id === X.perfil && !p.apagado) it.push(mi('fixar', `data-id="${p.id}" data-v="${p.fixado ? 0 : 1}"`, p.fixado ? 'Desafixar do perfil' : 'Fixar no perfil', 'fixar'));
      if (a.id !== X.perfil) {
        it.push(mi('silenciar', `data-id="${esc(a.id)}" data-v="1"`, `Silenciar @${a.arroba}`, 'mudo'));
        it.push(mi('bloquear', `data-id="${esc(a.id)}" data-v="1"`, `Bloquear @${a.arroba}`, 'bloquear'));
        it.push(mi('denunciar', `data-id="${esc(a.id)}" data-post="${p.id}"`, 'Denunciar post', 'bandeira'));
      }
      if (X.acesso?.dono) it.push(mi('quem', `data-id="${esc(a.id)}"`, `De quem é @${a.arroba}?`, 'escudo'));
      if (p.pode_apagar) it.push(mi('apagar', `data-id="${p.id}"`, p.meu ? 'Apagar post' : 'Apagar post (Staff)', 'x', true));
      return it.join('');
    }
    function menuPerfil(a) {
      const it = [mi('copiar-link', `data-v="@${esc(a.arroba)}"`, 'Copiar link do perfil', 'link')];
      if (a.id !== X.perfil) {
        it.push(mi('silenciar', `data-id="${esc(a.id)}" data-v="${a.silenciei ? 0 : 1}"`, a.silenciei ? 'Deixar de silenciar' : `Silenciar @${a.arroba}`, 'mudo'));
        it.push(mi('bloquear', `data-id="${esc(a.id)}" data-v="${a.bloqueei ? 0 : 1}"`, a.bloqueei ? 'Desbloquear' : `Bloquear @${a.arroba}`, 'bloquear'));
        it.push(mi('denunciar', `data-id="${esc(a.id)}"`, 'Denunciar perfil', 'bandeira'));
      }
      if (X.acesso?.dono) it.push(mi('quem', `data-id="${esc(a.id)}"`, 'De quem é este perfil?', 'escudo'));
      return it.join('');
    }
    function abrirReacoes(botao, focar) {
      const p = acharPost(botao.dataset.id);
      if (!p || p.apagado) return;
      abrirMenu(Object.entries(REACOES).map(([k, [e, n]]) => `<button type="button" role="menuitem" class="${p.minha_reacao === k ? 'is-on' : ''}" data-a="reagir" data-id="${p.id}" data-v="${k}" title="${n}" aria-label="${n}">${e}</button>`).join(''), botao, 'ac-pop--reagir', focar);
    }

    /* ---------------------------------------------------------------- diálogos simples */
    function perguntar(titulo, o = {}) {
      return new Promise(ok => {
        const voltarFoco = document.activeElement;
        const d = document.createElement('div');
        d.className = 'enq ac-dialogo';
        d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', titulo);
        d.innerHTML = `<form class="enq-caixa"><header class="enq-topo"><b>${esc(titulo)}</b>${o.texto ? `<small>${esc(o.texto)}</small>` : ''}</header>
          ${o.campo ? `<textarea class="ac-dialogo-campo" maxlength="${o.max || 500}" rows="4" placeholder="${esc(o.campo)}" aria-label="${esc(o.campo)}"${o.opcional ? '' : ' required'}>${esc(o.valor || '')}</textarea>` : ''}
          <footer class="enq-acoes"><button type="button" class="os-btn os-btn--ghost" data-x>Cancelar</button><button type="submit" class="os-btn ${o.perigo ? 'ac-btn-perigo' : 'os-btn--primary'}">${esc(o.ok || 'Confirmar')}</button></footer></form>`;
        document.body.append(d);
        const fim = v => { document.removeEventListener('keydown', tecla, true); document.removeEventListener('acta:fechar', cancelar); d.remove(); voltarFoco?.focus?.({ preventScroll: true }); ok(v); };
        const cancelar = () => fim(null);
        const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(null); } };
        document.addEventListener('keydown', tecla, true);
        document.addEventListener('acta:fechar', cancelar);
        d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) fim(null); });
        d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); fim(o.campo ? d.querySelector('textarea').value.trim() : true); });
        (d.querySelector('textarea') || d.querySelector('[type="submit"]')).focus();
      });
    }
    // Fotos em tela cheia: setas do teclado, botões ou deslizar com o dedo passam de uma para outra.
    function verFotos(lista, i) {
      const voltarFoco = document.activeElement;
      const t = document.createElement('div');
      t.className = 'im-foto-tela ac-visor'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-modal', 'true'); t.setAttribute('aria-label', 'Foto');
      t.innerHTML = `<figure><img alt=""><figcaption></figcaption></figure>
        ${lista.length > 1 ? `<button type="button" class="ac-visor-seta is-antes" data-d="-1" aria-label="Foto anterior">${ic('voltar')}</button><button type="button" class="ac-visor-seta is-depois" data-d="1" aria-label="Próxima foto">${ic('voltar')}</button><span class="ac-visor-conta" aria-live="polite"></span>` : ''}
        ${lista[i].post ? '<button type="button" class="os-btn ac-visor-post">Ver o post</button>' : ''}<button type="button" class="im-foto-x" aria-label="Fechar">×</button>`;
      const img = $('img', t);
      const mostrar = n => {
        i = (n + lista.length) % lista.length;
        const f = lista[i];
        img.removeAttribute('src'); img.dataset.foto = f.id; img.alt = f.desc || 'Foto';
        $('figcaption', t).textContent = f.desc || '';
        const c = $('.ac-visor-conta', t); if (c) c.textContent = `${i + 1} de ${lista.length}`;
        pintarFotos(t);
      };
      const fechar = () => { document.removeEventListener('keydown', tecla, true); document.removeEventListener('acta:fechar', fechar); t.remove(); voltarFoco?.focus?.({ preventScroll: true }); };
      const tecla = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
        else if (lista.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); mostrar(i + (e.key === 'ArrowLeft' ? -1 : 1)); }
        else if (e.key === 'Tab') { e.preventDefault(); const bs = [...t.querySelectorAll('button')]; bs[(bs.indexOf(document.activeElement) + (e.shiftKey ? bs.length - 1 : 1)) % bs.length]?.focus(); }
      };
      let x0 = null, arrastou = false;
      t.addEventListener('pointerdown', e => { x0 = e.clientX; arrastou = false; });
      t.addEventListener('pointerup', e => { if (x0 != null && lista.length > 1 && Math.abs(e.clientX - x0) > 45) { arrastou = true; mostrar(i + (e.clientX > x0 ? -1 : 1)); } x0 = null; });
      t.addEventListener('click', e => {
        if (arrastou) { arrastou = false; return; }
        const s = e.target.closest('[data-d]');
        if (s) return mostrar(i + Number(s.dataset.d));
        if (e.target.closest('.ac-visor-post')) { const id = lista[i].post; fechar(); abrirFio(id); return; }
        fechar();
      });
      document.addEventListener('keydown', tecla, true);
      document.addEventListener('acta:fechar', fechar);
      document.body.append(t);
      mostrar(i);
      $('.im-foto-x', t).focus();
    }

    /* ---------------------------------------------------------------- ações */
    async function postar(chave) {
      const r = rasc(chave);
      if (!podePostar(r)) return;
      const como = X.perfil;
      const passo = t => { r.enviando = t; atualizarInfo(chave); };
      try {
        const ids = [];
        for (let i = 0; i < r.fotos.length; i++) {
          const f = r.fotos[i];
          if (!f.id || f.de !== como) {
            const nome = r.fotos.length > 1 ? `Enviando foto ${i + 1} de ${r.fotos.length}…` : 'Enviando a foto…';
            passo(nome);
            const d = await enviarFoto(f.blob, como, 'post', fr => passo(`${nome} ${Math.round(fr * 100)}%`));
            f.id = d.foto.id; f.de = como;
            FOTOS.set(f.id, { url: f.url, ate: Date.now() + 3600e3 });
          }
          ids.push(f.id);
        }
        passo('Publicando…');
        const alvo = chave === 'post' ? null : Number(chave.slice(1));
        const post = await rpc('acta_postar_sequencia', {
          como, textos: [r.texto.trim(), ...r.extras.map(t => t.trim()).filter(Boolean)], fotos: ids,
          responde: chave[0] === 'r' ? alvo : null, cita: chave[0] === 'c' ? alvo : null, descricoes: r.fotos.map(f => f.descricao || ''),
          enquete: r.enquete ? { opcoes: r.enquete.opcoes.map(o => o.trim()).filter(Boolean), horas: r.enquete.horas } : null
        });
        X.rascunhos.delete(chave);
        avisarMudanca();
        if (chave[0] === 'r') {
          const pai = acharPost(alvo);
          if (pai) trocarPost(alvo, { n_respostas: (pai.n_respostas || 0) + 1 });
          if (X.respondendo === alvo) X.respondendo = null;
          X.abertos.add(alvo);
          if (X.tela === 'fio' && X.fio) { X.fio.respostas.push(post); render(); carregarFio(X.fioId); } else render();
        } else {
          X.itens.unshift({ tipo: 'post', em: post.em, post });
          if (X.tela === 'compor') { voltar(); toast('Post publicado.'); } else render();
        }
      } catch (err) {
        r.enviando = false;
        render();
        toast(msgErro(err));
      }
    }
    function atualizarInfo(chave) {
      const f = $(`[data-compor="${chave}"]`, body);
      if (!f) return;
      f.classList.toggle('is-enviando', !!rasc(chave).enviando);
      const i = $('.ac-compor-info', f); if (i) i.textContent = rasc(chave).enviando || '';
      const b = $('.ac-postar', f); if (b) b.disabled = true;
    }
    async function adicionarFotos(chave, arquivos) {
      const r = rasc(chave);
      if (r.enquete) return toast('A enquete vai sem fotos.');
      const livres = MAX_FOTOS - r.fotos.length;
      const lista = [...arquivos].filter(f => !f.type || /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name || ''));
      if (!lista.length) return toast('Escolha fotos (JPG, PNG, WebP ou HEIC).');
      if (lista.length > livres) toast(`Cada post leva até ${MAX_FOTOS} fotos.`);
      for (const arq of lista.slice(0, livres)) {
        try { r.fotos.push(await comprimir(arq)); }
        catch (err) { toast(/1 MB/.test(err?.message || '') ? err.message : 'Não consegui abrir uma das fotos. Tente outra.'); }
      }
      render();
    }
    // Nome, @ ou foto novos aparecem na hora em tudo o que já está na tela.
    function espalharPerfil(p) {
      const novo = { nome: p.nome, arroba: p.arroba, avatar: p.avatar };
      for (const q of todosPosts()) for (const a of [q?.autor, q?.cita?.autor]) if (a?.id === p.id) Object.assign(a, novo);
      for (const e of [X, ...X.pilha]) if (e.alvo?.id === p.id) Object.assign(e.alvo, novo, { bio: p.bio, capa: p.capa });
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
          const p = X.perfis.find(q => q.id === id);
          if (p) espalharPerfil(p);
          toast('Perfil salvo.');
          voltar();
        } else {
          const p = await rpc('acta_criar_perfil', dados);
          await carregarPerfis();
          X.perfil = p.id; gravarLocal(CHAVE_PERFIL, p.id);
          toast(`@${p.arroba} criado. Agora escolha a foto e a capa.`);
          X.pilha = []; X.tela = 'linha'; X.itens = [];
          await carregarLinha(true);
          carregarDescobrir();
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
          if (novo) espalharPerfil(novo);
          render();
          toast(uso === 'capa' ? 'Capa trocada.' : 'Foto de perfil trocada.');
        } catch (err) { toast(msgErro(err)); }
      });
      inp.click();
    }
    async function reagir(id, tipo) {
      const p = acharPost(id);
      if (!p) return;
      const antes = { eu_curti: p.eu_curti, minha_reacao: p.minha_reacao, n_curtidas: p.n_curtidas, reacoes: p.reacoes };
      const ligar = !!tipo, r = { ...(p.reacoes || {}) };
      if (p.minha_reacao) { r[p.minha_reacao]--; if (r[p.minha_reacao] <= 0) delete r[p.minha_reacao]; }
      if (tipo) r[tipo] = (r[tipo] || 0) + 1;
      trocarPost(id, { eu_curti: ligar, minha_reacao: tipo || null, reacoes: r, n_curtidas: Object.values(r).reduce((a, b) => a + b, 0) });
      pintarPost(id);
      try { trocarPost(id, await rpc('acta_curtir', { como: X.perfil, post: Number(id), ligar, reacao: tipo || 'curtir' })); if (ligar && !antes.eu_curti) avisarMudanca(); }
      catch (err) { trocarPost(id, antes); toast(msgErro(err)); }
      pintarPost(id);
    }
    // Some com os posts de um perfil das listas já carregadas (bloquear e silenciar).
    function tirarDaLinha(id) { X.itens = X.itens.filter(i => i.post.autor?.id !== id && i.por?.id !== id); if (X.pilha[0]) X.pilha[0].rolagem = 0; }

    const ACOES = {
      recarregar: () => recarregarTudo(),
      voltar: () => voltar(),
      inicio: () => inicio(),
      trocar: el => abrirMenu(trocarHTML(), el, 'ac-pop--menu ac-pop--trocar'),
      usar(el) {
        X.perfil = el.dataset.id; gravarLocal(CHAVE_PERFIL, X.perfil);
        X.itens = []; X.novos = 0; X.descobrir = null;
        // No fio ou escrevendo, troca o perfil e fica onde está; no resto, volta ao início.
        if (X.tela === 'fio' && X.fioId) { render(); carregarFio(X.fioId); carregarLinha(true); }
        else if (X.tela === 'compor') { render(); carregarLinha(true); }
        else inicio();
        carregarDescobrir();
      },
      meus: () => X.tela !== 'meus' && ir('meus'),
      novo: () => ir('editar', { editar: {} }),
      editar: el => { if (!(X.tela === 'editar' && X.editar?.id === el.dataset.id)) ir('editar', { editar: { id: el.dataset.id } }); },
      busca: () => doMenu(() => abrirBusca(), X.tela === 'busca'),
      tag: el => { if (X.tela === 'busca') { X.busca = `#${el.dataset.tag}`; X.buscaAba = 'posts'; X.postsBusca = []; render(); rolarPara(0); buscar(); } else abrirBusca(`#${el.dataset.tag}`); },
      'aba-busca': el => { X.buscaAba = el.dataset.v; X.semAuto = false; render(); buscar(); },
      notif: () => doMenu(() => abrirNotificacoes(), false),
      'filtro-notif': el => abrirNotificacoes(el.dataset.v),
      avisos: () => alternarAvisos().catch(err => toast(msgErro(err))),
      salvos: () => doMenu(() => abrirSalvos(), X.tela === 'salvos'),
      'meu-perfil': () => doMenu(() => abrirPerfil(X.perfil), X.tela === 'perfil' && X.alvo?.id === X.perfil),
      async 'meus-seguidores'() { await abrirPerfil(X.perfil); if (X.alvo?.id === X.perfil) abrirLigados('seguidores'); },
      ligados: el => abrirLigados(el.dataset.v),
      adm: () => doMenu(() => { ir('adm'); carregarAdm(); }, X.tela === 'adm'),
      compor: () => { if (X.tela !== 'compor') ir('compor'); focarCompor(X.citar ? `c${X.citar.id}` : 'post'); },
      aba: el => { if (X.aba !== el.dataset.v) { X.aba = el.dataset.v; X.itens = []; X.novos = 0; carregarLinha(true); } },
      'aba-perfil': el => abaPerfil(el.dataset.v),
      mais: () => { X.semAuto = false; carregarMais(); },
      novos: () => { rolarPara(0); carregarLinha(true); },
      'abrir-post': el => abrirFio(Number(el.dataset.post)),
      'ver-ramo': el => { X.abertos.add(Number(el.dataset.id)); render(); },
      perfil: el => abrirPerfil(el.dataset.id || el.dataset.arroba),
      responder(el) {
        const id = Number(el.dataset.id);
        if (X.tela !== 'fio' || !X.fio) return abrirFio(id, { foco: true });
        if (X.fio.post.id === id) return focarCompor(`r${id}`);
        if (!X.fio.respostas.some(r => r.id === id)) return abrirFio(id, { foco: true });
        X.respondendo = X.respondendo === id ? null : id;
        render();
        if (X.respondendo) focarCompor(`r${id}`);
      },
      'ver-foto'(el) {
        const irmas = [...(el.closest('.ac-fotos, .ac-album')?.querySelectorAll('.ac-foto') || [el])];
        verFotos(irmas.map(b => ({ id: b.dataset.id, desc: b.dataset.desc || '', post: b.dataset.post ? Number(b.dataset.post) : null })), Math.max(0, irmas.indexOf(el)));
      },
      'tirar-foto': el => { const r = rasc(el.dataset.qual); const f = r.fotos.splice(Number(el.dataset.i), 1)[0]; if (f?.url && !f.id) URL.revokeObjectURL(f.url); render(); },
      async 'descrever-foto'(el) {
        const f = rasc(el.dataset.qual).fotos[Number(el.dataset.i)];
        if (!f) return;
        const v = await perguntar('Descrever a foto', { texto: 'Conte o que aparece na imagem. Ajuda quem usa leitor de tela.', campo: 'O que aparece na foto?', valor: f.descricao, max: 300, opcional: true, ok: 'Salvar' });
        if (v == null) return;
        f.descricao = v; render();
      },
      emojis: el => abrirEmojis(el),
      'por-emoji': el => porEmoji(el),
      'por-enquete': el => { rasc(el.dataset.qual).enquete = { opcoes: ['', '', '', ''], horas: 24 }; render(); $('[data-enq-op="0"]', body)?.focus(); },
      'tirar-enquete': el => { rasc(el.dataset.qual).enquete = null; render(); },
      'por-extra': el => { const q = el.dataset.qual, r = rasc(q); r.extras.push(''); render(); $(`[data-compor-texto="${q}"][data-extra="${r.extras.length - 1}"]`, body)?.focus(); },
      'tirar-extra': el => { rasc(el.dataset.qual).extras.splice(Number(el.dataset.i), 1); render(); },
      async votar(el) {
        const id = Number(el.dataset.id);
        try { trocarPost(id, await rpc('acta_votar', { como: X.perfil, post: id, opcao: Number(el.dataset.n) })); }
        catch (err) { toast(msgErro(err)); }
        pintarPost(id);
      },
      'menu-post': el => { const p = acharPost(el.dataset.id); if (p) abrirMenu(menuPost(p), el); },
      'menu-perfil': el => X.alvo && abrirMenu(menuPerfil(X.alvo), el),
      'menu-repost'(el) {
        const p = acharPost(el.dataset.id);
        if (p) abrirMenu(mi('repostar', `data-id="${p.id}"`, p.eu_repostei ? 'Desfazer repost' : 'Repostar', 'repost') + mi('citar', `data-id="${p.id}"`, 'Citar com comentário', 'citar'), el);
      },
      'reagir-menu'(el) { const b = body.querySelector(`.ac-post[data-post="${el.dataset.id}"] [data-a="curtir"]`); if (b) abrirReacoes(b, true); },
      reagir: el => { const p = acharPost(el.dataset.id); reagir(el.dataset.id, p?.minha_reacao === el.dataset.v ? null : el.dataset.v); },
      'copiar-link': el => copiarLink(el.dataset.v),
      'fechar-janela': () => win.querySelector('[data-win-action="close"]')?.click(),
      citar: el => { const p = acharPost(el.dataset.id); if (p) { ir('compor', { citar: { id: p.id, autor: p.autor, texto: p.texto, em: p.em, fotos: p.fotos } }); focarCompor(`c${p.id}`); } },
      'foto-perfil': el => trocarFotoPerfil(el.dataset.uso, el.dataset.id),
      // Com foto (ou capa) já posta, abre o menu Trocar / Tirar; sem, vai direto escolher a imagem.
      'foto-menu': el => {
        const { uso, id } = el.dataset, capa = uso === 'capa';
        const p = X.perfis.find(q => q.id === id);
        if (!(capa ? p?.capa : p?.avatar)) return trocarFotoPerfil(uso, id);
        abrirMenu(mi('foto-perfil', `data-uso="${uso}" data-id="${esc(id)}"`, capa ? 'Trocar capa' : 'Trocar foto', 'foto') + mi('tirar-midia', `data-uso="${uso}" data-id="${esc(id)}"`, capa ? 'Tirar capa' : 'Tirar foto', 'x', true), el);
      },
      async 'tirar-midia'(el) {
        const id = el.dataset.id, capa = el.dataset.uso === 'capa';
        try {
          await rpc('acta_tirar_midia', { perfil: id, uso: el.dataset.uso });
          await carregarPerfis();
          const novo = X.perfis.find(q => q.id === id);
          if (novo) espalharPerfil(novo);
          toast(capa ? 'Capa removida.' : 'Foto de perfil removida.');
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      curtir(el) { if (segurou) { segurou = false; return; } const p = acharPost(el.dataset.id); if (p) reagir(p.id, p.minha_reacao ? null : 'curtir'); },
      async repostar(el) {
        const id = Number(el.dataset.id), p = acharPost(id);
        if (!p) return;
        const ligar = !p.eu_repostei;
        try {
          trocarPost(id, await rpc('acta_repostar', { como: X.perfil, post: id, ligar }));
          toast(ligar ? 'Repostado.' : 'Repost desfeito.');
          if (ligar) avisarMudanca();
          else if (X.itens.some(i => i.tipo === 'repost' && i.post.id === id && i.por?.id === X.perfil)) { X.itens = X.itens.filter(i => !(i.tipo === 'repost' && i.post.id === id && i.por?.id === X.perfil)); render(); }
        } catch (err) { toast(msgErro(err)); }
        pintarPost(id);
      },
      async salvar(el) {
        const id = Number(el.dataset.id), p = acharPost(id);
        if (!p) return;
        const ligar = !p.eu_salvei;
        trocarPost(id, { eu_salvei: ligar }); pintarPost(id);
        try { await rpc('acta_salvar', { como: X.perfil, post: id, ligar }); toast(ligar ? 'Post salvo.' : 'Tirado dos salvos.'); }
        catch (err) { trocarPost(id, { eu_salvei: !ligar }); pintarPost(id); toast(msgErro(err)); }
      },
      async fixar(el) {
        const id = Number(el.dataset.id), ligar = el.dataset.v === '1';
        try {
          await rpc('acta_fixar', { como: X.perfil, post: id, ligar });
          if (ligar) for (const q of todosPosts()) if (q?.autor?.id === X.perfil) q.fixado = false;
          trocarPost(id, { fixado: ligar });
          toast(ligar ? 'Post fixado no perfil.' : 'Post desafixado.');
          if (X.tela === 'perfil') await atualizarAlvo();
        } catch (err) { toast(msgErro(err)); }
      },
      async seguir(el) {
        const id = el.dataset.id, ligar = el.dataset.v === '1';
        el.disabled = true;
        try {
          const r = await rpc('acta_seguir', { como: X.perfil, alvo: id, ligar });
          for (const e of [X, ...X.pilha]) { if (e.alvo?.id === id) Object.assign(e.alvo, r); for (const p of e.ligados?.itens || []) if (p.id === id) p.eu_sigo = ligar; }
          for (const p of X.descobrir?.sugestoes || []) if (p.id === id) p.eu_sigo = ligar;
          if (ligar) avisarMudanca();
          if (X.aba === 'seguindo') { X.itens = []; carregarLinha(true); }
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async silenciar(el) {
        const id = el.dataset.id, ligar = el.dataset.v === '1';
        try {
          await rpc('acta_silenciar', { como: X.perfil, alvo: id, ligar });
          toast(ligar ? 'Perfil silenciado. Ele não é avisado.' : 'Perfil não está mais silenciado.');
          if (X.alvo?.id === id) X.alvo.silenciei = ligar;
          if (ligar) tirarDaLinha(id); else X.itens = [];
          if (!ligar) carregarLinha(true);
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async bloquear(el) {
        const id = el.dataset.id, ligar = el.dataset.v === '1';
        if (ligar && !(await perguntar('Bloquear este perfil?', { texto: 'Os posts dele somem da sua linha do tempo, e ele não consegue seguir, reagir, responder, citar nem repostar este seu perfil. Ele não é avisado.', ok: 'Bloquear', perigo: true }))) return;
        try {
          await rpc('acta_bloquear', { como: X.perfil, alvo: id, ligar });
          toast(ligar ? 'Perfil bloqueado.' : 'Perfil desbloqueado.');
          if (X.alvo?.id === id) { X.alvo.bloqueei = ligar; if (ligar) { X.alvo.eu_sigo = false; X.alvo.me_segue = false; X.alvoItens = []; X.alvoFim = true; } else abaPerfil(X.alvoAba); }
          if (ligar) { tirarDaLinha(id); if (X.tela === 'fio' && X.fioId) carregarFio(X.fioId); } else { X.itens = []; carregarLinha(true); }
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async denunciar(el) {
        const { id, post } = el.dataset;
        const motivo = await perguntar('Denunciar', { texto: 'A denúncia vai para os Donos, que conseguem ver de quem é o perfil. Conte o que aconteceu.', campo: 'O que aconteceu?', ok: 'Enviar denúncia' });
        if (!motivo) return;
        try { await rpc('acta_denunciar', { como: X.perfil, alvo: id, post: post ? Number(post) : null, motivo }); toast('Denúncia enviada aos Donos.'); }
        catch (err) { toast(msgErro(err)); }
      },
      async apagar(el) {
        const id = Number(el.dataset.id), p = acharPost(id);
        if (!(await perguntar('Apagar este post?', { texto: p?.meu ? 'Ele some para todo mundo. Os Donos continuam vendo, para moderação.' : 'Apagar como Staff: o post some para todo mundo e os Donos continuam vendo.', ok: 'Apagar', perigo: true }))) return;
        try {
          await rpc('acta_apagar', { post: id });
          for (const e of [X, ...X.pilha]) if (e.alvo?.fixado?.id === id) e.alvo.fixado = null;
          if (X.acesso?.dono) trocarPost(id, { apagado: true, fixado: false, apagado_pela_staff: !p?.meu });
          else {
            const fica = i => i.post.id !== id;
            X.itens = X.itens.filter(fica);
            for (const e of [X, ...X.pilha]) for (const k of ['alvoItens', 'salvos', 'postsBusca']) if (e[k]) e[k] = e[k].filter(fica);
            trocarPost(id, { oculto: true, apagado: true });
          }
          avisarMudanca();
          toast('Post apagado.');
        } catch (err) { toast(msgErro(err)); }
        render();
      },
      async quem(el) {
        try {
          const d = await rpc('acta_adm_dono', { perfil: el.dataset.id });
          const texto = d.oficial ? 'Conta oficial: só os Donos postam por ela.'
            : `Discord: ${d.discord || '—'}${d.nome ? ` (${d.nome})` : ''}${d.personagem ? ` · personagem: ${d.personagem}` : ''}${d.outros?.length ? ` · outros perfis: ${d.outros.map(o => '@' + o.arroba).join(', ')}` : ''}`;
          await perguntar('De quem é este perfil', { texto, ok: 'Fechar' });
        } catch (err) { toast(msgErro(err)); }
      },
      async 'excluir-perfil'(el) {
        const id = el.dataset.id;
        if (!(await perguntar('Excluir este perfil?', { texto: 'O perfil e os posts dele somem para todo mundo, e o @ fica livre. Não dá para desfazer.', ok: 'Excluir', perigo: true }))) return;
        try {
          await rpc('acta_excluir_perfil', { perfil: id });
          await carregarPerfis();
          toast('Perfil excluído.');
          X.itens = [];
          if (eu()) { inicio(); carregarDescobrir(); } else { X.pilha = []; X.tela = 'linha'; render(); acertarHistorico(); }
        } catch (err) { toast(msgErro(err)); }
      },
      async resolver(el) {
        try { await rpc('acta_adm_resolver', { denuncia: Number(el.dataset.id) }); await carregarAdm(); toast('Denúncia resolvida.'); }
        catch (err) { toast(msgErro(err)); }
      },
      async convidar(el) {
        const ligar = el.dataset.v === '1';
        el.disabled = true;
        try { await rpc('acta_adm_convidar', { jogador: el.dataset.id, ligar }); toast(ligar ? 'Jogador convidado.' : 'Convite retirado.'); }
        catch (err) { toast(msgErro(err)); }
        carregarAdm();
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

    /* ---------------------------------------------------------------- completar o @ */
    let sugT = null, sugVez = 0;
    function fecharSug() { clearTimeout(sugT); sugVez++; sug?.el.remove(); sug?.ta.removeAttribute('aria-activedescendant'); sug = null; }
    function procurarSug(ta) {
      const m = /(?:^|[^A-Za-z0-9_/.@])@([A-Za-z0-9.]{1,16})$/.exec(ta.value.slice(0, ta.selectionStart));
      if (!m) return fecharSug();
      const vez = ++sugVez, termo = m[1];
      clearTimeout(sugT);
      sugT = setTimeout(async () => {
        let r = [];
        try { r = (await rpc('acta_buscar_perfis', { termo })).slice(0, 6); } catch {}
        if (vez !== sugVez || !ta.isConnected) return;
        sug?.el.remove(); sug = null;
        if (!r.length) return;
        const el = document.createElement('div');
        el.className = 'ac-sugere'; el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', 'Perfis');
        el.innerHTML = r.map((p, i) => `<button type="button" role="option" id="acSug${i}" tabindex="-1" data-i="${i}">${avatar(p, 'ac-av--p')}<span><b>${esc(p.nome)}${nomeOficial(p)}</b><small>@${esc(p.arroba)}</small></span></button>`).join('');
        ta.after(el);
        sug = { el, ta, itens: r, i: 0, tam: termo.length };
        el.addEventListener('pointerdown', e => e.preventDefault());   // o foco fica no texto
        el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); e.stopPropagation(); if (b) usarSug(Number(b.dataset.i)); });
        marcarSug(0);
        pintarFotos(el);
      }, 160);
    }
    function marcarSug(i) {
      sug.i = (i + sug.itens.length) % sug.itens.length;
      sug.el.querySelectorAll('[role="option"]').forEach((b, k) => b.setAttribute('aria-selected', String(k === sug.i)));
      sug.ta.setAttribute('aria-activedescendant', `acSug${sug.i}`);
    }
    function usarSug(i) {
      const { ta, itens, tam } = sug, fim = ta.selectionStart, nome = itens[i].arroba + ' ';
      ta.setRangeText(nome, fim - tam, fim, 'end');
      fecharSug();
      ta.focus();
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }

    body.addEventListener('click', e => {
      const alvo = e.target.closest?.('[data-a]');
      const abre = alvo?.matches('[aria-haspopup="menu"]');
      // Clique fora (ou numa opção) fecha o menu; no botão que abriu, abrirMenu cuida.
      if (popAberto && !abre) {
        const dentro = popAberto.el.contains(e.target);
        if (!dentro) { fecharMenu(); if (!alvo) return; }
        else if (alvo) { const b = popAberto.botao; fecharMenu(); if (b?.isConnected) b.focus({ preventScroll: true }); }
      }
      if (!alvo || (!body.contains(alvo) && !alvo.matches('[role="menuitem"]'))) return;
      if (alvo.matches('input[type="radio"], input[type="checkbox"]')) return;   // tratados no change
      if (alvo.tagName === 'A' || e.target.closest('a')) return;
      if (alvo.dataset.a === 'abrir-post' && window.getSelection?.()?.toString()) return;
      e.preventDefault();
      e.stopPropagation();
      ACOES[alvo.dataset.a]?.(alvo, e);
    });
    // Segurar (ou parar o mouse) no coração abre as reações.
    let segurou = false, segT = null;
    const noCoracao = e => e.target.closest?.('[data-a="curtir"]');
    body.addEventListener('pointerdown', e => {
      const b = noCoracao(e);
      segurou = false;
      if (!b) return;
      clearTimeout(segT);
      segT = setTimeout(() => { segurou = true; if (popAberto?.botao !== b) abrirReacoes(b, false); }, 420);
    });
    for (const ev of ['pointerup', 'pointercancel', 'scroll']) body.addEventListener(ev, () => clearTimeout(segT), true);
    body.addEventListener('contextmenu', e => { if (noCoracao(e)) e.preventDefault(); });
    body.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const b = noCoracao(e);
      if (!b || b.contains(e.relatedTarget)) return;
      clearTimeout(segT);
      segT = setTimeout(() => { if (b.isConnected && b.matches(':hover') && !popAberto) abrirReacoes(b, false); }, 550);
    });
    body.addEventListener('pointerout', e => {
      if (e.pointerType !== 'mouse') return;
      if (noCoracao(e)) clearTimeout(segT);
      if (!popAberto?.el.matches('.ac-pop--reagir')) return;
      setTimeout(() => { if (popAberto?.el.matches('.ac-pop--reagir') && !popAberto.el.matches(':hover') && !popAberto.botao.matches(':hover') && !popAberto.el.contains(document.activeElement)) fecharMenu(); }, 260);
    });
    body.addEventListener('scroll', e => { if (e.target.matches?.('.ac-rolo')) fecharMenu(); }, true);
    body.addEventListener('change', e => {
      const t = e.target;
      if (t.matches('[data-fotos]')) { adicionarFotos(t.dataset.fotos, t.files || []); t.value = ''; }
      else if (t.matches('[data-enq-horas]')) { const r = rasc(t.closest('form').dataset.compor); if (r.enquete) r.enquete.horas = Number(t.value); }
      else if (t.matches('input[data-a="modo"]')) ACOES.modo(t);
      else if (t.matches('input[data-a="adm-todas"]')) ACOES['adm-todas'](t);
    });
    let buscaT = null;
    body.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.comporTexto) {
        const r = rasc(t.dataset.comporTexto);
        if (t.dataset.extra != null) r.extras[Number(t.dataset.extra)] = t.value; else r.texto = t.value;
        atualizarCompor(t.dataset.comporTexto);
        altura(t);
        procurarSug(t);
      } else if (t.matches('[data-enq-op]')) {
        const chave = t.closest('form').dataset.compor, r = rasc(chave);
        if (r.enquete) r.enquete.opcoes[Number(t.dataset.enqOp)] = t.value;
        atualizarCompor(chave);
      } else if (t.matches('[data-busca]')) {
        X.busca = t.value;
        if (X.busca.trim().startsWith('#')) X.buscaAba = 'posts';
        clearTimeout(buscaT);
        buscaT = setTimeout(() => X.tela === 'busca' && buscar(), 250);
      } else if (t.matches('[data-convidar]')) {
        X.adm.termo = t.value;
        clearTimeout(buscaT);
        buscaT = setTimeout(async () => {
          const termo = X.adm.termo;
          try { const r = await rpc('acta_adm_convidados', { termo: termo || null }); if (termo !== X.adm.termo) return; X.adm.convidados = r; } catch (err) { toast(msgErro(err)); }
          if (X.tela === 'adm') render();
        }, 250);
      }
    });
    body.addEventListener('focusout', e => { if (sug && e.target === sug.ta) setTimeout(() => { if (sug && document.activeElement !== sug.ta) fecharSug(); }, 120); });
    body.addEventListener('submit', e => {
      const f = e.target;
      e.preventDefault();
      if (f.dataset.compor) postar(f.dataset.compor);
      else if (f.dataset.form === 'perfil') salvarPerfil(f);
    });
    body.addEventListener('keydown', e => {
      if (sug && e.target === sug.ta && !e.ctrlKey && !e.metaKey) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); marcarSug(sug.i + (e.key === 'ArrowDown' ? 1 : -1)); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); usarSug(sug.i); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharSug(); return; }
      }
      if (popAberto) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharMenu(true); return; }
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (d && popAberto.el.contains(e.target)) { e.preventDefault(); const bs = [...popAberto.el.querySelectorAll('[role="menuitem"]')]; bs[(bs.indexOf(e.target) + d + bs.length) % bs.length]?.focus(); return; }
      }
      // Ctrl/Cmd + Enter publica.
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.dataset?.comporTexto) { e.preventDefault(); postar(e.target.dataset.comporTexto); return; }
      // Enter num campo da enquete vai ao próximo, sem publicar.
      if (e.key === 'Enter' && e.target.matches?.('[data-enq-op]')) { e.preventDefault(); e.target.nextElementSibling?.focus?.(); return; }
      // Enter num post focado abre o fio.
      if (e.key === 'Enter' && e.target.matches?.('.ac-post[data-a="abrir-post"], .ac-cita')) { e.preventDefault(); abrirFio(Number(e.target.dataset.post)); }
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
    const janela = WM.get('acta');
    if (janela) { const antes = janela.onState; janela.onState = v => { antes?.(v); acertarHistorico(); }; }
    let contaDe;
    async function aoMudarConta() {
      const quem = uid() || null;
      if (quem !== contaDe) {
        contaDe = quem;
        Object.assign(X, { acesso: null, carregado: false, erro: null, perfis: [], itens: [], pilha: [], tela: 'linha', descobrir: null, rascunhos: new Map() });
        FOTOS.clear();
        acertarHistorico();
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
