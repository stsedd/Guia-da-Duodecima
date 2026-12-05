/* GUIA DA DUODÉCIMA · Ficha · Bênçãos de Rebento.
   A lista oficial vem do Core (data/bencaos-rebentos.json, chave rebentoBlessings): cada bênção diz de quem é
   (nome + deus do personagem), o texto e os efeitos que a ficha aplica. Aqui ficam a carta própria na aba
   Poderes, a gaveta da bênção, os usos limitados e os ganchos que as outras abas consultam
   (DT fixa numa habilidade, imunidade a condições, autômatos mais fortes, lembrete nas curas). */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc, ICO } = FG;
    const acoes = FG.acoes;
    const S = FG.S;
    const toast = m => window.PRINCIPIA?.api?.toast?.(m);
    const TINTA = 'linear-gradient(180deg,rgba(217,180,90,.55),rgba(46,26,0,.86))';
    const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

    const lista = () => S.D?.core?.rebentoBlessings?.blessings || [];
    // A bênção é do personagem: o nome da ficha (ou um dos apelidos registrados) e o deus precisam bater.
    function daFicha(M = S.M) {
      if (!M || M.isMortal?.()) return null;
      const s = M.state, nome = norm(s.name);
      if (!nome) return null;
      return lista().find(b => {
        const c = b.character || {};
        if (c.godId && c.godId !== s.godId) return false;
        return [c.name, ...(c.aliases || [])].some(n => norm(n) === nome);
      }) || null;
    }
    const efeitos = (M, tipo) => (daFicha(M)?.effects || []).filter(e => !tipo || e.type === tipo);
    const origem = (M, a) => a.sourceGodId || M.state.godId;
    const nomeHab = (godId, id) => { const k = S.D?.abilities?.[godId]; return [...(k?.passives || []), ...(k?.actives || [])].find(x => x.id === id)?.name || id; };
    // Efeitos da bênção que tocam uma habilidade do baralho.
    function daHabilidade(M, a) {
      const g = origem(M, a);
      return efeitos(M).filter(e => e.godId === g && (e.abilityId === a.id || (e.abilityIds || []).includes(a.id)));
    }
    function imune(M, nomeCondicao) {
      const n = norm(nomeCondicao);
      const e = efeitos(M, 'conditionImmunity').find(x => (x.conditions || []).some(id => norm(id) === n));
      return e ? daFicha(M) : null;
    }
    // Ápice da Criação e afins: bônus que valem para os autômatos de uma habilidade.
    function construto(M, godId = 'vulcano', abilityId = 'automato') {
      const e = efeitos(M, 'construct').find(x => x.godId === godId && x.abilityId === abilityId);
      return e ? { hp: Number(e.hpBonus) || 0, dano: e.damageBonus || '', nome: daFicha(M).name } : null;
    }

    /* ---------------------------------------------------------------- usos */
    const usosDe = (M, b) => Math.max(0, Number(M.state.rebentoBlessingUses?.[b.id]) || 0);
    function gravarUsos(M, b, n) {
      M.state.rebentoBlessingUses = { ...(M.state.rebentoBlessingUses || {}), [b.id]: FG.clamp(n, 0, Number(b.usage?.max) || 1) };
    }
    const RESET = { rest: 'volta num Descanso Curto ou Longo', round: 'volta no início da sua próxima rodada', manual: 'não volta sozinho: libere de novo quando for a hora' };
    // Chamado pela ficha depois de um descanso e quando a rodada avança.
    function recarregar(M, quando) {
      const b = daFicha(M);
      if (!b?.usage || !usosDe(M, b)) return false;
      const vale = quando === 'rodada' ? b.usage.reset === 'round' : ['rest', 'round'].includes(b.usage.reset);
      if (!vale) return false;
      gravarUsos(M, b, 0);
      return true;
    }
    const usos = (M, b) => {
      if (!b.usage) return '';
      const max = Number(b.usage.max) || 1, n = usosDe(M, b);
      const rot = b.usage.what || 'Usos';
      return `<div class="fg-row fg-bencao-usos"><div class="fg-row-main"><b>${esc(rot)}</b><small>${max} por ${esc(b.usage.label || 'uso')}${b.usage.reset === 'rest' ? '' : ` · ${esc(RESET[b.usage.reset] || '')}`}</small></div>
        <div class="fg-stepper"><button type="button" data-a="bencao-usos" data-d="-1" aria-label="Devolver um uso">−</button><b>${n}</b><button type="button" data-a="bencao-usos" data-d="1" aria-label="Gastar um uso">+</button><small class="fg-muted">/ ${max}</small></div></div>`;
    };

    /* ---------------------------------------------------------------- o que a ficha faz com cada efeito */
    function linhasNaFicha(M, b) {
      return (b.effects || []).map(e => {
        if (e.type === 'abilityDc') return { txt: `${nomeHab(e.godId, e.abilityId)} passa a mostrar DT ${e.dc}${e.ignoresCriticals ? ', ignorando críticos' : ''}.`, hab: [e.godId, e.abilityId] };
        if (e.type === 'conditionImmunity') {
          const nomes = (e.conditions || []).map(id => (S.D?.system?.conditions || []).find(c => c.id === id || norm(c.name) === norm(id))?.name || id);
          return { txt: `Imune a ${nomes.join(' e ')}: a ficha não deixa essas condições entrarem.` };
        }
        if (e.type === 'conditionalResistance') return { txt: `Lembrete: resistência a todo dano, exceto ${(e.except || []).join(' e ')}, enquanto estiver em ${e.while}. A ficha não aplica sozinha.` };
        if (e.type === 'construct') return { txt: `Autômatos: +${e.hpBonus} HP e +${e.damageBonus} de dano já somados nos chassis e nos autômatos da aba Companheiros.`, hab: [e.godId, e.abilityId], auto: true };
        if (e.type === 'healingEcho') return { txt: `Lembrete de +${e.die} nas curas: ${(e.abilityIds || []).map(id => nomeHab(e.godId, id)).join(', ')}.` };
        return null;
      }).filter(Boolean);
    }
    // Faixa dourada na gaveta de uma habilidade tocada pela bênção.
    function naHabilidade(c, a) {
      const { M } = c, es = daHabilidade(M, a);
      if (!es.length) return '';
      const b = daFicha(M);
      const txt = es.map(e => {
        if (e.type === 'abilityDc') return `DT fixa <strong>${e.dc}</strong>${e.ignoresCriticals ? ', ignora críticos' : ''}.`;
        if (e.type === 'construct') return `Autômatos com <strong>+${e.hpBonus} HP</strong> e <strong>+${e.damageBonus}</strong> de dano (já somados abaixo).`;
        if (e.type === 'healingEcho') return `Ao curar aliados, também se cura em <strong>${e.die}</strong>; ao curar a si mesma, cura alguém a mais em <strong>${e.die}</strong>.`;
        return '';
      }).filter(Boolean).join(' ');
      return `<div class="fg-bencao-faixa"><span><b>${esc(b.name)}</b> · Bênção de ${esc(b.deityName || FG.godDe(b.deityId)?.name || '')}</span><p>${txt}</p><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="bencao">Ver bênção</button></div>`;
    }
    // Uma linha para a carta que vai à Mesa.
    function linhaMesa(M, a) {
      const es = daHabilidade(M, a), b = daFicha(M);
      if (!es.length) return '';
      return `✦ ${b.name}: ` + es.map(e => e.type === 'abilityDc' ? `DT ${e.dc}${e.ignoresCriticals ? ', ignora críticos' : ''}` : e.type === 'construct' ? `autômatos +${e.hpBonus} HP e +${e.damageBonus} de dano` : e.type === 'healingEcho' ? `+${e.die} de cura extra (em si ou em mais alguém)` : '').filter(Boolean).join('; ');
    }

    /* ---------------------------------------------------------------- carta e seção na aba Poderes */
    const arte = b => FG.arteDe(b.deityId);
    function carta(c, b, opts = {}) {
      const sel = S.drawer?.tipo === 'bencao';
      return `<button class="fg-card fg-card--bencao${sel ? ' is-sel' : ''}" type="button" data-a="bencao" aria-label="Bênção de Rebento: ${esc(b.name)}" style="${opts.estilo || ''}">
        <span class="fg-card-art" style="--fg-tint:${TINTA}"><img src="${FG.src(arte(b))}" alt="" style="object-position:50% 30%"></span>
        <span class="fg-card-tag">BÊNÇÃO</span>
        <span class="fg-card-body"><b>${esc(b.name)}</b><small>Bênção de ${esc(b.deityName || FG.godDe(b.deityId)?.name || '')}. ${esc(b.text)}</small></span>
        <span class="fg-card-tiers" aria-hidden="true"><i class="ouro"></i><i class="ouro"></i><i class="ouro"></i></span>
      </button>`;
    }
    function secao(c) {
      const b = daFicha(c.M);
      if (!b) return '';
      const linhas = linhasNaFicha(c.M, b);
      return `<div class="fg-bencao">
        <div class="fg-bencao-carta">${carta(c, b)}</div>
        <div class="fg-bencao-info">
          <span class="fg-kicker">Bênção de Rebento · ${esc(b.deityName || '')}</span>
          <h3>${esc(b.name)}</h3>
          <p>${esc(b.text)}</p>
          ${linhas.length ? `<ul class="fg-bencao-lista">${linhas.map(l => `<li>${esc(l.txt)}${l.hab ? ` <button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="bencao-hab" data-g="${esc(l.hab[0])}" data-h="${esc(l.hab[1])}">Abrir ${esc(nomeHab(l.hab[0], l.hab[1]))}</button>` : ''}</li>`).join('')}</ul>` : ''}
          ${usos(c.M, b)}
        </div>
      </div>`;
    }

    FG.gavetas.bencao = c => {
      const { M } = c, b = daFicha(M);
      if (!b) return '';
      const linhas = linhasNaFicha(M, b);
      return `<div class="fg-drawer-head" style="--fg-tint:${TINTA}">
          <img src="${FG.src(arte(b))}" alt="">
          <button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button>
          <span class="fg-drawer-tags"><span class="fg-tag fg-tag--gold">Bênção de Rebento</span><span class="fg-tag">Bênção de ${esc(b.deityName || '')}</span></span>
        </div>
        <div class="fg-drawer-body">
          <h3>${esc(b.name)}</h3>
          <div class="fg-text"><p>${esc(b.text)}</p></div>
          ${usos(M, b)}
          ${linhas.length ? `<div class="fg-box"><b class="fg-label">Na ficha</b><ul class="fg-bencao-lista">${linhas.map(l => `<li>${esc(l.txt)}${l.hab ? ` <button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="bencao-hab" data-g="${esc(l.hab[0])}" data-h="${esc(l.hab[1])}">Abrir ${esc(nomeHab(l.hab[0], l.hab[1]))}</button>` : ''}${l.auto ? ` <button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="aba" data-aba="companheiros">Ver autômatos</button>` : ''}</li>`).join('')}</ul></div>` : ''}
          <p class="fg-muted" style="font-size:12.5px">Concedida pela Staff ao alcançar o Rebento de Roma Aeterna. O texto oficial está no Duodécima Core e na Domus.</p>
          <div class="fg-actions"><button class="fg-btn fg-btn--sm fg-btn--ghost" type="button" data-a="regra" data-p="domus" data-anc="rebentos">Abrir no Guia</button></div>
        </div>
        <div class="fg-drawer-foot">
          ${FG.party?.naMesa?.() ? '<button class="fg-btn" type="button" data-a="bencao-mesa" title="Mostra esta carta para todos na Mesa">Mostrar na mesa</button>' : ''}
        </div>`;
    };

    /* ---------------------------------------------------------------- ações */
    acoes.bencao = () => FG.abrirGaveta('bencao');
    acoes['bencao-usos'] = el => {
      const M = S.M, b = daFicha(M);
      if (!b?.usage) return;
      const antes = usosDe(M, b);
      gravarUsos(M, b, antes + Number(el.dataset.d));
      if (usosDe(M, b) === antes && Number(el.dataset.d) > 0) toast(`${b.name} já foi usada: ${RESET[b.usage.reset] || ''}.`);
      FG.salvar(); FG.render();
    };
    acoes['bencao-hab'] = el => {
      const M = S.M, a = FG.todasHabilidades?.(M).find(x => x.id === el.dataset.h && origem(M, x) === el.dataset.g);
      if (a) FG.abrirGaveta('habilidade', { key: M.abilityKey(a) });
      else toast('Essa habilidade não está no baralho deste personagem.');
    };
    acoes['bencao-mesa'] = () => {
      const b = daFicha(S.M);
      if (!b) return;
      const dados = { titulo: b.name, subtitulo: `Bênção de Rebento · ${b.deityName || ''}`, texto: b.text, custo: '', arte: arte(b) };
      if (FG.party?.mostrarCarta) FG.party.mostrarCarta(dados);
      else toast('Abra a Mesa uma vez para ligar a ficha a ela.');
    };

    FG.bencao = { lista, daFicha, daHabilidade, imune, construto, recarregar, naHabilidade, linhaMesa, secao, carta };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
