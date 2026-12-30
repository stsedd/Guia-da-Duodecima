/* GUIA DA DUODÉCIMA · Ficha · aba Magia (despertar, círculos, sacrifícios, concentração e magias). */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc, ICO, sinal } = FG;
    const acoes = FG.acoes;
    const S = FG.S;
    const nomeCirculo = c => (Number(c) === 0 ? 'Truques' : `${c}º círculo`);
    // Cartas de magia (principia/magias-cartas.js), as mesmas da página Magia do Guia.
    const CM = window.CartasMagia;
    const bloqueada = (M, mg, k) => k > 0 && (k > Number(mg.circle) || M.state.level < (M.magicCircleRule(k)?.minLevel || 999));

    /* ---------- Carta do grimório: o mesmo formato do baralho de Poderes ----------
       Capa padrão = arte de magia do Guia, tingida pela cor da escola, com o símbolo por cima.
       A capa própria fica em sp.imageUrl (o motor guarda campos extras da magia; a conta sobe a imagem). */
    const ARTE_MAGIA = FG.HQ + 'a-magia.webp';
    // A arte de magia é escura com o círculo de luz no meio: tinta mais leve e recorte em volta da luz.
    const tinta = cor => `linear-gradient(180deg,color-mix(in srgb,${cor} 75%,#fff),color-mix(in srgb,${cor} 55%,#120408))`;
    const capaDe = sp => sp.imageUrl ? { src: sp.imageUrl, propria: true } : { src: ARTE_MAGIA, propria: false };
    const posicao = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `${25 + h % 50}% ${38 + (h >> 8) % 34}%`; };
    function cartaGrimorio(c, sp, i) {
      const { M, s } = c;
      const mg = s.magic || {};
      const k = Number(sp.circle) || 0;
      const d = CM.daFicha(sp, k ? M.magicSpellCost(k, false) : 0);
      const capa = capaDe(sp);
      const lock = bloqueada(M, mg, k);
      const sel = S.drawer?.tipo === 'magiaVer' && S.drawer.id === sp.id;
      const comps = ['v', 's', 'm'].map(x => `<i class="${d.comps?.[x] ? 'on' : ''}">${x.toUpperCase()}</i>`).join('');
      return `<button class="fg-card fg-card--magia${lock ? ' is-lock' : ''}${sel ? ' is-sel' : ''}" type="button" data-a="magia-ver" data-id="${esc(sp.id)}" style="--mg-cor:${d.escola.cor};animation-delay:${Math.min(i * 35, 700)}ms" aria-label="${esc(d.name)}, ${esc(CM.titulo(k))}${lock ? ', acima do círculo atual' : ''}. Abrir a carta">
        <span class="fg-card-art${capa.propria ? ' is-own' : ''}" style="--fg-tint:${tinta(d.escola.cor)}"><img src="${FG.src(capa.src)}" alt=""${capa.propria ? ' class="is-own"' : ''} style="object-position:${capa.propria ? '50% 50%' : posicao(sp.catalogId || sp.id)}" loading="lazy" decoding="async"></span>
        ${capa.propria ? '' : `<span class="fg-card-mg-selo" aria-hidden="true">${d.escola.icone}</span>`}
        <span class="fg-card-tag">${esc(CM.titulo(k).toUpperCase())}</span>
        ${d.custo ? `<span class="fg-card-cost" title="${d.custo} de Energia">${d.custo}</span>` : ''}
        ${lock ? `<span class="fg-card-lock">${ICO.lock}${k}º CÍRC.</span>` : ''}
        ${mg.concentrationSpellId === sp.id ? '<span class="fg-card-mantendo">Mantendo</span>' : ''}
        <span class="fg-card-body"><b>${esc(d.name)}</b><small>${esc(d.resumo || d.sub || '')}</small></span>
        <span class="fg-card-mg-pe"><span class="fg-card-mg-esc">${esc(d.escolaNome || (d.conc ? 'Concentração' : ''))}</span><span class="fg-card-mg-comp">${comps}</span></span>
      </button>`;
    }

    FG.abas.magia = {
      render(c) {
        const { M, s, D } = c;
        const mg = s.magic || {};
        if (!mg.enabled) {
          return `<div class="fg-welcome" style="max-width:680px">
            <span class="fg-kicker">Magia</span>
            <h2>Personagem não despertado</h2>
            <p>Ative só quando o personagem realmente tiver acesso ao sistema de Magia. Isso libera círculos, magias, concentração, rituais e sacrifícios físicos.</p>
            <p class="fg-note" style="text-align:left">Ao despertar, a Energia máxima ganha +${Number(D.magic.awakening?.energyBonus ?? 20)} e +${Number(D.magic.awakening?.energyPerFiveLevels ?? 5)} a cada 5 níveis (Jano, Libitina, Trívia e Somnium ganham ainda +${Number(D.magic.arcaneAffinity?.energyBonus ?? 20)} e +${Number(D.magic.arcaneAffinity?.energyPerFiveLevels ?? 7)}; estrangeiro com kit romano não, exceto com o kit de Trívia, sem legado), e o HP passa a ser o de mago: ${Number(D.magic.awakening?.hp?.base ?? 20)} inicial e +${Number(D.magic.awakening?.hp?.perDecade ?? 3)} a cada 10 níveis, mais a CON, contado desde o nível 1. Dá para sacrificar até ${Number(D.magic.maxSacrifices) || 3} pontos entre FOR, DES e CON; cada ponto rende ${Number(D.magic.sacrificeEnergyEach) || 25} de Energia.</p>
            <div class="fg-actions" style="justify-content:center"><button class="fg-btn fg-btn--pri" type="button" data-a="magia-despertar">Despertar para a Magia</button><button class="fg-btn fg-btn--ghost" type="button" data-a="regra" data-p="magia" data-anc="introducao">Regras de Magia</button></div>
          </div>`;
        }
        const maxCirc = M.maxMagicCircleByLevel();
        const circulos = [...new Set([0, ...(D.magic.circles || []).map(x => x.circle)])].sort((a, b) => a - b);
        const porCirculo = new Map();
        for (const sp of mg.spells || []) { const k = Number(sp.circle) || 0; if (!porCirculo.has(k)) porCirculo.set(k, []); porCirculo.get(k).push(sp); }
        const conc = (mg.spells || []).find(x => x.id === mg.concentrationSpellId);
        const altos = [6, 7, 8, 9].filter(k => M.highCircleRemaining(k) !== null && maxCirc >= k);
        let n = 0;
        return `<div class="fg-cols2 fg-cols2--painel-esq">
          <div class="fg-sec">
            <div style="display:flex;flex-direction:column;gap:8px"><span class="fg-kicker">Conjurador</span><h2 class="fg-h fg-h--big">Magia</h2></div>
            <div class="fg-box" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
              <div><span class="fg-label">Ataque mágico</span><div class="fg-anton" style="font-size:34px">${sinal(M.magicCastBonus())}${M.fortuneSuffix()}</div></div>
              <div><span class="fg-label">DT mágica</span><div class="fg-anton" style="font-size:34px">${M.magicCastDT()}</div></div>
            </div>
            <div class="fg-form">
              <label class="fg-field"><span>Atributo de conjuração</span><select data-a="campo" data-calc data-path="magic.castingAttr">${(D.magic.castingAttributes || ['int', 'fe', 'car']).map(k => `<option value="${k}"${mg.castingAttr === k ? ' selected' : ''}>${esc(FG.attrsLista.find(a => a[0] === k)?.[2] || k)}</option>`).join('')}</select></label>
              <label class="fg-field"><span>Círculo atual (máx. ${maxCirc})</span><select data-a="campo" data-tipo="int" data-render data-path="magic.circle">${Array.from({ length: maxCirc }, (_, i) => i + 1).map(k => `<option value="${k}"${Number(mg.circle) === k ? ' selected' : ''}>${k}º círculo</option>`).join('')}</select></label>
            </div>
            <div class="fg-sec-head"><b class="fg-label">Atributos físicos → Energia</b><span class="fg-label">${M.magicSacrificeTotal()}/${Number(D.magic.maxSacrifices) || 3} · +${M.magicSacrificeTotal() * (Number(D.magic.sacrificeEnergyEach) || 25)} EN</span></div>
            <p class="fg-muted" style="font-size:12.5px;margin:0">Como na Ficha Oficial: <b>−</b> tira um ponto de FOR, DES ou CON e dá +${Number(D.magic.sacrificeEnergyEach) || 25} de Energia máxima; <b>+</b> desfaz. O número grande é o atributo final.</p>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${['for', 'des', 'con'].map(k => {
              const [, ab, nome] = FG.attrsLista.find(a => a[0] === k);
              const sac = M.magicSacrifice(k), final = M.structuralAttr(k), antes = final + sac;
              return `<div class="fg-box fg-sacrificio${sac ? ' is-on' : ''}" style="padding:10px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center"><span class="fg-kicker" style="letter-spacing:.14em">${ab}</span>
                <div class="fg-stepper"><button type="button" data-a="sacrificio" data-k="${k}" data-d="1" aria-label="Sacrificar 1 ponto de ${nome} (+${Number(D.magic.sacrificeEnergyEach) || 25} de Energia)">−</button><b>${final}</b><button type="button" data-a="sacrificio" data-k="${k}" data-d="-1" aria-label="Desfazer um sacrifício de ${nome}"${sac ? '' : ' disabled'}>+</button></div>
                <small class="fg-muted" style="font-size:11.5px">antes ${antes} · sacrifício −${sac}</small></div>`;
            }).join('')}</div>
            <div class="fg-sec-head"><b class="fg-label">Concentração</b></div>
            <div class="fg-form">
              <label class="fg-field fg-wide"><span>Magia mantida</span><select data-a="campo" data-render data-path="magic.concentrationSpellId"><option value="">Nenhuma</option>${(mg.spells || []).filter(x => x.concentration).map(x => `<option value="${esc(x.id)}"${mg.concentrationSpellId === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
              ${conc ? `<label class="fg-field"><span>Dano sofrido</span><input type="number" min="0" step="1" data-a="campo" data-tipo="int" data-render data-path="magic.concentrationDamage" value="${Number(mg.concentrationDamage) || 0}"></label><p class="fg-muted" style="font-size:12.5px;align-self:end">Ao sofrer dano, faça o teste de concentração da regra.</p>` : ''}
            </div>
            ${altos.length ? `<div class="fg-sec-head"><b class="fg-label">Círculos altos (até o descanso longo)</b></div><div class="fg-rows">${altos.map(k => `<div class="fg-row"><div class="fg-row-main"><b>${k}º círculo</b><small>${M.highCircleRemaining(k)} uso(s) restante(s)</small></div></div>`).join('')}</div>` : ''}
            <label class="fg-field"><span>Anotações de magia</span><textarea data-a="campo" data-vivo data-path="magic.notes" rows="3">${esc(mg.notes || '')}</textarea></label>
            <details class="fg-box"><summary class="fg-label" style="cursor:pointer">Desativar Magia</summary><p class="fg-muted" style="font-size:12.5px;margin:8px 0">As magias continuam guardadas; só deixam de contar na ficha.</p><button class="fg-btn fg-btn--sm fg-btn--danger" type="button" data-a="magia-desativar">Desativar</button></details>
          </div>
          <div class="fg-sec">
            <div class="fg-sec-head"><h3 class="fg-h">Grimório</h3><div class="fg-actions"><button class="fg-btn fg-btn--sm" type="button" data-a="magia-catalogo">${ICO.plus}Importar do Guia</button><button class="fg-btn fg-btn--sm" type="button" data-a="magia-nova">Nova magia</button><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="regra" data-p="magia" data-anc="circulos">Círculos no Guia</button></div></div>
            ${circulos.filter(k => porCirculo.has(k)).map(k => `<div class="fg-sec" style="margin-top:6px">
              <div class="fg-sec-head"><b class="fg-label" style="color:var(--fg-accent)">${nomeCirculo(k)}${k ? ` · ${M.magicSpellCost(k)} EN` : ' · sem custo'}</b>${k > maxCirc || k > Number(mg.circle) ? '<span class="fg-label">ainda não disponível</span>' : ''}</div>
              <div class="fg-deck">${porCirculo.get(k).map(sp => cartaGrimorio(c, sp, n++)).join('')}</div>
            </div>`).join('') || '<p class="fg-empty-line">Nenhuma magia ainda. Use “Importar do Guia” para escolher entre as cartas do catálogo, ou “Nova magia” para escrever uma à mão.</p>'}
          </div>
        </div>`;
      }
    };

    /* ---------- Carta inteira de uma magia do grimório ---------- */
    acoes['magia-ver'] = el => FG.abrirGaveta('magiaVer', { id: el.dataset.id });
    FG.gavetas.magiaVer = (c, d) => {
      const { M, s } = c;
      const mg = s.magic || {};
      const sp = (mg.spells || []).find(x => x.id === d.id);
      if (!sp) return '';
      const k = Number(sp.circle) || 0;
      const custo = k ? M.magicSpellCost(k, false) : 0;
      const bloq = bloqueada(M, mg, k);
      const dd = CM.daFicha(sp, custo);
      const capa = capaDe(sp);
      const inicial = sp.source === 'Inicial', vazia = inicial && !sp.catalogId && !String(sp.notes || '').trim();
      const botoes = `${vazia ? `<button class="fg-btn fg-btn--pri" type="button" data-a="magia-escolher" data-id="${esc(sp.id)}">Escolher do catálogo</button>` : ''}<button class="fg-btn${vazia ? '' : ' fg-btn--pri'}" type="button" data-a="conjurar" data-id="${esc(sp.id)}"${bloq ? ' disabled' : ''}>Conjurar${custo ? ` · −${custo} EN` : ''}</button>
        ${sp.ritual && k > 0 ? `<button class="fg-btn" type="button" data-a="conjurar" data-ritual="1" data-id="${esc(sp.id)}"${bloq ? ' disabled' : ''}>Ritual · −${M.magicSpellCost(k, true)} EN</button>` : ''}
        ${mg.concentrationSpellId === sp.id ? '<span class="fg-tag fg-tag--red" style="align-self:center">Mantendo</span>' : ''}`;
      // Cabeça com a capa da carta, como a gaveta de uma habilidade; embaixo, a carta inteira.
      // No topo da gaveta a tinta é sobreposta (não multiplicada), então precisa ser translúcida.
      const tintaTopo = capa.propria ? 'transparent' : `linear-gradient(180deg,color-mix(in srgb,${dd.escola.cor} 42%,transparent),rgba(14,4,8,.5))`;
      return `<div class="fg-drawer-head fg-drawer-head--magia" style="--fg-tint:${tintaTopo};--mg-cor:${dd.escola.cor}">
          <img src="${FG.src(capa.src)}" alt=""${capa.propria ? ' class="is-own"' : ''} style="object-position:${capa.propria ? '50% 50%' : posicao(sp.catalogId || sp.id)}">
          ${capa.propria ? '' : `<span class="fg-card-mg-selo" aria-hidden="true">${dd.escola.icone}</span>`}
          <button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button>
          <span class="fg-drawer-tags"><span class="fg-tag fg-tag--gold">${esc(CM.titulo(k))}</span>${dd.escolaNome ? `<span class="fg-tag">${esc(dd.escolaNome)}</span>` : ''}${bloq ? '<span class="fg-tag">Acima do círculo atual</span>' : ''}</span>
        </div>
        <div class="fg-drawer-body">
          ${bloq ? `<p class="fg-note fg-note--warn">${nomeCirculo(k)} acima do círculo atual (${Number(mg.circle) || 0}º) ou do nível exigido: ainda não dá para conjurar.</p>` : ''}
          ${vazia ? `<p class="fg-note">Espaço das suas magias iniciais, ainda em branco. Escolha ${k ? 'uma magia de ' + nomeCirculo(k) : 'um truque'} do catálogo para pôr aqui, ou escreva à mão em Editar.</p>` : ''}
          ${vazia || bloq ? '' : FG.danoCaixa?.(M, 'magia:' + sp.id) || ''}
          ${CM.detalhe(dd, { acoes: botoes })}
          <div class="fg-actions">
            ${inicial && !vazia ? `<button class="fg-btn fg-btn--sm" type="button" data-a="magia-escolher" data-id="${esc(sp.id)}">Trocar por outra do catálogo</button>` : ''}
            <label class="fg-btn fg-btn--sm" style="cursor:pointer">${capa.propria ? 'Trocar a capa' : 'Pôr uma imagem na capa'}<input type="file" accept="image/*,.heic,.heif" data-a="magia-capa" data-id="${esc(sp.id)}" hidden></label>
            ${capa.propria ? `<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="magia-capa-tirar" data-id="${esc(sp.id)}">Voltar à capa padrão</button>` : ''}
          </div>
        </div>
        <div class="fg-drawer-foot"><button class="fg-btn" type="button" data-a="magia-editar" data-id="${esc(sp.id)}">${ICO.edit}Editar</button><button class="fg-btn fg-btn--danger" type="button" data-a="magia-remover" data-id="${esc(sp.id)}">Remover magia</button></div>`;
    };

    /* ---------- Importar do Guia: galeria de cartas do catálogo ---------- */
    const catalogo = window.CatalogoMagias;
    // Filtro de círculo: "disp" = até o círculo atual do personagem (o que ele já pode aprender).
    function abrirCatalogo(circ, id) {
      FG.abrirGaveta('catalogoMagias', { circ: circ ?? S.catCirc ?? 'disp', id });
    }
    acoes['magia-catalogo'] = () => { S.catVaga = ''; abrirCatalogo(); };
    // Magia inicial: o catálogo abre só no círculo dela, e a escolhida entra naquele mesmo espaço.
    acoes['magia-escolher'] = el => { S.catVaga = el.dataset.id; S.catBusca = ''; abrirCatalogo(); };
    const vagaAberta = mg => (S.catVaga && (mg.spells || []).find(x => x.id === S.catVaga)) || null;
    acoes['catalogo-filtro'] = el => { S.catCirc = el.dataset.circ; abrirCatalogo(el.dataset.circ); };
    // Abrir uma carta guarda a rolagem da galeria; "Todas as magias" volta para o mesmo ponto.
    acoes['catalogo-ver'] = el => { S.catRolagem = el.closest('.fg-drawer-body')?.scrollTop || 0; abrirCatalogo(undefined, el.dataset.id); };
    acoes['catalogo-voltar'] = el => {
      const camada = el.closest('.fg-layer');
      abrirCatalogo();
      const b = camada?.querySelector('.fg-drawer .fg-drawer-body');
      if (b) b.scrollTop = S.catRolagem || 0;
    };
    // Busca sem redesenhar a gaveta (o campo não perde o foco): esconde as cartas que não batem.
    acoes['catalogo-busca'] = el => {
      S.catBusca = el.value;
      const q = CM.semAcento(el.value).trim();
      const caixa = el.closest('.fg-drawer-body');
      let n = 0;
      caixa?.querySelectorAll('[data-mg-busca]').forEach(c => { const ok = !q || c.dataset.mgBusca.includes(q); c.hidden = !ok; if (ok) n++; });
      const conta = caixa?.querySelector('[data-mg-conta]');
      if (conta) conta.textContent = `${n} ${n === 1 ? 'magia' : 'magias'}`;
    };
    const jaAprendeu = (mg, m) => mg.spells.some(sp => sp.catalogId === m.id || (Number(sp.circle) === m.circle && [m.name,m.en].some(nome => nome.localeCompare(sp.name || '', 'pt-BR', {sensitivity:'base'}) === 0)));
    acoes['importar-magia'] = el => {
      const m = catalogo.porId.get(el.dataset.id), mg = S.M.state.magic;
      if (!m || !mg.enabled || jaAprendeu(mg, m)) return;
      const vaga = vagaAberta(mg);
      if (vaga) {
        if (Number(vaga.circle) !== m.circle) return;
        mg.spells[mg.spells.indexOf(vaga)] = { ...catalogo.ficha(m, vaga.id), source: vaga.source, ...(vaga.imageUrl ? { imageUrl: vaga.imageUrl } : {}) };
        if (mg.concentrationSpellId === vaga.id) mg.concentrationSpellId = '';
        S.catVaga = '';
        FG.salvar(); FG.abrirGaveta('magiaVer', { id: vaga.id }); FG.render();
        window.PRINCIPIA.api.toast(m.name + ' entrou nas suas magias iniciais.');
        return;
      }
      mg.spells.push(catalogo.ficha(m, FG.uid('spell')));
      FG.salvar(); FG.render();
      // Continua onde estava: na carta aberta ou na galeria.
      abrirCatalogo(undefined, el.dataset.volta === 'galeria' ? undefined : m.id);
      window.PRINCIPIA.api.toast(m.name + ' adicionada ao grimório.');
    };
    FG.gavetas.catalogoMagias = ({ s }, d) => {
      const mg = s.magic || {}, vaga = vagaAberta(mg), por = vaga ? 'Escolher esta' : '';
      const fechar = `<button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button>`;
      if (d.id && catalogo.porId.get(d.id)) {
        const m = catalogo.porId.get(d.id);
        const ja = jaAprendeu(mg, m);
        const botao = `<button type="button" class="fg-btn fg-btn--pri" data-a="importar-magia" data-id="${esc(m.id)}"${ja ? ' disabled' : ''}>${ja ? 'Já está no grimório' : por || `${ICO.plus}Adicionar ao grimório`}</button>`;
        return `<div class="fg-drawer-body">
          <div class="fg-sec-head"><button type="button" class="fg-btn fg-btn--sm fg-btn--ghost mg-imp-volta" data-a="catalogo-voltar">‹ Todas as magias</button>${fechar}</div>
          ${m.circle > (Number(mg.circle) || 0) ? `<p class="fg-note fg-note--warn">${nomeCirculo(m.circle)}: acima do círculo atual do personagem (${Number(mg.circle) || 0}º). Dá para guardar no grimório, mas só conjura quando chegar lá.</p>` : ''}
          ${CM.detalhe(CM.dados(m), { acoes: botao })}
        </div>`;
      }
      const atual = Number(mg.circle) || 0;
      const circ = vaga ? String(vaga.circle || 0) : d.circ ?? 'disp';
      const lista = catalogo.grupos.flat().filter(m => circ === 'disp' ? m.circle <= atual : m.circle === Number(circ));
      const q = CM.semAcento(S.catBusca || '').trim();
      const pills = vaga ? [] : [['disp', `Até o ${atual}º círculo`], ...catalogo.grupos.map((g, i) => [String(i), CM.tituloGrupo(i)])];
      let vis = 0;
      const cartas = lista.map(m => {
        const busca = CM.semAcento([m.name, m.en, m.fields?.Escola].join(' '));
        const oculto = q && !busca.includes(q);
        if (!oculto) vis++;
        const ja = jaAprendeu(mg, m);
        return `<div class="mg-slot" data-mg-busca="${esc(busca)}"${oculto ? ' hidden' : ''}>
          ${CM.carta(CM.dados(m), { mini: true, attrs: `data-a="catalogo-ver" data-id="${esc(m.id)}" aria-label="${esc(m.name)}: abrir a carta"`, selo: ja ? `<span class="mg-badge mg-badge--ok">${CM.icone.certo}No grimório</span>` : '' })}
          <div class="mg-slot-acoes"><button type="button" class="fg-btn fg-btn--sm${ja ? '' : ' fg-btn--pri'}" data-a="importar-magia" data-volta="galeria" data-id="${esc(m.id)}"${ja ? ' disabled' : ''}>${ja ? 'No grimório' : por || `${ICO.plus}Adicionar`}</button></div>
        </div>`;
      }).join('');
      return `<div class="fg-drawer-body">
        <div class="fg-sec-head" style="flex-wrap:nowrap"><div style="display:flex;flex-direction:column;gap:6px"><span class="fg-kicker">Importar do Guia</span><h3 style="margin:0">${vaga ? `Escolher para ${esc(vaga.name || 'este espaço')}` : 'Magias da Duodécima'}</h3></div>${fechar}</div>
        <div class="mg-imp-filtros">
          <input class="fg-in" type="search" data-a="catalogo-busca" data-vivo value="${esc(S.catBusca || '')}" placeholder="Buscar por nome ou escola" aria-label="Buscar magia" autocomplete="off" spellcheck="false">
          ${vaga ? '' : `<div class="fg-pills" role="group" aria-label="Círculo">${pills.map(([v, t]) => `<button class="fg-pill" type="button" data-a="catalogo-filtro" data-circ="${v}" aria-pressed="${String(circ) === v}">${esc(t)}</button>`).join('')}</div>`}
          <small class="fg-label" data-mg-conta>${vis} ${vis === 1 ? 'magia' : 'magias'}</small>
        </div>
        ${lista.length ? `<div class="mg-grade mg-grade--mini">${cartas}</div>` : '<p class="fg-empty-line">Nenhuma magia neste círculo.</p>'}
      </div>`;
    };

    FG.gavetas.magia = (c, d) => {
      const { M, s, D } = c;
      const sp = (s.magic?.spells || []).find(x => x.id === d.id);
      if (!sp) return '';
      const p = `magic.spells[id=${sp.id}]`;
      const circulos = [0, ...(D.magic.circles || []).map(x => x.circle)];
      return `<div class="fg-drawer-head" style="--fg-tint:linear-gradient(180deg,rgba(123,79,208,.4),rgba(20,6,30,.85))"><img src="${FG.HQ}a-magia.webp" alt=""><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button><span class="fg-drawer-tags"><span class="fg-tag fg-tag--red">${nomeCirculo(sp.circle)}</span><span class="fg-tag">${M.magicSpellCost(sp.circle)} EN</span></span></div>
        <div class="fg-drawer-body">
          <h3>${esc(sp.name || 'Magia')}</h3>
          <div class="fg-form">
            <label class="fg-field fg-wide"><span>Nome</span><input data-a="campo" data-render data-path="${p}.name" value="${esc(sp.name || '')}"></label>
            <label class="fg-field"><span>Círculo</span><select data-a="campo" data-tipo="int" data-render data-path="${p}.circle">${circulos.map(k => `<option value="${k}"${Number(sp.circle) === k ? ' selected' : ''}>${nomeCirculo(k)}</option>`).join('')}</select></label>
            <label class="fg-field"><span>Origem</span><input data-a="campo" data-render data-path="${p}.source" value="${esc(sp.source || '')}" placeholder="Ex.: Inicial, aprendida em missão"></label>
            <label class="fg-check"><input type="checkbox" data-a="campo" data-render data-path="${p}.components.v"${sp.components?.v ? ' checked' : ''}> Verbal</label>
            <label class="fg-check"><input type="checkbox" data-a="campo" data-render data-path="${p}.components.s"${sp.components?.s ? ' checked' : ''}> Somático</label>
            <label class="fg-check"><input type="checkbox" data-a="campo" data-render data-path="${p}.components.m"${sp.components?.m ? ' checked' : ''}> Material</label>
            <label class="fg-check"><input type="checkbox" data-a="campo" data-render data-path="${p}.concentration"${sp.concentration ? ' checked' : ''}> Concentração</label>
            <label class="fg-check"><input type="checkbox" data-a="campo" data-render data-path="${p}.ritual"${sp.ritual ? ' checked' : ''}> Pode ser ritual</label>
          </div>
          <label class="fg-field"><span>Efeito e detalhes</span><textarea data-a="campo" data-vivo data-path="${p}.notes" rows="6">${esc(sp.notes || '')}</textarea></label>
        </div>
        <div class="fg-drawer-foot"><button class="fg-btn fg-btn--danger" type="button" data-a="magia-remover" data-id="${esc(sp.id)}">Remover magia</button></div>`;
    };

    acoes['magia-despertar'] = async () => {
      const ok = await FG.confirmar('Despertar para a Magia?', 'A Energia máxima sobe, o HP passa a ser o de mago e passam a valer sacrifícios e círculos. Dá para desativar depois.', 'Despertar');
      if (!ok) return;
      const M = S.M;
      const antes = M.rawEnergyMax();
      M.state.magic.enabled = true;
      M.ensureMagicStarters();
      // O ganho do primeiro despertar (+20 e +5 a cada 5 níveis, mais a afinidade arcana) entra também na Energia
      // atual; desativar e reativar a magia não repete o acréscimo.
      const ganho = M.rawEnergyMax() - antes;
      if (ganho > 0 && M.state.currentEnergy != null && !M.state.magic.awakeningEnergyGiven) M.state.currentEnergy = Number(M.state.currentEnergy) + ganho;
      M.state.magic.awakeningEnergyGiven = true;
      M.syncCurrentCaps(); FG.salvar(); FG.render();
      window.PRINCIPIA.api.toast(ganho > 0 ? `Magia ativada: +${ganho} de Energia máxima.` : 'Magia ativada.');
    };
    acoes['magia-desativar'] = async () => {
      const ok = await FG.confirmar('Desativar a Magia?', 'As magias ficam guardadas, mas sacrifícios e penalidades deixam de valer.', 'Desativar', true);
      if (!ok) return;
      S.M.state.magic.enabled = false;
      S.M.syncCurrentCaps(); FG.salvar(); FG.render();
    };
    acoes.sacrificio = el => {
      const M = S.M, k = el.dataset.k, d = Number(el.dataset.d), mg = M.state.magic;
      const max = Number(M.state && FG.S.D.magic.maxSacrifices) || 3;
      mg.sacrifices = mg.sacrifices || { for: 0, des: 0, con: 0 };
      if (d > 0 && (M.magicSacrificeTotal() >= max || M.magicSacrificeAvailable(k) <= 0)) { window.PRINCIPIA.api.toast(`O limite é ${max} pontos sacrificados no total.`); return; }
      mg.sacrifices[k] = FG.clamp((Number(mg.sacrifices[k]) || 0) + d, 0, max);
      M.syncCurrentCaps(); FG.salvar(); FG.render();
    };
    acoes.conjurar = el => { if (S.M.castMagicSpell(el.dataset.id, el.dataset.ritual === '1')) FG.aoConjurar?.('magia:' + el.dataset.id); };
    acoes['magia-nova'] = () => {
      const sp = { id: FG.uid('spell'), name: 'Nova magia', circle: 1, components: { v: false, s: false, m: false }, concentration: false, ritual: false, source: '', notes: '' };
      S.M.state.magic.spells.push(sp); FG.salvar(); FG.abrirGaveta('magia', { id: sp.id }); FG.render();
    };
    acoes['magia-editar'] = el => FG.abrirGaveta('magia', { id: el.dataset.id });
    // Capa própria da carta (mesmo tratamento da arte das habilidades: reduzida antes de guardar).
    acoes['magia-capa'] = async el => {
      const f = el.files?.[0];
      if (!f) return;
      const sp = (S.M.state.magic?.spells || []).find(x => x.id === el.dataset.id);
      if (!sp) return;
      try { sp.imageUrl = await FG.imagem(f, 600, 600); FG.salvar(); FG.render(); }
      catch (e) { window.PRINCIPIA.api.toast(e.message || String(e)); }
    };
    acoes['magia-capa-tirar'] = el => {
      const sp = (S.M.state.magic?.spells || []).find(x => x.id === el.dataset.id);
      if (sp) { sp.imageUrl = ''; FG.salvar(); FG.render(); }
    };
    acoes['magia-remover'] = async el => {
      const ok = await FG.confirmar('Remover esta magia?', 'Ela sai do grimório.', 'Remover', true);
      if (!ok) return;
      const mg = S.M.state.magic;
      mg.spells = mg.spells.filter(x => x.id !== el.dataset.id);
      if (mg.concentrationSpellId === el.dataset.id) mg.concentrationSpellId = '';
      FG.fecharGaveta(); FG.salvar(); FG.render();
    };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
