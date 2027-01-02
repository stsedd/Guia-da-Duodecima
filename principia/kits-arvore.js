/* ==========================================================================
   GUIA DA DUODÉCIMA · Árvores de Habilidades (kits divinos, sistema H1–H10)

   Fonte: data/kits.json do Duodécima Core (gerado da Oficina de Kits Divinos por
   scripts/kits/build.cjs). O core-bridge chama KitsArvore.html() ao montar cada
   deus; sem este arquivo (index.html clássico), o Guia mostra o kit antigo.

   Uma única marcação serve a todas as larguras (container queries em kits-arvore.css):
   - Janela larga: mapa com as trilhas em colunas e H1–H10 em linhas. Passar o mouse
     destaca a carta e liga com fios o que ela pede (âmbar) e o que ela libera (verde);
     clicar abre a habilidade inteira num pop-up, com anterior/próxima.
   - Janela média: o mesmo mapa, com rolagem lateral; as trilhas no topo levam à coluna.
   - Celular: escolhe-se uma trilha nas pílulas; as cartas aparecem agrupadas por H e
     abrem ali mesmo, em sequência (é um <details>).
   As cores seguem os tokens do Guia (.content) e, por isso, o tema de cor do site.
   ========================================================================== */
(() => {
  'use strict';

  // Teste local: principia.html?core=local lê o Core servido em localhost:5179 (só em localhost).
  try {
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      if (/[?&]core=local\b/.test(location.search)) sessionStorage.setItem('duo_core_local', '1');
      if (sessionStorage.getItem('duo_core_local')) window.DUODECIMA_CORE_BASE_OVERRIDE = 'http://localhost:5179';
    }
  } catch {}

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Os textos dos kits guardam as quebras de linha da Oficina (listas, subtítulos).
  const br = s => esc(s).replace(/\n/g, '<br>');
  // Acúmulos já separados em linhas no Core viram blocos (principia/ficha/texto.js).
  const rico = (s, cls) => window.FichaTexto?.emLinhas?.(s) ? `<div class="${cls}">${window.FichaTexto.formatar(s)}</div>` : `<p${cls ? ` class="${cls}"` : ''}>${br(s)}</p>`;
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const reduzido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LARGO = 640;   // mesma quebra do CSS (@container)
  const ATRIB = { fe: 'Fé', car: 'Carisma', int: 'Inteligência', des: 'Destreza', con: 'Constituição', for: 'Força', sab: 'Sabedoria' };
  const ACESSO = {
    teste: { l: 'Teste de aplicação', t: 'Para jogar com esta prole, é preciso passar pelo teste de aplicação.' },
    vip: { l: 'VIP', t: 'Prole reservada ao VIP.' },
    livre: { l: 'Livre', t: 'Qualquer jogador pode escolher esta prole.' },
    fechado: { l: 'Fechada', t: 'Fechada para novos personagens.' }
  };
  const LIMITE = /limite de uso/i;
  const ICO = {
    elo: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 014 4l-1 1M9 11.5l-1 1a2.8 2.8 0 01-4-4l1-1"/></svg>',
    seta: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>',
    fechar: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>'
  };

  let KITS = null;              // data/kits.json
  let porDeus = new Map();      // id ou apelido (normalizado) → deus do kits.json

  function usar(kits) {
    if (!kits || KITS === kits) return;
    KITS = kits;
    porDeus = new Map();
    for (const d of kits.deities || []) for (const a of [d.id, ...(d.aliases || [])]) porDeus.set(norm(a), d);
  }
  const deusDe = core => (core && core.id && (porDeus.get(norm(core.id)) || (core.aliases || []).map(a => porDeus.get(norm(a))).find(Boolean))) || null;
  const casa = s => (KITS?.progression || []).find(p => p.slot === s) || null;
  const limiteP = k => k.passiveLimit || KITS.rules.passives;

  /* ---------------------------------------------------------------- pré-requisitos */
  function idsDiretos(g, out = []) {
    if (!g) return out;
    for (const x of g.items) {
      if (x.items) idsDiretos(x, out);
      else if (x.ability && !x.deity) out.push(x.ability);
    }
    return out;
  }
  const nomeTrilha = (k, id) => k.domains.find(t => t.id === id)?.label || id;
  // Cor da trilha: seis tons do tema, na ordem das trilhas do deus.
  const trilhaN = (k, id) => (Math.max(0, k.domains.findIndex(t => t.id === id)) % 6) + 1;
  function textoReq(k, g, porId) {
    const item = x => {
      if (x.items) return '(' + textoReq(k, x, porId) + ')';
      if (x.domain) return `${x.count} ${x.count === 1 ? 'habilidade' : 'habilidades'} de ${nomeTrilha(k, x.domain)}`;
      if (x.deity) {
        const outro = KITS.deities.find(d => d.id === x.deity);
        return `${outro?.abilities.find(a => a.id === x.ability)?.name || x.ability} (${outro?.name || x.deity})`;
      }
      return porId.get(x.ability)?.name || x.name || x.ability;
    };
    return g.items.map(item).join(g.op === 'E' ? ' e ' : ' ou ');
  }

  /* ---------------------------------------------------------------- texto de uma carta */
  const chipCarta = (k, o) => `<button type="button" class="kt-chip kt-chip--ir" data-kt-ir="${esc(o.id)}" style="--kt-c:var(--kt-c${trilhaN(k, o.domain)})"><i aria-hidden="true"></i>${esc(o.name)}<small>${o.kind === 'passive' ? 'Passiva' : o.slot ? 'H' + o.slot : 'Extra'}</small></button>`;
  function corpo(k, a, porId, libera) {
    const p = a.slot ? casa(a.slot) : null;
    const meta = [
      a.kind === 'passive' ? 'Passiva' : a.slot ? 'Ativa' : 'Ativa extra',
      a.slot ? `H${a.slot} · nível ${p?.level ?? a.level ?? '—'}` : '',
      a.cost ? `${a.cost} de Energia` : '',
      a.minLevel ? `A partir do nível ${a.minLevel}` : '',
      a.kind === 'active' && !a.slot ? 'Todo filho tem' : ''
    ].filter(Boolean);
    const efeito = a.mode === 'tres'
      ? `<div class="kt-estacas">${(a.stakes || []).map((t, i) => t ? `<div class="kt-estaca"><span><b>${esc(KITS.rules.stakes[i])}</b>estacas</span>${rico(t, '')}</div>` : '').join('')}</div>`
      : a.effect ? rico(a.effect, 'kt-efeito') : '';
    const tudo = [a.effect, ...(a.stakes || [])].join(' ');
    const reqItem = x => {
      if (x.ability && !x.deity && porId.has(x.ability)) return chipCarta(k, porId.get(x.ability));
      return `<span class="kt-chip">${esc(textoReq(k, x.items ? x : { op: 'OU', items: [x] }, porId))}</span>`;
    };
    const reqTit = a.prereq ? (a.prereq.items.length === 1 ? 'Requer' : a.prereq.op === 'E' ? 'Requer todas' : 'Requer uma destas') : '';
    const bloco = (tit, conteudo, cls) => `<div class="kt-bloco ${cls}"><small>${tit}</small><div class="kt-chips">${conteudo}</div></div>`;
    const ex = (a.incompatible || []).map(id => porId.get(id)).filter(Boolean);
    return `<div class="kt-corpo">
      <div class="kt-meta">${meta.map(m => `<span>${esc(m)}</span>`).join('')}</div>
      ${a.summary ? `<p class="kt-desc">${br(a.summary)}</p>` : ''}
      ${efeito}
      ${a.overcharge ? `<div class="kt-sobre"><small>Sobrecarga · +${esc(a.overcharge.cost)} de Energia</small><p>${br(a.overcharge.effect || '')}</p>${a.overcharge.condition ? `<p class="kt-sobre-cd">Depois: ${esc(a.overcharge.condition)}</p>` : ''}</div>` : ''}
      ${LIMITE.test(tudo) ? '<p class="kt-lembrete">Limite de uso: por missão, metade do seu bônus de proficiência, arredondada para cima, a menos que o texto diga outro número.</p>' : ''}
      ${a.prereq || libera.length || ex.length ? `<div class="kt-relacoes">
        ${a.prereq ? bloco(reqTit, a.prereq.items.map(reqItem).join(''), 'kt-bloco--req') : ''}
        ${libera.length ? bloco('Libera', libera.map(o => chipCarta(k, o)).join(''), 'kt-bloco--lib') : ''}
        ${ex.length ? bloco('Não combina com', ex.map(o => chipCarta(k, o)).join(''), 'kt-bloco--ex') : ''}
      </div>` : ''}
    </div>`;
  }

  /* ---------------------------------------------------------------- o kit de um deus */
  function html(coreDeus) {
    const k = deusDe(coreDeus);
    if (!k) return null;
    const slug = String(coreDeus.id).replace(/[^a-z0-9-]/gi, '');
    const porId = new Map(k.abilities.map(a => [a.id, a]));
    const libera = new Map();
    for (const a of k.abilities) for (const id of idsDiretos(a.prereq)) {
      if (!libera.has(id)) libera.set(id, []);
      libera.get(id).push(a);
    }
    const trilhas = k.domains;
    const lim = limiteP(k);
    const linhas = [{ chave: 'p', rot: 'Passivas', sub: `até ${lim}` }]
      .concat(KITS.progression.map(p => ({ chave: p.slot, rot: `H${p.slot}`, sub: `nível ${p.level}`, custo: p.cost })));
    if (k.abilities.some(a => a.kind === 'active' && !a.slot)) linhas.push({ chave: 'x', rot: 'Extra', sub: 'todo filho tem' });
    const cartas = (lin, t) => k.abilities.filter(a => a.domain === t.id && (lin.chave === 'p' ? a.kind === 'passive' : lin.chave === 'x' ? a.kind === 'active' && !a.slot : a.kind === 'active' && a.slot === lin.chave));
    const carta = a => {
      const pr = idsDiretos(a.prereq);
      const sub = a.kind === 'passive' ? (a.minLevel ? `Passiva · nível ${a.minLevel}+` : 'Passiva') : !a.slot ? 'Extra' : `H${a.slot} · ${a.cost} En`;
      return `<details class="kt-carta searchable" id="${esc(slug)}-kit-${esc(a.id)}" data-title="${esc(coreDeus.name)} — ${esc(a.name)}" data-kt-id="${esc(a.id)}" data-kt-t="${trilhas.findIndex(t => t.id === a.domain) + 1}"${pr.length ? ` data-kt-pr="${esc(pr.join(' '))}"` : ''}${a.incompatible ? ` data-kt-ex="${esc(a.incompatible.join(' '))}"` : ''} style="--kt-c:var(--kt-c${trilhaN(k, a.domain)})">
        <summary><span class="kt-nome">${esc(a.name)}</span><span class="kt-sub"><span class="kt-sub-trilha">${esc(nomeTrilha(k, a.domain))}</span><span>${esc(sub)}</span></span>${a.prereq ? `<span class="kt-elo" title="Tem pré-requisito">${ICO.elo}</span>` : ''}<span class="kt-abre" aria-hidden="true">${ICO.seta}</span></summary>
        ${corpo(k, a, porId, libera.get(a.id) || [])}
      </details>`;
    };
    const grade = linhas.map(lin => {
      const sep = lin.chave === (KITS.rules.fixedTrainingSlots + 1)
        ? `<div class="kt-sep"><span>De H${lin.chave} em diante, as ativas crescem por estacas</span><b>${KITS.rules.stakes.join(' · ')}</b></div>` : '';
      const celulas = trilhas.map((t, i) => `<div class="kt-cel" data-kt-t="${i + 1}">${cartas(lin, t).map(carta).join('')}</div>`).join('');
      return `${sep}<div class="kt-linha" data-kt-h="${lin.chave}"><div class="kt-rot${lin.chave === 'p' ? ' kt-rot--p' : ''}"><b>${esc(lin.rot)}</b><small>${esc(lin.sub)}</small>${lin.custo ? `<small>${lin.custo} de Energia</small>` : ''}</div>${celulas}</div>`;
    }).join('');
    const acesso = ACESSO[k.access] || ACESSO.livre;
    const ativas = k.abilities.filter(a => a.kind === 'active' && a.slot).length;
    const passivas = k.abilities.filter(a => a.kind === 'passive').length;
    const conta = t => k.abilities.filter(a => a.domain === t.id).length;
    // Trilhas só da prole (noLegacy no Core): não entram por legado; o aviso e o cabeçalho da trilha dizem isso.
    const soProle = trilhas.filter(t => t.noLegacy);
    return `<div class="kt" data-kt-deus="${esc(k.id)}" style="--kt-cols:${trilhas.length}">
      <header class="kt-cab">
        <div class="kt-cab-txt">
          <span class="kt-kicker">Kit · Árvore de Habilidades</span>
          <h3 class="kt-h">Habilidades de ${esc(coreDeus.name)}</h3>
          <p class="kt-lead">Cada filho monta o próprio kit: <strong>10 ativas</strong>, uma a cada marco de H1 a H10, e até <strong>${lim} passivas</strong>, seguindo as trilhas, os pré-requisitos e as exclusividades. <span class="kt-so-largo">Passe o mouse sobre uma carta para ver o que ela pede e o que ela libera; clique para ler a habilidade inteira.</span><span class="kt-so-estreito">Escolha uma trilha e toque numa carta para ler a habilidade.</span></p>
          <div class="kt-acoes"><a class="kt-btn" href="#page:deuses:arvore-habilidades">Como funciona a árvore</a><button class="kt-btn kt-btn--pri" type="button" data-app="minhaficha">Montar na ficha</button></div>
        </div>
        <div class="kt-cab-lado">
          <dl class="kt-numeros"><div><dt>Ativas</dt><dd>${ativas}</dd></div><div><dt>Passivas</dt><dd>${passivas}</dd></div><div><dt>Trilhas</dt><dd>${trilhas.length}</dd></div></dl>
          <div class="kt-tags">
            <span class="kt-tag kt-tag--${esc(k.access)}" title="${esc(acesso.t)}">${esc(acesso.l)}</span>
            ${k.castingAttribute ? `<span class="kt-tag">Conjuração · ${esc(ATRIB[k.castingAttribute] || k.castingAttribute)}</span>` : ''}
            ${(k.resources || []).map(r => `<span class="kt-tag">${esc(r)}</span>`).join('')}
          </div>
        </div>
      </header>
      ${k.accessNote ? `<p class="kt-aviso">${esc(k.accessNote)}</p>` : ''}
      ${soProle.length ? `<p class="kt-aviso"><strong>Só da prole.</strong> ${soProle.length > 1 ? 'As trilhas' : 'A trilha'} ${soProle.map(t => `<b>${esc(t.label)}</b>`).join(' e ')} ${soProle.length > 1 ? 'são exclusivas' : 'é exclusiva'} dos filhos de ${esc(coreDeus.name)}: não vem por legado, nem nas trocas do Legado direto nem no Legado composto.</p>` : ''}
      <div class="kt-barra">
        <nav class="kt-filtros" aria-label="Trilhas de ${esc(coreDeus.name)}">
          <button type="button" class="kt-pill kt-pill--todas" data-kt-f="todas" aria-pressed="false">Todas</button>
          ${trilhas.map((t, i) => `<button type="button" class="kt-pill" data-kt-f="${i + 1}" aria-pressed="false" style="--kt-c:var(--kt-c${trilhaN(k, t.id)})"><i aria-hidden="true"></i>${esc(t.label)}<small>${conta(t)}</small></button>`).join('')}
        </nav>
        <div class="kt-legenda" aria-hidden="true"><span><i class="kt-l kt-l--req"></i>Pede</span><span><i class="kt-l kt-l--lib"></i>Libera</span><span><i class="kt-l kt-l--ex"></i>Não combina</span><span><span class="kt-elo">${ICO.elo}</span>Tem pré-requisito</span></div>
      </div>
      <div class="kt-notas">${trilhas.map((t, i) => t.note ? `<p class="kt-nota" data-kt-t="${i + 1}" style="--kt-c:var(--kt-c${trilhaN(k, t.id)})"><b>${esc(t.label)}</b>${esc(t.note)}</p>` : '').join('')}</div>
      <div class="kt-mapa-scroll"><div class="kt-mapa">
        <svg class="kt-fios" aria-hidden="true"></svg>
        <div class="kt-linha kt-linha--cab"><div class="kt-canto"></div>${trilhas.map((t, i) => `<div class="kt-trilha" data-kt-t="${i + 1}" style="--kt-c:var(--kt-c${trilhaN(k, t.id)})"${t.note ? ` title="${esc(t.note)}"` : ''}><i aria-hidden="true"></i><b>${esc(t.label)}</b><small>${conta(t)} cartas${t.noLegacy ? ' · só da prole' : ''}</small></div>`).join('')}</div>
        ${grade}
      </div></div>
    </div>`;
  }

  /* Deuses do Core sem kit no sistema novo (Fama). */
  function semKit(coreDeus) {
    if (!KITS || deusDe(coreDeus)) return null;
    return `<div class="kt kt--sem"><p class="kt-aviso"><strong>Sem kit no sistema novo.</strong> ${esc(coreDeus.name)} ficou de fora da Árvore de Habilidades.</p></div>`;
  }

  /* ---------------------------------------------------------------- filtro por trilha */
  const largo = el => !!el && (el.closest('.kt')?.clientWidth || 0) >= LARGO;
  function filtrar(kt, f) {
    kt.dataset.ktSel = f;
    kt.querySelectorAll('.kt-pill').forEach(p => p.setAttribute('aria-pressed', String(p.dataset.ktF === f)));
    kt.querySelectorAll('.kt-carta,.kt-cel,.kt-trilha').forEach(c => c.classList.toggle('is-fora', f !== 'todas' && c.dataset.ktT !== f));
    kt.querySelectorAll('.kt-nota').forEach(n => n.classList.toggle('is-on', n.dataset.ktT === f));
    if (f !== 'todas' && largo(kt)) {
      const sc = kt.querySelector('.kt-mapa-scroll'), cab = kt.querySelector(`.kt-trilha[data-kt-t="${f}"]`);
      if (sc && cab && sc.scrollWidth > sc.clientWidth) {
        const alvo = cab.offsetLeft - (sc.clientWidth - cab.offsetWidth) / 2;
        sc.scrollTo({ left: Math.max(0, alvo), behavior: reduzido() ? 'auto' : 'smooth' });
      }
    }
  }

  /* ---------------------------------------------------------------- destaque e fios */
  function limpar(mapa) {
    mapa.querySelectorAll('.is-foco,.is-req,.is-lib,.is-ex').forEach(el => el.classList.remove('is-foco', 'is-req', 'is-lib', 'is-ex'));
    mapa.classList.remove('kt-mapa--foco');
    const svg = mapa.querySelector('.kt-fios');
    if (svg) svg.replaceChildren();
  }
  function fio(svg, de, para, tipo, base) {
    const a = de.getBoundingClientRect(), b = para.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const x1 = a.left + a.width / 2 - base.left, y1 = a.bottom - base.top;
    const x2 = b.left + b.width / 2 - base.left, y2 = b.top - base.top;
    const dy = Math.max(24, Math.abs(y2 - y1) / 2);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', `M${x1} ${y1} C${x1} ${y1 + dy} ${x2} ${y2 - dy} ${x2} ${y2}`);
    p.setAttribute('class', 'kt-fio kt-fio--' + tipo);
    svg.append(p);
    if (!reduzido()) {
      const n = p.getTotalLength();
      p.style.strokeDasharray = n;
      p.style.strokeDashoffset = n;
      requestAnimationFrame(() => requestAnimationFrame(() => { p.style.strokeDashoffset = '0'; }));
    }
  }
  function destacar(c) {
    const mapa = c.closest('.kt-mapa');
    if (!mapa || !largo(mapa) || c.classList.contains('is-foco')) return;
    limpar(mapa);
    const id = c.dataset.ktId;
    const pede = (c.dataset.ktPr || '').split(' ').filter(Boolean);
    const ex = (c.dataset.ktEx || '').split(' ').filter(Boolean);
    mapa.classList.add('kt-mapa--foco');
    c.classList.add('is-foco');
    const svg = mapa.querySelector('.kt-fios'), base = mapa.getBoundingClientRect();
    mapa.querySelectorAll('.kt-carta').forEach(o => {
      const oid = o.dataset.ktId;
      if (pede.includes(oid)) { o.classList.add('is-req'); if (svg) fio(svg, o, c, 'req', base); }
      if ((o.dataset.ktPr || '').split(' ').includes(id)) { o.classList.add('is-lib'); if (svg) fio(svg, c, o, 'lib', base); }
      if (ex.includes(oid)) o.classList.add('is-ex');
    });
  }
  const finoPonteiro = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Rolando com a roda, as cartas passam sob o ponteiro parado e disparam mouseover em série: enquanto a página
  // rola, o mapa só perde o destaque; fios e escurecimento voltam quando o mouse se mexe de verdade.
  let rolandoAte = 0;
  document.addEventListener('scroll', () => { rolandoAte = performance.now() + 200; }, { capture: true, passive: true });
  document.addEventListener('mouseover', ev => {
    if (!finoPonteiro() || modal) return;
    const c = ev.target.closest?.('.kt-carta');
    if (!c) return;
    if (performance.now() < rolandoAte) {
      const m = c.closest('.kt-mapa');
      if (m && m.classList.contains('kt-mapa--foco')) limpar(m);
      return;
    }
    destacar(c);
  });
  document.addEventListener('mouseout', ev => {
    if (modal) return;
    const c = ev.target.closest?.('.kt-carta');
    if (!c) return;
    const para = ev.relatedTarget?.closest?.('.kt-carta');
    if (para !== c) { const m = c.closest('.kt-mapa'); if (m && !para) limpar(m); }
  });
  document.addEventListener('focusin', ev => {
    const c = ev.target.closest?.('.kt-carta');
    if (c && !modal) destacar(c);
  });

  /* ---------------------------------------------------------------- pop-up */
  let modal = null, voltarPara = null, atual = null;
  function posicionar() {
    if (!modal) return;
    const win = modal._origem?.closest('.os-win');
    const r = win ? win.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
    Object.assign(modal.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    /* A janela (.os-win) tem contain:layout, então vira a referência do
       position:fixed: o left/top acima seria somado duas vezes. Mede onde o
       pop-up caiu e desconta a diferença (11/12/2026). */
    const m = modal.getBoundingClientRect();
    const dx = m.left - r.left, dy = m.top - r.top;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) Object.assign(modal.style, { left: (r.left - dx) + 'px', top: (r.top - dy) + 'px' });
  }
  function fechar() {
    if (!modal) return;
    const m = modal;
    const mapa = m._origem?.querySelector('.kt-mapa');
    modal = null; atual = null;
    document.removeEventListener('keydown', teclas, true);
    removeEventListener('resize', posicionar);
    if (mapa) limpar(mapa);
    m.classList.add('is-saindo');
    setTimeout(() => m.remove(), reduzido() ? 0 : 170);
    voltarPara?.focus?.({ preventScroll: true });
    voltarPara = null;
  }
  const H_ORDEM = { p: 0, x: 99 };
  function ordem(c) {
    const h = c.closest('.kt-linha')?.dataset.ktH;
    return (h in H_ORDEM ? H_ORDEM[h] : Number(h)) * 100 + Number(c.dataset.ktT || 0);
  }
  const vizinhas = kt => [...kt.querySelectorAll('.kt-carta')].filter(c => !c.classList.contains('is-fora')).sort((a, b) => ordem(a) - ordem(b));
  function navegar(d) {
    if (!modal || !atual) return;
    const lista = vizinhas(modal._origem);
    const prox = lista[(lista.indexOf(atual) + d + lista.length) % lista.length];
    if (prox) abrir(prox);
  }
  function teclas(ev) {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(); return; }
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); navegar(ev.key === 'ArrowRight' ? 1 : -1); return; }
    if (ev.key === 'Tab' && modal) {
      const f = [...modal.querySelectorAll('button,a[href]')];
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
      else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
    }
  }
  function abrir(c) {
    const kt = c.closest('.kt');
    const nomeDeus = c.closest('.deity-detail')?.dataset.title || '';
    if (!modal) {
      voltarPara = document.activeElement;
      modal = document.createElement('div');
      modal.className = 'kt-modal';
      modal.innerHTML = `<div class="kt-modal-fundo" data-kt-fechar></div>
        <article class="kt-modal-carta" role="dialog" aria-modal="true" aria-labelledby="ktModalTitulo">
          <header class="kt-modal-cab"><div><small class="kt-modal-kicker"></small><h3 id="ktModalTitulo"></h3></div><button type="button" class="kt-fechar" data-kt-fechar aria-label="Fechar">${ICO.fechar}</button></header>
          <div class="kt-modal-corpo"></div>
          <footer class="kt-modal-pe"><button type="button" class="kt-btn" data-kt-nav="-1"><span class="kt-vira">${ICO.seta}</span>Anterior</button><span class="kt-modal-pos"></span><button type="button" class="kt-btn" data-kt-nav="1">Próxima${ICO.seta}</button></footer>
        </article>`;
      modal._origem = kt;
      (c.closest('.content') || document.body).append(modal);
      document.addEventListener('keydown', teclas, true);
      addEventListener('resize', posicionar);
    }
    atual = c;
    modal._origem = kt;
    posicionar();
    const lista = vizinhas(kt);
    modal.style.setProperty('--kt-c', c.style.getPropertyValue('--kt-c'));
    modal.querySelector('.kt-modal-kicker').textContent = [nomeDeus, c.querySelector('.kt-sub-trilha')?.textContent].filter(Boolean).join(' · ');
    modal.querySelector('h3').textContent = c.querySelector('.kt-nome')?.textContent || '';
    const corpoEl = modal.querySelector('.kt-modal-corpo');
    corpoEl.innerHTML = c.querySelector('.kt-corpo')?.outerHTML || '';
    corpoEl.scrollTop = 0;
    modal.querySelector('.kt-modal-pos').textContent = `${lista.indexOf(c) + 1} de ${lista.length}`;
    if (!modal.contains(document.activeElement)) modal.querySelector('.kt-fechar').focus({ preventScroll: true });
    // O mapa por trás acompanha a carta aberta.
    const mapa = c.closest('.kt-mapa');
    if (mapa) { limpar(mapa); destacar(c); }
  }

  document.addEventListener('click', ev => {
    if (modal && ev.target.closest('[data-kt-fechar]')) { fechar(); return; }
    const nav = ev.target.closest('[data-kt-nav]');
    if (nav && modal) { navegar(Number(nav.dataset.ktNav)); return; }
    const pill = ev.target.closest('.kt-pill');
    if (pill) {
      const kt = pill.closest('.kt');
      const f = pill.dataset.ktF;
      // Na janela larga, clicar de novo na trilha marcada volta para todas.
      filtrar(kt, largo(kt) && kt.dataset.ktSel === f ? 'todas' : f);
      return;
    }
    const ir = ev.target.closest('[data-kt-ir]');
    if (ir) {
      ev.preventDefault();
      const kt = modal && modal.contains(ir) ? modal._origem : ir.closest('.kt');
      const alvo = kt?.querySelector(`.kt-carta[data-kt-id="${CSS.escape(ir.dataset.ktIr)}"]`);
      if (!alvo) return;
      if (alvo.classList.contains('is-fora') || (!largo(kt) && !kt.dataset.ktSel && alvo.dataset.ktT !== '1')) filtrar(kt, largo(kt) ? 'todas' : alvo.dataset.ktT);
      if (modal || largo(kt)) abrir(alvo);
      else { alvo.open = true; alvo.scrollIntoView({ block: 'start', behavior: reduzido() ? 'auto' : 'smooth' }); }
      return;
    }
    const sum = ev.target.closest('.kt-carta > summary');
    if (!sum) return;
    const c = sum.parentElement;
    if (!largo(c)) return;   // celular: o <details> abre no lugar
    ev.preventDefault();
    abrir(c);
  });

  /* ---------------------------------------------------------------- montagem sob demanda (11/12/2026)
     Com os 51 kits no HTML da página, Deuses tinha 73 mil elementos e 4 MB: abrir a aba travava o
     celular por mais de 1 s. Agora a página leva só um marcador por deus; o kit é montado quando a
     seção do deus aparece ou quando algo procura uma carta dele (link direto, pré-requisito, busca).
     A busca indexa todas as cartas a partir dos dados (indice()), sem precisar delas na página. */
  const GUARDADOS = new Map();   // slug do deus → { h, secId }
  let indiceCache = null;
  const conteudo = document.getElementById('content');
  const qsOriginal = conteudo ? conteudo.querySelector.bind(conteudo) : null;
  function hidratar(slug) {
    if (!qsOriginal || !GUARDADOS.has(slug)) return false;
    const marcador = qsOriginal(`.kt-lazy[data-kt-lazy="${CSS.escape(slug)}"]`);
    if (!marcador) return false;
    const largura = marcador.parentElement?.clientWidth || ((conteudo?.clientWidth || innerWidth) - 48);
    marcador.insertAdjacentHTML('afterend', GUARDADOS.get(slug).h);
    const kt = marcador.nextElementSibling;
    marcador.remove();
    // Celular: a primeira trilha vem escolhida de verdade (antes era só aparência do CSS, e por isso
    // pré-requisitos e links de outras trilhas abriam cartas que continuavam escondidas).
    if (kt?.matches('.kt[data-kt-deus]') && largura < LARGO && !kt.dataset.ktSel) filtrar(kt, '1');
    return true;
  }
  // Carta procurada por link ou busca: imagens que terminam de carregar acima dela empurram a página
  // depois da rolagem. Confere três vezes enquanto a página assenta; para se a pessoa mexer na tela.
  let mexeu = 0;
  ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(t => addEventListener(t, () => { mexeu = performance.now(); }, { capture: true, passive: true }));
  function garantirVisivel(carta) {
    if (!carta) return;
    const desde = performance.now();
    [450, 1000, 1700].forEach(ms => setTimeout(() => {
      if (mexeu > desde || !carta.isConnected || !carta.getClientRects().length) return;
      const r = carta.getBoundingClientRect();
      if (r.top < 0 || r.top > innerHeight * .6) carta.scrollIntoView({ block: 'start', behavior: 'auto' });
    }, ms));
  }
  // Uma carta procurada (link direto, busca, pré-requisito) que está fora do filtro: mostra a trilha dela.
  function revelar(carta) {
    if (!carta?.classList.contains('is-fora')) return;
    const kt = carta.closest('.kt');
    if (kt) filtrar(kt, largo(kt) ? 'todas' : carta.dataset.ktT);
  }
  function hidratarDentro(el) { el?.querySelectorAll?.('.kt-lazy[data-kt-lazy]').forEach(m => hidratar(m.dataset.ktLazy)); }
  const desescapar = s => s.replace(/\\([0-9a-f]{1,6})\s?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, '$1');
  function hidratarPorId(id) {
    if (!id) return;
    const i = id.indexOf('-kit-');
    if (i > 0) { hidratar(id.slice(0, i)); const c = qsOriginal?.('#' + CSS.escape(id)); revelar(c); garantirVisivel(c); return; }
    if (id.startsWith('deus-') && qsOriginal) hidratarDentro(qsOriginal('#' + CSS.escape(id)));
  }
  if (conteudo) {
    // O motor procura âncoras com content.querySelector('#id'): antes de responder, monta o kit dono do id.
    conteudo.querySelector = function (sel) {
      if (typeof sel === 'string') { const m = /^#((?:\\.|[^\s.#\[:>~+,()])+)$/.exec(sel); if (m) hidratarPorId(desescapar(m[1])); }
      return qsOriginal(sel);
    };
    const geid = document.getElementById.bind(document);
    document.getElementById = function (id) { if (typeof id === 'string' && id.includes('-kit-')) hidratarPorId(id); return geid(id); };
    // Seção de um deus que aparece (o motor tira o hidden): monta o kit dela.
    new MutationObserver(muts => {
      for (const m of muts) if (m.target.classList?.contains('deity-detail') && !m.target.hidden) hidratarDentro(m.target);
    }).observe(conteudo, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }
  // Texto com espaço entre os blocos (textContent juntava "H9 · 115 En" com "nível 70", virando "70115").
  function textoSeparado(el) {
    const w = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const partes = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.nodeValue.trim(); if (t) partes.push(t); }
    return partes.join(' ').replace(/\s+/g, ' ');
  }
  const INERTE = document.implementation.createHTMLDocument('');   // documento inerte: nada é baixado
  const fichasDe = g => {
    if (!g.idx) {
      const out = g.idx = [];
      const box = INERTE.createElement('div');
      box.innerHTML = g.h;
      box.querySelectorAll('.kt-carta[id]').forEach(c => out.push({ page: 'deuses', anchor: c.id, deity: g.secId || null, title: c.dataset.title || c.querySelector('.kt-nome')?.textContent.trim() || c.id, text: textoSeparado(c).replace(/\bCD\b/g, 'DT').slice(0, 4000) }));
    }
    return g.idx;
  };
  function indice() {
    if (indiceCache) return indiceCache;
    const out = [];
    for (const [, g] of GUARDADOS) out.push(...fichasDe(g));
    return (indiceCache = out);
  }
  // Prepara o índice aos poucos, um deus por vez, enquanto sobrar tempo no quadro. Devolve true ao terminar.
  function aquecer(prazo) {
    for (const [, g] of GUARDADOS) {
      if (g.idx) continue;
      fichasDe(g);
      if (!prazo || prazo.timeRemaining() < 8) return false;
    }
    return true;
  }

  window.KitsArvore = {
    usar,
    aquecer,
    html(coreDeus, core, secId) {
      if (core?.kits) usar(core.kits);
      if (!KITS) return null;
      const h = html(coreDeus);
      if (!h) return semKit(coreDeus);
      const slug = String(coreDeus.id).replace(/[^a-z0-9-]/gi, '');
      GUARDADOS.set(slug, { h, secId: secId || null });
      indiceCache = null;
      return `<div class="kt-lazy" data-kt-lazy="${esc(slug)}" aria-busy="true"><p>Carregando as habilidades de ${esc(coreDeus.name)}…</p></div>`;
    },
    indice,
    hidratar,
    get dados() { return KITS; },
    deus: id => porDeus.get(norm(id)) || null,
    fechar
  };
})();
