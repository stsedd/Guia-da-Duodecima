/* GUIA DA DUODÉCIMA · Ficha · Cura das habilidades (piloto, 29/12/2026).
   Lê no texto da habilidade quanto ela cura (HP, Sanidade ou HP temporário), mostra a conta pronta e rola.
   Curandeiro soma em cura de HP e de Sanidade; HP temporário não é cura e fica sem ele. */
(() => {
  'use strict';
  const ATTR = { 'força': 'for', destreza: 'des', 'constituição': 'con', 'inteligência': 'int', 'fé': 'fe', carisma: 'car' };
  const DADOS = /(\+\s*)?(\d{1,2})\s*d\s*(\d{1,3})((?:\s*\+\s*(?:força|destreza|constituição|inteligência|fé|carisma|\d+)(?!\p{L}))*)/giu;
  const VERBO = /(?<!\p{L})(recuper\p{L}*|cur(?:a|as|am|ar|e|em|ando|ado|ada|ados|adas))(?!\p{L})/giu;
  const NEGADO = /(?<!\p{L})não\s+(?:\p{L}+\s+){0,2}?(?:recuper|receb|cur)/iu;

  // Uma frase → as curas que ela descreve.
  function frase(f) {
    const out = [];
    let fim = 0, anterior = null;
    for (const m of f.matchAll(DADOS)) {
      const antes = f.slice(fim, m.index), depois = f.slice(m.index + m[0].length);
      fim = m.index + m[0].length;
      const verbo = [...antes.matchAll(VERBO)].pop();
      const meio = verbo ? antes.slice(verbo.index + verbo[0].length) : '';
      let tipo = '';
      if (/^\s*(?:de\s+)?(?:HP|PV|sanidade)s?\s+(?:adicional\s+)?tempor/i.test(depois)) tipo = 'temp';
      else if (/^\s*de cura(?!\p{L})/iu.test(depois)) tipo = 'cura';
      else if (/^\s*(?:de\s+)?(?:(?:\p{L}+\s+)?dano|energia)/iu.test(depois)) tipo = '';
      else if (verbo && !NEGADO.test(antes) && !/causa|sofre|reduz/i.test(meio) && !(/dano/i.test(meio) && !/^\s*e dano/i.test(meio))) tipo = 'cura';
      else if (anterior === 'cura' && /^\s*(?:de\s+)?(?:HP|sanidade)\s*(?:e|\()\s*$/i.test(antes)) tipo = 'cura';
      anterior = tipo;
      if (!tipo) continue;
      const mais = (m[4] || '').split('+').map(x => x.trim().toLowerCase()).filter(Boolean);
      const san = /^\s*(?:de\s+)?sanidade/i.test(depois), dois = /^\s*(?:de\s+)?(?:sanidade ou HP|HP ou sanidade)/i.test(depois);
      out.push({
        qtd: Number(m[2]), faces: Number(m[3]), attrs: mais.filter(x => ATTR[x]).map(x => ATTR[x]), fixo: mais.reduce((t, x) => t + (Number(x) || 0), 0),
        tipo, em: dois ? 'HP ou Sanidade' : san ? 'Sanidade' : 'HP',
        // "+1d6 se…": soma a outra cura, então o Curandeiro não entra de novo.
        extra: !!m[1] || /^\s*(?:de\s+)?(?:HP\s+)?adicional/i.test(depois),
        trecho: f.trim()
      });
    }
    return out;
  }
  const ler = texto => String(texto || '').split(/(?<=[.;!?])\s+|\n+/).flatMap(frase);

  // Textos da habilidade que já valem com as estacas atuais (a faixa mais alta primeiro).
  function textos(a, est) {
    const out = [], faixas = [], pecas = a.coreBlocks || [];
    for (const b of pecas) {
      if (b.type === 'tiers') for (const t of b.items || []) faixas.push([Number(t.min) || 0, t.label || `${t.min}+`, t.text]);
      else if (b.type === 'variants') continue;
      else if (b.text) out.push(['', b.text]);
    }
    if (!faixas.length && a.tiers) faixas.push([0, '0–15', a.tiers.low], [16, '16–29', a.tiers.mid], [30, '30+', a.tiers.high]);
    if (a.extra && !pecas.length) out.push(['', a.extra]);
    if (a.summary) out.push(['', a.summary]);
    return [...faixas.filter(f => est >= f[0]).reverse().map(f => [`estacas ${f[1]}`, f[2]]), ...out];
  }
  function daHabilidade(a, est) {
    const vistos = new Set(), out = [];
    for (const [faixa, t] of textos(a, est)) for (const c of ler(t)) {
      const k = [c.qtd, c.faces, c.attrs, c.fixo, c.tipo, c.em, c.extra, c.trecho].join('|');
      if (!vistos.has(k)) { vistos.add(k); out.push({ ...c, faixa }); }
    }
    return out;
  }
  window.FichaCura = { ler, daHabilidade };

  function iniciar() {
    const FG = window.FichaGuia, { esc, toast } = window.PRINCIPIA.api;
    const ativo = M => !!window.FichaBonus?.ativo(M.state);
    const bonus = (M, c) => (c.tipo === 'cura' && !c.extra ? M.bonusDe('cura') : { num: 0, partes: [], dados: [], chaves: [] });
    const maximoDados = d => { const m = /(\d+)d(\d+)/.exec(d.valor) || [0, 0, 0]; return [Number(m[1]), m[1] * m[2]]; };
    function conta(M, c) {
      const b = bonus(M, c), fixo = c.fixo + c.attrs.reduce((t, k) => t + M.effectiveAttr(k), 0) + b.num;
      const ex = b.dados.map(maximoDados), min = c.qtd + ex.reduce((t, x) => t + x[0], 0), max = c.qtd * c.faces + ex.reduce((t, x) => t + x[1], 0);
      return { b, fixo, texto: `${c.extra ? '+' : ''}${c.qtd}d${c.faces}${b.dados.map(d => ' + ' + d.valor).join('')}${fixo ? ` ${fixo < 0 ? '−' : '+'} ${Math.abs(fixo)}` : ''}`, min: Math.max(0, min + fixo), max: Math.max(0, max + fixo) };
    }
    const nomeTipo = c => (c.tipo === 'temp' ? 'HP temporário' : c.em);

    FG.curaCaixa = (M, a, est, key) => {
      if (!ativo(M)) return '';
      const l = daHabilidade(a, est);
      if (!l.length) return '';
      return `<div class="fg-box fg-cura"><span class="fg-label">Quanto cura</span>${l.map((c, i) => {
        const x = conta(M, c), notas = [`de ${x.min} a ${x.max}`, ...x.b.partes.map(p => `${p.nome} +${p.valor}`), c.faixa, c.extra ? 'extra, soma com a outra cura' : ''].filter(Boolean);
        return `<div class="fg-row"><div class="fg-row-main"><b>${esc(x.texto)} <span class="fg-muted">${esc(nomeTipo(c))}</span></b><small>${esc(notas.join(' · '))}</small><small class="fg-cura-trecho">${esc(c.trecho)}</small></div><button class="fg-btn fg-btn--sm" type="button" data-a="cura-rolar" data-key="${esc(key)}" data-i="${i}" data-est="${est}" aria-label="Rolar ${esc(x.texto)} de ${esc(nomeTipo(c))}">Rolar</button></div>`;
      }).join('')}</div>`;
    };
    FG.acoes['cura-rolar'] = el => {
      const M = FG.S.M, set = M.effectiveAbilitySet(), a = [...(set?.passives || []), ...(set?.actives || [])].find(x => M.abilityKey(x) === el.dataset.key);
      const c = a && ativo(M) && daHabilidade(a, Number(el.dataset.est) || 0)[Number(el.dataset.i)];
      if (!c) return;
      const b = bonus(M, c), rolar = (q, f) => Array.from({ length: q }, () => 1 + Math.floor(Math.random() * f)), soma = d => d.reduce((t, n) => t + n, 0);
      const dados = rolar(c.qtd, c.faces), partes = [{ rotulo: `${c.qtd}d${c.faces}`, valor: soma(dados), dados: `[${dados.join(', ')}]` }];
      for (const k of c.attrs) { const v = M.effectiveAttr(k); if (v) partes.push({ rotulo: M.attrAbbr(k), valor: v }); }
      if (c.fixo) partes.push({ rotulo: 'fixo', valor: c.fixo });
      for (const p of b.partes) partes.push({ rotulo: p.nome, valor: p.valor });
      for (const d of b.dados) { const m = /(\d+)d(\d+)/.exec(d.valor); if (m) { const r = rolar(Number(m[1]), Number(m[2])); partes.push({ rotulo: d.nome, valor: soma(r), dados: `${d.valor} [${r.join(', ')}]` }); } }
      const total = Math.max(0, partes.reduce((t, p) => t + p.valor, 0)), label = `${c.tipo === 'temp' ? 'HP temporário' : c.em === 'HP' ? 'Cura' : `Cura de ${c.em}`} · ${a.name}`;
      M.state.lastRoll = { label, die: '—', modifier: 0, total, extra: 0, card: { tipo: 'cura', partes, total, termos: [{ sinal: 1, qtd: c.qtd, faces: c.faces, dados }], mod: total - soma(dados) } };
      FG.gastarBotoes?.(M, b.chaves);
      FG.salvar(); FG.render();
      toast(`${label}: ${total}.`);
    };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
