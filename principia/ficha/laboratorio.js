/* GUIA DA DUODÉCIMA · Ficha · Ficha de teste (só Donos).
   - "Criar cópia de teste" (menu ⋯) copia a ficha aberta e liga nela os bônus por origem (bonus.js). A original
     não muda, e nenhuma outra ficha usa esses bônus.
   - A cópia fica só neste aparelho: não vai para a conta, a Tabula Famae nem a Mesa (ver nuvem.js).
   - Cada rolagem pode ser marcada como "Bateu" ou "Não bateu"; o relatório junta tudo num texto para copiar.
   Dados na própria ficha: state.laboratorio = { origem, em, obs, testes: [...] }. */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia, B = window.FichaBonus;
    if (!FG || !B || FG.labAviso) return;
    const { esc, sinal } = FG;
    const acoes = FG.acoes;
    const toast = t => window.PRINCIPIA?.api?.toast?.(t);
    const ehDono = () => !!window.PRINCIPIA?.online?.ehDono?.();
    const lab = () => FG.S.M?.state?.laboratorio || null;
    const testes = () => { const l = lab(); if (!l) return []; l.testes = Array.isArray(l.testes) ? l.testes : []; return l.testes; };
    const LIMITE = 200;

    /* ------------------------------------------------------------ criar a cópia */
    FG.labMenu = () => (ehDono() ? `${FG.S.M && !lab() ? '<button class="fg-btn" type="button" role="menuitem" data-a="lab-criar">Criar cópia de teste</button>' : ''}<button class="fg-btn" type="button" role="menuitem" data-a="lab-prontas">Fichas prontas de teste</button>` : '');

    /* ------------------------------------------------------------ fichas prontas: dos deuses já cadastrado em bonus.js.
       Vêm com todas as passivas que mexem em número (mais do que a regra deixa escolher), para testar tudo de uma vez. */
    const PRONTAS = [
      { god: 'iuppiter', nome: 'Júpiter', diz: 'Raiva do Trovão, bônus de dia e dano elétrico.', attr: 'for', at: { for: 3, des: 2, con: 1, int: 0, fe: 3, car: 1 }, ativas: { 8: 'r-victor', 10: 'r-rei-dos-deuses' }, passivas: ['v-senhor-dia', 'r-aguia-de-ouro', 'r-raio-nas-maos', 'raiva-trovao', 'v-dominio-ceus', 'ira-ceus', 'soberania', 'v-olhar-destino', 'forca-inquebravel'] },
      { god: 'juventas', nome: 'Juventas', diz: 'Resistências, bônus para aliados e curas com Curandeiro.', attr: 'des', at: { for: 1, des: 3, con: 2, int: 0, fe: 3, car: 1 }, ativas: { 1: 'v-cura-maos', 5: 'r-maos-que-restauram', 7: 'v-calice-deuses', 10: 'v-renovar-vida' }, talentos: ['curandeiro'], passivas: ['v-vigor-radiante', 'corpo-intocado', 'r-lugar-que-nao-se-cede', 'realeza-harmoniosa', 'v-aura-protecao', 'r-toga-viril'] },
      { god: 'fobetor', nome: 'Fobetor', diz: 'Desesperança: ganhar e gastar pontos.', attr: 'car', at: { for: 0, des: 3, con: 1, int: 1, fe: 2, car: 3 }, passivas: ['desesperanca-crescente', 'r-noite-amiga', 'v-olhos-pesadelo', 'leveza-diabolica', 'patrono-desespero'] },
      { god: 'timor', nome: 'Timor', diz: 'Pavor: um gasto arma +1d4 no próximo acerto.', attr: 'for', at: { for: 3, des: 2, con: 1, int: 0, fe: 1, car: 3 }, passivas: ['v-pavor', 'r-corpo-calejado', 'r-golpe-de-carniceiro', 'r-presenca-ameacadora', 'r-faro-da-presa', 'v-instinto-sobrevivencia', 'r-sombra-no-corredor', 'v-senhor-medos', 'v-imunidade-terror'] },
      { god: 'letum', nome: 'Letum', diz: 'Ruína: cada marca soma dano, e as cinco dobram o golpe.', attr: 'for', maos: '2', at: { for: 3, des: 1, con: 3, int: 0, fe: 2, car: 1 }, passivas: ['acumulo-ruina', 'r-maos-de-ferro', 'v-instinto-execucao', 'v-olhos-carrasco', 'v-corpo-endurecido', 'r-sem-dor', 'r-rastro-de-ruina', 'persistencia-brutal'] },
      { god: 'letum', nome: 'Letum, legado de Timor', diz: 'Trocas de legado: Ruína e Pavor na mesma ficha.', attr: 'for', at: { for: 3, des: 1, con: 3, int: 0, fe: 2, car: 1 }, passivas: ['acumulo-ruina', 'r-maos-de-ferro', 'v-instinto-execucao'], lineage: { type: 'direct', namingVersion: 2, secondaryGodId: 'timor', compoundPassiveReplacements: [{ primaryIndex: 1, secondaryId: 'v-instinto-sobrevivencia' }, { primaryIndex: 2, secondaryId: 'v-pavor' }] } }
    ];
    FG.labProntas = PRONTAS;
    FG.gavetas.labProntas = () => (ehDono() ? `<div class="fg-drawer-body">
        <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Só Donos</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${FG.ICO.close}</button></div>
        <h3>Fichas prontas de teste</h3>
        <p class="fg-muted">Nível 81, com Duelista, uma arma e heranças de exemplo. Elas têm mais passivas do que a regra permite, para testar tudo de uma vez.</p>
        <div class="fg-rows">${PRONTAS.map((p, i) => `<div class="fg-row"><div class="fg-row-main"><b>${esc(p.nome)}</b><small>${esc(p.diz)}</small></div><button class="fg-btn fg-btn--sm" type="button" data-a="lab-pronta" data-i="${i}">Criar</button></div>`).join('')}</div></div>` : '');
    acoes['lab-prontas'] = () => { FG.S.menu = false; FG.render(); FG.abrirGaveta('labProntas'); };
    acoes['lab-pronta'] = async el => {
      const p = PRONTAS[Number(el.dataset.i)];
      if (!ehDono() || !p) return;
      const linha = (nome, valor, em, mais) => ({ id: FG.uid('bonus'), nome, valor, em, quando: 'sempre', ...mais });
      const heranca = (name, notes, bonus) => ({ id: FG.uid('heranca'), name, notes, arma: '', ativa: true, bonus });
      await FG.adicionarFicha({
        isCreated: true, name: `Teste · ${p.nome}`, originType: 'divine', godId: p.god, level: 81, lineage: p.lineage || { type: 'normal' },
        baseAttributes: p.at, levelAttributes: { for: 0, des: 0, con: 0, int: 0, fe: 0, car: 0 },
        initialSkills: ['Agilidade', 'Percepção', 'Furtividade'], arvore: { deus: p.god, ativas: p.ativas || {}, passivas: p.passivas },
        talents: ['duelista', ...(p.talentos || [])].map(t => ({ id: FG.uid('talento'), talentId: t, params: {} })),
        weapons: [{ id: FG.uid('weapon'), name: 'Arma de teste', type: 'corpo-a-corpo', attr: p.attr, material: 'ouro-imperial', stakes: 30, equipped: true, maos: p.maos || '' }],
        herancas: [
          heranca('Manto de exemplo', 'Herança que não é arma.', [linha('', '+2', ['pericia'], { pericia: 'Furtividade' })]),
          heranca('Brasa de exemplo', '1d4 de dano a mais, duas vezes por combate.', [linha('Brasa', '1d4', ['dano'], { quando: 'usos', usos: 2, usosPor: 'combate' })])
        ],
        laboratorio: { origem: 'pronta', em: new Date().toISOString(), obs: '', testes: [] }
      }, 'teste');
      FG.S.aba = 'geral'; FG.fecharGaveta(); FG.render();
      toast(`Ficha de teste de ${p.nome} criada.`);
    };
    acoes['lab-criar'] = async () => {
      if (!ehDono() || !FG.S.M || lab()) return;
      FG.S.menu = false; FG.render();
      const nome = FG.S.M.state.name || 'Personagem';
      const ok = await FG.confirmar('Criar uma cópia de teste?', `A cópia de ${nome} soma sozinha talentos, heranças e as passivas de Júpiter. Só Donos veem, ela fica só neste aparelho, e a ficha original não muda.`, 'Criar cópia');
      if (!ok) return;
      const data = JSON.parse(JSON.stringify(FG.S.M.state));
      data.name = `${nome} (teste)`;
      data.laboratorio = { origem: nome, em: new Date().toISOString(), obs: '', testes: [] };
      data.lastRoll = null;
      await FG.adicionarFicha(data, 'teste');
      FG.S.aba = 'geral';
      FG.render();
      toast('Cópia de teste criada. A ficha original não mudou.');
    };

    /* ------------------------------------------------------------ aviso no alto da ficha */
    FG.labAviso = () => {
      const n = testes().length, erros = testes().filter(t => !t.ok).length;
      return `<div class="fg-aviso-conta" role="note"><span><b>Ficha de teste.</b> Só Donos veem, e nada daqui vai para a conta, a Tabula Famae ou a Mesa. Depois de cada rolagem, marque se bateu com o Roll20.</span>
        <span class="fg-aviso-conta-acoes"><button class="fg-btn fg-btn--sm fg-btn--pri" type="button" data-a="lab-relatorio">Relatório${n ? ` (${n}${erros ? `, ${erros} com erro` : ''})` : ''}</button></span></div>`;
    };

    /* ------------------------------------------------------------ marcar a rolagem */
    const contaDe = c => (c?.partes || []).map((p, i) => `${i ? (p.valor < 0 ? ' − ' : ' + ') : ''}${i ? Math.abs(p.valor) : p.valor} ${p.d20 ? 'no d20' : p.rotulo}${p.dados ? ` (${p.dados})` : ''}`).join('');
    FG.labBotoes = s => {
      if (!s?.laboratorio || !s.lastRoll?.card) return '';
      const v = s.lastRoll.card.teste;
      const bt = (ok, t) => `<button class="fg-btn fg-btn--sm${v === ok ? ' fg-btn--pri' : ''}" type="button" data-a="lab-marcar" data-ok="${ok ? 1 : 0}" aria-pressed="${v === ok}">${t}</button>`;
      return bt(true, 'Bateu') + bt(false, 'Não bateu');
    };
    acoes['lab-marcar'] = el => {
      const s = FG.S.M.state, r = s.lastRoll, c = r?.card;
      if (!lab() || !c) return;
      const ok = el.dataset.ok === '1', ts = testes();
      // Tocar de novo na mesma rolagem troca a marca, sem repetir a linha.
      let t = c.testeId && ts.find(x => x.id === c.testeId);
      if (!t) {
        t = { id: FG.uid('teste'), em: new Date().toISOString(), rolagem: r.label, total: r.total, conta: contaDe(c), nota: '' };
        ts.unshift(t);
        if (ts.length > LIMITE) ts.length = LIMITE;
      }
      t.ok = ok;
      c.teste = ok; c.testeId = t.id;
      FG.salvar();
      if (!ok) FG.abrirGaveta('labRelatorio');
      FG.render();
      if (ok) toast('Anotado: bateu.');
    };

    /* ------------------------------------------------------------ relatório */
    const linhaTxt = l => `${l.nome ? l.nome + ': ' : ''}${l.em?.length ? `${l.valor} em ${l.em.map(e => (e === 'pericia' && l.pericia ? l.pericia : FG.macros.ROTULO[e] || e)).join(', ')}` : 'só conta usos'}${l.quando === 'usos' ? ` (${B.maxUsos(l)} usos por ${l.usosPor === 'curto' ? 'descanso curto' : l.usosPor === 'longo' ? 'descanso longo' : 'combate'})` : l.quando === 'cena' ? ' (quando ligar)' : l.quando === 'escolha' ? ` (ou ${l.alt || 'outra coisa'})` : ''}`;
    function texto() {
      const M = FG.S.M, s = M.state, l = lab(), ctx = M.bonusCtx(), ts = testes();
      const partes = ps => ps.map(p => `${p.nome} ${sinal(p.valor)}`).join(', ');
      const out = [`RELATÓRIO DA FICHA DE TESTE · ${s.name || 'Personagem'}`, `Nível ${s.level} · ${s.originType === 'mortal' ? 'mortal' : M.god()?.name || s.godId}${s.lineage?.type && s.lineage.type !== 'normal' ? ` · legado (${M.secondaryGod?.()?.name || s.lineage.secondaryGodId || '?'})` : ''} · proficiência ${sinal(M.bp())}`,
        `Atributos: ${FG.attrsLista.map(([k, a]) => `${a} ${M.effectiveAttr(k)}`).join(', ')}`,
        `Talentos: ${(s.talents || []).map(t => ctx.nomeTalento(t.talentId)).join(', ') || 'nenhum'}`,
        `Passivas: ${(ctx.set?.passives || []).map(a => a.name).join(', ') || 'nenhuma'}`,
        `Iniciativa ${sinal(M.initiativeBonus())} · Defesa ${sinal(M.defenseBonus())} · Conjuração ${sinal(M.castAttack())}`];
      for (const w of s.weapons || []) out.push(`Arma: ${w.name || 'Arma'}${w.equipped ? '' : ' (não equipada)'} · ataque ${sinal(M.weaponAttack(w))} (${partes(M.weaponAttackPartes(w))}) · dano ${M.weaponDamageFormula(w)} (${partes(M.weaponDamagePartes(w).partes)})`);
      for (const h of s.herancas || []) out.push(`Herança: ${h.name || 'Herança'}${h.ativa === false ? ' (guardada)' : ''} · ${(h.bonus || []).map(linhaTxt).join('; ') || 'sem bônus em número'}${h.notes ? ` · ${h.notes.replace(/\s+/g, ' ').slice(0, 300)}` : ''}`);
      for (const { tipo, it } of B.itensComLinhas(s)) if (tipo !== 'heranca') out.push(`Bônus em ${it.name || tipo}: ${it.bonus.filter(Boolean).map(linhaTxt).join('; ')}`);
      const av = FG.macros.lista(M);
      if (av.length) out.push(`Bônus avulsos: ${av.map(m => `${m.nome} ${m.valor}${m.ativa ? ' (ligado)' : ''}`).join('; ')}`);
      const bloco = (t, xs) => { if (xs.length) out.push('', `${t} (${xs.length})`, ...xs.map(x => `- ${x.rolagem}: ${x.total} = ${x.conta}${x.nota ? `\n  Observação: ${x.nota}` : ''}`)); };
      bloco('NÃO BATEU', ts.filter(t => !t.ok));
      bloco('BATEU', ts.filter(t => t.ok));
      if (String(l.obs || '').trim()) out.push('', 'OBSERVAÇÕES', l.obs.trim());
      return out.join('\n');
    }
    FG.gavetas.labRelatorio = ({ s }) => {
      if (!s.laboratorio) return '';
      const ts = testes();
      return `<div class="fg-drawer-body">
          <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Ficha de teste</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${FG.ICO.close}</button></div>
          <h3>Relatório</h3>
          <p class="fg-muted">O texto copiado leva a ficha (talentos, armas, heranças), as rolagens marcadas e as observações.</p>
          <label class="fg-field"><span>Observações gerais</span><textarea data-a="campo" data-vivo data-path="laboratorio.obs" rows="3" maxlength="4000" placeholder="Ex.: o Roll20 soma +1 de Defesa que aqui não aparece.">${esc(s.laboratorio.obs || '')}</textarea></label>
          ${ts.length ? `<div class="fg-lab-lista">${ts.map(t => `<div class="fg-lab-item${t.ok ? '' : ' is-erro'}">
              <div class="fg-lab-topo"><span><b>${esc(t.rolagem)}: ${esc(String(t.total))}</b> · ${t.ok ? 'bateu' : 'não bateu'}</span><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="lab-tirar" data-id="${esc(t.id)}">Tirar</button></div>
              <p>${esc(t.conta)}</p>
              ${t.ok ? '' : `<label class="fg-field"><span>O que deveria dar</span><input data-a="lab-nota" data-vivo data-id="${esc(t.id)}" maxlength="300" value="${esc(t.nota || '')}" placeholder="Ex.: faltou o +2 da herança"></label>`}
            </div>`).join('')}</div>` : '<p class="fg-muted">Nenhuma rolagem marcada ainda. Role e toque em “Bateu” ou “Não bateu”.</p>'}
        </div>
        <div class="fg-drawer-foot"><button class="fg-btn fg-btn--pri" type="button" data-a="lab-copiar">Copiar relatório</button>${ts.length ? '<button class="fg-btn fg-btn--danger" type="button" data-a="lab-limpar">Limpar rolagens</button>' : ''}</div>`;
    };
    acoes['lab-relatorio'] = () => FG.abrirGaveta('labRelatorio');
    acoes['lab-nota'] = el => { const t = testes().find(x => x.id === el.dataset.id); if (t) { t.nota = el.value.slice(0, 300); FG.salvar(); } };
    acoes['lab-tirar'] = el => { const l = lab(); if (l) { l.testes = testes().filter(x => x.id !== el.dataset.id); FG.salvar(); FG.render(); } };
    acoes['lab-limpar'] = async () => {
      if (!(await FG.confirmar('Limpar as rolagens marcadas?', 'As marcas de “Bateu” e “Não bateu” saem desta ficha. As observações ficam.', 'Limpar', true))) return;
      lab().testes = []; FG.salvar(); FG.render();
    };
    acoes['lab-copiar'] = async () => {
      const t = texto();
      try { await navigator.clipboard.writeText(t); toast('Relatório copiado.'); }
      catch { window.prompt('Copie o relatório:', t); }
    };
    FG.labTexto = texto;
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
