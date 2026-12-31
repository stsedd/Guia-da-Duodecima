/* GUIA DA DUODÉCIMA · Ficha · Bônus avulsos (macros) e rolagens com a conta aberta.
   - O que vem de talento, passiva ou item é somado por bonus.js, com o nome da origem na conta; a faixa
     "Situação agora" (situacao.js) mostra os botões.
   - Bônus avulsos: bônus ou penalidade (número ou dados) em ataque, dano, Defesa,
     iniciativa, perícias, resistências, todo d20 ou margem de crítico. Ficam ligados até
     desligar, ou valem "uma vez" e desligam sozinhos depois da rolagem que os usou.
   - Todas as rolagens de d20 da ficha passam por aqui e guardam a conta em lastRoll.card,
     que o Contubernium leva para a Acta como cartão.
   - Dano de arma: dados da arma + atributo + bônus extra + modificadores de dano.
     Crítico (Core): 20 natural, margem reduzida em 1 por Campeão; dano crítico dobra os dados. */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG || FG.rolarD20) return;
    const { esc, sinal } = FG;
    const acoes = FG.acoes;
    const toast = t => window.PRINCIPIA?.api?.toast?.(t);

    const ONDE = [['ataque', 'Ataque'], ['dano', 'Dano'], ['defesa', 'Defesa'], ['iniciativa', 'Iniciativa'], ['pericia', 'Perícias'], ['resistencia', 'Resistências'], ['d20', 'Todo d20'], ['critico', 'Margem de crítico'], ['dt', 'DT']];
    const ROTULO = Object.fromEntries(ONDE);
    const D20 = new Set(['ataque', 'defesa', 'iniciativa', 'pericia', 'resistencia', 'd20']);
    const MAX_MACROS = 30;

    const lista = M => {
      if (!Array.isArray(M.state.macros)) M.state.macros = [];
      return M.state.macros;
    };
    const dado = f => 1 + Math.floor(Math.random() * f);

    // "+2", "-1", "1d6", "2d6+1", "1d4-1" → termos. Inválido → null.
    function termosDe(txt) {
      const s = String(txt || '').replace(/\s/g, '').replace(/[−–]/g, '-').toLowerCase();
      if (!s || s.length > 30 || !/^[+-]?(\d{1,3}d\d{1,3}|\d{1,3})([+-](\d{1,3}d\d{1,3}|\d{1,3}))*$/.test(s)) return null;
      const out = [];
      s.replace(/([+-]?)(\d+)(?:d(\d+))?/g, (_, sg, a, b) => {
        const sinalT = sg === '-' ? -1 : 1;
        out.push(b ? { sinal: sinalT, qtd: Number(a), faces: Number(b) } : { sinal: sinalT, num: Number(a) });
        return '';
      });
      if (out.some(t => t.qtd !== undefined && (t.qtd < 1 || t.qtd > 20 || t.faces < 2 || t.faces > 100))) return null;
      return out;
    }
    // Rola os termos. Crítico dobra a quantidade de dados.
    function rolarTermos(termos, critico) {
      let valor = 0;
      const dados = [], rot = [];
      for (const t of termos) {
        if (t.num !== undefined) { valor += t.sinal * t.num; rot.push((t.sinal < 0 ? '−' : '+') + t.num); continue; }
        const qtd = t.qtd * (critico ? 2 : 1);
        const r = Array.from({ length: qtd }, () => dado(t.faces));
        valor += t.sinal * r.reduce((a, b) => a + b, 0);
        dados.push(...r);
        rot.push(`${t.sinal < 0 ? '−' : '+'}${qtd}d${t.faces} [${r.join(', ')}]`);
      }
      return { valor, dados, texto: rot.join(' ').replace(/^\+/, '') };
    }
    const valeEm = (m, tipo) => m.ativa && Array.isArray(m.onde) && (m.onde.includes(tipo) || (tipo !== 'dano' && tipo !== 'critico' && D20.has(tipo) && m.onde.includes('d20')));
    // Modificador escrito à mão para uma habilidade autoral que a ficha já soma na Defesa (mesmo nome): não conta de novo.
    const jaNaFicha = (M, m, tipo) => tipo === 'defesa' && (M.authoredDefense?.() || []).some(x => M.nomeLimpo(x.nome) === M.nomeLimpo(m.nome));
    const macrosDe = (M, tipo) => lista(M).filter(m => valeEm(m, tipo) && termosDe(m.valor) && !jaNaFicha(M, m, tipo));
    // Margem de crítico: 20, menos 1 por Campeão, menos os modificadores de margem.
    // Com os bônus por origem, "1" e "−1" querem dizer a mesma coisa: um número a menos para o crítico sair.
    const porOrigem = M => !!window.FichaBonus?.ativo(M.state);
    function margemCritico(M, w = null) {
      const ler = porOrigem(M) ? Math.abs : n => n;
      const mods = macrosDe(M, 'critico').reduce((t, m) => t + ler((termosDe(m.valor) || []).reduce((a, x) => a + (x.num !== undefined ? x.sinal * x.num : 0), 0)), 0)
        + M.bonusDe('critico', { arma: w }).partes.reduce((t, p) => t + Math.abs(p.valor), 0);
      return Math.max(2, Math.min(20, 20 - (M.talentCount?.('campeao') || 0) - mods));
    }
    function nomesEfeitos(M) {
      const FE = window.FichaEfeitos;
      return (M.state.receivedEffects || []).map(e => FE?.find?.(e.id)?.name || e.id).join(', ');
    }
    // Desliga os modificadores "uma vez" que entraram na rolagem.
    function consumir(M, usados) {
      let n = 0;
      for (const m of usados) if (m.modo === 'uma' && m.ativa) { m.ativa = false; n++; }
      return n;
    }
    // Botões de "Situação agora" que valem uma vez (Inspirado) desligam depois de rolar.
    function gastarBotoes(M, chaves) {
      const sit = M.state.situacao || {};
      let n = 0;
      for (const k of new Set(chaves)) if (k.startsWith('linha:')) n += window.FichaBonus.gastar(M.state, k); else if (sit[k]) { delete sit[k]; n++; }
      return n;
    }
    const alvoAtual = () => { try { return FG.party?.alvo?.() || null; } catch { return null; } };

    /* ------------------------------------------------------------ rolagem de d20 */
    // tipo: ataque | defesa | iniciativa | pericia | resistencia | d20
    FG.rolarD20 = ({ label, tipo, base, fortune = 0, advantage = false, arma = null, extras = [], fonte = tipo, pericia = '', comoArma = null, hab = '' }) => {
      const M = FG.S.M;
      if (!M) return;
      const rb = M.receivedBonuses();
      const efeitos = (Number(rb.d20) || 0) - (Number(rb.d20Origem) || 0);
      // Bônus por origem: a parte fixa já veio somada na base e aqui só ganha nome; os dados rolam agora.
      const w = arma ? (M.state.weapons || []).find(x => x.id === arma.id) || null : comoArma;
      const origens = [...(fonte === 'd20' ? [] : [M.bonusDe(fonte, { arma: w, pericia })]), M.bonusDe('d20', { arma: w })];
      const fixos = [...origens.flatMap(o => o.partes), ...(fonte === 'defesa' ? M.authoredDefense?.() || [] : [])], rolam = origens.flatMap(o => o.dados), vant = origens.flatMap(o => o.vantagem);
      if (vant.length) advantage = true;
      const usados = macrosDe(M, tipo);
      const primeiro = dado(20), segundo = advantage ? dado(20) : null;
      let die = advantage ? Math.max(primeiro, segundo) : primeiro;
      const partes = [{ rotulo: advantage ? `d20 (vantagem: ${primeiro} / ${segundo})` : 'd20', valor: die, d20: true }];
      let beijo = false;
      if (die === 1 && M.hasTalent?.('beijo-fortuna')) { beijo = true; partes[0].nota = 'Beijo de Fortuna: o 1 conta como 2'; }
      const natural = die;
      const valorDado = beijo ? 2 : die;
      partes[0].valor = valorDado;
      if (vant.length) partes[0].nota = [partes[0].nota, 'Vantagem: ' + vant.join(', ')].filter(Boolean).join(' · ');
      // "Ajustes temporários" da ficha: Defesa já vem somada na base; Rolagens não era somada em lugar nenhum.
      const tmpDef = tipo === 'defesa' ? Number(M.state.tempMods?.defense) || 0 : 0;
      const tmpRol = Number(M.state.tempMods?.rolls) || 0;
      const baseSem = Math.round(Number(base) || 0) - efeitos - tmpDef - fixos.reduce((t, p) => t + p.valor, 0);
      partes.push({ rotulo: 'base', valor: baseSem });
      if (efeitos) partes.push({ rotulo: 'Efeitos recebidos', valor: efeitos, titulo: nomesEfeitos(M) });
      if (tmpDef + tmpRol) partes.push({ rotulo: 'ajuste temporário', valor: tmpDef + tmpRol });
      for (const p of fixos) partes.push({ rotulo: p.nome, valor: p.valor });
      let soma = tmpRol + fixos.reduce((t, p) => t + p.valor, 0);
      for (const d of rolam) {
        const r = rolarTermos(termosDe(d.valor), false);
        partes.push({ rotulo: d.nome, valor: r.valor, dados: r.texto });
        soma += r.valor;
      }
      // Dados extras da perícia (ajuste manual, ex.: +1d4 de uma prole).
      for (const x of extras) {
        const t = termosDe(x.valor);
        if (!t) continue;
        const r = rolarTermos(t, false);
        partes.push({ rotulo: x.rotulo || 'bônus da perícia', valor: r.valor, dados: r.dados.length ? r.texto : '' });
        soma += r.valor;
      }
      for (const m of usados) {
        const r = rolarTermos(termosDe(m.valor), false);
        partes.push({ rotulo: m.nome || 'Modificador', valor: r.valor, dados: r.dados.length ? r.texto : '' });
        soma += r.valor;
      }
      const extra = fortune ? fortune * (1 + Math.floor(Math.random() * 4)) : 0;
      if (extra) partes.push({ rotulo: 'Fortuna', valor: extra });
      const total = valorDado + baseSem + efeitos + tmpDef + soma + extra;
      const margem = tipo === 'ataque' ? margemCritico(M, w) : 20;
      const critico = tipo === 'ataque' && natural >= margem;
      const falha = natural === 1 && !beijo;
      const card = {
        tipo, partes, total, critico, falha, margem,
        termos: [{ sinal: 1, qtd: 1, faces: 20, dados: [valorDado] }], mod: total - valorDado,
        ...(arma ? { arma } : {}), ...(hab ? { hab } : {}), ...(alvoAtual() ? { alvo: alvoAtual() } : {})
      };
      M.state.lastRoll = { label, die: valorDado, modifier: total - valorDado, total, extra, ...(advantage ? { advantageDice: [primeiro, segundo] } : {}), card };
      const gastos = consumir(M, usados) + gastarBotoes(M, origens.flatMap(o => o.chaves));
      FG.salvar(); FG.render();
      toast(`${label}: ${total}${critico ? ' · crítico!' : falha ? ' · 1 natural' : ''}${gastos ? ` · ${gastos === 1 ? 'modificador usado' : gastos + ' modificadores usados'}` : ''}.`);
    };

    /* ------------------------------------------------------------ dano de arma */
    FG.rolarDano = (armaId, opts = {}) => {
      const M = FG.S.M;
      if (!M) return;
      const w = (M.state.weapons || []).find(x => x.id === armaId);
      if (!w) { toast('Arma não encontrada na ficha.'); return; }
      const ult = M.state.lastRoll?.card;
      const critico = opts.critico ?? !!(ult && ult.tipo === 'ataque' && ult.arma?.id === armaId && ult.critico);
      const qtd = M.weaponDiceCount(), faces = M.weaponDie(w);
      const usados = macrosDe(M, 'dano');
      const partes = [];
      const arma = rolarTermos([{ sinal: 1, qtd, faces }], critico);
      partes.push({ rotulo: `${w.name || 'Arma'} (${arma.dados.length}d${faces})`, valor: arma.valor, dados: arma.texto });
      // Mestre das Armas: 1 e 2 nos dados da arma rolam de novo, uma vez, e fica o novo resultado.
      if (porOrigem(M) && M.hasTalent?.('mestre-armas')) {
        const antes = arma.dados.slice(), novos = antes.map(d => (d <= 2 ? dado(faces) : d));
        if (antes.some(d => d <= 2)) {
          arma.dados = novos; arma.valor = novos.reduce((a, b) => a + b, 0);
          partes[0].valor = arma.valor;
          partes[0].dados = `${novos.length}d${faces} [${antes.map((d, i) => (d <= 2 ? `${d}→${novos[i]}` : d)).join(', ')}]`;
          partes[0].nota = 'Mestre das Armas: 1 e 2 rolaram de novo';
        }
      }
      const attr = M.effectiveAttr(w.attr || 'for');
      if (attr) partes.push({ rotulo: M.attrAbbr?.(w.attr || 'for') || 'atributo', valor: attr });
      const metal = M.materialDano(w);
      if (metal) partes.push({ rotulo: M.material(w.material).name, valor: metal });
      if (Number(w.damageExtra)) partes.push({ rotulo: porOrigem(M) ? 'ajuste da arma' : 'bônus da arma', valor: Number(w.damageExtra) });
      const origem = M.bonusDe('dano', { arma: w });
      let nDados = arma.dados.length;
      for (const d of origem.dados) {
        const r = rolarTermos(termosDe(d.valor), critico);
        nDados += r.dados.length;
        partes.push({ rotulo: d.nome, valor: r.valor, dados: r.texto });
      }
      for (const p of origem.partes) partes.push({ rotulo: p.nome, valor: p.porDado ? p.valor * nDados : p.valor, ...(p.porDado ? { nota: `${p.valor} por dado rolado` } : {}) });
      for (const m of usados) {
        const r = rolarTermos(termosDe(m.valor), critico);
        partes.push({ rotulo: m.nome || 'Modificador', valor: r.valor, dados: r.dados.length ? r.texto : '' });
      }
      const recebido = w.type === 'corpo-a-corpo' ? Number(M.receivedBonuses().meleeDamage) || 0 : 0;
      if (recebido) partes.push({ rotulo: 'Efeitos recebidos', valor: recebido, titulo: nomesEfeitos(M) });
      // Ruína com 5 marcas: o golpe dobra e as marcas zeram.
      if (origem.dobra) {
        partes.push({ rotulo: `dobro (${origem.dobra.nome})`, valor: Math.max(0, partes.reduce((t, p) => t + p.valor, 0)) });
        const rec = M.divineResources().find(x => x.id === origem.dobra.recurso);
        if (rec) M.setResourceValue(rec, 0);
      }
      const total = Math.max(0, partes.reduce((t, p) => t + p.valor, 0));
      const alvo = opts.alvo || alvoAtual();
      const card = {
        tipo: 'dano', partes, total, critico, arma: { id: w.id, nome: w.name || 'Arma' },
        termos: [{ sinal: 1, qtd: arma.dados.length, faces, dados: arma.dados }], mod: total - arma.valor,
        ...(alvo ? { alvo } : {})
      };
      const label = `Dano · ${w.name || 'Arma'}${critico ? ' (crítico)' : ''}`;
      M.state.lastRoll = { label, die: '—', modifier: 0, total, extra: 0, card };
      const gastos = consumir(M, usados) + gastarBotoes(M, origem.chaves);
      FG.salvar(); FG.render();
      toast(`${label}: ${total}${gastos ? ` · ${gastos === 1 ? 'modificador usado' : gastos + ' modificadores usados'}` : ''}.`);
    };

    /* ------------------------------------------------------------ ações de rolagem */
    acoes.rolar = el => {
      const M = FG.S.M, r = el.dataset.r, rb = M.receivedBonuses();
      if (r === 'init') return FG.rolarD20({ label: 'Iniciativa', tipo: 'iniciativa', base: M.initiativeBonus(), extras: dadosDaPericia(M, 'Agilidade') });
      if (r === 'def') {
        if (M.fixedDefense() !== null) return M.rollDefense();
        return FG.rolarD20({ label: 'Defesa', tipo: 'defesa', base: M.defenseBonus() });
      }
      if (r === 'conj') return FG.rolarD20({ label: 'Conjuração', tipo: 'ataque', base: M.castAttack(), fortune: rb.fortune, fonte: 'conj' });
      if (r === 'd20') return FG.rolarD20({ label: 'd20', tipo: 'd20', base: rb.d20 });
      if (r.startsWith('arma:')) {
        const w = (M.state.weapons || []).find(x => x.id === r.slice(5));
        if (w) FG.rolarD20({ label: 'Ataque · ' + (w.name || 'Arma'), tipo: 'ataque', base: M.weaponAttack(w), fortune: rb.fortune, arma: { id: w.id, nome: w.name || 'Arma' } });
        return;
      }
      if (r.startsWith('dano:')) return FG.rolarDano(r.slice(5));
    };
    // Dados extras escritos no ajuste manual da perícia (ex.: +1d4) entram na conta.
    const dadosDaPericia = (M, nome) => { const m = M.skillMetaFor(nome); return m.bonusDados ? [{ rotulo: m.bonusSource ? m.bonusSource : `bônus de ${nome}`, valor: m.bonusDados }] : []; };
    acoes['pericia-rolar'] = el => { const M = FG.S.M, nome = el.dataset.nome; FG.rolarD20({ label: nome, tipo: 'pericia', pericia: nome, base: M.skillValue(nome), extras: dadosDaPericia(M, nome) }); };
    acoes['pericia-dados'] = (el, ev) => {
      if (ev.type !== 'change') return;
      const m = FG.S.M.skillMetaFor(el.dataset.nome);
      const t = el.value.trim().replace(/[−–]/g, '-').replace(/\s+/g, '').toLowerCase();
      if (!t) delete m.bonusDados;
      else if (!termosDe(t)) { toast('Use dados ou números, como +1d4 ou 1d6+1.'); el.focus(); return; }
      else m.bonusDados = /^[+-]/.test(t) ? t : '+' + t;
      FG.salvar(); FG.render();
    };
    acoes.resistir = el => {
      const M = FG.S.M, k = el.dataset.k, attr = FG.attrsLista.find(([id]) => id === k);
      if (attr) FG.rolarD20({ label: 'Resistência · ' + attr[2], tipo: 'resistencia', base: M.resistanceBonus(k), fortune: M.receivedBonuses().fortune, advantage: M.receivedBonuses().advantage });
    };
    // Texto para colar no Discord, já com a conta.
    acoes['rolagem-copiar'] = async () => {
      const s = FG.S.M.state, r = s.lastRoll;
      if (!r) return;
      const c = r.card;
      const conta = c ? c.partes.map((p, i) => `${i ? (p.valor < 0 ? ' − ' : ' + ') : ''}${i ? Math.abs(p.valor) : p.valor} ${p.d20 ? 'no d20' : p.rotulo}`).join('') : `d20 ${r.die} ${sinal(r.modifier)}`;
      const marca = c?.critico ? ' · **crítico**' : c?.falha ? ' · 1 natural' : '';
      const texto = `**${s.name || 'Personagem'}** · ${r.label}: **${r.total}** (${conta})${marca}${c?.alvo?.nome ? ` → ${c.alvo.nome}` : ''}`;
      try { await navigator.clipboard.writeText(texto); toast('Rolagem copiada. Cole no Discord.'); }
      catch { window.prompt('Copie o texto da rolagem:', texto); }
    };

    /* ------------------------------------------------------------ última rolagem (conta aberta) */
    FG.ultimaRolagem = s => {
      const r = s.lastRoll;
      if (!r) return '';
      const c = r.card;
      if (!c) return '';
      const partes = c.partes.map((p, i) => `<span class="fg-conta-p${p.d20 ? ' is-d20' : ''}"${p.titulo || p.nota ? ` title="${esc(p.titulo || p.nota)}"` : ''}>${i ? (p.valor < 0 ? '− ' : '+ ') : ''}<b>${i ? Math.abs(p.valor) : p.valor}</b> ${esc(p.rotulo)}${p.dados ? ` <small>${esc(p.dados)}</small>` : ''}</span>`).join('');
      const marca = c.critico ? '<span class="fg-tag fg-tag--red">Crítico</span>' : c.falha ? '<span class="fg-tag">1 natural</span>' : '';
      const dano = c.tipo === 'ataque' && c.arma && (FG.S.M.state.weapons || []).some(w => w.id === c.arma.id)
        ? `<button class="fg-btn fg-btn--sm" type="button" data-a="rolar" data-r="dano:${esc(c.arma.id)}">Rolar dano${c.critico ? ' (crítico)' : ''}</button>` : FG.danoBotao?.(c) || '';
      return `<div class="fg-last-roll fg-conta" role="status"><b>${r.total}</b><div class="fg-conta-corpo">
          <span class="fg-label">${esc(r.label)}${c.alvo?.nome ? ` → ${esc(c.alvo.nome)}` : ''} ${marca}</span>
          <div class="fg-conta-linha">${partes}</div>
        </div>
        <div class="fg-conta-bts">${FG.labBotoes?.(s) || ''}${dano}<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="rolagem-copiar" title="Copiar o resultado para colar no Discord">Copiar</button></div></div>`;
    };

    /* ------------------------------------------------------------ faixa na Visão geral */
    // "Todo d20" vale em todas as rolagens de d20 (para o resumo, abre nos tipos).
    const ONDE_RESUMO = [['ataque', 'Ataque'], ['dano', 'Dano'], ['defesa', 'Defesa'], ['iniciativa', 'Iniciativa'], ['pericia', 'Perícias'], ['resistencia', 'Resistências'], ['dt', 'DT']];
    const abreOnde = onde => new Set((onde || []).flatMap(o => o === 'd20' ? ['ataque', 'defesa', 'iniciativa', 'pericia', 'resistencia'] : [o]));
    // Quanto os modificadores ligados somam agora, por tipo de rolagem.
    function somaLigados(M) {
      const soma = {};
      for (const m of lista(M)) {
        const t = m.ativa && termosDe(m.valor);
        if (!t) continue;
        for (const o of abreOnde(m.onde)) {
          if (o === 'critico' || jaNaFicha(M, m, o)) continue;
          const s = soma[o] || (soma[o] = { num: 0, dados: [] });
          // DT é um número fixo: só os números entram (dados não valem para DT).
          for (const x of t) if (x.num !== undefined) s.num += x.sinal * x.num; else if (o !== 'dt') s.dados.push(`${x.sinal < 0 ? '−' : '+'}${x.qtd}d${x.faces}`);
        }
      }
      const chips = ONDE_RESUMO.filter(([k]) => soma[k] && (soma[k].num || soma[k].dados.length)).map(([k, r]) => {
        const s = soma[k];
        const v = [s.num ? (s.num > 0 ? '+' : '−') + Math.abs(s.num) : '', ...s.dados].filter(Boolean).join(' ');
        return `<span class="fg-soma"><span>${r}</span><b>${esc(v)}</b></span>`;
      });
      const margem = margemCritico(M);
      if (margem < 20) chips.push(`<span class="fg-soma"><span>Crítico</span><b>${margem}–20</b></span>`);
      return chips.join('');
    }
    FG.macrosFaixa = ({ M }) => {
      const ms = lista(M);
      const alvo = alvoAtual();
      const efx = (M.state.receivedEffects || []).map(e => window.FichaEfeitos?.find?.(e.id)?.name || e.id);
      const cartoes = ms.map(m => {
        const ok = !!termosDe(m.valor);
        const onde = abreOnde(m.onde).size >= 5 && (m.onde || []).includes('d20')
          ? ['Todo d20', ...(m.onde.includes('dano') ? ['Dano'] : []), ...(m.onde.includes('critico') ? ['Crítico'] : []), ...(m.onde.includes('dt') ? ['DT'] : [])]
          : (m.onde || []).map(o => ROTULO[o]).filter(Boolean);
        // O cartão inteiro liga e desliga; o lápis abre a edição.
        return `<div class="fg-macro${m.ativa ? ' is-on' : ''}${ok ? '' : ' is-erro'}">
            <button class="fg-macro-corpo" type="button" data-a="macro-ligar" data-id="${esc(m.id)}" role="switch" aria-checked="${m.ativa ? 'true' : 'false'}" aria-label="${esc(m.nome || 'Modificador')}: ${m.ativa ? 'ligado' : 'desligado'}">
              <span class="fg-macro-topo"><i class="fg-macro-sw" aria-hidden="true"></i><b>${esc(m.nome || 'Modificador')}</b></span>
              <span class="fg-macro-v">${esc(m.valor || '?')}</span>
              <span class="fg-macro-tags">${onde.length ? onde.map(o => `<em>${esc(o)}</em>`).join('') : '<em class="is-vazio">em nenhum lugar</em>'}${m.modo === 'uma' ? '<em class="is-uma">uma vez</em>' : ''}${(m.onde || []).includes('defesa') && jaNaFicha(M, m, 'defesa') ? '<em>a ficha já soma na Defesa</em>' : ''}${ok ? '' : '<em class="is-erro">valor inválido</em>'}</span>
            </button>
            <button class="fg-macro-edit" type="button" data-a="macro-editar" data-id="${esc(m.id)}" aria-label="Editar ${esc(m.nome || 'modificador')}" title="Editar">${FG.ICO?.edit || '✎'}</button>
          </div>`;
      }).join('');
      const soma = somaLigados(M);
      return `<section class="fg-macros" aria-label="Modificadores">
          <div class="fg-macros-head">
            <div class="fg-macros-tit"><h3 class="fg-h">Modificadores</h3><p class="fg-muted">Toque no cartão para ligar ou desligar. Os ligados entram na conta das rolagens.</p></div>
            <div class="fg-macros-acoes">
              ${alvo ? `<span class="fg-macro-alvo">Alvo na mesa: <b>${esc(alvo.nome)}</b><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="macro-alvo-limpar">Tirar</button></span>` : ''}
              <button class="fg-btn fg-btn--sm fg-btn--pri" type="button" data-a="macro-nova">+ Novo modificador</button>
            </div>
          </div>
          ${soma ? `<div class="fg-macros-soma"><span class="fg-label">Somando agora</span>${soma}</div>` : ''}
          ${ms.length ? `<div class="fg-macro-lista">${cartoes}</div>` : '<p class="fg-muted fg-macro-vazio">Crie modificadores para bônus que a ficha não calcula sozinha: +1 de uma herança, +3d6 de uma investida, −2 de uma maldição. Ligue antes de rolar; os de "uma vez" desligam sozinhos.</p>'}
          ${efx.length ? `<p class="fg-muted fg-macro-auto">Já contam sozinhos (Efeitos recebidos): ${esc(efx.join(', '))}.</p>` : ''}
        </section>`;
    };

    /* ------------------------------------------------------------ gaveta de edição */
    FG.gavetas.macro = ({ M }, { id }) => {
      const m = lista(M).find(x => x.id === id);
      if (!m) return '<div class="fg-drawer-body"><p>Modificador não encontrado.</p></div>';
      const ok = !!termosDe(m.valor);
      return `<div class="fg-drawer-body">
          <div class="fg-sec-head"><h3>${esc(m.nome || 'Modificador')}</h3><button type="button" class="fg-btn" data-a="fechar-gaveta">Fechar</button></div>
          <div class="fg-form">
            <label class="fg-field"><span>Nome</span><input data-a="macro-campo" data-id="${esc(m.id)}" data-k="nome" maxlength="40" value="${esc(m.nome || '')}" placeholder="Ex.: Herança marcial"></label>
            <label class="fg-field"><span>Valor</span><input data-a="macro-campo" data-id="${esc(m.id)}" data-k="valor" maxlength="30" value="${esc(m.valor || '')}" placeholder="+1, −2, 1d6, 3d6, 1d4+1" aria-invalid="${ok ? 'false' : 'true'}"></label>
          </div>
          ${ok ? '' : '<p class="fg-note">Use um número (+2, −1) ou dados (1d6, 2d8+1).</p>'}
          <p class="fg-label" style="margin:14px 0 6px">Vale em</p>
          <div class="fg-macro-onde">${ONDE.map(([k, r]) => `<label class="fg-check"><input type="checkbox" data-a="macro-onde" data-id="${esc(m.id)}" data-k="${k}"${(m.onde || []).includes(k) ? ' checked' : ''}>${r}</label>`).join('')}</div>
          <p class="fg-muted" style="margin:6px 0 0;font-size:12.5px">"Todo d20" vale em ataque, Defesa, iniciativa, perícias, resistências e d20 livre. "Margem de crítico" usa só números: ${porOrigem(M) ? '1' : '−1'} faz o crítico sair no 19. "DT" também usa só números: +2 soma 2 na DT das habilidades e da magia enquanto estiver ligado.</p>
          <div class="fg-form" style="margin-top:12px">
            <label class="fg-field"><span>Duração</span><select data-a="macro-campo" data-id="${esc(m.id)}" data-k="modo">
              <option value="fixa"${m.modo !== 'uma' ? ' selected' : ''}>Fica ligado até desligar</option>
              <option value="uma"${m.modo === 'uma' ? ' selected' : ''}>Uma vez (desliga depois de rolar)</option>
            </select></label>
            <label class="fg-check" style="align-self:end;padding-bottom:8px"><input type="checkbox" data-a="macro-ligar" data-id="${esc(m.id)}"${m.ativa ? ' checked' : ''}>Ligado</label>
          </div>
          <div class="fg-actions" style="margin-top:16px"><button class="fg-btn fg-btn--danger" type="button" data-a="macro-excluir" data-id="${esc(m.id)}">Excluir</button></div>
        </div>`;
    };
    const achar = id => lista(FG.S.M).find(x => x.id === id);
    acoes['macro-nova'] = () => {
      const M = FG.S.M, ms = lista(M);
      if (ms.length >= MAX_MACROS) { toast(`Limite de ${MAX_MACROS} modificadores.`); return; }
      const m = { id: FG.uid ? FG.uid('macro') : 'macro-' + Date.now().toString(36), nome: porOrigem(M) ? 'Bônus avulso' : 'Novo modificador', valor: '+1', onde: ['ataque'], modo: 'fixa', ativa: false };
      ms.push(m);
      FG.salvar(); FG.abrirGaveta('macro', { id: m.id }); FG.render();
    };
    acoes['macro-editar'] = el => FG.abrirGaveta('macro', { id: el.dataset.id });
    acoes['macro-ligar'] = (el, ev) => {
      if (el.type === 'checkbox' && ev.type !== 'change') return;
      const m = achar(el.dataset.id);
      if (!m) return;
      m.ativa = el.type === 'checkbox' ? el.checked : !m.ativa;
      FG.salvar(); FG.render();
    };
    acoes['macro-campo'] = (el, ev) => {
      if (ev.type !== 'change') return;
      const m = achar(el.dataset.id);
      if (!m) return;
      const k = el.dataset.k;
      if (k === 'nome') m.nome = el.value.trim().slice(0, 40) || 'Modificador';
      else if (k === 'valor') m.valor = el.value.trim().replace(/[−–]/g, '-').slice(0, 30);
      else if (k === 'modo') m.modo = el.value === 'uma' ? 'uma' : 'fixa';
      FG.salvar(); FG.render();
    };
    acoes['macro-onde'] = (el, ev) => {
      if (ev.type !== 'change') return;
      const m = achar(el.dataset.id);
      if (!m) return;
      const set = new Set(m.onde || []);
      if (el.checked) set.add(el.dataset.k); else set.delete(el.dataset.k);
      m.onde = ONDE.map(([k]) => k).filter(k => set.has(k));
      FG.salvar(); FG.render();
    };
    acoes['macro-excluir'] = async el => {
      const M = FG.S.M, m = achar(el.dataset.id);
      if (!m) return;
      const ok = FG.confirmar ? await FG.confirmar('Excluir modificador', `Excluir "${m.nome}"?`, 'Excluir') : confirm(`Excluir "${m.nome}"?`);
      if (!ok) return;
      M.state.macros = lista(M).filter(x => x.id !== m.id);
      FG.salvar(); FG.fecharGaveta?.(); FG.render();
    };
    acoes['macro-alvo-limpar'] = () => { FG.party?.limparAlvo?.(); FG.render(); };

    FG.gastarBotoes = gastarBotoes;
    FG.macros = { termosDe, margemCritico, ONDE, ROTULO, lista, alvoAtual };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
