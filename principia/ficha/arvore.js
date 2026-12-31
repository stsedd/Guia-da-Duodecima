/* GUIA DA DUODÉCIMA · Ficha · Árvore de Habilidades (kits novos, H1–H10).
   - No sistema novo, o kit do deus é a árvore: o personagem escolhe 10 ativas (uma por espaço, H1 a H10) e
     as passivas, até o limite do deus. Do H1 ao H4, um espaço aceita uma habilidade daquele marco ou de um
     marco anterior (retroativo); do H5 em diante, só do próprio marco (decisão da mesa, 09/12/2026).
     O custo é o do espaço em que ela entra (Guia, Árvore de Habilidades).
   - As escolhas ficam em state.arvore = { deus, ativas: { "1": id, … }, passivas: [id…] }; dados.js monta o
     kit do personagem só com elas (mais as extras, que todo filho tem). Personagens criados antes começam do
     zero; as artes das cartas antigas continuam em abilityVisuals e podem ser reaproveitadas na carta nova.
   - Aparece na aba Poderes (alternador Baralho | Árvore) e no passo "Habilidades" da criação.
   - Legado direto (deus + legado): a árvore é a do deus principal; na Linhagem, até 2 ativas do H1 ao H5 dão
     lugar a uma do outro deus, do mesmo marco ou de um anterior (o espaço mostra o que ficou no baralho).
     Legado composto (legado + legado): duas árvores, só até o H5 (state.arvore e state.arvoreLegado); as
     passivas, 4 + 3, são escolhidas na Linhagem.
   Uma marcação só para todas as larguras: na janela larga, espaços à esquerda e escolha à direita; na
   estreita, a escolha abre logo abaixo do espaço tocado (container query em ficha.css). */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc, ICO } = FG;
    // Os textos dos kits guardam as quebras de linha da Oficina (listas, subtítulos).
    const br = v => esc(v).replace(/\n/g, '<br>');
    // Acúmulos já separados em linhas no Core viram blocos (texto.js).
    const rico = (v, tag) => window.FichaTexto?.emLinhas?.(v) ? `<div>${window.FichaTexto.formatar(v)}</div>` : `<${tag}>${br(v)}</${tag}>`;
    const acoes = FG.acoes;
    const S = FG.S;
    const toast = msg => window.PRINCIPIA?.api?.toast?.(msg);
    const FD = () => window.FichaDados;
    const reduzido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const OK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
    const SETA = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>';

    const kitDe = (M, godId = M.state.godId) => (M.isMortal() ? null : FD()?.kitDoDeus?.(S.D, godId) || null);
    const casa = h => FD()?.casaDoKit?.(S.D, h) || null;
    const custo = (a, h) => FD()?.custoNaArvore?.(S.D, a, h) ?? a.cost;
    const limiteP = k => Number(k?.passiveLimit || S.D?.kits?.rules?.passives || 7);
    const nomeTrilha = (k, id) => k.domains.find(t => t.id === id)?.label || id;
    const trilhaN = (k, id) => (Math.max(0, k.domains.findIndex(t => t.id === id)) % 6) + 1;
    const cor = (k, id) => `--t:var(--arv-c${trilhaN(k, id)})`;
    const vazioArv = godId => ({ deus: godId, ativas: {}, passivas: [] });
    const nAtivas = arv => Object.values(arv.ativas || {}).filter(Boolean).length;
    // Quantos espaços o nível já abriu (a progressão do Core vem em ordem de nível).
    const liberadasNv = nivel => (S.D?.kits?.progression || []).filter(p => Number(p.level) <= nivel).length;
    const nivelDe = M => Math.max(1, Number(M.state.level) || 1);
    const nomeDeus = id => FG.godDe?.(id)?.name || id;

    /* Árvores do personagem: uma (prole e Legado direto) ou duas (Legado composto, só até o H5). */
    function composto(M) {
      const s = M.state, l = s.lineage || {};
      return !M.isMortal() && l.type === 'compound' && !!l.secondaryGodId && l.secondaryGodId !== s.godId && !M.isTriumvir(s.godId);
    }
    function direto(M) {
      const s = M.state, l = s.lineage || {};
      return !M.isMortal() && l.type === 'direct' && !!l.secondaryGodId && l.secondaryGodId !== s.godId && !M.isTriumvir(s.godId);
    }
    function arvores(M) {
      const s = M.state, comp = composto(M);
      const lista = [{ lado: 'principal', godId: s.godId, campo: 'arvore' }];
      if (comp) lista.push({ lado: 'legado', godId: s.lineage.secondaryGodId, campo: 'arvoreLegado' });
      // No Legado composto as duas árvores vêm por legado: o kit leva a marca, e problema() barra as trilhas só da prole.
      return lista.map(t => ({ ...t, k: porLegado(kitDe(M, t.godId), comp), max: comp ? 5 : 10, comp })).filter(t => t.k);
    }
    const porLegado = (k, sim) => (k && sim ? { ...k, porLegado: true } : k);
    const escolhasArv = (s, T) => (s[T.campo] && s[T.campo].deus === T.godId ? s[T.campo] : vazioArv(T.godId));
    // No Legado composto as passivas ficam na Linhagem (4 do deus principal, 3 do legado): é delas que os
    // pré-requisitos das ativas precisam saber. Só leitura; as escolhas da árvore continuam em minhaDe().
    function escolhasDe(s, T) {
      const a = escolhasArv(s, T);
      if (!T.comp) return a;
      const l = s.lineage || {};
      return { ...a, passivas: [...((T.lado === 'principal' ? l.directPrimaryPassives : l.directSecondaryPassives) || [])] };
    }
    function minhaDe(M, T) {
      const s = M.state;
      if (!s[T.campo] || s[T.campo].deus !== T.godId) s[T.campo] = vazioArv(T.godId);
      return s[T.campo];
    }
    const liberadas = (M, T) => Math.min(T.max, liberadasNv(nivelDe(M)));
    const vazia = M => arvores(M).every(T => { const a = escolhasDe(M.state, T); return !nAtivas(a) && !(!T.comp && (a.passivas || []).length); });

    /* Estado da tela (não vai para a ficha): vista, árvore (no composto), aba, espaço aberto e trilha filtrada. */
    function ui(M) {
      const rec = S.rec?.id || 'nova';
      const chave = arvores(M).map(t => t.godId).join('+');
      if (!S.arvUi || S.arvUi.rec !== rec || S.arvUi.chave !== chave) {
        // O baralho abre primeiro: os espaços vazios aparecem nele como cartas (vagas), e tocar numa leva à escolha.
        S.arvUi = { rec, chave, vista: 'baralho', lado: 'principal', aba: 'ativas', h: null, trilha: 'todas' };
        S.arvUi.h = proximo(M, 0);
      }
      return S.arvUi;
    }
    function atual(M) { const ts = arvores(M); return ts.find(t => t.lado === S.arvUi?.lado) || ts[0] || null; }
    // Próximo espaço liberado e vazio depois de h (volta ao começo); null se todos os liberados têm escolha.
    function proximo(M, h, T = atual(M)) {
      if (!T) return null;
      const arv = escolhasDe(M.state, T), lib = liberadas(M, T);
      for (let i = 1; i <= lib; i++) { const x = ((h + i - 1) % lib) + 1; if (!arv.ativas?.[x]) return x; }
      return null;
    }
    // Legado direto: o que a Linhagem pôs no lugar das escolhas da árvore (espaço → carta herdada; id da passiva → carta herdada).
    function trocasDoLegado(M) {
      const out = { ativas: new Map(), passivas: new Map() };
      if (!direto(M)) return out;
      const ef = M.effectiveAbilitySet(), base = M.baseAbilitySet(M.state.godId);
      if (!ef || !base) return out;
      for (const a of ef.actives || []) if (a.legacyFrom && a.slot) out.ativas.set(Number(a.slot), a);
      (ef.passives || []).forEach((a, i) => { if (a.legacyFrom && base.passives[i]) out.passivas.set(base.passives[i].id, a); });
      return out;
    }
    const notaTroca = a => a ? `<small class="fg-arvp-leg"><i aria-hidden="true"></i>No baralho: <b>${esc(a.name)}</b>, legado de ${esc(nomeDeus(a.legacyFrom))}</small>` : '';

    /* Legado direto na própria árvore (11/12/2026): no espaço de H1 a H5, as ativas do deus do legado aparecem
       junto com as do deus principal, com o texto inteiro. A regra continua a da Linhagem (motor.js): até 2 trocas,
       a herdada ocupa a vaga (nível, espaço e custo) da ativa do deus principal escolhida naquele espaço, que segue
       valendo para os pré-requisitos da árvore. Os dados ficam no mesmo lugar (lineage.compoundActiveReplacements). */
    const VAGAS_LEG = () => Number(S.D?.system?.lineage?.direct?.activeReplacementSlotsMax ?? 5) || 5;
    const MAX_LEG = () => Number(S.D?.system?.lineage?.direct?.activeReplacementsMax ?? 2) || 2;
    function linhasLeg(M) {
      const l = M.state.lineage || (M.state.lineage = {});
      const atual = Array.isArray(l.compoundActiveReplacements) ? l.compoundActiveReplacements : [];
      return Array.from({ length: MAX_LEG() }, (_, i) => {
        const r = atual[i] || {};
        const vazioIdx = r.primaryIndex === '' || r.primaryIndex == null || Number.isNaN(Number(r.primaryIndex));
        return { primaryIndex: vazioIdx ? '' : Number(r.primaryIndex), secondaryId: String(r.secondaryId || '') };
      });
    }
    // Posição da ativa do espaço h na lista do motor (só as escolhidas, em ordem de espaço; a troca vale nas cinco primeiras).
    function idxDoEspaco(M, h) {
      const base = M.baseAbilitySet(M.state.godId);
      const i = (base?.actives || []).findIndex(a => Number(a.slot) === Number(h) && !a.isExtra);
      return i >= 0 && i < VAGAS_LEG() ? i : -1;
    }
    function trocaDoEspaco(M, h) {
      const i = idxDoEspaco(M, h);
      if (i < 0) return null;
      const rows = linhasLeg(M), j = rows.findIndex(r => r.primaryIndex === i && r.secondaryId);
      return j < 0 ? null : { linha: j, id: rows[j].secondaryId };
    }
    /* Passivas do legado direto na aba Passivas: tocar numa de Victoria e depois na de Timor (já escolhida) que sai.
       Mesmo lugar dos dados da Linhagem (lineage.compoundPassiveReplacements, posição na lista de passivas do kit). */
    const MAX_LEG_P = () => Number(S.D?.system?.lineage?.direct?.passiveReplacementsMax ?? 3) || 3;
    function linhasLegP(M) {
      const l = M.state.lineage || (M.state.lineage = {});
      const atual = Array.isArray(l.compoundPassiveReplacements) ? l.compoundPassiveReplacements : [];
      return Array.from({ length: MAX_LEG_P() }, (_, i) => {
        const r = atual[i] || {};
        const v = r.primaryIndex === '' || r.primaryIndex == null || Number.isNaN(Number(r.primaryIndex));
        return { primaryIndex: v ? '' : Number(r.primaryIndex), secondaryId: String(r.secondaryId || '') };
      });
    }
    const idxPassiva = (M, id) => (M.baseAbilitySet(M.state.godId)?.passives || []).findIndex(a => a.id === id);
    function grupoLegadoP(M, k, arv) {
      const u = S.arvUi || {};
      const subId = M.state.lineage?.secondaryGodId, kl = kitDe(M, subId);
      if (!kl) return '';
      const nomeSub = kl.name || nomeDeus(subId);
      const rows = linhasLegP(M), usadas = rows.filter(r => r.secondaryId && r.primaryIndex !== '');
      const base = M.baseAbilitySet(M.state.godId)?.passives || [];
      const pend = u.legPendP || null;
      const ops = kl.abilities.filter(a => a.kind === 'passive' && !(FD()?.soDaProle?.(kl, a)));
      if (!ops.length) return '';
      const cards = ops.map(a => {
        const r = usadas.find(x => x.secondaryId === a.id);
        const on = !!r || pend === a.id;
        const motivo = !on && usadas.length >= MAX_LEG_P() ? `Limite de ${MAX_LEG_P()} passivas do legado usado: desfaça uma para trocar` : '';
        const sai = r ? base[r.primaryIndex] : null;
        const corpo = texto(a);
        return `<article class="fg-arvp-op fg-arvp-op--leg${on ? ' is-on' : ''}${motivo ? ' is-off' : ''}" style="${cor(kl, a.domain)}">
          <button class="fg-arvp-pick" type="button" data-a="arv-legado-p" data-id="${esc(a.id)}" aria-pressed="${on}"${motivo ? ' disabled' : ''}>
            <span class="fg-arvp-op-topo"><b class="fg-arvp-op-nome">${esc(a.name)}</b><span class="fg-arvp-marca" aria-hidden="true">${OK}</span></span>
            <small class="fg-arvp-op-meta"><i aria-hidden="true"></i><span class="fg-arvp-origem fg-arvp-origem--leg">Legado · ${esc(nomeSub)}</span> ${esc(nomeTrilha(kl, a.domain))}${a.minLevel ? ` · nível ${a.minLevel}+` : ''}</small>
            ${a.summary ? `<span class="fg-arvp-op-resumo">${esc(a.summary)}</span>` : ''}${regra(a)}
            ${sai ? `<small class="fg-arvp-leg"><i aria-hidden="true"></i>No lugar de <b>${esc(sai.name)}</b> (${esc(k.name)}) · toque para desfazer</small>` : ''}
            ${motivo ? `<small class="fg-arvp-motivo">${esc(motivo)}</small>` : ''}
          </button>
          ${corpo ? `<details class="fg-arvp-ler"><summary>Ler a habilidade</summary><div class="fg-arvp-ler-corpo">${corpo}</div></details>` : ''}
        </article>`;
      }).join('');
      const aviso = pend ? `<p class="fg-note fg-arvp-leg-pend"><b>${esc(kl.abilities.find(x => x.id === pend)?.name || '')}</b> (${esc(nomeSub)}) vai entrar. Agora toque acima numa passiva de ${esc(k.name)} já escolhida: é ela que sai. Toque de novo na de ${esc(nomeSub)} para cancelar.</p>` : '';
      return `<div class="fg-arvp-grupo fg-arvp-grupo--leg">
        <b class="fg-label"><span class="fg-arvp-origem fg-arvp-origem--leg">Legado · ${esc(nomeSub)}</span> passivas que podem entrar</b>
        <p class="fg-muted fg-arvp-leg-txt">No Legado Direto, até ${MAX_LEG_P()} passivas escolhidas de ${esc(k.name)} podem dar lugar a passivas de ${esc(nomeSub)}. Trocas feitas: ${usadas.length} de ${MAX_LEG_P()}.</p>
        ${aviso}
        <div class="fg-arvp-ops">${cards}</div>
      </div>`;
    }
    function grupoLegado(M, k, arv, h, nivel) {
      const u = S.arvUi || {};
      const subId = M.state.lineage?.secondaryGodId, kl = kitDe(M, subId);
      if (!kl || h > VAGAS_LEG()) return '';
      const nomeSub = kl.name || nomeDeus(subId);
      const nivelH = Number(casa(h)?.level || 0);
      const temPrincipal = !!arv.ativas?.[h];
      const atualTroca = trocaDoEspaco(M, h);
      const rows = linhasLeg(M);
      const usadas = rows.filter((r, j) => r.secondaryId && r.primaryIndex !== '' && (!atualTroca || j !== atualTroca.linha));
      const usadasIds = new Set(usadas.map(r => r.secondaryId));
      const cheio = usadas.length >= MAX_LEG();
      const pend = u.legPend && u.legPend.h === h ? u.legPend.id : null;
      const ops = kl.abilities.filter(a => a.kind !== 'passive' && a.slot && !(FD()?.soDaProle?.(kl, a)))
        .map(a => ({ a, nv: Number(casa(a.slot)?.level || 0) }))
        .filter(x => x.nv <= nivelH)
        .sort((x, y) => y.a.slot - x.a.slot || x.a.name.localeCompare(y.a.name));
      if (!ops.length) return '';
      const cards = ops.map(({ a }) => {
        const on = atualTroca?.id === a.id || pend === a.id;
        const motivo = !on && usadasIds.has(a.id) ? 'Já entrou em outro espaço'
          : !on && cheio ? `Limite de ${MAX_LEG()} trocas de ativas usado: desfaça uma para trocar aqui` : '';
        const corpo = texto(a);
        const req = a.prereq ? `<small class="fg-arvp-op-req">Em ${esc(nomeSub)}, pede ${esc(textoReq(kl, a.prereq))} (confere o mestre)</small>` : '';
        return `<article class="fg-arvp-op fg-arvp-op--leg${on ? ' is-on' : ''}${motivo ? ' is-off' : ''}" style="${cor(kl, a.domain)}">
          <button class="fg-arvp-pick" type="button" data-a="arv-legado" data-h="${h}" data-id="${esc(a.id)}" aria-pressed="${on}"${motivo ? ' disabled' : ''}>
            <span class="fg-arvp-op-topo"><b class="fg-arvp-op-nome">${esc(a.name)}</b><span class="fg-arvp-marca" aria-hidden="true">${OK}</span></span>
            <small class="fg-arvp-op-meta"><i aria-hidden="true"></i><span class="fg-arvp-origem fg-arvp-origem--leg">Legado · ${esc(nomeSub)}</span> ${esc([nomeTrilha(kl, a.domain), `H${a.slot} em ${nomeSub}`].join(' · '))}</small>
            ${a.summary ? `<span class="fg-arvp-op-resumo">${esc(a.summary)}</span>` : ''}${regra(a)}
            ${req}${motivo ? `<small class="fg-arvp-motivo">${esc(motivo)}</small>` : ''}
          </button>
          ${corpo ? `<details class="fg-arvp-ler"><summary>Ler a habilidade</summary><div class="fg-arvp-ler-corpo">${corpo}</div></details>` : ''}
        </article>`;
      }).join('');
      const principal = k.abilities.find(x => x.id === arv.ativas?.[h]);
      const herd = atualTroca ? kl.abilities.find(x => x.id === atualTroca.id) : null;
      const aviso = pend
        ? `<p class="fg-note fg-arvp-leg-pend"><b>${esc(kl.abilities.find(x => x.id === pend)?.name || '')}</b> (${esc(nomeSub)}) vai ocupar o H${h}. Agora escolha acima a ativa de ${esc(k.name)} que ela substitui neste espaço: é a que conta para os pré-requisitos da árvore.</p>`
        : herd && principal ? `<p class="fg-note fg-arvp-leg-pend">No baralho, o H${h} é <b>${esc(herd.name)}</b> (${esc(nomeSub)}), no lugar de <b>${esc(principal.name)}</b> (${esc(k.name)}). Toque nela de novo para voltar à de ${esc(k.name)}.</p>`
        : '';
      return `<div class="fg-arvp-grupo fg-arvp-grupo--leg">
        <b class="fg-label"><span class="fg-arvp-origem fg-arvp-origem--leg">Legado · ${esc(nomeSub)}</span> ativas que podem ocupar o H${h}</b>
        <p class="fg-muted fg-arvp-leg-txt">No Legado Direto, até ${MAX_LEG()} espaços do H1 ao H${VAGAS_LEG()} podem ficar com uma ativa de ${esc(nomeSub)}, do mesmo nível ou menor. Ela assume o nível e o custo deste espaço (${esc(casa(h)?.cost ?? '—')} de Energia).${temPrincipal ? '' : ` Escolha também a ativa de ${esc(k.name)} que ela substitui.`} Trocas feitas: ${usadas.length + (atualTroca ? 1 : 0)} de ${MAX_LEG()}.</p>
        ${aviso}
        <div class="fg-arvp-ops">${cards}</div>
      </div>`;
    }

    /* ---------------------------------------------------------------- regras */
    // O que o personagem já tem antes de escolher o espaço h: ativas dos espaços anteriores e as passivas.
    function antesDe(k, arv, h) {
      const porId = new Map(k.abilities.map(a => [a.id, a]));
      const ids = [];
      for (let i = 1; i <= 10; i++) if ((h == null || i < h) && arv.ativas?.[i]) ids.push(arv.ativas[i]);
      for (const p of arv.passivas || []) ids.push(p);
      const tem = new Set(ids.filter(id => porId.has(id)));
      const porTrilha = new Map();
      for (const id of tem) { const d = porId.get(id).domain; porTrilha.set(d, (porTrilha.get(d) || 0) + 1); }
      return { tem, porTrilha };
    }
    // Pré-requisito de outro deus (legado) fica a cargo do mestre: aqui conta como cumprido.
    function cumpre(g, ctx) {
      if (!g) return true;
      const r = g.items.map(x => x.items ? cumpre(x, ctx) : x.domain ? (ctx.porTrilha.get(x.domain) || 0) >= x.count : x.deity ? true : ctx.tem.has(x.ability));
      return g.op === 'E' ? r.every(Boolean) : r.some(Boolean);
    }
    function textoReq(k, g) {
      const porId = new Map(k.abilities.map(a => [a.id, a]));
      const item = x => {
        if (x.items) return '(' + textoReq(k, x) + ')';
        if (x.domain) return `${x.count} de ${nomeTrilha(k, x.domain)}`;
        if (x.deity) { const o = S.D?.kits?.deities?.find(d => d.id === x.deity); return `${o?.abilities.find(a => a.id === x.ability)?.name || x.ability} (${o?.name || x.deity})`; }
        return porId.get(x.ability)?.name || x.name || x.ability;
      };
      return g.items.map(item).join(g.op === 'E' ? ' e ' : ' ou ');
    }
    // Até o H4 vale pegar habilidade de marco anterior; do H5 em diante, só a do próprio marco.
    const RETRO_ATE = 4;
    const cabeNoEspaco = (slot, h) => !!slot && (h <= RETRO_ATE ? slot <= h : slot === h);
    // Motivo para a habilidade a não caber no espaço h (ou '' se cabe).
    // Carta repetível (repeatSlots no Core): pode estar num segundo espaço, desde que um dos dois seja um
    // espaço de repetição (O Último Aprendiz: no H3 e de novo no H4). Nunca mais de duas cópias.
    function repete(arv, a, h) {
      const rs = (a.repeatSlots || []).map(Number);
      if (!rs.length) return false;
      const em = Object.entries(arv.ativas || {}).filter(([x, id]) => id === a.id && Number(x) !== h).map(([x]) => Number(x));
      return em.length === 1 && (rs.includes(h) || rs.includes(em[0]));
    }
    function problema(k, arv, a, h, nivel) {
      if (a.kind !== 'passive' && h && a.slot && !cabeNoEspaco(a.slot, h)) {
        return a.slot > h ? `É do H${a.slot}: abre mais adiante` : `Do H${RETRO_ATE + 1} em diante, só vale habilidade do próprio marco (esta é do H${a.slot})`;
      }
      if (k.porLegado && FD()?.soDaProle?.(k, a)) return `Só a prole de ${k.name} monta ${nomeTrilha(k, a.domain)}; não vem por legado`;
      const ctx = antesDe(k, arv, a.kind === 'passive' ? null : h);
      ctx.tem.delete(a.id);
      if (a.prereq && !cumpre(a.prereq, ctx)) return 'Requer ' + textoReq(k, a.prereq);
      const todas = new Set([...Object.values(arv.ativas || {}), ...(arv.passivas || [])]);
      const ex = (a.incompatible || []).filter(id => todas.has(id));
      if (ex.length) return 'Não combina com ' + ex.map(id => k.abilities.find(x => x.id === id)?.name || id).join(', ');
      if (a.minLevel) {
        const ref = a.kind === 'passive' ? nivel : Number(casa(h)?.level || 0);
        if (ref < a.minLevel) return `A partir do nível ${a.minLevel}`;
      }
      return '';
    }
    function problemasDaArvore(M) {
      const ts = arvores(M), out = [];
      for (const T of ts) {
        const k = T.k, arv = escolhasDe(M.state, T), porId = new Map(k.abilities.map(a => [a.id, a]));
        const pre = ts.length > 1 ? `${k.name} · ` : '';
        for (let h = 1; h <= T.max; h++) {
          const id = arv.ativas?.[h], a = porId.get(id);
          if (id && !a) out.push(`${pre}H${h}: a habilidade escolhida não está mais no kit.`);
          else if (a) { const p = problema(k, arv, a, h, nivelDe(M)); if (p) out.push(`${pre}H${h} · ${a.name}: ${p}.`); }
        }
        if (T.comp) continue;
        for (const id of arv.passivas || []) {
          const a = porId.get(id);
          if (!a) out.push('Uma passiva escolhida não está mais no kit.');
          else { const p = problema(k, arv, a, null, nivelDe(M)); if (p) out.push(`${a.name}: ${p}.`); }
        }
        if ((arv.passivas || []).length > limiteP(k)) out.push(`Há mais passivas que o limite de ${k.name} (${limiteP(k)}).`);
      }
      return out;
    }

    /* ---------------------------------------------------------------- peças */
    function texto(a) {
      const faixas = S.D?.kits?.rules?.stakes || ['0–15', '16–29', '30+'];
      const out = [];
      if (a.mode === 'tres' && Array.isArray(a.stakes)) out.push(`<div class="fg-arvp-estacas">${a.stakes.map((t, i) => t ? `<div><b>${esc(faixas[i])}</b>${rico(t, 'span')}</div>` : '').join('')}</div>`);
      else if (a.effect) out.push(rico(a.effect, 'p'));
      if (a.overcharge) out.push(`<div class="fg-arvp-sobre"><b>Sobrecarga · +${esc(a.overcharge.cost)} de Energia</b><span>${esc(a.overcharge.effect || '')}${a.overcharge.condition ? ' Depois: ' + esc(a.overcharge.condition) : ''}</span></div>`);
      return out.join('');
    }
    // Linha de regra da carta (o efeito, ou a primeira estaca): quem escolhe vê o que a habilidade faz sem abrir
    // "Ler a habilidade", como já acontece no baralho.
    function regra(a) {
      const t = a.mode === 'tres' && Array.isArray(a.stakes) ? a.stakes.find(Boolean) : a.effect;
      return t ? `<span class="fg-arvp-op-regra">${esc(String(window.FichaTexto?.corrido?.(t) ?? t).replace(/\s*\n\s*/g, ' '))}</span>` : '';
    }
    function opcao(k, arv, a, o) {
      const ativa = a.kind !== 'passive';
      const on = ativa ? arv.ativas?.[o.h] === a.id : (arv.passivas || []).includes(a.id);
      const p = problema(k, arv, a, o.h, o.nivel);
      const cheio = !ativa && !on && (arv.passivas || []).length >= o.lim;
      const off = !on && (!!p || cheio);
      const meta = [nomeTrilha(k, a.domain), ativa ? `H${a.slot}` : a.minLevel ? `Nível ${a.minLevel}+` : 'Passiva', ativa ? `${custo(a, o.h)} En` : ''].filter(Boolean);
      const corpo = texto(a);
      const troca = on && !ativa ? o.trocas?.passivas.get(a.id) : null;
      return `<article class="fg-arvp-op${on ? ' is-on' : ''}${off ? ' is-off' : ''}${on && p ? ' is-erro' : ''}" style="${cor(k, a.domain)}">
        <button class="fg-arvp-pick" type="button" data-a="${ativa ? 'arv-ativa' : 'arv-passiva'}"${ativa ? ` data-h="${o.h}"` : ''} data-id="${esc(a.id)}" aria-pressed="${on}"${off ? ' disabled' : ''}>
          <span class="fg-arvp-op-topo"><b class="fg-arvp-op-nome">${esc(a.name)}</b><span class="fg-arvp-marca" aria-hidden="true">${OK}</span></span>
          <small class="fg-arvp-op-meta"><i aria-hidden="true"></i>${esc(meta.join(' · '))}</small>
          ${a.summary ? `<span class="fg-arvp-op-resumo">${esc(a.summary)}</span>` : ''}${regra(a)}
          ${p ? `<small class="fg-arvp-motivo">${esc(p)}</small>` : cheio ? `<small class="fg-arvp-motivo">Limite de ${o.lim} passivas atingido</small>` : ''}${notaTroca(troca)}
        </button>
        ${corpo ? `<details class="fg-arvp-ler"><summary>Ler a habilidade</summary><div class="fg-arvp-ler-corpo">${corpo}</div></details>` : ''}
      </article>`;
    }
    function pilulas(k, ids, u) {
      if (ids.length < 2) return '';
      return `<div class="fg-pills fg-arvp-trilhas" role="group" aria-label="Filtrar por trilha">
        <button class="fg-pill" type="button" data-a="arv-trilha" data-v="todas" aria-pressed="${u.trilha === 'todas'}">Todas</button>
        ${ids.map(id => `<button class="fg-pill" type="button" data-a="arv-trilha" data-v="${esc(id)}" aria-pressed="${u.trilha === id}" style="${cor(k, id)}"><i aria-hidden="true"></i>${esc(nomeTrilha(k, id))}</button>`).join('')}
      </div>`;
    }
    // Habilidade autoral (nível 50 ou 100): aparece no lugar dela, fixa. Tocar abre a carta; não há o que trocar.
    const autorais = (M, T, tipo) => (T.lado === 'principal' ? M.authoredAbilities?.() || [] : []).filter(a => a.type === tipo);
    const autoralHtml = (M, a) => `<button class="fg-arvp-casa fg-arvp-casa--autoral is-on" type="button" data-a="habilidade" data-key="${esc(M.abilityKey(a))}" style="--t:var(--fg-cd-ouro,#d9b45a)">
        <span class="fg-arvp-h"><b>${a.slot ? 'H' + a.slot : 'P'}</b><small>nv ${esc(a.level)}</small></span>
        <span class="fg-arvp-casa-txt"><b>${esc(a.name)}</b><small><i aria-hidden="true"></i>${['Autoral', a.slot ? `${a.cost} de Energia` : 'Passiva', 'fixa'].join(' · ')}</small></span>
        <span class="fg-arvp-seta" aria-hidden="true">${SETA}</span>
      </button>`;
    const trilhasDe = (k, lista) => k.domains.map(t => t.id).filter(id => lista.some(a => a.domain === id));

    function casaHtml(k, arv, h, u, nivel, troca) {
      const c = casa(h) || { level: '—', cost: '—' };
      const a = k.abilities.find(x => x.id === arv.ativas?.[h]);
      const futuro = Number(c.level) > nivel;
      const p = a ? problema(k, arv, a, h, nivel) : '';
      const sel = u.h === h;
      return `<button class="fg-arvp-casa${a ? ' is-on' : ''}${futuro ? ' is-futuro' : ''}${sel ? ' is-sel' : ''}${p ? ' is-erro' : ''}" type="button" data-a="arv-casa" data-h="${h}" aria-expanded="${sel}"${a ? ` style="${cor(k, a.domain)}"` : ''}>
        <span class="fg-arvp-h"><b>H${h}</b><small>nv ${esc(c.level)}</small></span>
        <span class="fg-arvp-casa-txt">${a
          ? `<b>${esc(a.name)}</b><small><i aria-hidden="true"></i>${esc(nomeTrilha(k, a.domain))} · ${custo(a, h)} de Energia</small>`
          : `<b class="fg-arvp-vazio">${futuro ? 'Ainda não liberado' : 'Escolher habilidade'}</b><small>${futuro ? `Abre no nível ${esc(c.level)} · dá para planejar` : `${esc(c.cost)} de Energia`}</small>`}${p ? `<small class="fg-arvp-motivo">${esc(p)}</small>` : ''}${a ? notaTroca(troca) : ''}</span>
        <span class="fg-arvp-seta" aria-hidden="true">${SETA}</span>
      </button>`;
    }
    function seletor(k, arv, h, u, nivel) {
      const c = casa(h) || { level: '—', cost: '—' };
      const outras = new Set(Object.entries(arv.ativas || {}).filter(([x, id]) => id && Number(x) !== h).map(([, id]) => id));
      const todas = k.abilities.filter(a => a.kind !== 'passive' && cabeNoEspaco(a.slot, h) && (!outras.has(a.id) || repete(arv, a, h)));
      const lista = todas.filter(a => u.trilha === 'todas' || a.domain === u.trilha);
      const grupos = [];
      for (let m = h; m >= 1; m--) {
        const g = lista.filter(a => a.slot === m);
        if (g.length) grupos.push(`<div class="fg-arvp-grupo"><b class="fg-label">Marco H${m}${m === h ? ' · deste espaço' : ''}</b><div class="fg-arvp-ops">${g.map(a => opcao(k, arv, a, { h, nivel })).join('')}</div></div>`);
      }
      const futuro = Number(c.level) > nivel;
      const M = S.M, T = M && atual(M);
      const leg = M && direto(M) && T?.lado === 'principal' ? grupoLegado(M, k, arv, h, nivel) : '';
      return `<div class="fg-arvp-esc" role="region" aria-label="Escolha do espaço H${h}">
        <div class="fg-arvp-esc-cab">
          <div><span class="fg-kicker">Espaço H${h} · nível ${esc(c.level)} · ${esc(c.cost)} de Energia</span>
          <h3 class="fg-arvp-esc-tit">${arv.ativas?.[h] ? 'Trocar a ativa do' : 'Escolha a ativa do'} H${h}</h3>
          <p class="fg-muted">${h <= RETRO_ATE ? `Vale uma habilidade do H${h} ou de um marco anterior, pelo custo deste espaço.` : `Vale só uma habilidade do H${h}: do H${RETRO_ATE + 1} em diante não dá para pegar de marcos anteriores.`}${futuro ? ` Este espaço abre no nível ${esc(c.level)}: a escolha fica planejada até lá.` : ''}</p></div>
          <button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="arv-casa" data-h="${h}" aria-label="Fechar a escolha do H${h}">${ICO.close}</button>
        </div>
        ${pilulas(k, trilhasDe(k, todas), u)}
        ${leg ? `<b class="fg-label fg-arvp-origem-tit"><span class="fg-arvp-origem">${esc(k.name)}</span> ativas do seu kit</b>` : ''}
        ${grupos.join('') || '<p class="fg-empty-line">Nenhuma habilidade desta trilha cabe neste espaço.</p>'}
        ${leg}
      </div>`;
    }

    /* ---------------------------------------------------------------- painel */
    function painel(c, opts = {}) {
      const { M, s } = c;
      const u = ui(M), ts = arvores(M), T = atual(M);
      if (!T) return '';
      const k = T.k, arv = escolhasDe(s, T), nivel = nivelDe(M), lib = liberadas(M, T), lim = limiteP(k);
      const porId = new Map(k.abilities.map(a => [a.id, a]));
      const nP = (arv.passivas || []).length, nA = nAtivas(arv);
      const erros = problemasDaArvore(M);
      const extras = T.comp ? [] : k.abilities.filter(a => a.kind !== 'passive' && !a.slot);
      const trocas = T.lado === 'principal' ? trocasDoLegado(M) : null;
      const sub = (direto(M) || T.comp) ? M.secondaryGod() : null;
      const aba = T.comp ? 'ativas' : u.aba;
      const faixa = lib > 1 ? `H1 a H${lib}` : 'H1';
      // Legado composto: quantas das 4 + 3 passivas já foram escolhidas na Linhagem, para esta árvore.
      const passDoKit = new Set(k.abilities.filter(a => a.kind === 'passive').map(a => a.id));
      const lp = T.comp ? { n: arv.passivas.filter(id => passDoKit.has(id)).length, de: T.lado === 'principal' ? 4 : 3 } : null;
      const marcos = Array.from({ length: T.max }, (_, i) => {
        const h = i + 1, a = porId.get(arv.ativas?.[h]);
        const p = a ? problema(k, arv, a, h, nivel) : '';
        return `<i class="${a ? 'is-on' : h <= lib ? 'is-lib' : ''}${p ? ' is-erro' : ''}"${a ? ` style="${cor(k, a.domain)}"` : ''}></i>`;
      }).join('');
      const doDuo = T.comp && sub ? ` No Legado composto, ${esc(s.name || 'o personagem')} monta duas árvores, a de ${esc(ts[0].k.name)} e a de ${esc(sub.name)}, só do H1 ao H5; as passivas (4 + 3) ficam na Linhagem.` : '';
      const boasVindas = opts.criacao
        ? `<p class="fg-muted fg-arvp-intro">No nível ${nivel}, ${lib > 1 ? `os espaços <b>H1 a H${lib}</b> estão liberados` : `só o <b>H1</b> está liberado`}; os outros abrem conforme ${esc(s.name || 'o personagem')} sobe de nível, e dá para deixá-los para depois.${T.comp ? doDuo : ` Escolha também as passivas, até ${lim}.`}${direto(M) && sub ? ` As trocas do legado de ${esc(sub.name)} vêm logo abaixo da árvore.` : ''}</p>`
        : vazia(M) ? `<div class="fg-note fg-arvp-boas"><b>O kit de ${esc(ts[0].k.name)} agora é uma árvore.</b> Monte o seu do zero: escolha uma ativa para cada espaço que o seu nível já liberou (${faixa})${T.comp ? '' : ` e as suas passivas, até ${lim}`}.${doDuo} As artes que você pôs nas cartas antigas continuam guardadas: ao abrir uma carta nova, dá para reaproveitar.</div>` : '';
      const lados = ts.length > 1 ? `<div class="fg-arvp-lados" role="group" aria-label="Qual árvore montar">${ts.map(t => {
        const n = nAtivas(escolhasDe(s, t));
        return `<button type="button" data-a="arv-lado" data-v="${t.lado}" aria-pressed="${t.lado === T.lado}"><small>${t.lado === 'principal' ? 'Primeira origem' : 'Segunda origem'}</small><b>${esc(t.k.name)}</b><span>${n}/${t.max}</span></button>`;
      }).join('')}</div>` : '';
      // Aviso das habilidades de legado (fora da criação, onde as trocas vêm embaixo da árvore).
      const legado = !sub || opts.criacao ? ''
        : T.comp ? `<div class="fg-arvp-legado"><p><b>Passivas do legado composto:</b> 4 de ${esc(ts[0].k.name)} e 3 de ${esc(sub.name)}, escolhidas na Linhagem${lp ? ` (${lp.n}/${lp.de} de ${esc(k.name)})` : ''}.</p><button class="fg-btn fg-btn--sm" type="button" data-a="abrir-legado">Abrir a Linhagem</button></div>`
        : `<div class="fg-arvp-legado"><p><b>Legado de ${esc(sub.name)}:</b> até 2 ativas do H1 ao H5 e 3 passivas desta árvore podem dar lugar a habilidades de ${esc(sub.name)}${trocas && (trocas.ativas.size || trocas.passivas.size) ? `. Trocadas agora: ${trocas.ativas.size + trocas.passivas.size}` : ''}.</p><button class="fg-btn fg-btn--sm" type="button" data-a="abrir-legado">Trocas do legado</button></div>`;

      let conteudo;
      if (aba === 'passivas') {
        const todas = k.abilities.filter(a => a.kind === 'passive');
        const lista = todas.filter(a => u.trilha === 'todas' || a.domain === u.trilha);
        const grupos = k.domains.map(t => {
          const g = lista.filter(a => a.domain === t.id);
          return g.length ? `<div class="fg-arvp-grupo"><b class="fg-label" style="${cor(k, t.id)}"><i aria-hidden="true"></i>${esc(t.label)}</b><div class="fg-arvp-ops">${g.map(a => opcao(k, arv, a, { h: null, nivel, lim, trocas })).join('')}</div></div>` : '';
        }).join('');
        conteudo = `<div class="fg-arvp-pas">
          <div class="fg-arvp-pas-cab"><p class="fg-muted">Toque para pôr ou tirar. ${nP >= lim ? `<b>Limite de ${lim} atingido:</b> tire uma para trocar.` : `Faltam ${lim - nP} de ${lim}.`} Algumas pedem outra habilidade antes ou só abrem num nível.</p>${pilulas(k, trilhasDe(k, todas), u)}</div>
          ${autorais(M, T, 'passive').map(a => autoralHtml(M, a)).join('')}
          ${direto(M) && T.lado === 'principal' ? `<b class="fg-label fg-arvp-origem-tit"><span class="fg-arvp-origem">${esc(k.name)}</span> passivas do seu kit</b>` : ''}
          ${grupos || '<p class="fg-empty-line">Nenhuma passiva nesta trilha.</p>'}
          ${direto(M) && T.lado === 'principal' ? grupoLegadoP(M, k, arv) : ''}
        </div>`;
      } else {
        const casas = [], minhas = autorais(M, T, 'active');
        for (let h = 1; h <= T.max; h++) {
          casas.push(casaHtml(k, arv, h, u, nivel, trocas?.ativas.get(h)));
          if (u.h === h) casas.push(seletor(k, arv, h, u, nivel));
          for (const a of minhas) if (Number(a.slot) === h) casas.push(autoralHtml(M, a));
        }
        if (extras.length) casas.push(`<div class="fg-arvp-extra"><span class="fg-label">Todo filho tem</span>${extras.map(a => `<b>${esc(a.name)}</b>`).join('')}</div>`);
        if (u.h == null) {
          const completo = proximo(M, 0) == null;
          casas.push(`<div class="fg-arvp-esc fg-arvp-esc--vazio"><span class="fg-kicker">Árvore de ${esc(k.name)}</span><h3 class="fg-arvp-esc-tit">${completo ? `Tudo escolhido até o H${lib}` : 'Escolha um espaço'}</h3><p class="fg-muted">${completo ? (lib < T.max ? 'Os próximos espaços abrem quando o personagem sobe de nível. Toque num espaço para planejar ou trocar.' : 'Toque num espaço para trocar a escolha.') : 'Toque num espaço para ver o que cabe nele.'}</p></div>`);
        }
        conteudo = `<div class="fg-arvp-grade" style="--arv-linhas:${T.max + minhas.length + (extras.length ? 1 : 0)}">${casas.join('')}</div>`;
      }

      const pas = T.comp
        ? `<div><dt>Passivas</dt><dd><b>${lp.n}</b>/${lp.de}<small>na Linhagem</small></dd></div>`
        : `<div><dt>Passivas</dt><dd><b>${nP}</b>/${lim}</dd></div>`;
      return `<section class="fg-arvp" aria-label="Árvore de Habilidades de ${esc(k.name)}">
        ${boasVindas}
        ${lados}
        <div class="fg-arvp-resumo">
          <div class="fg-arvp-marcos" aria-hidden="true" style="--arv-n:${T.max}">${marcos}</div>
          <dl class="fg-arvp-num"><div><dt>Ativas</dt><dd><b>${nA}</b>/${T.max}</dd></div><div><dt>Liberadas</dt><dd><b>${lib > 1 ? `H1–H${lib}` : 'H1'}</b>nível ${nivel}</dd></div>${pas}</dl>
        </div>
        ${erros.length ? `<div class="fg-arvp-erros" role="status"><b>Ajuste antes de jogar</b><ul>${erros.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
        ${legado}
        <div class="fg-arvp-abas">
          ${T.comp ? `<span class="fg-label">Ativas de ${esc(k.name)} · H1 a H5</span>` : `<div class="fg-pills" role="group" aria-label="Parte da árvore"><button class="fg-pill" type="button" data-a="arv-aba" data-v="ativas" aria-pressed="${aba !== 'passivas'}">Ativas <small>${nA}/10</small></button><button class="fg-pill" type="button" data-a="arv-aba" data-v="passivas" aria-pressed="${aba === 'passivas'}">Passivas <small>${nP}/${lim}</small></button></div>`}
          <button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="regra" data-p="deuses" data-anc="arvore-habilidades">Como funciona a árvore</button>
        </div>
        ${conteudo}
      </section>`;
    }

    /* ---------------------------------------------------------------- API para poderes.js e criacao.js */
    FG.arvore = {
      temKit: M => !!kitDe(M),
      vazia: M => vazia(M),
      // Criação: pronta quando cada árvore tem pelo menos o H1.
      pronta: M => { const ts = arvores(M); return !!ts.length && ts.every(T => !!escolhasDe(M.state, T).ativas?.[1]); },
      composto,
      direto,
      vista: M => ui(M).vista,
      problemas: problemasDaArvore,
      painel,
      alternador(c) {
        const { M, s } = c, u = ui(M), ts = arvores(M);
        const n = FG.todasHabilidades ? FG.todasHabilidades(M).length : 0;
        const erros = problemasDaArvore(M).length;
        const feitas = ts.reduce((t, T) => t + nAtivas(escolhasDe(s, T)), 0), total = ts.reduce((t, T) => t + T.max, 0);
        return `<div class="fg-arvp-vista" role="group" aria-label="Ver os poderes como">
          <button type="button" data-a="arv-vista" data-v="baralho" aria-pressed="${u.vista === 'baralho'}">Baralho <small>${n}</small></button>
          <button type="button" data-a="arv-vista" data-v="arvore" aria-pressed="${u.vista === 'arvore'}">${ts.length > 1 ? 'Árvores' : 'Árvore'} <small>${feitas}/${total}</small>${erros ? `<i class="fg-arvp-aviso" title="${erros} ${erros === 1 ? 'ponto para ajustar' : 'pontos para ajustar'}">${erros}</i>` : ''}</button>
        </div>`;
      },
      // Baralho: os espaços ainda vazios de cada árvore, para virarem cartas (tocar abre a escolha daquele espaço).
      // No Legado composto as passivas saem da Linhagem, então só a árvore normal tem vagas de passiva.
      vagas(M) {
        const out = [];
        for (const T of arvores(M)) {
          const arv = escolhasDe(M.state, T), lib = liberadas(M, T);
          const de = T.lado === 'legado' ? nomeDeus(T.godId) : '';
          const livres = T.comp ? 0 : limiteP(T.k) - (arv.passivas || []).length;
          if (livres > 0) out.push({ tipo: 'passiva', lado: T.lado, godId: T.godId, de, livres, lim: limiteP(T.k) });
          for (let h = 1; h <= T.max; h++) {
            if (arv.ativas?.[h]) continue;
            const c = casa(h) || {};
            out.push({ tipo: 'ativa', lado: T.lado, godId: T.godId, de, h, nivel: c.level, custo: c.cost, futuro: h > lib });
          }
        }
        return out;
      },
      // Gaveta da carta: botão para trocar a habilidade no espaço da árvore em que ela está.
      botaoTrocar(M, a) {
        if (!a || a.legacyFrom) return '';
        for (const T of arvores(M)) {
          const arv = escolhasDe(M.state, T);
          const orig = a.arvore?.origemId || a.id, esp = a.arvore?.espaco;
          const h = esp && arv.ativas?.[esp] === orig ? String(esp) : Object.keys(arv.ativas || {}).find(x => arv.ativas[x] === orig);
          if (h) return `<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="arv-vaga" data-lado="${T.lado}" data-h="${esc(h)}">Trocar habilidade</button>`;
          if (!T.comp && (arv.passivas || []).includes(a.id)) return `<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="arv-vaga" data-lado="${T.lado}">Trocar passiva</button>`;
        }
        return '';
      },
      // Baralho sem escolhas: convite para montar a árvore.
      convite(c) {
        const { M } = c, k = kitDe(M);
        if (!k || !vazia(M)) return '';
        return `<div class="fg-arvp-convite"><div><span class="fg-kicker">Sistema novo de habilidades</span><b>Seu baralho espera a árvore de ${esc(k.name)}.</b><p class="fg-muted">Escolha as ativas e as passivas na Árvore: cada uma vira uma carta aqui, com estacas e arte.</p></div><button class="fg-btn fg-btn--pri" type="button" data-a="arv-vista" data-v="arvore">Montar a árvore</button></div>`;
      },
      // Gaveta da carta: artes das cartas que saíram do kit, para reaproveitar.
      artesGuardadas(M, key) {
        const vis = M.state.abilityVisuals || {};
        const atuais = new Set((FG.todasHabilidades?.(M) || []).map(a => M.abilityKey(a)));
        const emUso = new Set([...atuais].map(x => vis[x]?.imageUrl).filter(Boolean));
        const vistas = new Set();
        const lista = Object.entries(vis).filter(([x, v]) => {
          if (!v?.imageUrl || atuais.has(x) || emUso.has(v.imageUrl) || vistas.has(v.imageUrl)) return false;
          vistas.add(v.imageUrl);
          return true;
        });
        if (!lista.length) return '';
        const antigo = S.D?.kitAntigo;
        const nome = x => {
          const id = x.split(':').slice(2).join(':');
          return [...(antigo?.passives || []), ...(antigo?.actives || [])].find(a => a.id === id)?.name || id.replace(/[-_]+/g, ' ');
        };
        return `<div class="fg-arvp-artes"><b class="fg-label">Artes das cartas antigas</b><p class="fg-muted">Ficaram guardadas quando o kit mudou. Toque numa para usar nesta carta.</p>
          <div class="fg-arvp-artes-grade">${lista.map(([x, v]) => `<button type="button" data-a="arte-guardada" data-key="${esc(key)}" data-de="${esc(x)}" title="Usar a arte de ${esc(nome(x))}"><img src="${FG.src(v.imageUrl)}" alt=""><span>${esc(nome(x))}</span></button>`).join('')}</div></div>`;
      }
    };

    /* ---------------------------------------------------------------- ações */
    function limparMao(M) {
      const set = M.effectiveAbilitySet();
      const chaves = new Set([...(set?.passives || []), ...(set?.actives || [])].map(a => M.abilityKey(a)));
      if (Array.isArray(M.state.abilityDeck)) M.state.abilityDeck = M.state.abilityDeck.filter(x => chaves.has(x));
    }
    // Leva o espaço aberto para perto do topo (na janela estreita a escolha abre embaixo dele), descontando o
    // painel de recursos, que fica preso no alto da ficha.
    function mostrarAberto() {
      requestAnimationFrame(() => {
        const corpo = FG.corpo?.();
        const el = corpo?.querySelector('.fg-arvp-casa.is-sel');
        if (!el) return;
        const caixa = corpo.getBoundingClientRect(), hud = corpo.querySelector('.fg-hud');
        const cima = caixa.top + (hud ? hud.offsetHeight : 0) + 10;
        const topo = el.getBoundingClientRect().top;
        if (topo < cima || topo > caixa.bottom - 180) corpo.scrollBy({ top: topo - cima, behavior: reduzido() ? 'auto' : 'smooth' });
      });
    }
    function aplicar() {
      FG.recriarMotor();
      const M = S.M;
      M.syncCurrentCaps();
      if (!S.criando) { limparMao(M); FG.salvar(); }
      FG.renderAgora();
    }
    acoes['arv-vista'] = el => { const u = ui(S.M); u.vista = el.dataset.v === 'arvore' ? 'arvore' : 'baralho'; u.doBaralho = false; FG.renderAgora(); };
    acoes['arv-aba'] = el => { const u = ui(S.M); u.aba = el.dataset.v === 'passivas' ? 'passivas' : 'ativas'; u.trilha = 'todas'; FG.renderAgora(); };
    acoes['arv-trilha'] = el => { ui(S.M).trilha = el.dataset.v || 'todas'; FG.renderAgora(); };
    acoes['arv-casa'] = el => {
      const u = ui(S.M), h = Number(el.dataset.h);
      u.h = u.h === h ? null : h;
      u.trilha = 'todas';
      FG.renderAgora();
      mostrarAberto();
    };
    // Carta vazia do baralho (ou "Trocar" na gaveta): abre a árvore já no espaço, ou na aba das passivas.
    acoes['arv-vaga'] = el => {
      const u = ui(S.M);
      u.vista = 'arvore'; u.trilha = 'todas';
      u.lado = el.dataset.lado === 'legado' ? 'legado' : 'principal';
      if (el.dataset.h) { u.aba = 'ativas'; u.h = Number(el.dataset.h); } else { u.aba = 'passivas'; u.h = null; }
      u.doBaralho = !!el.dataset.h;
      if (FG.S.drawer) FG.fecharGaveta?.();
      FG.renderAgora();
      mostrarAberto();
    };
    acoes['arv-lado'] = el => {
      const M = S.M, u = ui(M);
      u.lado = el.dataset.v === 'legado' ? 'legado' : 'principal';
      u.aba = 'ativas'; u.trilha = 'todas'; u.h = proximo(M, 0);
      FG.renderAgora();
    };
    acoes['arv-ativa'] = el => {
      const M = S.M, u = ui(M), T = atual(M);
      const h = Number(el.dataset.h), id = el.dataset.id;
      if (!T || !h || !id || h > T.max) return;
      const arv = minhaDe(M, T);
      arv.ativas = { ...(arv.ativas || {}) };
      const tirou = arv.ativas[h] === id;
      // Legado direto: a troca é guardada pela posição da ativa na lista do motor, que muda quando um espaço
      // anterior é esvaziado ou preenchido. Anota as trocas por espaço e regrava depois da mudança.
      const leg = direto(M) && T.lado === 'principal';
      const porEspaco = leg ? Array.from({ length: VAGAS_LEG() }, (_, i) => [i + 1, trocaDoEspaco(M, i + 1)]).filter(([, t]) => t) : [];
      if (tirou) delete arv.ativas[h]; else arv.ativas[h] = id;
      const pend = !tirou && u.legPend?.h === h ? u.legPend.id : null;
      // Escolheu: segue para o próximo espaço liberado que ainda está vazio (com troca pendente, fica no espaço).
      if (!tirou && !pend) { u.h = proximo(M, h, T); u.trilha = 'todas'; }
      // Veio de uma carta do baralho: escolheu, volta ao baralho com a carta nova no lugar.
      const volta = !tirou && !pend && u.doBaralho;
      if (volta) { u.vista = 'baralho'; u.doBaralho = false; }
      if (leg && (porEspaco.length || pend)) {
        u.legPend = null;
        FG.recriarMotor();
        const N = S.M, vazias = () => Array.from({ length: MAX_LEG() }, () => ({ primaryIndex: '', secondaryId: '' }));
        N.state.lineage.compoundActiveReplacements = vazias();
        // Espaço esvaziado perde a troca (a herdada não teria vaga); os outros seguem no mesmo espaço.
        for (const [hh, t] of porEspaco) if (!(tirou && hh === h)) gravarTroca(N, hh, t.id);
        if (pend) {
          if (gravarTroca(N, h, pend)) toast(`H${h}: a ativa do legado entra no lugar da que você escolheu.`);
          else toast(`Limite de ${MAX_LEG()} trocas de ativas: a do legado não entrou.`);
        }
        aplicar();
        if (!tirou && !volta) mostrarAberto();
        return;
      }
      aplicar();
      if (!tirou && !volta) mostrarAberto();
    };
    // Legado direto: uma ativa do deus do legado ocupa o espaço h (ou volta a ser a do deus principal).
    function gravarTroca(M, h, id) {
      const i = idxDoEspaco(M, h);
      if (i < 0) return false;
      const rows = linhasLeg(M);
      const atualT = trocaDoEspaco(M, h);
      let j = atualT ? atualT.linha : rows.findIndex(r => !r.secondaryId && (r.primaryIndex === '' || r.primaryIndex === i));
      if (j < 0) j = rows.findIndex(r => !r.secondaryId);
      if (j < 0) return false;
      rows[j] = { primaryIndex: i, secondaryId: id };
      M.state.lineage.compoundActiveReplacements = rows;
      return true;
    }
    acoes['arv-legado'] = el => {
      const M = S.M, u = ui(M), T = atual(M);
      const h = Number(el.dataset.h), id = el.dataset.id;
      if (!T || T.lado !== 'principal' || !direto(M) || !h || !id) return;
      const arv = minhaDe(M, T);
      const atualT = trocaDoEspaco(M, h);
      const nomeSub = kitDe(M, M.state.lineage.secondaryGodId)?.name || 'o legado';
      if (u.legPend?.h === h && u.legPend.id === id) { u.legPend = null; FG.renderAgora(); return; }
      if (atualT && atualT.id === id) {
        const rows = linhasLeg(M);
        rows[atualT.linha] = { primaryIndex: '', secondaryId: '' };
        M.state.lineage.compoundActiveReplacements = rows;
        toast(`O H${h} voltou a ser de ${T.k.name}.`);
        aplicar();
        return;
      }
      if (!arv.ativas?.[h]) {
        // Espaço ainda vazio: guarda a escolha e pede a ativa do deus principal que ela substitui.
        u.legPend = { h, id };
        FG.renderAgora();
        return;
      }
      if (!gravarTroca(M, h, id)) { toast(`Limite de ${MAX_LEG()} trocas de ativas: desfaça uma para trocar aqui.`); return; }
      toast(`H${h}: ${kitDe(M, M.state.lineage.secondaryGodId)?.abilities.find(a => a.id === id)?.name || 'a ativa'} (${nomeSub}) entra no lugar da de ${T.k.name}.`);
      u.h = h;
      aplicar();
    };
    acoes['arv-legado-p'] = el => {
      const M = S.M, u = ui(M), T = atual(M), id = el.dataset.id;
      if (!T || T.lado !== 'principal' || !direto(M) || !id) return;
      const rows = linhasLegP(M), j = rows.findIndex(r => r.secondaryId === id);
      if (j >= 0) { rows[j] = { primaryIndex: '', secondaryId: '' }; M.state.lineage.compoundPassiveReplacements = rows; u.legPendP = null; toast('A passiva voltou a ser do seu kit.'); aplicar(); return; }
      u.legPendP = u.legPendP === id ? null : id;
      FG.renderAgora();
    };
    acoes['arv-passiva'] = el => {
      const M = S.M, T = atual(M);
      if (!T || T.comp) return;
      const k = T.k, arv = minhaDe(M, T), set = new Set(arv.passivas || []), id = el.dataset.id;
      const u = ui(M);
      // Legado direto: com uma passiva do legado escolhida, tocar numa passiva já marcada do deus principal faz a troca.
      if (u.legPendP && direto(M) && T.lado === 'principal' && set.has(id)) {
        const i = idxPassiva(M, id);
        const rows = linhasLegP(M);
        let j = rows.findIndex(r => r.primaryIndex === i && r.secondaryId);
        if (j < 0) j = rows.findIndex(r => !r.secondaryId);
        if (i < 0 || j < 0) { toast(`Limite de ${MAX_LEG_P()} passivas do legado.`); return; }
        rows[j] = { primaryIndex: i, secondaryId: u.legPendP };
        M.state.lineage.compoundPassiveReplacements = rows;
        u.legPendP = null;
        toast('Troca feita: a passiva do legado entra no lugar desta.');
        aplicar();
        return;
      }
      // Tirar uma passiva trocada desfaz a troca dela.
      if (set.has(id) && direto(M) && T.lado === 'principal') {
        const i = idxPassiva(M, id), rows = linhasLegP(M), j = rows.findIndex(r => r.primaryIndex === i && r.secondaryId);
        if (j >= 0) { rows[j] = { primaryIndex: '', secondaryId: '' }; M.state.lineage.compoundPassiveReplacements = rows; }
      }
      if (set.has(id)) set.delete(id);
      else if (set.size < limiteP(k)) set.add(id);
      else { toast(`O limite de ${k.name} é ${limiteP(k)} passivas. Tire uma para trocar.`); return; }
      arv.passivas = [...set];
      aplicar();
    };
    acoes['arte-guardada'] = el => {
      const s = S.M.state, de = s.abilityVisuals?.[el.dataset.de];
      if (!de?.imageUrl) return;
      s.abilityVisuals[el.dataset.key] = { ...(s.abilityVisuals[el.dataset.key] || {}), imageUrl: de.imageUrl };
      FG.salvar(); FG.render();
      toast('Arte aplicada nesta carta.');
    };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
