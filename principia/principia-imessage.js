/* ==========================================================================
   GUIA DA DUODÉCIMA · iMessage (conversas entre personagens, on-game)

   - Cada personagem cadastrado na conta pode ter um perfil (nome, recado, cor).
   - Cada perfil tem uma chave de acesso (XXXX-XXXX). Quem recebe a chave em on
     adiciona o perfil e a conversa passa a existir para os dois.
   - Um ícone só: a troca de personagem fica dentro do app; o selo do ícone soma
     as não lidas de todos os perfis da conta.
   - Quem lê uma conversa: os dois participantes e os Donos (modo "Todas as
     conversas", só leitura). Staff/admin não lê. Quem decide é o banco
     (funções imsg_* em supabase/schema.sql, seção 9).
   - Tempo real pelo Supabase; sem ele, o app confere sozinho de tempos em tempos.
   - Primeira versão: só texto.
   ========================================================================== */
(() => {
  'use strict';

  const CORES = [['vermelho', 'Vermelho'], ['ouro', 'Ouro'], ['verde', 'Verde'], ['azul', 'Azul'], ['violeta', 'Violeta'], ['cinza', 'Cinza']];
  const LIMITE = 2000;
  const CHAVE_PERFIL = 'imsg_perfil';

  function start() {
    const P = window.PRINCIPIA;
    const A = P && P.api;
    if (!A) return;
    const { esc, svg, WM, toast } = A;
    const $ = (s, r = document) => r.querySelector(s);
    const win = $('.os-win[data-win="imessage"]');
    const body = win && $('#imBody', win);
    if (!body) return;

    const O = () => P.online || null;
    const S = () => O()?.estado || {};
    const sb = () => S().sb || null;
    const uid = () => S().session?.user?.id || null;
    const membro = () => !!S().conta?.membro;
    const dono = () => S().conta?.papel === 'dono';
    const msgErro = e => O()?.msgErro?.(e) || e?.message || String(e);
    const toque = matchMedia('(pointer: coarse)');

    async function rpc(fn, args) {
      const c = sb();
      if (!c) throw new Error('As contas ainda estão carregando.');
      const { data, error } = await c.rpc(fn, args || {});
      if (error) throw error;
      return data;
    }

    const lerLocal = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
    const gravarLocal = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

    /* ---------------------------------------------------------------- estado */
    const M = {
      carregado: false, carregando: false, erro: null,
      perfis: [], livres: [], perfil: lerLocal(CHAVE_PERFIL, null),
      modo: 'perfil',            // 'perfil' | 'dono'
      tela: 'lista',             // 'lista' | 'conversa' | 'perfil' | 'adicionar' | 'novo'
      menu: false,
      conversas: [], conversa: null, msgs: [], mais: false, carregandoMsgs: false,
      rascunhos: {}, enviando: false,
      adm: { conversas: [], conversa: null, msgs: [], mais: false }
    };
    const perfilAtual = () => M.perfis.find(p => p.id === M.perfil) || null;
    const conversaAtual = () => M.conversas.find(c => c.id === M.conversa) || null;
    const admAtual = () => M.adm.conversas.find(c => c.id === M.adm.conversa) || null;

    /* ---------------------------------------------------------------- formatação */
    const ini = nome => String(nome || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase() || '?';
    const avatar = (p, cls = '') => `<span class="im-av im-cor-${esc(p?.cor || 'cinza')}${cls ? ' ' + cls : ''}" aria-hidden="true">${esc(ini(p?.nome))}</span>`;
    function quando(iso, curto) {
      const d = new Date(iso);
      if (isNaN(d)) return '';
      const hoje = new Date();
      const dias = Math.floor((new Date(hoje.toDateString()) - new Date(d.toDateString())) / 864e5);
      const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      if (dias === 0) return hora;
      if (dias === 1) return curto ? 'ontem' : 'ontem, ' + hora;
      if (dias < 7) return d.toLocaleDateString('pt-BR', { weekday: curto ? 'short' : 'long' }).replace('.', '') + (curto ? '' : ', ' + hora);
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: dias > 300 ? '2-digit' : undefined }) + (curto ? '' : ', ' + hora);
    }
    const dia = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toDateString(); };
    function rotuloDia(iso) {
      const d = new Date(iso);
      const dias = Math.floor((new Date(new Date().toDateString()) - new Date(d.toDateString())) / 864e5);
      if (dias === 0) return 'Hoje';
      if (dias === 1) return 'Ontem';
      return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    }
    const previa = c => !c.ultima ? 'Conversa nova. Diga olá!' : c.ultima.apagada ? 'Mensagem apagada' : (c.ultima.minha ? 'Você: ' : '') + c.ultima.texto;
    const vazio = (titulo, texto, extra = '') => `<div class="on-empty im-empty"><span class="on-empty-seal" aria-hidden="true"></span><h2>${titulo}</h2><p>${texto}</p>${extra}</div>`;
    const carregando = txt => `<div class="on-loading" role="status"><span class="on-spin" aria-hidden="true"></span>${esc(txt)}</div>`;

    /* ---------------------------------------------------------------- selo */
    function atualizarSelo() {
      const total = M.perfis.reduce((s, p) => s + (p.nao_lidas || 0), 0);
      A.badge?.('imessage', total);
      const t = $('#imWinSub', win);
      if (t) t.textContent = total ? `${total} ${total === 1 ? 'mensagem não lida' : 'mensagens não lidas'}` : 'Mensagens entre personagens';
    }

    /* ---------------------------------------------------------------- carga */
    async function carregarMeus() {
      if (!uid() || !membro()) { M.perfis = []; M.livres = []; M.carregado = true; atualizarSelo(); return; }
      const r = await rpc('imsg_meus');
      M.perfis = r?.perfis || [];
      M.livres = r?.livres || [];
      if (!perfilAtual()) M.perfil = M.perfis[0]?.id || null;
      gravarLocal(CHAVE_PERFIL, M.perfil);
      M.carregado = true;
      M.erro = null;
      atualizarSelo();
    }
    async function carregarConversas() {
      if (!perfilAtual()) { M.conversas = []; return; }
      M.conversas = await rpc('imsg_conversas_de', { perfil: M.perfil }) || [];
      const p = perfilAtual();
      if (p) p.nao_lidas = M.conversas.reduce((s, c) => s + (c.bloqueei ? 0 : c.nao_lidas || 0), 0);
      atualizarSelo();
    }
    async function carregarMsgs(antes) {
      if (!M.conversa) return;
      M.carregandoMsgs = true;
      try {
        const lote = await rpc('imsg_mensagens_de', { conversa: M.conversa, perfil: M.perfil, antes: antes || null }) || [];
        M.mais = lote.length >= 60;
        M.msgs = antes ? [...lote, ...M.msgs] : lote;
      } finally { M.carregandoMsgs = false; }
    }
    async function carregarAdm() {
      M.adm.conversas = await rpc('imsg_adm_conversas') || [];
    }
    async function carregarAdmMsgs(antes) {
      const lote = await rpc('imsg_adm_mensagens', { conversa: M.adm.conversa, antes: antes || null }) || [];
      M.adm.mais = lote.length >= 100;
      M.adm.msgs = antes ? [...lote, ...M.adm.msgs] : lote;
    }

    let recarga = null;
    async function recarregarTudo() {
      if (recarga) return recarga;
      recarga = (async () => {
        M.carregando = !M.carregado;
        if (WM.isOpen('imessage')) render();
        try {
          await carregarMeus();
          if (M.modo === 'perfil') {
            await carregarConversas();
            if (M.conversa && !conversaAtual()) { M.conversa = null; M.msgs = []; if (M.tela === 'conversa') M.tela = 'lista'; }
          } else if (dono()) await carregarAdm();
        } catch (err) { M.erro = msgErro(err); }
        M.carregando = false;
        if (WM.isOpen('imessage')) render();
      })().finally(() => { recarga = null; });
      return recarga;
    }

    /* ---------------------------------------------------------------- leitura */
    let marcando = 0;
    function marcarLida() {
      const c = conversaAtual();
      if (!c || M.modo !== 'perfil' || M.tela !== 'conversa' || !WM.isOpen('imessage') || document.visibilityState !== 'visible') return;
      const ultima = M.msgs[M.msgs.length - 1];
      if (!ultima || !(c.nao_lidas > 0)) return;
      if (ultima.id <= marcando) return;
      marcando = ultima.id;
      const p = perfilAtual();
      if (p) p.nao_lidas = Math.max(0, (p.nao_lidas || 0) - c.nao_lidas);
      c.nao_lidas = 0;
      atualizarSelo();
      renderLista();
      rpc('imsg_marcar_lida', { conversa: c.id, perfil: M.perfil, ate: ultima.id }).catch(() => {});
    }

    /* ---------------------------------------------------------------- render */
    function render() {
      const on = O();
      if (!on || !on.ativo) { body.innerHTML = vazio('As contas ainda não foram ativadas', 'O iMessage usa a conta do Discord da Duodécima. Quando as contas estiverem ligadas, é aqui que os personagens conversam.'); return; }
      if (S().carregando) { body.innerHTML = carregando('Conferindo sua conta…'); return; }
      if (!uid()) { body.innerHTML = vazio('Entre para usar o iMessage', 'As conversas são entre personagens da Duodécima. Entre com o Discord do servidor para criar o perfil do seu personagem.', '<button class="os-btn os-btn--primary" type="button" data-app="conta">Entrar com o Discord</button>'); return; }
      if (!membro()) { body.innerHTML = vazio('O iMessage é para membros', 'Sua conta do Discord não apareceu no servidor da Duodécima. Se você entrou no servidor agora, confira de novo na sua conta.', '<button class="os-btn os-btn--primary" type="button" data-app="conta">Abrir minha conta</button>'); return; }
      if (!M.carregado) { body.innerHTML = M.erro ? vazio('Não consegui abrir o iMessage', esc(M.erro), '<button class="os-btn" type="button" data-im="recarregar">Tentar de novo</button>') : carregando('Abrindo o iMessage…'); return; }
      if (!M.perfis.length && M.modo === 'perfil') {
        body.innerHTML = `<div class="im-solo">${M.livres.length ? formPerfil(null) : vazio('Cadastre um personagem primeiro', 'Cada perfil do iMessage pertence a um personagem cadastrado na sua conta. Cadastre o personagem em Minha Conta e volte aqui.', '<button class="os-btn os-btn--primary" type="button" data-app="conta">Abrir Minha Conta</button>')}${dono() ? '<p class="im-solo-adm"><button class="os-btn os-btn--ghost" type="button" data-im="modo-dono">Ver todas as conversas (Dono)</button></p>' : ''}</div>`;
        return;
      }
      if (!body.querySelector(':scope > .im')) {
        body.innerHTML = `<div class="im"><aside class="im-side" aria-label="Conversas"></aside><section class="im-main" aria-live="polite"></section></div>`;
      }
      body.firstElementChild.dataset.tela = M.tela;
      renderLado();
      renderMain();
    }

    function renderLado() {
      const lado = $('.im-side', body);
      if (!lado) return;
      const p = perfilAtual();
      const adm = M.modo === 'dono';
      const outros = M.perfis.filter(x => x.id !== M.perfil);
      lado.innerHTML = `
        <header class="im-side-head">
          <button class="im-quem" type="button" data-im="menu" aria-expanded="${M.menu}" aria-haspopup="true">
            ${adm ? '<span class="im-av im-av--dono" aria-hidden="true">' + svg('shield') + '</span>' : avatar(p)}
            <span class="im-quem-txt"><b>${adm ? 'Todas as conversas' : esc(p?.nome || '')}</b><small>${adm ? 'Visão dos Donos · só leitura' : esc(p?.personagem || '')}</small></span>
            <svg class="os-svg im-quem-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>
            ${!adm && outros.some(x => x.nao_lidas) ? '<i class="im-ponto" title="Há mensagens em outro perfil"></i>' : ''}
          </button>
          ${adm ? '' : `<button class="im-icone" type="button" data-im="adicionar" title="Adicionar contato pela chave" aria-label="Adicionar contato"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`}
        </header>
        ${M.menu ? `<div class="im-menu" role="menu">
          ${M.perfis.map(x => `<button type="button" role="menuitemradio" aria-checked="${!adm && x.id === M.perfil}" data-im="usar" data-id="${esc(x.id)}">${avatar(x)}<span><b>${esc(x.nome)}</b><small>${esc(x.personagem)}${x.ativo ? '' : ' · excluído'}</small></span>${x.nao_lidas ? `<em class="im-n">${x.nao_lidas > 99 ? '99+' : x.nao_lidas}</em>` : ''}</button>`).join('')}
          ${M.livres.length ? '<button type="button" role="menuitem" data-im="novo" class="im-menu-acao">' + '<svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>' + 'Criar perfil para outro personagem</button>' : ''}
          ${dono() ? `<button type="button" role="menuitemradio" aria-checked="${adm}" data-im="modo-dono" class="im-menu-acao">${svg('shield')}Todas as conversas (Dono)</button>` : ''}
        </div>` : ''}
        ${M.erro ? `<p class="on-alert" role="alert">${esc(M.erro)}</p>` : ''}
        <div class="im-lista" role="list">${adm ? listaAdm() : listaPerfil()}</div>
        <footer class="im-side-foot">
          ${adm ? '' : `<button class="os-btn os-btn--ghost" type="button" data-im="perfil">${svg('user')}Meu perfil e chave</button>`}
          <a class="im-discord" href="${esc(A.IMESSAGE_DISCORD || '#')}" target="_blank" rel="noopener noreferrer">Canal antigo no Discord ↗</a>
        </footer>`;
    }
    function renderLista() {
      const l = $('.im-lista', body);
      if (l) l.innerHTML = M.modo === 'dono' ? listaAdm() : listaPerfil();
    }
    function listaPerfil() {
      if (!M.conversas.length) return `<div class="im-lista-vazia"><p>Nenhum contato ainda.</p><p>Peça a chave de acesso de outro personagem em on e adicione aqui.</p><button class="os-btn os-btn--primary" type="button" data-im="adicionar">Adicionar contato</button></div>`;
      return M.conversas.map(c => `
        <button class="im-item${c.id === M.conversa && M.tela === 'conversa' ? ' is-atual' : ''}${c.nao_lidas && !c.bloqueei ? ' is-nova' : ''}" type="button" role="listitem" data-im="abrir" data-id="${esc(c.id)}">
          ${avatar(c.outro)}
          <span class="im-item-txt"><b>${esc(c.outro.nome)}</b><small>${c.bloqueada ? '<i>Bloqueada</i> · ' : ''}${esc(previa(c))}</small></span>
          <span class="im-item-meta"><small>${esc(quando(c.ultima?.em || c.ultima_em, true))}</small>${c.nao_lidas && !c.bloqueei ? `<em class="im-n">${c.nao_lidas > 99 ? '99+' : c.nao_lidas}</em>` : ''}</span>
        </button>`).join('');
    }
    const ladoAdm = (c, i) => c.lados[i] || { nome: 'perfil excluído' };
    const arrobaJ = j => j ? '@' + j : 'jogador sem @';
    function listaAdm() {
      if (!M.adm.conversas.length) return '<div class="im-lista-vazia"><p>Nenhuma conversa no iMessage ainda.</p></div>';
      return M.adm.conversas.map(c => `
        <button class="im-item${c.id === M.adm.conversa && M.tela === 'conversa' ? ' is-atual' : ''}" type="button" role="listitem" data-im="abrir-adm" data-id="${esc(c.id)}">
          <span class="im-item-txt"><b>${esc(ladoAdm(c, 0).nome)} ↔ ${esc(ladoAdm(c, 1).nome)}</b><small>${esc(arrobaJ(ladoAdm(c, 0).jogador))} · ${esc(arrobaJ(ladoAdm(c, 1).jogador))} · ${c.total} ${c.total === 1 ? 'mensagem' : 'mensagens'}${c.bloqueada ? ' · bloqueada' : ''}</small></span>
          <span class="im-item-meta"><small>${esc(quando(c.ultima_em, true))}</small></span>
        </button>`).join('');
    }

    const voltar = '<button class="im-voltar" type="button" data-im="voltar" aria-label="Voltar para as conversas"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg></button>';
    function renderMain() {
      const main = $('.im-main', body);
      if (!main) return;
      if (M.tela === 'perfil') { main.innerHTML = telaPerfil(); return; }
      if (M.tela === 'novo') { main.innerHTML = `<div class="im-painel">${voltar}${formPerfil(null)}</div>`; return; }
      if (M.tela === 'adicionar') { main.innerHTML = telaAdicionar(); $('input[name="codigo"]', main)?.focus(); return; }
      if (M.tela === 'conversa' && M.modo === 'dono' && admAtual()) { renderThreadAdm(main); return; }
      if (M.tela === 'conversa' && conversaAtual()) { renderThread(main); return; }
      main.innerHTML = `<div class="im-nada"><span class="im-nada-ico" aria-hidden="true">${svg('phone')}</span><p>${M.modo === 'dono' ? 'Escolha uma conversa para ler.' : 'Escolha uma conversa ou adicione um contato pela chave de acesso.'}</p></div>`;
    }

    function formPerfil(p) {
      const editar = !!p;
      const livres = M.livres;
      return `<form class="on-form im-form" data-im-form="${editar ? 'editar' : 'criar'}">
        <h3 class="im-form-tit">${editar ? 'Editar perfil' : M.perfis.length ? 'Novo perfil' : 'Crie o perfil do seu personagem'}</h3>
        ${editar ? '' : '<p class="on-hint">Cada personagem tem o próprio perfil e a própria chave de acesso. Só quem tiver a chave consegue falar com ele.</p>'}
        ${editar ? '' : `<label class="on-field on-field--wide"><span>Personagem</span><select name="personagem" required>${livres.map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('')}</select></label>`}
        <label class="on-field on-field--wide"><span>Nome no iMessage</span><input name="nome" required maxlength="40" autocomplete="off" value="${esc(p?.nome || livres[0]?.nome || '')}" placeholder="Como os contatos veem este personagem"></label>
        <label class="on-field on-field--wide"><span>Recado <small>(opcional)</small></span><input name="recado" maxlength="140" autocomplete="off" value="${esc(p?.recado || '')}" placeholder="Ex.: em patrulha até o pôr do sol"></label>
        <fieldset class="im-cores"><legend>Cor</legend>${CORES.map(([c, nome], i) => `<label class="im-cor im-cor-${c}" title="${nome}"><input type="radio" name="cor" value="${c}"${(p ? p.cor === c : i === 0) ? ' checked' : ''}><span class="os-vh">${nome}</span></label>`).join('')}</fieldset>
        <div class="on-actions">${editar ? '<button class="os-btn" type="button" data-im="cancelar-edicao">Cancelar</button>' : ''}<button class="os-btn os-btn--primary" type="submit">${editar ? 'Salvar' : 'Criar perfil'}</button></div>
      </form>`;
    }
    let editandoPerfil = false;
    function telaPerfil() {
      const p = perfilAtual();
      if (!p) return '';
      if (editandoPerfil) return `<div class="im-painel">${voltar}${formPerfil(p)}</div>`;
      return `<div class="im-painel">${voltar}
        <div class="im-cartao">
          ${avatar(p, 'im-av--g')}
          <b>${esc(p.nome)}</b>
          <small>${esc(p.personagem)}${p.recado ? ' · ' + esc(p.recado) : ''}</small>
          <button class="os-btn os-btn--ghost" type="button" data-im="editar-perfil">Editar perfil</button>
        </div>
        <section class="im-chave">
          <h3>Chave de acesso</h3>
          <p>Passe esta chave em on para quem pode falar com ${esc(p.nome)}. Quem adicionar a chave aparece nas suas conversas.</p>
          <div class="im-chave-linha"><code>${esc(p.chave)}</code><button class="os-btn" type="button" data-im="copiar">Copiar</button></div>
          <details class="im-chave-trocar"><summary>A chave vazou?</summary>
            <p>Gere uma chave nova: a antiga para de funcionar na hora. Quem já está nas suas conversas continua lá.</p>
            <button class="os-btn on-btn-danger" type="button" data-im="nova-chave">Gerar chave nova</button>
          </details>
        </section>
        ${p.ativo ? '' : '<p class="on-alert">Este personagem foi excluído da conta: o perfil fica só para leitura.</p>'}
      </div>`;
    }
    function telaAdicionar() {
      const p = perfilAtual();
      return `<div class="im-painel">${voltar}
        <form class="on-form im-form" data-im-form="adicionar">
          <h3 class="im-form-tit">Adicionar contato</h3>
          <p class="on-hint">Digite a chave de acesso que o outro personagem te passou. A conversa aparece para os dois, como ${esc(p?.nome || 'este perfil')}.</p>
          <label class="on-field on-field--wide"><span>Chave de acesso</span><input name="codigo" required maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" class="im-input-chave"></label>
          <div class="on-actions"><button class="os-btn os-btn--primary" type="submit">Adicionar</button></div>
        </form>
      </div>`;
    }

    function bolhas(msgs, autorNome) {
      let html = '';
      let diaAnt = '';
      msgs.forEach((m, i) => {
        const d = dia(m.em);
        if (d !== diaAnt) { html += `<div class="im-dia"><span>${esc(rotuloDia(m.em))}</span></div>`; diaAnt = d; }
        const prox = msgs[i + 1];
        const mesmoLado = prox && prox.minha === m.minha && dia(prox.em) === d && (new Date(prox.em) - new Date(m.em)) < 5 * 6e4;
        html += `<div class="im-msg${m.minha ? ' is-minha' : ''}${m.apagada ? ' is-apagada' : ''}${mesmoLado ? ' is-seguida' : ''}" data-msg="${m.id}">
          ${autorNome ? `<small class="im-autor">${esc(autorNome(m))}</small>` : ''}
          <div class="im-bolha">${m.apagada && !autorNome ? '<i>Mensagem apagada</i>' : esc(m.texto)}${m.apagada && autorNome ? ' <em class="im-tag">apagada</em>' : ''}</div>
          <span class="im-hora">${esc(quando(m.em))}${m.minha && !m.apagada && !autorNome ? `<button type="button" class="im-apagar" data-im="apagar" data-id="${m.id}" title="Apagar para os dois">Apagar</button>` : ''}</span>
        </div>`;
      });
      return html;
    }
    function renderThread(main) {
      const c = conversaAtual();
      const p = perfilAtual();
      const mesmo = main.querySelector(`.im-thread[data-conversa="${c.id}"]`);
      if (!mesmo) {
        main.innerHTML = `<div class="im-thread" data-conversa="${esc(c.id)}">
          <header class="im-thread-head">${voltar}${avatar(c.outro)}<span class="im-thread-quem"><b></b><small></small></span>
            <button class="os-btn os-btn--ghost im-bloq" type="button" data-im="bloquear"></button></header>
          <div class="im-msgs" tabindex="0" aria-label="Mensagens"></div>
          <form class="im-compor" data-im-form="enviar">
            <label class="os-vh" for="imTexto">Mensagem</label>
            <textarea id="imTexto" name="texto" rows="1" maxlength="${LIMITE}" placeholder="Mensagem como ${esc(p?.nome || '')}"></textarea>
            <small class="im-cont" aria-live="polite"></small>
            <button class="im-enviar" type="submit" aria-label="Enviar"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
          </form>
        </div>`;
        const ta = $('#imTexto', main);
        ta.value = M.rascunhos[c.id] || '';
        crescer(ta);
      }
      $('.im-thread-quem b', main).textContent = c.outro.nome;
      $('.im-thread-quem small', main).textContent = c.outro.recado || '';
      const bloq = $('.im-bloq', main);
      bloq.hidden = c.bloqueada && !c.bloqueei;
      bloq.textContent = c.bloqueei ? 'Desbloquear' : 'Bloquear';
      const form = $('.im-compor', main);
      const travado = c.bloqueada || !p?.ativo;
      form.classList.toggle('is-travado', travado);
      $('#imTexto', main).disabled = travado;
      $('#imTexto', main).placeholder = c.bloqueada ? (c.bloqueei ? 'Você bloqueou esta conversa.' : 'Não é possível enviar mensagens nesta conversa.') : !p?.ativo ? 'Personagem excluído: só leitura.' : `Mensagem como ${p.nome}`;
      renderMsgs();
    }
    function renderMsgs(rolarPara) {
      const box = $('.im-msgs', body);
      if (!box) return;
      const noFim = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
      const alturaAntes = box.scrollHeight;
      const adm = M.modo === 'dono';
      const msgs = adm ? M.adm.msgs : M.msgs;
      const mais = adm ? M.adm.mais : M.mais;
      let nomes = null;
      if (adm) {
        const c = admAtual();
        const nomePor = Object.fromEntries((c?.lados || []).filter(Boolean).map(l => [l.id, l.nome]));
        nomes = m => nomePor[m.autor] || 'perfil excluído';
      }
      box.innerHTML = (mais ? '<div class="im-mais"><button class="os-btn os-btn--ghost" type="button" data-im="mais">Carregar mensagens anteriores</button></div>' : '')
        + (msgs.length ? bolhas(adm ? msgs.map(m => ({ ...m, minha: m.autor === c0(adm) })) : msgs, nomes) : `<p class="im-comeco">${M.carregandoMsgs ? 'Carregando…' : 'Nenhuma mensagem ainda.'}</p>`);
      if (rolarPara === 'topo-mantido') box.scrollTop = box.scrollHeight - alturaAntes;
      else if (rolarPara === 'fim' || noFim) box.scrollTop = box.scrollHeight;
    }
    // Na visão dos Donos, o primeiro participante fica à direita para dar leitura de conversa.
    const c0 = adm => adm ? admAtual()?.lados?.[0]?.id : null;
    function renderThreadAdm(main) {
      const c = admAtual();
      main.innerHTML = `<div class="im-thread im-thread--adm" data-conversa="${esc(c.id)}">
        <header class="im-thread-head">${voltar}<span class="im-thread-quem"><b>${esc(ladoAdm(c, 0).nome)} ↔ ${esc(ladoAdm(c, 1).nome)}</b><small>${esc(ladoAdm(c, 0).personagem || '')} (${esc(arrobaJ(ladoAdm(c, 0).jogador))}) · ${esc(ladoAdm(c, 1).personagem || '')} (${esc(arrobaJ(ladoAdm(c, 1).jogador))})</small></span></header>
        <div class="im-msgs" tabindex="0" aria-label="Mensagens"></div>
        <p class="im-adm-aviso">Só leitura. Mensagens apagadas aparecem marcadas; os participantes não veem o texto delas.</p>
      </div>`;
      renderMsgs('fim');
    }

    function crescer(ta) {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 160) + 'px';
      const cont = ta.parentElement.querySelector('.im-cont');
      const n = ta.value.length;
      if (cont) cont.textContent = n > LIMITE - 200 ? `${n}/${LIMITE}` : '';
    }

    /* ---------------------------------------------------------------- ações */
    async function abrirConversa(id) {
      M.conversa = id;
      M.tela = 'conversa';
      M.msgs = [];
      M.mais = false;
      marcando = 0;
      render();
      try { await carregarMsgs(); } catch (err) { toast(msgErro(err)); }
      if (M.conversa !== id) return;
      renderMsgs('fim');
      marcarLida();
      if (!toque.matches) $('#imTexto', body)?.focus();
    }
    async function enviar(form) {
      const ta = $('#imTexto', form);
      const c = conversaAtual();
      const texto = ta.value.trim();
      if (!texto || !c || M.enviando) return;
      M.enviando = true;
      form.classList.add('is-enviando');
      try {
        const m = await rpc('imsg_enviar', { conversa: c.id, perfil: M.perfil, texto });
        if (m && !M.msgs.some(x => x.id === m.id)) M.msgs.push(m);
        ta.value = '';
        delete M.rascunhos[c.id];
        crescer(ta);
        c.ultima = m;
        c.ultima_em = m.em;
        M.conversas.sort((a, b) => String(b.ultima?.em || b.ultima_em).localeCompare(String(a.ultima?.em || a.ultima_em)));
        renderMsgs('fim');
        renderLista();
      } catch (err) { toast(msgErro(err)); }
      M.enviando = false;
      form.classList.remove('is-enviando');
      if (!toque.matches) ta.focus();
    }
    function usarPerfil(id) {
      M.perfil = id;
      M.modo = 'perfil';
      gravarLocal(CHAVE_PERFIL, id);
      M.conversa = null; M.msgs = []; M.tela = 'lista'; M.menu = false;
      editandoPerfil = false;
      render();
      carregarConversas().then(render).catch(err => toast(msgErro(err)));
    }

    body.addEventListener('click', async e => {
      const b = e.target.closest('[data-im]');
      if (!b || !body.contains(b)) {
        if (M.menu && !e.target.closest('.im-menu')) { M.menu = false; renderLado(); }
        return;
      }
      const act = b.dataset.im;
      const id = b.dataset.id;
      if (act !== 'menu' && M.menu) { M.menu = false; }
      try {
        if (act === 'recarregar') { M.erro = null; return recarregarTudo(); }
        if (act === 'menu') { M.menu = !M.menu; return renderLado(); }
        if (act === 'usar') return usarPerfil(id);
        if (act === 'novo') { M.tela = 'novo'; return render(); }
        if (act === 'modo-dono') {
          M.modo = 'dono'; M.tela = 'lista'; M.menu = false; M.adm.conversa = null;
          if (!body.querySelector(':scope > .im')) body.innerHTML = '';
          render();
          await carregarAdm();
          return render();
        }
        if (act === 'abrir') return abrirConversa(id);
        if (act === 'abrir-adm') {
          M.adm.conversa = id; M.tela = 'conversa'; M.adm.msgs = []; M.adm.mais = false;
          render();
          await carregarAdmMsgs();
          return renderMsgs('fim');
        }
        if (act === 'voltar') { M.tela = 'lista'; editandoPerfil = false; return render(); }
        if (act === 'adicionar') { M.tela = 'adicionar'; return render(); }
        if (act === 'perfil') { M.tela = 'perfil'; editandoPerfil = false; return render(); }
        if (act === 'editar-perfil') { editandoPerfil = true; return renderMain(); }
        if (act === 'cancelar-edicao') { editandoPerfil = false; return renderMain(); }
        if (act === 'copiar') {
          const k = perfilAtual()?.chave || '';
          try { await navigator.clipboard.writeText(k); toast('Chave copiada.'); }
          catch { toast('Chave: ' + k); }
          return;
        }
        if (act === 'nova-chave') {
          if (!confirm('Gerar uma chave nova? A atual para de funcionar na hora.')) return;
          const k = await rpc('imsg_nova_chave', { perfil: M.perfil });
          const p = perfilAtual(); if (p) p.chave = k;
          toast('Chave nova gerada.');
          return renderMain();
        }
        if (act === 'bloquear') {
          const c = conversaAtual();
          if (!c) return;
          const bloquear = !c.bloqueei;
          if (bloquear && !confirm(`Bloquear a conversa com ${c.outro.nome}? Ninguém envia mensagens nela até você desbloquear.`)) return;
          await rpc('imsg_bloquear', { conversa: c.id, perfil: M.perfil, bloquear });
          c.bloqueei = bloquear; c.bloqueada = bloquear;
          toast(bloquear ? 'Conversa bloqueada.' : 'Conversa desbloqueada.');
          renderLista();
          return renderMain();
        }
        if (act === 'apagar') {
          if (!confirm('Apagar esta mensagem para os dois?')) return;
          await rpc('imsg_apagar', { mensagem: Number(id) });
          const m = M.msgs.find(x => x.id === Number(id));
          if (m) { m.apagada = true; m.texto = ''; }
          const c = conversaAtual();
          if (c?.ultima?.id === Number(id)) { c.ultima.apagada = true; c.ultima.texto = ''; }
          renderMsgs();
          return renderLista();
        }
        if (act === 'mais') {
          if (M.modo === 'dono') { await carregarAdmMsgs(M.adm.msgs[0]?.id); return renderMsgs('topo-mantido'); }
          await carregarMsgs(M.msgs[0]?.id);
          return renderMsgs('topo-mantido');
        }
      } catch (err) { toast(msgErro(err)); }
    });

    body.addEventListener('submit', async e => {
      const form = e.target.closest('[data-im-form]');
      if (!form) return;
      e.preventDefault();
      const tipo = form.dataset.imForm;
      if (tipo === 'enviar') return enviar(form);
      const v = Object.fromEntries(new FormData(form).entries());
      const botao = form.querySelector('[type="submit"]');
      if (botao) botao.disabled = true;
      try {
        if (tipo === 'criar') {
          const novo = await rpc('imsg_criar_perfil', { personagem: v.personagem, nome: (v.nome || '').trim(), recado: (v.recado || '').trim(), cor: v.cor || 'vermelho' });
          M.perfil = novo;
          gravarLocal(CHAVE_PERFIL, novo);
          await carregarMeus();
          M.modo = 'perfil';
          M.tela = 'perfil';
          M.conversas = [];
          body.innerHTML = '';
          toast('Perfil criado. Passe a chave de acesso para quem pode falar com você.');
          await carregarConversas();
          return render();
        }
        if (tipo === 'editar') {
          await rpc('imsg_editar_perfil', { perfil: M.perfil, nome: (v.nome || '').trim(), recado: (v.recado || '').trim(), cor: v.cor || 'vermelho' });
          const p = perfilAtual();
          Object.assign(p, { nome: v.nome.trim(), recado: (v.recado || '').trim(), cor: v.cor });
          editandoPerfil = false;
          toast('Perfil atualizado.');
          return render();
        }
        if (tipo === 'adicionar') {
          const r = await rpc('imsg_adicionar', { perfil: M.perfil, codigo: v.codigo });
          await carregarConversas();
          toast(`${r.nome} está nas suas conversas.`);
          return abrirConversa(r.conversa);
        }
      } catch (err) { toast(msgErro(err)); }
      finally { if (botao) botao.disabled = false; }
    });

    body.addEventListener('input', e => {
      if (e.target.id !== 'imTexto') return;
      const c = conversaAtual();
      if (c) M.rascunhos[c.id] = e.target.value;
      crescer(e.target);
    });
    // Novo perfil: o nome acompanha o personagem escolhido até a pessoa mexer nele.
    body.addEventListener('change', e => {
      const sel = e.target.closest('select[name="personagem"]');
      if (!sel) return;
      const nome = sel.form?.querySelector('input[name="nome"]');
      const antes = M.livres.map(x => x.nome);
      if (nome && (!nome.value.trim() || antes.includes(nome.value.trim()))) nome.value = sel.selectedOptions[0]?.textContent || '';
    });
    body.addEventListener('keydown', e => {
      if (e.target.id !== 'imTexto' || e.key !== 'Enter' || e.shiftKey || e.isComposing || toque.matches) return;
      e.preventDefault();
      enviar(e.target.form);
    });
    body.addEventListener('scroll', e => {
      if (e.target.classList?.contains('im-msgs')) {
        const box = e.target;
        if (box.scrollHeight - box.scrollTop - box.clientHeight < 40) marcarLida();
      }
    }, true);

    /* ---------------------------------------------------------------- tempo real */
    let canal = null;
    let canalOk = false;
    let canalDe = null;
    let pendente = 0;
    function agendarRecarga(atraso = 900) {
      clearTimeout(pendente);
      pendente = setTimeout(async () => {
        await recarregarTudo();
        if (M.tela === 'conversa' && M.modo === 'perfil' && conversaAtual()) marcarLida();
      }, atraso);
    }
    function aoChegar(ev) {
      const m = ev.new || {};
      if (M.modo === 'perfil' && m.conversa_id && m.conversa_id === M.conversa) {
        const minha = m.autor === M.perfil;
        const local = { id: m.id, texto: m.texto, apagada: !!m.apagada_em, minha, em: m.criada_em };
        const i = M.msgs.findIndex(x => x.id === m.id);
        if (i >= 0) M.msgs[i] = local;
        else if (ev.eventType === 'INSERT') M.msgs.push(local);
        const c = conversaAtual();
        if (c && ev.eventType === 'INSERT') { c.ultima = local; if (!minha) c.nao_lidas = (c.nao_lidas || 0) + 1; }
        if (WM.isOpen('imessage')) { renderMsgs(); marcarLida(); }
      }
      agendarRecarga();
    }
    function ligarCanal() {
      const c = sb();
      const quem = uid() && membro() ? uid() : null;
      if (canalDe === quem && canal) return;
      if (canal) { try { c?.removeChannel(canal); } catch {} canal = null; canalOk = false; }
      canalDe = quem;
      if (!c || !quem) return;
      try {
        canal = c.channel('imsg-' + quem.slice(0, 8))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'imsg_mensagens' }, aoChegar)
          .subscribe(st => { canalOk = st === 'SUBSCRIBED'; });
      } catch { canal = null; canalOk = false; }
    }
    // Sem tempo real (ou como garantia), confere de tempos em tempos.
    setInterval(() => {
      if (!uid() || !membro() || document.visibilityState !== 'visible') return;
      const aberto = WM.isOpen('imessage');
      const passo = canalOk ? 120 : aberto ? 15 : 45;
      if ((Date.now() - (M.ultimaConferencia || 0)) / 1000 < passo) return;
      M.ultimaConferencia = Date.now();
      if (aberto && M.tela === 'conversa' && M.modo === 'perfil' && M.conversa) {
        carregarMsgs().then(() => { renderMsgs(); marcarLida(); }).catch(() => {});
      }
      recarregarTudo();
    }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && uid() && membro()) { agendarRecarga(300); } });

    /* ---------------------------------------------------------------- integração */
    let contaDe = undefined;
    window.addEventListener('duodecima:conta', () => {
      const quem = uid() && membro() ? uid() : null;
      if (quem !== contaDe) {
        contaDe = quem;
        Object.assign(M, { carregado: false, perfis: [], livres: [], conversas: [], conversa: null, msgs: [], tela: 'lista', modo: 'perfil', menu: false });
        M.adm = { conversas: [], conversa: null, msgs: [], mais: false };
        body.innerHTML = '';
        atualizarSelo();
        ligarCanal();
        if (quem) recarregarTudo();
      }
      if (WM.isOpen('imessage')) render();
    });
    P.hooks = P.hooks || {};
    P.hooks.imessage = { open() { render(); if (uid() && membro()) recarregarTudo(); } };
    const w = WM.get('imessage');
    if (w) {
      const antes = w.onState;
      w.onState = aberto => { antes?.(aberto); if (aberto) setTimeout(marcarLida, 400); };
    }
    P.imessage = { estado: M, recarregar: recarregarTudo };
  }

  if (window.PRINCIPIA && window.PRINCIPIA.api) start();
  else window.addEventListener('principia:ready', start, { once: true });
})();
