/* Busca do Guia (29/12/2026): sinônimos, erro de digitação e a regra certa na frente.
   O motor (app-v24.js) desenha a lista; aqui só se decide o que entra e em que ordem.
   - ATALHOS: assunto que a pessoa digita → seção que responde. Só seções que já existem no Guia.
   - SINONIMOS: palavras que valem uma pela outra.
   - Sem resultado: corrige a palavra pela mais parecida do próprio Guia e avisa o que procurou. */
(() => {
  'use strict';
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const ATALHOS = [
    ['combate/morte', ['morrer', 'morri', 'morte', 'morto', '0 de hp', '0 hp', 'zero hp', 'zero de vida', 'ressuscitar', 'reviver', 'ressurreicao', 'teste contra a morte', 'testes contra a morte', 'estabilizar']],
    ['personagem/recursos', ['hp', 'vida', 'pontos de vida', 'energia', 'sanidade', 'loucura', 'insanidade', 'status', 'mana']],
    ['personagem/descanso', ['descansar', 'descanso', 'descanso curto', 'descanso longo', 'dormir', 'recuperar energia', 'recuperar vida', 'recuperar hp']],
    ['personagem/criacao', ['atributo', 'atributos', 'pontos de atributo', 'criar personagem', 'criar ficha', 'forca', 'destreza', 'constituicao', 'inteligencia']],
    ['personagem/d20', ['dado', 'dados', 'd20', 'vantagem', 'desvantagem', 'dt', 'classe de dificuldade', 'fortuna']],
    ['personagem/prof', ['proficiencia', 'expertise', 'bp', 'bonus de proficiencia']],
    ['personagem/treinos', ['treino', 'treinar', 'treinamento', 'estaca', 'estacas']],
    ['personagem/talentos', ['talento', 'talentos', 'ataque extra']],
    ['personagem/pericias', ['pericia', 'pericias', 'skill', 'skills']],
    ['personagem/legados', ['legado', 'legados', 'dois deuses']],
    ['personagem/reclamacao', ['reclamacao', 'reclamado', 'ser reclamado', 'indefinido']],
    ['personagem/herancas', ['heranca', 'herancas']],
    ['personagem/limite-de-uso', ['limite de uso', 'usos por missao', 'quantas vezes posso usar']],
    ['combate/turno', ['turno', 'acao', 'acoes', 'acao livre', 'acao bonus', 'reacao', 'deslocamento', 'andar', 'correr', 'disparada', 'usar pocao']],
    ['combate/rolagens', ['iniciativa', 'ataque', 'atacar', 'defesa', 'resistencia', 'rolagem', 'rolagens', 'teste']],
    ['combate/habilidades', ['usar habilidade', 'usar habilidades', 'buff', 'debuff', 'custo de energia']],
    ['combate/manobras', ['agarrar', 'agarrao', 'empurrar', 'derrubar', 'desarmar', 'cobertura', 'manobra', 'manobras', 'imobilizar']],
    ['combate/furtividade', ['furtividade', 'esconder', 'se esconder', 'stealth', 'percepcao passiva', 'surpresa']],
    ['combate/quedas', ['queda', 'quedas', 'cair', 'dano de queda']],
    ['combate/pvp', ['critico', 'acerto critico', 'falha critica', 'pvp', 'x1', 'duelo', '20 natural', '1 natural']],
    ['combate/monstros', ['monstro', 'monstros', 'dano base', 'ca', 'metal sagrado']],
    ['combate/condicoes', ['condicao', 'condicoes', 'status negativo', 'status negativos']],
    ['cursus/hierarquia', ['fama', 'cargo', 'cargos', 'pretor', 'centuriao', 'hierarquia', 'patente', 'legionario']],
    ['cursus/economia', ['dinheiro', 'denario', 'denarios', 'aureo', 'aureos', 'salario', 'trabalho', 'trabalhos', 'emprego', 'moeda', 'pesquisador', 'pesquisador arcano']],
    ['crafting/forja', ['forja', 'forjar', 'arma', 'armas', 'minerio', 'metal']],
    ['crafting/alquimia', ['alquimia', 'pocao', 'pocoes', 'veneno']],
    ['crafting/runas', ['runa', 'runas']],
    ['familiares/familiares', ['familiar', 'familiares', 'pet', 'mascote', 'montaria', 'pegaso']],
    ['magia/circulos', ['circulo', 'circulos', 'custo de magia', 'custo das magias']],
    ['magia/aprendizado', ['aprender magia', 'aprender magias', 'estudar magia']],
    ['magia/magicos', ['magia', 'magias', 'quem pode usar magia', 'personagem magico']],
    ['magia/concentracao', ['concentracao', 'perder concentracao']],
    ['magia/cantrips', ['cantrip', 'cantrips', 'truque', 'truques', 'escolas de magia']],
    ['magia/rituais', ['ritual', 'rituais']],
    ['deuses/arvore-habilidades', ['arvore de habilidades', 'kit', 'kits', 'poderes']],
    ['deuses/devocao-divina', ['devocao', 'devoto', 'trocar de deus', 'patrono']],
    ['extras/tempo-duodecima', ['tempo', 'idade', 'aniversario', 'passagem do tempo', 'que ano e']],
    ['roma-hoje/regras-acampamento', ['regras', 'regras do acampamento', 'toque de recolher', 'rotina']],
    ['roma-hoje/coortes', ['coorte', 'coortes']],
    ['roma-hoje/probatio', ['probatio', 'probatii', 'periodo probatorio', 'novato', 'recem chegado', 'entrar na coorte', 'apadrinhamento', 'apadrinhar', 'padrinho', 'efetivacao']],
    ['cursus/ars-magna', ['ars magna', 'turris', 'turris ter maximus', 'magista', 'magistas', 'mago', 'magos', 'reitor', 'reitoria', 'aprendiz', 'filiacao', 'carreira academica']],
    ['extras/bolsa-decimus', ['casa', 'moradia', 'aluguel', 'bolsa decimus']]
  ];
  const SINONIMOS = [
    ['morrer', 'morte', 'morto'], ['vida', 'hp', 'vitalidade'], ['cura', 'curar', 'recupera'], ['pocao', 'elixir'],
    ['dinheiro', 'denario', 'aureo'], ['treino', 'treinamento', 'estaca'], ['critico', 'critica'], ['medo', 'apavorado', 'amedrontado'],
    ['raio', 'eletrico', 'trovao'], ['fogo', 'flamejante', 'chama'], ['gelo', 'frio', 'congelante'], ['veneno', 'venenoso', 'envenenado'],
    ['cego', 'cegueira'], ['invisivel', 'invisibilidade'], ['voar', 'voo'], ['esconder', 'furtividade'], ['loucura', 'sanidade'],
    ['agarrao', 'agarrar', 'agarrado'], ['stun', 'atordoado', 'atordoar'], ['pet', 'familiar']
  ];
  const VAZIAS = new Set('a o as os e de da do das dos em no na nos nas um uma uns umas para pra pro com por que qual quais como se eu meu minha quando quanto quanta quantos quantas ser ter posso pode'.split(' '));
  const SIN = new Map();
  for (const g of SINONIMOS) for (const p of g) SIN.set(p, [...new Set([...(SIN.get(p) || []), ...g])]);
  const ATALHO = new Map();
  for (const [alvo, frases] of ATALHOS) for (const f of frases) if (!ATALHO.has(f)) ATALHO.set(f, alvo);

  const letra = c => c >= 'a' && c <= 'z' || c >= '0' && c <= '9';
  // Posição do termo. Palavra curta (até 3 letras) só vale no começo de uma palavra: "xp" não acha "expertise".
  function onde(hay, t, de = 0) {
    let i = hay.indexOf(t, de);
    if (t.length > 3) return i;
    while (i > 0 && letra(hay[i - 1])) i = hay.indexOf(t, i + 1);
    return i;
  }
  const hayDe = item => {
    // Guardado no próprio registro: normalizar milhares de textos a cada tecla custava até 200 ms no celular.
    const base = item.title + ' ' + item.text;
    if (item._hayDe !== base) { item._hay = norm(base); item._hayDe = base; }
    return item._hay;
  };
  const alternativas = t => SIN.get(t) || [t];

  // Distância entre palavras (troca, falta, sobra e letras vizinhas invertidas), com teto.
  function distancia(a, b, teto) {
    if (Math.abs(a.length - b.length) > teto) return teto + 1;
    let p2 = null, p1 = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const l = [i]; let menor = i;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(p1[j] + 1, l[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        l.push(v); if (v < menor) menor = v;
      }
      if (menor > teto) return teto + 1;
      p2 = p1; p1 = l;
    }
    return p1[b.length];
  }
  // Palavras do Guia, com quantas vezes aparecem. Montado só quando a busca não acha nada.
  let vocab = null, vocabDe = 0;
  function vocabulario(indice) {
    if (vocab && vocabDe === indice.length) return vocab;
    vocab = new Map(); vocabDe = indice.length;
    const somar = (txt, n) => { for (const p of txt.match(/[a-z]{4,}/g) || []) vocab.set(p, (vocab.get(p) || 0) + n); };
    for (const x of indice) { somar(hayDe(x), 1); somar(norm(x.title), 20); }
    for (const f of ATALHO.keys()) somar(f, 50);
    return vocab;
  }
  function corrigir(t, indice) {
    if (t.length < 4) return null;
    const teto = t.length >= 7 ? 2 : 1;
    let melhor = null;
    for (const [p, n] of vocabulario(indice)) {
      const d = distancia(t, p, teto);
      if (d > teto || !d) continue;
      const nota = d * 10 + (p[0] === t[0] ? 0 : 6) - Math.min(8, Math.log2(n + 1));
      if (!melhor || nota < melhor.nota) melhor = { p, nota };
    }
    return melhor?.p || null;
  }

  function nota(item, q, tokens, hay) {
    const carta = !!(item.deity && item.anchor !== item.deity);
    const cheio = norm(item.title), proprio = carta && cheio.includes(' — ') ? cheio.split(' — ').slice(1).join(' — ') : cheio;
    let n = 0, noTitulo = 0;
    for (const t of tokens) {
      if (onde(cheio, t) >= 0) { n += 8; noTitulo++; }
      else if (alternativas(t).some(s => onde(cheio, s) >= 0)) { n += 4; noTitulo++; }
      else n += onde(hay, t) >= 0 ? 1 : 0;
    }
    if (proprio === q) n += 24; else if (proprio.startsWith(q)) n += 9; else if (tokens.length > 1 && cheio.includes(q)) n += 6;
    let freq = 0;
    for (let i = onde(hay, q); i >= 0 && freq < 10; i = onde(hay, q, i + q.length)) freq++;
    n += freq;
    if (!item.deity) n += /^magia-/.test(item.anchor || '') ? 2 : 5; else if (!carta) n += 3;
    // Várias palavras: juntas no texto valem mais; espalhadas por um texto longo, quase nada.
    let juntas = tokens.length < 2 || noTitulo === tokens.length;
    if (!juntas) {
      const [a, ...resto] = tokens, vistas = tokens.map(alternativas);
      for (const s of vistas[0]) for (let i = onde(hay, s), k = 0; i >= 0 && k < 40 && !juntas; i = onde(hay, s, i + 1), k++) {
        const trecho = hay.slice(Math.max(0, i - 90), i + 110);
        juntas = resto.every((_, j) => vistas[j + 1].some(x => onde(trecho, x) >= 0));
      }
      if (juntas) n += 6;
    }
    return { n, juntas };
  }
  function procurar(indice, q, tokens) {
    const achados = [];
    for (const item of indice) {
      const hay = hayDe(item);
      if (!tokens.every(t => alternativas(t).some(s => onde(hay, s) >= 0))) continue;
      const r = nota(item, q, tokens, hay);
      achados.push({ ...item, score: r.n, juntas: r.juntas });
    }
    return achados;
  }
  const palavras = q => { const t = q.split(/[^a-z0-9]+/).filter(Boolean), u = t.filter(x => !VAZIAS.has(x)); return u.length ? u : t; };

  function buscar(indice, bruto) {
    let q = norm(bruto).trim().replace(/\s+/g, ' '), tokens = palavras(q), aviso = '';
    if (!tokens.length) return { itens: [], termos: [], aviso };
    let achados = ATALHO.has(q) ? procurar(indice, q, tokens) : procurar(indice, tokens.length > 1 ? q : tokens[0], tokens);
    if (!achados.length && !ATALHO.has(q)) {
      const novos = tokens.map(t => indice.some(x => onde(hayDe(x), t) >= 0) ? t : corrigir(t, indice) || t);
      if (novos.join(' ') !== tokens.join(' ')) {
        const outros = procurar(indice, novos.join(' '), novos);
        if (outros.length) { achados = outros; tokens = novos; q = novos.join(' '); aviso = `Mostrando resultados para “${q}”.`; }
      }
    }
    // Só palavras soltas, longe umas das outras: mostra, mas avisa.
    if (tokens.length > 1) {
      const juntas = achados.filter(x => x.juntas);
      if (juntas.length) achados = juntas;
      else if (achados.length) { achados = achados.slice(0, 200); aviso ||= 'Nenhum texto usa essas palavras juntas. O mais próximo:'; }
    }
    const alvo = ATALHO.get(q) || ATALHO.get(tokens.join(' '));
    if (alvo) {
      const [pagina, ancora] = alvo.split('/');
      const i = achados.findIndex(x => x.page === pagina && x.anchor === ancora);
      const item = i >= 0 ? achados[i] : indice.find(x => x.page === pagina && x.anchor === ancora);
      // Um título igual ao que foi digitado (uma magia, uma condição) continua na frente do atalho.
      if (item) { if (i >= 0) achados.splice(i, 1); achados.push({ ...item, score: 27 }); }
    }
    achados.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
    // Um deus não toma a lista inteira: depois de 4 cartas do mesmo deus, as próximas descem para o fim.
    const porDeus = new Map(), antes = [], depois = [];
    for (const x of achados) {
      if (!(x.deity && x.anchor !== x.deity)) { antes.push(x); continue; }
      const n = (porDeus.get(x.deity) || 0) + 1; porDeus.set(x.deity, n);
      (n <= 4 ? antes : depois).push(x);
    }
    return { itens: [...antes, ...depois].slice(0, 30), termos: [...new Set(tokens.flatMap(alternativas))], aviso };
  }
  window.GuiaBusca = { buscar, ATALHOS };
})();
