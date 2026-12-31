/* GUIA DA DUODÉCIMA · Ficha · aba Poderes (baralho de habilidades e gaveta de cada carta). */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc, ICO, sinal } = FG;
    const acoes = FG.acoes;
    const TINTA_ATIVA = 'linear-gradient(180deg,rgba(211,17,42,.5),rgba(40,0,6,.85))';
    const TINTA_PASSIVA = 'linear-gradient(180deg,rgba(201,154,46,.55),rgba(60,30,0,.8))';
    const maiuscula = t => { const x = String(t || '').trim(); return x ? x[0].toUpperCase() + x.slice(1) : ''; };

    const todas = M => { const set = M.effectiveAbilitySet(); return [...(set?.passives || []).map(a => ({ ...a, _tipo: 'passiva' })), ...(set?.actives || []).map(a => ({ ...a, _tipo: 'ativa' }))]; };
    const bloqueada = (M, a) => a._tipo === 'ativa' && Number(a.level) > Number(M.state.level);
    const indiceFaixa = est => (est >= 30 ? 2 : est >= 16 ? 1 : 0);
    const corrido = t => window.FichaTexto?.corrido?.(t) ?? t;
    function resumoCarta(M, a) {
      if (a.tiers) return maiuscula(corrido(M.tierText(a, M.stakesOf(a))));
      const nota = (a.coreBlocks || []).find(b => b.type === 'note' && b.text);
      return maiuscula(corrido(nota?.text || a.extra || a.summary || ''));
    }
    function arte(M, a) {
      const visual = M.state.abilityVisuals?.[M.abilityKey(a)];
      if (visual?.imageUrl) return { src: visual.imageUrl, propria: true };
      return { src: FG.arteDe(a.sourceGodId || M.state.godId), propria: false };
    }
    FG.todasHabilidades = todas;
    // Espaço vazio da árvore como carta: mesmo tamanho e arte padrão das outras (apagada), com um + no lugar da arte.
    function cartaVaga(v, i) {
      const ativa = v.tipo === 'ativa';
      const tit = ativa ? (v.futuro ? 'Ainda não liberado' : 'Escolher habilidade') : 'Escolher passiva';
      const sub = ativa ? (v.futuro ? `Abre no nível ${v.nivel}` : `${v.custo} de Energia`) : `${v.livres} de ${v.lim} livres`;
      const tag = ativa ? `H${v.h}` : 'PASSIVA';
      return `<button class="fg-card fg-card--vaga${ativa ? ' is-active' : ''}${v.futuro ? ' is-lock' : ''}" type="button" data-a="arv-vaga" data-lado="${v.lado}"${ativa ? ` data-h="${v.h}"` : ''} style="animation-delay:${Math.min(i * 35, 700)}ms" aria-label="${esc(tag + ': ' + tit + (v.de ? ', legado de ' + v.de : ''))}">
        <span class="fg-card-art" style="--fg-tint:${ativa ? TINTA_ATIVA : TINTA_PASSIVA}"><img src="${FG.src(FG.arteDe(v.godId))}" alt=""></span>
        <span class="fg-card-tag">${tag}</span>
        <span class="fg-card-vaga-mais" aria-hidden="true">+</span>
        <span class="fg-card-body"><b>${tit}</b><small>${esc(sub)}</small></span>
        ${v.de ? `<span class="fg-card-src">Legado · ${esc(v.de)}</span>` : ''}
      </button>`;
    }
    // Linhagem: botão para trocar as habilidades de legado (também depois da criação), com aviso se algo salvo não bate com o Core.
    function barraLegado(M, s) {
      if (M.isTriumvir(s.godId) || !FG.linhagem) return '';
      const tipo = s.lineage?.type || 'normal', sub = M.secondaryGod();
      const n = FG.linhagem.problemas(M).length;
      return `<div class="fg-leg-barra">${tipo !== 'normal' && sub ? `<span class="fg-muted">${tipo === 'direct' ? 'Legado direto' : 'Legado composto'} · ${esc(sub.name)}</span>` : ''}<button class="fg-btn fg-btn--sm${n ? ' fg-btn--pri' : ''}" type="button" data-a="abrir-legado">${tipo === 'normal' ? 'Linhagem' : 'Mudar habilidades de legado'}${n ? ` <span class="fg-leg-n" title="Pontos para conferir na linhagem">${n}</span>` : ''}</button></div>`;
    }

    /* Carta de habilidade (também usada na mão da Visão geral). */
    FG.carta = (c, a, opts = {}) => {
      const { M } = c;
      a = a._tipo ? a : { ...a, _tipo: (M.effectiveAbilitySet()?.actives || []).some(x => x.id === a.id && x.sourceGodId === a.sourceGodId) ? 'ativa' : 'passiva' };
      const key = M.abilityKey(a);
      const lock = bloqueada(M, a);
      const est = M.stakesOf(a), idx = indiceFaixa(est);
      const img = arte(M, a);
      const sel = FG.S.drawer?.tipo === 'habilidade' && FG.S.drawer.key === key;
      const faixas = a.tiers ? [0, 1, 2].map(i => `<i class="${i <= idx ? 'on' : ''}"></i>`).join('') : '<i class="fixo"></i><i class="fixo"></i><i class="fixo"></i>';
      const pos = `${40 + (key.length * 7) % 40}% ${15 + (key.length * 5) % 30}%`;
      return `<button class="fg-card${a._tipo === 'ativa' ? ' is-active' : ''}${lock ? ' is-lock' : ''}${sel ? ' is-sel' : ''}" type="button" data-a="habilidade" data-key="${esc(key)}" style="${opts.estilo || ''}${opts.atraso ? ';animation-delay:' + opts.atraso : ''}" aria-label="${esc(a.name)}${lock ? ', liberada no nível ' + a.level : ''}">
        <span class="fg-card-art${img.propria ? ' is-own' : ''}" style="--fg-tint:${a._tipo === 'ativa' ? TINTA_ATIVA : TINTA_PASSIVA}"><img src="${FG.src(img.src)}" alt=""${img.propria ? ' class="is-own"' : ''} style="object-position:${pos}"></span>
        <span class="fg-card-tag">${a._tipo === 'ativa' ? 'ATIVA' : 'PASSIVA'}</span>
        ${a._tipo === 'ativa' && Number(a.cost) ? `<span class="fg-card-cost" title="Custo em Energia">${Number(a.cost)}</span>` : ''}
        ${lock ? `<span class="fg-card-lock">${ICO.lock}NV ${a.level}</span>` : ''}
        ${M.abilityInDeck(a) ? `<span class="fg-card-star" title="Na mão">${ICO.star}</span>` : ''}
        <span class="fg-card-body"><b>${esc(a.name)}</b><small>${esc(resumoCarta(M, a))}</small></span>
        ${a.authored ? '<span class="fg-card-bencao" title="Habilidade criada para este personagem">Autoral</span>' : ''}${a.legacyFrom ? `<span class="fg-card-src">Legado · ${esc(FG.godDe(a.legacyFrom)?.name || '')}</span>` : ''}
        ${FG.bencao?.daHabilidade?.(M, a)?.length ? '<span class="fg-card-bencao" title="Alterada pela bênção de Rebento">Bênção</span>' : ''}
        <span class="fg-card-tiers" aria-hidden="true">${faixas}</span>
      </button>`;
    };

    FG.abas.poderes = {
      render(c) {
        const { M, s } = c;
        if (M.isMortal()) return `<div class="fg-welcome"><h2>Sem kit divino</h2><p>Mortais da Névoa não têm habilidades de deus.${s.magic?.enabled ? ' As magias ficam na aba Magia.' : ''}</p></div>`;
        const f = FG.S.filtroPoderes || (FG.S.filtroPoderes = { tipo: 'todas', q: '' });
        const lista = todas(M);
        const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
        const qn = norm(f.q);
        const visiveis = lista.filter(a => (f.tipo === 'todas' || (f.tipo === 'mao' ? M.abilityInDeck(a) : f.tipo === 'livres' ? !bloqueada(M, a) : a._tipo === f.tipo)) && (!qn || norm(`${a.name} ${a.summary} ${M.tierText(a, M.stakesOf(a))}`).includes(qn)));
        // Espaços vazios da árvore viram cartas no fim do baralho (some com busca e com o filtro 'Na mão').
        const vagas = FG.arvore?.temKit?.(M) && !qn && f.tipo !== 'mao' ? FG.arvore.vagas(M).filter(v => f.tipo === 'todas' || (f.tipo === 'livres' ? !v.futuro : v.tipo === f.tipo)) : [];
        const contar = t => (t === 'todas' ? lista.length : t === 'mao' ? lista.filter(a => M.abilityInDeck(a)).length : t === 'livres' ? lista.filter(a => !bloqueada(M, a)).length : lista.filter(a => a._tipo === t).length);
        const g = M.god();
        const alvo = M.targetResources();
        // Deus com kit novo: alterna entre o baralho (cartas escolhidas) e a árvore (onde se escolhe).
        const arvore = !!FG.arvore?.temKit?.(M);
        const vista = arvore ? FG.arvore.vista(M) : 'baralho';
        const nomeDeus = esc((g?.name || '').split(' ')[0]);
        const topo = `<div style="display:flex;flex-direction:column;gap:8px;min-width:0"><span class="fg-kicker">${esc(M.isTriumvir(s.godId) ? 'Kit dos Triúnviros' : (g?.group || 'Kit'))}</span><h2 class="fg-h fg-h--big">${vista === 'arvore' ? 'Árvore' : 'Baralho'} de ${nomeDeus}</h2>${barraLegado(M, s)}</div>`;
        if (vista === 'arvore') return `<div class="fg-sec">
          <div class="fg-sec-head">${topo}${FG.arvore.alternador(c)}</div>
          ${FG.arvore.painel(c)}
        </div>`;
        return `<div class="fg-sec">
          <div class="fg-sec-head">
            ${topo}
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${arvore ? FG.arvore.alternador(c) : ''}
              <div class="fg-pills" role="group" aria-label="Filtrar cartas">${[['todas', 'Todas'], ['passiva', 'Passivas'], ['ativa', 'Ativas'], ['livres', 'Liberadas'], ['mao', 'Na mão']].map(([k, n]) => `<button class="fg-pill" type="button" data-a="filtro-poder" data-k="${k}" aria-pressed="${f.tipo === k}">${n} <small>${contar(k)}</small></button>`).join('')}</div>
              <input class="fg-in" type="search" data-a="busca-poder" data-vivo value="${esc(f.q)}" placeholder="Buscar habilidade" aria-label="Buscar habilidade" style="width:200px">
            </div>
          </div>
          ${arvore ? FG.arvore.convite(c) : ''}
          ${FG.bencao?.secao?.(c) || ''}
          ${alvo.length ? `<div class="fg-rows">${alvo.map(r => `<div class="fg-row"><div class="fg-row-main"><b>${esc(r.name)}</b><small>Recurso de alvo${r.reset?.text ? ' · zera: ' + esc(r.reset.text) : ''}</small></div><div class="fg-stepper"><button type="button" data-a="recurso" data-key="${esc(M.resourceKey(r))}" data-d="-1" aria-label="Menos 1">−</button><b>${M.resourceValue(r)}</b><button type="button" data-a="recurso" data-key="${esc(M.resourceKey(r))}" data-d="1" aria-label="Mais 1">+</button><small class="fg-muted">/ ${M.resourceMaxFor(r)}</small></div></div>`).join('')}</div>` : ''}
          ${visiveis.length || vagas.length ? `<div class="fg-deck">${visiveis.map((a, i) => FG.carta(c, a, { atraso: Math.min(i * 35, 700) + 'ms' })).join('')}${vagas.map((v, i) => cartaVaga(v, visiveis.length + i)).join('')}</div>` : '<p class="fg-empty-line">Nenhuma carta com esse filtro.</p>'}
          <p class="fg-muted" style="font-size:12.5px">Toque numa carta para ver o texto completo, mexer nas estacas e usar. Os três traços na base da carta mostram a faixa de estacas atual.${vagas.length ? ' As cartas com + são os espaços vazios da árvore: toque numa para escolher a habilidade.' : ''}</p>
        </div>`;
      }
    };

    /* ---------------------------------------------------------------- gaveta da habilidade */
    // Texto longo do Core (acúmulos, mini fichas, tabelas) vira blocos legíveis (texto.js).
    const rico = t => window.FichaTexto?.formatar ? window.FichaTexto.formatar(t) : `<p>${esc(t)}</p>`;
    const estruturado = t => (String(t || '').length > 200 || window.FichaTexto?.emLinhas?.(t)) && rico(t).startsWith('<div class="fx">');
    function blocos(M, a, est) {
      const out = [];
      const pecas = (a.coreBlocks || []);
      if (pecas.length) {
        for (const b of pecas) {
          if (b.type === 'description') { if (b.text && b.text !== a.summary) out.push(`<div class="fg-text">${estruturado(b.text) ? rico(b.text) : `<p>${esc(b.text)}</p>`}</div>`); }
          else if (b.type === 'note') out.push(estruturado(b.text) ? `<div class="fg-text fg-text--rico">${rico(b.text)}</div>` : `<p class="fg-note">${esc(b.text || '')}</p>`);
          else if (b.type === 'tiers') out.push(faixas(b.items || [], est, b.label));
          else if (b.type === 'variants') out.push(variantes(M, a, b, est));
          else if (b.type === 'list' || Array.isArray(b.items)) out.push(`<div class="fg-text">${b.title || b.label ? `<b class="fg-label">${esc(b.title || b.label)}</b>` : ''}<ul>${(b.items || []).map(x => `<li>${esc(typeof x === 'string' ? x : (x.text || x.label || x.name || ''))}</li>`).join('')}</ul></div>`);
          else if (b.text) out.push(`<div class="fg-text">${b.title ? `<b class="fg-label">${esc(b.title)}</b>` : ''}${estruturado(b.text) ? rico(b.text) : `<p>${esc(b.text)}</p>`}</div>`);
        }
      } else if (a.tiers) {
        out.push(faixas([{ min: 0, max: 15, label: '0–15', text: a.tiers.low }, { min: 16, max: 29, label: '16–29', text: a.tiers.mid }, { min: 30, max: null, label: '30+', text: a.tiers.high }], est));
      }
      if (a.extra && !pecas.length) out.push(estruturado(a.extra) ? `<div class="fg-text fg-text--rico">${rico(a.extra)}</div>` : `<p class="fg-note">${esc(a.extra).replace(/\n/g, '<br>')}</p>`);
      return out.join('');
    }
    function faixas(itens, est, titulo) {
      if (!itens.length) return '';
      return `<div style="display:flex;flex-direction:column;gap:8px">${titulo ? `<b class="fg-label">${esc(titulo)}</b>` : ''}${itens.map(t => {
        const agora = M2.coreTierCurrent(t, est);
        const passou = Number(t.max ?? Infinity) < est;
        return `<div class="fg-tier${agora ? ' is-now' : passou ? ' is-past' : ''}"><b>${esc(t.label || `${t.min}+`)}${agora ? '<br><small>atual</small>' : ''}</b>${window.FichaTexto?.emLinhas?.(t.text) ? `<div>${rico(t.text)}</div>` : `<span>${esc(maiuscula(t.text || '')).replace(/\n/g, '<br>')}</span>`}</div>`;
      }).join('')}</div>`;
    }
    let M2 = null;
    // Variantes do Core (chassis do Autômato, heranças de Cimopoleia…): cada uma com descrição, números,
    // traços, faixas e habilidades próprias. Se a habilidade não tem estacas próprias (Autômato: cada chassi
    // tem as suas), as faixas aparecem todas, sem marcar a atual.
    function variantes(M, a, b, est) {
      M2 = M;
      const auto = !!FG.automatos?.ehAutomato?.(M, a);
      const e = a.tiers || (a.coreBlocks || []).some(x => x.type === 'tiers') ? est : -1;
      const itens = b.items || [];
      const resumo = v => {
        if (!v.stats) return '';
        const vida = auto ? FG.automatos.vidaChassi(M, v)?.total : null;
        return [vida != null ? `Vida ${vida}` : '', v.stats.defense != null ? `Defesa ${v.stats.defense}` : ''].filter(Boolean).join(' · ');
      };
      return `<div class="fg-var">${b.label ? `<b class="fg-label">${esc(b.label)}</b>` : ''}${itens.map(v => `<details class="fg-var-item"${itens.length === 1 ? ' open' : ''}>
          <summary><b>${esc(v.name || v.label || v.id)}</b>${resumo(v) ? `<small>${esc(resumo(v))}</small>` : ''}</summary>
          ${v.description ? `<p>${esc(v.description)}</p>` : ''}
          ${auto ? FG.automatos.statsChassi(M, v) : ''}
          ${(v.traits || []).length ? `<ul class="fg-var-tracos">${v.traits.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          ${(v.tiers || []).length ? faixas(v.tiers, e) : ''}
          ${(v.abilities || []).length && FG.automatos ? FG.automatos.habilidadesChassi(M, v, e < 0 ? null : e, auto) : ''}
        </details>`).join('')}</div>`;
    }
    function caixaAutomatos(M, a) {
      if (!FG.automatos?.ehAutomato?.(M, a)) return '';
      const n = FG.automatos.lista(M).length;
      return `<div class="fg-row"><div class="fg-row-main"><b>Autômatos construídos: ${n}</b><small>Vida, estacas e estado de cada um ficam na aba Companheiros.</small></div><button class="fg-btn fg-btn--sm" type="button" data-a="aba" data-aba="companheiros">Ver autômatos</button></div>`;
    }

    FG.gavetas.habilidade = (c, d) => {
      const { M, s } = c;
      M2 = M;
      const a = todas(M).find(x => M.abilityKey(x) === d.key);
      if (!a) return '';
      const key = M.abilityKey(a);
      const est = M.stakesOf(a);
      const maxEst = M.magicAbilityStakeMax(a);
      const lock = bloqueada(M, a);
      const img = arte(M, a);
      const regra = M.abilityUsageRule(a);
      const usos = regra ? M.abilityUses(a) : 0;
      const escolhas = M.abilityChoiceDefs(a);
      const recursos = M.abilityResourcesFor ? M.abilityResourcesFor(a) : [];
      const naMao = M.abilityInDeck(a);
      // Bênção de Rebento com DT fixa (Charme Infalível): a DT da habilidade passa a ser a da bênção.
      const dtBencao = FG.bencao?.daHabilidade?.(M, a)?.find(e => e.type === 'abilityDc') || null;
      const meta = a.authored && a._tipo === 'ativa' ? [`H${a.slot}`, `${a.cost} EN`, a.action].filter(Boolean).join(' · ') : a._tipo === 'ativa' ? `Nível ${a.level} · ${Number(a.cost) || 0} EN` : (a.tiers || (a.coreBlocks || []).some(b => b.type === 'tiers') ? 'Evolui com estacas' : 'Efeito fixo');
      const slugs = window.PRINCIPIA?.api?.deitySlugs?.();
      const slug = a.authored ? null : slugs?.get?.(a.sourceGodId || s.godId);
      return `<div class="fg-drawer-head" style="--fg-tint:${a._tipo === 'ativa' ? TINTA_ATIVA : TINTA_PASSIVA}">
          <img src="${FG.src(img.src)}" alt=""${img.propria ? ' class="is-own"' : ''}>
          <button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button>
          <span class="fg-drawer-tags"><span class="fg-tag ${a._tipo === 'ativa' ? 'fg-tag--red' : 'fg-tag--gold'}">${a._tipo === 'ativa' ? 'Ativa' : 'Passiva'}</span><span class="fg-tag">${esc(meta)}</span>${a.authored ? `<span class="fg-tag">Autoral · nível ${a.milestone}</span>` : ''}${a.legacyFrom ? `<span class="fg-tag">Legado · ${esc(FG.godDe(a.legacyFrom)?.name || '')}</span>` : ''}${lock ? `<span class="fg-tag">Bloqueada até o nível ${a.level}</span>` : ''}</span>
        </div>
        <div class="fg-drawer-body">
          <h3>${esc(a.name)}</h3>
          ${a.legacyFrom && FG.linhagem ? `<p class="fg-leg-hab">${esc(FG.linhagem.origemDe(M, a))} <button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="abrir-legado">Trocar</button></p>` : ''}
          ${FG.bencao?.naHabilidade?.(c, a) || ''}
          ${a.summary ? `<p style="color:var(--os-win-muted)">${esc(a.summary)}</p>` : ''}
          ${a.tiers || (a.coreBlocks || []).some(b => b.type === 'tiers') ? `<div class="fg-box" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="fg-label">Estacas desta habilidade</span><b class="fg-anton" style="font-size:24px">${est} <small class="fg-muted" style="font:600 13px Inter">/ ${maxEst}</small></b></div>
            <input type="range" min="0" max="${maxEst}" value="${est}" data-a="estacas" data-vivo data-key="${esc(key)}" aria-label="Estacas de ${esc(a.name)}">
          </div>` : ''}
          ${M.hasSheetCasting() ? `<details class="fg-box"><summary class="fg-label">DT desta habilidade · ${dtBencao ? `${dtBencao.dc} (bênção)` : M.castDT(key)}</summary><div class="fg-form">
            <label class="fg-field"><span>Bônus específico da DT</span><input type="number" step="1" data-a="campo" data-tipo="int" data-calc data-path="abilityDtAdjustments.${esc(key)}.bonus" value="${Number(s.abilityDtAdjustments?.[key]?.bonus)||0}"></label>
            <label class="fg-field"><span>Fonte do bônus</span><input data-a="campo" data-path="abilityDtAdjustments.${esc(key)}.source" value="${esc(s.abilityDtAdjustments?.[key]?.source||'')}" placeholder="Herança ou habilidade"></label></div></details>` : ''}
          ${a._tipo === 'ativa' && !lock ? FG.danoCaixa?.(M, key) || '' : ''}
          ${FG.curaCaixa?.(M, a, est, key) || ''}
          ${blocos(M, a, est)}
          ${caixaAutomatos(M, a)}
          ${regra ? `<div class="fg-row"><div class="fg-row-main"><b>Usos</b><small>${regra.max} por ${esc(regra.label)}</small></div><div class="fg-stepper"><button type="button" data-a="usos" data-key="${esc(key)}" data-d="-1" aria-label="Menos um uso">−</button><b>${usos}</b><button type="button" data-a="usos" data-key="${esc(key)}" data-d="1" aria-label="Mais um uso">+</button><small class="fg-muted">/ ${regra.max}</small></div></div>` : ''}
          ${escolhas.map(ch => {
            const ops = M.choiceOptions(a, ch), lim = M.choiceLimit(a, ch), esc2 = M.chosenFor(a, ch);
            return `<div class="fg-box"><div class="fg-sec-head"><b class="fg-label">${esc(ch.label || 'Escolha')}</b><span class="fg-label">${esc2.length}/${lim}</span></div><div class="fg-skillpick" style="margin-top:8px">${ops.map(o => { const on = esc2.includes(o.id); const off = !on && esc2.length >= lim; return `<label class="${off ? 'is-off' : ''}"><input type="checkbox" data-a="escolha" data-key="${esc(key)}" data-ch="${esc(ch.id)}" data-op="${esc(o.id)}"${on ? ' checked' : ''}${off ? ' disabled' : ''}>${esc(o.label || o.name || o.id)}</label>`; }).join('')}</div></div>`;
          }).join('')}
          ${recursos.length ? recursos.map(r => `<div class="fg-row"><div class="fg-row-main"><b>${esc(r.name)}</b><small>${r.scope === 'target' ? 'Recurso de alvo' : 'Recurso pessoal'}</small></div><div class="fg-stepper"><button type="button" data-a="recurso" data-key="${esc(M.resourceKey(r))}" data-d="-1" aria-label="Menos 1">−</button><b>${M.resourceValue(r)}</b><button type="button" data-a="recurso" data-key="${esc(M.resourceKey(r))}" data-d="1" aria-label="Mais 1">+</button><small class="fg-muted">/ ${M.resourceMaxFor(r)}</small></div></div>`).join('') : ''}
          <div class="fg-actions">
            <label class="fg-btn fg-btn--sm" style="cursor:pointer">Trocar a arte<input type="file" accept="image/*,.heic,.heif" data-a="arte-habilidade" data-key="${esc(key)}" hidden></label>
            ${img.propria ? `<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="arte-habilidade-tirar" data-key="${esc(key)}">Voltar à arte padrão</button>` : ''}
            ${FG.arvore?.botaoTrocar?.(M, a) || ''}
            ${slug ? `<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="regra" data-p="deuses" data-anc="deus-${esc(slug)}">Abrir no Guia</button>` : ''}
          </div>
          ${!img.propria && !a.legacyFrom ? FG.arvore?.artesGuardadas?.(M, key) || '' : ''}
        </div>
        <div class="fg-drawer-foot">
          ${a._tipo === 'ativa' && !lock ? `<button class="fg-btn fg-btn--pri" type="button" data-a="usar" data-key="${esc(key)}" data-custo="${Number(a.cost) || 0}">Usar · −${Number(a.cost) || 0} EN</button>` : ''}
          <button class="fg-btn" type="button" data-a="mao" data-key="${esc(key)}">${naMao ? ICO.star + 'Tirar da mão' : ICO.starO + 'Pôr na mão'}</button>
          ${FG.party?.naMesa?.() ? `<button class="fg-btn" type="button" data-a="mostrar-mesa" data-key="${esc(key)}" title="Mostra esta carta para todos na Mesa">Mostrar na mesa</button>` : ''}
        </div>`;
    };

    /* ---------------------------------------------------------------- ações */
    const S = FG.S;
    acoes.habilidade = el => FG.abrirGaveta('habilidade', { key: el.dataset.key });
    acoes['filtro-poder'] = el => { (S.filtroPoderes ||= { tipo: 'todas', q: '' }).tipo = el.dataset.k; FG.render(); };
    acoes['busca-poder'] = (el, ev) => {
      (S.filtroPoderes ||= { tipo: 'todas', q: '' }).q = el.value;
      clearTimeout(acoes._buscaT);
      acoes._buscaT = setTimeout(() => {
        FG.renderAgora();
        const campo = FG.achar ? FG.achar('[data-a="busca-poder"]') : document.querySelector('#osFichaBody [data-a="busca-poder"]');
        if (campo) { campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); }
      }, 220);
    };
    acoes.estacas = (el, ev) => {
      const M = S.M;
      S.M.state.abilityStakes = S.M.state.abilityStakes || {};
      S.M.state.abilityStakes[el.dataset.key] = FG.clamp(Number(el.value), 0, 30);
      FG.salvar();
      if (ev.type === 'input') {
        clearTimeout(acoes._estT);
        acoes._estT = setTimeout(() => { FG.render(); const valor = el.value; requestAnimationFrame(() => { const r = FG.achar ? FG.achar('.fg-drawer [data-a="estacas"]') : document.querySelector(`.fg-drawer [data-a="estacas"]`); if (r) { r.value = valor; r.focus(); } }); }, 120);
      } else FG.render();
      void M;
    };
    acoes.usos = el => {
      const M = S.M, a = todas(M).find(x => M.abilityKey(x) === el.dataset.key);
      if (!a) return;
      const regra = M.abilityUsageRule(a);
      M.state.abilityUses = M.state.abilityUses || {};
      M.state.abilityUses[M.abilityUsageKey(a)] = FG.clamp(M.abilityUses(a) + Number(el.dataset.d), 0, regra?.max || 99);
      FG.salvar(); FG.render();
    };
    acoes.escolha = el => {
      const M = S.M, a = todas(M).find(x => M.abilityKey(x) === el.dataset.key);
      if (!a) return;
      const ch = M.abilityChoiceDefs(a).find(x => String(x.id) === el.dataset.ch);
      if (!ch) return;
      const k = M.choiceStateKey(a, ch);
      const atual = M.chosenFor(a, ch).slice();
      const lim = M.choiceLimit(a, ch);
      const op = el.dataset.op;
      const prox = el.checked ? (atual.includes(op) ? atual : [...atual, op].slice(0, lim)) : atual.filter(x => x !== op);
      M.state.abilityChoices = M.state.abilityChoices || {};
      M.state.abilityChoices[k] = prox;
      M.syncCurrentCaps();
      FG.salvar(); FG.render();
    };
    acoes.usar = el => { if (S.M.useAbility(el.dataset.key, Number(el.dataset.custo) || 0)) FG.aoConjurar?.(el.dataset.key); };
    // Contubernium: manda a carta (texto da estaca atual, em texto puro) para a mesa.
    // Lista para o Contubernium escolher (a mão primeiro), sem as bloqueadas pelo nível.
    FG.cartasDaFicha = () => {
      const M = S.M;
      if (!M) return [];
      const deck = Array.isArray(M.state.abilityDeck) ? M.state.abilityDeck : [];
      return todas(M).filter(a => !bloqueada(M, a)).map(a => {
        const key = M.abilityKey(a);
        return { key, nome: a.name, tipo: a._tipo, mao: deck.includes(key), meta: a._tipo === 'ativa' ? `${Number(a.cost) || 0} EN` : '' };
      }).sort((x, y) => (y.mao - x.mao) || x.nome.localeCompare(y.nome, 'pt-BR'));
    };
    acoes['mostrar-mesa'] = el => {
      const dados = FG.cartaDaMesa(el.dataset.key);
      if (dados && FG.party?.mostrarCarta) FG.party.mostrarCarta(dados);
      else window.PRINCIPIA?.api?.toast?.('Abra a Mesa uma vez para ligar a ficha a ela.');
    };
    FG.cartaDaMesa = key => {
      const M = S.M;
      const a = M && todas(M).find(x => M.abilityKey(x) === key);
      if (!a) return null;
      M2 = M; // faixas() lê o motor daqui (a gaveta pode não estar aberta)
      const est = M.stakesOf(a);
      const tmp = document.createElement('div');
      tmp.innerHTML = blocos(M, a, est);
      // A carta vai inteira: todas as faixas de estaca, com a atual marcada ("▸ 30+ (atual): …").
      const faixa = n => {
        const b = n.querySelector('b');
        const rot = (b?.childNodes[0]?.textContent || '').trim();
        const txt = n.querySelector('span')?.textContent.trim() || '';
        return `▸ ${rot}${n.classList.contains('is-now') ? ' (atual)' : ''}: ${txt}`;
      };
      // Texto em blocos (texto.js): título em maiúsculas, item "Rótulo: efeito", gatilho "texto (+1 ponto)".
      const linha = n => {
        if (n.classList.contains('fg-tier')) return faixa(n);
        if (n.matches('.fx-h')) return n.textContent.trim().toUpperCase();
        if (n.matches('.fx-itens li')) return `• ${n.querySelector('.fx-rot')?.textContent.trim()}: ${n.querySelector('.fx-txt')?.textContent.trim()}`;
        if (n.matches('.fx-ganhos li')) return `• ${n.querySelector('span')?.textContent.trim()} (${n.querySelector('.fx-valor')?.textContent.trim()})`;
        if (n.matches('.fx-avisos li')) return `⚠ ${n.textContent.trim()}`;
        return (n.tagName === 'LI' ? '• ' : '') + n.textContent.trim();
      };
      const linhas = [a.summary || '', ...[...tmp.querySelectorAll('p, li, .fg-tier, .fx-h')].map(linha), FG.bencao?.linhaMesa?.(M, a) || '']
        .map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
      const temEstacas = a.tiers || (a.coreBlocks || []).some(b => b.type === 'tiers');
      const img = arte(M, a);
      return {
        titulo: a.name,
        subtitulo: [a._tipo === 'ativa' ? 'Ativa' : 'Passiva', a.authored ? 'Habilidade autoral' : FG.godDe(a.sourceGodId || M.state.godId)?.name, temEstacas ? `${est} estacas` : ''].filter(Boolean).join(' · '),
        texto: [...new Set(linhas)].join('\n'),
        custo: a._tipo === 'ativa' ? `${Number(a.cost) || 0} EN` : '',
        // Arte da carta, inclusive a que o jogador pôs (a Mesa reduz a imagem antes de mandar).
        arte: img.src || ''
      };
    };
    acoes.mao = el => {
      const s = S.M.state, key = el.dataset.key;
      s.abilityDeck = Array.isArray(s.abilityDeck) ? s.abilityDeck : [];
      if (s.abilityDeck.includes(key)) s.abilityDeck = s.abilityDeck.filter(k => k !== key);
      else {
        if (s.abilityDeck.length >= FG.MAO) { window.PRINCIPIA.api.toast(`A mão tem ${FG.MAO} cartas. Tire uma antes de pôr outra.`); return; }
        s.abilityDeck.push(key);
      }
      FG.salvar(); FG.render();
    };
    acoes['arte-habilidade'] = async el => {
      const f = el.files?.[0];
      if (!f) return;
      const url = await FG.imagem(f, 600, 600);
      const s = S.M.state;
      s.abilityVisuals = s.abilityVisuals || {};
      s.abilityVisuals[el.dataset.key] = { ...(s.abilityVisuals[el.dataset.key] || {}), imageUrl: url };
      FG.salvar(); FG.render();
    };
    acoes['arte-habilidade-tirar'] = el => { const s = S.M.state; if (s.abilityVisuals?.[el.dataset.key]) { s.abilityVisuals[el.dataset.key].imageUrl = ''; FG.salvar(); FG.render(); } };

    /* Imagens: reduz e comprime antes de guardar (a ficha inteira vive no navegador e no JSON).
       13/12/2026: mais formatos e menos falhas.
       - O tipo do arquivo nem sempre vem preenchido (Windows, galerias do Android): vale a extensão.
       - HEIC/HEIF (fotos de iPhone e de alguns Android) não abre no Chrome: é convertida antes, com a
         biblioteca heic2any, carregada só quando aparece uma foto assim.
       - A foto é lida direto do arquivo (sem virar texto gigante), o que evita travar o celular com
         fotos de câmera grandes.
       - Qualquer falha aparece numa mensagem clara, em vez de a imagem simplesmente não entrar. */
    FG.imagem = async (arquivo, maxL, maxA, qualidade = 0.82) => {
      const GI = window.GUIA_IMAGEM;
      const avisar = m => { window.PRINCIPIA?.api?.toast?.(m); return new Error(m); };
      let img;
      try { img = await GI.abrir(arquivo); }
      catch (e) { throw avisar(e.message); }
      const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
      if (!w || !h) { img.close?.(); throw avisar('Essa imagem veio vazia. Tente outra.'); }
      const k = Math.min(1, maxL / w, maxA / h);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * k));
      cv.height = Math.max(1, Math.round(h * k));
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      img.close?.();
      let url = cv.toDataURL('image/webp', qualidade);
      if (!url.startsWith('data:image/webp')) url = cv.toDataURL('image/jpeg', qualidade);
      cv.width = cv.height = 0;   // libera a memória no celular
      return url;
    };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
