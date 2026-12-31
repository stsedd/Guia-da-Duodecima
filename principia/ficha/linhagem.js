/* GUIA DA DUODÉCIMA · Ficha · Linhagem e trocas de Legado.
   Mesma regra da Ficha Oficial (renderLegacySection/bindLegacy da v5.11) e do Core (sistema.json, lineage):
   - Legado Direto (deus + legado): até 3 passivas e 2 ativas (entre as cinco primeiras do deus principal)
     vêm do legado. A ativa herdada precisa ter nível igual ou menor e assume nível, vaga e custo da ativa trocada.
   - Legado Composto (legado + legado): 4 passivas de uma origem, 3 da outra; as cinco primeiras ativas de cada.
   Serve à criação (criacao.js) e à ficha pronta (gaveta "legado", aberta pelo botão na aba Poderes). */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc, ICO } = FG;
    const acoes = FG.acoes;
    const S = FG.S;
    const toast = msg => window.PRINCIPIA?.api?.toast?.(msg);
    const vazio = v => v === '' || v == null || (typeof v === 'number' && Number.isNaN(v));
    const CAMPO = { p: 'compoundPassiveReplacements', a: 'compoundActiveReplacements' };
    const NOME_T = { p: 'passiva', a: 'ativa' };
    const TIPOS = [['normal', 'Prole de um deus'], ['direct', 'Legado direto (deus + legado)'], ['compound', 'Legado composto (legado + legado)']];

    function regras() {
      const d = S.D?.system?.lineage?.direct || {};
      return { p: Number(d.passiveReplacementsMax ?? 3) || 3, a: Number(d.activeReplacementsMax ?? 2) || 2, vagas: Number(d.activeReplacementSlotsMax ?? 5) || 5 };
    }
    // Linhas fixas (3 passivas e 2 ativas): cada troca fica na linha em que foi escolhida.
    // A criação antiga compactava a lista, e a linha da tela não batia com a troca salva.
    function linhas(l, t) {
      const n = t === 'p' ? regras().p : regras().a;
      const atual = Array.isArray(l?.[CAMPO[t]]) ? l[CAMPO[t]] : [];
      return Array.from({ length: n }, (_, i) => {
        const r = atual[i] || {};
        return { primaryIndex: vazio(r.primaryIndex) ? '' : Number(r.primaryIndex), secondaryId: String(r.secondaryId || '') };
      });
    }
    function kits(M) {
      const s = M.state, l = s.lineage || {};
      return { main: M.baseAbilitySet(s.godId), sub: l.secondaryGodId ? M.baseAbilitySet(l.secondaryGodId) : null, g: M.godById(s.godId), subGod: l.secondaryGodId ? M.godById(l.secondaryGodId) : null };
    }
    // Ativas que podem sair: as das cinco primeiras vagas. Com a árvore, só as escolhidas até o H5 (as extras e
    // os espaços planejados além do H5 ficam no fim da lista, então os índices das que ficam não mudam).
    function baseDe(M, t) { const { main } = kits(M); if (!main) return []; return t === 'p' ? main.passives : main.actives.slice(0, regras().vagas).filter(a => !a.isExtra && !(Number(a.slot) > regras().vagas)); }
    const daArvore = a => !!a?.arvore;
    function alvoDe(M, t, r) { return vazio(r.primaryIndex) ? null : baseDe(M, t)[Number(r.primaryIndex)] || null; }
    function herdadaDe(M, t, r) { const { sub } = kits(M); if (!sub || !r.secondaryId) return null; return (t === 'p' ? sub.passives : sub.actives).find(x => x.id === r.secondaryId) || null; }
    function candidatas(M, t, r) {
      const { sub } = kits(M);
      if (!sub) return [];
      if (t === 'p') return sub.passives;
      const alvo = alvoDe(M, 'a', r);
      return alvo ? sub.actives.filter(x => Number(x.level) <= Number(alvo.level)) : [];
    }
    const custo = a => Number(a?.cost) || 0;

    /* ---------------------------------------------------------------- conferência */
    // O que está errado ou incompleto na linhagem salva (fichas antigas, importadas ou com ids que mudaram no Core).
    function problemas(M) {
      const s = M.state, l = s.lineage || {}, out = [];
      const tipo = l.type || 'normal';
      if (M.isMortal() || tipo === 'normal') return out;
      if (M.isTriumvir(s.godId)) { out.push('Triúnviros não entram na mistura por Legado: a linhagem salva não vale para este deus.'); return out; }
      if (!l.secondaryGodId) { out.push('Falta escolher o deus do legado.'); return out; }
      if (!M.godById(l.secondaryGodId)) { out.push(`O deus do legado salvo na ficha (${l.secondaryGodId}) não existe mais no Core. Escolha o deus de novo.`); return out; }
      if (l.secondaryGodId === s.godId) out.push('O legado está com o mesmo deus principal.');
      if (M.isTriumvir(l.secondaryGodId)) out.push('Triúnviros não entram na mistura por Legado.');
      const { main, sub, g, subGod } = kits(M);
      if (!main || !sub) { out.push(`${(!main ? g : subGod)?.name || 'Um dos deuses'} ainda não tem kit de habilidades no Core.`); return out; }
      if (tipo === 'compound') {
        const pa = (l.directPrimaryPassives || []), pb = (l.directSecondaryPassives || []);
        const somePa = pa.filter(id => !main.passives.some(x => x.id === id)), somePb = pb.filter(id => !sub.passives.some(x => x.id === id));
        if (somePa.length) out.push(`${somePa.length} passiva(s) salva(s) de ${g.name} não existe(m) mais no Core.`);
        if (somePb.length) out.push(`${somePb.length} passiva(s) salva(s) de ${subGod.name} não existe(m) mais no Core.`);
        if (pa.length - somePa.length !== 4) out.push(`Escolha 4 passivas de ${g.name} (agora: ${pa.length - somePa.length}).`);
        if (pb.length - somePb.length !== 3) out.push(`Escolha 3 passivas de ${subGod.name} (agora: ${pb.length - somePb.length}).`);
        return out;
      }
      for (const t of ['p', 'a']) {
        const bruto = Array.isArray(l[CAMPO[t]]) ? l[CAMPO[t]] : [];
        const lim = t === 'p' ? regras().p : regras().a;
        if (bruto.slice(lim).some(r => r && (r.secondaryId || !vazio(r.primaryIndex)))) out.push(`Há mais trocas de ${NOME_T[t]} do que o Legado Direto permite (${lim}); só as primeiras valem.`);
        const vistosA = new Set(), vistosB = new Set();
        linhas(l, t).forEach((r, i) => {
          if (vazio(r.primaryIndex) && !r.secondaryId) return;
          const rot = `${NOME_T[t][0].toUpperCase()}${NOME_T[t].slice(1)} ${i + 1}`;
          const alvo = alvoDe(M, t, r), her = herdadaDe(M, t, r);
          if (vazio(r.primaryIndex)) { out.push(`${rot}: tem a habilidade do legado, mas falta a de ${g.name} que sai.`); return; }
          if (!alvo) { out.push(`${rot}: a vaga salva não existe no kit de ${g.name}.`); return; }
          // Só a que sai escolhida é escolha em andamento (não vale nada no baralho): a linha já pede a que entra.
          if (!r.secondaryId) return;
          if (!her) { out.push(`${rot}: a habilidade salva (${r.secondaryId}) não existe mais no kit de ${subGod.name}.`); return; }
          if (t === 'a' && Number(her.level) > Number(alvo.level)) out.push(`${rot}: ${her.name} (nv ${her.level}) é de nível maior que ${alvo.name} (nv ${alvo.level}).`);
          if (vistosA.has(Number(r.primaryIndex))) out.push(`${rot}: ${alvo.name} já sai em outra linha.`);
          if (vistosB.has(r.secondaryId)) out.push(`${rot}: ${her.name} já entra em outra linha.`);
          vistosA.add(Number(r.primaryIndex)); vistosB.add(r.secondaryId);
        });
      }
      return out;
    }

    // Deixa a linhagem salva igual ao que a tela mostra: linhas fixas, sem troca inválida, repetida ou pela metade.
    // inteira: linha que fica pela metade (a herdada era inválida) sai toda (botão "Tirar as trocas inválidas").
    function normalizar(M, { inteira = false } = {}) {
      const l = M.state.lineage;
      if (!l) return;
      // Modelo antigo ("mesma vaga"): se ficasse salvo, a migração recriaria trocas que a pessoa apagou.
      l.compoundActiveSlots = [];
      if ((l.type || 'normal') !== 'direct') return;
      for (const t of ['p', 'a']) {
        const vistosA = new Set(), vistosB = new Set();
        l[CAMPO[t]] = linhas(l, t).map(r => {
          const alvo = alvoDe(M, t, r);
          if (!alvo || vistosA.has(Number(r.primaryIndex))) return { primaryIndex: '', secondaryId: '' };
          vistosA.add(Number(r.primaryIndex));
          const her = herdadaDe(M, t, r);
          if (!her || (t === 'a' && Number(her.level) > Number(alvo.level)) || vistosB.has(her.id)) return { primaryIndex: inteira ? '' : Number(r.primaryIndex), secondaryId: '' };
          vistosB.add(her.id);
          return { primaryIndex: Number(r.primaryIndex), secondaryId: her.id };
        });
      }
    }

    // Tira da mão as cartas que saíram do baralho (senão elas ocupam vaga e a mão parece cheia).
    function limparMao(M) {
      const set = M.effectiveAbilitySet();
      const chaves = new Set([...(set?.passives || []), ...(set?.actives || [])].map(a => M.abilityKey(a)));
      if (Array.isArray(M.state.abilityDeck)) M.state.abilityDeck = M.state.abilityDeck.filter(k => chaves.has(k));
    }

    // Depois de qualquer mudança: o motor é refeito (o Legado Composto muda HP, bônus e perícia), a ficha é salva e redesenhada.
    function aplicar() {
      FG.recriarMotor();
      const M = S.M;
      M.syncCurrentCaps();
      if (!S.criando) { limparMao(M); FG.salvar(); }
      FG.renderAgora();
    }

    /* ---------------------------------------------------------------- telas */
    function htmlOrigem(M) {
      const s = M.state, l = s.lineage || {}, tipo = l.type || 'normal';
      const elegiveis = M.eligibleLegacyGods();
      const conhecido = elegiveis.some(x => x.id === l.secondaryGodId);
      return `<div class="fg-form fg-leg-origem">
        <label class="fg-field"><span>Linhagem</span><select data-a="leg-tipo" aria-label="Tipo de linhagem">${TIPOS.map(([k, n]) => `<option value="${k}"${tipo === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        ${tipo !== 'normal' ? `<label class="fg-field"><span>${tipo === 'direct' ? 'Deus do legado' : 'Segunda origem'}</span><select data-a="leg-deus" aria-label="${tipo === 'direct' ? 'Deus do legado' : 'Segunda origem'}">${conhecido ? '' : '<option value="" selected>Escolha…</option>'}${elegiveis.map(x => `<option value="${esc(x.id)}"${l.secondaryGodId === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
      </div>`;
    }

    function linhaTroca(M, t, r, i, rows) {
      const { g, subGod } = kits(M);
      const alvo = alvoDe(M, t, r), her = herdadaDe(M, t, r);
      const base = baseDe(M, t), cands = candidatas(M, t, r);
      const saem = new Set(rows.filter((_, j) => j !== i).map(x => x.primaryIndex).filter(v => !vazio(v)).map(Number));
      const entram = new Set(rows.filter((_, j) => j !== i).map(x => x.secondaryId).filter(Boolean));
      const rotBase = x => t === 'a' ? (daArvore(x) ? `H${x.slot} · ${x.name} · ${custo(x)} EN` : `Nv ${x.level} · ${x.name} · ${custo(x)} EN`) : x.name;
      const rotLeg = x => t === 'a' ? (daArvore(x) && x.slot ? `H${x.slot} · ${x.name}` : `Nv ${x.level} · ${x.name}${x.isExtra ? ' (extra)' : ''}`) : x.name;
      const ok = !!(alvo && her && !(t === 'a' && Number(her.level) > Number(alvo.level)));
      let nota = '';
      if (t === 'a' && ok) {
        const muda = Number(her.level) !== Number(alvo.level) || custo(her) !== custo(alvo);
        nota = daArvore(alvo) && daArvore(her)
          ? `<b>${esc(her.name)}</b> entra no H${alvo.slot}, no lugar de ${esc(alvo.name)}, com o nível ${alvo.level} e o custo de ${custo(alvo)} EN desse espaço${her.slot !== alvo.slot ? ` (em ${esc(subGod.name)} ela é do H${her.slot})` : ''}.`
          : `<b>${esc(her.name)}</b> entra no lugar de ${esc(alvo.name)} e passa a ser <b>Nv ${alvo.level} · ${custo(alvo)} EN</b>${muda ? ` (em ${esc(subGod.name)} ela é Nv ${her.level} · ${custo(her)} EN)` : ''}.`;
      } else if (t === 'a' && alvo) nota = daArvore(alvo)
        ? `Qualquer ativa de ${esc(subGod.name)} do H1 ao H${alvo.slot}. Ela fica no H${alvo.slot}, com o nível ${alvo.level} e o custo de ${custo(alvo)} EN.`
        : `Qualquer ativa de ${esc(subGod.name)} até o nível ${alvo.level}. Ela assume o nível ${alvo.level} e o custo de ${custo(alvo)} EN da vaga.`;
      else if (t === 'p' && ok) nota = `<b>${esc(her.name)}</b> entra no lugar de ${esc(alvo.name)}.`;
      return `<div class="fg-leg-linha${ok ? ' is-on' : ''}">
        <span class="fg-label">${t === 'p' ? 'Passiva' : 'Ativa'} ${i + 1}</span>
        <div class="fg-leg-par">
          <label><small>Sai de ${esc(g.name)}</small><select class="fg-in" data-a="leg-troca" data-t="${t}" data-i="${i}" data-c="primaryIndex" aria-label="${t === 'p' ? 'Passiva' : 'Ativa'} ${i + 1}: habilidade de ${esc(g.name)} que sai"><option value="">Sem troca</option>${base.map((x, j) => `<option value="${j}"${!vazio(r.primaryIndex) && Number(r.primaryIndex) === j ? ' selected' : ''}${saem.has(j) ? ' disabled' : ''}>${esc(rotBase(x))}${saem.has(j) ? ' · já sai em outra linha' : ''}</option>`).join('')}</select></label>
          <label><small>Entra de ${esc(subGod.name)}</small><select class="fg-in" data-a="leg-troca" data-t="${t}" data-i="${i}" data-c="secondaryId" aria-label="${t === 'p' ? 'Passiva' : 'Ativa'} ${i + 1}: habilidade de ${esc(subGod.name)} que entra"${alvo ? '' : ' disabled'}><option value="">${alvo ? `Escolha a ${NOME_T[t]}…` : `Escolha antes a que sai`}</option>${cands.map(x => `<option value="${esc(x.id)}"${r.secondaryId === x.id ? ' selected' : ''}${entram.has(x.id) ? ' disabled' : ''}>${esc(rotLeg(x))}${entram.has(x.id) ? ' · já escolhida' : ''}</option>`).join('')}</select></label>
        </div>
        ${nota ? `<small class="fg-leg-nota">${nota}</small>` : ''}
        ${alvo || her ? `<div class="fg-leg-cartas">${alvo ? cartaLeg(alvo, `Sai · ${g.name}`, false) : ''}${her ? cartaLeg(her, `Entra · ${subGod.name}`, true) : ''}</div>` : ''}
        ${escolhaComTexto(M, t, r, i, rows, base, cands, saem, entram, g, subGod, alvo, her)}
      </div>`;
    }
    // Escolher vendo o texto (11/12/2026): a lista nativa do celular só mostra nomes. Aqui as opções viram cartas
    // com resumo e texto completo; tocar numa carta faz o mesmo que escolher na lista acima.
    function escolhaComTexto(M, t, r, i, rows, base, cands, saem, entram, g, subGod, alvo, her) {
      const rot = x => t === 'a' ? (daArvore(x) && x.slot ? `H${x.slot} · ${custo(x)} EN` : `Nv ${x.level} · ${custo(x)} EN`) : '';
      const botao = (x, c, v, on, rotulo, entra) => `<button type="button" class="fg-leg-op${on ? ' is-on' : ''}${entra ? ' is-entra' : ''}" data-a="leg-cartao" data-t="${t}" data-i="${i}" data-c="${c}" data-v="${esc(String(v))}" aria-pressed="${on}">
          <span class="fg-leg-op-topo"><b>${esc(x.name)}</b>${rot(x) ? `<small>${esc(rot(x))}</small>` : ''}</span>
          ${x.summary ? `<span class="fg-leg-op-resumo">${esc(x.summary)}</span>` : ''}
          <small class="fg-leg-op-orig">${esc(rotulo)}</small>
        </button>${lerHab(x)}`;
      const sai = base.map((x, j) => saem.has(j) ? '' : `<div class="fg-leg-op-caixa">${botao(x, 'primaryIndex', j, !vazio(r.primaryIndex) && Number(r.primaryIndex) === j, g.name, false)}</div>`).join('');
      const entra = alvo ? cands.filter(x => !entram.has(x.id)).map(x => `<div class="fg-leg-op-caixa">${botao(x, 'secondaryId', x.id, her?.id === x.id, `Legado · ${subGod.name}`, true)}</div>`).join('') : '';
      const aberta = !her;
      return `<details class="fg-leg-escolha"${aberta ? ' open' : ''}>
        <summary>${her ? 'Ver as outras opções com o texto' : 'Escolher vendo o texto das habilidades'}</summary>
        <div class="fg-leg-escolha-corpo">
          <b class="fg-label">1 · Sai de ${esc(g.name)}</b>
          <div class="fg-leg-ops">${sai || '<p class="fg-muted">Nenhuma disponível.</p>'}</div>
          <b class="fg-label">2 · Entra de ${esc(subGod.name)}</b>
          ${alvo ? `<div class="fg-leg-ops">${entra || '<p class="fg-muted">Nenhuma cabe neste lugar.</p>'}</div>` : `<p class="fg-muted">Escolha antes, acima, a de ${esc(g.name)} que sai.</p>`}
        </div>
      </details>`;
    }
    const rico = (v, tag) => window.FichaTexto?.emLinhas?.(v) ? `<div>${window.FichaTexto.formatar(v)}</div>` : `<${tag}>${esc(v).replace(/\n/g, '<br>')}</${tag}>`;
    function lerHab(x) {
      const estacas = x.tiers ? ['low', 'mid', 'high'].map((k, i) => x.tiers[k] ? `<div><b>${['0–15', '16–29', '30+'][i]}</b>${rico(x.tiers[k], 'span')}</div>` : '').join('') : '';
      const corpo = [estacas ? `<div class="fg-arvp-estacas">${estacas}</div>` : '', x.extra ? rico(x.extra, 'p') : '', x.description && !x.summary ? `<p>${esc(x.description)}</p>` : ''].join('');
      return corpo ? `<details class="fg-arvp-ler"><summary>Ler a habilidade</summary><div class="fg-arvp-ler-corpo">${corpo}</div></details>` : '';
    }
    // Texto da habilidade na troca (11/12/2026): antes só aparecia o nome, e era preciso abrir Deuses para saber o que trocava.
    function cartaLeg(x, rotulo, entra) {
      const estacas = x.tiers ? ['low', 'mid', 'high'].map((k, i) => x.tiers[k] ? `<div><b>${['0–15', '16–29', '30+'][i]}</b>${rico(x.tiers[k], 'span')}</div>` : '').join('') : '';
      const corpo = [estacas ? `<div class="fg-arvp-estacas">${estacas}</div>` : '', x.extra ? rico(x.extra, 'p') : '', x.description && !x.summary ? `<p>${esc(x.description)}</p>` : ''].join('');
      return `<div class="fg-leg-carta${entra ? ' is-entra' : ''}">
        <small class="fg-label">${esc(rotulo)}</small>
        <b>${esc(x.name)}</b>
        ${x.summary ? `<span>${esc(x.summary)}</span>` : ''}
        ${corpo ? `<details class="fg-arvp-ler"><summary>Ler a habilidade</summary><div class="fg-arvp-ler-corpo">${corpo}</div></details>` : ''}
      </div>`;
    }

    // Como o baralho fica com as trocas: passivas e as cinco primeiras vagas de ativas.
    function resumo(M) {
      const set = M.effectiveAbilitySet();
      const ativas = (set?.actives || []).filter(a => !a.authored).slice(0, regras().vagas);
      const origem = a => a.legacyFrom ? ` <small>${esc(FG.godDe(a.legacyFrom)?.name || '')}</small>` : '';
      return `<div class="fg-leg-resumo" aria-label="Como fica o baralho">
        <div><span class="fg-label">Passivas</span><ol>${(set?.passives || []).map(a => `<li${a.legacyFrom ? ' class="is-leg"' : ''}><em>${esc(a.name)}${origem(a)}</em></li>`).join('')}</ol></div>
        <div><span class="fg-label">Ativas · ${ativas.some(daArvore) ? `H1 a H${regras().vagas}` : `vagas 1 a ${regras().vagas}`}</span><ol>${ativas.filter(a => !a.isExtra && !(Number(a.slot) > regras().vagas)).map(a => `<li${a.legacyFrom ? ' class="is-leg"' : ''}><span>${daArvore(a) ? `H${a.slot} · ` : `Nv ${a.level} · `}${custo(a)} EN</span><em>${esc(a.name)}${origem(a)}</em></li>`).join('')}</ol></div>
      </div>`;
    }

    function htmlDireto(M) {
      const l = M.state.lineage, { main, sub, g, subGod } = kits(M);
      if (!main || !sub) return `<p class="fg-note fg-note--warn">${esc((!main ? g : subGod)?.name || 'Um dos deuses')} ainda não tem kit de habilidades no Core.</p>`;
      const R = regras(), rp = linhas(l, 'p'), ra = linhas(l, 'a');
      const arvore = !!FG.arvore?.temKit?.(M);
      const regra = arvore
        ? `Legado direto: HP, atributos e perícia seguem ${esc(g.name)}. Monte a árvore de ${esc(g.name)} e, aqui, troque até ${R.p} passivas e ${R.a} ativas (do H1 ao H${R.vagas}) por habilidades de ${esc(subGod.name)}. A ativa que entra pode ser do mesmo marco ou de um anterior, e fica no espaço da que saiu, com o nível e o custo dele: a sua H5 por uma H3 de ${esc(subGod.name)}, por exemplo.`
        : `Legado direto: HP, atributos e perícia seguem ${esc(g.name)}. Até ${R.p} passivas e ${R.a} ativas (entre as ${R.vagas} primeiras) podem vir de ${esc(subGod.name)}. A ativa herdada precisa ter nível igual ou menor e assume o nível, a vaga e o custo da ativa que sai.`;
      const vazio = arvore && !baseDe(M, 'a').length && !baseDe(M, 'p').length;
      return `<div class="fg-leg">
        <p class="fg-muted fg-leg-regra">${regra}</p>
        ${vazio ? `<p class="fg-note">As trocas saem das habilidades que você escolheu na árvore. Monte a árvore primeiro.</p>` : ''}
        <div class="fg-sec-head"><b class="fg-label">Passivas</b><span class="fg-label">${rp.filter(r => r.secondaryId).length}/${R.p}</span></div>
        ${rp.map((r, i) => linhaTroca(M, 'p', r, i, rp)).join('')}
        <div class="fg-sec-head"><b class="fg-label">Ativas</b><span class="fg-label">${ra.filter(r => r.secondaryId).length}/${R.a}</span></div>
        ${ra.map((r, i) => linhaTroca(M, 'a', r, i, ra)).join('')}
        <div class="fg-sec-head"><b class="fg-label">Como fica o baralho</b></div>
        ${resumo(M)}
      </div>`;
    }

    function htmlComposto(M) {
      const s = M.state, l = s.lineage, { main, sub, g, subGod } = kits(M);
      if (!main || !sub) return `<p class="fg-note fg-note--warn">${esc((!main ? g : subGod)?.name || 'Um dos deuses')} ainda não tem kit de habilidades no Core.</p>`;
      // Só contam as passivas que ainda existem no kit: ids antigos (de antes da árvore) não ocupam vaga.
      const validas = (ids, abs) => new Set((ids || []).filter(id => abs.passives.some(x => x.id === id)));
      const pa = validas(l.directPrimaryPassives, main), pb = validas(l.directSecondaryPassives, sub);
      const op = window.FichaDados.opcoesLegadoComposto(S.dados || S.D, s);
      const mesma = l.compoundChoiceOrigins === `${s.godId}|${l.secondaryGodId}`;
      const pick = k => (mesma ? l[k] || '' : '');
      const lista = (abs, set, lado, lim) => `<div class="fg-skillpick">${abs.passives.map(x => { const on = set.has(x.id); const off = !on && set.size >= lim; return `<label class="${off ? 'is-off' : ''}"><input type="checkbox" data-a="leg-passiva" data-lado="${lado}" data-id="${esc(x.id)}"${on ? ' checked' : ''}${off ? ' disabled' : ''}>${esc(x.name)}</label>`; }).join('')}</div>`;
      return `<div class="fg-leg">
        <p class="fg-muted fg-leg-regra">Legado composto: 4 passivas de ${esc(g.name)} e 3 de ${esc(subGod.name)}; ${FG.arvore?.temKit?.(M) ? `as ativas vêm das duas árvores, do H1 ao H5 (monte as duas na Árvore), sem H6 em diante` : 'as cinco primeiras ativas de cada um, sem as de nível 6+'}; menor HP inicial entre os dois. O +2, o +1 e a perícia de origem são escolhidos entre os dois deuses.</p>
        <div class="fg-sec-head"><b class="fg-label">Passivas de ${esc(g.name)}</b><span class="fg-label">${pa.size}/4</span></div>${lista(main, pa, 'a', 4)}
        <div class="fg-sec-head"><b class="fg-label">Passivas de ${esc(subGod.name)}</b><span class="fg-label">${pb.size}/3</span></div>${lista(sub, pb, 'b', 3)}
        <div class="fg-form">
          <label class="fg-field"><span>Bônus +2</span><select data-a="leg-composto" data-k="compoundAttributePlus2"><option value="">Escolha…</option>${op.mais2.map(o => `<option value="${esc(o.value)}"${pick('compoundAttributePlus2') === o.value ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>
          <label class="fg-field"><span>Bônus +1</span><select data-a="leg-composto" data-k="compoundAttributePlus1"><option value="">Escolha…</option>${op.mais1.map(o => `<option value="${esc(o.value)}"${pick('compoundAttributePlus1') === o.value ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>
          <label class="fg-field fg-wide"><span>Perícia de origem</span><select data-a="leg-composto" data-k="compoundSkillChoice"><option value="">Escolha…</option>${op.pericias.map(o => `<option value="${esc(o.value)}"${pick('compoundSkillChoice') === o.value ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>
        </div>
      </div>`;
    }

    function htmlProblemas(M) {
      const ps = problemas(M);
      if (!ps.length) return '';
      const tipo = M.state.lineage?.type || 'normal';
      return `<div class="fg-note fg-note--warn fg-leg-avisos" role="status"><b>Para conferir</b><ul>${ps.map(p => `<li>${esc(p)}</li>`).join('')}</ul>${tipo === 'direct' ? '<button class="fg-btn fg-btn--sm" type="button" data-a="leg-limpar">Tirar as trocas inválidas</button>' : ''}${tipo === 'compound' && ps.some(p => p.includes('não existe(m) mais')) ? '<button class="fg-btn fg-btn--sm" type="button" data-a="leg-limpar-composto">Tirar as passivas que não existem mais</button>' : ''}</div>`;
    }

    /* Na criação: só a parte das trocas (o tipo e o deus do legado ficam nos botões da criação). */
    FG.linhagem = {
      problemas, normalizar,
      direto: M => `${htmlProblemas(M)}${htmlDireto(M)}`,
      composto: M => `${htmlProblemas(M)}${htmlComposto(M)}`,
      // Para a gaveta da habilidade: de onde veio e o que ela substitui.
      origemDe(M, a) {
        if (!a?.legacyFrom) return '';
        const l = M.state.lineage || {}, deus = FG.godDe(a.legacyFrom)?.name || '';
        if ((l.type || 'normal') !== 'direct') return `Herdada de ${deus} (Legado composto).`;
        const t = a.type === 'passive' ? 'p' : 'a';
        const r = linhas(l, t).find(x => x.secondaryId === a.id);
        const alvo = r ? alvoDe(M, t, r) : null;
        if (!alvo) return `Herdada de ${deus}.`;
        if (t === 'p') return `Herdada de ${deus}, no lugar de ${alvo.name}.`;
        const muda = Number(a.legacyOriginalLevel) !== Number(a.level) || Number(a.legacyOriginalCost) !== Number(a.cost);
        return `Herdada de ${deus}, no lugar de ${alvo.name}: usa o nível ${a.level} e o custo de ${custo(a)} EN dessa vaga${muda ? ` (em ${deus} ela é Nv ${a.legacyOriginalLevel} · ${Number(a.legacyOriginalCost) || 0} EN)` : ''}.`;
      }
    };

    /* Na ficha pronta: gaveta com tudo (tipo, deus do legado e trocas). */
    /* Filiação (13/12/2026): estrangeiros (gregos, celtas, nórdicos…) podem usar o kit de um deus romano.
       Aqui ficam a origem e o nome do progenitor de verdade. A origem estrangeira tira a afinidade arcana
       da prole (exceto com o kit de Trívia, sem legado). */
    const ORIGENS_FORA = [['', 'Romana'], ['grega', 'Grega'], ['celta', 'Celta'], ['nordica', 'Nórdica'], ['outra', 'Outra estrangeira']];
    function htmlFiliacao(M, s) {
      const g = M.godById(s.godId);
      const fora = !!s.foreignOrigin;
      const listaAf = (M.magicRules?.arcaneAffinity?.deities || []).map(x => String(x).toLowerCase());
      const temAfKit = listaAf.includes(String(s.godId || '').toLowerCase());
      const aviso = fora && temAfKit
        ? (M.hasArcaneAffinity()
          ? '<p class="fg-note" style="text-align:left">Estrangeiro com o kit de Trívia, sem legado: mantém a afinidade arcana.</p>'
          : `<p class="fg-note" style="text-align:left">Estrangeiro não é prole de ${esc(g?.name || 'um deus romano')}: usa o kit, mas não recebe a afinidade arcana da prole (só o kit de Trívia, sem legado, mantém).</p>`)
        : '';
      return `<section class="fg-box" style="display:grid;gap:10px">
        <b class="fg-label">Filiação</b>
        <div class="fg-form">
          <label class="fg-field"><span>Origem</span><select data-a="campo" data-path="foreignOrigin" data-calc>${ORIGENS_FORA.map(([v, n]) => `<option value="${v}"${(s.foreignOrigin || '') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="fg-field"><span>Nome do progenitor divino</span><input data-a="campo" data-path="divineParentName" maxlength="80" value="${esc(s.divineParentName || '')}" placeholder="${fora ? 'Ex.: Hécate, Brigid, Freya' : `Se vazio: ${esc(g?.name || '')}`}"></label>
        </div>
        <p class="fg-muted" style="font-size:12.5px;margin:0">Para estrangeiros que usam o kit de um deus romano mas são filhos de outro deus. O kit continua sendo o de ${esc(g?.name || 'seu deus')}.</p>
        ${aviso}
      </section>`;
    }

    FG.gavetas.legado = c => {
      const { M, s } = c;
      if (M.isMortal()) return '';
      const tipo = s.lineage?.type || 'normal';
      const g = M.godById(s.godId), sub = M.secondaryGod();
      let corpo;
      if (M.isTriumvir(s.godId)) corpo = `<p class="fg-note">${esc(g?.name || '')} é um Triúnviro. Triúnviros usam o kit próprio e não entram na mistura por Legado.</p>`;
      else if (tipo === 'normal') corpo = `<p class="fg-muted">Prole de um deus usa só o kit de ${esc(g?.name || '')}. Para trocar habilidades por Legado, escolha um tipo de legado acima.</p>`;
      else if (!sub) corpo = '';
      else corpo = tipo === 'direct' ? htmlDireto(M) : htmlComposto(M);
      return `<div class="fg-drawer-body">
        <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Linhagem</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button></div>
        <h3>${tipo === 'normal' ? 'Linhagem' : 'Habilidades de legado'}</h3>
        ${htmlFiliacao(M, s)}
        ${M.isTriumvir(s.godId) ? '' : htmlOrigem(M)}
        ${htmlProblemas(M)}
        ${corpo}
        <p class="fg-muted" style="font-size:12.5px">Estacas, imagem e escolhas de cada habilidade ficam guardadas: se a habilidade voltar ao baralho, volta como estava. Cartas que saem do baralho saem também da mão.</p>
      </div>`;
    };

    /* ---------------------------------------------------------------- ações */
    acoes['abrir-legado'] = () => FG.abrirGaveta('legado');

    acoes['leg-troca'] = el => {
      const M = S.M, l = M.state.lineage, t = el.dataset.t, i = Number(el.dataset.i), campo = el.dataset.c;
      if (!l || !CAMPO[t]) return;
      const rows = linhas(l, t), r = rows[i];
      if (!r) return;
      if (campo === 'primaryIndex') {
        r.primaryIndex = el.value === '' ? '' : Number(el.value);
        if (vazio(r.primaryIndex)) r.secondaryId = '';
      } else r.secondaryId = el.value;
      const alvo = alvoDe(M, t, r), her = herdadaDe(M, t, r);
      // Ao trocar a que sai, a que entra continua se ainda couber no nível (igual à Ficha Oficial).
      if (her && t === 'a' && alvo && Number(her.level) > Number(alvo.level)) {
        if (campo === 'secondaryId') toast('A habilidade herdada precisa ser do mesmo nível ou menor que a que sai.');
        r.secondaryId = '';
      }
      const outras = rows.filter((_, j) => j !== i);
      if (!vazio(r.primaryIndex) && outras.some(o => !vazio(o.primaryIndex) && Number(o.primaryIndex) === Number(r.primaryIndex))) { toast('Essa habilidade já sai em outra linha.'); r.primaryIndex = ''; r.secondaryId = ''; }
      if (r.secondaryId && outras.some(o => o.secondaryId === r.secondaryId)) { toast('Essa habilidade do legado já foi escolhida em outra linha.'); r.secondaryId = ''; }
      l[CAMPO[t]] = rows;
      normalizar(M);
      aplicar();
    };

    acoes['leg-cartao'] = el => {
      // Tocar de novo na escolhida desfaz (volta a "Sem troca" ou "Escolha…").
      const v = el.getAttribute('aria-pressed') === 'true' ? '' : el.dataset.v;
      acoes['leg-troca']({ dataset: { t: el.dataset.t, i: el.dataset.i, c: el.dataset.c }, value: v });
    };
    acoes['leg-limpar'] = () => {
      const M = S.M;
      normalizar(M, { inteira: true });
      aplicar();
      toast('Trocas inválidas retiradas.');
    };

    acoes['leg-tipo'] = async el => {
      const M = S.M, s = M.state, tipo = el.value, antes = s.lineage?.type || 'normal';
      if (tipo === antes) return;
      if (tipo !== 'normal' && M.isTriumvir(s.godId)) { toast('Triúnviros não participam da mistura por Legado.'); FG.renderAgora(); return; }
      const g = M.godById(s.godId)?.name || 'o deus principal';
      const texto = tipo === 'normal' ? `A ficha volta a usar só o kit de ${g}. As trocas de legado saem.`
        : tipo === 'direct' ? `HP, atributos e perícia passam a seguir ${g}; depois você escolhe até 3 passivas e 2 ativas do legado.`
        : 'No Legado composto, o HP inicial é o menor entre os dois deuses, e o +2, o +1 e a perícia de origem são escolhidos entre os dois. Confira a ficha depois.';
      const ok = await FG.confirmar('Mudar a linhagem?', texto, 'Mudar');
      if (!ok) { FG.renderAgora(); return; }
      const subAntes = s.lineage?.secondaryGodId;
      M.resetLineage(tipo);
      // Mantém o deus do legado que já estava escolhido, se ele ainda puder ser legado.
      if (tipo !== 'normal' && subAntes && M.eligibleLegacyGods().some(x => x.id === subAntes)) {
        s.lineage.secondaryGodId = subAntes;
        if (tipo === 'compound') M.initializeDirectSelections();
      }
      if (tipo === 'direct') s.lineage.structureGodId = s.godId;
      aplicar();
    };

    acoes['leg-deus'] = async el => {
      const M = S.M, s = M.state, l = s.lineage || {}, tipo = l.type || 'normal';
      if (!el.value || el.value === l.secondaryGodId) return;
      const temTrocas = tipo === 'direct' ? [...linhas(l, 'p'), ...linhas(l, 'a')].some(r => r.secondaryId) : tipo === 'compound';
      if (temTrocas) {
        const ok = await FG.confirmar('Trocar o deus do legado?', tipo === 'direct' ? 'As trocas escolhidas com o deus atual saem, e você escolhe de novo com o novo deus.' : 'As passivas, o +2, o +1 e a perícia de origem do legado são escolhidos de novo.', 'Trocar');
        if (!ok) { FG.renderAgora(); return; }
      }
      s.lineage = { ...M.defaultLineage(), type: tipo, secondaryGodId: el.value };
      if (tipo === 'direct') s.lineage.structureGodId = s.godId;
      if (tipo === 'compound') M.initializeDirectSelections();
      aplicar();
    };

    acoes['leg-passiva'] = el => {
      const s = S.M.state, lado = el.dataset.lado, campo = lado === 'a' ? 'directPrimaryPassives' : 'directSecondaryPassives', lim = lado === 'a' ? 4 : 3;
      // Passivas salvas que não existem mais no kit saem aqui (senão ocupariam vaga sem aparecer na lista).
      const k = kits(S.M), abs = lado === 'a' ? k.main : k.sub;
      const set = new Set((s.lineage[campo] || []).filter(id => !abs || abs.passives.some(x => x.id === id)));
      if (el.checked) { if (set.size < lim) set.add(el.dataset.id); else { toast(`Escolha exatamente ${lim} passivas deste lado.`); } } else set.delete(el.dataset.id);
      s.lineage[campo] = [...set];
      aplicar();
    };

    acoes['leg-limpar-composto'] = () => {
      const s = S.M.state, { main, sub } = kits(S.M);
      if (!main || !sub) return;
      s.lineage.directPrimaryPassives = (s.lineage.directPrimaryPassives || []).filter(id => main.passives.some(x => x.id === id));
      s.lineage.directSecondaryPassives = (s.lineage.directSecondaryPassives || []).filter(id => sub.passives.some(x => x.id === id));
      aplicar();
    };

    acoes['leg-composto'] = el => {
      const s = S.M.state;
      s.lineage.compoundChoiceOrigins = `${s.godId}|${s.lineage.secondaryGodId}`;
      s.lineage[el.dataset.k] = el.value;
      aplicar();
    };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
