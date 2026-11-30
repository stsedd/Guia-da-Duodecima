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
      ajuste: null,             // personagem com o formulário de dano/cura aberto
      todos: null, busca: '',
      rolar: { expr: '1d20', rotulo: '', modo: 'publica', pid: '' },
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
        T.est = est;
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
    async function recarregar(completa = true) {
      if (T.carregando) return;
      T.carregando = true;
      try { await carregarMesa(completa); } finally { T.carregando = false; }
      if (WM.isOpen('contubernium')) render();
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
      else if (mesaId === T.mesa && WM.isOpen('contubernium')) agendar(payload.tipo === 'revelar' ? true : false);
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
        efeitos: (st.receivedEffects || []).slice(0, 12).map(e => ({ nome: FE?.find?.(e.id)?.name || e.id, turnos: Number(e.rounds) || 0, de: e.caster || '' }))
      };
    }
    async function publicar(pid, M, forcar) {
      const r = resumoDe(M);
      const chave = JSON.stringify(r);
      if (!forcar && T.enviados.get(pid) === chave) return;
      try {
        await rpc('party_publicar_resumo', { personagem: pid, ...r });
        T.enviados.set(pid, chave);
        for (const m of T.pids.get(pid) || []) avisarMesa(m, { tipo: 'resumo', pid });
        if (WM.isOpen('contubernium') && (T.pids.get(pid) || []).includes(T.mesa)) agendar(false);
      } catch (e) { console.warn('[Contubernium] resumo', e); }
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
          if (a.campo === 'hp') M.setHp((Number(st.currentHp) || 0) + a.delta);
          else if (a.campo === 'en') M.setEnergy((Number(st.currentEnergy) || 0) + a.delta);
          else M.setSanity((Number(st.currentSanity ?? 100) || 0) + a.delta);
          texto.push(`${a.delta > 0 ? '+' : '−'}${Math.abs(a.delta)} ${a.campo === 'hp' ? 'HP' : a.campo === 'en' ? 'Energia' : 'Sanidade'}`);
        }
        FG.salvar?.(); FG.render?.();
        await publicar(pid, M, true);
        toast(`O Mestre ajustou ${M.state.name || 'sua ficha'}: ${texto.join(', ')}.`);
      } catch (e) { console.warn('[Contubernium] ajustes', e); }
      finally { conferindo = false; }
    }
    async function registrarRolagem(pid, lr) {
      const modo = fichaModo();
      if (modo === 'nao' || !Number.isFinite(Number(lr.die))) return;
      const extra = Array.isArray(lr.advantageDice) ? { vantagem: lr.advantageDice } : {};
      try {
        await rpc('party_registrar_rolagem', { personagem: pid, rotulo: lr.label || 'Rolagem', dado: Number(lr.die), modificador: Math.round(Number(lr.modifier) || 0), total: Math.round(Number(lr.total) || 0), modo, extra });
        for (const m of T.pids.get(pid) || []) avisarMesa(m, { tipo: 'acta' });
        if (WM.isOpen('contubernium')) agendar(false);
      } catch (e) { console.warn('[Contubernium] rolagem', e); }
    }
    const HOOKS = {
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
    function barra(campo, rotulo, pct, v, mx) {
      if (pct == null) return `<div class="pt-bar pt-bar--${campo} is-vazia"><span class="pt-bar-k">${rotulo}</span><span class="pt-bar-t">—</span></div>`;
      const num = v != null ? `<b>${v}</b>/${mx}` : '';
      return `<div class="pt-bar pt-bar--${campo}" role="meter" aria-label="${rotulo}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <span class="pt-bar-k">${rotulo}</span><span class="pt-bar-t">${num}</span>
        <span class="pt-bar-trilho"><i style="width:${pct}%"></i></span></div>`;
    }
    function carta(c) {
      const sinc = c.sincronizada;
      const nums = 'hp' in c;
      const efx = (c.efeitos || []).map(e => `<span class="pt-efx" title="${esc(e.de ? 'de ' + e.de : '')}">${esc(e.nome)}${e.turnos ? `<small>${e.turnos}t</small>` : ''}</span>`).join('');
      const aj = T.ajuste === c.id && ehMestre();
      return `<article class="pt-carta${c.meu ? ' is-minha' : ''}${c.hp_pct === 0 ? ' is-caida' : ''}" data-pid="${c.id}">
        <div class="pt-carta-arte" style="background-image:url('${esc(arte(c.divindade))}')">
          <span class="pt-carta-ini" aria-hidden="true">${esc((c.nome || '?').trim().charAt(0).toUpperCase())}</span>
          ${sinc && c.hp_pct != null ? `<span class="pt-carta-estado">${estadoHp(c.hp_pct)}</span>` : ''}
        </div>
        <div class="pt-carta-id">
          <b title="${esc(c.nome)}">${esc(c.nome)}</b>
          <small>${esc([nomeDeus(c.divindade), c.jogador ? '@' + c.jogador : ''].filter(Boolean).join(' · '))}</small>
        </div>
        ${sinc ? `<div class="pt-bars">
            ${barra('hp', 'HP', c.hp_pct, nums ? c.hp : null, c.hp_max)}
            ${barra('en', 'Energia', c.en_pct, nums ? c.en : null, c.en_max)}
            ${barra('san', 'Sanidade', c.san_pct, nums ? c.san : null, 100)}
          </div>
          ${efx ? `<div class="pt-efxs">${efx}</div>` : ''}
          ${c.pendentes && nums ? `<p class="pt-carta-nota">${c.meu ? 'Abra a ficha para aplicar o ajuste do Mestre.' : 'Ajuste aguardando a ficha do jogador.'}</p>` : ''}`
        : `<p class="pt-carta-nota">${c.meu ? 'Abra esta ficha em Minhas Fichas (na conta) para sincronizar.' : 'Ficha ainda não sincronizada.'}</p>`}
        ${ehMestre() ? `<div class="pt-carta-acoes">
            ${sinc ? `<button class="os-btn os-btn--ghost" type="button" data-pt="ajuste">Dano / cura</button>` : ''}
            <button class="os-btn os-btn--ghost" type="button" data-pt="ver-ficha">Ver ficha</button>
            <button class="os-btn os-btn--ghost pt-icon-btn" type="button" data-pt="remover" aria-label="Tirar ${esc(c.nome)} da mesa" title="Tirar da mesa">${svg('close')}</button>
          </div>` : ''}
        ${aj ? `<form class="pt-ajuste" data-pt-form="ajuste">
            <select name="campo" aria-label="O que ajustar">${CAMPOS.map(([v, r]) => `<option value="${v}">${r}</option>`).join('')}</select>
            <input name="valor" type="number" min="1" max="100000" inputmode="numeric" placeholder="Valor" aria-label="Valor" required>
            <input name="motivo" maxlength="120" placeholder="Motivo (opcional)" aria-label="Motivo">
            <div class="pt-ajuste-bts">
              <button class="os-btn pt-btn-dano" type="submit" name="sinal" value="-1">− Dano</button>
              <button class="os-btn pt-btn-cura" type="submit" name="sinal" value="1">+ Cura</button>
            </div>
          </form>` : ''}
      </article>`;
    }
    function dadosTxt(d) {
      if (!d || !Array.isArray(d.termos)) return '';
      const partes = d.termos.map((t, i) => {
        const nat = t.qtd === 1 && t.faces === 20 ? (t.dados[0] === 20 ? ' is-nat20' : t.dados[0] === 1 ? ' is-nat1' : '') : '';
        return `${i || t.sinal < 0 ? (t.sinal < 0 ? ' − ' : ' + ') : ''}<span class="pt-dados${nat}">${t.qtd}d${t.faces} [${t.dados.join(', ')}]</span>`;
      }).join('');
      const mod = d.mod ? ` ${d.mod < 0 ? '−' : '+'} ${Math.abs(d.mod)}` : '';
      const vant = Array.isArray(d.extra?.vantagem) ? ` <small>(vantagem: ${d.extra.vantagem.join(' e ')})</small>` : '';
      return `${partes}${mod}${vant}`;
    }
    function entrada(a) {
      const quem = a.personagem || 'Mestre';
      if (a.tipo === 'rolagem') {
        const modo = a.modo !== 'publica' ? `<span class="pt-modo pt-modo--${a.modo}">${MODO_ROTULO[a.modo]}${a.revelada ? ' · revelada' : ''}</span>` : '';
        const revelar = !a.revelada && a.modo !== 'publica' && ((ehMestre() && a.modo !== 'propria') || (a.meu && a.modo !== 'cega'));
        return `<li class="pt-ent pt-ent--rolagem" data-ent="${a.id}">
          <div class="pt-ent-top"><b>${esc(quem)}</b>${a.texto ? `<span>· ${esc(a.texto)}</span>` : ''}${a.origem === 'ficha' ? '<span class="pt-tag">da ficha</span>' : ''}${modo}<time>${hora(a.criado_em)}</time></div>
          ${a.oculto ? '<div class="pt-ent-res is-oculto">Rolagem cega · só o Mestre vê o resultado.</div>'
            : `<div class="pt-ent-res"><span class="pt-total">${esc(String(a.dados?.total ?? '?'))}</span><span class="pt-ent-dados">${dadosTxt(a.dados)}</span></div>`}
          ${revelar ? '<button class="pt-link" type="button" data-pt="revelar">Revelar para a mesa</button>' : ''}
        </li>`;
      }
      if (a.tipo === 'ajuste') {
        const d = a.dados || {};
        const campo = ({ hp: 'HP', en: 'Energia', san: 'Sanidade' })[d.campo] || '';
        const valor = typeof d.delta === 'number' ? `<span class="pt-delta ${d.delta < 0 ? 'is-neg' : 'is-pos'}">${d.delta < 0 ? '−' : '+'}${Math.abs(d.delta)} ${campo}</span>` : '';
        return `<li class="pt-ent pt-ent--ajuste"><div class="pt-ent-top"><span>${esc(a.texto)}</span>${valor}<time>${hora(a.criado_em)}</time></div>${d.motivo ? `<small class="pt-ent-mot">${esc(d.motivo)}</small>` : ''}</li>`;
      }
      if (a.tipo === 'aviso') return `<li class="pt-ent pt-ent--aviso"><div class="pt-ent-top"><b>Mestre</b><time>${hora(a.criado_em)}</time></div><p>${esc(a.texto)}</p></li>`;
      return `<li class="pt-ent pt-ent--entrada"><span>${esc(a.texto)}</span><time>${hora(a.criado_em)}</time></li>`;
    }
    function opcoes(lista, atual) { return lista.map(([v, r]) => `<option value="${v}"${v === atual ? ' selected' : ''}>${esc(r)}</option>`).join(''); }

    function telaVazia(titulo, texto, extra = '') {
      return `<div class="on-empty pt-vazio"><span class="on-empty-seal" aria-hidden="true"></span><h2>${titulo}</h2><p>${texto}</p>${extra}</div>`;
    }
    function render() {
      if (!uid() || !membro()) { body.innerHTML = telaVazia('Contubernium', 'Entre com o Discord em <b>Minha Conta</b> para ver a sua mesa.', '<button class="os-btn os-btn--primary" type="button" data-app="conta">Abrir Minha Conta</button>'); return; }
      if (!T.info) { body.innerHTML = T.erro ? telaVazia('Não consegui abrir', esc(T.erro), '<button class="os-btn" type="button" data-pt="recarregar">Tentar de novo</button>') : '<div class="on-loading"><span class="on-spin"></span>Carregando o contubernium…</div>'; return; }
      if (!T.info.liberada) { body.innerHTML = telaVazia('Em preparação', 'O Contubernium ainda está em teste e vai ser liberado em breve.'); return; }
      const mesas = T.info.mesas || [];
      const foco = document.activeElement && body.contains(document.activeElement) ? document.activeElement.getAttribute('name') || document.activeElement.dataset.ptFoco : null;
      const topo = `<header class="pt-topo">
          ${mesas.length ? `<label class="pt-mesa-sel"><select data-pt-mesa aria-label="Mesa">${mesas.map(m => `<option value="${m.id}"${m.id === T.mesa ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}</select></label>` : '<b class="pt-mesa-nome">Nenhuma mesa</b>'}
          <span class="pt-topo-esp"></span>
          ${T.info.eh_dono ? `<label class="pt-nivel" title="Quem vê o Contubernium"><span>Visível para</span><select data-pt-nivel>${opcoes(NIVEIS, T.info.nivel)}</select></label>` : ''}
          ${T.info.pode_criar ? `<button class="os-btn os-btn--ghost" type="button" data-pt="painel" data-p="nova">Nova mesa</button>` : ''}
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
      const cena = T.painel === 'cena' && ehMestre() ? `<form class="pt-painel" data-pt-form="cena"><label class="on-field on-field--wide"><span>Cena</span><input name="cena" maxlength="400" value="${esc(est.cena || '')}" placeholder="Onde a party está agora"></label><label class="on-field"><span>Nome da mesa</span><input name="nome" maxlength="60" value="${esc(est.nome)}"></label><div class="pt-painel-bts"><button class="os-btn on-btn-danger os-btn--ghost" type="button" data-pt="arquivar">Arquivar mesa</button><span class="pt-topo-esp"></span><button class="os-btn" type="button" data-pt="painel" data-p="">Cancelar</button><button class="os-btn os-btn--primary" type="submit">Salvar</button></div></form>` : '';
      body.innerHTML = `<div class="pt">
        ${topo}${painelNova}${add}${cena}
        <div class="pt-cena">
          <div><small>${ehMestre() ? 'Você é o Mestre desta mesa' : 'Cena'}</small><p>${est.cena ? esc(est.cena) : '<span class="on-muted">Sem cena definida.</span>'}</p></div>
          ${ehMestre() ? `<div class="pt-cena-bts"><button class="os-btn os-btn--ghost" type="button" data-pt="painel" data-p="cena">Editar</button><button class="os-btn os-btn--primary" type="button" data-pt="painel" data-p="add">Adicionar personagem</button></div>` : ''}
        </div>
        <div class="pt-main">
          <section class="pt-campo" aria-label="Party">
            ${ehMestre() ? '<div class="pt-linha-inimiga" aria-hidden="true"><span>Linha inimiga</span><small>chega na próxima fase</small></div>' : ''}
            <div class="pt-cartas">${cartas.length ? cartas.map(carta).join('') : '<p class="on-muted pt-sem-cartas">Nenhum personagem na mesa.</p>'}</div>
          </section>
          <aside class="pt-acta" aria-label="Acta Diurna">
            <div class="pt-acta-head"><h3>Acta Diurna</h3>
              ${meus.length ? `<label class="pt-ficha-modo" title="O que acontece com as rolagens que você faz na ficha"><span>Rolagens da ficha</span><select data-pt-fichamodo>${opcoes([['publica', 'Pública'], ['mestre', 'Para o Mestre'], ['nao', 'Não enviar']], fichaModo())}</select></label>` : ''}
            </div>
            <ol class="pt-acta-lista">${T.acta.length ? T.acta.map(entrada).join('') : '<li class="pt-ent pt-ent--entrada"><span>Nada registrado ainda.</span></li>'}</ol>
            ${quemRola.length ? `<form class="pt-rolar" data-pt-form="rolar">
              <div class="pt-rapidos">${DADOS.map(f => `<button class="pt-d" type="button" data-pt="d" data-f="${f}">d${f}</button>`).join('')}</div>
              <div class="pt-rolar-linha">
                <input name="expr" value="${esc(T.rolar.expr)}" maxlength="60" placeholder="1d20+5" aria-label="Dados" autocomplete="off" required>
                <input name="rotulo" value="${esc(T.rolar.rotulo)}" maxlength="80" placeholder="O quê (opcional)" aria-label="Rótulo">
              </div>
              <div class="pt-rolar-linha">
                <select name="pid" aria-label="Quem rola">${opcoes(quemRola, T.rolar.pid)}</select>
                <select name="modo" aria-label="Quem vê">${opcoes(MODOS, T.rolar.modo)}</select>
                <button class="os-btn os-btn--primary" type="submit"${T.ocupado ? ' disabled' : ''}>Rolar</button>
              </div>
            </form>` : ''}
            ${ehMestre() ? `<form class="pt-aviso" data-pt-form="aviso"><input name="texto" maxlength="500" placeholder="Aviso para a mesa" aria-label="Aviso para a mesa" required><button class="os-btn" type="submit">Publicar</button></form>` : ''}
          </aside>
        </div>
      </div>`;
      const lista = $('.pt-acta-lista', body);
      if (lista) lista.scrollTop = lista.scrollHeight;
      if (foco) $(`[name="${foco}"]`, body)?.focus();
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
      if (act === 'ajuste') { T.ajuste = T.ajuste === pid ? null : pid; render(); $('.pt-ajuste [name="valor"]', body)?.focus(); return; }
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
      if (act === 'ver-ficha') {
        try {
          await A.openUtil('ficha', null);
          const dados = await window.FichaGuia?.nuvem?.lerFichaDaConta?.(pid);
          if (!dados) throw new Error('Não consegui abrir esta ficha.');
          const c = T.est?.cartas?.find(x => x.id === pid);
          await window.FichaGuia.abrirTemporaria(dados, (c?.jogador ? 'de @' + c.jogador : 'da mesa') + ' · só leitura');
        } catch (e) { toast(msgErro(e)); }
        return;
      }
      if (act === 'revelar') {
        const id = Number(b.closest('[data-ent]')?.dataset.ent);
        return feito(() => rpc('party_revelar', { entrada: id }), 'Rolagem revelada.', { tipo: 'revelar' });
      }
      if (act === 'd') {
        const f = $('[data-pt-form="rolar"]', body);
        if (!f) return;
        f.expr.value = '1d' + b.dataset.f;
        f.requestSubmit();
      }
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
      if (tipo === 'aviso') return feito(() => rpc('party_avisar', { mesa: T.mesa, texto: v('texto') }), null, { tipo: 'acta' });
      if (tipo === 'ajuste') {
        const sinal = Number(ev.submitter?.value || -1);
        const valor = Math.abs(Math.round(Number(v('valor')) || 0));
        if (!valor) return;
        const pid = f.closest('[data-pid]')?.dataset.pid;
        T.ajuste = null;
        return feito(() => rpc('party_ajustar', { mesa: T.mesa, personagem: pid, campo: v('campo'), delta: sinal * valor, motivo: v('motivo') }), null, { tipo: 'ajuste', pid });
      }
      if (tipo === 'rolar') {
        Object.assign(T.rolar, { expr: v('expr').trim() || '1d20', rotulo: v('rotulo').trim(), modo: v('modo'), pid: v('pid') });
        T.ocupado = true;
        try {
          await rpc('party_rolar', { mesa: T.mesa, expressao: T.rolar.expr, rotulo: T.rolar.rotulo, modo: T.rolar.modo, personagem: T.rolar.pid || null });
          avisarMesa(T.mesa, { tipo: 'acta' });
          T.rolar.rotulo = '';
        } catch (e) { toast(msgErro(e)); }
        T.ocupado = false;
        await recarregar(false);
      }
    });
    body.addEventListener('change', async ev => {
      const el = ev.target;
      if (el.matches('[data-pt-mesa]')) { T.mesa = el.value; gravarLocal(CHAVE_MESA, T.mesa); T.est = null; T.acta = []; T.ultimo = 0; T.painel = null; T.ajuste = null; render(); return recarregar(true); }
      if (el.matches('[data-pt-fichamodo]')) { gravarLocal(CHAVE_FICHA, el.value); toast(el.value === 'nao' ? 'As rolagens da ficha não vão mais para a Acta.' : `Rolagens da ficha: ${el.value === 'mestre' ? 'só o Mestre vê' : 'públicas'}.`); return; }
      if (el.matches('[data-pt-nivel]')) {
        const nivel = el.value;
        const txt = { dono: 'Só os Donos veem o Contubernium.', mestre: 'Mestres e Donos já veem o Contubernium.', todos: 'Todos os membros já veem o Contubernium.' }[nivel];
        if (nivel !== 'dono' && !confirm(`${txt}\n\nConfirmar a liberação?`)) { el.value = T.info.nivel; return; }
        try { await rpc('party_definir_nivel', { novo: nivel }); toast(txt); await carregarMesas(); render(); } catch (e) { toast(msgErro(e)); el.value = T.info.nivel; }
        return;
      }
      if (el.closest('[data-pt-form="rolar"]')) { const f = el.form; Object.assign(T.rolar, { modo: f.modo.value, pid: f.pid.value }); }
    });
    body.addEventListener('input', ev => {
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
        Object.assign(T, { info: null, est: null, acta: [], ultimo: 0, pids: new Map(), pendentes: new Set(), enviados: new Map(), painel: null, ajuste: null, todos: null });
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
