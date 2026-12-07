/* ==========================================================================
   GUIA DA DUODÉCIMA · Kits Divinos (prévia dos Donos)

   - Mostra os kits como estão na Oficina de Kits: panorama dos deuses, mapa da
     trajetória (slots H1–H10 × domínios), detalhe da habilidade, pré-requisitos
     e um planejador para testar caminhos.
   - Os dados ficam cifrados em principia/kits/kits.bin (AES-GCM, gzip por dentro).
     A chave só sai do banco para quem pode ver: função kits_previa_chave
     (supabase/schema.sql, seção 13). Sem chave, o ícone nem aparece.
   - Dois tipos de aviso: regras do jogo (neutros, um dia os jogadores verão) e
     notas da revisão (âmbar, só para quem revisa).
   ========================================================================== */
(() => {
  'use strict';

  const ARQUIVO = 'principia/kits/kits.bin';
  const STATUS = {
    original: { l: 'Core', c: 'core' },
    'em-revisao': { l: 'Em revisão', c: 'rev' },
    'para-playtest': { l: 'Playtest', c: 'play' },
    aprovada: { l: 'Aprovada', c: 'ok' }
  };
  const ORDEM_ST = ['original', 'em-revisao', 'para-playtest', 'aprovada'];
  const ORIGEM = { historico: 'Do Core', revisada: 'Revisada', nova: 'Nova' };
  const ACESSO = { teste: 'Em teste', livre: 'Livre', vip: 'VIP', indisponivel: 'Fechado' };
  const ATRIB = { fe: 'Fé', car: 'Carisma', int: 'Inteligência', des: 'Destreza', con: 'Constituição', for: 'Força', sab: 'Sabedoria' };
  const ESTACAS = ['0–15', '16–29', '30+'];
  const RE_DOM = /^([a-z0-9-]+):(\d+|\?)$/;

  function start() {
    const P = window.PRINCIPIA;
    const A = P && P.api;
    if (!A) return;
    const { esc, WM, toast } = A;
    const $ = (s, r = document) => r.querySelector(s);
    const html = document.documentElement;
    const win = $('.os-win[data-win="kits"]');
    const body = win && $('#kdBody', win);
    if (!body) return;

    const O = () => P.online || null;
    const sb = () => O()?.estado?.sb || null;
    const uid = () => O()?.estado?.session?.user?.id || null;
    const lerLocal = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
    const gravarLocal = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
    const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

    /* ---------------------------------------------------------------- estado */
    const T = {
      chave: null, dados: null, erro: null, carregando: null,
      deus: lerLocal('kd_deus', '') || null,
      sel: null, filtro: 'todos', busca: '', pendente: null
    };
    let idx = new Map();          // deus.id → { d, por: Map(id → hab), libera: Map(id → [hab]) }
    let apelidos = new Map();     // id/alias do Core → deus.id

    /* ---------------------------------------------------------------- acesso */
    function liberar(on) {
      html.classList.toggle('kd-liberada', !!on);
      if (on) marcarDeuses();
      else {
        T.chave = null; T.dados = null; idx = new Map(); apelidos = new Map();
        document.querySelectorAll('.kd-ver').forEach(b => b.remove());
        if (WM.isOpen('kits')) WM.close('kits');
      }
    }
    // Confere uma vez por conta; se a consulta falhar (rede), a próxima mudança de conta tenta de novo.
    let conferidoPara;
    async function conferir() {
      const quem = uid();
      const c = sb();
      if (quem && quem === conferidoPara) return;
      if (!quem || !c) { conferidoPara = null; liberar(false); return; }
      conferidoPara = quem;
      try {
        const { data, error } = await c.rpc('kits_previa_chave');
        if (error) throw error;
        T.chave = data || null;
      } catch { T.chave = null; conferidoPara = null; }
      if (uid() !== quem) return;
      liberar(!!T.chave);
      if (WM.isOpen('kits')) { await carregar(); render(); }
    }

    /* ---------------------------------------------------------------- dados */
    async function decifrar() {
      const resp = await fetch(ARQUIVO + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' });
      if (!resp.ok) throw new Error('Não achei o arquivo dos kits.');
      const raw = new Uint8Array(await resp.arrayBuffer());
      if (String.fromCharCode(...raw.slice(0, 4)) !== 'DKV1') throw new Error('Arquivo dos kits em formato desconhecido.');
      const chave = Uint8Array.from(atob(T.chave), ch => ch.charCodeAt(0));
      const k = await crypto.subtle.importKey('raw', chave, 'AES-GCM', false, ['decrypt']);
      const gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(4, 16) }, k, raw.slice(16));
      const txt = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      return JSON.parse(txt);
    }
    function indexar(dados) {
      idx = new Map(); apelidos = new Map();
      for (const d of dados.deuses) {
        const por = new Map(d.hab.map(h => [h.i, h]));
        const libera = new Map();
        for (const h of d.hab) for (const id of idsDe(h.pr)) {
          if (!por.has(id)) continue;
          if (!libera.has(id)) libera.set(id, []);
          libera.get(id).push(h);
        }
        idx.set(d.id, { d, por, libera });
        for (const a of [d.id, ...(d.aliases || [])]) apelidos.set(norm(a), d.id);
      }
    }
    async function carregar() {
      if (T.dados) return T.dados;
      if (!T.chave) return null;
      if (!T.carregando) {
        T.carregando = decifrar().then(d => { T.dados = d; T.erro = null; indexar(d); return d; })
          .catch(e => { T.erro = e?.message || String(e); return null; })
          .finally(() => { T.carregando = null; });
      }
      return T.carregando;
    }
    const deusAtual = () => (T.deus && idx.get(T.deus)) || null;

    /* ---------------------------------------------------------------- pré-requisitos */
    function idsDe(g) {
      if (!g) return [];
      return g.it.flatMap(x => typeof x === 'object' ? idsDe(x) : RE_DOM.test(x) || x.includes('@') ? [] : [x]);
    }
    function contaDominio(ent, dom, plano, exceto) {
      let n = 0;
      for (const id of plano) { const h = ent.por.get(id); if (h && h.k === 'a' && h.d === dom && h.i !== exceto) n++; }
      return n;
    }
    function itemOk(ent, x, h, plano) {
      if (typeof x === 'object') return cumpre(ent, x, h, plano);
      const m = RE_DOM.exec(x);
      if (m) return m[2] !== '?' && contaDominio(ent, m[1], plano, h.i) >= Number(m[2]);
      if (x.includes('@')) return false;
      return plano.has(x);
    }
    function cumpre(ent, g, h, plano) {
      if (!g) return true;
      const r = g.it.map(x => itemOk(ent, x, h, plano));
      return g.op === 'E' ? r.every(Boolean) : r.some(Boolean);
    }
    const bonito = x => { const t = String(x).replace(/^[rvf]-/, '').replace(/[-@]/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
    const nomeDom = (d, id) => d.dominios.find(x => x.id === id)?.l || id;
    function rotuloItem(ent, x) {
      if (typeof x === 'object') return x.it.map(y => rotuloItem(ent, y)).join(x.op === 'E' ? ' e ' : ' ou ');
      const m = RE_DOM.exec(x);
      if (m) return `${m[2]} de ${nomeDom(ent.d, m[1])}`;
      if (x.includes('@')) { const [id, deus] = x.split('@'); return `${idx.get(deus)?.por.get(id)?.n || id} (${idx.get(deus)?.d.nome || deus})`; }
      return ent.por.get(x)?.n || bonito(x);
    }
    const textoReq = (ent, g) => g.it.map(x => typeof x === 'object' ? `(${rotuloItem(ent, x)})` : rotuloItem(ent, x)).join(g.op === 'E' ? ' e ' : ' ou ');
    // Itens que apontam para habilidades que não estão mais no kit (arquivadas ou removidas).
    function quebrados(ent, g) {
      if (!g) return [];
      return g.it.flatMap(x => {
        if (typeof x === 'object') return quebrados(ent, x);
        const m = RE_DOM.exec(x);
        if (m) return m[2] === '?' || !ent.d.dominios.some(dd => dd.id === m[1]) ? [x] : [];
        if (x.includes('@')) { const [id, deus] = x.split('@'); return idx.get(deus)?.por.has(id) ? [] : [x]; }
        return ent.por.has(x) ? [] : [x];
      });
    }

    /* ---------------------------------------------------------------- trajetória */
    const chavePlano = id => 'kd_plano_' + id;
    function plano(ent) {
      let ids = [];
      try { ids = JSON.parse(lerLocal(chavePlano(ent.d.id), '[]')) || []; } catch { ids = []; }
      return new Set(ids.filter(id => ent.por.has(id)));
    }
    const gravarPlano = (ent, set) => gravarLocal(chavePlano(ent.d.id), set.size ? JSON.stringify([...set]) : null);

    function montarCaminho(ent, alvo) {
      let set = plano(ent);
      let ocup = new Map();
      for (const id of set) { const h = ent.por.get(id); if (h && h.k === 'a' && h.s) ocup.set(h.s, id); }
      let novos = [];
      const livre = h => h.k !== 'a' || !h.s || !ocup.has(h.s) || ocup.get(h.s) === h.i;
      const foto = () => ({ set: new Set(set), ocup: new Map(ocup), n: novos.length });
      const volta = f => { set = f.set; ocup = f.ocup; novos.length = f.n; };
      const peso = (x, h) => {
        if (typeof x === 'object') return 40;
        const m = RE_DOM.exec(x);
        if (m) return 50 + Number(m[2] || 9) * 10;
        const o = ent.por.get(x);
        if (!o) return 999;
        return (set.has(o.i) ? 0 : livre(o) ? 1 : 300) + (o.s || 0) + (o.s >= (h.s || 99) ? 100 : 0);
      };
      function resolver(h, prof) {
        if (set.has(h.i)) return true;
        if (prof > 10 || !livre(h)) return false;
        if (h.pr && !cumpre(ent, h.pr, h, set) && !satisfazer(h.pr, h, prof)) return false;
        if (!livre(h)) return false;
        set.add(h.i); if (h.k === 'a' && h.s) ocup.set(h.s, h.i); novos.push(h);
        return true;
      }
      function satisfazer(g, h, prof) {
        if (g.op === 'E') return g.it.every(x => itemOk(ent, x, h, set) || satisfazerItem(x, h, prof));
        for (const x of [...g.it].sort((a, b) => peso(a, h) - peso(b, h))) {
          const f = foto();
          if (itemOk(ent, x, h, set) || satisfazerItem(x, h, prof)) return true;
          volta(f);
        }
        return false;
      }
      function satisfazerItem(x, h, prof) {
        if (typeof x === 'object') return satisfazer(x, h, prof + 1);
        const m = RE_DOM.exec(x);
        if (m) {
          if (m[2] === '?') return false;
          let falta = Number(m[2]) - contaDominio(ent, m[1], set, h.i);
          const cands = ent.d.hab.filter(o => o.k === 'a' && o.d === m[1] && o.i !== h.i && !set.has(o.i) && o.s && o.s < (h.s || 99) && livre(o))
            .sort((a, b) => (a.pr ? 1 : 0) - (b.pr ? 1 : 0) || a.s - b.s);
          for (const o of cands) {
            if (falta <= 0) break;
            const f = foto();
            if (resolver(o, prof + 1)) falta--; else volta(f);
          }
          return falta <= 0;
        }
        if (x.includes('@')) return false;
        const o = ent.por.get(x);
        return !!o && resolver(o, prof + 1);
      }
      if (set.has(alvo.i)) { set.delete(alvo.i); if (ocup.get(alvo.s) === alvo.i) ocup.delete(alvo.s); }
      const ok = resolver(alvo, 0);
      return ok ? { set, novos } : null;
    }

    function avisosPlano(ent, set) {
      const regras = [], revisao = [];
      const porSlot = new Map();
      let passivas = 0;
      for (const id of set) {
        const h = ent.por.get(id);
        if (!h) continue;
        if (h.k === 'p') passivas++;
        else if (h.s) { if (!porSlot.has(h.s)) porSlot.set(h.s, []); porSlot.get(h.s).push(h); }
      }
      for (const [s, hs] of [...porSlot].sort((a, b) => a[0] - b[0])) if (hs.length > 1)
        regras.push({ t: `H${s} tem ${hs.length} escolhas (${hs.map(h => h.n).join(', ')}). Cada slot comporta uma habilidade.`, ids: hs.map(h => h.i) });
      if (passivas > ent.d.passivasMax) regras.push({ t: `São ${passivas} passivas na trajetória; ${ent.d.nome} comporta até ${ent.d.passivasMax}.` });
      for (const id of set) {
        const h = ent.por.get(id);
        if (!h?.pr) continue;
        if (!cumpre(ent, h.pr, h, set)) { regras.push({ t: `${h.n} pede ${textoReq(ent, h.pr)}.`, ids: [h.i], caminho: h.i }); continue; }
        const antes = new Set([...set].filter(x => { const o = ent.por.get(x); return o && (o.k === 'p' || !o.s || (h.s && o.s < h.s)); }));
        if (h.k === 'a' && h.s && !cumpre(ent, h.pr, h, antes)) regras.push({ t: `${h.n} (H${h.s}) depende de algo que só entra depois dela na trajetória.`, ids: [h.i] });
      }
      for (const h of ent.d.hab) {
        const q = quebrados(ent, h.pr);
        if (q.length) revisao.push({ t: `${h.n} pede ${q.map(x => `“${bonito(x)}”`).join(', ')}, que não está mais no kit (arquivada ou fora dele).`, ids: [h.i] });
      }
      return { regras, revisao };
    }

    /* ---------------------------------------------------------------- pedaços de interface */
    const dot = st => `<i class="kd-dot kd-st-${STATUS[st]?.c || 'core'}" aria-hidden="true"></i>`;
    const cadeado = '<svg class="kd-lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
    const badgeAcesso = d => `<span class="kd-acesso kd-acesso--${esc(d.acesso)}">${esc(ACESSO[d.acesso] || d.acesso)}</span>`;
    function barra(cont, total) {
      return `<span class="kd-barra" role="img" aria-label="${ORDEM_ST.map(s => `${STATUS[s].l}: ${cont[s] || 0}`).join(', ')}">${ORDEM_ST.map(s => cont[s] ? `<i class="kd-st-${STATUS[s].c}" style="flex:${cont[s]}"></i>` : '').join('')}</span>`;
    }
    const legenda = () => `<div class="kd-legenda">${ORDEM_ST.map(s => `<span>${dot(s)}${STATUS[s].l}</span>`).join('')}<span>${cadeado}Pré-requisito em aberto</span></div>`;
    const casa = s => s ? (T.dados?.progressao || []).find(p => p.slot === s) : null;
    const passaFiltro = h => (T.filtro === 'todos' || h.st === T.filtro) && (!T.busca || norm(h.n).includes(norm(T.busca)) || norm(h.tx?.d).includes(norm(T.busca)));

    function topo() {
      const d = T.dados;
      const grupos = (d?.grupos || []).slice().sort((a, b) => a.order - b.order);
      const opts = grupos.map(g => {
        const ds = d.deuses.filter(x => x.grupo === g.id);
        return ds.length ? `<optgroup label="${esc(g.name)}">${ds.map(x => `<option value="${esc(x.id)}"${x.id === T.deus ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</optgroup>` : '';
      }).join('');
      const filtros = [['todos', 'Todas'], ...ORDEM_ST.map(s => [s, STATUS[s].l])];
      return `<div class="kd-topo">
        <button class="os-btn os-btn--ghost kd-voltar" type="button" data-kd="panorama"${T.deus ? '' : ' aria-current="page"'}>Panorama</button>
        <label class="kd-campo"><span class="kd-sr">Deus</span><select data-kd-deus><option value="">Escolher deus…</option>${opts}</select></label>
        <label class="kd-campo kd-busca"><span class="kd-sr">Buscar habilidade</span><input type="search" data-kd-busca placeholder="Buscar habilidade" value="${esc(T.busca)}"></label>
        <div class="kd-filtros" role="group" aria-label="Filtrar por estado">${filtros.map(([v, l]) => `<button type="button" class="kd-filtro${T.filtro === v ? ' is-on' : ''}" data-kd-filtro="${v}" aria-pressed="${T.filtro === v}">${v === 'todos' ? '' : dot(v)}${l}</button>`).join('')}</div>
      </div>`;
    }

    function panorama() {
      const d = T.dados;
      const tot = {}; let lap = 0, n = 0;
      for (const x of d.deuses) { for (const s of ORDEM_ST) tot[s] = (tot[s] || 0) + (x.cont[s] || 0); lap += x.lapidadas || 0; n += x.hab.length; }
      const busca = norm(T.busca);
      const grupos = d.grupos.slice().sort((a, b) => a.order - b.order).map(g => {
        const ds = d.deuses.filter(x => x.grupo === g.id && (!busca || norm(x.nome).includes(busca) || (x.aliases || []).some(a => norm(a).includes(busca)) || x.hab.some(h => norm(h.n).includes(busca))));
        if (!ds.length) return '';
        return `<section class="kd-grupo"><h3 class="kd-rot">${esc(g.name)}</h3><div class="kd-cards">${ds.map(x => {
          const total = x.hab.length;
          const play = x.cont['para-playtest'] || 0, rev = x.cont['em-revisao'] || 0;
          return `<button type="button" class="kd-card" data-kd-abrir="${esc(x.id)}">
            <span class="kd-card-top"><b>${esc(x.nome)}</b>${badgeAcesso(x)}</span>
            ${barra(x.cont, total)}
            <span class="kd-card-info">${total} habilidades · ${rev} em revisão · ${play} em playtest</span>
            <span class="kd-card-info kd-card-lap">${x.lapidadas || 0} de ${total} com texto final</span>
          </button>`;
        }).join('')}</div></section>`;
      }).join('');
      return `<div class="kd-pan">
        <header class="kd-cab">
          <div><small class="kd-rot">Prévia dos Donos</small><h2>Kits Divinos</h2>
          <p>Os ${d.deuses.length} kits como estão na Oficina, organizados por trajetória. ${n} habilidades, ${lap} com texto final.</p></div>
          <div class="kd-cab-barra">${barra(tot, n)}${legenda()}</div>
        </header>
        ${grupos || '<p class="kd-vazio">Nada com esse nome.</p>'}
        <p class="kd-rodape">Gerado em ${esc(new Date(d.geradoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}. Os textos aqui são a versão de leitura; a Oficina continua sendo a fonte das mecânicas.</p>
      </div>`;
    }

    function chip(ent, h, set, sel) {
      const cls = ['kd-hab'];
      if (h.i === T.sel) cls.push('is-sel');
      if (set.has(h.i)) cls.push('is-plano');
      if (sel) {
        if (idsDe(sel.pr).includes(h.i)) cls.push('is-req');
        if ((ent.libera.get(sel.i) || []).includes(h)) cls.push('is-lib');
      }
      if (!passaFiltro(h)) cls.push('is-fora');
      const bloq = h.pr && !cumpre(ent, h.pr, h, set);
      return `<button type="button" class="${cls.join(' ')}" data-kd-hab="${esc(h.i)}" title="${esc(h.n)}${bloq ? ' · pré-requisito em aberto' : ''}">${dot(h.st)}<span>${esc(h.n)}</span>${bloq ? cadeado : ''}${set.has(h.i) ? '<svg class="kd-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4 8-9"/></svg>' : ''}</button>`;
    }

    function mapa(ent, set) {
      const d = ent.d;
      const sel = T.sel ? ent.por.get(T.sel) : null;
      const doms = d.dominios.slice();
      const extras = [...new Set(d.hab.map(h => h.d).filter(x => !doms.some(dd => dd.id === x)))];
      for (const x of extras) doms.push({ id: x, l: x ? x : 'Sem domínio', nota: '' });
      const linhas = [{ k: 'p', l: 'Passivas', sub: `até ${d.passivasMax}` }];
      if (d.hab.some(h => h.k === 'a' && !h.s)) linhas.push({ k: 'a0', l: 'Sem slot', sub: 'do Core' });
      for (const p of T.dados.progressao) linhas.push({ k: 'a', s: p.slot, l: `H${p.slot}`, sub: `nível ${p.level}`, custo: p.cost });
      const cel = (lin, dom) => d.hab.filter(h => h.d === dom.id && (lin.k === 'p' ? h.k === 'p' : lin.k === 'a0' ? h.k === 'a' && !h.s : h.k === 'a' && h.s === lin.s));
      const grade = linhas.map(lin => {
        const sep = lin.s === 5 ? `<div class="kd-sep" role="presentation"><span>Daqui em diante, as ativas crescem por estacas: ${ESTACAS.join(' · ')}</span></div>` : '';
        const ocupado = lin.s && [...set].some(id => ent.por.get(id)?.k === 'a' && ent.por.get(id)?.s === lin.s);
        return sep + `<div class="kd-linha${lin.k === 'p' ? ' kd-linha--p' : ''}${ocupado ? ' is-ocupada' : ''}">
          <div class="kd-slot"><b>${esc(lin.l)}</b><small>${esc(lin.sub)}</small>${lin.custo ? `<small>${lin.custo} En</small>` : ''}</div>
          ${doms.map(dom => `<div class="kd-cel" data-dom="${esc(dom.id)}">${cel(lin, dom).map(h => chip(ent, h, set, sel)).join('')}</div>`).join('')}
        </div>`;
      }).join('');
      return `<div class="kd-mapa-scroll"><div class="kd-mapa" style="--kd-cols:${doms.length}">
        <div class="kd-linha kd-linha--cab"><div class="kd-slot"></div>${doms.map(dom => `<div class="kd-dom" title="${esc(dom.nota || '')}"><b>${esc(dom.l)}</b>${dom.nota ? `<small>${esc(dom.nota)}</small>` : ''}</div>`).join('')}</div>
        ${grade}
      </div></div>`;
    }

    function blocoReq(ent, h, set) {
      if (!h.pr) return '';
      const item = x => {
        if (typeof x === 'object') return `<span class="kd-req kd-req--grupo${itemOk(ent, x, h, set) ? ' is-ok' : ''}">${esc(rotuloItem(ent, x))}</span>`;
        const m = RE_DOM.exec(x);
        const ok = itemOk(ent, x, h, set);
        if (m || x.includes('@') || !ent.por.has(x)) {
          const morto = quebrados(ent, { op: 'OU', it: [x] }).length;
          return `<span class="kd-req${ok ? ' is-ok' : ''}${morto ? ' is-morto' : ''}">${esc(rotuloItem(ent, x))}${morto ? ' · fora do kit' : ''}</span>`;
        }
        const o = ent.por.get(x);
        return `<button type="button" class="kd-req${ok ? ' is-ok' : ''}" data-kd-hab="${esc(x)}">${dot(o.st)}${esc(o.n)}${o.s ? ` <small>H${o.s}</small>` : o.k === 'p' ? ' <small>passiva</small>' : ''}</button>`;
      };
      const tit = h.pr.it.length === 1 ? 'Requer' : h.pr.op === 'E' ? 'Requer todas' : 'Requer uma destas';
      return `<div class="kd-bloco"><small class="kd-rot">${tit}</small><div class="kd-reqs">${h.pr.it.map(item).join('')}</div></div>`;
    }

    function detalhe(ent, set) {
      const h = T.sel ? ent.por.get(T.sel) : null;
      if (!h) return `<aside class="kd-det kd-det--vazio" aria-live="polite"><p><b>Escolha uma habilidade no mapa.</b></p><p>O painel mostra o texto, o que ela pede, o que ela libera e onde entra na trajetória. Com <em>Montar o caminho até aqui</em>, o planejador escolhe os pré-requisitos para você.</p>${legenda()}</aside>`;
      const d = ent.d;
      const p = casa(h.s);
      const st = STATUS[h.st] || STATUS.original;
      const noPlano = set.has(h.i);
      const bloq = h.pr && !cumpre(ent, h.pr, h, set);
      const conflito = h.k === 'a' && h.s && !noPlano ? [...set].map(id => ent.por.get(id)).find(o => o && o.k === 'a' && o.s === h.s) : null;
      const tx = h.tx || {};
      const efeito = h.m === 'tres'
        ? `<div class="kd-estacas">${[tx.e, tx.e2, tx.e3].map((t, i) => t ? `<div class="kd-estaca"><span class="kd-estaca-n">${ESTACAS[i]}</span><p>${esc(t)}</p></div>` : '').join('')}</div>`
        : tx.e ? `<div class="kd-efeito"><p>${esc(tx.e)}</p></div>` : '';
      const libera = ent.libera.get(h.i) || [];
      const meta = [h.k === 'p' ? 'Passiva' : 'Ativa', h.k === 'a' && h.s ? `H${h.s} · nível ${p?.level ?? '—'}` : '', nomeDom(d, h.d)].filter(Boolean);
      const regras = [];
      if (conflito) regras.push(`O H${h.s} da trajetória já tem ${esc(conflito.n)}. Cada slot comporta uma habilidade.`);
      if (bloq) regras.push(`Ainda falta o pré-requisito: ${esc(textoReq(ent, h.pr))}.`);
      const quebra = quebrados(ent, h.pr);
      return `<aside class="kd-det" aria-live="polite">
        <div class="kd-det-meta">${meta.map(m => `<span>${esc(m)}</span>`).join('')}</div>
        <h3>${esc(h.n)}</h3>
        <div class="kd-det-tags"><span class="kd-pill kd-st-${st.c}">${dot(h.st)}${st.l}</span><span class="kd-pill">${esc(ORIGEM[h.o] || h.o)}</span>${h.c ? `<span class="kd-pill">${h.c} de Energia</span>` : ''}</div>
        ${tx.d ? `<p class="kd-desc">${esc(tx.d)}</p>` : ''}
        ${efeito}
        ${h.oc ? `<div class="kd-bloco kd-sobre"><small class="kd-rot">Sobrecarga · +${esc(h.oc.c)} de Energia</small><p>${esc(h.oc.e || '')}</p>${h.oc.cd ? `<p class="kd-sobre-cd">Depois: ${esc(h.oc.cd)}</p>` : ''}</div>` : ''}
        ${blocoReq(ent, h, set)}
        ${libera.length ? `<div class="kd-bloco"><small class="kd-rot">Libera</small><div class="kd-reqs">${libera.map(o => `<button type="button" class="kd-req kd-req--lib" data-kd-hab="${esc(o.i)}">${dot(o.st)}${esc(o.n)}${o.s ? ` <small>H${o.s}</small>` : ''}</button>`).join('')}</div></div>` : ''}
        ${regras.map(t => `<p class="kd-aviso">${t}</p>`).join('')}
        <div class="kd-acoes">
          <button type="button" class="os-btn${noPlano ? '' : ' os-btn--primary'}" data-kd-plano="${esc(h.i)}">${noPlano ? 'Tirar da trajetória' : 'Pôr na trajetória'}</button>
          ${bloq ? `<button type="button" class="os-btn" data-kd-caminho="${esc(h.i)}">Montar o caminho até aqui</button>` : ''}
        </div>
        ${h.pe || quebra.length || h.lp !== 1 ? `<div class="kd-nota"><small class="kd-rot">Nota da revisão · só Donos</small>
          ${h.pe ? `<p>${esc(h.pe)}</p>` : ''}
          ${quebra.length ? `<p>O pré-requisito aponta para ${quebra.map(x => `“${esc(bonito(x))}”`).join(', ')}, que não está mais no kit.</p>` : ''}
          ${h.lp !== 1 ? `<p>${h.lp === 2 ? 'O texto mudou na Oficina depois da lapidação; esta é a versão de oficina.' : 'Texto ainda na versão de oficina, sem a lapidação final.'}</p>` : ''}
        </div>` : ''}
      </aside>`;
    }

    function trajetoria(ent, set) {
      const d = ent.d;
      const prog = T.dados.progressao;
      const passivas = [...set].map(id => ent.por.get(id)).filter(h => h && h.k === 'p');
      const { regras, revisao } = avisosPlano(ent, set);
      const maior = Math.max(0, ...[...set].map(id => ent.por.get(id)?.s || 0));
      const slots = prog.map(p => {
        const hs = [...set].map(id => ent.por.get(id)).filter(h => h && h.k === 'a' && h.s === p.slot);
        return `<div class="kd-tr-slot${hs.length > 1 ? ' is-conflito' : ''}${hs.length ? ' is-cheio' : ''}"><small>H${p.slot} · nv ${p.level}</small>${hs.length ? hs.map(h => `<button type="button" data-kd-hab="${esc(h.i)}">${dot(h.st)}${esc(h.n)}</button>`).join('') : '<span class="kd-tr-vazio">livre</span>'}</div>`;
      }).join('');
      return `<section class="kd-tr" aria-label="Trajetória planejada">
        <div class="kd-tr-cab"><div><small class="kd-rot">Planejador</small><h3>Trajetória</h3></div>
          <p>${set.size ? `${set.size} escolhas${maior ? ` · pede nível ${casa(maior)?.level ?? '—'}` : ''} · passivas ${passivas.length} de ${d.passivasMax}` : 'Vazia. Escolha uma habilidade no mapa e use “Pôr na trajetória”.'}</p>
          ${set.size ? '<button type="button" class="os-btn os-btn--ghost" data-kd="limpar">Limpar</button>' : ''}</div>
        <div class="kd-tr-slots">${slots}</div>
        ${passivas.length ? `<div class="kd-tr-pas"><small class="kd-rot">Passivas</small>${passivas.map(h => `<button type="button" data-kd-hab="${esc(h.i)}">${dot(h.st)}${esc(h.n)}</button>`).join('')}</div>` : ''}
        ${regras.length ? `<div class="kd-avisos"><small class="kd-rot">Regras do jogo</small>${regras.map(a => `<p class="kd-aviso">${esc(a.t)}${a.caminho ? ` <button type="button" class="kd-link" data-kd-caminho="${esc(a.caminho)}">montar caminho</button>` : ''}</p>`).join('')}</div>` : ''}
        ${revisao.length ? `<div class="kd-nota"><small class="kd-rot">Notas da revisão · só Donos</small>${revisao.map(a => `<p>${esc(a.t)}</p>`).join('')}</div>` : ''}
      </section>`;
    }

    function telaDeus(ent) {
      const d = ent.d;
      const set = plano(ent);
      const total = d.hab.length;
      const rec = (d.recursos || []).length ? d.recursos.map(r => `<span class="kd-pill">${esc(r)}</span>`).join('') : '';
      return `<div class="kd-deus">
        <header class="kd-cab kd-cab--deus">
          <div><small class="kd-rot">${esc(d.grupoLabel || '')}</small><h2>${esc(d.nome)} ${badgeAcesso(d)}</h2>
            ${d.acessoNota ? `<p class="kd-acesso-nota">${esc(d.acessoNota)}</p>` : ''}
            <div class="kd-det-tags"><span class="kd-pill">Conjuração · ${esc(ATRIB[d.atributo] || d.atributo)}</span><span class="kd-pill">Passivas · até ${d.passivasMax}</span>${rec}</div></div>
          <div class="kd-cab-barra">${barra(d.cont, total)}<small>${total} habilidades · ${d.lapidadas || 0} com texto final</small></div>
        </header>
        <div class="kd-deus-grade">
          <div class="kd-deus-esq">${mapa(ent, set)}${trajetoria(ent, set)}</div>
          ${detalhe(ent, set)}
        </div>
      </div>`;
    }

    /* ---------------------------------------------------------------- render */
    function render() {
      if (!T.chave) { body.innerHTML = '<div class="kd-vazio"><p><b>Prévia restrita.</b></p><p>Os Kits Divinos em revisão só aparecem para quem tem o cargo de Dono no Guia.</p></div>'; return; }
      if (T.erro) { body.innerHTML = `<div class="kd-vazio"><p><b>Não consegui abrir os kits.</b></p><p>${esc(T.erro)}</p><button type="button" class="os-btn" data-kd="tentar">Tentar de novo</button></div>`; return; }
      if (!T.dados) { body.innerHTML = '<div class="kd-vazio"><p>Abrindo os kits…</p></div>'; return; }
      const ent = deusAtual();
      const rolagem = body.scrollTop;
      body.innerHTML = `<div class="kd">${topo()}<div class="kd-main">${ent ? telaDeus(ent) : panorama()}</div></div>`;
      body.scrollTop = rolagem;
    }
    function abrirDeus(id, opts = {}) {
      T.deus = id && idx.has(id) ? id : null;
      gravarLocal('kd_deus', T.deus);
      T.sel = opts.sel || null;
      render();
      body.scrollTop = 0;
    }

    /* ---------------------------------------------------------------- eventos */
    body.addEventListener('click', ev => {
      const t = ev.target.closest('button');
      if (!t || !body.contains(t)) return;
      const ent = deusAtual();
      if (t.dataset.kd === 'panorama') return abrirDeus(null);
      if (t.dataset.kd === 'tentar') { T.erro = null; render(); carregar().then(render); return; }
      if (t.dataset.kdAbrir) return abrirDeus(t.dataset.kdAbrir);
      if (t.dataset.kdFiltro) { T.filtro = t.dataset.kdFiltro; return render(); }
      if (!ent) return;
      if (t.dataset.kdHab) {
        T.sel = T.sel === t.dataset.kdHab && t.classList.contains('kd-hab') ? null : t.dataset.kdHab;
        render();
        const det = $('.kd-det', body);
        if (det && det.getBoundingClientRect().top > body.getBoundingClientRect().bottom - 80) det.scrollIntoView({ block: 'start', behavior: A.reduced?.() ? 'auto' : 'smooth' });
        return;
      }
      if (t.dataset.kd === 'limpar') { gravarPlano(ent, new Set()); toast('Trajetória limpa.'); return render(); }
      if (t.dataset.kdPlano) {
        const set = plano(ent), id = t.dataset.kdPlano, h = ent.por.get(id);
        if (set.has(id)) set.delete(id); else set.add(id);
        gravarPlano(ent, set);
        if (set.has(id) && h?.pr && !cumpre(ent, h.pr, h, set)) toast(`${h.n} entrou, mas o pré-requisito ainda está em aberto.`);
        return render();
      }
      if (t.dataset.kdCaminho) {
        const h = ent.por.get(t.dataset.kdCaminho);
        if (!h) return;
        const r = montarCaminho(ent, h);
        if (!r) { toast('Não achei um caminho sem disputar slot com o que já está na trajetória.'); return; }
        gravarPlano(ent, r.set);
        T.sel = h.i;
        const extra = r.novos.filter(x => x.i !== h.i);
        toast(extra.length ? `Caminho montado: ${extra.map(x => x.n).join(', ')}.` : `${h.n} entrou na trajetória.`);
        return render();
      }
    });
    body.addEventListener('change', ev => {
      if (ev.target.matches('[data-kd-deus]')) abrirDeus(ev.target.value || null);
    });
    body.addEventListener('input', ev => {
      if (!ev.target.matches('[data-kd-busca]')) return;
      T.busca = ev.target.value;
      const pos = ev.target.selectionStart;
      render();
      const i = $('[data-kd-busca]', body);
      if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} }
    });

    /* ---------------------------------------------------------------- botão nas páginas dos deuses */
    let agendado = false;
    function marcarDeuses() {
      if (agendado) return;
      agendado = true;
      requestAnimationFrame(() => {
        agendado = false;
        if (!html.classList.contains('kd-liberada')) return;
        // Só os deuses que têm kit na prévia ganham o botão; até os dados chegarem, nenhum.
        if (!T.dados) { carregar().then(d => { if (d) marcarDeuses(); }); return; }
        document.querySelectorAll('section.deity-detail[data-core-id]').forEach(sec => {
          const alvo = sec.querySelector('.deity-title') || sec;
          if (alvo.querySelector('.kd-ver') || !apelidos.has(norm(sec.dataset.coreId))) return;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'kd-ver';
          b.dataset.kdCore = sec.dataset.coreId;
          b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M6 16V9a3 3 0 0 1 3-3h7M8 18h8"/></svg>Ver kit novo<small>Donos</small>';
          alvo.append(b);
        });
      });
    }
    document.addEventListener('click', async ev => {
      const b = ev.target.closest('.kd-ver');
      if (!b) return;
      ev.preventDefault();
      T.pendente = b.dataset.kdCore;
      await A.openUtil('kits');
    });
    const conteudo = $('#content');
    if (conteudo) new MutationObserver(() => { if (html.classList.contains('kd-liberada')) marcarDeuses(); }).observe(conteudo, { childList: true, subtree: true });

    /* ---------------------------------------------------------------- integração */
    window.addEventListener('duodecima:conta', conferir);
    P.hooks = P.hooks || {};
    P.hooks.kits = {
      async open() {
        render();
        if (!T.chave) await conferir();
        await carregar();
        if (T.pendente) {
          const id = apelidos.get(norm(T.pendente)) || apelidos.get(norm(T.pendente).replace(/-/g, ''));
          T.pendente = null;
          if (id) { T.deus = id; T.sel = null; gravarLocal('kd_deus', id); body.scrollTop = 0; }
        }
        render();
      }
    };
    P.kits = { estado: T, marcarDeuses, recarregar: () => { T.dados = null; return carregar().then(render); } };
    conferir();
  }

  if (window.PRINCIPIA && window.PRINCIPIA.api) start();
  else window.addEventListener('principia:ready', start, { once: true });
})();
