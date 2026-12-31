/* ==========================================================================
   GUIA DA DUODÉCIMA · Contubernium (a party da mesa) · fase 1, em teste

   - O Mestre cria a mesa e adiciona personagens. Cada personagem vira uma carta
     com HP, Energia e Sanidade. Os outros jogadores veem só as barras (em degraus
     de 10%); o número chega só ao dono da carta, ao Mestre da mesa e aos Donos.
     Quem decide é o banco (funções party_* em supabase/schema.sql, seção 11).
   - Liberação gradual: só Donos, depois Mestres, depois todos (o Dono escolhe aqui).
     Enquanto não está liberado, o ícone nem aparece.
   - A ficha do jogador publica o resumo (HP, máximos, efeitos) quando salva.
     Dano e cura do Mestre chegam como ajustes: a ficha aberta aplica sozinha.
   - Acta Diurna: rolagens (pública, para o Mestre, cega, só para mim), ajustes e
     avisos. As rolagens feitas aqui são sorteadas no banco; as da ficha vão com
     a marca "da ficha".
   - Tempo real por transmissão (canal party-<mesa>, nada vai para o banco por ele);
     sem ela, o app confere sozinho de tempos em tempos.
   ========================================================================== */
(() => {
  'use strict';

  const MODOS = [['publica', 'Pública'], ['mestre', 'Para o Mestre'], ['cega', 'Cega'], ['propria', 'Só para mim']];
  const MODO_ROTULO = Object.fromEntries(MODOS);
  const CAMPOS = [['hp', 'HP'], ['en', 'Energia'], ['san', 'Sanidade']];
  const DADOS = [4, 6, 8, 10, 12, 20, 100];
  const NIVEIS = [['dono', 'Só Donos'], ['mestre', 'Mestres e Donos'], ['todos', 'Todos os membros']];
  const CHAVE_MESA = 'party_mesa';
  const CHAVE_FICHA = 'party_rolagens_ficha';

  function start() {
    const P = window.PRINCIPIA;
    const A = P && P.api;
    if (!A) return;
    const { esc, svg, WM, toast } = A;
    const $ = (s, r = document) => r.querySelector(s);
    // Mesma tinta das passivas na ficha (poderes.js), para a carta na mesa sair igual à da ficha.
    const TINTA_PASSIVA = 'linear-gradient(180deg,rgba(201,154,46,.55),rgba(60,30,0,.8))';
    const win = $('.os-win[data-win="contubernium"]');
    const body = win && $('#ptBody', win);
    if (!body) return;

    const O = () => P.online || null;
    const S = () => O()?.estado || {};
    const sb = () => S().sb || null;
    const uid = () => S().session?.user?.id || null;
    const membro = () => !!S().conta?.membro;
    const msgErro = e => O()?.msgErro?.(e) || e?.message || String(e);
    const lerLocal = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
    const gravarLocal = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

    async function rpc(fn, args) {
      const c = sb();
      if (!c) throw new Error('As contas ainda estão carregando.');
      const { data, error } = await c.rpc(fn, args || {});
      if (error) throw error;
      return data;
    }

    /* ---------------------------------------------------------------- estado */
    const T = {
      info: null, carregando: false, erro: null,
      mesa: lerLocal(CHAVE_MESA, null), est: null, acta: [], ultimo: 0,
      pids: new Map(),          // meus personagens em mesas → [ids das mesas]
      pendentes: new Set(),     // personagens com ajuste ainda não aplicado
      enviados: new Map(),      // último resumo publicado, por personagem
      painel: null,             // 'nova' | 'add' | 'cena' | 'aviso' | null
      rascunhos: {},            // o que está digitado nos campos de ajuste das barras
      condPara: null,           // entrada da iniciativa com o formulário de condição aberto
      iniMin: lerLocal('party_ini_min', '') === '1', // painel da iniciativa minimizado
      conds: null,              // condições do Core (carregadas quando precisa)
      iniVer: false,            // o Mestre abriu o painel da iniciativa (sem coleta nem combate)
      cartaAberta: null,        // carta da mesa aberta em tela cheia
      todos: null, busca: '',
      rolar: { expr: '', rotulo: '', modo: 'publica', pid: '' },   // o campo de dados começa vazio
      fala: { texto: '', pid: '' },
      ocupado: false
    };
    const papel = () => T.est?.papel || null;
    const ehMestre = () => papel() === 'mestre';
    const fichaModo = () => lerLocal(CHAVE_FICHA, 'publica');

    /* ---------------------------------------------------------------- dados */
    async function carregarMesas() {
      if (!uid() || !membro()) { T.info = null; marcarLiberada(false); return; }
      try {
        T.info = await rpc('party_mesas_de');
        T.erro = null;
      } catch (e) {
        // Banco sem a seção 11: o app simplesmente não aparece.
        T.info = null; T.erro = /party_|PGRST202|42883/.test(`${e?.message || ''} ${e?.code || ''}`) ? null : msgErro(e);
      }
      marcarLiberada(!!T.info?.liberada);
      const mesas = T.info?.mesas || [];
      if (!mesas.some(m => m.id === T.mesa)) T.mesa = mesas[0]?.id || null;
      gravarLocal(CHAVE_MESA, T.mesa);
      await carregarMeus(mesas);
      ligarCanais(mesas);
    }
    function marcarLiberada(sim) { document.documentElement.classList.toggle('pt-liberada', sim); }

    // Descobre quais personagens meus estão em alguma mesa (para a ficha saber o que publicar).
    async function carregarMeus(mesas) {
      const mapa = new Map();
      for (const m of mesas) {
        try {
          const est = await rpc('party_estado', { mesa: m.id });
          for (const c of est.cartas || []) if (c.meu) mapa.set(c.id, [...(mapa.get(c.id) || []), m.id]);
          if (m.id === T.mesa) T.est = est;
        } catch {}
      }
      T.pids = mapa;
      if (mapa.size) { await verificarPendentes(); publicarAberta(); }
    }

    async function carregarMesa(completa) {
      if (!T.mesa) { T.est = null; T.acta = []; T.ultimo = 0; return; }
      try {
        const [est, acta] = await Promise.all([
          rpc('party_estado', { mesa: T.mesa }),
          rpc('party_acta_de', { mesa: T.mesa, depois: completa ? 0 : T.ultimo })
        ]);
        const antes = T.est?.id === est?.id ? T.est.turno : undefined;
        const coletava = T.est?.id === est?.id ? !!T.est.ini_aberta : undefined;
        T.est = est;
        if (coletava === false && est.ini_aberta && est.papel !== 'mestre') toast('O Mestre pediu iniciativa: role Iniciativa na ficha.');
        if (!T.conds && ((est.iniciativa || []).some(e => (e.duracoes || []).some(d => d.condicao)) || (est.cartas || []).some(c => (c.condicoes || []).length))) carregarCondicoes();
        // Avisa quando chega a vez de um personagem meu.
        if (antes !== undefined && est.rodada > 0 && est.turno !== antes) {
          const vez = (est.iniciativa || []).find(e => e.id === est.turno);
          if (vez?.meu) toast(`É a vez de ${vez.nome}!`);
        }
        if (completa) T.acta = acta || [];
        else {
          const ids = new Set(T.acta.map(a => a.id));
          T.acta = T.acta.concat((acta || []).filter(a => !ids.has(a.id))).slice(-200);
        }
        T.ultimo = T.acta.reduce((m, a) => Math.max(m, a.id), T.ultimo);
        T.erro = null;
      } catch (e) { T.erro = msgErro(e); }
    }
    // Rolagens reveladas e ajustes mudam linhas antigas: a cada tanto recarrega tudo.
    // Se já há uma atualização em andamento, a próxima entra na fila (antes era descartada,
    // e uma carta mostrada ou uma rolagem só apareciam na atualização seguinte, 20 s depois).
    async function recarregar(completa = true) {
      if (T.carregando) { T.deNovo = T.deNovo || completa || 'parcial'; return; }
      T.carregando = true;
      try { await carregarMesa(completa); } finally { T.carregando = false; }
      if (WM.isOpen('contubernium')) render();
      if (T.deNovo) { const c = T.deNovo === true; T.deNovo = null; return recarregar(c); }
    }

    /* ---------------------------------------------------------------- tempo real */
    const canais = new Map();
    let canaisDe = null;
    function ligarCanais(mesas) {
      const c = sb();
      const quem = uid();
      if (canaisDe !== quem) { for (const ch of canais.values()) { try { c?.removeChannel(ch); } catch {} } canais.clear(); canaisDe = quem; }
      if (!c || !quem) return;
      const ids = new Set(mesas.map(m => m.id));
      for (const [id, ch] of canais) if (!ids.has(id)) { try { c.removeChannel(ch); } catch {} canais.delete(id); }
      for (const id of ids) {
        if (canais.has(id)) continue;
        try {
          const ch = c.channel('party-' + id, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: 'mudou' }, ({ payload }) => aoMudar(id, payload || {}))
            .subscribe();
          canais.set(id, ch);
        } catch {}
      }
    }
    function avisarMesa(mesaId, payload) {
      const ch = canais.get(mesaId);
      try { ch?.send({ type: 'broadcast', event: 'mudou', payload }); } catch {}
    }
    function aoMudar(mesaId, payload) {
      if (payload.tipo === 'ajuste' && T.pids.has(payload.pid)) verificarPendentes();
      if (payload.tipo === 'membros') carregarMesas().then(() => { if (WM.isOpen('contubernium')) render(); });
      else if (mesaId === T.mesa && (WM.isOpen('contubernium') || payload.tipo === 'turno')) agendar(payload.tipo === 'revelar');
    }
    let timer = null;
    function agendar(completa) { clearTimeout(timer); timer = setTimeout(() => recarregar(completa), 250); }
    setInterval(() => {
      if (!uid() || !membro() || document.visibilityState !== 'visible') return;
      if (WM.isOpen('contubernium') && T.mesa) recarregar(false);
      if (T.pids.size) verificarPendentes();
    }, 20000);

    /* ---------------------------------------------------------------- ponte com a ficha */
    const vistos = new WeakSet();
    const fichaAberta = () => {
      const FG = window.FichaGuia;
      const rec = FG?.S?.rec, M = FG?.S?.M;
      if (!rec || rec.temporaria || !M || !rec.nuvem?.pid || rec.nuvem.dono !== uid()) return null;
      return { FG, rec, M, pid: rec.nuvem.pid };
    };
    function resumoDe(M) {
      const st = M.state || {};
      const FE = window.FichaEfeitos;
      const hpMax = Number(M.hpMax?.()) || 0, enMax = Number(M.energyMax?.()) || 0;
      return {
        hp: Math.round(Number(st.currentHp ?? hpMax) || 0), hp_max: Math.round(hpMax),
        en: Math.round(Number(st.currentEnergy) || 0), en_max: Math.round(enMax),
        san: Math.round(Number(st.currentSanity ?? 100) || 0),
        efeitos: (st.receivedEffects || []).slice(0, 12).map(e => ({ nome: FE?.find?.(e.id)?.name || e.id, turnos: Number(e.rounds) || 0, de: e.caster || '' })),
        // Condições marcadas na ficha: aparecem na mesa; as que saírem da ficha saem também da mesa.
        condicoes: (Array.isArray(st.conditions) ? st.conditions : []).map(String).slice(0, 20)
      };
    }
    async function publicar(pid, M, forcar) {
      const r = resumoDe(M);
      const chave = JSON.stringify(r);
      if (!forcar && T.enviados.get(pid) === chave) { publicarExtra(pid, M); return; }
      try {
        await rpc('party_publicar_resumo', { personagem: pid, ...r });
        T.enviados.set(pid, chave);
        publicarExtra(pid, M);
        for (const m of T.pids.get(pid) || []) avisarMesa(m, { tipo: 'resumo', pid });
        if (WM.isOpen('contubernium') && (T.pids.get(pid) || []).includes(T.mesa)) agendar(false);
      } catch (e) { console.warn('[Contubernium] resumo', e); }
    }
    // Retrato (miniatura leve) e nível: só quando mudam.
    const extras = new Map();
    // Reduz uma imagem para webp. Padrão: retrato (300×400, até 150 mil caracteres).
    // cortar: true preenche w×h (retrato); false mantém a imagem inteira, só reduzida (cartas).
    function miniatura(url, { w = 300, h = 400, max = 150000, cortar = true } = {}) {
      return new Promise(res => {
        const u = String(url || '');
        if (!/^data:image\//.test(u) && !/^https:\/\//.test(u)) return res(null);
        const img = new Image();
        if (u.startsWith('https://')) img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const gerar = (w, h, q) => {
              const nw = img.naturalWidth, nh = img.naturalHeight;
              const cv = document.createElement('canvas');
              if (cortar) { cv.width = w; cv.height = h; }
              else { const s = Math.min(1, w / nw, h / nh); cv.width = Math.max(1, Math.round(nw * s)); cv.height = Math.max(1, Math.round(nh * s)); }
              const cx = cv.getContext('2d');
              if (cortar) {
                const s = Math.max(w / nw, h / nh), dw = nw * s, dh = nh * s;
                cx.drawImage(img, (w - dw) / 2, (h - dh) / 2.6, dw, dh);
              } else cx.drawImage(img, 0, 0, cv.width, cv.height);
              return cv.toDataURL('image/webp', q);
            };
            let d = gerar(w, h, .82);
            if (!d.startsWith('data:image/webp') || d.length > max) d = gerar(Math.round(w * .8), Math.round(h * .8), .6);
            res(d.length < max ? d : null);
          } catch { res(null); }
        };
        img.onerror = () => res(null);
        img.src = u;
      });
    }
    async function publicarExtra(pid, M) {
      const st = M.state || {};
      const url = String(st.history?.portraitUrl || '');
      const chave = `${st.level}|${url.length}|${url.slice(0, 64)}|${url.slice(-64)}`;
      if (extras.get(pid) === chave) return;
      extras.set(pid, chave);
      try {
        const foto = url ? await miniatura(url) : '';
        await rpc('party_publicar_extra', { personagem: pid, nivel: Number(st.level) || null, foto: foto == null ? null : foto });
        for (const m of T.pids.get(pid) || []) avisarMesa(m, { tipo: 'resumo', pid });
      } catch (e) { extras.delete(pid); console.warn('[Contubernium] retrato', e); }
    }
    function publicarAberta() {
      const f = fichaAberta();
      if (f && T.pids.has(f.pid) && !T.pendentes.has(f.pid)) publicar(f.pid, f.M);
    }
    let conferindo = false;
    async function verificarPendentes() {
      if (conferindo || !T.pids.size) return;
      conferindo = true;
      try {
        const lista = await rpc('party_ajustes_pendentes');
        T.pendentes = new Set((lista || []).map(a => a.personagem_id));
        const f = fichaAberta();
        const daFicha = f ? (lista || []).filter(a => a.personagem_id === f.pid) : [];
        if (!daFicha.length) return;
        const { FG, M, pid } = f;
        // Primeiro marca (o banco devolve só os que esta chamada pegou), depois aplica.
        const meus = await rpc('party_marcar_aplicados', { ids: daFicha.map(a => a.id) });
        T.pendentes.delete(pid);
        if (!meus?.length) return;
        const texto = [];
        for (const a of meus) {
          const st = M.state;
          // Condição marcada (ou terminada) na iniciativa: liga ou desliga na ficha.
          if (a.campo === 'cond') {
            if (!a.condicao) continue;
            const lista = Array.isArray(st.conditions) ? st.conditions : [];
            const tem = lista.includes(a.condicao);
            if (a.ligar && !tem) st.conditions = [...lista, a.condicao];
            else if (!a.ligar && tem) st.conditions = lista.filter(n => n !== a.condicao);
            else continue;
            texto.push(`${a.ligar ? '' : 'sem '}${a.condicao}`);
            continue;
          }
          if (a.campo === 'hp') M.setHp((Number(st.currentHp) || 0) + a.delta);
          else if (a.campo === 'en') M.setEnergy((Number(st.currentEnergy) || 0) + a.delta);
          else M.setSanity((Number(st.currentSanity ?? 100) || 0) + a.delta);
          texto.push(`${a.delta > 0 ? '+' : '−'}${Math.abs(a.delta)} ${a.campo === 'hp' ? 'HP' : a.campo === 'en' ? 'Energia' : 'Sanidade'}`);
        }
        // Com várias fichas abertas, salva e redesenha a janela desta ficha.
        FG.salvar?.(M); FG.render?.(M);
        await publicar(pid, M, true);
        if (texto.length) toast(`Mesa → ${M.state.name || 'sua ficha'}: ${texto.join(', ')}.`);
      } catch (e) { console.warn('[Contubernium] ajustes', e); }
      finally { conferindo = false; }
    }
    async function registrarRolagem(pid, lr) {
      const modo = fichaModo();
      if (modo === 'nao') return;
      try {
        if (lr.card) {
          // Rolagem com a conta aberta (macros.js): vai como cartão, com o alvo marcado na mesa.
          const { alvo, ...cartao } = lr.card;
          if (Array.isArray(lr.advantageDice)) cartao.vantagem = lr.advantageDice;
          await rpc('party_registrar_cartao', { personagem: pid, rotulo: lr.label || 'Rolagem', total: Math.round(Number(lr.total) || 0), modo, cartao, alvo: alvo?.entrada || null });
        } else {
          if (!Number.isFinite(Number(lr.die))) return;
          const extra = Array.isArray(lr.advantageDice) ? { vantagem: lr.advantageDice } : {};
          await rpc('party_registrar_rolagem', { personagem: pid, rotulo: lr.label || 'Rolagem', dado: Number(lr.die), modificador: Math.round(Number(lr.modifier) || 0), total: Math.round(Number(lr.total) || 0), modo, extra });
        }
        for (const m of T.pids.get(pid) || []) avisarMesa(m, { tipo: lr.card?.tipo === 'iniciativa' ? 'turno' : 'acta' });
        if (WM.isOpen('contubernium')) agendar(false);
      } catch (e) { console.warn('[Contubernium] rolagem', e); }
    }
    /* Painel flutuante da iniciativa: posição e minimizado ficam neste aparelho. */
    const CHAVE_INI_POS = 'party_ini_pos', CHAVE_INI_MIN = 'party_ini_min';
    const estreito = pt => !pt || pt.clientWidth < 760;
    function posicionarIni() {
      const pt = $('.pt.is-mesa', body), el = pt && $('.pt-ini', pt);
      if (!el) return;
      // Encaixada (padrão) ou tela estreita: fica no fluxo da página, sem coordenadas.
      if (estreito(pt) || pt.classList.contains('ini-encaixada')) { el.style.left = el.style.top = el.style.maxHeight = ''; return; }
      let pos = null;
      try { pos = JSON.parse(lerLocal(CHAVE_INI_POS, 'null')); } catch {}
      if (!pos) return;
      const topo = $('.pt-topo', pt);
      const minY = (topo?.offsetHeight || 0) + 8;
      const maxX = pt.clientWidth - el.offsetWidth - 8, maxY = pt.clientHeight - Math.min(el.offsetHeight, 120) - 8;
      el.style.left = Math.max(8, Math.min(pos.x, maxX)) + 'px';
      el.style.top = Math.max(minY, Math.min(pos.y, maxY)) + 'px';
      el.style.maxHeight = Math.max(160, pt.clientHeight - parseInt(el.style.top, 10) - 12) + 'px';
    }
    body.addEventListener('pointerdown', ev => {
      const barra = ev.target.closest('[data-pt-arrastar]');
      if (!barra || ev.target.closest('button') || ev.button !== 0) return;
      const pt = barra.closest('.pt'), el = barra.closest('.pt-ini');
      if (!el || estreito(pt)) return;
      ev.preventDefault();
      const r = el.getBoundingClientRect(), base = pt.getBoundingClientRect();
      const dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      // Arrastar a iniciativa encaixada solta o painel exatamente onde ele está.
      if (pt.classList.contains('ini-encaixada')) {
        pt.classList.remove('ini-encaixada');
        el.style.left = (r.left - base.left) + 'px';
        el.style.top = (r.top - base.top) + 'px';
      }
      el.classList.add('is-arrastando');
      barra.setPointerCapture?.(ev.pointerId);
      const mover = e => {
        el.style.left = Math.max(8, Math.min(e.clientX - base.left - dx, pt.clientWidth - el.offsetWidth - 8)) + 'px';
        el.style.top = Math.max(8, Math.min(e.clientY - base.top - dy, pt.clientHeight - 60)) + 'px';
        el.style.maxHeight = Math.max(160, pt.clientHeight - parseInt(el.style.top, 10) - 12) + 'px';
      };
      const soltar = () => {
        el.classList.remove('is-arrastando');
        barra.removeEventListener('pointermove', mover);
        const novo = !lerLocal(CHAVE_INI_POS, null);
        gravarLocal(CHAVE_INI_POS, JSON.stringify({ x: parseInt(el.style.left, 10), y: parseInt(el.style.top, 10) }));
        if (novo) render(); // acabou de soltar: mostra o botão de encaixar de volta
      };
      barra.addEventListener('pointermove', mover);
      barra.addEventListener('pointerup', soltar, { once: true });
      barra.addEventListener('pointercancel', soltar, { once: true });
    });
    // Teclado: com o foco na barra, as setas movem o painel.
    body.addEventListener('keydown', ev => {
      const barra = ev.target.closest?.('[data-pt-arrastar]');
      if (!barra || !/^Arrow/.test(ev.key)) return;
      const el = barra.closest('.pt-ini');
      if (!el || estreito(barra.closest('.pt'))) return;
      ev.preventDefault();
      const pt = barra.closest('.pt');
      if (pt.classList.contains('ini-encaixada')) {
        const r = el.getBoundingClientRect(), base = pt.getBoundingClientRect();
        pt.classList.remove('ini-encaixada');
        el.style.left = (r.left - base.left) + 'px';
        el.style.top = (r.top - base.top) + 'px';
      }
      const passo = ev.shiftKey ? 40 : 12;
      const x = parseInt(el.style.left, 10) + (ev.key === 'ArrowLeft' ? -passo : ev.key === 'ArrowRight' ? passo : 0);
      const y = parseInt(el.style.top, 10) + (ev.key === 'ArrowUp' ? -passo : ev.key === 'ArrowDown' ? passo : 0);
      gravarLocal(CHAVE_INI_POS, JSON.stringify({ x, y }));
      posicionarIni();
    });
    window.addEventListener('resize', () => { if (WM.isOpen('contubernium')) posicionarIni(); });

    /* Alvo: cada pessoa marca o seu, por mesa (fica neste aparelho). */
    const CHAVE_ALVO = 'party_alvo_';
    const MIRA = '<svg class="pt-mira" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.2"/><circle cx="8" cy="8" r="1.3"/><path d="M8 .8v3M8 12.2v3M.8 8h3M12.2 8h3"/></svg>';
    function alvoDaMesa() {
      if (!T.mesa) return null;
      let a = null;
      try { a = JSON.parse(lerLocal(CHAVE_ALVO + T.mesa, 'null')); } catch {}
      if (!a?.entrada) return null;
      // Some se o alvo saiu da iniciativa (ou o combate acabou).
      const e = (T.est?.id === T.mesa ? T.est.iniciativa || [] : null)?.find(x => x.id === a.entrada);
      if (T.est?.id === T.mesa && !e) { gravarLocal(CHAVE_ALVO + T.mesa, null); return null; }
      return e ? { entrada: e.id, nome: e.nome } : a;
    }
    function marcarAlvo(e) {
      if (!T.mesa) return;
      const atual = alvoDaMesa();
      gravarLocal(CHAVE_ALVO + T.mesa, e && atual?.entrada !== e.id ? JSON.stringify({ entrada: e.id, nome: e.nome }) : null);
      window.FichaGuia?.render?.();
    }
    const HOOKS = {
      // Alvo marcado na mesa aberta no Contubernium (a ficha leva no cartão da rolagem).
      alvo() { const f = fichaAberta(); return f && (T.pids.get(f.pid) || []).includes(T.mesa) ? alvoDaMesa() : null; },
      limparAlvo() { if (T.mesa) gravarLocal(CHAVE_ALVO + T.mesa, null); if (WM.isOpen('contubernium')) render(); },
      // A ficha aberta está em alguma mesa? (mostra o botão "Mostrar na mesa")
      naMesa() { const f = fichaAberta(); return !!(f && T.pids.has(f.pid)); },
      async mostrarCarta(c) {
        const f = fichaAberta();
        if (!f || !T.pids.has(f.pid)) { toast('Esta ficha não está em nenhuma mesa.'); return; }
        try {
          // Imagem que o jogador pôs na habilidade (fica na ficha como imagem embutida): vai reduzida.
          let arte = String(c.arte || '');
          if (arte.startsWith('data:image/')) arte = (await miniatura(arte, { w: 360, h: 360, max: 48000, cortar: false })) || '';
          else if (!/^(https:\/\/|assets\/)/.test(arte) || arte.length > 300) arte = '';
          await rpc('party_mostrar_carta', { personagem: f.pid, titulo: c.titulo || 'Habilidade', subtitulo: c.subtitulo || '', texto: String(c.texto || '').slice(0, 8000), custo: c.custo || '', arte });
          for (const m of T.pids.get(f.pid) || []) avisarMesa(m, { tipo: 'carta' });
          toast('Carta mostrada na mesa.');
          if (WM.isOpen('contubernium')) agendar(false);
        } catch (e) { toast(msgErro(e)); }
      },
      // Rolagens antigas da ficha não entram na Acta: só as feitas depois de abrir.
      aoCriarMotor(M) { vistos.add(M); if (M?.state?.lastRoll) M.state.lastRoll._pt = 1; },
      aoAbrir() { if (T.pids.size) verificarPendentes().then(publicarAberta); },
      aoSalvar(rec, M) {
        const pid = rec?.nuvem?.pid;
        if (!pid || rec.nuvem.dono !== uid() || !M) return;
        const lr = M.state?.lastRoll;
        if (!vistos.has(M)) { vistos.add(M); if (lr) lr._pt = 1; return; }
        if (!T.pids.has(pid)) return;
        if (lr && !lr._pt) { lr._pt = 1; registrarRolagem(pid, lr); }
        if (!T.pendentes.has(pid)) publicar(pid, M);
      }
    };
    const ligarFicha = () => { const FG = window.FichaGuia; if (FG && FG.party !== HOOKS) FG.party = HOOKS; };
    ligarFicha();
    setInterval(ligarFicha, 2000);

    /* ---------------------------------------------------------------- render */
    const hora = iso => { try { return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
    const nomeDeus = id => {
      const g = window.FichaGuia?.godDe?.(id);
      return g?.name || (id ? id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()) : '');
    };
    const arte = id => window.FichaGuia?.S?.D ? window.FichaGuia.arteDe(id) : 'assets/principia/hq/a-legio.webp';
    // Rótulos de estado pela barra (proposta, só leitura de tela).
    function estadoHp(pct) {
      if (pct == null) return '';
      if (pct === 0) return 'Caído';
      if (pct <= 30) return 'Gravemente ferido';
      if (pct <= 60) return 'Ferido';
      if (pct < 100) return 'Arranhado';
      return 'Ileso';
    }
    // Com "pid", a barra ganha o campo de ajuste igual ao da ficha (−7, +3, =20).
    function barra(campo, rotulo, pct, v, mx, pid) {
      if (pct == null) return `<div class="pt-bar pt-bar--${campo} is-vazia"><span class="pt-bar-k">${rotulo}</span><span class="pt-bar-t">—</span></div>`;
      const num = v != null ? `<b>${v}</b>/${mx}` : '';
      const nome = pid ? `aj-${pid}-${campo}` : '';
      const editor = pid ? `<form class="pt-bar-aj" data-pt-form="aj" data-campo="${campo}">
          <input name="${nome}" data-pt-aj value="${esc(T.rascunhos[nome] || '')}" inputmode="text" enterkeyhint="done" autocomplete="off" maxlength="8" placeholder="−7 / +3" aria-label="Ajustar ${rotulo}" title="Digite -7, +3 ou =20 e aperte Enter">
          <button type="submit" aria-label="Aplicar ajuste de ${rotulo}">✓</button>
        </form>` : '';
      return `<div class="pt-bar pt-bar--${campo}${pid ? ' is-edit' : ''}" role="group" aria-label="${rotulo}">
        <span class="pt-bar-k">${rotulo}</span><span class="pt-bar-t">${num}</span>${editor}
        <span class="pt-bar-trilho" role="meter" aria-label="${rotulo}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span></div>`;
    }
    // Quem está na vez e quem vem depois (para destacar nas cartas).
    function vezes() {
      const ini = T.est?.iniciativa || [];
      const i = ini.findIndex(e => e.id === T.est?.turno);
      return { atual: i >= 0 ? ini[i] : null, prox: ini.length > 1 && i >= 0 ? ini[(i + 1) % ini.length] : null };
    }
    function carta(c) {
      const sinc = c.sincronizada;
      const nums = 'hp' in c;
      const efx = (c.efeitos || []).map(e => `<span class="pt-efx" title="${esc(e.de ? 'de ' + e.de : '')}">${esc(e.nome)}${e.turnos ? `<small>${e.turnos}t</small>` : ''}</span>`).join('');
      // O Mestre ajusta qualquer carta; o jogador, as próprias (sem ir até a ficha).
      const ed = sinc && nums && (ehMestre() || c.meu) ? c.id : '';
      // Condições marcadas na iniciativa aparecem também na carta (só leitura).
      const entIni = (T.est?.iniciativa || []).find(e => e.personagem_id === c.id);
      const condsCarta = marcas(entIni || { personagem_id: c.id, duracoes: [] }, true);
      const { atual, prox } = vezes();
      const vez = atual?.personagem_id === c.id ? 'Na vez' : prox?.personagem_id === c.id ? 'Próximo' : '';
      const foto = c.foto || arte(c.divindade);
      return `<article class="pt-carta${c.meu ? ' is-minha' : ''}${c.hp_pct === 0 ? ' is-caida' : ''}${vez === 'Na vez' ? ' is-vez' : ''}" data-pid="${c.id}">
        <div class="pt-retrato${c.foto ? '' : ' is-arte'}" style="background-image:url('${esc(foto)}')">
          ${vez ? `<span class="pt-vez${vez === 'Na vez' ? ' is-agora' : ''}">${vez}</span>` : ''}
          ${sinc && c.hp_pct != null ? `<span class="pt-carta-estado">${estadoHp(c.hp_pct)}</span>` : ''}
          ${!c.foto ? `<span class="pt-carta-ini" aria-hidden="true">${esc((c.nome || '?').trim().charAt(0).toUpperCase())}</span>` : ''}
          <div class="pt-retrato-id">
            ${c.nivel != null ? `<span class="pt-nivel-selo" title="Nível ${c.nivel}">${c.nivel}</span>` : ''}
            <div><b title="${esc(c.nome)}">${esc(c.nome)}</b>
            <small>${esc([nomeDeus(c.divindade), c.jogador ? '@' + c.jogador : ''].filter(Boolean).join(' · '))}</small></div>
          </div>
        </div>
        ${sinc ? `<div class="pt-bars">
            ${barra('hp', 'HP', c.hp_pct, nums ? c.hp : null, c.hp_max, ed)}
            ${barra('en', 'Energia', c.en_pct, nums ? c.en : null, c.en_max, c.en_max > 0 ? ed : '')}
            ${barra('san', 'Sanidade', c.san_pct, nums ? c.san : null, 100, ed)}
          </div>
          ${condsCarta ? `<div class="pt-durs pt-carta-conds">${condsCarta}</div>` : ''}
          ${efx ? `<div class="pt-efxs">${efx}</div>` : ''}
          ${c.pendentes && nums ? `<p class="pt-carta-nota">${c.meu ? 'Abra a ficha para aplicar o ajuste.' : 'Ajuste aguardando a ficha do jogador.'}</p>` : ''}`
        : `<p class="pt-carta-nota">${c.meu ? 'Abra esta ficha em Minhas Fichas (na conta) para sincronizar.' : 'Ficha ainda não sincronizada.'}</p>`}
        ${ehMestre() || c.meu ? `<div class="pt-carta-acoes">
            <button class="os-btn os-btn--ghost" type="button" data-pt="ver-ficha">${c.meu ? 'Abrir ficha' : 'Ver ficha'}</button>
            ${ehMestre() ? `<button class="os-btn os-btn--ghost pt-icon-btn" type="button" data-pt="remover" aria-label="Tirar ${esc(c.nome)} da mesa" title="Tirar da mesa">${svg('close')}</button>` : ''}
          </div>` : ''}
      </article>`;
    }

    /* Condições (lista do Core, a mesma da ficha) e marcas com duração. */
    const condDe = id => (T.conds || []).find(c => c.id === id);
    async function carregarCondicoes() {
      if (T.conds || T.condsCarregando) return;
      T.condsCarregando = true;
      try {
        const D = window.FichaGuia?.S?.D || await window.FichaDados?.carregar?.();
        T.conds = (D?.system?.conditions || []).map(c => ({ id: c.id, nome: c.name, texto: c.mechanic || '' }));
      } catch (e) { console.warn('[Contubernium] condições', e); T.conds = []; }
      T.condsCarregando = false;
      if (WM.isOpen('contubernium')) render();
    }
    function marcas(e, soLer) {
      const tira = d => !soLer && (ehMestre() || e.meu || d.minha);
      return (e.duracoes || []).map(d => {
        const quando = d.fim === 'inicio' ? 'até o início do próximo turno' : d.fim === 'manual' ? 'até alguém tirar' : `${d.rodadas} ${d.rodadas === 1 ? 'rodada restante' : 'rodadas restantes'} (desconta no fim do turno)`;
        const info = condDe(d.condicao)?.texto;
        const selo = d.fim === 'inicio' ? '<b aria-hidden="true">↻</b>' : d.fim === 'rodadas' ? `<b>${d.rodadas}</b>` : '';
        return `<span class="pt-dur${d.condicao ? ' is-cond' : ''}" title="${esc((info ? info + '\n\n' : '') + quando[0].toUpperCase() + quando.slice(1))}">${esc(d.nome)} ${selo}${tira(d) ? `<button type="button" data-pt="dur-tirar" data-id="${d.id}" aria-label="Tirar ${esc(d.nome)}">×</button>` : ''}</span>`;
      }).join('') + daFicha(e);
    }
    // Condições marcadas na própria ficha do personagem (vêm no resumo): aparecem junto, sem duplicar.
    function daFicha(e) {
      const carta = e.personagem_id && (T.est?.cartas || []).find(c => c.id === e.personagem_id);
      const ja = new Set((e.duracoes || []).map(d => d.nome));
      return (carta?.condicoes || []).filter(n => !ja.has(n)).map(n => {
        const info = (T.conds || []).find(c => c.nome === n)?.texto;
        return `<span class="pt-dur is-cond is-ficha" title="${esc((info ? info + '\n\n' : '') + 'Marcada na ficha. Para tirar, desmarque na ficha.')}">${esc(n)}</span>`;
      }).join('');
    }
    function guardarCond(f) {
      if (!f) return;
      T.condRasc = { cond: f.cond?.value || '', livre: f.livre?.value || '', fim: f.fim?.value || 'rodadas', rodadas: f.rodadas?.value || '1' };
    }
    function formCondicao(ini) {
      const alvo = ini.find(e => e.id === T.condPara);
      if (!alvo) return '';
      if (!T.conds) { carregarCondicoes(); return '<p class="on-muted pt-ini-vazio">Carregando as condições…</p>'; }
      // O que já foi escolhido sobrevive às atualizações da mesa.
      const r = T.condRasc || {};
      const fim = r.fim || 'rodadas';
      const sel = (a, b) => a === b ? ' selected' : '';
      return `<form class="pt-cond" data-pt-form="cond" data-ini="${alvo.id}">
          <b class="pt-cond-tit">Condição em ${esc(alvo.nome)}</b>
          <select name="cond" aria-label="Condição"><option value="">Escolha a condição…</option>${T.conds.map(c => `<option value="${esc(c.id)}"${sel(c.id, r.cond)}>${esc(c.nome)}</option>`).join('')}</select>
          <input name="livre" maxlength="60" value="${esc(r.livre || '')}" placeholder="ou escreva (ex.: Bênção do Sol)" aria-label="Outra marca, escrita à mão">
          <select name="fim" aria-label="Quando termina">
            <option value="rodadas"${sel(fim, 'rodadas')}>Por rodadas</option>
            <option value="inicio"${sel(fim, 'inicio')}>Até o início do próximo turno</option>
            <option value="manual"${sel(fim, 'manual')}>Até alguém tirar</option>
          </select>
          <input name="rodadas" type="number" min="1" max="99" value="${esc(r.rodadas || '1')}" inputmode="numeric" aria-label="Rodadas" title="Desconta 1 no fim de cada turno de ${esc(alvo.nome)}"${fim !== 'rodadas' ? ' disabled' : ''}>
          <p class="pt-cond-desc" aria-live="polite">${esc(condDe(r.cond)?.texto || '')}</p>
          <div class="pt-painel-bts"><button class="os-btn" type="button" data-pt="cond-add" data-ini-alvo="${alvo.id}">Cancelar</button><button class="os-btn os-btn--primary" type="submit">Marcar</button></div>
        </form>`;
    }

    /* Trilho de iniciativa: todos veem a ordem, quem está na vez e a rodada. */
    function trilho() {
      const est = T.est;
      const ini = est.iniciativa || [];
      const mestre = ehMestre();
      const emCombate = est.rodada > 0;
      const aberta = !!est.ini_aberta;
      // Fica escondida até ser necessária: aparece com a iniciativa aberta, em combate,
      // ou quando o Mestre abre o painel para montar a ordem antes.
      if (!aberta && !emCombate && !(mestre && T.iniVer)) return '';
      const { atual, prox } = vezes();
      const minhaVez = emCombate && atual?.meu;
      const podeMexer = e => mestre || e.meu;
      const alvo = alvoDaMesa();
      const itens = ini.map(e => {
        const agora = emCombate && atual?.id === e.id, depois = emCombate && prox?.id === e.id;
        const hp = e.inimigo && e.hp_pct != null ? `<span class="pt-ini-hp" title="${'hp' in e ? `${e.hp}/${e.hp_max} HP` : estadoHp(e.hp_pct)}"><i style="width:${e.hp_pct}%"></i></span>` : '';
        const durs = marcas(e);
        return `<li class="pt-ini-item${agora ? ' is-agora' : ''}${depois ? ' is-prox' : ''}${e.inimigo ? ' is-inimigo' : ''}${e.oculto ? ' is-oculto' : ''}${e.meu ? ' is-meu' : ''}${alvo?.entrada === e.id ? ' is-alvo' : ''}" data-ini="${e.id}">
          <div class="pt-ini-top">
            ${podeMexer(e) ? `<button class="pt-ini-valor" type="button" data-pt="ini-valor" title="Mudar a iniciativa">${e.valor ?? '—'}</button>` : `<span class="pt-ini-valor">${e.valor ?? '—'}</span>`}
            <b title="${esc(e.nome)}">${esc(e.nome)}</b>
            ${agora ? '<span class="pt-ini-tag is-agora">Na vez</span>' : depois ? '<span class="pt-ini-tag">Próximo</span>' : ''}
            ${e.oculto ? '<span class="pt-ini-tag">oculto</span>' : ''}
          </div>
          ${hp}
          ${durs ? `<div class="pt-durs">${durs}</div>` : ''}
          <div class="pt-ini-acoes">
              <button type="button" data-pt="alvo" title="Marcar como alvo das suas rolagens" aria-label="Alvo: ${esc(e.nome)}"${alvo?.entrada === e.id ? ' aria-pressed="true" class="is-on"' : ''}>${MIRA}${alvo?.entrada === e.id ? ' alvo' : ''}</button>
              <button type="button" data-pt="cond-add" title="Marcar condição ou efeito com duração"${T.condPara === e.id ? ' aria-pressed="true" class="is-on"' : ''}>+ condição</button>
              ${mestre && e.inimigo ? `${'hp' in e && e.hp_max ? '<button type="button" data-pt="ini-hp">HP</button>' : ''}<button type="button" data-pt="ini-oculto">${e.oculto ? 'Revelar' : 'Ocultar'}</button>` : ''}
              ${podeMexer(e) ? '<button type="button" data-pt="ini-tirar" aria-label="Tirar da ordem">×</button>' : ''}
            </div>
        </li>`;
      }).join('');
      const fora = (est.cartas || []).filter(c => (c.meu || mestre) && !ini.some(e => e.personagem_id === c.id));
      const entrar = fora.length ? `<form class="pt-ini-entrar" data-pt-form="ini-entrar">
          <select name="pid" aria-label="Personagem">${fora.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select>
          <input name="valor" type="number" min="-99" max="999" inputmode="numeric" placeholder="Iniciativa" aria-label="Valor da iniciativa" required>
          <button class="os-btn" type="submit">Entrar na ordem</button>
          ${aberta ? '<small>ou role <b>Iniciativa</b> na ficha</small>' : ''}
        </form>` : '';
      const inimigo = mestre ? `<form class="pt-ini-inimigo" data-pt-form="ini-inimigo">
          <input name="nome" maxlength="40" placeholder="Inimigo" aria-label="Nome do inimigo" required>
          <input name="valor" type="number" min="-99" max="999" inputmode="numeric" placeholder="Inic." aria-label="Iniciativa do inimigo">
          <input name="hp" type="number" min="1" max="100000" inputmode="numeric" placeholder="HP" aria-label="HP do inimigo (opcional)">
          <label class="pt-check"><input type="checkbox" name="oculto"> oculto</label>
          <button class="os-btn" type="submit">Adicionar</button>
        </form>` : '';
      const coleta = mestre
        ? (aberta ? '<button class="os-btn os-btn--ghost" type="button" data-pt="ini-fechar" title="As rolagens da ficha param de entrar na ordem">Fechar coleta</button>'
                  : '<button class="os-btn" type="button" data-pt="ini-abrir" title="As rolagens de Iniciativa das fichas entram na ordem">Pedir iniciativa</button>')
        : '';
      const controles = mestre ? (emCombate
          ? `${coleta}<button class="os-btn os-btn--ghost" type="button" data-pt="ini-voltar" title="Voltar um turno">◀</button><button class="os-btn os-btn--primary" type="button" data-pt="ini-avancar">Próximo turno ▶</button><button class="os-btn os-btn--ghost on-btn-danger" type="button" data-pt="ini-encerrar">Encerrar</button>`
          : `${coleta}${ini.length ? '<button class="os-btn os-btn--primary" type="button" data-pt="ini-iniciar">Começar combate</button>' : ''}${!aberta ? `<button class="os-btn os-btn--ghost pt-icon-btn" type="button" data-pt="ini-ver" aria-label="Esconder a iniciativa" title="Esconder">${svg('close')}</button>` : ''}`)
        : minhaVez ? '<button class="os-btn os-btn--primary" type="button" data-pt="ini-avancar">Encerrar meu turno</button>' : '';
      const vezTxt = !emCombate ? '' : est.turno === -1 ? 'Vez de alguém oculto' : atual ? `Vez de <b>${esc(atual.nome)}</b>` : '';
      const meusFora = (est.cartas || []).filter(c => c.meu && !ini.some(e => e.personagem_id === c.id));
      const aviso = aberta ? `<p class="pt-ini-pedido">${mestre
          ? 'Iniciativa aberta: toda rolagem de <b>Iniciativa</b> feita nas fichas da mesa entra na ordem. Começar o combate fecha a coleta.'
          : meusFora.length ? `O Mestre pediu iniciativa: role <b>Iniciativa</b> na ficha de ${esc(meusFora.map(c => c.nome).join(', '))}.` : 'O Mestre pediu iniciativa. Se rolar de novo na ficha, o valor é trocado.'}</p>` : '';
      // Painel flutuante: arrasta pelo título (posição guardada neste aparelho) e minimiza.
      return `<section class="pt-ini${aberta ? ' is-coleta' : ''}" aria-label="Iniciativa">
        <div class="pt-ini-head">
          <div class="pt-ini-barra" data-pt-arrastar tabindex="0" aria-label="Mover o painel da iniciativa (arraste ou use as setas)" title="Arraste para mudar o painel de lugar">
            <span class="pt-ini-grip" aria-hidden="true"></span>
            <h3>Iniciativa</h3>
            <span class="pt-rodada${emCombate ? ' is-on' : aberta ? ' is-coleta' : ''}">${emCombate ? `Rodada ${est.rodada}` : aberta ? 'Coletando' : 'Fora de combate'}</span>
            <span class="pt-topo-esp"></span>
            ${lerLocal(CHAVE_INI_POS, null) ? `<button class="pt-ini-min" type="button" data-pt="ini-encaixar" aria-label="Encaixar a iniciativa ao lado da Acta" title="Encaixar ao lado da Acta">⇥</button>` : ''}
            <button class="pt-ini-min" type="button" data-pt="ini-min" aria-expanded="${T.iniMin ? 'false' : 'true'}" aria-label="${T.iniMin ? 'Abrir' : 'Minimizar'} a iniciativa" title="${T.iniMin ? 'Abrir' : 'Minimizar'}">${T.iniMin ? '▢' : '–'}</button>
          </div>
          ${vezTxt || alvo ? `<div class="pt-ini-info">${vezTxt ? `<span class="pt-ini-vez">${vezTxt}${prox && emCombate && est.turno !== -1 ? ` · depois, <b>${esc(prox.nome)}</b>` : ''}</span>` : ''}${alvo ? `<span class="pt-ini-vez">Seu alvo: <b>${esc(alvo.nome)}</b></span>` : ''}</div>` : ''}
          ${controles ? `<div class="pt-ini-ctrl">${controles}</div>` : ''}
        </div>
        ${aviso}
        ${ini.length ? `<ol class="pt-ini-lista">${itens}</ol>` : `<p class="on-muted pt-ini-vazio">${aberta ? 'Esperando as rolagens…' : 'Ninguém na ordem ainda.'}</p>`}
        ${formCondicao(ini)}
        ${entrar || inimigo ? `<div class="pt-ini-forms">${entrar}${inimigo}</div>` : ''}
      </section>`;
    }

    /* Cartas mostradas na mesa (habilidades da ficha). */
    function mesaCartas() {
      const lista = T.est?.mesa_cartas || [];
      if (!lista.length) return '';
      return `<section class="pt-mc" aria-label="Cartas na mesa">
        <div class="pt-mc-head"><h3>Na mesa</h3>${ehMestre() ? `<button class="pt-link" type="button" data-pt="mc-limpar" data-id="${lista[0].id}">Limpar a mesa</button>` : ''}</div>
        <ul class="pt-mc-lista">${lista.map(c => `<li class="pt-mc-carta" data-mc="${c.id}">
            ${cartaFicha(c)}
            ${ehMestre() || c.meu ? `<button type="button" class="pt-mc-x" data-pt="mc-tirar" aria-label="Tirar ${esc(c.titulo)} da mesa">×</button>` : ''}
          </li>`).join('')}</ul>
      </section>`;
    }
    // A carta na mesa com o mesmo visual da carta da ficha (arte, etiqueta, custo, nome e resumo).
    function cartaFicha(c) {
      const ativa = /^ativa\b/i.test(c.subtitulo || '');
      const custo = parseInt(String(c.custo || ''), 10);
      const propria = /^data:image\//.test(c.arte || '');
      const resumo = String(c.texto || '').split(/\n+/).map(l => l.trim()).find(l => l && !/^[▸•⚠]/.test(l) && !(l.length <= 48 && l === l.toUpperCase())) || '';
      return `<button type="button" class="fg-card pt-mcf${ativa ? ' is-active' : ''}" data-pt="mc-abrir" title="${esc(c.titulo)} · ${esc(c.personagem)}">
          ${c.arte ? `<span class="fg-card-art${propria ? ' is-own' : ''}"${ativa ? '' : ` style="--fg-tint:${TINTA_PASSIVA}"`}><img src="${esc(c.arte)}" alt=""${propria ? ' class="is-own"' : ''}></span>` : '<span class="fg-card-art pt-mc-semarte"></span>'}
          <span class="fg-card-tag">${ativa ? 'ATIVA' : 'PASSIVA'}</span>
          ${ativa && custo ? `<span class="fg-card-cost" title="Custo em Energia">${custo}</span>` : ''}
          <span class="fg-card-body"><b>${esc(c.titulo)}</b><small>${esc(resumo)}</small></span>
          <span class="pt-mc-dono">${esc(c.personagem)}</span>
        </button>`;
    }
    function modalCarta() {
      const c = (T.est?.mesa_cartas || []).find(x => x.id === T.cartaAberta);
      if (!c) return '';
      // A imagem segue a carta da mesa: mesmo recorte e mesma tinta (ativa vermelha, passiva dourada; arte própria sem tinta).
      const ativa = /^ativa\b/i.test(c.subtitulo || ''), propria = /^data:image\//.test(c.arte || '');
      return `<div class="pt-modal" data-pt="mc-fechar" role="presentation">
        <article class="pt-modal-carta" role="dialog" aria-modal="true" aria-label="${esc(c.titulo)}" tabindex="-1">
          ${c.arte ? `<div class="pt-modal-arte${propria ? ' is-own' : ''}${ativa ? '' : ' is-passiva'}"><img src="${esc(c.arte)}" alt=""></div>` : ''}
          <div class="pt-modal-corpo">
            <small>${esc(c.personagem)} · ${hora(c.criado_em)}</small>
            <h3>${esc(c.titulo)}</h3>
            ${c.subtitulo || c.custo ? `<p class="pt-modal-sub">${esc([c.subtitulo, c.custo].filter(Boolean).join(' · '))}</p>` : ''}
            <div class="pt-modal-texto">${textoCarta(c.texto)}</div>
          </div>
          <button class="os-btn" type="button" data-pt="mc-fechar">Fechar</button>
        </article>
      </div>`;
    }
    // Texto da carta: faixas de estaca ("▸ 30+ (atual): …"), itens ("• Rótulo: …"), avisos (⚠),
    // títulos em maiúsculas e parágrafos. Linhas seguidas do mesmo tipo ficam juntas.
    function textoCarta(t) {
      const linhas = String(t || 'Sem texto.').split(/\n+/).map(l => l.trim()).filter(Boolean);
      const out = [];
      let grupo = null, itens = [];
      const fechar = () => {
        if (!grupo) return;
        out.push(grupo === 'faixa' ? `<div class="pt-faixas">${itens.join('')}</div>` : grupo === 'aviso' ? `<ul class="pt-cavisos">${itens.join('')}</ul>` : `<ul class="pt-citens">${itens.join('')}</ul>`);
        grupo = null; itens = [];
      };
      const abrir = g => { if (grupo !== g) { fechar(); grupo = g; } };
      for (const l of linhas) {
        let m;
        if ((m = l.match(/^▸\s*(.+?)(\s\(atual\))?:\s*(.*)$/))) {
          abrir('faixa');
          itens.push(`<div class="pt-faixa${m[2] ? ' is-atual' : ''}"><b>${esc(m[1])}${m[2] ? '<small>atual</small>' : ''}</b><span>${esc(m[3])}</span></div>`);
        } else if ((m = l.match(/^•\s*(.*)$/))) {
          abrir('item');
          const r = m[1].match(/^([^:]{1,60}):\s+(.+)$/);
          itens.push(r ? `<li><b>${esc(r[1])}</b> ${esc(r[2])}</li>` : `<li>${esc(m[1])}</li>`);
        } else if ((m = l.match(/^⚠\s*(.*)$/))) {
          abrir('aviso');
          itens.push(`<li>${esc(m[1])}</li>`);
        } else if (l.length <= 48 && l === l.toUpperCase() && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(l)) {
          fechar(); out.push(`<h4 class="pt-ch">${esc(l)}</h4>`);
        } else {
          fechar(); out.push(`<p>${esc(l)}</p>`);
        }
      }
      fechar();
      return out.join('');
    }

    function termoTxt(t, i) {
      const mant = new Set(Array.isArray(t.mantidos) ? t.mantidos : t.dados.map((_, k) => k + 1));
      const um20 = t.faces === 20 && mant.size === 1 ? t.dados[[...mant][0] - 1] : null;
      const nat = um20 === 20 ? ' is-nat20' : um20 === 1 ? ' is-nat1' : '';
      const dados = t.dados.map((v, k) => mant.has(k + 1) ? String(v) : `<s>${v}</s>`).join(', ');
      return `${i || t.sinal < 0 ? (t.sinal < 0 ? ' − ' : ' + ') : ''}<span class="pt-dados${nat}">${t.qtd}d${t.faces}${esc(t.regra || '')} [${dados}]</span>`;
    }
    function dadosTxt(d) {
      if (!d) return '';
      if (Array.isArray(d.repeticoes)) return d.repeticoes.map((r, i) => `<span class="pt-rep"><b>${r.total}</b> ← ${dadosTxt(r)}</span>`).join('');
      if (!Array.isArray(d.termos)) return '';
      const partes = d.termos.map(termoTxt).join('');
      const mod = d.mod ? ` ${d.mod < 0 ? '−' : '+'} ${Math.abs(d.mod)}` : '';
      const vant = Array.isArray(d.extra?.vantagem) ? ` <small>(vantagem: ${d.extra.vantagem.join(' e ')})</small>` : '';
      return `${partes}${mod}${vant}`;
    }
    // Conta aberta do cartão da ficha: d20 13 + 4 base + 3 Efeitos recebidos + 1 Herança.
    function contaTxt(d) {
      return d.partes.slice(0, 16).map((p, i) => {
        const v = Number(p.valor) || 0;
        const nat = p.d20 && !d.vantagem ? (v === 20 || d.critico ? ' is-nat20' : d.falha ? ' is-nat1' : '') : '';
        return `<span class="pt-conta-p${nat}"${p.titulo || p.nota ? ` title="${esc(p.titulo || p.nota)}"` : ''}>${i ? (v < 0 ? '− ' : '+ ') : ''}<b>${i ? Math.abs(v) : v}</b> ${esc(p.rotulo || '')}${p.dados ? ` <small>${esc(p.dados)}</small>` : ''}</span>`;
      }).join('');
    }
    // Marcas (crítico, alvo) e botões do cartão: rolar o dano e aplicar no alvo.
    function cartaoExtras(a) {
      const d = a.dados || {};
      const tags = [
        d.critico ? '<span class="pt-ct pt-ct--crit">Crítico</span>' : '',
        d.falha ? '<span class="pt-ct pt-ct--falha">1 natural</span>' : '',
        d.alvo?.nome ? `<span class="pt-ct pt-ct--alvo">→ ${esc(d.alvo.nome)}</span>` : ''
      ].join('');
      const bts = [];
      const f = fichaAberta();
      if (d.tipo === 'ataque' && d.arma?.id && a.meu && f && f.pid === a.personagem_id && window.FichaGuia?.rolarDano) {
        bts.push(`<button class="os-btn" type="button" data-pt="ct-dano">Rolar dano${d.critico ? ' (crítico)' : ''}</button>`);
      }
      const aplicavel = d.alvo?.entrada && typeof d.total === 'number' && d.tipo !== 'ataque' && d.tipo !== 'iniciativa' && d.tipo !== 'defesa';
      if (aplicavel) {
        if ('aplicado' in d) bts.push(`<span class="pt-ct pt-ct--ok">Aplicado: ${d.aplicado < 0 ? '−' : '+'}${Math.abs(d.aplicado)} HP</span>`);
        else {
          const alvoE = (T.est?.iniciativa || []).find(e => e.id === d.alvo.entrada);
          if (ehMestre() || alvoE?.meu) bts.push(
            `<button class="os-btn os-btn--primary" type="button" data-pt="ct-aplicar" data-f="1" title="Tira ${d.total} HP de ${esc(d.alvo.nome)}">Aplicar −${d.total}</button>`,
            `<button class="os-btn" type="button" data-pt="ct-aplicar" data-f="0.5" title="Metade (arredonda para baixo)">½</button>`,
            `<button class="os-btn" type="button" data-pt="ct-aplicar" data-f="2" title="Dobro">×2</button>`,
            `<button class="os-btn" type="button" data-pt="ct-aplicar" data-f="-1" title="Cura ${d.total} HP">Curar</button>`);
        }
      }
      return tags || bts.length ? `<div class="pt-ct-linha">${tags}${bts.length ? `<span class="pt-ct-bts">${bts.join('')}</span>` : ''}</div>` : '';
    }
    // Campo único da Acta, como no Roll20: texto vira mensagem; dados viram rolagem.
    // Rola quando começa com uma expressão de dados ("1d20+5 Ataque") ou com /r ("/r 2d6 dano").
    function formEntrada(cartas, meus) {
      const mestre = ehMestre();
      const quem = mestre ? [['', 'Mestre'], ...cartas.map(c => [c.id, c.nome])] : [...meus.map(c => [c.id, c.nome]), ['', 'Fora do personagem']];
      if (!quem.some(([id]) => id === T.fala.pid)) T.fala.pid = quem[0]?.[0] ?? '';
      const alvo = alvoDaMesa();
      return `<form class="pt-entrada" data-pt-form="entrada">
          ${alvo ? `<p class="pt-rolar-alvo">${MIRA} Alvo das rolagens: <b>${esc(alvo.nome)}</b></p>` : ''}
          <div class="pt-entrada-opcoes">
            ${quem.length > 1 ? `<select name="pid" aria-label="Como você fala e rola">${opcoes(quem, T.fala.pid)}</select>` : ''}
            <select name="modo" aria-label="Quem vê as rolagens" title="Quem vê as rolagens">${opcoes(MODOS, T.rolar.modo)}</select>
            ${mestre ? '<label class="pt-check" title="Destaca a mensagem como aviso do Mestre"><input type="checkbox" name="aviso"> aviso</label>' : ''}
          </div>
          <div class="pt-entrada-linha">
            <input name="texto" value="${esc(T.fala.texto)}" maxlength="500" placeholder="Mensagem, ou 1d20+5 para rolar" aria-label="Mensagem ou rolagem" title="Escreva para conversar. Para rolar: 1d20+5 Ataque, 2d20kh1+5 (vantagem), 2d20kl1 (desvantagem), 2#1d20+5, ou /r 1d20" autocomplete="off" enterkeyhint="send">
            <button class="os-btn os-btn--primary" type="submit"${T.ocupado ? ' disabled' : ''}>Enviar</button>
          </div>
        </form>`;
    }
    const TERMO_DADO = String.raw`(?:\d*\s*d\s*\d+(?:\s*(?:k[hl]?|d[hl])\s*\d+)?|\d+)`;
    const RE_ROLAGEM = new RegExp(String.raw`^((?:\d{1,2}\s*#\s*)?${TERMO_DADO}(?:\s*[+\-−–]\s*${TERMO_DADO})*)(?:\s+([\s\S]*))?$`, 'i');
    function lerEntrada(bruto) {
      let s = String(bruto || '').trim(), forcado = false;
      const cmd = s.match(/^\/(?:r|roll|rolar)\b\s*([\s\S]*)$/i);
      if (cmd) { s = cmd[1].trim(); forcado = true; }
      const m = s.match(RE_ROLAGEM);
      if (m && (forcado || /d\s*\d/i.test(m[1]))) return { rolar: true, expr: normalizarExpr(m[1]), rotulo: (m[2] || '').trim().slice(0, 80) };
      if (forcado) return { rolar: true, expr: '1d20', rotulo: s.slice(0, 80) };
      return { rolar: false, texto: String(bruto || '').trim() };
    }
    // Escritas comuns viram o formato do rolador: "D20 + 5" → "1d20+5", "−2" → "-2", "2 d6" → "2d6".
    function normalizarExpr(s) {
      return String(s || '').replace(/\s+/g, '').replace(/[−–—]/g, '-').toLowerCase()
        .replace(/(^|[+\-#])d(\d)/g, (_, a, b) => `${a}1d${b}`);
    }
    // 1d20+5 → 2d20kh1+5 (vantagem) ou 2d20kl1+5 (desvantagem).
    function comVantagem(expr, k) {
      const e = String(expr || '').replace(/\s/g, '').replace(/^\d{1,2}#/, '');
      const m = e.match(/^\d*d20(?:k[hl]?\d+|d[hl]\d+)?(.*)$/i);
      const resto = m ? m[1] : (e.match(/([+-]\d+)$/)?.[1] || '');
      return `2d20${k}1${resto}`;
    }
    function entrada(a) {
      // Sem personagem: é o Mestre, a não ser que o autor seja um dos jogadores da mesa (aí mostra o @).
      const deJogador = !a.personagem && a.autor && !(a.meu && ehMestre()) && (T.est?.cartas || []).some(c => c.jogador === a.autor);
      const quem = a.personagem || (deJogador ? '@' + a.autor : 'Mestre');
      if (a.tipo === 'rolagem') {
        const modo = a.modo !== 'publica' ? `<span class="pt-modo pt-modo--${a.modo}">${MODO_ROTULO[a.modo]}${a.revelada ? ' · revelada' : ''}</span>` : '';
        const revelar = !a.revelada && a.modo !== 'publica' && ((ehMestre() && a.modo !== 'propria') || (a.meu && a.modo !== 'cega'));
        return `<li class="pt-ent pt-ent--rolagem" data-ent="${a.id}">
          <div class="pt-ent-top"><b>${esc(quem)}</b>${a.texto ? `<span>· ${esc(a.texto)}</span>` : ''}${a.origem === 'ficha' ? '<span class="pt-tag">da ficha</span>' : ''}${modo}<time>${hora(a.criado_em)}</time></div>
          ${a.oculto ? '<div class="pt-ent-res is-oculto">Rolagem cega · só o Mestre vê o resultado.</div>'
            : `<div class="pt-ent-res"><span class="pt-total">${esc(String(a.dados?.total ?? '?'))}</span><span class="pt-ent-dados">${Array.isArray(a.dados?.partes) ? contaTxt(a.dados) : dadosTxt(a.dados)}</span></div>
               ${cartaoExtras(a)}`}
          ${revelar ? '<button class="pt-link" type="button" data-pt="revelar">Revelar para a mesa</button>' : ''}
        </li>`;
      }
      if (a.tipo === 'ajuste') {
        const d = a.dados || {};
        const campo = ({ hp: 'HP', en: 'Energia', san: 'Sanidade' })[d.campo] || '';
        const valor = typeof d.delta === 'number' ? `<span class="pt-delta ${d.delta < 0 ? 'is-neg' : 'is-pos'}">${d.delta < 0 ? '−' : '+'}${Math.abs(d.delta)} ${campo}</span>` : '';
        return `<li class="pt-ent pt-ent--ajuste"><div class="pt-ent-top"><span>${esc(a.texto)}</span>${valor}<time>${hora(a.criado_em)}</time></div>${d.motivo ? `<small class="pt-ent-mot">${esc(d.motivo)}</small>` : ''}</li>`;
      }
      if (a.tipo === 'fala') {
        const quemFala = quem;
        return `<li class="pt-ent pt-ent--fala${a.meu ? ' is-minha' : ''}"><div class="pt-ent-top"><b>${esc(quemFala)}</b>${a.personagem && a.autor ? `<small>@${esc(a.autor)}</small>` : ''}<time>${hora(a.criado_em)}</time></div><p>${esc(a.texto)}</p></li>`;
      }
      if (a.tipo === 'aviso') return `<li class="pt-ent pt-ent--aviso"><div class="pt-ent-top"><b>Mestre</b><time>${hora(a.criado_em)}</time></div><p>${esc(a.texto)}</p></li>`;
      return `<li class="pt-ent pt-ent--entrada"><span>${esc(a.texto)}</span><time>${hora(a.criado_em)}</time></li>`;
    }
    function opcoes(lista, atual) { return lista.map(([v, r]) => `<option value="${v}"${v === atual ? ' selected' : ''}>${esc(r)}</option>`).join(''); }

    function telaVazia(titulo, texto, extra = '') {
      return `<div class="on-empty pt-vazio"><span class="on-empty-seal" aria-hidden="true"></span><h2>${titulo}</h2><p>${texto}</p>${extra}</div>`;
    }
    function render() {
      // Com o corretor do celular no meio de uma palavra, refazer a tela quebra a palavra e joga o cursor
      // para o começo: a atualização espera a palavra terminar (fimComposicao).
      if (T.compondo) { T.renderAdiado = true; return; }
      if (!uid() || !membro()) { body.innerHTML = telaVazia('Mesa', 'Entre com o Discord em <b>Minha Conta</b> para ver a sua mesa.', '<button class="os-btn os-btn--primary" type="button" data-app="conta">Abrir Minha Conta</button>'); return; }
      if (!T.info) { body.innerHTML = T.erro ? telaVazia('Não consegui abrir', esc(T.erro), '<button class="os-btn" type="button" data-pt="recarregar">Tentar de novo</button>') : '<div class="on-loading"><span class="on-spin"></span>Carregando o contubernium…</div>'; return; }
      if (!T.info.liberada) { body.innerHTML = telaVazia('Em preparação', 'A Mesa ainda está em teste e vai ser liberado em breve.'); return; }
      const mesas = T.info.mesas || [];
      const foco = document.activeElement && body.contains(document.activeElement) ? document.activeElement.getAttribute('name') || document.activeElement.dataset.ptFoco : null;
      // Cursor e seleção do campo em uso: o campo novo nasce com o cursor no começo.
      const ativoEl = foco ? document.activeElement : null;
      let selAntes = null;
      try { if (ativoEl && typeof ativoEl.selectionStart === 'number') selAntes = [ativoEl.selectionStart, ativoEl.selectionEnd, ativoEl.selectionDirection || 'none', ativoEl.scrollLeft]; } catch {}
      // O campo da Acta (conversa e rolagem) é o mesmo elemento entre as atualizações.
      const entradaViva = $('[data-pt-form="entrada"] [name="texto"]', body);
      const topo = `<header class="pt-topo">
          ${mesas.length ? `<label class="pt-mesa-sel"><select data-pt-mesa aria-label="Mesa">${mesas.map(m => `<option value="${m.id}"${m.id === T.mesa ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}</select></label>` : '<b class="pt-mesa-nome">Nenhuma mesa</b>'}
          <span class="pt-topo-esp"></span>
          ${T.info.eh_dono ? `<label class="pt-nivel" title="Quem vê a Mesa"><span>Visível para</span><select data-pt-nivel>${opcoes(NIVEIS, T.info.nivel)}</select></label>` : ''}
          ${T.info.pode_criar ? `<button class="os-btn os-btn--ghost" type="button" data-pt="painel" data-p="nova">Nova mesa</button>` : ''}
          ${T.est && T.est.id === T.mesa && ehMestre() ? `<button class="os-btn os-btn--ghost on-btn-danger" type="button" data-pt="apagar-mesa" title="Apaga esta mesa de vez, para todos">Apagar mesa</button>` : ''}
          <button class="os-btn os-btn--ghost pt-icon-btn" type="button" data-pt="recarregar" aria-label="Atualizar" title="Atualizar"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19 4.5V8h-3.5"/></svg></button>
        </header>`;
      const painelNova = T.painel === 'nova' ? `<form class="pt-painel" data-pt-form="nova"><label class="on-field"><span>Nome da mesa</span><input name="nome" maxlength="60" required placeholder="Ex.: Patrulha de Nazzano"></label><div class="pt-painel-bts"><button class="os-btn" type="button" data-pt="painel" data-p="">Cancelar</button><button class="os-btn os-btn--primary" type="submit">Criar mesa</button></div></form>` : '';
      if (!mesas.length || !T.est) {
        body.innerHTML = `<div class="pt">${topo}${painelNova}${telaVazia(mesas.length ? 'Carregando…' : 'Nenhuma mesa ainda', T.info.pode_criar ? 'Crie uma mesa e adicione os personagens da party.' : 'Quando um Mestre colocar um personagem seu numa mesa, ela aparece aqui.')}</div>`;
        return;
      }
      const est = T.est;
      const cartas = est.cartas || [];
      const meus = cartas.filter(c => c.meu);
      if (!T.rolar.pid || !cartas.some(c => c.id === T.rolar.pid && (c.meu || ehMestre()))) T.rolar.pid = meus[0]?.id || '';
      const quemRola = ehMestre() ? [['', 'Mestre'], ...cartas.map(c => [c.id, c.nome])] : meus.map(c => [c.id, c.nome]);
      const add = T.painel === 'add' && ehMestre() ? painelAdicionar(cartas) : '';
      const cena = T.painel === 'cena' && ehMestre() ? `<form class="pt-painel" data-pt-form="cena"><label class="on-field on-field--wide"><span>Cena</span><input name="cena" maxlength="400" value="${esc(est.cena || '')}" placeholder="Onde a party está agora"></label><label class="on-field"><span>Nome da mesa</span><input name="nome" maxlength="60" value="${esc(est.nome)}"></label><div class="pt-painel-bts"><button class="os-btn on-btn-danger os-btn--ghost" type="button" data-pt="apagar-mesa">Apagar mesa</button><span class="pt-topo-esp"></span><button class="os-btn" type="button" data-pt="painel" data-p="">Cancelar</button><button class="os-btn os-btn--primary" type="submit">Salvar</button></div></form>` : '';
      // A tela é refeita a cada atualização: guarda a rolagem do lado esquerdo e da Acta.
      const esqAntes = $('.pt-esq', body)?.scrollTop || 0;
      const ptAntes = $('.pt.is-mesa', body)?.scrollTop || 0; // no celular quem rola é a mesa inteira
      const actaEl = $('.pt-acta-lista', body);
      const actaNoFim = !actaEl || actaEl.scrollHeight - actaEl.scrollTop - actaEl.clientHeight < 40;
      const actaAntes = actaEl?.scrollTop || 0;
      const trilhoHtml = trilho();
      const solto = !!lerLocal(CHAVE_INI_POS, null);
      body.innerHTML = `<div class="pt is-mesa${T.iniMin ? ' ini-min' : ''}${trilhoHtml && !solto ? ' ini-encaixada' : ''}">
        ${topo}
        <div class="pt-esq">
        ${painelNova}${add}${cena}
        <div class="pt-cabeca">
        <div class="pt-cena">
          <div><small>${ehMestre() ? 'Você é o Mestre desta mesa' : 'Cena'}</small><p>${est.cena ? esc(est.cena) : '<span class="on-muted">Sem cena definida.</span>'}</p></div>
          ${ehMestre() || meus.length ? `<div class="pt-cena-bts">
            ${meus.length ? `<button class="os-btn${T.painel === 'mostrar' ? ' is-on' : ''}" type="button" data-pt="mostrar-painel" title="Escolha uma habilidade da sua ficha e mostre para a mesa">Mostrar carta</button>` : ''}
            ${ehMestre() && !est.ini_aberta && !(est.rodada > 0) ? `<button class="os-btn${T.iniVer ? ' is-on' : ''}" type="button" data-pt="ini-ver" aria-pressed="${T.iniVer}">Iniciativa</button>` : ''}
            ${ehMestre() ? `<button class="os-btn os-btn--ghost" type="button" data-pt="painel" data-p="cena">Editar</button><button class="os-btn os-btn--primary" type="button" data-pt="painel" data-p="add">Adicionar personagem</button>` : ''}
          </div>` : ''}
        </div>
        ${mesaCartas()}
        </div>
        ${T.painel === 'mostrar' && meus.length ? painelMostrar(meus) : ''}
          <section class="pt-campo" aria-label="Party">
            <div class="pt-cartas">${cartas.length ? cartas.map(carta).join('') : '<p class="on-muted pt-sem-cartas">Nenhum personagem na mesa.</p>'}</div>
          </section>
        </div>
          <aside class="pt-acta" aria-label="Acta Diurna">
            <div class="pt-acta-head"><h3>Acta Diurna</h3>
              ${meus.length ? `<label class="pt-ficha-modo" title="O que acontece com as rolagens que você faz na ficha"><span>Rolagens da ficha</span><select data-pt-fichamodo>${opcoes([['publica', 'Pública'], ['mestre', 'Para o Mestre'], ['nao', 'Não enviar']], fichaModo())}</select></label>` : ''}
            </div>
            <ol class="pt-acta-lista">${T.acta.length ? T.acta.map(entrada).join('') : '<li class="pt-ent pt-ent--entrada"><span>Nada registrado ainda.</span></li>'}</ol>
            ${formEntrada(cartas, meus)}
          </aside>
        ${trilhoHtml}
        ${modalCarta()}
      </div>`;
      const esq = $('.pt-esq', body);
      if (esq) esq.scrollTop = esqAntes;
      const ptEl = $('.pt.is-mesa', body);
      if (ptEl) ptEl.scrollTop = ptAntes;
      const lista = $('.pt-acta-lista', body);
      // Só desce para a última entrada se a pessoa já estava no fim (não atrapalha quem lê o histórico).
      if (lista) lista.scrollTop = actaNoFim ? lista.scrollHeight : actaAntes;
      posicionarIni();
      const entradaNova = $('[data-pt-form="entrada"] [name="texto"]', body);
      if (entradaViva && entradaNova) {
        if (entradaViva.value !== T.fala.texto) entradaViva.value = T.fala.texto;
        entradaNova.replaceWith(entradaViva);
      }
      if (foco) {
        const el = $(`[name="${foco}"]`, body);
        if (el) {
          el.focus({ preventScroll: true });
          if (selAntes && typeof el.selectionStart === 'number') {
            const fimTxt = String(el.value || '').length;
            try { el.setSelectionRange(Math.min(selAntes[0], fimTxt), Math.min(selAntes[1], fimTxt), selAntes[2]); el.scrollLeft = selAntes[3]; } catch {}
          }
        }
      }
      if (T.cartaAberta) $('.pt-modal-carta', body)?.focus();
    }
    // Escolher uma habilidade da ficha aberta e mostrar na mesa (sem sair do Contubernium).
    function painelMostrar(meus) {
      const f = fichaAberta();
      const naMesa = f && meus.some(c => c.id === f.pid);
      const fechar = '<button class="os-btn" type="button" data-pt="painel" data-p="">Fechar</button>';
      if (!naMesa) {
        return `<div class="pt-painel pt-mostrar"><p>${f ? `A ficha aberta (<b>${esc(f.M.state?.name || f.rec.nome || 'sem nome')}</b>) não está nesta mesa.` : 'Abra a ficha do seu personagem para escolher uma carta.'} Abra a ficha de ${esc(meus.map(c => c.nome).join(' ou '))}.</p>
          <div class="pt-painel-bts">${fechar}<button class="os-btn os-btn--primary" type="button" data-pt="abrir-ficha">Abrir a ficha</button></div></div>`;
      }
      const lista = window.FichaGuia?.cartasDaFicha?.() || [];
      if (!lista.length) return `<div class="pt-painel pt-mostrar"><p>Esta ficha não tem habilidades liberadas ainda.</p><div class="pt-painel-bts">${fechar}</div></div>`;
      const grupo = (rot, itens) => itens.length ? `<optgroup label="${rot}">${itens.map(a => `<option value="${esc(a.key)}">${esc(a.nome)}${a.meta ? ' · ' + esc(a.meta) : ''}</option>`).join('')}</optgroup>` : '';
      return `<form class="pt-painel pt-mostrar" data-pt-form="mostrar">
          <label class="on-field on-field--wide"><span>Carta de ${esc(f.M.state?.name || 'sua ficha')}</span>
            <select name="carta" required>${grupo('Na mão', lista.filter(a => a.mao))}${grupo('Ativas', lista.filter(a => !a.mao && a.tipo === 'ativa'))}${grupo('Passivas', lista.filter(a => !a.mao && a.tipo !== 'ativa'))}</select></label>
          <div class="pt-painel-bts">${fechar}<button class="os-btn os-btn--primary" type="submit">Mostrar na mesa</button></div>
        </form>`;
    }
    function painelAdicionar(cartas) {
      const dentro = new Set(cartas.map(c => c.id));
      const termo = T.busca.trim().toLowerCase();
      const lista = (T.todos || []).filter(p => !dentro.has(p.id) && (!termo || `${p.nome} ${p.arroba}`.toLowerCase().includes(termo))).slice(0, 40);
      return `<div class="pt-painel">
        <div class="pt-painel-head"><b>Adicionar personagem</b><button class="os-btn os-btn--ghost" type="button" data-pt="painel" data-p="">Fechar</button></div>
        <input class="pt-busca" data-pt-busca data-pt-foco="busca" value="${esc(T.busca)}" placeholder="Buscar por nome ou @" aria-label="Buscar personagem">
        ${T.todos == null ? '<div class="on-loading"><span class="on-spin"></span>Carregando personagens…</div>'
          : lista.length ? `<ul class="pt-add-lista">${lista.map(p => `<li><span><b>${esc(p.nome)}</b><small>${esc([nomeDeus(p.divindade), p.arroba ? '@' + p.arroba : ''].filter(Boolean).join(' · '))}</small></span><button class="os-btn" type="button" data-pt="adicionar" data-id="${p.id}">Adicionar</button></li>`).join('')}</ul>`
          : '<p class="on-muted">Nenhum personagem encontrado.</p>'}
      </div>`;
    }
    async function carregarTodos() {
      const c = sb();
      try {
        const [{ data: ps, error: e1 }, { data: pf, error: e2 }] = await Promise.all([
          c.from('personagens').select('id,nome,divindade,jogador_id').is('excluido_em', null).not('jogador_id', 'is', null).order('nome'),
          c.from('perfis').select('id,discord_usuario')
        ]);
        if (e1 || e2) throw e1 || e2;
        const ar = new Map((pf || []).map(p => [p.id, p.discord_usuario || '']));
        T.todos = (ps || []).map(p => ({ ...p, arroba: ar.get(p.jogador_id) || '' }));
      } catch (e) { T.todos = []; toast(msgErro(e)); }
      if (WM.isOpen('contubernium')) render();
    }

    /* ---------------------------------------------------------------- ações */
    async function feito(fn, ok, avisar) {
      try {
        await fn();
        if (ok) toast(ok);
        if (avisar && T.mesa) avisarMesa(T.mesa, avisar);
        await recarregar(true);
      } catch (e) { toast(msgErro(e)); }
    }
    body.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-pt]');
      if (!b) return;
      const act = b.dataset.pt;
      const pid = b.closest('[data-pid]')?.dataset.pid;
      if (act === 'recarregar') { await carregarMesas(); return recarregar(true); }
      if (act === 'painel') {
        T.painel = b.dataset.p || null;
        if (T.painel === 'add' && T.todos == null) carregarTodos();
        render();
        $('.pt-painel input', body)?.focus();
        return;
      }
      if (act === 'adicionar') return feito(() => rpc('party_adicionar', { mesa: T.mesa, personagem: b.dataset.id }), 'Personagem adicionado.', { tipo: 'membros' }).then(() => carregarMesas());
      if (act === 'remover') {
        const c = T.est?.cartas?.find(x => x.id === pid);
        if (!confirm(`Tirar ${c?.nome || 'este personagem'} da mesa?`)) return;
        return feito(() => rpc('party_remover', { mesa: T.mesa, personagem: pid }), 'Personagem tirado da mesa.', { tipo: 'membros' }).then(() => carregarMesas());
      }
      if (act === 'arquivar') {
        if (!confirm('Arquivar esta mesa? Ela some da lista de todos.')) return;
        T.painel = null;
        return feito(() => rpc('party_editar_mesa', { mesa: T.mesa, arquivar: true }), 'Mesa arquivada.', { tipo: 'membros' }).then(async () => { T.mesa = null; await carregarMesas(); await recarregar(true); });
      }
      if (act === 'apagar-mesa') {
        const nome = T.est?.nome || 'esta mesa';
        if (!confirm(`Apagar a mesa "${nome}" de vez?\n\nSome para todos, junto com a Acta, a iniciativa, as condições e as cartas mostradas. Não dá para desfazer.\nAs fichas dos personagens não mudam.`)) return;
        const id = T.mesa;
        T.painel = null;
        try {
          await rpc('party_apagar_mesa', { mesa: id });
          avisarMesa(id, { tipo: 'membros' });
          toast('Mesa apagada.');
          T.mesa = null; T.est = null; T.acta = []; T.ultimo = 0;
          gravarLocal(CHAVE_MESA, null);
          await carregarMesas(); await recarregar(true);
        } catch (e) { toast(msgErro(e)); }
        return;
      }
      if (act === 'ver-ficha') {
        try {
          const FG = window.FichaGuia;
          if (!FG?.mostrar) await A.openUtil('ficha', null);
          // Personagem meu: abre a ficha de verdade (dá para rolar e mostrar cartas), não a cópia só de leitura.
          // Se ela já estiver aberta em alguma janela, essa janela vem para a frente.
          // A lista de fichas deste aparelho só existe depois da carga: sem isto, a minha própria ficha abriria como consulta.
          if (T.est?.cartas?.find(x => x.id === pid)?.meu) await FG.carregarDados?.();
          const local = (FG?.S?.lista || []).find(r => r.nuvem?.pid === pid && r.nuvem?.dono === uid());
          if (local) {
            if (FG.mostrar) await FG.mostrar(local.id);
            else if (FG.S.rec?.id !== local.id) await FG.abrir(local.id);
            return;
          }
          const c = T.est?.cartas?.find(x => x.id === pid);
          // Cada ficha da mesa abre na sua janela (a mesma, se já estiver aberta).
          await FG.consultar({ pid, nome: c?.nome, rotulo: c?.jogador ? 'de @' + c.jogador : 'da mesa' });
        } catch (e) { toast(msgErro(e)); }
        return;
      }
      if (act === 'revelar') {
        const id = Number(b.closest('[data-ent]')?.dataset.ent);
        return feito(() => rpc('party_revelar', { entrada: id }), 'Rolagem revelada.', { tipo: 'revelar' });
      }
      const ini = Number(b.closest('[data-ini]')?.dataset.ini) || null;
      const turno = { tipo: 'turno' };
      if (act === 'alvo') { marcarAlvo((T.est?.iniciativa || []).find(e => e.id === ini)); return render(); }
      if (act === 'ct-dano' || act === 'ct-aplicar') {
        const ent = T.acta.find(a => a.id === Number(b.closest('[data-ent]')?.dataset.ent));
        const d = ent?.dados || {};
        if (act === 'ct-dano') {
          const f = fichaAberta();
          if (!f || f.pid !== ent?.personagem_id) { toast('Abra a ficha deste personagem para rolar o dano.'); return; }
          window.FichaGuia.rolarDano(d.arma.id, { critico: !!d.critico, alvo: d.alvo || null });
          return;
        }
        const fator = Number(b.dataset.f);
        const alvoE = (T.est?.iniciativa || []).find(e => e.id === d.alvo?.entrada);
        try {
          await rpc('party_cartao_aplicar', { acta: ent.id, fator });
          avisarMesa(T.mesa, { tipo: alvoE?.personagem_id ? 'ajuste' : 'turno', pid: alvoE?.personagem_id || null });
          if (alvoE?.meu) verificarPendentes();
          await recarregar(true);
        } catch (e) { toast(msgErro(e)); }
        return;
      }
      if (act === 'ini-ver') { T.iniVer = !T.iniVer; return render(); }
      if (act === 'ini-encaixar') { gravarLocal(CHAVE_INI_POS, null); return render(); }
      if (act === 'ini-min') { T.iniMin = !T.iniMin; gravarLocal(CHAVE_INI_MIN, T.iniMin ? '1' : null); return render(); }
      if (act === 'ini-abrir' || act === 'ini-fechar') {
        const abrir = act === 'ini-abrir';
        if (abrir) T.iniVer = true;
        return feito(() => rpc('party_ini_abrir', { mesa: T.mesa, aberta: abrir }), abrir ? 'Iniciativa aberta: as rolagens de Iniciativa das fichas entram na ordem.' : 'Iniciativa fechada.', turno);
      }
      if (act === 'mostrar-painel') { T.painel = T.painel === 'mostrar' ? null : 'mostrar'; return render(); }
      if (act === 'abrir-ficha') { try { await A.openUtil('ficha', null); } catch (e) { toast(msgErro(e)); } return; }
      if (act === 'ini-iniciar') return feito(() => rpc('party_ini_iniciar', { mesa: T.mesa }), 'Combate começou.', turno);
      if (act === 'ini-avancar') return feito(() => rpc('party_ini_avancar', { mesa: T.mesa }), null, turno);
      if (act === 'ini-voltar') return feito(() => rpc('party_ini_voltar', { mesa: T.mesa }), null, turno);
      if (act === 'ini-encerrar') { if (!confirm('Encerrar o combate? A ordem, os inimigos e as durações são apagados.')) return; return feito(() => rpc('party_ini_encerrar', { mesa: T.mesa }), 'Combate encerrado.', turno); }
      if (act === 'ini-valor') {
        const atual = T.est?.iniciativa?.find(e => e.id === ini);
        const v = prompt(`Iniciativa de ${atual?.nome || ''}:`, atual?.valor ?? '');
        if (v == null || v.trim() === '') return;
        return feito(() => rpc('party_ini_editar', { entrada: ini, valor: Math.round(Number(v)) }), null, turno);
      }
      if (act === 'ini-hp') {
        const atual = T.est?.iniciativa?.find(e => e.id === ini);
        const v = prompt(`${atual?.nome || 'Inimigo'} · ${atual?.hp}/${atual?.hp_max} HP\nDano com sinal de menos (ex.: -8), cura sem sinal (ex.: 5):`);
        if (v == null || !Number(v)) return;
        return feito(() => rpc('party_ini_editar', { entrada: ini, hp_delta: Math.round(Number(v)) }), null, turno);
      }
      if (act === 'ini-oculto') { const atual = T.est?.iniciativa?.find(e => e.id === ini); return feito(() => rpc('party_ini_editar', { entrada: ini, oculto: !atual?.oculto }), atual?.oculto ? 'Inimigo revelado.' : 'Inimigo oculto.', turno); }
      if (act === 'ini-tirar') { const atual = T.est?.iniciativa?.find(e => e.id === ini); if (!confirm(`Tirar ${atual?.nome || 'esta entrada'} da ordem?`)) return; return feito(() => rpc('party_ini_remover', { entrada: ini }), null, turno); }
      if (act === 'cond-add') {
        T.condPara = T.condPara === ini ? null : ini;
        T.condRasc = null;
        render();
        if (T.condPara) $('.pt-cond [name="cond"]', body)?.focus();
        return;
      }
      if (act === 'dur-tirar') {
        // Condição em personagem de jogador: avisa a ficha dele na hora.
        const dono = (T.est?.iniciativa || []).find(e => (e.duracoes || []).some(d => d.id === Number(b.dataset.id)));
        return feito(() => rpc('party_duracao_remover', { duracao: Number(b.dataset.id) }), null, dono?.personagem_id ? { tipo: 'ajuste', pid: dono.personagem_id } : turno).then(() => { if (dono?.meu) verificarPendentes(); });
      }
      const mc = Number(b.closest('[data-mc]')?.dataset.mc) || null;
      if (act === 'mc-abrir') { T.cartaAberta = mc; return render(); }
      if (act === 'mc-fechar') { if (b.classList.contains('pt-modal') && ev.target !== b) return; T.cartaAberta = null; return render(); }
      if (act === 'mc-tirar') return feito(() => rpc('party_tirar_carta', { carta: mc }), null, { tipo: 'carta' });
      if (act === 'mc-limpar') { if (!confirm('Tirar todas as cartas da mesa?')) return; return feito(() => rpc('party_tirar_carta', { carta: Number(b.dataset.id), todas: true }), null, { tipo: 'carta' }); }
    });
    body.addEventListener('submit', async ev => {
      const f = ev.target.closest('[data-pt-form]');
      if (!f) return;
      ev.preventDefault();
      const tipo = f.dataset.ptForm;
      const v = n => f.elements[n]?.value ?? '';
      if (tipo === 'nova') {
        try {
          const id = await rpc('party_criar_mesa', { nome: v('nome').trim() });
          T.mesa = id; T.painel = null; gravarLocal(CHAVE_MESA, id);
          toast('Mesa criada.');
          await carregarMesas(); await recarregar(true);
        } catch (e) { toast(msgErro(e)); }
        return;
      }
      if (tipo === 'cena') { T.painel = null; return feito(() => rpc('party_editar_mesa', { mesa: T.mesa, nome: v('nome'), cena: v('cena') }), 'Cena atualizada.', { tipo: 'cena' }).then(() => carregarMesas()); }
      if (tipo === 'ini-entrar') return feito(() => rpc('party_ini_definir', { mesa: T.mesa, personagem: v('pid'), valor: Math.round(Number(v('valor'))) }), null, { tipo: 'turno' });
      if (tipo === 'ini-inimigo') {
        const num = n => v(n) === '' ? null : Math.round(Number(v(n)));
        return feito(() => rpc('party_ini_inimigo', { mesa: T.mesa, nome: v('nome').trim(), valor: num('valor'), hp_max: num('hp'), oculto: !!f.elements.oculto?.checked }), null, { tipo: 'turno' });
      }
      if (tipo === 'aviso') return feito(() => rpc('party_avisar', { mesa: T.mesa, texto: v('texto') }), null, { tipo: 'acta' });
      if (tipo === 'entrada') {
        const bruto = v('texto');
        if (!bruto.trim() || T.ocupado) return;
        const e = lerEntrada(bruto);
        T.fala.pid = v('pid');
        if (v('modo')) T.rolar.modo = v('modo');
        T.fala.texto = '';
        const depois = () => { const lista = $('.pt-acta-lista', body); if (lista) lista.scrollTop = lista.scrollHeight; $('.pt-entrada [name="texto"]', body)?.focus(); };
        if (e.rolar) {
          T.ocupado = true;
          try {
            await rpc('party_rolar', { mesa: T.mesa, expressao: e.expr, rotulo: e.rotulo, modo: T.rolar.modo, personagem: T.fala.pid || null, alvo: alvoDaMesa()?.entrada || null });
            avisarMesa(T.mesa, { tipo: 'acta' });
          } catch (err) { toast(msgErro(err)); T.fala.texto = bruto; }
          T.ocupado = false;
          await recarregar(false);
          return depois();
        }
        const aviso = !!f.elements.aviso?.checked;
        return feito(() => aviso ? rpc('party_avisar', { mesa: T.mesa, texto: e.texto }) : rpc('party_falar', { mesa: T.mesa, texto: e.texto, personagem: T.fala.pid || null }), null, { tipo: 'acta' })
          .then(depois);
      }
      if (tipo === 'cond') {
        const entrada = Number(f.dataset.ini);
        const livre = v('livre').trim();
        const c = livre ? null : condDe(v('cond'));
        if (!livre && !c) { toast('Escolha a condição ou escreva o nome.'); f.elements.cond?.focus(); return; }
        const fim = v('fim');
        const rodadas = Math.round(Number(v('rodadas')));
        if (fim === 'rodadas' && !(rodadas >= 1 && rodadas <= 99)) { toast('Informe de 1 a 99 rodadas.'); f.elements.rodadas?.focus(); return; }
        T.condPara = null; T.condRasc = null;
        const alvoCond = (T.est?.iniciativa || []).find(e => e.id === entrada);
        return feito(() => rpc('party_condicao_adicionar', { entrada, nome: livre || c.nome, condicao: c?.id || null, fim, rodadas: fim === 'rodadas' ? rodadas : null }), null, alvoCond?.personagem_id ? { tipo: 'ajuste', pid: alvoCond.personagem_id } : { tipo: 'turno' }).then(() => { if (alvoCond?.meu) verificarPendentes(); });
      }
      // Campo da barra, igual ao da ficha: −7 tira, +3 (ou 3) soma, =20 define.
      if (tipo === 'aj') {
        const campo = f.dataset.campo;
        const pid = f.closest('[data-pid]')?.dataset.pid;
        const input = f.querySelector('input');
        const t = (input?.value || '').trim().replace(/[−–]/g, '-');
        if (!t) return;
        if (!/^[=+-]?\d+$/.test(t) || !Number.isSafeInteger(Number(t.replace(/^=/, '')))) { toast('Digite uma quantidade, como -7, +3 ou =20.'); input?.focus(); return; }
        const c = T.est?.cartas?.find(x => x.id === pid);
        const atual = c?.[campo];
        let delta = Number(t.replace(/^=/, ''));
        if (t.startsWith('=')) {
          if (atual == null) return;
          delta -= atual;
        }
        delete T.rascunhos[input.name];
        if (!delta) { input.value = ''; return; }
        return feito(() => rpc('party_ajustar', { mesa: T.mesa, personagem: pid, campo, delta, motivo: '' }), null, { tipo: 'ajuste', pid })
          .then(() => { if (c?.meu) verificarPendentes(); });
      }
      if (tipo === 'mostrar') {
        const key = v('carta');
        if (!key) return;
        T.painel = null;
        const dados = window.FichaGuia?.cartaDaMesa?.(key);
        if (!dados) { toast('Não achei essa habilidade na ficha aberta.'); return render(); }
        return HOOKS.mostrarCarta(dados).then(() => recarregar(false));
      }
    });
    body.addEventListener('change', async ev => {
      const el = ev.target;
      if (el.matches('[data-pt-mesa]')) { T.mesa = el.value; gravarLocal(CHAVE_MESA, T.mesa); T.est = null; T.acta = []; T.ultimo = 0; T.painel = null; T.rascunhos = {}; T.condPara = null; render(); return recarregar(true); }
      if (el.matches('[data-pt-fichamodo]')) { gravarLocal(CHAVE_FICHA, el.value); toast(el.value === 'nao' ? 'As rolagens da ficha não vão mais para a Acta.' : `Rolagens da ficha: ${el.value === 'mestre' ? 'só o Mestre vê' : 'públicas'}.`); return; }
      if (el.matches('[data-pt-nivel]')) {
        const nivel = el.value;
        const txt = { dono: 'Só os Donos veem a Mesa.', mestre: 'Mestres e Donos já veem a Mesa.', todos: 'Todos os membros já veem a Mesa.' }[nivel];
        if (nivel !== 'dono' && !confirm(`${txt}\n\nConfirmar a liberação?`)) { el.value = T.info.nivel; return; }
        try { await rpc('party_definir_nivel', { novo: nivel }); toast(txt); await carregarMesas(); render(); } catch (e) { toast(msgErro(e)); el.value = T.info.nivel; }
        return;
      }
      if (el.closest('[data-pt-form="cond"]')) {
        guardarCond(el.form);
        const f = el.form;
        if (el.name === 'cond') { const d = $('.pt-cond-desc', f); if (d) d.textContent = condDe(el.value)?.texto || ''; if (el.value) f.livre.value = ''; }
        if (el.name === 'fim') f.rodadas.disabled = el.value !== 'rodadas';
        return;
      }
      // Campo único: guarda com quem e para quem rola, para não voltar nas atualizações da tela.
      if (el.closest('[data-pt-form="entrada"]')) { if (el.name === 'pid') T.fala.pid = el.value; if (el.name === 'modo') T.rolar.modo = el.value; }
    });
    body.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && T.cartaAberta) { ev.stopPropagation(); T.cartaAberta = null; render(); }
    });
    // Corretor/teclado do celular: enquanto compõe uma palavra no campo da Acta, a tela não é refeita.
    const naEntrada = ev => !!ev.target.closest?.('[data-pt-form="entrada"]');
    function fimComposicao() {
      if (!T.compondo) return;
      T.compondo = false;
      if (T.renderAdiado) { T.renderAdiado = false; setTimeout(render, 0); }
    }
    body.addEventListener('compositionstart', ev => { if (naEntrada(ev)) T.compondo = true; });
    body.addEventListener('compositionend', fimComposicao);
    body.addEventListener('focusout', ev => { if (naEntrada(ev)) fimComposicao(); });
    body.addEventListener('input', ev => {
      if (ev.target.matches('[data-pt-aj]')) { T.rascunhos[ev.target.name] = ev.target.value; return; }
      // O que está digitado no rolador e na conversa sobrevive às atualizações da tela.
      if (ev.target.closest('[data-pt-form="entrada"]') && ev.target.name === 'texto') { T.fala.texto = ev.target.value; return; }
      if (ev.target.closest('[data-pt-form="cond"]')) { guardarCond(ev.target.form); return; }
      if (ev.target.matches('[data-pt-busca]')) {
        T.busca = ev.target.value;
        const pos = ev.target.selectionStart;
        render();
        const i = $('[data-pt-busca]', body);
        if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} }
      }
    });

    /* ---------------------------------------------------------------- integração */
    let contaDe;
    window.addEventListener('duodecima:conta', async () => {
      const quem = uid() && membro() ? uid() : null;
      if (quem !== contaDe) {
        contaDe = quem;
        Object.assign(T, { info: null, est: null, acta: [], ultimo: 0, pids: new Map(), pendentes: new Set(), enviados: new Map(), painel: null, rascunhos: {}, iniVer: false, todos: null });
        ligarCanais([]);
        if (quem) { await carregarMesas(); if (WM.isOpen('contubernium')) await recarregar(true); }
        else marcarLiberada(false);
      }
      if (WM.isOpen('contubernium')) render();
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && WM.isOpen('contubernium') && T.mesa) agendar(true); });
    P.hooks = P.hooks || {};
    P.hooks.contubernium = { async open() { render(); if (uid() && membro()) { await carregarMesas(); render(); await recarregar(true); } } };
    P.party = { estado: T, recarregar, carregarMesas };
    if (uid() && membro()) { contaDe = uid(); carregarMesas(); }
  }

  if (window.PRINCIPIA && window.PRINCIPIA.api) start();
  else window.addEventListener('principia:ready', start, { once: true });
})();
