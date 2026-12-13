/* GUIA DA DUODÉCIMA · Ficha · Autômatos (Vulcano › Autômato).
   Os chassis vêm do Core (bloco "variants" da habilidade): vida por fórmula ("20 + (6 × dezena do nível da
   prole)"), defesa, traços e habilidades com estacas próprias. Cada autômato construído fica em
   state.automatons (fora do motor, que não conhece construtos) e aparece na aba Companheiros, com vida
   calculada, vida máxima manual quando a Staff ou uma bênção pedir, e estacas do próprio chassi.
   Bênçãos de Rebento do tipo "construct" (Ápice da Criação) somam HP e dano aqui. */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc, ICO } = FG;
    const acoes = FG.acoes;
    const S = FG.S;
    const toast = m => window.PRINCIPIA?.api?.toast?.(m);
    const GOD = 'vulcano', HAB = 'automato';
    const maiuscula = t => { const x = String(t || '').trim(); return x ? x[0].toUpperCase() + x.slice(1) : ''; };

    // A habilidade no baralho (própria ou herdada por legado); sem ela, o Core serve de referência.
    const habilidade = M => FG.todasHabilidades?.(M).find(a => a.id === HAB && (a.sourceGodId || M.state.godId) === GOD) || null;
    const doCore = () => (S.D?.abilities?.[GOD]?.actives || []).find(a => a.id === HAB) || null;
    const variantes = M => ((habilidade(M) || doCore())?.coreBlocks || []).find(b => b.type === 'variants')?.items || [];
    const lista = M => (Array.isArray(M.state.automatons) ? M.state.automatons : []);
    const ehAutomato = (M, a) => a?.id === HAB && (a.sourceGodId || M.state.godId) === GOD;

    // "20 + (6 × dezena do nível da prole)" → base 20, +6 por dezena completa de nível.
    function formula(txt) {
      const m = String(txt || '').match(/(\d+)\s*\+\s*\(?\s*(\d+)\s*[×x*]\s*dezena/i);
      return m ? { base: Number(m[1]), porDezena: Number(m[2]) } : null;
    }
    function vidaChassi(M, v) {
      const f = formula(v?.stats?.hpFormula);
      if (!f) return null;
      const dezenas = Math.floor((Number(M.state.level) || 0) / 10);
      const b = FG.bencao?.construto?.(M, GOD, HAB);
      const bonus = b?.hp || 0;
      return { ...f, dezenas, bonus, nomeBonus: b?.nome || '', total: f.base + f.porDezena * dezenas + bonus };
    }
    const contaVida = v => v ? `${v.base} + ${v.porDezena} × ${v.dezenas}${v.bonus ? ` + ${v.bonus} (${v.nomeBonus})` : ''}` : '';
    const chassiDe = (M, x) => variantes(M).find(v => v.id === x.chassis) || variantes(M)[0] || null;
    const vidaMax = (M, x) => {
      if (Number(x.hpMaxManual) > 0) return Math.floor(Number(x.hpMaxManual));
      return vidaChassi(M, chassiDe(M, x))?.total || 1;
    };
    const vidaAtual = (M, x) => { const max = vidaMax(M, x); return x.currentHp == null ? max : FG.clamp(Number(x.currentHp) || 0, 0, max); };
    const limiteAtivos = M => Math.max(0, Math.floor((Number(M.bp?.()) || 0) / 2));
    const ativos = M => lista(M).filter(x => x.active).length;

    // Bônus de dano da bênção vale para o que causa dano (não para o que reduz dano).
    const causaDano = t => /\bdano\b/i.test(t) && !/\breduz/i.test(t);
    const tierDe = (tiers, est) => (tiers || []).find(t => est >= Number(t.min ?? 0) && (t.max == null || est <= Number(t.max)));
    // Habilidades do chassi; com est = null mostra todas as faixas sem marcar a atual.
    function habilidadesChassi(M, v, est, comBonus = true) {
      const b = comBonus ? FG.bencao?.construto?.(M, GOD, HAB) : null;
      const mais = t => (b?.dano && causaDano(t) ? ` <em class="fg-bencao-mais">+${esc(b.dano)} · ${esc(b.nome)}</em>` : '');
      return (v.abilities || []).map(h => {
        const atual = est == null ? null : tierDe(h.tiers, est);
        const faixas = (h.tiers || []).length ? `<div class="fg-var-tiers">${h.tiers.map(t => `<div class="fg-tier${atual === t ? ' is-now' : ''}"><b>${esc(t.label || `${t.min}+`)}${atual === t ? '<br><small>atual</small>' : ''}</b><span>${esc(maiuscula(t.text))}${mais(t.text)}</span></div>`).join('')}</div>` : '';
        return `<div class="fg-var-hab"><b>${esc(h.name)}</b>${h.description ? `<p>${esc(h.description)}${(h.tiers || []).length ? '' : mais(h.description)}</p>` : ''}${faixas}</div>`;
      }).join('');
    }
    function statsChassi(M, v) {
      if (!v?.stats) return '';
      const vida = vidaChassi(M, v);
      return `<div class="fg-var-stats">${v.stats.hpFormula ? `<span><small>Vida</small><b>${vida ? vida.total : '—'}</b><em>${esc(vida ? contaVida(vida) : v.stats.hpFormula)}</em></span>` : ''}${v.stats.defense != null ? `<span><small>Defesa</small><b>${esc(v.stats.defense)}</b></span>` : ''}</div>`;
    }

    /* ---------------------------------------------------------------- aba Companheiros */
    const arte = x => x.image || FG.arteDe(GOD);
    function cartaAuto(c, x, i) {
      const { M } = c, max = vidaMax(M, x), hp = vidaAtual(M, x), v = chassiDe(M, x);
      const pode = x.active || ativos(M) < limiteAtivos(M);
      return `<article class="fg-fam fg-auto${x.active ? ' is-on' : ''}" style="animation-delay:${i * 60}ms">
        <button class="fg-fam-art" type="button" data-a="auto-abrir" data-id="${esc(x.id)}" style="all:unset;display:block;position:relative;height:130px;cursor:pointer;background:#0b0809" aria-label="Abrir ${esc(x.name || 'autômato')}">
          <img src="${FG.src(arte(x))}" alt=""${x.image ? ' class="is-own"' : ''} style="width:100%;height:100%;object-fit:cover">
          <span><small>Autômato${v ? ' · ' + esc(v.name || v.label || '') : ''}</small><b>${esc(x.name || 'Autômato')}</b></span>
        </button>
        <div class="fg-fam-body">
          <div style="display:flex;align-items:center;gap:10px"><span class="fg-label">Vida</span><div class="fg-bar" style="flex:1"><i style="width:${max ? Math.round(hp / max * 100) : 0}%"></i></div><div class="fg-stepper"><button type="button" data-a="auto-hp" data-id="${esc(x.id)}" data-d="-1" aria-label="Menos 1 de vida">−</button><b style="font-size:18px;min-width:40px">${hp}/${max}</b><button type="button" data-a="auto-hp" data-id="${esc(x.id)}" data-d="1" aria-label="Mais 1 de vida">+</button></div></div>
          <div class="fg-auto-meta">${v?.stats?.defense != null ? `<span>Defesa <b>${esc(v.stats.defense)}</b></span>` : ''}<span>Estacas <b>${Number(x.stakes) || 0}</b></span>${Number(x.hpMaxManual) > 0 ? '<span>Vida máxima manual</span>' : ''}${hp === 0 ? '<span class="fg-auto-off">Desativado</span>' : ''}</div>
          <div class="fg-actions">
            <label class="fg-check" title="${pode ? '' : 'Limite de autômatos ativos atingido'}"><input type="checkbox" data-a="auto-ativo" data-id="${esc(x.id)}"${x.active ? ' checked' : ''}${pode ? '' : ' disabled'}> Ativo</label>
            <span style="flex:1"></span>
            <button class="fg-btn fg-btn--sm" type="button" data-a="auto-abrir" data-id="${esc(x.id)}">Abrir ficha</button>
          </div>
        </div>
      </article>`;
    }
    function secao(c) {
      const { M } = c;
      const tem = !!habilidade(M), itens = lista(M);
      if (!tem && !itens.length) return '';
      const b = FG.bencao?.construto?.(M, GOD, HAB);
      return `<div class="fg-sec-head" style="margin-top:18px">
          <div style="display:flex;flex-direction:column;gap:6px"><span class="fg-kicker">Vulcano · Autômato</span><h3 class="fg-h" style="margin:0">Autômatos</h3></div>
          <div class="fg-actions"><span class="fg-chip" style="color:inherit;background:var(--os-win-soft);border-color:var(--os-win-line)">Ativos ${ativos(M)}/${limiteAtivos(M)}</span>${tem ? `<button class="fg-btn fg-btn--sm" type="button" data-a="auto-novo">${ICO.plus}Autômato</button>` : ''}</div>
        </div>
        <p class="fg-note">Ativos ao mesmo tempo: metade do bônus de proficiência, arredondada para baixo. Corpos acima disso ficam inertes. Em 0 HP o autômato fica Desativado até ser reparado.${b ? ` <strong>${esc(b.nome)}</strong>: +${b.hp} HP e +${esc(b.dano)} de dano em todo autômato.` : ''}</p>
        ${itens.length ? `<div class="fg-fams">${itens.map((x, i) => cartaAuto(c, x, i)).join('')}</div>` : '<p class="fg-empty-line">Nenhum autômato construído ainda.</p>'}`;
    }

    FG.gavetas.automato = (c, d) => {
      const { M } = c;
      const x = lista(M).find(y => y.id === d.id);
      if (!x) return '';
      const p = `automatons[id=${x.id}]`;
      const v = chassiDe(M, x), vida = vidaChassi(M, v), max = vidaMax(M, x), hp = vidaAtual(M, x);
      const est = Number(x.stakes) || 0;
      return `<div class="fg-drawer-head"><img src="${FG.src(arte(x))}" alt=""${x.image ? ' class="is-own"' : ''}><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button><span class="fg-drawer-tags"><span class="fg-tag fg-tag--gold">Autômato</span>${v ? `<span class="fg-tag">${esc(v.name || '')}</span>` : ''}${x.active ? '<span class="fg-tag fg-tag--red">Ativo</span>' : ''}${hp === 0 ? '<span class="fg-tag">Desativado</span>' : ''}</span></div>
        <div class="fg-drawer-body">
          <h3>${esc(x.name || 'Autômato')}</h3>
          <div class="fg-form">
            <label class="fg-field"><span>Nome</span><input data-a="campo" data-render data-path="${p}.name" value="${esc(x.name || '')}"></label>
            <label class="fg-field"><span>Chassi</span><select data-a="auto-chassi" data-id="${esc(x.id)}">${variantes(M).map(o => `<option value="${esc(o.id)}"${o.id === v?.id ? ' selected' : ''}>${esc(o.name || o.label || o.id)}</option>`).join('')}</select></label>
            <label class="fg-field"><span>Vida atual (máx. ${max})</span><input type="number" min="0" max="${max}" step="1" data-a="campo" data-tipo="int" data-render data-path="${p}.currentHp" value="${hp}"></label>
            <label class="fg-field"><span>Vida máxima manual</span><input type="number" min="1" step="1" data-a="auto-hpmax" data-id="${esc(x.id)}" value="${Number(x.hpMaxManual) > 0 ? Math.floor(Number(x.hpMaxManual)) : ''}" placeholder="${vida ? `Automática: ${vida.total}` : 'Vida máxima'}"></label>
          </div>
          <p class="fg-muted" style="font-size:12.5px">${vida ? `Vida do chassi: <strong>${vida.total}</strong> = ${esc(contaVida(vida))}.` : ''} Deixe a vida máxima manual vazia para usar a do chassi; preencha quando a Staff ou um efeito mudar o valor.</p>
          <div class="fg-box" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="fg-label">Estacas deste autômato</span><b class="fg-anton" style="font-size:24px">${est} <small class="fg-muted" style="font:600 13px Inter">/ 30</small></b></div>
            <input type="range" min="0" max="30" value="${est}" data-a="auto-estacas" data-vivo data-id="${esc(x.id)}" aria-label="Estacas de ${esc(x.name || 'autômato')}">
          </div>
          ${v ? `<div class="fg-var-item">${v.description ? `<p>${esc(v.description)}</p>` : ''}${statsChassi(M, v)}${(v.traits || []).length ? `<ul class="fg-var-tracos">${v.traits.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${habilidadesChassi(M, v, est)}</div>` : ''}
          <label class="fg-field"><span>Notas</span><textarea data-a="campo" data-vivo data-path="${p}.notes" rows="3" placeholder="Função, materiais, módulos, reparos…">${esc(x.notes || '')}</textarea></label>
          <div class="fg-actions"><label class="fg-btn fg-btn--sm" style="cursor:pointer">${x.image ? 'Trocar a imagem' : 'Pôr uma imagem'}<input type="file" accept="image/*,.heic,.heif" data-a="auto-img" data-id="${esc(x.id)}" hidden></label>${x.image ? `<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="auto-img-tirar" data-id="${esc(x.id)}">Tirar a imagem</button>` : ''}</div>
        </div>
        <div class="fg-drawer-foot"><button class="fg-btn fg-btn--danger" type="button" data-a="auto-remover" data-id="${esc(x.id)}">Remover autômato</button></div>`;
    };

    /* ---------------------------------------------------------------- ações */
    const achar = id => lista(S.M).find(x => x.id === id);
    const pronto = () => { FG.salvar(); FG.render(); };
    acoes['auto-novo'] = () => {
      const s = S.M.state, v = variantes(S.M)[0];
      s.automatons = lista(S.M);
      const x = { id: FG.uid('auto'), name: `Autômato ${s.automatons.length + 1}`, chassis: v?.id || '', currentHp: null, hpMaxManual: null, stakes: 0, active: false, notes: '', image: '' };
      x.active = ativos(S.M) < limiteAtivos(S.M);
      s.automatons.push(x);
      pronto(); FG.abrirGaveta('automato', { id: x.id });
    };
    acoes['auto-abrir'] = el => FG.abrirGaveta('automato', { id: el.dataset.id });
    acoes['auto-hp'] = el => { const x = achar(el.dataset.id); if (!x) return; x.currentHp = FG.clamp(vidaAtual(S.M, x) + Number(el.dataset.d), 0, vidaMax(S.M, x)); pronto(); };
    acoes['auto-ativo'] = el => {
      const x = achar(el.dataset.id); if (!x) return;
      // A caixa dispara click e change: conta só os outros ativos para não barrar a segunda chamada.
      if (el.checked && !x.active && ativos(S.M) >= limiteAtivos(S.M)) { toast(`Limite de autômatos ativos: ${limiteAtivos(S.M)} (metade do bônus de proficiência).`); el.checked = false; return; }
      x.active = el.checked; pronto();
    };
    acoes['auto-chassi'] = el => { const x = achar(el.dataset.id); if (!x) return; const antes = vidaAtual(S.M, x) === vidaMax(S.M, x); x.chassis = el.value; if (antes) x.currentHp = null; pronto(); };
    acoes['auto-hpmax'] = (el, ev) => {
      if (ev.type === 'input') return;
      const x = achar(el.dataset.id); if (!x) return;
      const n = Math.floor(Number(el.value));
      x.hpMaxManual = el.value === '' || !(n > 0) ? null : n;
      if (x.currentHp != null) x.currentHp = Math.min(Number(x.currentHp) || 0, vidaMax(S.M, x));
      pronto();
    };
    acoes['auto-estacas'] = (el, ev) => {
      const x = achar(el.dataset.id); if (!x) return;
      x.stakes = FG.clamp(Number(el.value) || 0, 0, 30);
      FG.salvar();
      if (ev.type === 'input') {
        clearTimeout(acoes._autoT);
        acoes._autoT = setTimeout(() => { FG.render(); const valor = el.value; requestAnimationFrame(() => { const r = FG.achar ? FG.achar('.fg-drawer [data-a="auto-estacas"]') : document.querySelector('.fg-drawer [data-a="auto-estacas"]'); if (r) { r.value = valor; r.focus(); } }); }, 120);
      } else FG.render();
    };
    acoes['auto-img'] = async el => {
      const x = achar(el.dataset.id), arq = el.files?.[0];
      if (!x || !arq) return;
      try { x.image = await FG.imagem(arq, 900, 900); pronto(); } catch (e) { toast(e.message || String(e)); }
    };
    acoes['auto-img-tirar'] = el => { const x = achar(el.dataset.id); if (!x) return; x.image = ''; pronto(); };
    acoes['auto-remover'] = async el => {
      const x = achar(el.dataset.id);
      const ok = await FG.confirmar('Remover este autômato?', `${x?.name || 'Ele'} sai da ficha. Isso não tem como desfazer (exceto pelas versões salvas).`, 'Remover', true);
      if (!ok) return;
      S.M.state.automatons = lista(S.M).filter(y => y.id !== el.dataset.id);
      FG.fecharGaveta(); pronto();
    };

    FG.automatos = { ehAutomato, variantes, vidaChassi, contaVida, statsChassi, habilidadesChassi, secao, lista };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
