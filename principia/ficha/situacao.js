/* GUIA DA DUODÉCIMA · Ficha · "Situação agora", conta da arma e linhas de bônus dos itens (piloto, 29/12/2026).
   - A faixa no alto da Visão geral traz só o que depende da cena: botões de talentos, passivas e heranças, e os
     bônus avulsos. O que conta sozinho fica recolhido, com a origem.
   - A conta da arma (gaveta do Arsenal) lista cada parcela do ataque e do dano.
   - As linhas de bônus ficam no próprio item (it.bonus) e dispensam macro. As regras estão em bonus.js. */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia, B = window.FichaBonus;
    if (!FG || !B || FG.linhasBonus) return;
    const { esc, sinal } = FG;
    const acoes = FG.acoes;
    const toast = t => window.PRINCIPIA?.api?.toast?.(t);
    const EM = [['ataque', 'Ataque'], ['dano', 'Dano'], ['conj', 'Conjuração'], ['defesa', 'Defesa'], ['rd', 'Redução de dano'], ['rdfis', 'Redução de dano físico'], ['cura', 'Cura'], ['iniciativa', 'Iniciativa'], ['resistencia', 'Resistências'], ['pericia', 'Perícias'], ['d20', 'Todo d20'], ['dt', 'DT'], ['critico', 'Crítico']];
    const NOME_EM = Object.fromEntries(EM);
    const comSinal = v => (typeof v === 'number' ? sinal(v) : /^[+-]/.test(String(v)) ? String(v).replace('-', '−') : '+' + v);
    const minusc = t => t.charAt(0).toLowerCase() + t.slice(1);

    // "+1 ataque e dano", "vantagem em ataque": junta os lugares que recebem o mesmo valor.
    function resumo(soma) {
      const m = new Map();
      for (const s of soma) {
        const v = s.vantagem ? 'vantagem em' : comSinal(s.v);
        const onde = s.porDado ? 'dano por dado' : s.pericia || (s.em === 'critico' ? 'margem de crítico' : minusc(NOME_EM[s.em] || s.em));
        if (!m.has(v)) m.set(v, []);
        if (!m.get(v).includes(onde)) m.get(v).push(onde);
      }
      return [...m].map(([v, o]) => `${v.replace('+−', '−')} ${o.length > 1 ? o.slice(0, -1).join(', ') + ' e ' + o[o.length - 1] : o[0]}`).join(' · ');
    }

    /* ------------------------------------------------------------ faixa da Visão geral */
    // Ficha comum continua com a faixa de Modificadores (macros.js).
    const faixaAntiga = FG.macrosFaixa;
    const POR = { combate: 'por combate', curto: 'por descanso curto', longo: 'por descanso longo' };
    FG.macrosFaixa = c => {
      if (!B.ativo(c.M.state)) return faixaAntiga ? faixaAntiga(c) : '';
      const { M } = c;
      const s = M.state, ctx = M.bonusCtx(), fs = B.fontes(ctx), bts = B.botoes(ctx, fs);
      const avulsos = FG.macros.lista(M), alvo = FG.macros.alvoAtual();
      const chip = (attrs, ligado, nome, valor, titulo) => `<button class="fg-sit-bt${ligado ? ' is-on' : ''}" type="button" ${attrs} aria-pressed="${ligado}"${titulo ? ` title="${esc(titulo)}"` : ''}><b>${esc(nome)}</b><small>${esc(valor)}</small></button>`;
      const cena = bts.map(b => chip(
        b.item ? `data-a="linha-ligar" data-alvo="${b.item.tipo}" data-id="${esc(b.item.id)}" data-lid="${esc(b.item.linha)}"` : `data-a="situacao" data-k="${esc(b.chave)}"`,
        b.ligado, b.rotulo, [resumo(b.soma), b.usos && `${b.usos.restam} de ${b.usos.max} ${POR[b.usos.por]}`].filter(Boolean).join(' · ') || 'sem bônus agora', [b.fontes.join(', '), ...b.notas].join(' · '))).join('');
      const escolhas = fs.filter(f => f.escolha).map(f => {
        const at = `data-a="linha-escolha" data-alvo="${f.item.tipo}" data-id="${esc(f.item.id)}" data-lid="${esc(f.item.linha)}"`;
        return `<span class="fg-sit-esc" role="group" aria-label="${esc(f.nome)}"><i>${esc(f.nome)}</i><button type="button" ${at} data-v="0" aria-pressed="${!f.escolha.usaAlt}">${esc(resumo(f.soma))}</button><button type="button" ${at} data-v="1" aria-pressed="${f.escolha.usaAlt}">${esc(f.escolha.alt)}</button></span>`;
      }).join('');
      const soltos = avulsos.map(m => {
        const ok = !!B.termos(m.valor), onde = (m.onde || []).map(o => minusc(FG.macros.ROTULO[o] || o));
        return `<span class="fg-sit-av">${chip(`data-a="macro-ligar" data-id="${esc(m.id)}"`, !!m.ativa, m.nome || 'Bônus avulso', ok ? `${comSinal(m.valor)} ${onde.join(', ') || 'em nada ainda'}${m.modo === 'uma' ? ' · uma vez' : ''}` : 'valor inválido', 'Bônus avulso')}<button class="fg-sit-ed" type="button" data-a="macro-editar" data-id="${esc(m.id)}" aria-label="Editar ${esc(m.nome || 'bônus avulso')}" title="Editar">${FG.ICO?.edit || '✎'}</button></span>`;
      }).join('');

      // O que conta sozinho: fontes sem botão nem escolha, com a arma em que ficam de fora.
      const armas = (s.weapons || []).filter(w => w.equipped);
      const sozinhos = fs.filter(f => !f.chave && !f.escolha && f.soma.length).map(f => {
        const fora = f.arma ? armas.map(w => [w, f.arma(w)]).filter(x => x[1]) : [];
        const semArma = f.arma && !armas.length;
        return `<li><b>${esc(f.nome)}</b><span>${esc(resumo(f.soma))}</span><small>${esc(f.origem)}${semArma ? ' · sem arma equipada' : fora.length ? ' · fora em ' + esc(fora.map(([w, p]) => `${w.name || 'Arma'} (${p})`).join('; ')) : ''}</small></li>`;
      });
      const efx = (s.receivedEffects || []).map(e => window.FichaEfeitos?.find?.(e.id)?.name || e.id);
      if (efx.length) sozinhos.push(`<li><b>Efeitos recebidos</b><span>${esc(efx.join(', '))}</span><small>De aliados</small></li>`);

      // Avulso com o nome de um bônus que agora vem sozinho: soma em dobro. Só avisa; quem apaga é a pessoa.
      const nomes = fs.filter(f => !f.item).flatMap(f => [f.nome, f.chip]).filter(Boolean).map(n => [n, B.limpa(n)]);
      const dobra = [...new Set(avulsos.flatMap(m => { const n = B.limpa(m.nome); const x = n.length > 3 && nomes.find(([, k]) => n.includes(k) || k.includes(n)); return x ? [`“${m.nome}”`] : []; }))];
      const aviso = dobra.length ? `<p class="fg-note fg-sit-aviso">${esc(dobra.join(', '))}: a ficha já soma isso pela origem. Apague o bônus avulso para não contar duas vezes.</p>` : '';

      // Acúmulos (Raiva do Trovão, Pavor, Desesperança, Ruína): ganhar, perder e gastar aqui mesmo.
      const acumulos = M.divineResources().map(r => [r, B.ACUMULOS[`${r._sourceGodId}:${r.id}`]]).filter(x => x[1]).map(([r, a]) => {
        const k = esc(M.resourceKey(r)), v = M.resourceValue(r), max = M.resourceMaxFor(r);
        const pm = (d, t, off) => `<button type="button" class="fg-acum-pm" data-a="acumulo" data-key="${k}" data-d="${d}" aria-label="${d > 0 ? 'Ganhar' : 'Perder'} 1 de ${esc(r.name)}"${off ? ' disabled' : ''}>${t}</button>`;
        return `<div class="fg-acum"><div class="fg-acum-topo"><b>${esc(r.name)}</b>${pm(-1, '−', !v)}<span class="fg-anton">${v}<small>/${max}</small></span>${pm(1, '+', v >= max)}</div>
          ${a.gastos.length ? `<div class="fg-acum-gastos">${a.gastos.map(([n, t], i) => `<button type="button" data-a="acumulo-gastar" data-key="${k}" data-i="${i}"${v < n ? ' disabled' : ''}><b>${n}</b>${esc(t)}</button>`).join('')}</div>` : ''}<small class="fg-muted">${esc(a.nota)}</small></div>`;
      }).join('');
      const hs = Array.isArray(s.herancas) ? s.herancas : [];
      const herancas = hs.length ? `<div class="fg-sit-her"><span class="fg-label">Heranças</span>${hs.map(h => `<button type="button" data-a="heranca-abrir" data-id="${esc(h.id)}"${h.ativa === false ? ' class="is-off" title="Guardada: não conta agora"' : ''}>${esc(h.name || 'Herança')}</button>`).join('')}</div>` : '';
      const porCombate = B.cadaLinha(s).some(({ l }) => l.quando === 'usos' && (l.usosPor || 'combate') === 'combate') || bts.some(b => b.chave === 'equilibrio');
      const vazio = !acumulos && !cena && !escolhas && !soltos;
      return `<section class="fg-sit" aria-label="Situação agora">
          <div class="fg-sit-topo"><h3 class="fg-h">Situação agora</h3>
            <div class="fg-sit-acoes">${alvo ? `<span class="fg-macro-alvo">Alvo na mesa: <b>${esc(alvo.nome)}</b><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="macro-alvo-limpar">Tirar</button></span>` : ''}
            ${porCombate ? '<button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="novo-combate" title="Devolve os usos por combate">Novo combate</button>' : ''}
            <button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="heranca-nova">+ Herança</button>
            <button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="macro-nova">+ Bônus avulso</button></div></div>
          ${vazio ? '<p class="fg-muted">Nada nesta ficha depende da cena. Os bônus de talentos, passivas e itens já entram sozinhos.</p>' : `<div class="fg-sit-bts">${cena}${escolhas}${soltos}</div>`}
          ${acumulos}
          ${herancas}
          ${aviso}
          ${sozinhos.length ? `<details class="fg-sit-auto" data-sit-auto${FG.S.sitAuto ? ' open' : ''}><summary data-a="sit-auto">Já conta sozinho (${sozinhos.length})</summary><ul>${sozinhos.join('')}</ul></details>` : ''}
        </section>`;
    };
    // Lembra se a lista estava aberta quando a tela é refeita.
    acoes['sit-auto'] = (el, ev) => { if (ev.type === 'click') FG.S.sitAuto = !el.parentElement.open; };
    acoes.situacao = el => {
      const s = FG.S.M.state, k = el.dataset.k;
      s.situacao = s.situacao && typeof s.situacao === 'object' ? s.situacao : {};
      if (s.situacao[k]) delete s.situacao[k]; else s.situacao[k] = true;
      FG.salvar(); FG.render();
    };

    const achaRecurso = k => FG.S.M.divineResources().find(r => FG.S.M.resourceKey(r) === k);
    acoes.acumulo = el => { const M = FG.S.M, r = achaRecurso(el.dataset.key); if (r) { M.setResourceValue(r, M.resourceValue(r) + Number(el.dataset.d)); FG.salvar(); FG.render(); } };
    acoes['acumulo-gastar'] = el => {
      const M = FG.S.M, s = M.state, r = achaRecurso(el.dataset.key), g = r && B.ACUMULOS[`${r._sourceGodId}:${r.id}`]?.gastos[Number(el.dataset.i)];
      if (!g || M.resourceValue(r) < g[0]) return;
      s.situacao = s.situacao && typeof s.situacao === 'object' ? s.situacao : {};
      if (g[2] && s.situacao[g[2]]) { toast('Já está ligado para a próxima rolagem.'); return; }
      M.setResourceValue(r, M.resourceValue(r) - g[0]);
      if (g[2]) s.situacao[g[2]] = true;
      toast(`${r.name}: gastou ${g[0]} · ${g[1]}.`);
      FG.salvar(); FG.render();
    };

    /* ------------------------------------------------------------ conta da arma */
    FG.contaDaArma = (M, w) => {
      const linha = (nome, valor, fora) => `<li${fora ? ' class="is-fora"' : ''}><span>${esc(nome)}</span><b>${esc(valor)}</b></li>`;
      const at = M.weaponAttackPartes(w), d = M.weaponDamagePartes(w), va = M.bonusDe('ataque', { arma: w });
      const margem = FG.macros?.margemCritico?.(M, w) || 20;
      // O jogador pode ter escrito o Duelista à mão antes de ele contar sozinho.
      const duelo = d.partes.find(p => p.nome === 'Duelista');
      const dica = duelo && Number(w.damageExtra) === duelo.valor ? `<p class="fg-note">O Duelista (${sinal(duelo.valor)}) já entra sozinho. Se o ajuste fixo de dano era ele, zere o campo.</p>` : '';
      const metal = M.materialDano(w);
      const dicaMetal = metal && Number(w.damageExtra) >= metal ? `<p class="fg-note">${esc(M.material(w.material).name)} (${sinal(metal)}) já entra sozinho no ataque e no dano. Se o ajuste fixo repete esse bônus, zere o campo.</p>` : '';
      return `<div class="fg-box fg-conta-arma">
          <div><span class="fg-label">Ataque</span><div class="fg-anton">${sinal(M.weaponAttack(w))}${M.fortuneSuffix()}</div><ul>${at.map(p => linha(p.nome, sinal(p.valor))).join('')}${va.dados.map(x => linha(x.nome, comSinal(x.valor))).join('')}${va.vantagem.map(n => linha(n, 'vantagem')).join('')}${margem < 20 ? linha('Crítico', margem + '–20') : ''}</ul></div>
          <div><span class="fg-label">Dano</span><div class="fg-anton">${esc(M.weaponDamageFormula(w))}</div><ul>${d.partes.map(p => linha(p.nome, sinal(p.valor))).join('')}${d.dados.map(x => linha(x.nome, comSinal(x.valor))).join('')}${d.dobra ? linha(d.dobra.nome, 'dobra o próximo golpe') : ''}${d.fora.map(f => linha(f.nome, 'fora: ' + f.porque, true)).join('')}</ul></div>
        </div>${dica}${dicaMetal}`;
    };

    /* ------------------------------------------------------------ linhas de bônus do item */
    const achaItem = (alvo, id) => {
      const s = FG.S.M.state;
      return alvo === 'arma' ? (s.weapons || []).find(x => x.id === id) : alvo === 'armadura' ? s.armor : alvo === 'escudo' ? s.shield : alvo === 'heranca' ? (s.herancas || []).find(x => x.id === id) : (s.inventory?.items || []).find(x => x.id === id);
    };
    const achaLinha = el => { const it = achaItem(el.dataset.alvo, el.dataset.id || ''); return { it, l: it?.bonus?.find?.(x => x.id === el.dataset.lid) }; };
    const pronto = () => { FG.salvar(); FG.render(); };
    const QUANDO = [['sempre', 'Sempre'], ['cena', 'Quando eu ligar'], ['usos', 'Quando eu ligar, com usos limitados'], ['escolha', 'À escolha: isto ou outra coisa']];

    FG.linhasBonus = (it, alvo, id = '') => {
      if (!B.ativo(FG.S.M.state)) return '';
      const ls = Array.isArray(it.bonus) ? it.bonus : [];
      const at = l => `data-alvo="${alvo}" data-id="${esc(id)}" data-lid="${esc(l.id)}"`;
      const corpo = ls.map(l => {
        const aberta = FG.S.linhaAberta === l.id, em = Array.isArray(l.em) ? l.em : [], conta = l.quando === 'usos' && !em.length, ok = conta || !!B.termos(l.valor);
        const quando = l.quando === 'escolha' ? `ou ${l.alt || 'outra coisa'}` : l.quando === 'cena' ? 'quando ligar' : l.quando === 'usos' ? `${B.restam(l)} de ${B.maxUsos(l)} ${POR[l.usosPor || 'combate']}` : 'sempre';
        return `<div class="fg-linha${aberta ? ' is-open' : ''}">
            <button class="fg-linha-topo" type="button" data-a="linha-abrir" data-lid="${esc(l.id)}" aria-expanded="${aberta}"><b>${esc(l.nome || 'Bônus')}</b><span>${ok && em.length ? esc(resumo(em.map(e => ({ em: e, v: l.valor, pericia: e === 'pericia' ? l.pericia : '' })))) : conta ? 'só conta os usos' : ok ? 'escolha onde soma' : 'valor inválido'}</span><small>${esc(quando)}</small></button>
            ${aberta ? `<div class="fg-linha-corpo"><div class="fg-form">
                <label class="fg-field"><span>Nome</span><input data-a="linha-campo" ${at(l)} data-k="nome" maxlength="40" value="${esc(l.nome || '')}" placeholder="Ex.: Lâmina do avô"></label>
                <label class="fg-field"><span>Valor</span><input data-a="linha-campo" ${at(l)} data-k="valor" maxlength="30" value="${esc(l.valor || '')}" placeholder="+1, 1d6, 1d4+1" aria-invalid="${!ok}"></label>
              </div>
              ${ok ? '' : '<p class="fg-note">Use um número (+2, −1) ou dados (1d6, 2d8+1).</p>'}
              <div><span class="fg-label">Soma em</span><div class="fg-macro-onde">${EM.map(([k, n]) => `<label class="fg-check"><input type="checkbox" data-a="linha-em" ${at(l)} data-k="${k}"${em.includes(k) ? ' checked' : ''}>${n}</label>`).join('')}</div></div>
              ${em.includes('critico') ? '<p class="fg-muted">Crítico: 1 faz sair no 19; 2, no 18.</p>' : ''}
              <div class="fg-form">
                ${em.includes('pericia') ? `<label class="fg-field"><span>Qual perícia</span><select data-a="linha-campo" ${at(l)} data-k="pericia"><option value="">Todas</option>${FG.S.M.skills.map(k => `<option${k.name === l.pericia ? ' selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>` : ''}
                <label class="fg-field"><span>Quando vale</span><select data-a="linha-campo" ${at(l)} data-k="quando">${QUANDO.map(([k, n]) => `<option value="${k}"${(l.quando || 'sempre') === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
                ${l.quando === 'escolha' ? `<label class="fg-field"><span>A outra opção</span><input data-a="linha-campo" ${at(l)} data-k="alt" maxlength="40" value="${esc(l.alt || '')}" placeholder="Ex.: curar 2"></label>` : ''}
                ${l.quando === 'usos' ? `<label class="fg-field"><span>Quantos usos</span><input type="number" min="1" max="20" data-a="linha-campo" ${at(l)} data-k="usos" value="${B.maxUsos(l)}"></label><label class="fg-field"><span>Voltam</span><select data-a="linha-campo" ${at(l)} data-k="usosPor">${[['combate', 'A cada combate'], ['curto', 'No descanso curto'], ['longo', 'No descanso longo']].map(([k, n]) => `<option value="${k}"${(l.usosPor || 'combate') === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
              </div>
              ${l.quando === 'usos' ? '<p class="fg-muted">Ligue antes de rolar: a rolagem gasta um uso e desliga. Se somar em ataque e dano, só o dano gasta. Sem marcar onde soma, o botão só conta os usos.</p>' : ''}
              <div class="fg-actions">${l.quando === 'usos' && Number(l.gastos) ? `<button class="fg-btn fg-btn--sm" type="button" data-a="linha-devolver" ${at(l)}>Devolver usos</button>` : ''}<button class="fg-btn fg-btn--sm fg-btn--danger" type="button" data-a="linha-tirar" ${at(l)}>Tirar esta linha</button></div></div>` : ''}
          </div>`;
      }).join('');
      return `<div class="fg-linhas"><div class="fg-sec-head"><span class="fg-label">${alvo === 'heranca' ? 'O que ela faz nos números' : 'Bônus deste item'}</span>${ls.length < B.LIMITE_LINHAS ? `<button class="fg-btn fg-btn--sm" type="button" data-a="linha-nova" data-alvo="${alvo}" data-id="${esc(id)}">+ Bônus</button>` : ''}</div>
          ${corpo || (alvo === 'heranca' ? '<p class="fg-muted">Se ela não mexe em número, deixe só a descrição. Senão, crie uma linha para cada bônus: +2 em Furtividade, +2 de Defesa, 1d4 de dano duas vezes por combate.</p>' : '') || `<p class="fg-muted">Para heranças e itens especiais: +1 de ataque e dano, 1d6 a mais, +1 de iniciativa.${alvo === 'arma' ? ' Ataque, dano e crítico valem só nesta arma.' : ''}</p>`}</div>`;
    };
    acoes['linha-nova'] = el => {
      const it = achaItem(el.dataset.alvo, el.dataset.id || '');
      if (!it) return;
      it.bonus = Array.isArray(it.bonus) ? it.bonus : [];
      if (it.bonus.length >= B.LIMITE_LINHAS) { toast(`Limite de ${B.LIMITE_LINHAS} bônus por item.`); return; }
      const arma = el.dataset.alvo === 'arma';
      const l = { id: FG.uid('bonus'), nome: '', valor: '+1', em: arma ? ['ataque', 'dano'] : el.dataset.alvo === 'heranca' ? [] : ['defesa'], quando: 'sempre' };
      it.bonus.push(l);
      FG.S.linhaAberta = l.id;
      pronto();
    };
    acoes['linha-abrir'] = el => { FG.S.linhaAberta = FG.S.linhaAberta === el.dataset.lid ? null : el.dataset.lid; FG.render(); };
    acoes['linha-campo'] = (el, ev) => {
      if (ev.type !== 'change') return;
      const { l } = achaLinha(el), k = el.dataset.k;
      if (!l) return;
      if (k === 'valor') l.valor = el.value.trim().replace(/[−–]/g, '-').slice(0, 30);
      else if (k === 'quando') { l.quando = el.value; delete l.ativa; if (el.value !== 'usos') { delete l.gastos; delete l.usos; delete l.usosPor; } if (el.value !== 'escolha') delete l.usaAlt; }
      else if (k === 'pericia') { if (el.value) l.pericia = el.value; else delete l.pericia; }
      else if (k === 'usos') { l.usos = B.maxUsos({ usos: el.value }); l.gastos = Math.min(Number(l.gastos) || 0, l.usos); }
      else l[k] = el.value.trim().slice(0, 40);
      pronto();
    };
    acoes['linha-em'] = (el, ev) => {
      if (ev.type !== 'change') return;
      const { l } = achaLinha(el);
      if (!l) return;
      const set = new Set(l.em || []);
      if (el.checked) set.add(el.dataset.k); else set.delete(el.dataset.k);
      l.em = EM.map(([k]) => k).filter(k => set.has(k));
      pronto();
    };
    acoes['linha-tirar'] = el => { const { it, l } = achaLinha(el); if (l) { it.bonus = it.bonus.filter(x => x !== l); pronto(); } };
    acoes['linha-ligar'] = el => {
      const { l } = achaLinha(el);
      if (!l) return;
      if (l.quando === 'usos' && !l.ativa) {
        if (!B.restam(l)) { toast('Sem usos agora. Eles voltam em “Novo combate” ou no descanso.'); return; }
        // Só conta usos, ou soma em algo que não se rola (DT, redução): gasta ao tocar.
        if (B.semRolagem(l)) l.gastos = (Number(l.gastos) || 0) + 1;
        if (!l.em?.length) { toast(`${l.nome || 'Herança'}: uso gasto. Restam ${B.restam(l)}.`); pronto(); return; }
      }
      l.ativa = !l.ativa;
      pronto();
    };
    acoes['linha-devolver'] = el => { const { l } = achaLinha(el); if (l) { l.gastos = 0; l.ativa = false; pronto(); } };
    acoes['novo-combate'] = () => { B.recarregar(FG.S.M.state, 'combate'); toast('Novo combate: usos por combate de volta.'); pronto(); };

    /* ------------------------------------------------------------ heranças: fora do Arsenal, de qualquer tipo */
    FG.gavetas.heranca = ({ s }, { id }) => {
      const h = (s.herancas || []).find(x => x.id === id);
      if (!h) return '';
      const p = `herancas[id=${h.id}]`, armas = s.weapons || [];
      const mexe = (h.bonus || []).some(l => l?.em?.some?.(e => ['ataque', 'dano', 'critico'].includes(e)));
      return `<div class="fg-drawer-body">
          <div style="display:flex;justify-content:space-between;align-items:center"><span class="fg-kicker">Herança</span><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${FG.ICO.close}</button></div>
          <h3>${esc(h.name || 'Herança')}</h3>
          <div class="fg-form">
            <label class="fg-field fg-wide"><span>Nome</span><input data-a="campo" data-render data-path="${p}.name" maxlength="60" value="${esc(h.name || '')}"></label>
            <label class="fg-field fg-wide"><span>O que ela é e o que faz</span><textarea data-a="campo" data-vivo data-path="${p}.notes" rows="4" maxlength="2000">${esc(h.notes || '')}</textarea></label>
          </div>
          ${FG.linhasBonus(h, 'heranca', h.id)}
          ${mexe && armas.length ? `<label class="fg-field"><span>Ataque, dano e crítico valem em</span><select data-a="campo" data-calc data-path="${p}.arma"><option value="">Qualquer arma</option>${armas.map(w => `<option value="${esc(w.id)}"${h.arma === w.id ? ' selected' : ''}>${esc(w.name || 'Arma')}</option>`).join('')}</select></label>` : ''}
          <label class="fg-check"><input type="checkbox" data-a="campo" data-calc data-path="${p}.ativa"${h.ativa === false ? '' : ' checked'}> Está com o personagem (conta na ficha)</label>
        </div>
        <div class="fg-drawer-foot"><button class="fg-btn fg-btn--danger" type="button" data-a="heranca-tirar" data-id="${esc(h.id)}">Remover herança</button></div>`;
    };
    acoes['heranca-abrir'] = el => { FG.S.linhaAberta = null; FG.abrirGaveta('heranca', { id: el.dataset.id }); };
    acoes['heranca-nova'] = () => {
      const s = FG.S.M.state;
      s.herancas = Array.isArray(s.herancas) ? s.herancas : [];
      if (s.herancas.length >= 12) { toast('Limite de 12 heranças.'); return; }
      const h = { id: FG.uid('heranca'), name: 'Nova herança', notes: '', arma: '', ativa: true, bonus: [] };
      s.herancas.push(h);
      FG.S.linhaAberta = null;
      FG.salvar(); FG.abrirGaveta('heranca', { id: h.id }); FG.render();
    };
    acoes['heranca-tirar'] = async el => {
      const s = FG.S.M.state, h = (s.herancas || []).find(x => x.id === el.dataset.id);
      if (!h || !(await FG.confirmar('Remover esta herança?', `${h.name || 'A herança'} sai da ficha, com os bônus dela.`, 'Remover', true))) return;
      s.herancas = s.herancas.filter(x => x !== h);
      FG.fecharGaveta(); pronto();
    };
    acoes['linha-escolha'] = el => { const { l } = achaLinha(el); if (l) { l.usaAlt = el.dataset.v === '1'; pronto(); } };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
