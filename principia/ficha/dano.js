/* GUIA DA DUODÉCIMA · Ficha · Rolagens das habilidades e magias (piloto, 30/12/2026).
   Lê no texto se a habilidade pede ataque ou Resistência e quanto dano causa na estaca atual (nas magias, no
   círculo ou no nível). "Usar" e "Conjurar" descontam a Energia, rolam o ataque (ou mostram a DT) e deixam o
   dano pronto para rolar.
   Habilidades que somam dano ao golpe da arma ficam de fora: a arma tem a rolagem dela (só avisa).
   Só vale onde os bônus por origem valem (FichaBonus.ativo). Nada é inventado: sem número claro no texto, não rola. */
(() => {
  'use strict';
  const ATTR = { 'força': 'for', destreza: 'des', 'constituição': 'con', 'inteligência': 'int', 'fé': 'fe', carisma: 'car' };
  const NOMES = 'força|destreza|constituição|inteligência|fé|carisma';
  const FIM = '(?!\\p{L})';
  const DADOS = new RegExp(`([+−-]\\s*)?(\\d{1,2})\\s*d\\s*(\\d{1,3})((?:\\s*\\+\\s*(?:(?:o\\s+)?(?:atributo de conjuração|atributo)${FIM}|(?:${NOMES})${FIM}|\\d{1,2}d\\d{1,3}|\\d+(?!\\s*d)))*)`, 'giu');
  const ARMA = /dano (?:normal )?d[ao] (?:sua )?(?:arma|punho)|dano normal|ataques? (?:corpo a corpo |à distância )?com (?:qualquer |uma |a |sua )?(?:arma|arco)|ataques? desarmad|(?:acertar|acertá-l[ao]) (?:com )?um ataque/iu;
  const RESIST = new RegExp(`resistência (?:física )?de (${NOMES})${FIM}`, 'iu');
  const ATAQUE = new RegExp(`ataques? (?:mágicos?|de habilidade)|(?:realiz|faz|faç)\\p{L}*\\s+(?:um|\\d+|dois|duas|até \\d+)?\\s*(?:novo )?ataques?${FIM}(?! com arma)|ataques? (?:corpo a corpo |à distância |direto )?(?:usando|\\()|(?<=^|[.:]\\s)ataque usando`, 'iu');
  const COM_ATTR = new RegExp(`(?:\\(|usando (?:o |a |sua |seu )?|com )(${NOMES})${FIM}`, 'iu');
  const COND = /(?<!\p{L})(?:se|quando|perto|próxim[oa]s? (?:a|de)|contra(?! (?:até|cada|uma?|todas?|\d|[oa] alvo))|caso|sempre que|para cada|em vez|durante uma|completamente|nos turnos seguintes|no próximo turno|no final|também|chão)(?!\p{L})/iu;
  // Depois do dado: "3d8 de dano radiante contra mortos-vivos", "+1d8 por carga".
  const COND_DEPOIS = /^\s*(?:(?:de|d[oa]|dano|sanidade|adicional|extra|\p{L}+(?:ante|ico|ivo|ino|onte|ão))\s+){0,5}(?:por (?!acerto|rodada|turno|golpe)\p{L}|contra (?!até|cada|uma? |todas?|\d|[oa] alvo)|se (?:o|a|ele|ela|você|estiver|houver)(?!\p{L})|quando|perto)/iu;
  const TIPO = /^\s*(?:de\s+)?dano\s+(?:adicional\s+)?(?:(?:do tipo|de|d[oa])\s+)?(\p{L}+)/iu;
  const semTipo = /^(?:e|ou|em|a|ao|por|que|com|do|da|no|na|tipo|escolhido|adicional|extra|completo|inicial|elemento|mesmo|um|uma)$/i;
  const ORDINAL = ['', 'primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo', 'oitavo', 'nono'];

  const TROCA = /(?:aument|pass|sob)\p{L}* (?:para|a)\s*$/iu; // "o dano aumenta para 3d8"

  const partir = t => String(t || '').replace(/\r/g, '').split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
  function soma(txt) {
    const attrs = [], dados = []; let fixo = 0;
    for (const p of String(txt || '').split('+').map(x => x.trim().toLowerCase()).filter(Boolean)) {
      const d = /^(\d+)\s*d\s*(\d+)$/.exec(p);
      if (d) dados.push([Number(d[1]), Number(d[2])]);
      else if (ATTR[p]) attrs.push(ATTR[p]);
      else if (/atributo/.test(p)) attrs.push('conj');
      else fixo += Number(p) || 0;
    }
    return { attrs, dados, fixo };
  }

  /* Um texto → os dados que são dano. "solto" = texto de estaca, em que "3d8 + Fé." sozinho já é o dano novo. */
  function ler(texto, solto) {
    const out = [];
    for (const f of partir(texto)) {
      if (/^\s*Sobrecarga/i.test(f)) continue;
      let fim = 0, antesFoi = null;
      for (const m of f.matchAll(DADOS)) {
        const antes = f.slice(fim, m.index), tudoAntes = f.slice(0, m.index), depois = f.slice(m.index + m[0].length);
        fim = m.index + m[0].length;
        const faces = Number(m[3]), rolagem = { ...soma(m[4]) };
        const sinal = (m[1] || '').trim();
        const curto = tudoAntes.split(/[;:]/).pop();
        const verbos = [...tudoAntes.matchAll(/(?<!\p{L})(caus\p{L}*|sofr\p{L}*|recuper\p{L}*|cur(?:a|am|ar|ando)|redu\p{L}*|receb\p{L}*|conced\p{L}*|restaur\p{L}*|dano|metade de)(?!\p{L})/giu)].pop()?.[0].toLowerCase() || '';
        const ehDano = /^\s*(?:de\s+)?(?:\p{L}+\s+)?dano(?!\p{L})/iu.test(depois) && !/^\s*(?:de\s+)?cura/i.test(depois);
        let vale = null;
        if (faces === 20 || sinal === '−' || sinal === '-') vale = false;
        else if (/(?<!\p{L})redu(?:z|ção|zem|zir|zindo)(?!\p{L})[^.;:]{0,45}$/iu.test(tudoAntes)) vale = false;
        else if (/^\s*(?:de\s+)?(?:HP|PV|PVs|pontos? (?:de )?(?:vida|HP)|cura|energia|em HP)(?!\p{L})/iu.test(depois) && !/^\s*em HP/i.test(depois)) vale = false;
        else if (/^\s*(?:de\s+)?sanidade\s+(?:tempor|ou HP)/i.test(depois)) vale = false;
        else if (/^\s*(?:do|desse|deste) dano(?!\p{L})/iu.test(depois)) vale = false;
        else if ((/^redu/.test(verbos) && !ehDano) || (/^recuper|^cur|^restaur/.test(verbos) && !ehDano)) vale = false;
        else if (/(?<!\p{L})role(?!\p{L})[^.;]*$/iu.test(tudoAntes)) vale = false;
        else if (ehDano) vale = true;
        else if (/^\s*(?:em|nos?|nas?|num|numa|a um[a]?|à|ao)(?!\p{L})/iu.test(depois) && !/^caus|^sofr|^metade/.test(verbos)) vale = false;
        else if (/^caus|^sofr|^dano|^metade/.test(verbos) || /(?:falha|acerto)[,:]\s*(?:o alvo )?$/i.test(antes) || /(?:arma|atac\p{L}*(?: com)?|ataque[^.;]*[:,])\s*$/iu.test(antes)) vale = true;
        else if (solto && /^[\s·–-]*(?:\p{L}[^.;:]{0,30}:\s*)?$/u.test(curto) && !/^receb|^conced/.test(verbos)) vale = 'solto';
        else if (solto && /,\s*$/.test(antes) && /^\s*cada/i.test(depois) && !/^receb|^conced/.test(verbos)) vale = 'solto';
        else if (solto && TROCA.test(antes) && !/cura|HP|recuper|b[ôo]nus|receb|conced/iu.test(curto)) vale = 'solto';
        else if (/^\s*(?:de\s+)?sanidade/i.test(depois) && antesFoi) vale = true;
        else if (antesFoi && /^\s*(?:e|ou|,)\s*$/.test(antes)) vale = true;
        antesFoi = !!vale;
        if (!vale) continue;
        let tipo = (TIPO.exec(depois) || [])[1] || '';
        if (semTipo.test(tipo)) tipo = '';
        if (!tipo) tipo = (/^\s*(?:de\s+)?(sanidade|fogo|\p{L}+(?:ante|ico|ivo|ino|onte))(?!\p{L})/iu.exec(depois) || [])[1] || '';
        const extra = !!sinal || /adicional|extra|b[ôo]nus|(?<!\p{L})mais\s*$/iu.test(antes) || /^\s*(?:de\s+)?(?:dano\s+)?(?:\p{L}+\s+)?(?:adicional|a mais|extra)/iu.test(depois);
        out.push({
          qtd: Number(m[2]), faces, attrs: rolagem.attrs, fixo: rolagem.fixo, mais: rolagem.dados, tipo: tipo.toLowerCase(),
          extra, cond: COND.test(curto.slice(-90)) || COND_DEPOIS.test(depois), solto: vale === 'solto', troca: vale === 'solto' || TROCA.test(antes), trecho: f.trim().replace(/^·\s*/, '')
        });
      }
    }
    return out;
  }
  const formula = d => `${d.qtd}d${d.faces}${d.mais.map(x => ` + ${x[0]}d${x[1]}`).join('')}`;
  const chave = d => [d.qtd, d.faces, d.attrs, d.fixo, d.mais, d.tipo, d.extra].join('|');

  // Ataque ou Resistência: vale o que vier primeiro. O texto da estaca mais alta que falar disso manda.
  function modoDe(t) {
    // "Resistência" pedida depois do dano do ataque é a consequência, não o jeito de acertar.
    const a = ATAQUE.exec(t), r = RESIST.exec(t);
    if (a && (!r || a.index < r.index)) {
      const resto = t.slice(a.index, a.index + 90).split(/[.;:]/)[0] + (t.slice(a.index).match(/^[^.;]*?\((?:[^)]*)\)/)?.[0] || '');
      const q = COM_ATTR.exec(resto);
      return { modo: 'ataque', attr: q ? ATTR[q[1].toLowerCase()] : '' };
    }
    if (r) return { modo: 'resistencia', resiste: ATTR[r[1].toLowerCase()], metade: /metade/i.test(t) };
    return null;
  }

  const media = d => d.qtd * (d.faces + 1) / 2 + d.mais.reduce((t, x) => t + x[0] * (x[1] + 1) / 2, 0);
  // Sem dano no texto, só conta como pedido o que a habilidade manda fazer ("faz Resistência de Fé", "Ataque de habilidade").
  const PEDE = /(?<!você )(?<!aliados )(?<!aliado )(?<!\p{L})(?:faz(?:em|er)?|devem? fazer)\s[^.;:]{0,40}resistência|(?:^|[.:]\s)resistência de|(?:^|[.:]\s)ataque (?:de habilidade|mágico|(?:corpo a corpo |à distância )?usando)|(?:faz|faça|realiz\p{L}*) (?:um )?ataque (?:mágico|de habilidade|usando)/iu;

  function daHabilidade(a, est) {
    let faixas = [];
    const blocos = a.coreBlocks || [];
    for (const b of blocos) if (b.type === 'tiers') for (const t of b.items || []) faixas.push([Number(t.min) || 0, t.text]);
    if (!faixas.length && a.tiers) faixas = [[0, a.tiers.low], [16, a.tiers.mid], [30, a.tiers.high]];
    if (!faixas.length) faixas = [[0, [a.extra, ...blocos.filter(b => b.type === 'note').map(b => b.text)].filter(Boolean).join('\n')]];
    faixas = faixas.filter(f => f[1]).sort((x, y) => x[0] - y[0]).filter(f => est >= f[0]);
    if (!faixas.length) return null;
    const r = { modo: '', attr: '', resiste: '', metade: false, principal: null, opcoes: [], arma: ARMA.test(faixas[0][1]), estaca: faixas[faixas.length - 1][0] };
    let extras = [];
    faixas.forEach(([min, t], i) => {
      // Estaca que só diz "3d8 + Fé." troca o número da base: é dano se a base era dano (numa cura, é cura).
      const m = modoDe(t), ds = ler(t, i > 0).filter(d => !d.solto || r.principal || extras.length || r.opcoes.length);
      let principais = ds.filter(d => !d.extra && !d.cond); const outros = ds.filter(d => !principais.includes(d));
      if (principais[0]?.troca && !r.principal && extras.length) { outros.push(...principais.map(d => ({ ...d, extra: !!extras[0]?.extra, cond: true }))); principais = []; }
      // Dano menor que o da estaca anterior é outro efeito (um segundo alvo, por exemplo), não a troca.
      if (r.principal && principais.length && !principais[0].troca && media(principais[0]) < media(r.principal)) { outros.push(...principais.map(d => ({ ...d, cond: true }))); principais = []; }
      if (m && (!i || !r.modo || (principais.length && !principais[0].solto && m.modo !== r.modo))) Object.assign(r, { metade: false, resiste: '' }, m);
      if (m?.metade && r.modo === 'resistencia') r.metade = true;
      // "+1d8." sozinho na estaca: soma na base (3d8 → 4d8).
      const mais = i && !r.arma && r.principal ? outros.find(d => d.extra && !d.cond && d.solto && !d.attrs.length && d.faces === r.principal.faces && /^\+\s*\d+d\d+(?: de dano[^,;]*)?[.;]?$/i.test(d.trecho)) : null;
      if (mais) { r.principal = { ...r.principal, qtd: r.principal.qtd + mais.qtd, de: min }; }
      if (principais.length) {
        const [p, ...resto] = principais, antigo = r.principal;
        r.principal = { ...p, tipo: p.tipo || antigo?.tipo || '', de: min };
        if (resto.length || !i) r.opcoes = resto.map(d => ({ ...d, de: min }));
      }
      const novos = outros.filter(d => d !== mais).map(d => ({ ...d, tipo: d.tipo || (d.solto ? extras[0]?.tipo : '') || '', de: min }));
      // Estaca que fala de novo do mesmo bônus troca o valor; bônus de outro tipo fica junto.
      if (novos.length) extras = [...extras.filter(e => !novos.some(n => n.extra === e.extra)), ...novos];
    });
    r.opcoes = [...r.opcoes, ...extras];
    // Só bônus ("+1d6 nos seus ataques"): quem rola é o ataque que recebe o bônus.
    if (!r.principal && r.opcoes.length && r.opcoes.every(d => d.extra)) { r.opcoes = []; if (r.modo !== 'resistencia') r.arma = true; }
    // Golpe com arma sem dado nenhum no texto (Rasteira, Invisibilidade): nada para somar, nada para avisar.
    if (r.arma && !faixas.some(f => /\dd\d/.test(f[1]))) return null;
    if (r.arma) { r.principal = null; r.opcoes = []; r.modo = ''; }
    if (!r.principal && !r.arma && !faixas.some(f => PEDE.test(f[1]))) { if (!r.opcoes.length) return null; r.modo = ''; }
    if (!r.principal && !r.opcoes.length && !r.arma && !r.modo) return null;
    return unir(r);
  }
  function unir(r) {
    const vistos = new Set(r.principal ? [chave(r.principal)] : []);
    r.opcoes = r.opcoes.filter(d => { const k = chave(d); if (vistos.has(k)) return false; vistos.add(k); return true; });
    return r;
  }

  /* Magias: truque pelo nível; magia guardada num círculo acima do dela ganha os dados de "Em círculos superiores". */
  function daMagia(texto, circulo, nivel) {
    const t = String(texto || ''), corpo = t.split(/Em círculos superiores:/i), sobe = corpo[1] || '';
    // Ataque só quando a magia pede "ataque mágico"; a Resistência vem no cabeçalho da carta. Vale o que vier primeiro no texto.
    const at = /ataque mágico/i.exec(corpo[0]), falha = /em uma falha|falha na resistência/i.exec(corpo[0]);
    const quem = new RegExp(`Resistência:\\s*(${NOMES})${FIM}`, 'iu').exec(corpo[0]) || RESIST.exec(corpo[0]);
    const m = at && (!falha || at.index < falha.index) ? { modo: 'ataque', attr: '' }
      : quem || falha ? { modo: 'resistencia', resiste: quem ? ATTR[quem[1].toLowerCase()] : '', metade: /metade/i.test(corpo[0]) } : null;
    let ds = ler(corpo[0], false);
    const faixa = [...corpo[0].matchAll(/Nível (\d+) a (\d+):\s*(\d+)d(\d+)/gi)].find(x => nivel >= Number(x[1]) && nivel <= Number(x[2]));
    if (faixa) ds = [{ qtd: Number(faixa[3]), faces: Number(faixa[4]), attrs: [], fixo: 0, mais: [], tipo: (/dano de (\p{L}+)/iu.exec(corpo[0]) || [])[1] || '', extra: false, cond: false, trecho: faixa[0], porNivel: true }];
    const passo = /(?:\+|acrescente \+?)\s*(\d+)d(\d+)/i.exec(sobe), base = ORDINAL.indexOf((/acima do (\p{L}+)/iu.exec(sobe) || [])[1]?.toLowerCase());
    const acima = passo && base > 0 ? Math.floor(Math.max(0, circulo - base) / (/cada dois círculos/i.test(sobe) ? 2 : 1)) : 0;
    if (acima) {
      const doTipo = (/dano (?:de )?(\p{L}+) aumenta/iu.exec(sobe) || [])[1]?.toLowerCase(), todos = /(?:os (?:dois )?danos|ambos os danos)/i.test(sobe);
      const alvos = ds.filter(d => d.faces === Number(passo[2]) || /acrescente/i.test(sobe)).filter(d => (/dano adicional/i.test(sobe) ? d.extra : !doTipo || !ds.some(x => x.tipo === doTipo) || d.tipo === doTipo));
      for (const d of todos ? alvos : alvos.slice(0, 1)) {
        if (d.faces === Number(passo[2])) d.qtd += Number(passo[1]) * acima; else d.mais = [...d.mais, [Number(passo[1]) * acima, Number(passo[2])]];
        d.subiu = acima;
      }
    }
    // "+1d8 no 4º, 6º e 8º círculos".
    const marcos = /\+(\d+)d(\d+) no ((?:\d+º(?:, | e )?)+) círculos?/i.exec(sobe);
    if (marcos) { const n = marcos[3].match(/\d+/g).filter(x => circulo >= Number(x)).length, d = ds.find(x => x.faces === Number(marcos[2])); if (n && d) { d.qtd += Number(marcos[1]) * n; d.subiu = n; } }
    const i = ds.findIndex(d => !d.extra && !d.cond), k = i < 0 ? ds.findIndex(d => !d.extra) : i;
    const r = { modo: m?.modo || '', attr: '', resiste: m?.resiste || '', metade: !!m?.metade, principal: k < 0 ? null : ds[k], opcoes: ds.filter((_, j) => j !== k), arma: false };
    if (k < 0 && ds.length && !at && !quem) { r.arma = true; r.opcoes = []; r.modo = ''; }
    return r.principal || r.opcoes.length || r.modo ? unir(r) : null;
  }
  window.FichaDano = { ler, daHabilidade, daMagia, formula, modoDe };

  function iniciar() {
    const FG = window.FichaGuia, { esc, sinal } = FG;
    const B = window.FichaBonus, toast = t => window.PRINCIPIA?.api?.toast?.(t);
    const ativo = M => !!B?.ativo(M.state);
    const nomeAttr = k => FG.attrsLista.find(x => x[0] === k)?.[2] || k;
    const dado = f => 1 + Math.floor(Math.random() * f);

    // Alvo da rolagem: { magia:false, a, key } ou { magia:true, sp, key:'magia:<id>' }.
    function achar(M, key) {
      if (key.startsWith('magia:')) {
        const sp = (M.state.magic?.spells || []).find(x => x.id === key.slice(6));
        return sp ? { key, magia: true, nome: sp.name || 'Magia', leitura: daMagia(sp.notes, Number(sp.circle) || 0, Number(M.state.level) || 1), conj: M.state.magic?.castingAttr || 'fe' } : null;
      }
      const a = (M.effectiveAbilitySet()?.actives || []).find(x => M.abilityKey(x) === key);
      return a ? { key, magia: false, a, nome: a.name, est: M.stakesOf(a), leitura: daHabilidade(a, M.stakesOf(a)), conj: M.god()?.casting || 'fe' } : null;
    }
    const elementoDe = d => (!d?.tipo || /^(?:solar|lunar)$/.test(d.tipo) ? '' : /^flam/.test(d.tipo) ? 'fogo' : /^gélid/.test(d.tipo) ? 'frio' : B.elementoDe(d.tipo));
    // Para os bônus por elemento (Adepto Elemental, Raio nas Mãos, Raiva do Trovão) a habilidade conta como "ataque daquele elemento".
    const comoArma = el => ({ id: '', type: 'habilidade', maos: '', elemento: el || '' });
    function bonusAtaque(M, x) {
      const el = elementoDe(x.leitura.principal), k = x.leitura.attr || x.conj;
      const base = x.magia ? M.magicCastBonus() : M.castAttack();
      const troca = k === x.conj ? 0 : M.effectiveAttr(k) + M.attrRollConditionPenalty(k) - M.effectiveAttr(x.conj) - M.attrRollConditionPenalty(x.conj);
      return base + troca + M.bonusDe('conj', { arma: comoArma(el) }).num - M.bonusDe('conj').num;
    }
    const dtDe = (M, x) => (x.magia ? M.magicCastDT() : FG.bencao?.daHabilidade?.(M, x.a)?.find(e => e.type === 'abilityDc')?.dc || M.castDT(x.key));
    function bonusDano(M, x, d) {
      const el = elementoDe(d);
      if (!el || d.extra) return { num: 0, porDado: 0, partes: [], dados: [], chaves: [] };
      // Só o que é do elemento: Duelista e as heranças de uma arma são do golpe da arma. "Por dado" pede ataque.
      const fs = B.fontes(M.bonusCtx()).filter(f => f.elemento === el).map(f => (x.leitura.modo === 'ataque' ? f : { ...f, soma: f.soma.filter(s => !s.porDado) }));
      return M.bonusDe('dano', { arma: comoArma(el), fontes: fs });
    }
    const attrDe = (x, k) => (k === 'conj' ? x.conj : k);
    function conta(M, x, d) {
      const b = bonusDano(M, x, d), n = d.qtd + d.mais.reduce((t, y) => t + y[0], 0);
      const fixo = d.fixo + d.attrs.reduce((t, k) => t + M.effectiveAttr(attrDe(x, k)), 0) + b.num + b.porDado * n;
      return `${d.extra ? '+' : ''}${formula(d)}${fixo ? ` ${fixo < 0 ? '−' : '+'} ${Math.abs(fixo)}` : ''}`;
    }
    const lista = x => [x.leitura.principal, ...x.leitura.opcoes].filter(Boolean);
    const ultimoAtaque = (M, x) => { const r = M.state.lastRoll; return r?.card?.tipo === 'ataque' && r.card.hab === x.key ? r : null; };

    /* ------------------------------------------------------------ caixa na gaveta */
    FG.danoCaixa = (M, key) => {
      if (!ativo(M)) return '';
      const x = achar(M, key), l = x?.leitura;
      if (!l) return '';
      if (l.arma) return '<p class="fg-note">Soma dano ao golpe da arma: role o ataque e o dano pela arma e acrescente os dados desta habilidade à mão.</p>';
      const ult = ultimoAtaque(M, x), k = esc(key);
      const topo = l.modo === 'ataque'
        ? `<div class="fg-row"><div class="fg-row-main"><b>Ataque ${sinal(bonusAtaque(M, x))}${M.fortuneSuffix()}</b><small>${esc(nomeAttr(l.attr || x.conj))}${ult ? ` · último ataque: ${ult.total}${ult.card.critico ? ', crítico' : ult.card.falha ? ', 1 natural' : ''}` : ''}</small></div><button class="fg-btn fg-btn--sm" type="button" data-a="hab-ataque" data-key="${k}">Rolar ataque</button></div>`
        : l.modo === 'resistencia' ? `<div class="fg-row"><div class="fg-row-main"><b>DT ${dtDe(M, x)}</b><small>O alvo rola Resistência${l.resiste ? ' de ' + esc(nomeAttr(l.resiste)) : ''}${l.metade ? ' · sucesso reduz à metade' : ''}</small></div></div>` : '';
      const linhas = lista(x).map((d, i) => {
        const b = bonusDano(M, x, d);
        const notas = [d.tipo, d.porNivel ? `nível ${M.state.level}` : x.magia ? (d.subiu ? `+${d.subiu} pelo círculo` : '') : l.estaca || d.de ? `estaca ${x.est}` : '', ...b.partes.map(p => `${p.nome} +${p.valor}${p.porDado ? ' por dado' : ''}`), d.extra ? 'extra, soma com o dano' : ''].filter(Boolean);
        return `<div class="fg-row"><div class="fg-row-main"><b>${esc(conta(M, x, d))} <span class="fg-muted">de dano</span></b><small>${esc(notas.join(' · '))}</small>${i || d.cond || !l.modo || /^•/.test(d.trecho) ? `<small class="fg-cura-trecho">${esc(d.trecho)}</small>` : ''}</div><button class="fg-btn fg-btn--sm${i ? '' : ' fg-btn--pri'}" type="button" data-a="hab-dano" data-key="${k}" data-i="${i}">Rolar${ult?.card.critico && !d.cond ? ' (crítico)' : ''}</button></div>`;
      }).join('');
      return `<div class="fg-box fg-cura"><span class="fg-label">Rolagens ${x.magia ? 'desta magia' : 'desta habilidade'}</span>${topo}${linhas}</div>`;
    };

    /* ------------------------------------------------------------ rolar */
    function atacar(M, x) {
      FG.rolarD20({ label: 'Ataque · ' + x.nome, tipo: 'ataque', base: bonusAtaque(M, x), fortune: M.receivedBonuses().fortune, fonte: 'conj', comoArma: comoArma(elementoDe(x.leitura.principal)), hab: lista(x).length ? x.key : '' });
    }
    function pedirResistencia(M, x) {
      const l = x.leitura, dt = dtDe(M, x);
      M.state.lastRoll = { label: `${x.nome} · alvo rola Resistência${l.resiste ? ' de ' + nomeAttr(l.resiste) : ''}`, die: '—', modifier: 0, total: dt, extra: 0, card: { tipo: 'dt', partes: [{ rotulo: `de DT${l.metade ? ' (sucesso: metade do dano)' : ''}`, valor: dt }], total: dt, termos: [], mod: 0, hab: lista(x).length ? x.key : '' } };
      FG.salvar(); FG.render();
      toast(`${x.nome}: DT ${dt}${l.resiste ? ', Resistência de ' + nomeAttr(l.resiste) : ''}.`);
    }
    // Depois de gastar a Energia: ataque rola na hora; Resistência mostra a DT. Sem um dos dois, a caixa da gaveta tem o dano.
    FG.aoConjurar = key => {
      const M = FG.S.M;
      if (!M || !ativo(M)) return;
      const x = achar(M, key);
      if (!x?.leitura || x.leitura.arma) return;
      if (x.leitura.modo === 'ataque') atacar(M, x);
      else if (x.leitura.modo === 'resistencia') pedirResistencia(M, x);
    };
    FG.acoes['hab-ataque'] = el => { const M = FG.S.M, x = ativo(M) && achar(M, el.dataset.key); if (x?.leitura) atacar(M, x); };
    FG.acoes['hab-dano'] = el => {
      const M = FG.S.M, x = ativo(M) && achar(M, el.dataset.key), i = Number(el.dataset.i) || 0, d = x?.leitura && lista(x)[i];
      if (!d) return;
      const ult = ultimoAtaque(M, x), critico = !!ult?.card.critico && !d.cond;
      const vez = critico ? 2 : 1, partes = [], rolar = (q, f) => Array.from({ length: q * vez }, () => dado(f)), total1 = r => r.reduce((t, n) => t + n, 0);
      const r = rolar(d.qtd, d.faces); let n = r.length;
      partes.push({ rotulo: `${r.length}d${d.faces}${d.tipo ? ' ' + d.tipo : ''}`, valor: total1(r), dados: `[${r.join(', ')}]` });
      for (const [q, f] of d.mais) { const y = rolar(q, f); n += y.length; partes.push({ rotulo: `${y.length}d${f}`, valor: total1(y), dados: `[${y.join(', ')}]` }); }
      for (const k of d.attrs) { const v = M.effectiveAttr(attrDe(x, k)); if (v) partes.push({ rotulo: M.attrAbbr(attrDe(x, k)), valor: v }); }
      if (d.fixo) partes.push({ rotulo: 'fixo', valor: d.fixo });
      const b = bonusDano(M, x, d);
      for (const p of b.partes) partes.push({ rotulo: p.nome, valor: p.porDado ? p.valor * n : p.valor, ...(p.porDado ? { nota: `${p.valor} por dado rolado` } : {}) });
      const total = Math.max(0, partes.reduce((t, p) => t + p.valor, 0)), metade = x.leitura.modo === 'resistencia' && x.leitura.metade && !d.extra;
      const label = `Dano · ${x.nome}${critico ? ' (crítico)' : ''}${metade ? ` · metade: ${Math.floor(total / 2)}` : ''}`;
      M.state.lastRoll = { label, die: '—', modifier: 0, total, extra: 0, card: { tipo: 'dano', partes, total, critico, termos: [{ sinal: 1, qtd: r.length, faces: d.faces, dados: r }], mod: total - total1(r) } };
      FG.gastarBotoes?.(M, b.chaves);
      FG.salvar(); FG.render();
      toast(`${label}: ${total}.`);
    };
    // Botão no resultado do ataque ou da DT (última rolagem).
    FG.danoBotao = c => (c?.hab && ativo(FG.S.M) && achar(FG.S.M, c.hab)?.leitura ? `<button class="fg-btn fg-btn--sm" type="button" data-a="hab-dano" data-key="${esc(c.hab)}" data-i="0">Rolar dano${c.critico ? ' (crítico)' : ''}</button>` : '');
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
