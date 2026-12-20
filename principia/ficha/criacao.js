/* GUIA DA DUODÉCIMA · Ficha · criação de personagem (mesmas regras e funções da Ficha Oficial).
   20/12/2026: a criação começa sem deus marcado; os cartões mostram o acesso da prole (Teste de aplicação,
   VIP, Fechada); a Linhagem fica em destaque logo abaixo do deus escolhido; o talento inicial virou passo
   próprio, antes das perícias (Aumento de Atributo ou Resiliente em INT dão perícias a mais); as perícias
   que já vêm de outra fonte dizem de onde vêm. */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc, ICO, sinal } = FG;
    const acoes = FG.acoes;
    const S = FG.S;
    // "Habilidades" (árvore do kit novo) só aparece para prole de deus que já tem árvore.
    const TODOS = ['Origem', 'Divindade', 'Atributos', 'Talento', 'Perícias', 'Habilidades', 'Revisão'];
    const comArvore = c => !c.M.isMortal() && !!FG.arvore?.temKit?.(c.M);
    const passos = c => TODOS.filter(n => n !== 'Habilidades' || comArvore(c));
    const GRUPOS = ['Dii Regales', 'Dii Consentis', 'Dii Inferi', 'Alati', 'Ventis', 'Numina'];
    // Dii Regales é o grupo de exibição (Iuppiter, Juno, Netuno, Plutão, Proserpina, Summanus). O grupo do Core
    // continua valendo para a regra: só os Triunviros (Iuppiter, Netuno, Plutão, Summanus) não usam Legado.
    const REGALES = new Set(['iuppiter', 'juno', 'netuno', 'plutao', 'proserpina', 'summanus']);
    const grupoDe = g => (REGALES.has(g?.id) ? 'Dii Regales' : g?.group || '');

    // Acesso de cada prole, lido do Core (kits.json): livre, teste, vip ou fechado.
    const ACESSO = {
      teste: { rot: 'Teste de aplicação', txt: 'Prole de teste de aplicação: dá para montar a ficha, mas o personagem só entra em jogo depois de aprovado no teste. Fale com a Staff antes de começar.' },
      vip: { rot: 'VIP', txt: 'Prole VIP: o personagem só entra em jogo com o benefício VIP.' },
      fechado: { rot: 'Fechada', txt: 'Fechada para novos personagens. O kit continua aberto para consulta e para fichas de teste.' }
    };
    function acessoDe(D, id) {
      const k = window.FichaDados?.kitDoDeus?.(D, id);
      const tipo = k?.access || (/\b(?:fobetor|phobetor|icelus)\b/i.test(String(id)) ? 'fechado' : 'livre');
      if (!ACESSO[tipo]) return { tipo: 'livre' };
      return { tipo, rot: ACESSO[tipo].rot, txt: tipo === 'fechado' && k?.accessNote ? k.accessNote : ACESSO[tipo].txt };
    }
    const seloAcesso = (D, id) => { const a = acessoDe(D, id); return a.rot ? `<span class="fg-acesso fg-acesso--${a.tipo}">${esc(a.rot)}</span>` : ''; };

    // Prole Divina sem deus escolhido ainda: a criação começa assim, para ninguém virar filho de Iuppiter sem querer.
    const semDeus = c => !c.M.isMortal() && !c.M.godById(c.s.godId);
    // O talento da criação é o que tem criacao:true (só um).
    const talentoInicial = s => (s.talents || []).find(t => t.criacao) || null;
    const EXPERTISE = ['expertise1', 'expertise2'];
    // Campos do talento que faltam preencher. As expertises do Expert dependem das perícias, então podem
    // ficar para o passo Perícias (semExpertise = true no passo Talento).
    function faltaNoTalento(M, t, semExpertise) {
      const def = t && M.talentDef(t.talentId);
      if (!def) return ['talento'];
      return (def.params || []).filter(k => !(semExpertise && EXPERTISE.includes(k)) && !(t.params?.[k] || (k === 'attribute1' && t.params?.attribute)));
    }
    const talentoPronto = (M, s) => !faltaNoTalento(M, talentoInicial(s), false).length;
    const indiceDe = (c, nome) => passos(c).indexOf(nome);

    function passoOk(c, i) {
      const { M, s } = c;
      const nome = passos(c)[i];
      if (nome === 'Habilidades') return !!FG.arvore?.pronta?.(c.M);
      if (nome === 'Revisão') return podeConcluir(c);
      if (nome === 'Talento') return !faltaNoTalento(M, talentoInicial(s), true).length;
      if (nome === 'Origem') return !!String(s.name || '').trim();
      if (nome === 'Divindade') {
        if (M.isMortal()) return true;
        const tipo = s.lineage?.type || 'normal', sub = M.secondaryGod();
        return !!M.godById(s.godId) && (tipo === 'normal' || (!M.isTriumvir(s.godId) && !!sub && sub.id !== s.godId));
      }
      if (nome === 'Atributos') return Object.values(s.baseAttributes || {}).reduce((t, v) => t + (Number(v) || 0), 0) === M.creationPointLimit();
      if (nome === 'Perícias') {
        if (s.initialSkills.length !== M.initialSkillLimit()) return false;
        if (M.isMortal()) return !!s.originSkillChoice;
        return !M.god()?.skillChoice?.length || !!s.divineSkillChoice;
      }
      return M.canFinishCreation();
    }
    const podeConcluir = c => c.M.canFinishCreation() && !!String(c.s.name || '').trim() && !semDeus(c) && talentoPronto(c.M, c.s);

    function origem(c) {
      const { s, M } = c;
      return `<div class="fg-form">
        <label class="fg-field"><span>Nome do personagem</span><input data-a="campo" data-render data-path="name" value="${esc(s.name || '')}" maxlength="80" placeholder="Como Roma vai chamar você"></label>
        <label class="fg-field"><span>Jogador(a)</span><input data-a="campo" data-path="player" value="${esc(s.player || '')}" maxlength="60"></label>
      </div>
      <div class="fg-sec-head"><b class="fg-label">Origem</b></div>
      <div class="fg-gods" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">
        <button class="fg-god" type="button" data-a="cria-origem" data-v="divine" aria-pressed="${!M.isMortal()}"><b>Prole Divina</b><small>Filho, filha ou legado de um deus romano</small></button>
        <button class="fg-god" type="button" data-a="cria-origem" data-v="mortal" aria-pressed="${M.isMortal()}"><b>Mortal da Névoa</b><small>Sem kit divino; pode despertar para a Magia</small></button>
      </div>
      ${M.isMortal() ? '' : `<label class="fg-check" style="margin-top:8px"><input type="checkbox" data-a="cria-sucessor"${s.roma?.successorOfRebento ? ' checked' : ''}> Sucessor de Rebento (${Number(S.D.system?.rebentos?.successor?.startingAttributePoints ?? 9)} pontos iniciais e +${Number(S.D.system?.rebentos?.successor?.energyBaseBonus ?? 25)} de Energia máxima permanente)</label>`}`;
    }

    // Perícia que o deus dá (fixa ou à escolha), para o cartão do deus escolhido.
    function periciaDoDeus(g) {
      const fixas = g?.grantedSkills || [], escolha = g?.skillChoice || [];
      const partes = [];
      if (fixas.length) partes.push(fixas.map(x => esc(x)).join(', '));
      if (escolha.length) partes.push(`à escolha: ${escolha.map(x => esc(x)).join(' ou ')}`);
      return partes.join(' · ');
    }

    function linhagemBloco(c) {
      const { s, M } = c;
      const g = M.god();
      if (M.isTriumvir(s.godId)) return `<div class="fg-box fg-linhagem"><b class="fg-label">Linhagem</b><p class="fg-muted" style="margin:6px 0 0">${esc(g.name)} é um Triúnviro: o personagem é prole direta e usa o kit próprio. Triúnviros não entram na mistura por Legado.</p></div>`;
      const tipo = s.lineage?.type || 'normal';
      const sub = M.secondaryGod();
      const elegiveis = M.eligibleLegacyGods();
      const OPS = [
        ['normal', 'Prole de um deus', `Filho ou filha de ${g.name}, com o kit inteiro.`],
        ['direct', 'Legado direto', `Filho de ${g.name} com herança de outro deus: troca algumas habilidades.`],
        ['compound', 'Legado composto', 'Descendente de dois deuses: metade de cada kit, sem o ápice.']
      ];
      return `<div class="fg-box fg-linhagem">
          <div class="fg-sec-head" style="margin:0"><b class="fg-label">Linhagem</b></div>
          <p class="fg-muted" style="margin:6px 0 0;font-size:13px">Defina antes de seguir: a linhagem muda o kit, o HP e os bônus divinos. Na dúvida, fique em <b>Prole de um deus</b>.</p>
          <div class="fg-linhagem-ops">${OPS.map(([k, n, d]) => `<button class="fg-god" type="button" data-a="cria-linhagem" data-v="${k}" aria-pressed="${tipo === k}"><b>${n}</b><span class="fg-god-desc">${esc(d)}</span></button>`).join('')}</div>
          ${tipo !== 'normal' ? `<label class="fg-field" style="max-width:360px;margin-top:10px"><span>${tipo === 'direct' ? 'Deus do legado' : 'Segunda origem'}</span><select data-a="cria-legado">${elegiveis.map(x => `<option value="${esc(x.id)}"${sub?.id === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
          ${tipo !== 'normal' && sub && FG.linhagem ? `<div class="fg-box" style="margin-top:10px">${tipo !== 'direct' ? FG.linhagem.composto(c.M) : comArvore(c) ? `<p class="fg-muted" style="margin:0">As trocas do legado de ${esc(sub.name)} saem das habilidades da árvore: ficam no passo <b>Habilidades</b>, logo abaixo dela.</p>` : FG.linhagem.direto(c.M)}</div>` : ''}
        </div>`;
    }

    function divindade(c) {
      const { s, M, D } = c;
      if (M.isMortal()) return `<p class="fg-note">Mortais da Névoa não escolhem divindade. A perícia de origem fica no passo de perícias.</p>`;
      const vazio = semDeus(c);
      const g = vazio ? null : M.god();
      const grade = GRUPOS.map(gr => {
        const ds = D.gods.filter(x => grupoDe(x) === gr);
        if (!ds.length) return '';
        return `<div class="fg-sec-head" style="margin-top:8px"><b class="fg-label" style="color:var(--fg-accent)">${esc(gr)}</b></div><div class="fg-gods">${ds.map(x => `<button class="fg-god" type="button" data-a="cria-deus" data-id="${esc(x.id)}" aria-pressed="${s.godId === x.id}"><b>${esc(x.name)}</b>${seloAcesso(D, x.id)}<small>${esc(Object.entries(x.bonuses || {}).filter(([, v]) => v).map(([k, v]) => `${sinal(v)} ${k.toUpperCase()}`).join(' · '))}</small></button>`).join('')}</div>`;
      }).join('');
      const legenda = `<p class="fg-muted" style="font-size:12.5px;margin:14px 0 0">Sem selo, a prole é livre. <span class="fg-acesso fg-acesso--teste">Teste de aplicação</span> pede aprovação num teste; <span class="fg-acesso fg-acesso--vip">VIP</span> pede o benefício VIP. As duas podem ser montadas como ficha de teste.</p>`;
      if (vazio) {
        return `<div class="fg-box"><span class="fg-kicker">Divindade</span><div class="fg-anton" style="font-size:30px;text-transform:uppercase;margin-top:6px">Escolha o seu deus</div><p class="fg-muted" style="margin:6px 0 0">Toque num cartão abaixo. Depois de escolher, a linhagem aparece aqui em cima.</p></div>
          ${legenda}${grade}`;
      }
      const acesso = acessoDe(D, g.id);
      const pericia = periciaDoDeus(g);
      return `<div class="fg-box" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><span class="fg-kicker">${esc(grupoDe(g))}</span><div class="fg-anton" style="font-size:34px;text-transform:uppercase">${esc(g?.name || '')}</div>${seloAcesso(D, g.id)}<small class="fg-muted" style="display:block;margin-top:4px">Conjuração: ${esc((g?.casting || '').toUpperCase())} · HP ${g?.hpBase} + CON · por 10 níveis: +${g?.hpPerDecade} + CON${pericia ? ` · Perícia: ${pericia}` : ''}</small></div><div><span class="fg-label">Bônus divinos</span><div style="font:700 15px Inter;margin-top:6px">${esc(Object.entries(g?.bonuses || {}).filter(([, v]) => v).map(([k, v]) => `${sinal(v)} ${k.toUpperCase()}`).join(' · ') || '—')}</div></div></div>
        ${acesso.txt ? `<p class="fg-note${acesso.tipo === 'fechado' ? ' fg-note--warn' : ''}" style="margin-top:10px">${esc(acesso.txt)}</p>` : ''}
        ${linhagemBloco(c)}
        <div class="fg-sec-head" style="margin-top:18px"><b class="fg-label">Trocar de deus</b></div>
        ${legenda}${grade}`;
    }

    function atributos(c) {
      const { M, s } = c;
      const lim = M.creationPointLimit();
      const gastos = Object.values(s.baseAttributes || {}).reduce((t, v) => t + (Number(v) || 0), 0);
      return `<div class="fg-sec-head"><b class="fg-label">${lim} pontos de atributo</b><span class="fg-chip ${gastos === lim ? '' : 'fg-chip--red'}" style="${gastos === lim ? 'color:var(--fg-ok);background:transparent;border-color:var(--fg-ok)' : ''}">${lim - gastos} restante(s)</span></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px">${FG.attrsLista.map(([k, ab, n]) => `<div class="fg-attr" style="align-items:center;text-align:center"><span>${ab} · ${esc(n)}</span><b>${M.structuralAttr(k)}</b><small>base ${s.baseAttributes?.[k] || 0} · divino ${sinal(M.god()?.bonuses?.[k] || 0)}${M.talentAttributeBonus(k) ? ` · talento ${sinal(M.talentAttributeBonus(k))}` : ''}</small><div class="fg-stepper" style="margin-top:6px"><button type="button" data-a="cria-attr" data-k="${k}" data-d="-1" aria-label="Menos ${ab}">−</button><b>${s.baseAttributes?.[k] || 0}</b><button type="button" data-a="cria-attr" data-k="${k}" data-d="1" aria-label="Mais ${ab}">+</button></div></div>`).join('')}</div>
        <p class="fg-muted" style="font-size:12.5px">O limite normal é 5, somando criação, progressão, talentos comuns e bônus divinos. Só efeitos que digam explicitamente ultrapassar o limite levam acima de 5.</p>`;
    }

    function talento(c) {
      const { M, s, D } = c;
      const t = talentoInicial(s);
      const def = t && M.talentDef(t.talentId);
      const lista = D.talents.filter(x => Number(x.minLevel || 1) <= 1);
      const escolhido = def ? `<div class="fg-box fg-linhagem" style="margin-top:0">
          <span class="fg-kicker">Talento escolhido</span>
          <div class="fg-anton" style="font-size:28px;text-transform:uppercase;margin-top:6px">${esc(def.name)}</div>
          <p class="fg-muted" style="margin:6px 0 0;font-size:13px">${esc(def.description || '')}</p>
          ${FG.parametrosTalento ? FG.parametrosTalento(c, t, def) : ''}
          ${(def.params || []).some(k => EXPERTISE.includes(k)) ? '<p class="fg-muted" style="margin:8px 0 0;font-size:12.5px">As expertises só aceitam perícias que você já tem: elas voltam a aparecer no fim do passo Perícias.</p>' : ''}
        </div>` : '';
      return `<p class="fg-note" style="margin-top:0">Todo personagem começa com um talento. Se ele aumentar a Inteligência (Aumento de Atributo ou Resiliente em INT), você ganha perícias a mais no próximo passo.</p>
        ${escolhido}
        <div class="fg-sec-head" style="margin-top:14px"><b class="fg-label">${def ? 'Trocar de talento' : 'Talentos do nível 1'}</b><span class="fg-label">${lista.length}</span></div>
        <div class="fg-gods fg-talentos">${lista.map(x => `<button class="fg-god" type="button" data-a="cria-talento" data-id="${esc(x.id)}" aria-pressed="${t?.talentId === x.id}"><b>${esc(x.name)}</b><span class="fg-god-desc">${esc(x.description || '')}</span></button>`).join('')}</div>`;
    }

    function pericias(c) {
      const { M, s, D } = c;
      const lim = M.initialSkillLimit();
      // Se o talento que dava INT saiu, sobram perícias marcadas: corta as últimas.
      if (s.initialSkills.length > lim) s.initialSkills = s.initialSkills.slice(0, lim);
      const g = M.isMortal() ? null : M.god();
      const doTalento = new Set(M.talentGrantedSkills());
      // De onde vem uma perícia que não sai das escolhas por Inteligência.
      const fonte = nome => {
        if (M.isMortal()) return s.originSkillChoice === nome ? 'Perícia de origem' : '';
        if ((g?.grantedSkills || []).includes(nome)) return `Concedida por ${g.name}`;
        if (s.divineSkillChoice === nome) return `Escolha divina de ${g.name}`;
        if (doTalento.has(nome)) return 'Vem do talento';
        return '';
      };
      const escolhaDivina = g?.skillChoice?.length ? `<label class="fg-field" style="max-width:360px"><span>Escolha divina de ${esc(g.name)} (não gasta escolhas por Inteligência)</span><select data-a="campo" data-render data-path="divineSkillChoice"><option value="">Selecione…</option>${g.skillChoice.map(k => `<option${s.divineSkillChoice === k ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></label>` : '';
      const origemMortal = M.isMortal() ? `<label class="fg-field" style="max-width:360px"><span>Perícia de origem</span><select data-a="campo" data-render data-path="originSkillChoice"><option value="">Selecione…</option>${D.skills.map(k => `<option${s.originSkillChoice === k.name ? ' selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>` : '';
      const bonusTal = lim - 2 - (s.baseAttributes?.int || 0);
      const t = talentoInicial(s), def = t && M.talentDef(t.talentId);
      const expertise = def && (def.params || []).some(k => EXPERTISE.includes(k)) && FG.parametrosTalento
        ? `<div class="fg-box fg-linhagem" style="margin-top:16px"><b class="fg-label">Expertises do talento ${esc(def.name)}</b><p class="fg-muted" style="margin:6px 0 0;font-size:12.5px">Escolha entre as perícias que você já tem.</p>${FG.parametrosTalento(c, t, def)}</div>` : '';
      return `${escolhaDivina}${origemMortal}
        <div class="fg-sec-head" style="margin-top:8px"><b class="fg-label">Escolhas por Inteligência (2 + INT inicial${bonusTal > 0 ? ` + ${bonusTal} do talento` : ''})</b><span class="fg-label">${s.initialSkills.length}/${lim}</span></div>
        <div class="fg-skillpick">${D.skills.map(k => {
          const on = s.initialSkills.includes(k.name);
          const de = on ? '' : fonte(k.name);
          const pode = M.canUseInitialSkill(k.name) && !(doTalento.has(k.name) && !on);
          const off = (!on && s.initialSkills.length >= lim) || !pode;
          return `<label class="${off ? 'is-off' : ''}${de ? ' tem-fonte' : ''}"><input type="checkbox" data-a="cria-pericia" data-nome="${esc(k.name)}"${on || de ? ' checked' : ''}${off ? ' disabled' : ''}>${esc(k.name)} <small class="fg-muted">· ${esc((k.attr || '').toUpperCase())}</small>${de ? `<em class="fg-skillpick-fonte">${esc(de)}</em>` : ''}</label>`;
        }).join('')}</div>
        ${expertise}`;
    }

    function habilidades(c) {
      const arvore = FG.arvore?.painel?.(c, { criacao: true });
      if (!arvore) return '<p class="fg-note">Este deus ainda não tem árvore no sistema novo.</p>';
      // Legado direto: as trocas saem do que foi escolhido na árvore, então vêm logo depois dela.
      const sub = FG.arvore.direto(c.M) ? c.M.secondaryGod() : null;
      return sub && FG.linhagem ? `${arvore}<div class="fg-sec-head" style="margin-top:22px"><b class="fg-label">Trocas do legado de ${esc(sub.name)}</b></div><div class="fg-box">${FG.linhagem.direto(c.M)}</div>` : arvore;
    }

    function revisao(c) {
      const { M, s } = c;
      const ok = podeConcluir(c);
      const issues = M.validationIssues().filter(x => x.level === 'error' || !M.canFinishCreation());
      const t = talentoInicial(s), def = t && M.talentDef(t.talentId);
      const avisos = [];
      if (semDeus(c)) avisos.push('Falta escolher a divindade.');
      if (!def) avisos.push('Falta escolher o talento inicial.');
      else if (!talentoPronto(M, s)) avisos.push(`Falta completar as escolhas do talento ${def.name}.`);
      return `<div class="fg-box" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px">
          <div><span class="fg-label">Nome</span><div class="fg-anton" style="font-size:26px;text-transform:uppercase">${esc(s.name || '—')}</div></div>
          <div><span class="fg-label">Origem</span><div style="font-weight:700">${esc(M.isMortal() ? 'Mortal da Névoa' : semDeus(c) ? '—' : M.god()?.name || '')}</div></div>
          <div><span class="fg-label">Talento</span><div style="font-weight:700">${esc(def?.name || '—')}</div></div>
          <div><span class="fg-label">Vida</span><div class="fg-anton" style="font-size:26px">${M.hpMax()}</div></div>
          <div><span class="fg-label">Energia</span><div class="fg-anton" style="font-size:26px">${M.energyMax()}</div></div>
          <div><span class="fg-label">Defesa</span><div class="fg-anton" style="font-size:26px">${sinal(M.defenseBonus())}</div></div>
        </div>
        <div class="fg-attrs" style="grid-template-columns:repeat(6,minmax(0,1fr))">${FG.attrsLista.map(([k, ab]) => `<div class="fg-attr"><span>${ab}</span><b style="font-size:34px">${M.effectiveAttr(k)}</b></div>`).join('')}</div>
        ${avisos.map(x => `<p class="fg-note fg-note--warn">${esc(x)}</p>`).join('')}
        ${issues.map(x => `<p class="fg-note${x.level === 'error' ? ' fg-note--warn' : ''}">${esc(x.text)}</p>`).join('')}
        ${ok ? '<p class="fg-note">Tudo pronto. Ao concluir, a ficha é salva neste aparelho e abre na Visão geral' + (window.FichaGuia?.nuvem?.ativa?.() ? '; depois, toque em <b>Salvar na conta</b> para levar a ficha para a sua conta.' : '.') + '</p>' : avisos.length ? '' : '<p class="fg-note fg-note--warn">Ainda falta algo nos passos marcados sem ✓.</p>'}`;
    }

    FG.abas.criacao = {
      render(c) {
        const cr = S.criando || (S.criando = { passo: 0 });
        const PASSOS = passos(c);
        const POR_NOME = { Origem: origem, Divindade: divindade, Atributos: atributos, Talento: talento, 'Perícias': pericias, Habilidades: habilidades, 'Revisão': revisao };
        if (cr.passo > PASSOS.length - 1) cr.passo = PASSOS.length - 1;
        // Sem deus escolhido, os passos depois de Divindade ficam travados.
        const iDiv = PASSOS.indexOf('Divindade');
        const travado = semDeus(c);
        if (travado && cr.passo > iDiv) cr.passo = iDiv;
        const conteudos = PASSOS.map(n => POR_NOME[n]);
        const ultimo = cr.passo === PASSOS.length - 1;
        const proxBloq = travado && cr.passo === iDiv;
        return `<div class="fg-create">
          <div class="fg-sec-head"><div style="display:flex;flex-direction:column;gap:8px"><span class="fg-kicker">Nova ficha</span><h2 class="fg-h fg-h--big">Criação</h2></div><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="cria-cancelar">Cancelar</button></div>
          <nav class="fg-steps" aria-label="Passos da criação">${PASSOS.map((n, i) => `<button class="fg-step${passoOk(c, i) ? ' is-done' : ''}" type="button" data-a="cria-passo" data-i="${i}"${cr.passo === i ? ' aria-current="step"' : ''}${travado && i > iDiv ? ' disabled' : ''}><b>${passoOk(c, i) && cr.passo !== i ? '✓' : i + 1}</b>${n}</button>`).join('')}</nav>
          <div class="fg-sec" style="animation:fg-rise .4s both">${conteudos[cr.passo](c)}</div>
          <div class="fg-actions" style="justify-content:space-between">
            <button class="fg-btn" type="button" data-a="cria-passo" data-i="${Math.max(0, cr.passo - 1)}"${cr.passo === 0 ? ' disabled' : ''}>Voltar</button>
            ${ultimo ? `<button class="fg-btn fg-btn--pri" type="button" data-a="cria-concluir"${podeConcluir(c) ? '' : ' disabled'}>Concluir criação</button>` : `<button class="fg-btn fg-btn--pri" type="button" data-a="cria-passo" data-i="${cr.passo + 1}"${proxBloq ? ' disabled title="Escolha um deus primeiro"' : ''}>Próximo</button>`}
          </div>
        </div>`;
      }
    };

    const M = () => S.M;
    const redesenhar = () => FG.renderAgora();
    const subir = () => { (FG.corpo ? FG.corpo() : document.getElementById('osFichaBody')).scrollTop = 0; };
    acoes['cria-passo'] = el => { S.criando.passo = Number(el.dataset.i); redesenhar(); subir(); };
    acoes['cria-origem'] = el => { const s = M().state; s.originType = el.dataset.v === 'mortal' ? 'mortal' : 'divine'; if (s.originType === 'mortal') s.lineage = M().defaultLineage(); M().syncCurrentCaps(); redesenhar(); };
    acoes['cria-sucessor'] = el => { const s = M().state; s.roma = s.roma || {}; s.roma.successorOfRebento = el.checked; const lim = M().creationPointLimit(); let tot = Object.values(s.baseAttributes).reduce((t, v) => t + (Number(v) || 0), 0); for (const k of ['car', 'fe', 'int', 'con', 'des', 'for']) { while (tot > lim && s.baseAttributes[k] > 0) { s.baseAttributes[k]--; tot--; } } M().syncCurrentCaps(); redesenhar(); };
    acoes['cria-deus'] = el => {
      const s = M().state;
      const antes = s.godId;
      s.godId = el.dataset.id;
      s.divineSkillChoice = '';
      // Trocou de deus: as escolhas da árvore eram do outro kit.
      if (s.arvore && s.arvore.deus !== s.godId) delete s.arvore;
      if (s.arvoreLegado) delete s.arvoreLegado;
      const tipo = s.lineage?.type || 'normal';
      if (M().isTriumvir(s.godId)) M().resetLineage('normal');
      else if (tipo !== 'normal') { M().resetLineage(tipo); }
      FG.recriarMotor(); M().syncCurrentCaps(); redesenhar();
      // Volta ao topo para mostrar o deus escolhido e a Linhagem logo abaixo dele.
      if (antes !== s.godId) subir();
    };
    acoes['cria-linhagem'] = el => { M().resetLineage(el.dataset.v); FG.recriarMotor(); M().syncCurrentCaps(); redesenhar(); };
    acoes['cria-legado'] = el => {
      const s = M().state, tipo = s.lineage.type;
      s.lineage = { ...M().defaultLineage(), type: tipo, secondaryGodId: el.value };
      if (tipo === 'direct') s.lineage.structureGodId = s.godId;
      if (tipo === 'compound') M().initializeDirectSelections();
      FG.recriarMotor(); M().syncCurrentCaps(); redesenhar();
    };
    acoes['cria-attr'] = el => M().changeBase(el.dataset.k, Number(el.dataset.d));
    acoes['cria-talento'] = el => {
      const m = M(), s = m.state, def = m.talentDef(el.dataset.id);
      if (!def) return;
      const atual = talentoInicial(s);
      s.talents = (s.talents || []).filter(t => !t.criacao);
      // Tocar de novo no mesmo talento desmarca.
      if (atual?.talentId !== def.id) s.talents.push({ id: FG.uid('talent'), talentId: def.id, extra: false, params: {}, notes: '', criacao: true });
      const lim = m.initialSkillLimit();
      if (s.initialSkills.length > lim) s.initialSkills = s.initialSkills.slice(0, lim);
      m.syncCurrentCaps(); redesenhar();
    };
    acoes['cria-pericia'] = el => M().toggleInitialSkill(el.dataset.nome, el.checked);
    acoes['cria-cancelar'] = async () => {
      const ok = await FG.confirmar('Cancelar a criação?', 'O que foi preenchido nesta criação se perde.', 'Cancelar criação', true);
      if (!ok) return;
      S.criando = null; S.M = null;
      // A primeira ficha que não está aberta em outra janela.
      const id = (FG.listaVisivel ? FG.listaVisivel() : FG.S.lista).find(r => !FG.janelaDe?.(r.id))?.id;
      if (id) await FG.abrir(id, true);
      FG.renderAgora();
    };
    acoes['cria-concluir'] = async () => {
      const m = M();
      if (!podeConcluir({ M: m, s: m.state })) return;
      m.finishCreation();
      if (S.rec && !S.criando?.nova) {
        await FG.salvarAgora();
        S.criando = null; S.aba = 'geral';
        FG.renderAgora();
        window.PRINCIPIA.api.toast(`${S.rec.nome} pronto.`);
        return;
      }
      const rec = await FG.adicionarFicha(JSON.parse(JSON.stringify(m.state)), 'criacao');
      S.criando = null;
      S.aba = 'geral';
      FG.renderAgora();
      window.PRINCIPIA.api.toast(`${rec.nome} criado. ${window.FichaGuia?.nuvem?.ativa?.() ? 'Toque em Salvar na conta para levar a ficha para a sua conta.' : 'A ficha fica salva neste aparelho.'}`);
    };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
