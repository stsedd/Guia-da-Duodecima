/* ==========================================================================
   GUIA DA DUODÉCIMA · Ficha (janela "Minhas Fichas")

   - Regras: motor.js, copiado da Ficha Oficial (mesmos números, mesmas ações).
   - Dados: dados.js, lidos do Duodécima Core (com a cópia do Guia de reserva).
   - Este arquivo: armazenamento, importação/exportação, capa, painel de recursos,
     abas, gaveta e diálogos. Cada aba fica no seu arquivo (geral.js, poderes.js…).
   - Formato: o mesmo JSON da Ficha Oficial (schemaVersion 24). Fichas antigas
     passam pela mesma migração da oficial.
   ========================================================================== */
(() => {
  'use strict';

  const VERSAO = '1.2.0';
  const DB_NOME = 'guia_fichas_v2';
  const DB_ANTIGO = 'principia_fichas_v1';
  const HQ = 'assets/principia/hq/';
  const ARTE_GRUPO = { 'Triunviro': 'a-triunviros', 'Dii Consentis': 'a-dii-consentis', 'Dii Inferi': 'a-dii-inferi', 'Alati': 'a-alati', 'Ventis': 'a-ventis', 'Numina': 'a-numina' };
  const ACENTOS = [
    { id: 'legio', nome: 'Vermelho da Legião', c: '#d3112a', dia: '#b10e24', ink: '#fff' },
    { id: 'triunviros', nome: 'Ouro dos Triúnviros', c: '#d9a93a', dia: '#8a6418', ink: '#1c1205' },
    { id: 'consentis', nome: 'Púrpura dos Dii Consentis', c: '#b0457e', dia: '#8e2f62', ink: '#fff' },
    { id: 'inferi', nome: 'Violeta dos Dii Inferi', c: '#8a63d6', dia: '#5b3aa8', ink: '#fff' },
    { id: 'alati', nome: 'Bronze dos Alati', c: '#e0702a', dia: '#a84a12', ink: '#1c0d04' },
    { id: 'ventis', nome: 'Azul dos Ventis', c: '#4a9ade', dia: '#21679f', ink: '#04121e' },
    { id: 'numina', nome: 'Verde dos Numina', c: '#5aa866', dia: '#2f7a3d', ink: '#051207' },
    // Rosa pastel (14/12/2026): cor lisa, sem metal. No fundo claro, um rosa mais fundo para o texto ler.
    { id: 'rosa', nome: 'Rosa pastel', c: '#f4b6cc', dia: '#a8456f', ink: '#2a0f1b', inkDia: '#fff', pastel: true },
    // Metais (12/12/2026): o tom exato e o degradê vêm de tema.js, conforme o fundo.
    { id: 'prata', nome: 'Prata', c: '#c9ced4', dia: '#626a73', ink: '#0d0f12', metal: 'prata' },
    { id: 'dourado', nome: 'Dourado', c: '#e6c66a', dia: '#866116', ink: '#1c1205', metal: 'dourado' },
    { id: 'bronze', nome: 'Bronze', c: '#d08a4e', dia: '#77401a', ink: '#1c0d04', metal: 'bronze' },
    { id: 'rose', nome: 'Rosé', c: '#eea3c0', dia: '#8f3a5e', ink: '#1c0710', metal: 'rose' },
    { id: 'lilas', nome: 'Lilás', c: '#c7b1ea', dia: '#5c4588', ink: '#120a1f', metal: 'lilas' },
    { id: 'rubi', nome: 'Rubi', c: '#e2525e', dia: '#8c1622', ink: '#1c0508', metal: 'rubi' }
  ];
  const ABAS = [
    ['geral', 'Visão geral'], ['poderes', 'Poderes'], ['arsenal', 'Arsenal'], ['magia', 'Magia'],
    ['companheiros', 'Companheiros'], ['roma', 'Roma'], ['diario', 'Diário']
  ];
  const ICO = {
    voltar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9a5.5 5.5 0 0 1 0 11h-2" transform="translate(0 -2.5)"/></svg>',
    refazer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 7 4.5 4.5L15 16"/><path d="M19 11.5h-9a5.5 5.5 0 0 0 0 11h2" transform="translate(0 -2.5)"/></svg>',
    d20: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 2.5 20.5 7.2v9.6L12 21.5 3.5 16.8V7.2z"/><path d="M12 2.5 7.5 15h9z"/><path d="M3.5 7.2 7.5 15l-4 1.8M20.5 7.2 16.5 15l4 1.8M7.5 15 12 21.5 16.5 15"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/></svg>',
    starO: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    heart: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.5 7 9 4.1-1.5 7-4.8 7-9V6z"/></svg>',
    target: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/></svg>',
    janelas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="12.5" height="12.5" rx="2"/><path d="M8.5 7V5.5a2 2 0 0 1 2-2H19a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2h-3.5"/></svg>'
  };

  function start() {
    const P = window.PRINCIPIA;
    const A = P && P.api;
    if (!A) return;
    const { esc, toast, WM, store } = A;
    const $ = (s, r = document) => r.querySelector(s);
    // Janela da ficha em uso (a principal ou uma das extras): trocam junto com a janela ativa.
    let win = $('.os-ficha');
    let body = $('#osFichaBody');
    const fileEl = $('#osFichaFile');
    let subEl = $('#osFichaSub');
    if (!win || !body || !fileEl || !WM.get('ficha')) return;
    let layer = document.createElement('div');
    layer.className = 'fg fg-layer';
    win.append(layer);
    fileEl.setAttribute('accept', '.json,application/json');

    const S = {
      dados: null, erroDados: null, carregando: false,
      lista: [], atual: null, rec: null, M: null, D: null,
      aba: (a => a === 'evolucao' ? 'geral' : a)(store.get('guia_ficha_aba', 'geral')),
      drawer: null, dialog: null, menu: false,
      criando: null, oficial: [], salvoEm: null, salvando: false,
      fx: {}, prev: {}, versaoSessao: new Set(),
      // Celular (11/12/2026): o painel de recursos começa compacto; tocar num recurso abre o ajuste.
      hudAberto: !matchMedia('(max-width: 759px)').matches
    };
    const FG = window.FichaGuia = { S, abas: {}, acoes: {}, ICO, esc, VERSAO };

    /* ---------------------------------------------------------------- várias janelas
       Cada ficha pode abrir na sua própria janela (pedido da Staff, 05/12/2026): o mestre deixa as
       fichas da mesa abertas, o jogador compara dois personagens. Os módulos das abas guardam a
       referência de FG.S, então S continua sendo um objeto só: ao trocar de janela, os campos da
       ficha (motor, aba, gaveta, diálogo, filtros…) vão para a janela que sai e voltam os da que
       entra. Regras, lista de fichas e Ficha Oficial ficam em comum. Uma ficha abre em uma janela
       só, para uma não apagar o que a outra salvou. */
    const COMUM = new Set(['dados', 'erroDados', 'carregando', 'lista', 'oficial', 'versaoSessao']);
    const MAX_JANELAS = 10;
    const principal = { id: 'ficha', win, body, layer, subEl, estado: null, timer: null, principal: true };
    const janelas = [principal];
    let ativa = principal;
    const estadoNovo = () => ({ atual: null, rec: null, M: null, D: S.dados, aba: store.get('guia_ficha_aba', 'geral'), drawer: null, dialog: null, menu: false, criando: null, salvoEm: null, salvando: false, fx: {}, prev: {}, hudAberto: !matchMedia('(max-width: 759px)').matches });
    const estadoDe = j => (j === ativa ? S : j.estado);
    function ativar(j) {
      if (!j || j === ativa || !janelas.includes(j)) return;
      const sai = {};
      for (const k of Object.keys(S)) if (!COMUM.has(k)) { sai[k] = S[k]; delete S[k]; }
      ativa.estado = sai;
      Object.assign(S, j.estado || estadoNovo());
      j.estado = null;
      ativa = j;
      ({ win, body, layer, subEl } = j);
    }
    // Faz algo numa janela que não é a ativa e volta (a parte síncrona; depois de um await, cada
    // função guarda a janela de onde veio).
    function comJanela(j, fn) {
      if (!j || j === ativa) return fn();
      const volta = ativa;
      ativar(j);
      try { return fn(); } finally { ativar(janelas.includes(volta) ? volta : principal); }
    }
    // Depois de um await: volta para a janela de onde a ação saiu (se ela ainda existir).
    const naJanela = (j, fn) => (janelas.includes(j) ? comJanela(j, fn) : undefined);
    const janelaCom = id => id ? janelas.find(j => estadoDe(j)?.atual === id) || null : null;
    const janelaDoMotor = M => (M && M.state && janelas.find(j => estadoDe(j)?.M === M)) || null;
    // Uma ficha que já está aberta em outra janela não abre de novo aqui.
    const livre = id => { const j = janelaCom(id); return !j || j === ativa; };
    FG.corpo = () => body;
    FG.camada = () => layer;
    // Procura na janela ativa (corpo e camada), nunca na ficha de outra janela.
    FG.achar = sel => body.querySelector(sel) || layer.querySelector(sel);
    FG.janelaAtual = () => ativa;
    FG.naJanela = naJanela;
    FG.janelaPrincipal = () => ativa.principal;
    FG.janelaDe = id => janelaCom(id);

    /* ---------------------------------------------------------------- utilidades */
    const sinal = n => (Number(n) >= 0 ? '+' : '−') + Math.abs(Number(n) || 0);
    const uid = p => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    const num = v => Number(v) || 0;
    const attrsLista = [['for', 'FOR', 'Força'], ['des', 'DES', 'Destreza'], ['con', 'CON', 'Constituição'], ['int', 'INT', 'Inteligência'], ['fe', 'FÉ', 'Fé'], ['car', 'CAR', 'Carisma']];
    const godDe = id => (S.D?.gods || []).find(g => g.id === id) || null;
    const arteDe = godId => { const g = godDe(godId); return HQ + (ARTE_GRUPO[g?.group] || 'a-legio') + '.webp'; };
    const acentoDe = s => {
      const id = s?.appearance?.guiaAccent || 'legio';
      return ACENTOS.find(a => a.id === id) || ACENTOS[0];
    };
    FG.arteGrupo = grupo => HQ + (ARTE_GRUPO[grupo] || 'a-legio') + '.webp';
    Object.assign(FG, { sinal, uid, clamp, num, attrsLista, godDe, arteDe, ACENTOS, HQ });
    /* Mão de cartas: até 5 no Guia (a Ficha Oficial usa 3; decisão da Staff em 25/11/2026, em teste).
       O motor copiado continua com as 3 da Oficial, então a mão é lida por aqui. */
    FG.MAO = 5;
    FG.cartasNaMao = M => {
      const set = M.effectiveAbilitySet();
      const todas = [...(set?.passives || []), ...(set?.actives || [])];
      const porChave = new Map(todas.map(a => [M.abilityKey(a), a]));
      return (M.state.abilityDeck || []).slice(0, FG.MAO).map(k => porChave.get(k)).filter(Boolean);
    };
    /* Imagens embutidas na ficha (data URL, às vezes centenas de KB cada) viram um endereço curto em
       memória (blob:) criado uma vez só. Assim cada redesenho gera um HTML leve e o navegador reaproveita
       a imagem já decodificada, sem piscar nem travar no celular. O JSON da ficha não muda. */
    const blobs = new Map();
    FG.src = url => {
      const u = String(url || '');
      // Imagem da conta que ainda está baixando (consulta): espaço vazio até ela chegar.
      if (u.startsWith('duo-img:')) return 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
      if (!u.startsWith('data:') || u.length < 4096) return esc(u);
      let b = blobs.get(u);
      if (!b) {
        try {
          const i = u.indexOf(','), cab = u.slice(5, i);
          const bin = /;base64/i.test(cab) ? atob(u.slice(i + 1)) : decodeURIComponent(u.slice(i + 1));
          const arr = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
          b = URL.createObjectURL(new Blob([arr], { type: cab.split(';')[0] || 'image/png' }));
        } catch { return esc(u); }
        blobs.set(u, b);
        if (blobs.size > 300) { const [k, v] = blobs.entries().next().value; URL.revokeObjectURL(v); blobs.delete(k); }
      }
      return b;
    };

    /* ---------------------------------------------------------------- banco do navegador */
    function abrirDb(nome, versao, upgrade) {
      return new Promise((res, rej) => {
        if (!window.indexedDB) { rej(new Error('Este navegador não tem IndexedDB.')); return; }
        const r = indexedDB.open(nome, versao);
        r.onupgradeneeded = () => upgrade && upgrade(r.result);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    let dbp = null;
    const db = () => dbp || (dbp = abrirDb(DB_NOME, 1, d => {
      if (!d.objectStoreNames.contains('fichas')) d.createObjectStore('fichas', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('versoes')) { const v = d.createObjectStore('versoes', { keyPath: 'vid', autoIncrement: true }); v.createIndex('ficha', 'fichaId'); }
    }));
    async function tx(store, modo, fn) {
      const d = await db();
      return new Promise((res, rej) => {
        const t = d.transaction(store, modo);
        const out = fn(t.objectStore(store));
        t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error('Gravação interrompida.'));
      });
    }
    const dbTodas = () => tx('fichas', 'readonly', st => st.getAll());
    const dbPut = rec => tx('fichas', 'readwrite', st => st.put(rec));
    const dbDel = id => tx('fichas', 'readwrite', st => st.delete(id));
    async function guardarVersao(rec, motivo) {
      try {
        await tx('versoes', 'readwrite', st => st.add({ fichaId: rec.id, em: new Date().toISOString(), motivo, nome: rec.nome, data: JSON.parse(JSON.stringify(rec.data)) }));
        const todas = await tx('versoes', 'readonly', st => st.index('ficha').getAll(rec.id));
        const sobra = (todas || []).sort((a, b) => a.vid - b.vid).slice(0, -12);
        if (sobra.length) await tx('versoes', 'readwrite', st => { sobra.forEach(v => st.delete(v.vid)); });
      } catch (e) { console.warn('[Ficha] versão não guardada', e); }
    }
    const versoesDe = id => tx('versoes', 'readonly', st => st.index('ficha').getAll(id)).then(v => (v || []).sort((a, b) => b.vid - a.vid));
    Object.assign(FG, { versoesDe, dbPut, guardarVersao });
    // Fichas guardadas na conta de outra pessoa (computador compartilhado) não aparecem para quem está logado agora.
    const visivel = r => !FG.nuvem?.visivel || FG.nuvem.visivel(r);
    const lista = () => S.lista.filter(visivel);
    FG.listaVisivel = lista;

    /* Fichas importadas na prévia antiga (principia_fichas_v1) entram aqui uma única vez. */
    async function migrarPreviaAntiga() {
      if (store.get('guia_ficha_previa_migrada') === '1') return;
      try {
        const d = await abrirDb(DB_ANTIGO, 1, x => { if (!x.objectStoreNames.contains('fichas')) x.createObjectStore('fichas', { keyPath: 'id' }); });
        const antigas = await new Promise(res => { const r = d.transaction('fichas', 'readonly').objectStore('fichas').getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); });
        for (const a of antigas) if (a?.data) await dbPut({ id: a.id, nome: a.name || a.data.name || 'Personagem', atualizadoEm: a.importedAt || new Date().toISOString(), origem: 'previa', data: a.data });
        d.close();
      } catch (e) { console.warn('[Ficha] prévia antiga não lida', e); }
      store.set('guia_ficha_previa_migrada', '1');
    }

    /* Fichas da Ficha Oficial no mesmo navegador (mesmo site no GitHub Pages). Só leitura. */
    async function lerFichasOficiais() {
      const out = [];
      const ler = async chave => {
        try {
          const raw = localStorage.getItem(chave);
          if (raw) return JSON.parse(raw);
          const d = await abrirDb('duodecima_character_large_v1', 1, x => { if (!x.objectStoreNames.contains('sheets')) x.createObjectStore('sheets'); });
          const v = await new Promise(res => { const r = d.transaction('sheets', 'readonly').objectStore('sheets').get(chave); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
          d.close();
          return v;
        } catch { return null; }
      };
      try {
        const reg = JSON.parse(localStorage.getItem('duodecima_character_registry_v1') || 'null');
        const itens = Array.isArray(reg?.characters) ? reg.characters : Array.isArray(reg?.items) ? reg.items : Array.isArray(reg) ? reg : [];
        for (const it of itens) {
          const chave = it.storageKey || it.key || (it.id ? `duodecima_character_v1_${it.id}` : null);
          if (!chave || it.deletedAt || it.trashed) continue;
          const data = await ler(chave);
          if (data && (data.name || data.isCreated)) out.push({ chave, nome: data.name || it.name || 'Personagem', data });
        }
        if (!out.length) {
          const data = await ler('duodecima_universal_stage4_v24');
          if (data && (data.name || data.isCreated)) out.push({ chave: 'duodecima_universal_stage4_v24', nome: data.name || 'Personagem', data });
        }
      } catch (e) { console.warn('[Ficha] não li a Ficha Oficial deste navegador', e); }
      return out;
    }

    /* ---------------------------------------------------------------- motor por personagem */
    function criarMotor(data) {
      // Sem as regras do Core não dá para montar a ficha (antes isso estourava com "reading 'abilities'").
      const regrasD = S.dados || regras;
      if (!regrasD) throw new Error('As regras da ficha ainda não carregaram' + (S.erroDados ? ` (${S.erroDados})` : '') + '. Verifique a conexão e tente de novo.');
      const dadosP = window.FichaDados.prepararParaPersonagem(regrasD, data);
      // Salvar e redesenhar vão para a janela que tem este motor (com várias fichas abertas).
      let M = null;
      M = window.FichaMotor(dadosP, {
        save: () => agendarSalvar(M),
        render: () => agendarRender(M),
        notify: msg => toast(msg),
        prompt: (q, d) => window.prompt(q, d)
      });
      M.state = M.migrate(data || {});
      // A migração oficial corta a mão em 3 cartas; no Guia a mão guarda até FG.MAO (decisão da Staff).
      if (Array.isArray(data?.abilityDeck)) M.state.abilityDeck = [...new Set(data.abilityDeck.filter(x => typeof x === 'string'))].slice(0, FG.MAO);
      if (M.state.isCreated) M.syncCurrentCaps();
      try { FG.party?.aoCriarMotor?.(M); } catch (e) { console.warn("[Ficha] party", e); }
      return { M, D: dadosP };
    }
    FG.recriarMotor = () => {
      if (!S.M) return;
      const data = JSON.parse(JSON.stringify(S.M.state));
      const x = criarMotor(data);
      S.M = x.M; S.D = x.D;
    };
    function validarJson(data) {
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('O arquivo não é uma ficha.');
      if (!(data.baseAttributes || data.godId || data.originType || data.name)) throw new Error('O arquivo não parece uma ficha da Duodécima.');
      // Ficha de teste (bônus por origem) é só de Dono: para os outros, o arquivo entra como ficha comum.
      if (data.laboratorio && !window.PRINCIPIA?.online?.ehDono?.()) { data = { ...data }; delete data.laboratorio; }
      return data;
    }
    // Passa qualquer JSON de ficha pela migração oficial e devolve o estado pronto para guardar.
    FG.normalizar = data => JSON.parse(JSON.stringify(criarMotor(validarJson(data)).M.state));

    /* ---------------------------------------------------------------- carregar e abrir */
    // Só as regras do Core, sem a lista de fichas deste aparelho: é o que a consulta (Praetorium, Mesa) precisa.
    // S.dados continua vazio até a carga inteira, porque a sincronização com a conta depende da lista pronta.
    let regras = null;
    async function garantirRegras() {
      if (S.dados || regras) return S.dados || regras;
      try { regras = await window.FichaDados.carregar(); }
      catch { await new Promise(r => setTimeout(r, 800)); regras = await window.FichaDados.carregar(); }
      return regras;
    }
    FG.garantirRegras = garantirRegras;
    // Uma carga só: quem chegar durante a carga espera a mesma promessa.
    let cargaDados = null;
    function garantirDados() {
      // Espera a carga inteira (regras + lista + última ficha aberta), não só as regras: senão quem chega
      // no meio (Criar ficha, ficha da Staff) é atropelado pela abertura da última ficha.
      if (cargaDados) return cargaDados;
      if (S.dados) return Promise.resolve();
      return cargaDados || (cargaDados = carregarDados()
        // Falhou (rede instável): tenta mais uma vez antes de desistir.
        .then(() => S.dados ? null : new Promise(r => setTimeout(r, 800)).then(carregarDados))
        .finally(() => { cargaDados = null; }));
    }
    // "Criar ficha" na barra do Guia: espera as regras e abre a criação.
    FG.novaFicha = async () => { await garantirDados(); if (S.dados) { FG.acoes.nova(); render(); } };
    async function carregarDados() {
      // A carga é da janela principal (a última ficha aberta volta nela).
      const desenharTodas = () => { for (const j of [...janelas]) comJanela(j, render); };
      S.carregando = true;
      desenharTodas();
      try {
        S.dados = await window.FichaDados.carregar();
        for (const j of janelas) { const e = estadoDe(j); if (e && !e.M) e.D = S.dados; }
        await migrarPreviaAntiga();
        S.lista = (await dbTodas()).sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)));
        S.oficial = await lerFichasOficiais();
        comJanela(principal, () => {
          const alvo = store.get('guia_ficha_atual', '') || lista()[0]?.id;
          const primeira = lista().find(r => livre(r.id));
          if (alvo && lista().some(r => r.id === alvo) && livre(alvo)) abrir(alvo, true);
          else if (primeira) abrir(primeira.id, true);
        });
        S.erroDados = null;
      } catch (e) {
        console.error('[Ficha]', e);
        S.erroDados = e?.message || String(e);
      }
      S.carregando = false;
      desenharTodas();
      if (S.dados) FG.nuvem?.sincronizar?.();
    }
    async function abrir(id, silencioso) {
      const rec = S.lista.find(r => r.id === id);
      if (!rec) return;
      // Já aberta em outra janela: lá ela recebe o conteúdo novo (silencioso) ou só ganha o foco.
      const outra = janelaCom(id);
      if (outra && outra !== ativa) {
        if (silencioso) recarregar(outra, rec);
        else { render(); focar(outra); }
        return;
      }
      // Mudança da ficha anterior ainda na fila: grava antes de trocar (senão ela iria para a ficha nova).
      if (ativa.timer && S.rec && !S.rec.temporaria && S.rec.id !== id) salvarAgora();
      const x = criarMotor(rec.data);
      S.atual = id; S.rec = rec; S.M = x.M; S.D = x.D; S.drawer = null; S.criando = null; S.prev = {};
      // Uma ficha de verdade entrou na janela da consulta (cópia de teste, JSON importado): ela volta a ser editável.
      if (S.consulta) { S.consulta = null; ativa.consulta = null; const sub = win.querySelector('.os-win-title small'); if (sub) sub.textContent = 'Minhas Fichas · outra janela'; }
      ativa.chaveTemp = null;
      if (ativa.principal) store.set('guia_ficha_atual', id);
      if (!S.versaoSessao.has(id)) { S.versaoSessao.add(id); guardarVersao(rec, 'Ao abrir'); }
      try { FG.party?.aoAbrir?.(rec, S.M); } catch (e) { console.warn("[Ficha] party", e); }
      FG.vitrine?.aoAbrir?.(rec, S.M);
      histInicio();
      if (!silencioso) render();
    }
    FG.abrir = abrir;
    // Ficha que mudou fora da janela onde está aberta (conta, versão restaurada, JSON): a janela recarrega.
    function recarregar(j, rec) {
      naJanela(j, () => {
        clearTimeout(j.timer); j.timer = null;
        const x = criarMotor(rec.data);
        S.rec = rec; S.M = x.M; S.D = x.D; S.drawer = null; S.prev = {}; S.salvando = false;
        try { FG.party?.aoAbrir?.(rec, S.M); } catch (e) { console.warn('[Ficha] party', e); }
        histInicio();
        render();
      });
    }
    FG.recarregarAberta = rec => { const j = rec && janelaCom(rec.id); if (j && j !== ativa) recarregar(j, rec); };
    // Ficha aberta só para consulta (Staff vendo a ficha de um jogador): não entra na lista, não é salva
    // neste navegador nem enviada à conta. Cada uma abre na sua janela (a principal, se estiver vazia);
    // a mesma chave (ex.: 'conta:<id>') volta para a janela que já mostra aquela ficha.
    FG.abrirTemporaria = async (data, rotulo, chave) => {
      await garantirDados();
      const x = criarMotor(validarJson(data));
      let j = chave ? janelas.find(k => k.chaveTemp === chave && estadoDe(k)?.rec?.temporaria) : null;
      if (!j) {
        const p = estadoDe(principal);
        j = !p.M && !p.criando ? principal : novaJanela();
        if (!j) return null;
      }
      comJanela(j, () => {
        S.rec = { id: 'temporaria', nome: x.M.state.name || 'Ficha', temporaria: true, rotulo: rotulo || 'só leitura', data: x.M.state };
        S.atual = null; S.M = x.M; S.D = x.D; S.drawer = null; S.criando = null; S.prev = {};
        j.chaveTemp = chave || null;
        render();
      });
      await focar(j);
      return j;
    };

    /* Consulta de uma ficha da conta (Praetorium e Mesa). A janela abre na hora; as regras e a ficha chegam
       juntas, o texto aparece primeiro e as imagens entram depois. Sempre numa janela própria: a principal
       fica para as fichas de quem está consultando. */
    FG.consultar = async ({ pid, nome, rotulo }) => {
      const chave = 'conta:' + pid;
      let j = janelas.find(k => k.chaveTemp === chave);
      if (!j) {
        j = novaJanela();
        if (!j) return null;
        j.chaveTemp = chave;
        const sub = j.win.querySelector('.os-win-title small');
        if (sub) sub.textContent = 'Consulta';
      }
      if (j.consultando) { await focar(j); return j; }
      const pedido = j.consultando = {};
      const nela = fn => { if (janelas.includes(j) && (j.consultando === pedido || j.consulta === pedido)) naJanela(j, fn); };
      nela(() => { if (!S.consulta) S.aba = 'geral'; S.consulta = { pid, nome, rotulo, em: S.consulta?.em || '', erro: '', carregando: true }; render(); });
      focar(j);
      try {
        const [, f] = await Promise.all([garantirRegras(), FG.nuvem.lerParaConsulta(pid)]);
        nela(() => {
          const x = criarMotor(validarJson(f.dados));
          S.rec = { id: 'temporaria', nome: x.M.state.name || nome || 'Ficha', temporaria: true, rotulo: rotulo || 'só leitura', data: x.M.state };
          S.atual = null; S.M = x.M; S.D = x.D; S.drawer = null; S.criando = null; S.prev = {};
          Object.assign(S.consulta, { em: f.em, carregando: false });
          render();
        });
        j.consulta = pedido;
        f.imagens((tem, fim) => nela(() => { FG.nuvem.porImagens(S.M.state, tem, fim); render(); }))
          .catch(e => console.warn('[Ficha] imagens da consulta', e));
      } catch (e) {
        console.error('[Ficha] consulta', e);
        nela(() => {
          Object.assign(S.consulta, { carregando: false, erro: S.M ? '' : (e?.message || String(e)) });
          if (S.M) toast('Não consegui atualizar esta ficha: ' + (e?.message || e));
          render();
        });
      } finally { if (j.consultando === pedido) j.consultando = null; }
      return j;
    };

    /* ---------------------------------------------------------------- outras janelas */
    // Traz a janela para a frente (a principal passa pelo openUtil, que também sincroniza a conta).
    async function focar(j) {
      if (!janelas.includes(j)) return;
      ativar(j);
      if (j.principal) await A.openUtil('ficha', null);
      else await WM.open(j.id);
    }
    function novaJanela() {
      if (janelas.length >= MAX_JANELAS) { toast(`Dá para deixar até ${MAX_JANELAS} fichas abertas ao mesmo tempo. Feche uma janela para abrir outra.`); return null; }
      if (!A.registrarJanela) { toast('Atualize a página para abrir fichas em outra janela.'); return null; }
      let n = 2;
      while (WM.get('ficha-' + n)) n++;
      const id = 'ficha-' + n;
      const el = document.createElement('section');
      el.className = 'os-win os-util os-ficha os-ficha-extra';
      el.dataset.win = id;
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'false');
      el.setAttribute('aria-labelledby', id + '-t');
      const guia = principal.win.querySelector('.os-ficha-guia')?.outerHTML || '';
      const ctl = principal.win.querySelector('.os-winctl')?.outerHTML || '';
      // O nome do personagem é o título da janela (no celular, só ele aparece).
      el.innerHTML = `<div class="os-titlebar" data-drag><span class="os-win-seal" aria-hidden="true"></span><div class="os-win-title"><b id="${id}-t">Ficha</b><small>Minhas Fichas · outra janela</small></div>${guia}${ctl}</div><div class="os-win-body os-ficha-body"></div><div class="os-resize" data-resize aria-hidden="true"></div>`;
      principal.win.after(el);
      const j = { id, win: el, body: el.querySelector('.os-win-body'), subEl: el.querySelector('.os-win-title b'), layer: document.createElement('div'), estado: estadoNovo(), timer: null, principal: false, chaveTemp: null };
      j.layer.className = 'fg fg-layer';
      el.append(j.layer);
      janelas.push(j);
      ligar(j);
      A.registrarJanela(el, { app: 'minhaficha', label: () => { const e = estadoDe(j); return e?.M ? (e.M.state.name || 'Sem nome') + (e.rec?.temporaria ? ' (consulta)' : '') : 'Ficha'; }, onClose: () => fecharJanela(j) });
      comJanela(j, render);
      return j;
    }
    async function fecharJanela(j) {
      if (j.principal || !janelas.includes(j)) return;
      const e = estadoDe(j);
      // Diálogo aberto conta como "Cancelar"; mudança ainda na fila é gravada antes de fechar.
      if (e?.dialog) { const d = e.dialog; e.dialog = null; d.res(null); }
      if (j.timer) comJanela(j, salvarAgora);
      if (ativa === j) ativar(principal);
      janelas.splice(janelas.indexOf(j), 1);
      j.vigia?.disconnect();
      await WM.close(j.id);
      A.removerJanela?.(j.id);
    }
    // "Abrir ao lado": a ficha ganha uma janela só dela (ou a que já a mostra vem para a frente).
    FG.abrirEmJanela = async id => {
      await garantirDados();
      const ja = janelaCom(id);
      if (ja) return focar(ja);
      if (!S.lista.some(r => r.id === id)) return;
      const j = novaJanela();
      if (!j) return;
      comJanela(j, () => { abrir(id, true); render(); });
      await focar(j);
    };
    // Mostrar uma ficha deste aparelho (ex.: pela Mesa): a janela que já a tem vem para a frente;
    // se nenhuma tiver, ela abre na janela principal, como antes.
    FG.mostrar = async id => {
      await garantirDados();
      const ja = janelaCom(id);
      if (ja) return focar(ja);
      if (!S.lista.some(r => r.id === id)) return;
      comJanela(principal, () => { abrir(id, true); render(); });
      await focar(principal);
    };
    // Conflito com a conta: a ficha está sendo salva (ou tem gravação na fila) em alguma janela?
    FG.salvandoFicha = rec => janelas.some(j => { const e = estadoDe(j); return e?.rec === rec && (e.salvando || !!j.timer); });
    async function adicionarFicha(data, origem, opcoes = {}) {
      // Vindo de uma consulta, a lista deste aparelho pode não ter sido lida ainda.
      if (!S.dados) { const j = ativa; await garantirDados(); ativar(j); }
      const x = criarMotor(validarJson(data));
      const rec = { id: uid('ficha'), nome: x.M.state.name || 'Personagem sem nome', atualizadoEm: new Date().toISOString(), origem, data: JSON.parse(JSON.stringify(x.M.state)) };
      if (opcoes.nuvem) rec.nuvem = opcoes.nuvem;
      await dbPut(rec);
      S.lista.unshift(rec);
      if (opcoes.abrir !== false) await abrir(rec.id, true);
      return rec;
    }
    FG.adicionarFicha = adicionarFicha;
    async function substituirFicha(rec, data, motivo = 'Antes de substituir por JSON') {
      // Mudança na fila da janela que tem esta ficha entra na versão guardada (e não volta depois por cima).
      const jr = janelaCom(rec.id);
      if (jr?.timer) comJanela(jr, salvarAgora);
      await guardarVersao(rec, motivo);
      // Substituir não transforma ficha comum em ficha de teste, nem o contrário.
      data = { ...validarJson(data) };
      if (rec.data?.laboratorio) data.laboratorio = rec.data.laboratorio; else delete data.laboratorio;
      const x = criarMotor(data);
      rec.data = JSON.parse(JSON.stringify(x.M.state));
      // Conteúdo novo: data própria, para a conta saber que precisa receber esta ficha.
      rec.data.updatedAt = new Date().toISOString();
      rec.nome = x.M.state.name || rec.nome;
      rec.atualizadoEm = rec.data.updatedAt;
      await dbPut(rec);
      await abrir(rec.id, true);
      FG.nuvem?.aoSalvar?.(rec, motivo);
    }
    FG.substituirFicha = substituirFicha;

    /* ---------------------------------------------------------------- salvar */
    // Cada janela tem a sua fila de gravação: salvar uma ficha não atrasa nem apaga a de outra.
    function agendarSalvar(Mx) {
      const j = janelaDoMotor(Mx) || ativa;
      comJanela(j, () => {
        if (!S.M || !S.rec || S.rec.temporaria) return;
        S.salvando = true;
        histAnotar();
        marcarSalvo();
        clearTimeout(j.timer);
        j.timer = setTimeout(() => { j.timer = null; naJanela(j, salvarAgora); }, 500);
      });
    }
    FG.salvar = Mx => agendarSalvar(Mx && Mx.state ? Mx : null);
    async function salvarAgora() {
      const j = ativa;
      clearTimeout(j.timer); j.timer = null;
      if (!S.M || !S.rec || S.rec.temporaria) return;
      const rec = S.rec, M = S.M;
      if (M.state.roma) M.state.roma.fame = M.fameTotal();
      rec.data = JSON.parse(JSON.stringify(M.state));
      rec.data.updatedAt = new Date().toISOString();
      rec.nome = rec.data.name || rec.nome;
      rec.atualizadoEm = rec.data.updatedAt;
      try {
        await dbPut(rec);
        const e = estadoDe(j);
        if (e) { e.salvoEm = new Date(); e.salvando = !!j.timer; }
        const ultima = Number(store.get('guia_ficha_versao_' + rec.id, '0'));
        if (Date.now() - ultima > 15 * 60 * 1000) { store.set('guia_ficha_versao_' + rec.id, String(Date.now())); guardarVersao(rec, 'Automática'); }
        FG.nuvem?.aoSalvar?.(rec);
        try { FG.party?.aoSalvar?.(rec, M); } catch (e) { console.warn('[Ficha] party', e); }
        FG.vitrine?.aoSalvar?.(rec, M);
      } catch (err) {
        const e = estadoDe(j);
        if (e) e.salvando = false;
        toast('Não consegui salvar a ficha neste aparelho: ' + (err?.message || err));
      }
      naJanela(j, marcarSalvo);
    }
    /* ---------------------------------------------------------------- desfazer (30/12/2026)
       Cada janela guarda as últimas 40 mudanças da ficha aberta, só na memória. Uma rajada de toques ou de
       letras vira um passo só. As rolagens não voltam: a ficha desfaz, o dado rolado continua rolado. */
    const HIST_MAX = 40, HIST_FORA = new Set(['lastRoll', 'updatedAt']);
    const copia = v => Array.isArray(v) ? v.map(copia) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copia(x)])) : v;
    function igual(a, b, raiz) {
      if (a === b) return true;
      if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return a !== a && b !== b;
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!(raiz && HIST_FORA.has(k)) && !igual(a[k], b[k])) return false;
      return true;
    }
    function histInicio() { clearTimeout(ativa.histT); ativa.histT = null; ativa.hist = S.M && S.atual ? { id: S.atual, base: copia(S.M.state), voltar: [], refazer: [], campo: '', em: 0 } : null; }
    function histGravar() {
      const j = ativa;
      clearTimeout(j.histT); j.histT = null;
      if (!S.M || !S.atual || S.rec?.temporaria || !S.M.state.isCreated) return;
      const h = j.hist;
      if (!h || h.id !== S.atual) return histInicio();
      if (igual(h.base, S.M.state, true)) return;
      const f = document.activeElement, campo = ehTexto(f) && j.win.contains(f) ? f.dataset.path || f.dataset.a || '' : '';
      // Texto seguido no mesmo campo continua o passo anterior.
      if (!(campo && campo === h.campo && Date.now() - h.em < 4000 && h.voltar.length)) { h.voltar.push(h.base); if (h.voltar.length > HIST_MAX) h.voltar.shift(); }
      h.base = copia(S.M.state); h.refazer = []; h.campo = campo; h.em = Date.now();
      marcarHist();
    }
    function histAnotar() {
      const j = ativa;
      clearTimeout(j.histT);
      j.histT = setTimeout(() => naJanela(j, histGravar), 300);
    }
    const ehTexto = el => !!el?.matches?.('textarea,input:not([type]),input[type="text"],input[type="number"],input[type="search"],input[type="url"],[contenteditable="true"]');
    function marcarHist() {
      const h = ativa.hist;
      for (const [a, l] of [['desfazer', h?.voltar], ['refazer', h?.refazer]]) for (const b of body.querySelectorAll(`[data-a="${a}"]`)) b.disabled = !l?.length;
    }
    function descreverMudanca(de, para) {
      const l = [['level', 'nível'], ['currentHp', 'vida'], ['currentEnergy', 'energia'], ['currentSanity', 'sanidade']]
        .filter(([k]) => de[k] !== para[k]).map(([k, n]) => `${n} ${de[k]} → ${para[k]}`);
      return l.length ? ': ' + l.join(', ') : '';
    }
    function histAndar(refazer) {
      histGravar();   // mudança que ainda estava esperando entra primeiro
      const h = ativa.hist, de = refazer ? h?.refazer : h?.voltar, para = refazer ? h?.voltar : h?.refazer;
      if (!de?.length) { toast(refazer ? 'Nada para refazer.' : 'Nada para desfazer nesta ficha.'); return; }
      const alvo = de.pop(), antes = h.base, rolagem = copia(S.M.state.lastRoll);
      para.push(antes);
      const x = criarMotor({ ...copia(alvo), lastRoll: rolagem });
      if (rolagem?._pt && x.M.state.lastRoll) x.M.state.lastRoll._pt = rolagem._pt;
      S.M = x.M; S.D = x.D; S.drawer = null; S.menu = false;
      h.base = copia(S.M.state); h.campo = '';
      agendarSalvar(); render();
      clearTimeout(ativa.histT); ativa.histT = null;   // desfazer não é uma mudança nova
      ativa.win.tabIndex = -1; ativa.win.focus({ preventScroll: true });
      toast((refazer ? 'Refeito' : 'Desfeito') + descreverMudanca(antes, h.base) + '.');
    }
    FG.acoes.desfazer = () => histAndar(false);
    FG.acoes.refazer = () => histAndar(true);
    // Ctrl+Z: com texto recém-digitado no campo, quem desfaz é o próprio campo; senão, a ficha.
    document.addEventListener('focusin', e => { if (ehTexto(e.target)) e.target._antes = e.target.isContentEditable ? e.target.textContent : e.target.value; });
    document.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return;
      const t = e.key.toLowerCase(), refazer = t === 'y' || (t === 'z' && e.shiftKey);
      if (t !== 'z' && t !== 'y') return;
      const j = janelas.find(k => k.win.contains(e.target));
      if (!j) return;
      comJanela(j, () => {
        if (!S.M?.state?.isCreated || S.rec?.temporaria || S.criando || S.dialog) return;
        const el = e.target;
        if (ehTexto(el) && (refazer || (el.isContentEditable ? el.textContent : el.value) !== el._antes)) return;
        e.preventDefault();
        histAndar(refazer);
      });
    });

    function marcarSalvo() {
      const el = $('.fg-save', body);
      if (!el) return;
      // Com a conta ativa, o selo mostra o estado da sincronização (nuvem.js); sem ela, o do navegador.
      const n = FG.nuvem?.rotulo?.(S.rec, S.salvando);
      for (const c of ['is-saving', 'is-ok', 'is-warn', 'is-bad', 'is-local']) el.classList.toggle(c, n ? n.classe === c : c === 'is-saving' && S.salvando);
      // "Navegador" confundia: para o jogador, o que importa é se a ficha está só aqui ou na conta.
      el.lastElementChild.textContent = n ? n.texto : S.salvando ? 'Salvando…' : 'Salva neste aparelho';
      el.title = n?.dica || (window.PRINCIPIA?.online?.ativo ? 'A ficha está salva só neste aparelho. Entre com o Discord para salvar na conta e abrir em qualquer lugar.' : 'A ficha está salva neste aparelho. Exporte o JSON para ter uma cópia.');
    }
    FG.marcarSalvo = marcarSalvo;
    window.addEventListener('beforeunload', () => { for (const j of [...janelas]) comJanela(j, () => { if (S.salvando || j.timer) salvarAgora(); }); });

    /* ---------------------------------------------------------------- desenho */
    // Redesenho agrupado por quadro, de cada janela que pediu.
    const filaRender = new Set();
    let renderFila = false;
    function agendarRender(Mx) {
      filaRender.add(janelaDoMotor(Mx) || ativa);
      if (renderFila) return;
      renderFila = true;
      const run = () => {
        if (!renderFila) return;
        renderFila = false;
        const js = [...filaRender];
        filaRender.clear();
        for (const j of js) naJanela(j, render);
      };
      requestAnimationFrame(run);
      setTimeout(run, 60);
    }
    FG.render = Mx => agendarRender(Mx && Mx.state ? Mx : null);

    function aplicarAcento() {
      const a = acentoDe(S.M?.state);
      // Tema da ficha (fundo, destaque, metal e ambiente): principia/ficha/tema.js.
      // Na consulta, sem partículas: as cores do dono ficam, a janela abre mais leve e fica mais fácil de ler.
      if (window.FichaTema) { const s = S.M?.state; FichaTema.aplicar(win, S.consulta && s ? { ...s, appearance: { ...s.appearance, guiaTema: { ...s.appearance?.guiaTema, ambiente: 'nenhum' } } } : s, a); return; }
      /* Vermelho da Legião = padrão: sai do estilo inline e segue a cor do tema do Guia (ficha.css + principia-tema.js). */
      if (a.id === 'legio') { win.style.removeProperty('--fg-accent'); win.style.removeProperty('--fg-accent-ink'); return; }
      const dia = document.documentElement.dataset.theme === 'light';
      win.style.setProperty('--fg-accent', dia ? a.dia : a.c);
      win.style.setProperty('--fg-accent-ink', a.ink);
    }

    // Barra da consulta: de quem é a ficha, quando foi salva e só o que serve para olhar.
    function topoConsulta() {
      const c = S.consulta;
      const em = c.em ? new Date(c.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      return `<div class="fg-top fg-top--consulta">
        <div class="fg-consulta-id"><b>Só leitura · nada é salvo</b><small>${esc([c.rotulo ? 'Ficha ' + c.rotulo : '', em ? 'salva em ' + em : ''].filter(Boolean).join(' · '))}</small></div>
        <span class="fg-spacer"></span>
        <button class="fg-btn fg-btn--sm" type="button" data-a="consulta-atualizar"${c.carregando ? ' disabled' : ''}>${c.carregando ? 'Carregando…' : 'Atualizar'}</button>
        ${S.M ? `<div class="fg-menu">
          <button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="menu" aria-label="Mais opções" aria-expanded="${S.menu}">${ICO.more}</button>
          <div class="fg-menu-list" role="menu"${S.menu ? '' : ' hidden'}>
            <button class="fg-btn" type="button" role="menuitem" data-a="exportar">Exportar JSON</button>
            <button class="fg-btn" type="button" role="menuitem" data-a="cartao">Cartão para compartilhar</button>
            <button class="fg-btn" type="button" role="menuitem" data-a="aparencia">Tema da ficha</button>
            ${FG.labMenu?.() || ''}
            <button class="fg-btn" type="button" role="menuitem" data-a="janelas">Outra janela</button>
            <button class="fg-btn" type="button" role="menuitem" data-a="guia-ao-lado">Abrir o Guia ao lado</button>
          </div>
        </div>` : ''}
      </div>`;
    }
    function topo() {
      if (S.consulta) return topoConsulta();
      const opts = lista().map(r => `<option value="${esc(r.id)}"${r.id === S.atual ? ' selected' : ''}>${esc(r.nome)}${r.id !== S.atual && janelaCom(r.id) ? ' · em outra janela' : ''}</option>`).join('');
      const nuvem = !!FG.nuvem?.ativa?.();
      return `<div class="fg-top">
        ${lista().length || S.rec?.temporaria ? `<select class="fg-in" data-a="trocar" aria-label="Personagem">${S.criando?.nova ? '<option selected>Nova ficha (em criação)</option>' : ''}${S.rec?.temporaria ? `<option selected>${esc(S.rec.nome)} (${esc(S.rec.rotulo)})</option>` : ''}${opts}</select>` : '<b class="fg-anton" style="font-size:20px">Minhas Fichas</b>'}
        <button class="fg-btn fg-btn--sm" type="button" data-a="nova">${ICO.plus}Nova</button>
        <button class="fg-btn fg-btn--sm" type="button" data-a="importar">Importar JSON</button>
        ${lista().length ? `<button class="fg-btn fg-btn--sm" type="button" data-a="janelas" title="Abrir outra ficha numa janela separada, para ver as duas ao mesmo tempo">${ICO.janelas}Outra janela</button>` : ''}
        <span class="fg-spacer"></span>
        ${S.rec?.temporaria ? `<span class="fg-chip" title="Mudanças nesta ficha não são salvas">Só leitura · nada é salvo</span><button class="fg-btn fg-btn--sm" type="button" data-a="sair-temporaria">${ativa.principal ? 'Sair' : 'Fechar'}</button>` : ''}
        ${S.M && S.rec && !S.criando && !S.rec.temporaria ? (nuvem
          ? `<button class="fg-save fg-save--btn" type="button" data-a="nuvem" role="status"><i></i><span>Salva neste aparelho</span></button>`
          : `<span class="fg-save" role="status"><i></i><span>Salva neste aparelho</span></span>`) : ''}
        <div class="fg-menu">
          <button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="menu" aria-label="Mais opções" aria-expanded="${S.menu}">${ICO.more}</button>
          <div class="fg-menu-list" role="menu"${S.menu ? '' : ' hidden'}>
            ${nuvem ? `<button class="fg-btn" type="button" role="menuitem" data-a="nuvem">Ficha na conta${FG.nuvem.faltando?.() ? ` (${FG.nuvem.faltando()} para baixar)` : ''}</button>` : ''}
            ${S.M ? `<button class="fg-btn" type="button" role="menuitem" data-a="exportar">Exportar JSON</button><button class="fg-btn" type="button" role="menuitem" data-a="cartao">Cartão para compartilhar</button>
            <button class="fg-btn" type="button" role="menuitem" data-a="versoes">Versões salvas</button>
            <button class="fg-btn" type="button" role="menuitem" data-a="aparencia">Tema da ficha</button>` : ''}
            ${S.criando ? '' : FG.labMenu?.() || ''}
            ${S.oficial.length ? `<button class="fg-btn" type="button" role="menuitem" data-a="oficial">Trazer da ficha antiga (${S.oficial.length})</button>` : ''}
            <button class="fg-btn" type="button" role="menuitem" data-a="guia-ao-lado">Abrir o Guia ao lado</button>
            ${S.M ? `<button class="fg-btn fg-btn--danger" type="button" role="menuitem" data-a="excluir">Excluir esta ficha</button>` : ''}
          </div>
        </div>
      </div>`;
    }

    function boasVindas() {
      return `<div class="fg-welcome">
        <span class="fg-seal" aria-hidden="true"></span>
        <h2>Sua ficha no Guia</h2>
        <p>Crie um personagem do zero, importe um JSON de ficha ou traga as fichas da ficha antiga que ficaram neste navegador.</p>
        <div class="fg-actions" style="justify-content:center">
          <button class="fg-btn fg-btn--pri" type="button" data-a="nova">${ICO.plus}Criar personagem</button>
          <button class="fg-btn" type="button" data-a="importar">Importar JSON</button>
          ${S.oficial.length ? `<button class="fg-btn" type="button" data-a="oficial">Trazer da ficha antiga (${S.oficial.length})</button>` : ''}
        </div>
        <p class="fg-muted" style="font-size:12.5px">${FG.nuvem?.ativa?.() ? 'Com a conta do Discord, a ficha fica salva na sua conta e abre em qualquer aparelho. Exportar o JSON continua sendo uma cópia de segurança extra.' : 'A ficha fica salva neste navegador, com cópias automáticas das últimas versões. Exportar o JSON continua sendo a cópia de segurança fora dele.'}</p>
      </div>`;
    }

    // Ficha só neste navegador, com a conta ativa: um aviso por ficha (some em "Agora não").
    function avisoConta() {
      if (S.rec?.data?.laboratorio) return FG.labAviso?.() || '';
      if (!FG.nuvem?.ativa?.() || !S.rec || S.rec.temporaria || FG.nuvem.ligada(S.rec) || store.get('guia_ficha_aviso_conta_' + S.rec.id) === '1') return '';
      return `<div class="fg-aviso-conta" role="note"><span><b>${esc(S.rec.nome)}</b> ainda não está salva na sua conta: por enquanto, só existe neste aparelho. Salve na conta para abrir a ficha em qualquer lugar e para a fama aparecer na Tabula Famae.</span>
        <span class="fg-aviso-conta-acoes"><button class="fg-btn fg-btn--sm fg-btn--pri" type="button" data-a="nuvem">Salvar na conta</button><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="aviso-conta-fechar">Agora não</button></span></div>`;
    }

    function capa() {
      const M = S.M, s = M.state, g = M.god();
      const h = s.history || {};
      const mortal = M.isMortal();
      const tipo = s.lineage?.type || 'normal';
      const sub = M.secondaryGod();
      const kicker = mortal ? 'Mortal da Névoa'
        : tipo === 'direct' && sub ? `Legado direto · ${g.name} e ${sub.name}`
        : tipo === 'compound' && sub ? `Legado composto · ${g.name} e ${sub.name}`
        : `Prole de ${g?.name || '—'} · ${M.isTriumvir(s.godId) ? 'Triúnviros' : (g?.group || '')}`;
      const banner = h.bannerUrl
        ? `<img class="fg-hero-img" src="${FG.src(h.bannerUrl)}" alt="" style="${FG.estiloCapa ? FG.estiloCapa(h) : `object-position:${num(h.bannerPositionX ?? 50)}% ${num(h.bannerPositionY ?? 50)}%`}">`
        : `<img class="fg-hero-img is-art" src="${arteDe(s.godId)}" alt="">`;
      const retrato = h.portraitUrl ? `<img src="${FG.src(h.portraitUrl)}" alt="Retrato de ${esc(s.name)}">` : `<span class="fg-ini" aria-hidden="true">${esc(M.initials(s.name || '?'))}</span>`;
      const fama = M.fameTotal();
      const banda = M.fameBand();
      const rank = (S.D.roma?.legionRanks || []).find(r => r.id === s.roma?.legionRank);
      const ars = (S.D.roma?.arsRanks || []).find(r => r.id && r.id === s.roma?.arsRank);
      // "Outro / acima disso" é só a opção da lista: o cargo de verdade é o que foi escrito em "Outro cargo".
      const cargoProprio = (rank?.id === 'outro' || s.roma?.religioRank === 'outro') ? String(s.roma?.customRank || '').trim() : '';
      // Nível muda o tempo todo no servidor: fica à mão, com − / + e campo para digitar.
      const nivel = S.consulta ? `<span class="fg-chip">Nível ${s.level}</span>` : `<span class="fg-nivel" role="group" aria-label="Nível do personagem">
          <button type="button" data-a="nivel" data-d="-1" aria-label="Diminuir nível">−</button>
          <label>Nível <input type="number" inputmode="numeric" min="1" max="100" step="1" data-a="nivel-campo" value="${s.level}" aria-label="Nível"></label>
          <button type="button" data-a="nivel" data-d="1" aria-label="Aumentar nível">+</button>
        </span>`;
      const chips = [
        nivel,
        `<span class="fg-chip">BP ${sinal(M.bp())}</span>`,
        s.roma?.rebentoApproved ? '<span class="fg-chip fg-chip--gold">Rebento de Roma</span>' : '',
        banda?.name && fama ? `<span class="fg-chip">${esc(banda.name)} · ${sinal(fama)} fama</span>` : '',
        rank?.id && rank.id !== 'outro' ? `<span class="fg-chip">${esc(rank.name)}</span>` : '',
        ars ? `<span class="fg-chip">${esc(ars.name)} · Ars Magna</span>` : '',
        cargoProprio ? `<span class="fg-chip">${esc(cargoProprio)}</span>` : '',
        s.roma?.cohort ? `<span class="fg-chip">${esc(s.roma.cohort)}</span>` : '',
        s.player ? `<span class="fg-chip">Jogador(a): ${esc(s.player)}</span>` : '',
        // Estrangeiro com kit romano: o progenitor de verdade aparece na capa.
        s.divineParentName && !M.isMortal() ? `<span class="fg-chip" title="Usa o kit de ${esc(M.godById(s.godId)?.name || '')}">Progenitor: ${esc(s.divineParentName)}</span>` : ''
      ].join('');
      // Como um perfil do Discord: a capa inteira em cima, o retrato metade sobre ela e o resto da identidade abaixo.
      return `<header class="fg-hero">
        <div class="fg-capa">
          ${banner}
          ${S.rec?.temporaria ? '' : `<div class="fg-hero-tools"><button class="fg-btn fg-btn--sm" type="button" data-a="aparencia">${ICO_TEMA}Tema</button><button class="fg-btn fg-btn--sm" type="button" data-a="imagens">${ICO.edit}Capa e retrato</button></div>`}
        </div>
        <div class="fg-hero-in">
          <div class="fg-portrait">${S.rec?.temporaria ? retrato : `<label class="fg-portrait-troca" title="${h.portraitUrl ? 'Trocar o retrato' : 'Pôr um retrato'}">${retrato}<span class="fg-portrait-cam" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span><span class="fg-vh">${h.portraitUrl ? 'Trocar o retrato' : 'Pôr um retrato'}</span><input type="file" accept="image/*,.heic,.heif" data-a="img-historia" data-campo="portraitUrl" hidden></label>`}${S.consulta ? `<span class="fg-lvl" aria-hidden="true">${s.level}</span>` : `<button class="fg-lvl" type="button" data-a="nivel-foco" title="Mudar o nível" aria-label="Nível ${s.level}: mudar">${s.level}</button>`}</div>
          <div class="fg-id">
            <span class="fg-kicker">${esc(kicker)}</span>
            <h1 class="fg-name">${esc(s.name || 'Sem nome')}</h1>
            ${h.tagline ? `<p class="fg-tagline">${esc(h.tagline)}</p>` : ''}
            <div class="fg-chips">${chips}</div>
          </div>
        </div>
      </header>`;
    }

    function stat(kind, rotulo, icone, valor, max, nota, notaCls, barra, ajuste) {
      const fx = S.fx[kind] || '';
      return `<div class="fg-stat ${fx}${ajuste ? '' : ' fg-stat--so'}" data-stat="${kind}"${ajuste && ['hp', 'en', 'san'].includes(kind) ? ' data-a="stat-toque"' : ''}>
        <div class="fg-stat-top"><span class="fg-label" style="display:inline-flex;align-items:center;gap:6px">${icone}${esc(rotulo)}</span>${ajuste && !['hp','en','san'].includes(kind) ? '<span class="fg-label" aria-hidden="true" style="opacity:.6">±</span>' : ''}</div>
        <div class="fg-stat-num"><b>${valor}</b>${max != null ? `<small>/ ${max}</small>` : ''}</div>
        ${barra || ''}
        ${nota ? `<span class="fg-stat-note ${notaCls || ''}" title="${esc(nota)}">${esc(nota)}</span>` : ''}
        ${ajuste || ''}
      </div>`;
    }
    const ajusteBtns = alvo => S.consulta ? '' : `<div class="fg-stat-editor">
      <input type="text" inputmode="text" enterkeyhint="done" data-a="ajuste-campo" data-tecla data-alvo="${alvo}" placeholder="−7 / +3" aria-label="Variação de ${({hp:'vida',en:'energia',san:'sanidade'})[alvo]}">
      <button type="button" class="fg-edit-stat" data-a="aplicar-recurso" aria-label="Aplicar ajuste">✓</button>
    </div>`;
    // Celular: recolhido, o painel mostra os números compactos (sem os campos de ajuste).
    const celularFicha = () => matchMedia('(max-width: 759px)').matches;
    function hud() {
      const M = S.M, s = M.state;
      const hpM = M.hpMax(), enM = M.energyMax();
      const pct = (v, m) => (m > 0 ? clamp(Math.round(v / m * 100), 0, 100) : 0) + '%';
      const morte = s.currentHp === 0 ? (s.death?.dead ? 'Morto' : s.death?.stable ? 'Estável em 0 HP' : 'Em 0 HP · testes contra a morte') : '';
      const eb = M.energyBand(), sb = M.sanityBand();
      const prevHp = S.prev.hp ?? s.currentHp;
      const partes = [
        stat('hp', 'Vida', ICO.heart, s.currentHp, hpM, morte || (s.exhaustion >= 5 ? 'Exaustão 5: HP máximo pela metade' : ''), morte ? 'is-bad' : '',
          `<div class="fg-bar"><i class="is-ghost" style="width:${pct(prevHp, hpM)}"></i><i style="width:${pct(s.currentHp, hpM)}"></i></div>`, ajusteBtns('hp')),
        stat('en', 'Energia', ICO.bolt, enM > 0 ? s.currentEnergy : '—', enM > 0 ? enM : null, eb?.name, /inconsciente/i.test(eb?.name || '') ? 'is-bad' : /desgast|exaust/i.test(eb?.name || '') ? 'is-warn' : '',
          enM > 0 ? `<div class="fg-bar fg-bar--en"><i style="width:${pct(s.currentEnergy, enM)}"></i></div>` : '', enM > 0 ? ajusteBtns('en') : ''),
        stat('san', 'Sanidade', ICO.eye, s.currentSanity, 100, sb?.name, /estável/i.test(sb?.name || '') ? 'is-ok' : /beira|perdido|louc/i.test(sb?.name || '') ? 'is-bad' : 'is-warn',
          `<div class="fg-bar fg-bar--san"><i style="width:${pct(s.currentSanity, 100)}"></i></div>`, ajusteBtns('san'))
      ];
      for (const r of M.hudResources()) {
        const max = M.resourceMaxFor(r), v = M.resourceValue(r), key = M.resourceKey(r);
        const pips = max > 0 && max <= 16 ? `<div class="fg-pips" aria-label="${v} de ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</div>` : `<div class="fg-bar fg-bar--en"><i style="width:${pct(v, max)}"></i></div>`;
        partes.push(stat('rec-' + key, r.name, '', v, max, r.reset?.text ? 'Zera: ' + r.reset.text : '', '', pips,
          S.consulta ? '' : `<div class="fg-stat-adj"><button type="button" data-a="recurso" data-key="${esc(key)}" data-d="-1" aria-label="Menos 1 de ${esc(r.name)}">−1</button><button type="button" data-a="recurso" data-key="${esc(key)}" data-d="1" aria-label="Mais 1 de ${esc(r.name)}">+1</button></div>`));
      }
      partes.push(stat('def', 'Defesa', ICO.shield, sinal(M.defenseBonus()), null, `RD ${M.damageReduction()}${M.physicalReduction() ? ` (físico ${M.damageReduction() + M.physicalReduction()})` : ''} · rolar 1d20 ${sinal(M.defenseBonus())}`, '', ''));
      partes.push(stat('dt', M.hasSheetCasting() ? 'DT' : 'Iniciativa', ICO.target, M.hasSheetCasting() ? M.castDT() : sinal(M.initiativeBonus()), null,
        M.hasSheetCasting() ? `Conjuração 1d20 ${sinal(M.castAttack())}${M.fortuneSuffix()}` : 'Sem conjuração', '', ''));
      // Consulta: todos os recursos sempre à vista, sem botões de ajuste.
      if (S.consulta) return `<div class="fg-hud is-open" aria-label="Recursos da ficha">${partes.join('')}</div>`;
      return `<div class="fg-hud${S.hudAberto ? ' is-open' : ''}" aria-label="Recursos da ficha"><div class="fg-hud-topo">${S.rec?.temporaria ? '' : `<span class="fg-hist"><button type="button" class="fg-btn fg-btn--sm fg-btn--icon" data-a="desfazer" title="Desfazer a última mudança (Ctrl+Z)" aria-label="Desfazer a última mudança"${ativa.hist?.voltar.length ? '' : ' disabled'}>${ICO.voltar}</button><button type="button" class="fg-btn fg-btn--sm fg-btn--icon" data-a="refazer" title="Refazer (Ctrl+Y)" aria-label="Refazer"${ativa.hist?.refazer.length ? '' : ' disabled'}>${ICO.refazer}</button></span>`}<button type="button" class="fg-btn fg-btn--sm fg-descansar" data-a="descansar" title="Descanso curto ou longo" aria-label="Descansar">${ICO_LUA}<span>Descansar</span></button><button type="button" class="fg-btn fg-btn--sm fg-hud-toggle" data-a="hud-alternar" aria-expanded="${S.hudAberto}">${S.hudAberto ? '▴ Recolher recursos' : celularFicha() ? '▾ Ajustar<span> recursos</span>' : '▾ Mostrar recursos'}</button></div>${S.hudAberto || celularFicha() ? partes.join('') : ''}</div>`;
    }
    const ICO_TEMA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.8-1.9 0-.5-.2-.9-.5-1.3-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-7.8-9-7.8z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7.3" r="1.2"/><circle cx="15" cy="7.8" r="1.2"/></svg>';
    const ICO_LUA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:15px;height:15px"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';

    /* Descanso com um toque: mostra o que cada descanso devolve (regras do motor, valores do Core)
       e aplica. Antes, guarda uma versão da ficha ("Antes do descanso") para dar para voltar. */
    function previaDescanso(M) {
      const s = M.state;
      const hpM = M.hpMax(), enM = M.energyMax();
      const r = S.D.system?.rests || {};
      const hpC = Number(r.short?.hp ?? 25), enC = Number(r.short?.energy ?? 150);
      const set = M.effectiveAbilitySet();
      const todas = [...(set?.passives || []), ...(set?.actives || [])];
      const usadas = todas.filter(a => (Number(s.abilityUses?.[M.abilityUsageKey(a)]) || 0) > 0);
      const curtas = usadas.filter(a => M.abilityUsageRule(a)?.period === 'descanso curto');
      const altos = s.magic?.enabled ? Object.values(s.magic.highCircleUsed || {}).reduce((t, n) => t + (Number(n) || 0), 0) : 0;
      const ganho = (atual, max, mais) => Math.max(0, Math.min(max, atual + mais) - atual);
      const lista = (itens) => itens.filter(Boolean).map(x => `<li>${x}</li>`).join('') || '<li>Nada a recuperar agora.</li>';
      const nomes = l => l.slice(0, 4).map(a => esc(a.name)).join(', ') + (l.length > 4 ? ` e mais ${l.length - 4}` : '');
      // Bênção de Rebento com uso por descanso (ou por rodada) também volta.
      const bencao = FG.bencao?.daFicha?.(M);
      const bencaoVolta = bencao?.usage && ['rest', 'round'].includes(bencao.usage.reset) && (Number(s.rebentoBlessingUses?.[bencao.id]) || 0) > 0 ? `Bênção de volta: ${esc(bencao.name)}` : '';
      return {
        curto: lista([
          `<b>+${ganho(s.currentHp, hpM, hpC)} HP</b> <small>(${s.currentHp} → ${Math.min(hpM, s.currentHp + hpC)} de ${hpM})</small>`,
          enM > 0 ? `<b>+${ganho(s.currentEnergy, enM, enC)} Energia</b> <small>(${s.currentEnergy} → ${Math.min(enM, s.currentEnergy + enC)} de ${enM})</small>` : '',
          curtas.length ? `Usos de volta: ${nomes(curtas)}` : '',
          bencaoVolta
        ]),
        longo: lista([
          `<b>HP completo</b> <small>(${s.currentHp} → ${hpM})</small>`,
          enM > 0 ? `<b>Energia completa</b> <small>(${s.currentEnergy} → ${enM})</small>` : '',
          usadas.length ? `Todos os usos de volta: ${nomes(usadas)}` : 'Todos os usos limitados de volta',
          altos ? `Círculos altos liberados (${altos} uso${altos === 1 ? '' : 's'})` : '',
          bencaoVolta
        ])
      };
    }
    FG.acoes.descansar = async () => {
      const M = S.M;
      if (!M || !S.rec || S.rec.temporaria) return;
      const s = M.state;
      if (s.death?.dead) { toast('Personagem morto não pode descansar.'); return; }
      if (s.currentHp === 0) { toast('Em 0 HP, estabilize e recupere 1 HP antes de descansar.'); return; }
      const p = previaDescanso(M);
      const v = await FG.dialogo({
        titulo: 'Descansar',
        html: `<div class="fg-descanso">
          <div class="fg-descanso-op"><b>Descanso curto</b><small>1 hora, no mínimo</small><ul>${p.curto}</ul></div>
          <div class="fg-descanso-op"><b>Descanso longo</b><small>8 horas, no mínimo; recomeça se for interrompido</small><ul>${p.longo}</ul></div>
          <p class="fg-muted" style="font-size:12px;margin:0">A ficha guarda uma versão antes, em “Versões salvas”, caso precise voltar.</p>
        </div>`,
        botoes: [{ texto: 'Cancelar', v: null }, { texto: 'Descanso curto', v: 'curto' }, { texto: 'Descanso longo', v: 'longo', pri: true }]
      });
      if (!v || S.M !== M) return;
      await guardarVersao(S.rec, 'Antes do descanso ' + v);
      if (v === 'curto') M.shortRest(); else M.longRest();
      if (window.FichaBonus?.ativo(M.state) && FichaBonus.recarregar(M.state, v)) { FG.salvar(); FG.render(); }
      if (FG.bencao?.recarregar?.(M, 'descanso')) { FG.salvar(); FG.render(); }
    };

    function abas() {
      const M = S.M, s = M.state;
      const set = M.effectiveAbilitySet();
      const cont = {
        poderes: (set?.passives?.length || 0) + (set?.actives?.length || 0),
        arsenal: (s.weapons?.length || 0) + (s.inventory?.items?.length || 0) + (s.armor?.equipped ? 1 : 0) + (s.shield?.equipped ? 1 : 0),
        magia: s.magic?.enabled ? (s.magic.spells || []).length : 0,
        companheiros: (s.familiars?.entries || []).length + (Array.isArray(s.automatons) ? s.automatons.length : 0),
        // Na Visão geral, o número avisa o que ainda dá para gastar (pontos de atributo e talentos padrão).
        geral: Math.max(0, M.remainingLevelPoints() || 0) + Math.max(0, (M.talentSlotsEarned() || 0) - (M.standardTalentsUsed() || 0))
      };
      return `<nav class="fg-tabs" role="tablist" aria-label="Partes da ficha">${ABAS.map(([k, n]) => {
        if (k === 'magia' && !s.magic?.enabled && !M.isMortal()) return `<button class="fg-tab" type="button" role="tab" aria-selected="${S.aba === k}" data-a="aba" data-aba="${k}">${ICO.lock}${n}</button>`;
        return `<button class="fg-tab" type="button" role="tab" aria-selected="${S.aba === k}" data-a="aba" data-aba="${k}">${n}${cont[k] ? ` <small>${cont[k]}</small>` : ''}</button>`;
      }).join('')}</nav>`;
    }

    function ctx() { return { M: S.M, s: S.M?.state ?? null, D: S.D, S, FG, esc, ICO, sinal, num, clamp, uid, attrsLista }; }
    FG.ctx = ctx;

    function render() {
      aplicarAcento();
      // Desenhar preenche valores padrão vazios na ficha: isso não conta como mudança para o desfazer.
      const limpa = ativa.hist?.id === S.atual && S.M && igual(ativa.hist.base, S.M.state, true);
      const rolagem = body.scrollTop;
      let html = topo();
      if (S.consulta && !S.M) html += S.consulta.erro
        ? `<div class="fg-welcome"><h2>A ficha não abriu</h2><p>${esc(S.consulta.erro)}</p><button class="fg-btn fg-btn--pri" type="button" data-a="consulta-atualizar">Tentar de novo</button></div>`
        : `<div class="fg-loading" role="status"><span class="fg-spin" aria-hidden="true"></span>Abrindo a ficha de ${esc(S.consulta.nome || 'personagem')}…</div>`;
      else if (S.carregando && !S.dados && !S.M) html += '<div class="fg-loading"><span class="fg-spin" aria-hidden="true"></span>Carregando as regras do Core…</div>';
      else if (S.erroDados && !S.M) html += `<div class="fg-welcome"><h2>Sem regras</h2><p>Não consegui carregar o Duodécima Core: ${esc(S.erroDados)}</p><button class="fg-btn fg-btn--pri" type="button" data-a="recarregar">Tentar de novo</button></div>`;
      else if (S.criando && FG.abas.criacao) html += FG.abas.criacao.render(ctx());
      else if (!S.M) html += boasVindas();
      else if (!S.M.state.isCreated && FG.abas.criacao) { S.criando = S.criando || { passo: 0 }; html += FG.abas.criacao.render(ctx()); }
      else {
        const aba = FG.abas[S.aba] ? S.aba : 'geral';
        let conteudo = '';
        try { conteudo = FG.abas[aba] ? FG.abas[aba].render(ctx()) : ''; }
        catch (e) { console.error('[Ficha] erro ao desenhar a aba', aba, e); conteudo = `<div class="fg-note fg-note--warn">Esta parte da ficha não abriu: ${esc(e?.message || e)}. Os dados continuam salvos.</div>`; }
        html += `${avisoConta()}${capa()}${hud()}${abas()}<div class="fg-pane" role="tabpanel">${conteudo}</div>`;
      }
      body.innerHTML = `<div class="fg${S.consulta ? ' fg-consulta' : ''}">${html}</div>`;
      layer.classList.toggle('fg-consulta', !!S.consulta);
      medirDock();
      body.scrollTop = rolagem;
      if (subEl) subEl.textContent = S.M ? (S.M.state.name || 'Sem nome') : S.consulta?.nome || 'Ficha da Duodécima';
      renderCamada();
      if (limpa) ativa.hist.base = copia(S.M.state);
      marcarSalvo();
      if (S.M) { S.prev.hp = S.M.state.currentHp; }
      if (Object.keys(S.fx).length) { const j = ativa; setTimeout(() => { const e = estadoDe(j); if (e) e.fx = {}; }, 900); }
    }
    FG.renderAgora = render;

    // A barra do topo e o painel de recursos mudam de altura (largura da janela, painel aberto no celular);
    // as abas ficam presas logo abaixo deles. Um vigia por janela.
    function medirDock(soMedir) {
      const raiz = body.firstElementChild;
      if (!raiz) return;
      const topo = raiz.querySelector('.fg-top'), hudEl = raiz.querySelector('.fg-hud');
      // No celular a barra do topo rola junto e só o painel fica preso (ver ficha.css).
      const a = topo && getComputedStyle(topo).position === 'sticky' ? topo.offsetHeight : 0;
      raiz.style.setProperty('--fg-top-h', a + 'px');
      raiz.style.setProperty('--fg-tabs-top', (a + (hudEl ? hudEl.offsetHeight : 0)) + 'px');
      const vigia = ativa.vigia;
      if (vigia && !soMedir) { vigia.disconnect(); [body, topo, hudEl].forEach(e => e && vigia.observe(e)); }
    }

    /* ---------------------------------------------------------------- gaveta e diálogo */
    function renderCamada() {
      let html = '';
      // Gaveta que continua aberta (mesmo tipo) não desliza de novo; na mesma tela, mantém a rolagem.
      const antes = layer.querySelector('.fg-drawer');
      const chave = S.drawer ? JSON.stringify(S.drawer) : '';
      const ficou = !!(antes && S.drawer && antes.dataset.tipo === S.drawer.tipo);
      const rolagem = ficou && antes.dataset.chave === chave ? antes.querySelector('.fg-drawer-body')?.scrollTop || 0 : 0;
      if (S.drawer && S.M) {
        const fn = FG.gavetas?.[S.drawer.tipo];
        let conteudo = '';
        try { conteudo = fn ? fn(ctx(), S.drawer) : ''; } catch (e) { console.error(e); conteudo = `<div class="fg-drawer-body"><p>Não consegui abrir: ${esc(e?.message || e)}</p></div>`; }
        if (conteudo) html += `<div class="fg-drawer-back${ficou ? ' is-ficou' : ''}" data-a="fechar-gaveta"></div><aside class="fg-drawer${ficou ? ' is-ficou' : ''}" role="dialog" aria-modal="true" data-tipo="${esc(S.drawer.tipo)}" data-chave="${esc(chave)}">${conteudo}</aside>`;
        else S.drawer = null;
      }
      if (S.dialog) {
        const d = S.dialog;
        html += `<div class="fg-dialog" role="alertdialog" aria-modal="true" aria-labelledby="fgDlgT"><div class="fg-dialog-box">
          <h3 id="fgDlgT">${esc(d.titulo)}</h3>
          ${d.html || `<p>${esc(d.texto || '')}</p>`}
          <div class="fg-actions" style="justify-content:flex-end">${(d.botoes || []).map((b, i) => `<button class="fg-btn${b.pri ? ' fg-btn--pri' : ''}${b.perigo ? ' fg-btn--danger' : ''}" type="button" data-a="dlg" data-i="${i}">${esc(b.texto)}</button>`).join('')}</div>
        </div></div>`;
      }
      layer.innerHTML = html;
      if (rolagem) { const b = layer.querySelector('.fg-drawer .fg-drawer-body'); if (b) b.scrollTop = rolagem; }
      // A camada cobre só o corpo da janela (a barra de título muda de altura no celular).
      if (html) layer.style.top = body.offsetTop + 'px';
      const foco = layer.querySelector('.fg-dialog [data-a="dlg"]:last-child, .fg-drawer .fg-btn');
      // Não tira o foco de quem está digitando na ficha de outra janela.
      const fora = document.activeElement?.closest?.('.os-ficha');
      if (foco && (S.dialog || S.drawerFoco) && (!fora || fora === win)) { foco.focus({ preventScroll: true }); S.drawerFoco = false; }
    }
    FG.abrirGaveta = (tipo, extra) => { S.drawer = { tipo, ...(extra || {}) }; S.drawerFoco = true; S.menu = false; renderCamada(); };
    FG.fecharGaveta = () => { S.drawer = null; renderCamada(); };
    FG.dialogo = opts => new Promise(res => { S.dialog = { ...opts, res }; renderCamada(); });
    FG.confirmar = (titulo, texto, sim = 'Confirmar', perigo = false) => FG.dialogo({ titulo, texto, botoes: [{ texto: 'Cancelar', v: false }, { texto: sim, v: true, pri: !perigo, perigo }] });

    /* ---------------------------------------------------------------- ações gerais */
    const acoes = FG.acoes;
    acoes.recarregar = () => { S.erroDados = null; garantirDados(); };
    acoes.trocar = async el => { await salvarAgora(); await abrir(el.value); };
    acoes.menu = () => { S.menu = !S.menu; render(); };
    acoes.importar = () => { S.menu = false; fileEl.value = ''; fileEl.click(); };
    acoes.nova = () => {
      S.menu = false;
      const x = criarMotor({});
      // Ficha nova começa sem deus marcado: a escolha é do jogador (antes vinha Iuppiter).
      x.M.state.godId = '';
      S.M = x.M; S.D = x.D; S.rec = null; S.atual = null; S.criando = { passo: 0, nova: true };
      render();
    };
    acoes.aba = el => { S.aba = el.dataset.aba; store.set('guia_ficha_aba', S.aba); S.drawer = null; render(); body.scrollTop = Math.min(body.scrollTop, inicioDoPainel()); };
    // Rolagem em que o começo da aba aparece logo abaixo da barra, do painel e das abas presas.
    function inicioDoPainel() {
      const pane = body.querySelector('.fg-pane'), tabs = body.querySelector('.fg-tabs');
      if (!pane || !tabs) return 0;
      const presas = parseFloat(body.firstElementChild?.style.getPropertyValue('--fg-tabs-top')) || 0;
      // Abas presas (desktop): o painel começa abaixo delas. Abas soltas (celular): as abas ficam visíveis.
      return Math.max(0, getComputedStyle(tabs).position === 'sticky' ? pane.offsetTop - presas - tabs.offsetHeight : tabs.offsetTop - presas);
    }
    acoes['fechar-gaveta'] = () => FG.fecharGaveta();
    acoes.dlg = el => { const d = S.dialog; if (!d) return; const b = d.botoes[Number(el.dataset.i)]; S.dialog = null; renderCamada(); d.res(b?.v); };
    // Lado a lado é a arrumação da janela principal; nas outras, o Guia só abre.
    acoes['guia-ao-lado'] = () => { S.menu = false; render(); ativa.principal && A.tile ? A.tile(A.engineKey?.() || 'personagem') : A.openPage(A.engineKey?.() || 'personagem'); };
    acoes.janelas = () => { S.menu = false; render(); FG.abrirGaveta('janelas'); };
    acoes['janela-abrir'] = el => { FG.fecharGaveta(); FG.abrirEmJanela(el.dataset.id); };
    acoes['janela-ir'] = el => { FG.fecharGaveta(); const j = janelas.find(k => k.id === el.dataset.win); if (j) focar(j); };
    acoes.exportar = () => {
      S.menu = false; render();
      salvarAgora();
      const s = S.M.state;
      const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `duodecima-${String(s.name || 'personagem').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'personagem'}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      toast('JSON exportado.');
    };
    acoes.excluir = async () => {
      S.menu = false; render();
      if (!S.rec) return;
      if (S.rec.temporaria) return acoes['sair-temporaria']();
      // Ficha guardada na conta: a pergunta é outra (só daqui ou também da conta) e fica com nuvem.js.
      const naConta = FG.nuvem?.ligada?.(S.rec);
      const ok = naConta ? await FG.nuvem.confirmarExclusao(S.rec)
        : await FG.confirmar('Excluir esta ficha?', `${S.rec.nome} sai deste aparelho. As versões salvas ficam guardadas por segurança; exporte o JSON antes se quiser uma cópia.`, 'Excluir', true);
      if (!ok) return;
      const j = ativa, rec = S.rec;
      await guardarVersao(rec, 'Antes de excluir');
      await dbDel(rec.id);
      S.lista = S.lista.filter(r => r.id !== rec.id);
      toast(ok === 'conta' ? 'Ficha excluída deste aparelho e da conta.' : 'Ficha excluída deste aparelho.');
      // Numa janela extra, a janela fecha junto; na principal, abre a próxima ficha livre.
      if (!janelas.includes(j)) return;
      if (!j.principal) { const e = estadoDe(j); if (e) { clearTimeout(j.timer); j.timer = null; e.M = null; e.rec = null; e.atual = null; } return fecharJanela(j); }
      naJanela(j, () => {
        clearTimeout(j.timer); j.timer = null;
        S.M = null; S.rec = null; S.atual = null; S.salvando = false;
        store.del('guia_ficha_atual');
        const prox = lista().find(r => livre(r.id));
        if (prox) abrir(prox.id, true);
        render();
      });
    };
    acoes.oficial = () => {
      S.menu = false;
      FG.abrirGaveta('oficial');
    };
    acoes['trazer-oficial'] = async el => {
      const item = S.oficial[Number(el.dataset.i)];
      if (!item) return;
      const existe = S.lista.find(r => r.nome === item.nome);
      if (existe) {
        const v = await FG.dialogo({ titulo: 'Já existe uma ficha com esse nome', texto: `${item.nome} já está no Guia. Substituir pela versão da ficha antiga ou trazer como outra ficha?`, botoes: [{ texto: 'Cancelar', v: null }, { texto: 'Trazer como outra', v: 'nova' }, { texto: 'Substituir', v: 'subst', pri: true }] });
        if (!v) return;
        if (v === 'subst') { await substituirFicha(existe, item.data); toast(`${item.nome} atualizado com a ficha antiga.`); S.drawer = null; render(); return; }
      }
      await adicionarFicha(item.data, 'oficial');
      toast(`${item.nome} trazido da ficha antiga.`);
      S.drawer = null;
      render();
    };
    acoes.versoes = async () => {
      if (S.rec?.temporaria) { S.menu = false; render(); toast('Esta ficha está aberta só para consulta e não tem versões aqui.'); return; }
      S.menu = false; render();
      FG.abrirGaveta('versoes', { lista: await versoesDe(S.rec.id), conta: FG.nuvem?.ligada?.(S.rec) ? 'carregando' : null });
      if (FG.nuvem?.ligada?.(S.rec)) {
        const conta = await FG.nuvem.versoes(S.rec).catch(e => ({ erro: e?.message || String(e) }));
        if (S.drawer?.tipo === 'versoes') { S.drawer.conta = conta; renderCamada(); }
      }
    };
    acoes['restaurar-versao'] = async el => {
      const v = (S.drawer?.lista || []).find(x => String(x.vid) === el.dataset.vid);
      if (!v) return;
      const ok = await FG.confirmar('Restaurar esta versão?', `A ficha volta ao estado de ${new Date(v.em).toLocaleString('pt-BR')}. A versão atual fica guardada antes.`, 'Restaurar');
      if (!ok) return;
      await substituirFicha(S.rec, v.data, 'Antes de restaurar uma versão');
      S.drawer = null;
      render();
      toast('Versão restaurada.');
    };
    acoes.aparencia = () => { S.menu = false; render(); FG.abrirGaveta('aparencia'); };
    acoes['acento'] = el => {
      if (S.rec?.temporaria) return;
      S.M.state.appearance = { ...(S.M.state.appearance || {}), guiaAccent: el.dataset.id };
      agendarSalvar(); render();
    };
    const guardarTema = (k, v) => {
      if (!S.M || S.rec?.temporaria) return;
      const ap = S.M.state.appearance || {};
      S.M.state.appearance = { ...ap, guiaTema: { ...(window.FichaTema ? FichaTema.temaDe(S.M.state) : {}), ...(ap.guiaTema || {}), [k]: v } };
      agendarSalvar(); render();
    };
    acoes['tema-base'] = el => guardarTema('base', el.dataset.id);
    acoes['tema-amb'] = el => guardarTema('ambiente', el.dataset.id);
    acoes['tema-efeitos'] = el => {
      store.set(window.FichaTema?.CHAVE_FX || 'guia_efeitos_ficha', el.checked ? 'on' : 'off');
      document.dispatchEvent(new CustomEvent('guia:efeitos'));
    };
    acoes['nivel-campo'] = (el, ev) => {
      if (!S.M || ev.type !== 'change') return;
      const n = clamp(Math.round(Number(el.value) || S.M.state.level || 1), 1, 100);
      S.M.state.level = n;
      S.M.syncCurrentCaps();
      agendarSalvar(); render();
    };
    acoes['consulta-atualizar'] = () => { const c = S.consulta; if (c) FG.consultar({ pid: c.pid, nome: c.nome, rotulo: c.rotulo }); };
    acoes['sair-temporaria'] = async () => {
      if (!ativa.principal) return fecharJanela(ativa);
      ativa.chaveTemp = null;
      const v = lista().find(r => livre(r.id));
      if (v) await abrir(v.id, true); else { S.M = null; S.rec = null; S.atual = null; }
      render();
    };
    acoes['aviso-conta-fechar'] = () => { if (S.rec) store.set('guia_ficha_aviso_conta_' + S.rec.id, '1'); render(); };
    acoes['nivel-foco'] = () => { const i = body.querySelector('.fg-nivel input'); if (i) { i.focus(); i.select(); } };
    // Celular: com o painel compacto, tocar em Vida, Energia ou Sanidade abre o painel já no campo do ajuste.
    acoes['stat-toque'] = (el, ev) => {
      if (ev.type !== 'click' || S.hudAberto || !matchMedia('(max-width: 759px)').matches) return;
      const alvo = el.dataset.stat;
      S.hudAberto = true;
      render();
      const campo = body.querySelector(`[data-a="ajuste-campo"][data-alvo="${alvo}"]`);
      if (campo) { campo.focus({ preventScroll: true }); campo.closest('.fg-hud')?.scrollIntoView({ block: 'nearest' }); }
    };
    acoes['hud-alternar'] = () => {
      S.hudAberto = !S.hudAberto;
      render();
      body.querySelector('[data-a="hud-alternar"]')?.focus({preventScroll:true});
    };
    function aplicarAjuste(alvo, delta, absoluto) {
      const M = S.M, s = M.state;
      if (alvo === 'hp') {
        const antes = s.currentHp;
        M.setHp(absoluto != null ? absoluto : s.currentHp + delta);
        if (s.currentHp < antes) S.fx.hp = 'is-hit'; else if (s.currentHp > antes) S.fx.hp = 'is-heal';
      } else if (alvo === 'en') {
        const antes = s.currentEnergy;
        M.setEnergy(absoluto != null ? absoluto : s.currentEnergy + delta);
        if (s.currentEnergy < antes) S.fx.en = 'is-hit'; else if (s.currentEnergy > antes) S.fx.en = 'is-heal';
      } else if (alvo === 'san') {
        const antes = s.currentSanity;
        M.setSanity(absoluto != null ? absoluto : s.currentSanity + delta);
        if (s.currentSanity < antes) S.fx.san = 'is-hit'; else if (s.currentSanity > antes) S.fx.san = 'is-heal';
      }
      agendarSalvar(); render();
    }
    function confirmarAjuste(el) {
      const t = el.value.trim().replace('−', '-');
      if (!/^[=+-]?\d+$/.test(t) || !Number.isSafeInteger(Number(t.replace(/^=/, '')))) {
        toast('Digite uma quantidade, como -7, +3 ou =20.');
        el.focus();
        return;
      }
      const n = Number(t.replace(/^=/, ''));
      if (t.startsWith('=')) aplicarAjuste(el.dataset.alvo, 0, n);
      else aplicarAjuste(el.dataset.alvo, n);
    }
    acoes['aplicar-recurso'] = el => confirmarAjuste(el.parentElement.querySelector('input'));
    acoes['ajuste-campo'] = (el, ev) => {
      if (ev.type === 'keydown' && ev.key === 'Enter') { ev.preventDefault(); confirmarAjuste(el); }
    };
    acoes.recurso = el => {
      const r = S.M.hudResources().concat(S.M.targetResources()).find(x => S.M.resourceKey(x) === el.dataset.key);
      if (!r) return;
      S.M.setResourceValue(r, S.M.resourceValue(r) + Number(el.dataset.d));
      agendarSalvar(); render();
    };

    /* Campo genérico: data-a="campo" data-path="history.summary" (listas por id: weapons[id=x].name).
       data-tipo: texto (padrão) · num · bool · int. data-calc: recalcula a ficha (HP, energia…) e redesenha. */
    function caminho(obj, path, criar) {
      const partes = String(path).split('.');
      let alvo = obj;
      for (let i = 0; i < partes.length - 1; i++) {
        const p = partes[i];
        const m = p.match(/^(\w+)\[id=([^\]]+)\]$/);
        if (m) { alvo = (alvo[m[1]] || []).find(x => String(x.id) === m[2]); }
        else { if (alvo[p] == null && criar) alvo[p] = /^\d+$/.test(partes[i + 1]) ? {} : {}; alvo = alvo[p]; }
        if (alvo == null) return null;
      }
      return { alvo, chave: partes[partes.length - 1] };
    }
    FG.ler = (obj, path) => { const c = caminho(obj, path); return c ? c.alvo[c.chave] : undefined; };
    FG.gravar = (obj, path, valor) => { const c = caminho(obj, path, true); if (c) c.alvo[c.chave] = valor; return !!c; };
    acoes.campo = (el, ev) => {
      if (!S.M) return;
      const tipo = el.dataset.tipo || 'texto';
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (tipo === 'num' || tipo === 'int') {
        v = el.value === '' ? 0 : Number(String(el.value).replace(',', '.'));
        if (!Number.isFinite(v)) v = 0;
        if (tipo === 'int') v = Math.round(v);
        if (el.min !== '' && el.min != null) v = Math.max(Number(el.min), v);
        if (el.max !== '' && el.max != null) v = Math.min(Number(el.max), v);
      } else v = el.value;
      FG.gravar(S.M.state, el.dataset.path, v);
      if (el.dataset.calc !== undefined) { S.M.syncCurrentCaps(); agendarSalvar(); if (ev.type !== 'input') render(); }
      else { agendarSalvar(); if (el.dataset.render !== undefined && ev.type !== 'input') render(); }
    };

    /* Gavetas gerais */
    FG.gavetas = FG.gavetas || {};
    FG.gavetas.oficial = c => `<div class="fg-drawer-body">
      <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Ficha antiga</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button></div>
      <h3>Trazer fichas deste navegador</h3>
      <p class="fg-muted">A ficha antiga (Ficha Oficial) guardava os personagens neste mesmo navegador, e eles continuam aqui mesmo com ela fora do ar. Trazer faz uma cópia para o Guia; o original não muda.</p>
      <div class="fg-rows">${S.oficial.map((o, i) => `<div class="fg-row"><div class="fg-row-main"><b>${esc(o.nome)}</b><small>${esc(godDe(o.data.godId)?.name || (o.data.originType === 'mortal' ? 'Mortal da Névoa' : ''))} · nível ${num(o.data.level) || 1}</small></div><button class="fg-btn fg-btn--sm fg-btn--pri" type="button" data-a="trazer-oficial" data-i="${i}">Trazer</button></div>`).join('') || '<p class="fg-empty-line">Nenhuma ficha encontrada.</p>'}</div>
    </div>`;
    FG.gavetas.versoes = (c, d) => `<div class="fg-drawer-body">
      <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Segurança</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button></div>
      <h3>Versões salvas</h3>
      ${d.conta ? `<div class="fg-sec-head"><b class="fg-label">Na conta</b></div>
      <p class="fg-muted" style="font-size:12.5px">A conta guarda a ficha anterior a cada 15 minutos de uso e antes de restaurar, substituir ou tirar da conta. Ficam as 20 mais recentes, em qualquer aparelho.</p>
      <div class="fg-rows">${d.conta === 'carregando' ? '<p class="fg-empty-line">Consultando a conta…</p>'
        : d.conta.erro ? `<p class="fg-empty-line">${esc(d.conta.erro)}</p>`
        : d.conta.map(v => `<div class="fg-row"><div class="fg-row-main"><b>${v.salva_em ? new Date(v.salva_em).toLocaleString('pt-BR') : 'Sem data'}</b><small>${esc(v.motivo || '')} · revisão ${num(v.revisao)}</small></div><button class="fg-btn fg-btn--sm" type="button" data-a="restaurar-versao-conta" data-id="${esc(v.id)}">Restaurar</button></div>`).join('') || '<p class="fg-empty-line">Nenhuma versão na conta ainda.</p>'}</div>
      <div class="fg-sec-head"><b class="fg-label">Neste navegador</b></div>` : ''}
      <p class="fg-muted">O Guia guarda uma cópia ao abrir a ficha, a cada 15 minutos de uso e antes de substituir ou excluir. Ficam as 12 mais recentes.</p>
      <div class="fg-rows">${(d.lista || []).map(v => `<div class="fg-row"><div class="fg-row-main"><b>${new Date(v.em).toLocaleString('pt-BR')}</b><small>${esc(v.motivo || '')} · nível ${num(v.data?.level) || 1} · ${num(v.data?.currentHp)} HP</small></div><button class="fg-btn fg-btn--sm" type="button" data-a="restaurar-versao" data-vid="${v.vid}">Restaurar</button></div>`).join('') || '<p class="fg-empty-line">Nenhuma versão ainda.</p>'}</div>
    </div>`;
    FG.gavetas.aparencia = c => {
      const T = window.FichaTema;
      const atual = acentoDe(c.s).id;
      const tema = T ? T.temaDe(c.s) : { base: 'site', ambiente: 'nenhum' };
      const siteDia = document.documentElement.dataset.theme === 'light';
      const baseAtual = T?.BASES.find(b => b.id === tema.base);
      const dia = baseAtual?.v ? baseAtual.dia : siteDia;
      const fundoDe = b => b.v ? b.v.bg : getComputedStyle(document.documentElement).getPropertyValue('--os-win-bg').trim() || '#0d0a0b';
      const a = acentoDe(c.s);
      const metal = a.metal && T ? (dia ? T.METAIS[a.metal].dia : T.METAIS[a.metal].noite) : null;
      const corAgora = getComputedStyle(win).getPropertyValue('--fg-accent').trim() || a.c;
      const ro = S.rec?.temporaria;
      const fundos = (T?.BASES || []).map(b => {
        const bg = fundoDe(b), ink = b.v ? b.v.ink : getComputedStyle(document.documentElement).getPropertyValue('--os-win-ink').trim();
        return `<button class="fgt-op" type="button" data-a="tema-base" data-id="${b.id}" aria-pressed="${b.id === tema.base}"${ro ? ' disabled' : ''}><span class="fgt-prev" style="background:${bg}"><i style="background:${ink};opacity:.85"></i><i style="background:${corAgora}"></i></span><b>${esc(b.nome)}</b><small>${esc(b.desc)}</small></button>`;
      }).join('');
      const opCor = a0 => {
        const x = a0.id === 'legio' && window.GUIA_TEMA && !GUIA_TEMA.padrao() ? { ...a0, nome: 'Cor do tema do Guia', c: GUIA_TEMA.mapear(a0.c) } : a0;
        const fundo = x.metal && T ? T.gradMetal(T.METAIS[x.metal].noite, 120) : (dia ? x.dia : x.c);
        return `<button class="fgt-op" type="button" data-a="acento" data-id="${x.id}" aria-pressed="${x.id === atual}"${ro ? ' disabled' : ''}><span class="fgt-sw${x.metal ? ' is-metal' : ''}" style="background:${fundo}"></span><b>${esc(x.nome)}</b></button>`;
      };
      const metais = ACENTOS.filter(x => x.metal).map(opCor).join('');
      const cores = ACENTOS.filter(x => !x.metal).map(opCor).join('');
      const bgAgora = fundoDe(baseAtual || {});
      const ambientes = (T?.AMBIENTES || []).map(m => `<button class="fgt-op" type="button" data-a="tema-amb" data-id="${m.id}" aria-pressed="${m.id === tema.ambiente}"${ro ? ' disabled' : ''}><span class="fgt-prev" style="background-image:url('${T.previa(m.id, { cor: corAgora, dia, metal, metalId: a.metal || '', fundo: bgAgora })}')"></span><b>${esc(m.nome)}</b><small>${esc(m.desc)}</small></button>`).join('');
      const fx = T ? T.efeitosLigados() : true;
      return `<div class="fg-drawer-body">
        <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Aparência</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button></div>
        <h3>Tema da ficha</h3>
        <p class="fg-muted" style="font-size:12.5px">${ro ? 'Esta ficha está aberta só para consulta: você vê o tema que o dono escolheu.' : 'Vale só para esta ficha, fica salvo nela e aparece para quem abrir o personagem. O resto do Guia continua no seu tema.'}</p>
        <section class="fgt-sec"><b class="fg-label">Fundo</b><div class="fgt-grid fgt-grid--fundo">${fundos}</div></section>
        <section class="fgt-sec"><b class="fg-label">Metal</b><p class="fg-muted">Reflexo de metal no nome, no anel do retrato, no nível, nos números e nos botões.</p><div class="fgt-grid fgt-grid--cor">${metais}</div></section>
        <section class="fgt-sec"><b class="fg-label">Cor</b><div class="fgt-grid fgt-grid--cor">${cores}</div></section>
        <section class="fgt-sec"><b class="fg-label">Ambiente</b><p class="fg-muted">Aparece só nas laterais da janela, nunca por cima do texto do meio.</p><div class="fgt-grid">${ambientes}</div></section>
        <label class="fgt-pref"><span>Efeitos animados nas fichas<br><small class="fg-muted">Neste aparelho. Desligado, o ambiente fica parado.</small></span><input type="checkbox" data-a="tema-efeitos"${fx ? ' checked' : ''}></label>
      </div>`;
    };

    // Outra janela: cada ficha da lista abre numa janela só dela; as que já estão abertas só ganham o foco.
    FG.gavetas.janelas = () => {
      const linha = (nome, info, botao) => `<div class="fg-row"><div class="fg-row-main"><b>${esc(nome)}</b>${info ? `<small>${esc(info)}</small>` : ''}</div>${botao}</div>`;
      const minhas = lista().map(r => {
        const j = janelaCom(r.id);
        const g = godDe(r.data?.godId);
        const info = [g?.name || (r.data?.originType === 'mortal' ? 'Mortal da Névoa' : ''), 'nível ' + (num(r.data?.level) || 1)].filter(Boolean).join(' · ');
        const botao = j === ativa ? '<small class="fg-label">esta janela</small>'
          : j ? `<button class="fg-btn fg-btn--sm" type="button" data-a="janela-ir" data-win="${esc(j.id)}">Ir para a janela</button>`
          : `<button class="fg-btn fg-btn--sm fg-btn--pri" type="button" data-a="janela-abrir" data-id="${esc(r.id)}">${ICO.janelas}Abrir ao lado</button>`;
        return linha(r.nome, info, botao);
      }).join('');
      const consultas = janelas.filter(j => estadoDe(j)?.rec?.temporaria).map(j => {
        const e = estadoDe(j);
        return linha(e.rec.nome, e.rec.rotulo, j === ativa ? '<small class="fg-label">esta janela</small>' : `<button class="fg-btn fg-btn--sm" type="button" data-a="janela-ir" data-win="${esc(j.id)}">Ir para a janela</button>`);
      }).join('');
      return `<div class="fg-drawer-body">
        <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Várias fichas</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button></div>
        <h3>Abrir outra ficha ao lado</h3>
        <p class="fg-muted">Cada ficha ganha uma janela própria, que dá para mover, minimizar e deixar ao lado das outras para comparar. Uma ficha fica aberta em uma janela de cada vez, para uma não desfazer o que a outra salvou. Dá para ter até ${MAX_JANELAS} abertas.</p>
        <div class="fg-rows">${minhas || '<p class="fg-empty-line">Nenhuma ficha neste aparelho ainda.</p>'}</div>
        ${consultas ? `<div class="fg-sec-head"><b class="fg-label">Abertas para consulta</b></div><div class="fg-rows">${consultas}</div>` : ''}
      </div>`;
    };

    /* ---------------------------------------------------------------- eventos */
    function despachar(ev) {
      const el = ev.target.closest('[data-a]');
      if (!el || !(body.contains(el) || layer.contains(el))) return;
      const nome = el.dataset.a;
      const fn = acoes[nome];
      if (!fn) return;
      if (ev.type === 'keydown' && el.getAttribute('role') === 'button' && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); fn(el, ev, ctx()); return; }
      const tag = el.tagName;
      const campo = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
      if (ev.type === 'click' && campo && el.type !== 'checkbox' && el.type !== 'radio') return;
      if (ev.type === 'change' && !campo) return;
      if (ev.type === 'input' && !(campo && el.dataset.vivo !== undefined)) return;
      if (ev.type === 'keydown' && !(campo && el.dataset.tecla !== undefined)) return;
      if (ev.type === 'click' && tag === 'BUTTON') ev.preventDefault();
      try { fn(el, ev, ctx()); } catch (e) { console.error('[Ficha]', nome, e); toast('Algo deu errado: ' + (e?.message || e)); }
    }
    // Eventos de cada janela: tocar, clicar ou focar uma janela faz dela a ficha ativa antes da ação.
    function ligar(j) {
      j.win.addEventListener('pointerdown', () => ativar(j), true);
      j.win.addEventListener('focusin', () => ativar(j));
      const comEla = fn => ev => { ativar(j); fn(ev); };
      for (const alvo of [j.body, j.layer]) {
        alvo.addEventListener('click', comEla(despachar));
        alvo.addEventListener('change', comEla(despachar));
        alvo.addEventListener('input', comEla(despachar));
        alvo.addEventListener('keydown', comEla(ev => { if (ev.key === 'Escape' && (S.drawer || S.dialog)) { if (S.dialog) { const d = S.dialog; S.dialog = null; renderCamada(); d.res(null); } else FG.fecharGaveta(); return; } despachar(ev); }));
      }
      // Arrastar um .json para a janela importa a ficha.
      j.body.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); j.win.classList.add('is-drop'); } });
      j.body.addEventListener('dragleave', e => { if (!j.body.contains(e.relatedTarget)) j.win.classList.remove('is-drop'); });
      j.body.addEventListener('drop', e => {
        j.win.classList.remove('is-drop');
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();
        ativar(j);
        const dt = new DataTransfer();
        [...e.dataTransfer.files].forEach(f => dt.items.add(f));
        fileEl.files = dt.files;
        fileEl.dispatchEvent(new Event('change'));
      });
      j.vigia = 'ResizeObserver' in window ? new ResizeObserver(() => naJanela(j, () => medirDock(true))) : null;
    }
    ligar(principal);
    // Menu "⋯" aberto: fecha com um clique fora dele (na janela clicada) ou em qualquer outra janela.
    document.addEventListener('click', ev => {
      const clicada = ativa, noMenu = !!ev.target.closest?.('.fg-menu');
      for (const j of [...janelas]) comJanela(j, () => { if (S.menu && !(j === clicada && noMenu)) { S.menu = false; render(); } });
    });
    FG.cadaJanela = fn => { for (const j of [...janelas]) comJanela(j, () => fn(j)); };

    fileEl.addEventListener('change', async () => {
      const files = [...(fileEl.files || [])];
      if (!files.length) return;
      await garantirDados();
      if (!S.dados || S.erroDados) {
        toast('Não consegui carregar as regras da ficha. Tente novamente antes de importar.');
        return;
      }
      for (const f of files) {
        try {
          if (f.size > 25 * 1024 * 1024) throw new Error('arquivo grande demais (máx. 25 MB).');
          const data = validarJson(JSON.parse(await f.text()));
          const existe = S.lista.find(r => r.nome === (data.name || ''));
          if (existe) {
            const v = await FG.dialogo({ titulo: 'Já existe uma ficha com esse nome', texto: `${existe.nome} já está no Guia. Substituir pelo arquivo ou criar outra ficha?`, botoes: [{ texto: 'Cancelar', v: null }, { texto: 'Criar outra', v: 'nova' }, { texto: 'Substituir', v: 'subst', pri: true }] });
            if (!v) continue;
            if (v === 'subst') { await substituirFicha(existe, data); toast(`${existe.nome} substituído pelo arquivo. A versão anterior ficou guardada.`); continue; }
          }
          const rec = await adicionarFicha(data, 'json');
          toast(`${rec.nome} importado.`);
        } catch (e) { toast(`Não consegui ler ${f.name}: ${e?.message || e}`); }
      }
      render();
    });
    new MutationObserver(() => { FG.cadaJanela(() => { if (S.M) aplicarAcento(); }); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('guia:cor', () => { for (const j of janelas) if (estadoDe(j)?.M) { filaRender.add(j); } agendarRender(); });

    /* ---------------------------------------------------------------- janela */
    P.hooks = P.hooks || {};
    P.hooks.ficha = { open() { ativar(principal); if (!S.dados) garantirDados(); else { render(); FG.nuvem?.sincronizar?.(); } } };
    // A Visão geral do Guia ("Lado a lado") e os links de regra abrem o Guia ao lado (da janela principal).
    FG.abrirRegra = (pagina, ancora) => (ativa.principal && A.openBeside ? A.openBeside(pagina, ancora || null) : A.openPage(pagina, ancora || null));
    FG.salvarAgora = salvarAgora;
    FG.carregarDados = garantirDados;
    FG.renderCamada = renderCamada;
    window.dispatchEvent(new CustomEvent('fichaguia:pronta'));
  }

  if (window.PRINCIPIA && window.PRINCIPIA.api) start();
  else window.addEventListener('principia:ready', start, { once: true });
})();
