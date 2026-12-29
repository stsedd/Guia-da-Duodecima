/* GUIA DA DUODÉCIMA · Ficha · Bônus por origem (piloto, 29/12/2026).
   Cada bônus vem de onde nasceu (talento, passiva ou item) e sabe quando vale. Ninguém escreve macro:
   - sempre: entra sozinho na conta;
   - pela arma: a ficha confere (o Duelista sai com escudo ou outra arma na outra mão);
   - pela cena: a pessoa liga em "Situação agora" (state.situacao = { chave: true });
   - escolha: a linha do item vale uma coisa OU outra (+2 de dano ou curar 2).
   Este arquivo só calcula; não desenha nada. O motor (motor.js) soma por aqui e situacao.js mostra na tela.
   Os textos são os do Core (talentos.json e kits.json). O catálogo cobre os talentos que mudam números e
   as passivas de Iuppiter; os efeitos dele em aliados ficam em efeitos.js. */
(() => {
  'use strict';
  // Trava do piloto: hoje só a ficha de teste dos Donos usa os bônus por origem. Quando a Staff aprovar,
  // liberar para todas as fichas é fazer esta função devolver true.
  const ativo = state => !!state?.laboratorio;
  const limpa = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  /* ------------------------------------------------------------ valores: "+2", "-1", "1d6", "2d6+1" */
  function termos(txt) {
    const s = String(txt ?? '').replace(/\s/g, '').replace(/[−–]/g, '-').toLowerCase();
    if (!s || s.length > 30 || !/^[+-]?(\d{1,3}d\d{1,3}|\d{1,3})([+-](\d{1,3}d\d{1,3}|\d{1,3}))*$/.test(s)) return null;
    const out = [];
    s.replace(/([+-]?)(\d+)(?:d(\d+))?/g, (_, sg, a, b) => {
      const sinal = sg === '-' ? -1 : 1;
      out.push(b ? { sinal, qtd: Number(a), faces: Number(b) } : { sinal, num: Number(a) });
      return '';
    });
    return out.some(t => t.qtd !== undefined && (t.qtd < 1 || t.qtd > 20 || t.faces < 2 || t.faces > 100)) ? null : out;
  }
  // Separa a parte fixa dos dados: "1d6+2" → { num: 2, dados: "1d6" }.
  function separar(v) {
    const ts = termos(v) || [];
    let num = 0, dados = '';
    for (const t of ts) {
      if (t.num !== undefined) num += t.sinal * t.num;
      else dados += `${t.sinal < 0 ? '-' : dados ? '+' : ''}${t.qtd}d${t.faces}`;
    }
    return { num, dados };
  }

  /* ------------------------------------------------------------ elementos do dano */
  const ELEMENTOS = [['eletrico', 'Elétrico'], ['fogo', 'Fogo'], ['frio', 'Frio'], ['agua', 'Água'], ['vento', 'Vento'], ['terra', 'Terra'], ['radiante', 'Radiante'], ['sombra', 'Sombra'], ['veneno', 'Veneno'], ['psiquico', 'Psíquico']];
  const NOME_ELEMENTO = Object.fromEntries(ELEMENTOS);
  // O elemento do Adepto Elemental é texto livre ("raios", "Eletricidade"): cai no id da lista quando dá.
  function elementoDe(txt) {
    const t = limpa(txt);
    if (!t) return '';
    if (NOME_ELEMENTO[t]) return t;
    for (const [re, id] of [[/raio|eletr|relamp/, 'eletrico'], [/fogo|chama|igne/, 'fogo'], [/frio|gelo|neve/, 'frio'], [/agua|hidr/, 'agua'], [/vento|ar\b|aer/, 'vento'], [/terra|pedra/, 'terra'], [/radiante|luz|sagrad/, 'radiante'], [/sombra|trevas|necro/, 'sombra'], [/venen|acido/, 'veneno'], [/psiq|ment/, 'psiquico']]) if (re.test(t)) return id;
    return t.replace(/[^a-z0-9]+/g, '-').slice(0, 24);
  }
  const nomeElemento = (id, txt) => NOME_ELEMENTO[id] || String(txt || id);

  const porNivel = (n, faixas) => { for (const [ate, v] of faixas) if (n <= ate) return v; return faixas[faixas.length - 1][1]; };
  const ESCALA_DANO = [[40, 2], [80, 3], [90, 5], [Infinity, 6]];
  const ESCALA_CURA = [[40, 2], [80, 4], [90, 6], [Infinity, 10]];

  /* ------------------------------------------------------------ catálogo
     Cada fonte: { id, nome, origem, soma:[{ em, v, pericia?, porDado? }], chave?, chip?, elemento?, vantagem?, arma?, uma?, nota? }
     em: ataque (arma) · conj · dano · defesa · rd (todo dano) · rdfis (só dano físico) · cura · iniciativa · resistencia · pericia · d20 · critico · dt */
  const TALENTOS = {
    duelista: c => ({
      soma: [{ em: 'dano', v: porNivel(c.level, ESCALA_DANO) }],
      arma: w => (w.type === 'desarmado' ? 'sem arma na mão'
        : w.maos === '2' ? ''
          : w.maos === 'par' ? 'há outra arma na outra mão'
            : c.state.shield?.equipped ? 'há um escudo na outra mão' : '')
    }),
    'gambito-ofensivo': () => ({ chave: 'gambito', chip: 'Gambito Ofensivo', soma: [{ em: 'ataque', v: -3 }, { em: 'dano', v: 5 }], nota: 'Escolha ao atacar com arma.' }),
    'ataque-descuidado': () => ({ chave: 'descuidado', chip: 'Ataque Descuidado', vantagem: ['ataque'], soma: [], nota: 'Vantagem nos seus ataques com arma. Ataques contra você também têm vantagem.' }),
    inspirado: () => ({ chave: 'inspirado', chip: 'Inspirado', uma: true, soma: [{ em: 'd20', v: '1d6' }], nota: 'Uma vez por rodada. Vale na próxima rolagem de d20 e desliga sozinho.' }),
    'lingua-de-prata': () => ({ chave: 'diplomacia', chip: 'Embate diplomático', soma: [{ em: 'pericia', v: 5 }], nota: 'Ligue durante o embate diplomático.' }),
    curandeiro: c => ({ soma: [{ em: 'cura', v: porNivel(c.level, ESCALA_CURA) }] }),
    'pau-toda-obra': () => ({ soma: [{ em: 'pericia', v: '1d4' }, { em: 'iniciativa', v: '1d4' }] })
  };
  const PASSIVAS = {
    'r-aguia-de-ouro': () => [
      { soma: [{ em: 'iniciativa', v: 1 }, { em: 'pericia', pericia: 'Percepção', v: 1 }] },
      { sub: 'medo', chave: 'medo', chip: 'Contra medo', soma: [{ em: 'resistencia', v: 1 }], nota: 'Para resistir a medo.' }
    ],
    soberania: () => [
      { sub: 'medo', chave: 'medo', chip: 'Contra medo', vantagem: ['resistencia'], soma: [], nota: 'Para resistir a medo.' },
      { sub: 'dominio', chave: 'dominio', chip: 'Contra domínio', vantagem: ['resistencia'], soma: [], nota: 'Intimidação, comando, dominação e efeitos que forcem obediência.' }
    ],
    'v-senhor-dia': () => ({ chave: 'dia', chip: 'De dia, ao ar livre', soma: [{ em: 'd20', v: 2 }] }),
    'v-dominio-ceus': () => ({ chave: 'voando', chip: 'Voando', soma: [{ em: 'defesa', v: 1 }], nota: '+1 em esquiva enquanto voa; aqui, na Defesa.' }),
    'r-raio-nas-maos': () => ({ elemento: 'eletrico', soma: [{ em: 'dano', v: 1, porDado: true }] }),
    'raiva-trovao': c => {
      const n = c.recurso('raiva-trovao');
      return n >= 4 ? { elemento: 'eletrico', soma: [{ em: 'dano', v: 1 }, { em: 'ataque', v: 1 }, { em: 'conj', v: 1 }], nota: `${n} pontos acumulados` }
        : n >= 2 ? { elemento: 'eletrico', soma: [{ em: 'dano', v: 1 }], nota: `${n} pontos acumulados` } : null;
    },
    'r-equilibrio-do-pressagio': () => ({ chave: 'equilibrio', chip: 'Equilíbrio do Presságio', soma: [{ em: 'resistencia', v: 2 }], nota: 'Uma vez por combate, ao falhar numa Resistência: ligue e role de novo. Fica valendo contra a mesma habilidade até o fim do combate.' })
  };
  // Demais deuses da ficha de teste (29/12/2026): Juventas, Fobetor, Timor e Letum.
  const contra = (chave, chip, v, nota) => ({ sub: chave, chave, chip, soma: v ? [{ em: 'resistencia', v }] : [], ...(v ? {} : { vantagem: ['resistencia'] }), nota });
  const corpoACorpo = w => (w.type === 'corpo-a-corpo' ? '' : 'só corpo a corpo');
  const fisico = w => (w.elemento ? 'o dano desta arma não é físico' : '');
  Object.assign(PASSIVAS, {
    // Juventas
    'v-vigor-radiante': () => contra('exaustao', 'Contra cansaço, enjoo ou veneno', 2, 'Fatigado, Exausto, Enjoado e venenos leves.'),
    'corpo-intocado': () => contra('doenca', 'Contra doença ou contaminação', 0, 'Doenças mágicas, pragas e infecções sobrenaturais. Imune a doenças comuns.'),
    'r-lugar-que-nao-se-cede': () => contra('caido', 'Contra ficar Caído', 2, 'Imune a empurrões enquanto não tiver se movido no turno.'),
    // Fobetor
    'r-noite-amiga': () => ({ chave: 'penumbra', chip: 'Na penumbra ou no escuro', soma: [{ em: 'defesa', v: 1 }] }),
    'v-olhos-pesadelo': () => ({ chave: 'perceber-medo', chip: 'Perceber medos e traumas', soma: [{ em: 'pericia', pericia: 'Intuição', v: 2 }, { em: 'pericia', pericia: 'Intimidação', v: 2 }] }),
    // Timor
    'r-corpo-calejado': () => [
      { sub: 'golpe', chave: 'calejado', chip: 'Primeiro golpe da rodada', soma: [{ em: 'rdfis', v: 2 }], nota: 'Uma vez por rodada, contra ataque com arma ou corpo a corpo.' },
      contra('sangrando', 'Contra Sangrando', 2, '')
    ],
    'r-golpe-de-carniceiro': () => ({ chave: 'carniceiro', chip: 'Alvo com medo, ferido ou sozinho', soma: [{ em: 'ataque', v: 1 }], arma: corpoACorpo, nota: 'Só com arma corpo a corpo: alvo Abalado, Apavorado, abaixo de metade do HP ou sem aliado a até 3 m.' }),
    'r-presenca-ameacadora': () => ({ chave: 'viram-ferir', chip: 'Viram você ferir alguém', soma: [{ em: 'pericia', pericia: 'Intimidação', v: 2 }] }),
    'r-faro-da-presa': () => ({ chave: 'rastrear', chip: 'Rastrear quem fugiu', soma: [{ em: 'pericia', pericia: 'Sobrevivência', v: 2 }] }),
    'v-instinto-sobrevivencia': () => [
      { soma: [{ em: 'iniciativa', v: 2 }] },
      { sub: 'emboscada', chave: 'emboscada', chip: 'Contra emboscada ou surpresa', soma: [{ em: 'pericia', v: 2 }, { em: 'resistencia', v: 2 }] }
    ],
    'r-sombra-no-corredor': () => ({ chave: 'sombra', chip: 'Fora da vista da Vítima', soma: [{ em: 'pericia', pericia: 'Furtividade', v: 2 }] }),
    'v-senhor-medos': () => ({ chave: 'gatilho', chip: 'Primeira habilidade no alvo', soma: [{ em: 'dt', v: 1 }], nota: 'Depois de identificar o gatilho de medo dele. Uma vez por alvo na cena.' }),
    'v-imunidade-terror': () => contra('medo', 'Contra medo', 0, 'Medo de outras fontes, inclusive dano de Sanidade causado por medo.'),
    'v-pavor': () => ({ chave: 'pavor-1', chip: 'Pavor no próximo acerto', uma: true, soGasto: true, soma: [{ em: 'dano', v: '1d4' }], nota: 'Contra criatura Abalada ou Apavorada.' }),
    // Letum
    'acumulo-ruina': c => { const n = c.recurso('ruina'); return n ? { soma: [{ em: 'dano', v: n >= 5 ? 0 : n }], arma: fisico, dobra: n >= 5 ? 'ruina' : '' } : null; }, // com 5, as marcas são gastas para dobrar: não somam nem dobram
    'r-maos-de-ferro': () => ({ soma: [{ em: 'dano', v: 1 }], arma: w => (w.maos === '2' ? '' : 'só com duas mãos') }),
    'v-instinto-execucao': () => ({ chave: 'meia-vida', chip: 'Alvo abaixo de metade do HP', soma: [{ em: 'dano', v: 2 }], arma: fisico }),
    'v-olhos-carrasco': () => ({ chave: 'meia-vida', chip: 'Alvo abaixo de metade do HP', soma: [{ em: 'ataque', v: 1 }] }),
    'v-corpo-endurecido': () => ({ soma: [{ em: 'rdfis', v: 2 }] }),
    'r-sem-dor': () => contra('atordoado', 'Contra Atordoado', 2, ''),
    'r-rastro-de-ruina': () => ({ chave: 'seguido', chip: 'Acertou o alvo no turno anterior', uma: true, soma: [{ em: 'dano', v: '1d6' }] })
  });
  /* Acúmulos: gastos do texto de cada passiva. liga = botão que fica armado para a próxima rolagem.
     Os que mexem na rolagem do inimigo só descontam os pontos: quem rola é ele. */
  const ACUMULOS = {
    'timor:pavor': { gastos: [[1, 'Próximo acerto +1d4 psíquico', 'pavor-1'], [2, 'Desvantagem na Resistência dele'], [3, 'Apavorado fica parado']], nota: 'Um gasto por turno. Some no fim da cena.' },
    'fobetor:desesperanca': { gastos: [[1, '−1 na Resistência dele'], [2, '+1d4 de Sanidade'], [3, 'Desvantagem na Resistência dele'], [5, 'Dobrar o dano de Sanidade']], nota: 'No máximo −5 na mesma rolagem. Some no fim da cena.' },
    'letum:ruina': { gastos: [], nota: '+1 de dano físico por marca. Com 5, as marcas são gastas: não somam mais, e o próximo golpe causa o dobro.' },
    'iuppiter:raiva-trovao': { gastos: [], nota: 'Com 2 pontos, +1 de dano elétrico; com 4, também +1 de ataque.' }
  };
  // Recursos cujo dono mudou de nome no kit novo (o cadastro antigo aponta para a passiva antiga).
  const RECURSOS = { 'timor:pavor': { de: 'v-pavor', max: { type: 'fixed', value: 5 } } };
  // Perícias concedidas pelas passivas do kit novo (na Árvore elas chegam só como texto).
  const PERICIAS = {
    'ira-ceus': [{ type: 'proficiencyOrExpertise', skills: ['intimidacao'] }],
    'forca-inquebravel': [{ type: 'proficiencyOrExpertise', skills: ['atletismo'] }],
    'v-olhar-destino': [{ type: 'expertise', skills: ['intuicao'] }],
    'realeza-harmoniosa': [{ type: 'expertise', skills: ['persuasao'] }],
    'leveza-diabolica': [{ type: 'proficiencyOrExpertise', skills: ['furtividade'] }],
    'r-presenca-ameacadora': [{ type: 'expertise', skills: ['intimidacao'] }]
  };

  /* ------------------------------------------------------------ linhas de bônus dos itens (heranças) */
  const LIMITE_LINHAS = 8;
  function itensComLinhas(state) {
    const out = [];
    const por = (tipo, it, vale) => { if (Array.isArray(it?.bonus) && it.bonus.length) out.push({ tipo, it, vale }); };
    for (const w of state.weapons || []) por('arma', w, w.equipped !== false);
    por('armadura', state.armor, !!state.armor?.equipped);
    por('escudo', state.shield, !!state.shield?.equipped);
    for (const it of state.inventory?.items || []) por('item', it, Number(it.qty) > 0);
    // Heranças ficam fora do Arsenal: podem ser arma, joia, marca, dom ou só uma história.
    for (const h of Array.isArray(state.herancas) ? state.herancas : []) por('heranca', h, h?.ativa !== false);
    return out;
  }
  const NOME_TIPO = { arma: 'Arma', armadura: 'Armadura', escudo: 'Escudo', item: 'Item', heranca: 'Herança' };

  /* ------------------------------------------------------------ usos limitados ("1d4 de dano, 2 vezes por combate")
     l.quando === 'usos', l.usos = quantos, l.usosPor = combate | curto | longo, l.gastos. */
  const NAO_ROLA = new Set(['rd', 'rdfis', 'dt', 'critico']);
  const semRolagem = l => (l.em || []).every(e => NAO_ROLA.has(e));
  const maxUsos = l => Math.max(1, Math.min(20, Math.round(Number(l.usos)) || 1));
  const restam = l => Math.max(0, maxUsos(l) - (Number(l.gastos) || 0));
  const cadaLinha = state => itensComLinhas(state).flatMap(({ tipo, it }) => it.bonus.filter(Boolean).map(l => ({ l, chave: `linha:${it.id || tipo}:${l.id}` })));
  function gastar(state, chave) {
    const l = cadaLinha(state).find(x => x.chave === chave)?.l;
    if (!l || l.quando !== 'usos') return 0;
    l.gastos = maxUsos(l) - Math.max(0, restam(l) - 1);
    l.ativa = false;
    return 1;
  }
  // Novo combate devolve os usos por combate; descanso curto, também os por descanso curto; o longo, todos.
  function recarregar(state, quando) {
    const vale = { combate: ['combate'], curto: ['combate', 'curto'], longo: ['combate', 'curto', 'longo'] }[quando] || [];
    let n = 0;
    for (const { l } of cadaLinha(state)) if (l.quando === 'usos' && vale.includes(l.usosPor || 'combate') && (l.gastos || l.ativa)) { l.gastos = 0; l.ativa = false; n++; }
    if (state.situacao?.equilibrio) { delete state.situacao.equilibrio; n++; }
    return n;
  }

  /* ------------------------------------------------------------ fontes do personagem
     c = { state, level, tem(id), set, recurso(sourceAbilityId) } — montado pelo motor. */
  function fontes(c) {
    const out = [], sit = c.state.situacao || {};
    const por = (id, nome, origem, r) => {
      for (const f of [].concat(r || [])) {
        const x = { ...f, id: f.sub ? `${id}:${f.sub}` : id, nome, origem };
        if (f.elemento) { x.chave = 'elem:' + f.elemento; x.chip = 'Ataque ' + nomeElemento(f.elemento, f.elementoNome).toLowerCase(); }
        x.ligado = !x.chave || !!sit[x.chave];
        out.push(x);
      }
    };
    for (const [id, fn] of Object.entries(TALENTOS)) if (c.tem(id)) por('talento:' + id, c.nomeTalento(id), 'Talento', fn(c));
    for (const t of c.state.talents || []) {
      const el = t.talentId === 'adepto-elemental' && elementoDe(t.params?.element);
      // Escolher o mesmo elemento duas vezes não soma de novo (talento-acumulo.json: parameterized).
      if (el && !out.some(x => x.id === 'talento:adepto:' + el)) por('talento:adepto:' + el, 'Adepto Elemental', 'Talento', { elemento: el, elementoNome: t.params.element, soma: [{ em: 'dano', v: porNivel(c.level, ESCALA_DANO) }] });
    }
    for (const a of c.set?.passives || []) if (PASSIVAS[a.id]) por('passiva:' + a.id, a.name, 'Passiva', PASSIVAS[a.id](c));
    for (const { tipo, it, vale } of itensComLinhas(c.state)) {
      if (!vale) continue;
      for (const l of it.bonus.slice(0, LIMITE_LINHAS)) {
        if (!l || !Array.isArray(l.em)) continue;
        const usos = l.quando === 'usos', cena = l.quando === 'cena' || usos, escolha = l.quando === 'escolha';
        const contador = usos && !l.em.length; // só conta os usos (efeito que não é número)
        if (!contador && !termos(l.valor)) continue;
        const daArma = tipo === 'arma' ? it.id : tipo === 'heranca' && (c.state.weapons || []).some(w => w.id === it.arma) ? it.arma : null;
        out.push({
          id: `item:${it.id || tipo}:${l.id}`, nome: l.nome || it.name || NOME_TIPO[tipo], origem: it.name || NOME_TIPO[tipo],
          item: { tipo, id: it.id || '', linha: l.id }, somenteArma: daArma,
          soma: l.em.map(em => ({ em, v: l.valor, ...(em === 'pericia' && l.pericia ? { pericia: l.pericia } : {}) })),
          ...(cena ? { chave: `linha:${it.id || tipo}:${l.id}`, chip: l.nome || it.name } : {}),
          ...(escolha ? { escolha: { alt: l.alt || 'outra coisa', usaAlt: !!l.usaAlt } } : {}),
          ...(usos ? { usos: { restam: restam(l), max: maxUsos(l), por: l.usosPor || 'combate' }, gastaEm: l.em.includes('dano') ? ['dano'] : l.em.includes('d20') ? null : l.em } : {}),
          ligado: escolha ? !l.usaAlt : cena ? !!l.ativa : true
        });
      }
    }
    return out;
  }

  /* ------------------------------------------------------------ soma
     tipo: ver "em" no catálogo. o = { arma: w, pericia: nome }. Devolve a parte fixa e os dados, com os nomes. */
  function somar(c, tipo, o = {}) {
    const r = { num: 0, porDado: 0, partes: [], dados: [], vantagem: [], chaves: [], fora: [], dobra: null };
    const w = o.arma || null, elArma = w?.elemento || '';
    for (const f of o.fontes || fontes(c)) {
      const meus = (f.soma || []).filter(s => s.em === tipo && (!s.pericia || s.pericia === o.pericia));
      const vant = (f.vantagem || []).includes(tipo);
      if (!meus.length && !vant) continue;
      // Ataque e dano escritos numa arma são só daquela arma.
      if (f.somenteArma && ['ataque', 'dano', 'critico'].includes(tipo) && f.somenteArma !== w?.id) continue;
      const ligado = f.ligado || (!!f.elemento && f.elemento === elArma);
      if (!ligado) continue;
      if (w && f.arma) { const porque = f.arma(w); if (porque) { r.fora.push({ nome: f.nome, porque }); continue; } }
      if (vant) r.vantagem.push(f.nome);
      if (f.dobra) r.dobra = { nome: f.nome, recurso: f.dobra };
      for (const s of meus) {
        if (s.porDado) { r.porDado += Number(s.v) || 0; r.partes.push({ nome: f.nome, valor: Number(s.v) || 0, porDado: true }); continue; }
        const { num, dados } = typeof s.v === 'number' ? { num: s.v, dados: '' } : separar(s.v);
        if (num) { r.num += num; r.partes.push({ nome: f.nome, valor: num, origem: f.origem }); }
        if (dados) r.dados.push({ nome: f.nome, valor: dados, origem: f.origem });
      }
      // Uso limitado: gasta na rolagem que usou; em ataque e dano, só no dano (errar não gasta).
      if (f.chave && (f.uma || (f.usos && (!f.gastaEm || f.gastaEm.includes(tipo))))) r.chaves.push(f.chave);
    }
    return r;
  }

  /* ------------------------------------------------------------ botões de "Situação agora": um por chave */
  function botoes(c, fs = fontes(c)) {
    const m = new Map();
    for (const f of fs) {
      // Bônus que só nasce de um gasto de acúmulo aparece depois de gasto.
      if (!f.chave || (f.soGasto && !f.ligado)) continue;
      const b = m.get(f.chave) || { chave: f.chave, rotulo: f.chip, ligado: f.ligado, soma: [], fontes: [], notas: [], uma: !!f.uma, item: f.item || null, usos: f.usos || null };
      b.soma.push(...f.soma.map(s => ({ ...s })));
      (f.vantagem || []).forEach(v => b.soma.push({ em: v, vantagem: true }));
      b.fontes.push(f.nome);
      if (f.nota && !b.notas.includes(f.nota)) b.notas.push(f.nota);
      m.set(f.chave, b);
    }
    return [...m.values()];
  }

  window.FichaBonus = { ACUMULOS, RECURSOS, ativo, gastar, recarregar, restam, maxUsos, semRolagem, cadaLinha, fontes, somar, botoes, termos, separar, limpa, elementoDe, ELEMENTOS, PERICIAS, LIMITE_LINHAS, itensComLinhas };
})();
