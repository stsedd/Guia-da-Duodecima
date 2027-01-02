/* ==========================================================================
   GUIA DA DUODÉCIMA · iMessage (conversas entre personagens, on-game)

   - Cada personagem cadastrado na conta pode ter um perfil (nome, status, cor, foto).
   - Cada perfil tem uma chave de acesso (XXXX-XXXX). Quem recebe a chave em on
     adiciona o perfil e a conversa passa a existir para os dois.
   - Grupos (como no WhatsApp): quem cria administra (nome, foto, remover);
     qualquer participante adiciona os próprios contatos; dentro do grupo dá para
     adicionar outro participante aos contatos sem a chave.
   - Um ícone só: a troca de personagem fica dentro do app; o selo do ícone soma
     as não lidas de todos os perfis da conta.
   - Quem lê: os participantes e os Donos ("Todas as conversas", só leitura).
     Staff/admin não lê. Quem decide é o banco (funções imsg_* em
     supabase/schema.sql, seções 9, 9.1 e 9.2).
   - Tempo real pelo Supabase; sem ele, o app confere sozinho de tempos em tempos.
     "Digitando…" passa pelo canal de transmissão (nada vai para o banco).
   - Fotos nas conversas e nos grupos (14/12/2026): comprimidas aqui (WebP, até 1 MB) e enviadas
     pela Edge Function imsg-foto-enviar para o bucket privado "duodecima-imessage"; a leitura usa
     URLs assinadas de 5 minutos (imsg-foto-ler). Quem pode ver decide o banco (imsg_anexo_*).
     Fotos de perfil e de grupo seguem no bucket público "imsg-fotos", como antes.
   - Reações (11/12/2026): uma por perfil por mensagem, como no iMessage (imsg_reagir,
     imsg_reacoes_de, imsg_reacoes_recebidas). Reação recebida entra no selo do ícone.
   - Áudios (02/01/2027): gravados aqui (principia-audio.js), até 3 minutos; vão e são lidos pelo mesmo
     caminho das fotos, como anexo de tipo "audio".
   - Foto de perfil/grupo: tocar abre em tela cheia.
   ========================================================================== */
(() => {
  'use strict';

  const CORES = [['vermelho', 'Vermelho'], ['ouro', 'Ouro'], ['verde', 'Verde'], ['azul', 'Azul'], ['violeta', 'Violeta'], ['cinza', 'Cinza']];
  const LIMITE = 2000;
  const CHAVE_PERFIL = 'imsg_perfil';
  const REACOES = ['❤️', '👍', '👎', '😂', '😮', '😢', '🔥', '❓'];
  const CHAVE_REAC = 'imsg_reac_vistas';

  /* Figurinhas animadas e "chamar atenção" (como no MSN). Vão como mensagens comuns com um código
     reservado, então seguem as mesmas regras do banco (quem lê, limite de envio, tempo real).
     As figurinhas são os emojis animados Noto, do Google (CC BY 4.0): na gaveta, a versão estática
     leve; na conversa, a animada, carregada só quando aparece. */
  /* Emojis comuns (11/12/2026), como no WhatsApp: entram no texto, onde está o cursor. Os usados por último
     ficam no começo (só neste aparelho). Mensagem só de emojis (até 3) aparece grande. */
  const EMOJIS = [
    ['Rostos', '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👺 👻 👽 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾'],
    ['Gestos', '👋 🤚 🖐️ ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 💪 🦾 👀 👁️ 👅 👄 🫶 🫡 🫠 🫣'],
    ['Corações', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 💋 💯 💢 💥 💫 💦 💨 🔥 ✨ ⭐ 🌟 ⚡'],
    ['Coisas', '⚔️ 🗡️ 🛡️ 🏹 🔱 👑 💎 🏛️ 🏺 📜 🕯️ 🗝️ 🔮 🧿 💰 🪙 🍷 🍇 🫒 🌿 🌹 🥀 🌙 ☀️ 🌊 ⛈️ 🐺 🦅 🐍 🦉 🐎 🦁 🎭 🎲 🎉 🎶 📌 ⏳ 💤 ✅ ❌ ❓ ❗ ‼️ ⚠️']
  ];
  window.GUIA_EMOJIS = EMOJIS;   // a Acta usa a mesma lista
  const CHAVE_EMO = 'imsg_emojis_recentes';
  const soEmojis = t => { const s = String(t || '').trim(); if (!s || s.length > 32) return false; const sem = s.replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0F|\u200D|\s/gu, ''); const n = (s.match(/\p{Extended_Pictographic}/gu) || []).length; return !sem && n >= 1 && n <= 3; };
  const AUD = window.GUIA_AUDIO;
  const svgAudio = d => `<svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICONE_MIC = svgAudio('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>');
  const ICONE_TOCAR = svgAudio('<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>');
  const ICONE_PAUSA = svgAudio('<path d="M8.5 6v12M15.5 6v12" stroke-width="3.4"/>');
  const ICONE_PARAR = svgAudio('<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/>');
  const ICONE_LIXO = svgAudio('<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5"/>');
  const FIGS = [
    ['1f602', 'Chorando de rir'], ['1f923', 'Rolando de rir'], ['1f60a', 'Sorriso'], ['1f609', 'Piscadinha'],
    ['1f60d', 'Apaixonado'], ['1f970', 'Fofo'], ['1f618', 'Beijo'], ['1f917', 'Abraço'],
    ['1f60e', 'Estiloso'], ['1f60f', 'Malicioso'], ['1f914', 'Pensando'], ['1f644', 'Revirando os olhos'],
    ['1f62c', 'Constrangido'], ['1f610', 'Sem reação'], ['1f92b', 'Segredo'], ['1f634', 'Dormindo'],
    ['1f62d', 'Chorando'], ['1f631', 'Assustado'], ['1f92f', 'Mente explodindo'], ['1f621', 'Furioso'],
    ['1f975', 'Calor'], ['1f976', 'Frio'], ['1f973', 'Festa'], ['1f921', 'Palhaço'],
    ['1f480', 'Caveira'], ['1f440', 'De olho'], ['1fae1', 'Continência'], ['1f44b', 'Tchau'],
    ['1f44d', 'Joinha'], ['1f44f', 'Palmas'], ['1f64f', 'Por favor'], ['1f4aa', 'Força'],
    ['2764_fe0f', 'Coração'], ['1f494', 'Coração partido'], ['1f525', 'Fogo'], ['26a1', 'Raio'],
    ['2728', 'Brilho'], ['1f389', 'Comemoração'], ['1f377', 'Vinho'], ['1f43a', 'Lobo'], ['1f985', 'Águia']
  ];
  const FIG_NOME = new Map(FIGS);
  const figAnimada = id => `https://fonts.gstatic.com/s/e/notoemoji/latest/${id}/512.webp`;
  const figParada = id => `https://fonts.gstatic.com/s/e/notoemoji/latest/${id}/emoji.svg`;
  const COD_CHAMAR = '⟦chamar⟧';
  const codFig = id => `⟦fig:${id}⟧`;
  // Mensagem especial? { tipo: 'chamar' } ou { tipo: 'fig', id, nome }; texto comum devolve null.
  function especial(texto) {
    const t = String(texto || '').trim();
    if (t === COD_CHAMAR) return { tipo: 'chamar' };
    const p = /^⟦figp:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})⟧$/.exec(t);
    if (p) return { tipo: 'figp', id: p[1], nome: 'Figurinha' };
    const m = /^⟦fig:([0-9a-f_]+)⟧$/.exec(t);
    return m && FIG_NOME.has(m[1]) ? { tipo: 'fig', id: m[1], nome: FIG_NOME.get(m[1]) } : null;
  }
  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');

  /* Tema do iMessage por perfil: só muda o que a própria pessoa vê, e fica salvo neste aparelho
     (imsg_tema_<perfil>). As cores ficam em variáveis --im-c-*, que a cor do tema do site não mexe. */
  const TEMAS_IM = [
    ['legiao', 'Legião', '#c8172c', '#1a1214'],
    ['noite', 'Noite pura', '#ffffff', '#000000'],
    ['papiro', 'Papiro', '#8a5a1c', '#efe6d4'],
    ['mar', 'Mar', '#1f6fd1', '#0b1a2b'],
    ['bosque', 'Bosque', '#2e8b57', '#0d1f15'],
    ['violeta', 'Violeta', '#7c4dd6', '#170f26'],
    ['rosa', 'Rosa', '#d04a8e', '#24101b'],
    ['lavanda', 'Lavanda', '#7a4fd0', '#efe8fb'],
    ['rose', 'Rosé', '#c0427f', '#fae8ef'],
    ['ouro', 'Ouro', '#b8862b', '#1d160a']
  ];
  const CHAVE_TEMA = id => 'imsg_tema_' + id;

  function start() {
    const P = window.PRINCIPIA;
    const A = P && P.api;
    if (!A) return;
    const { esc, svg, WM, toast } = A;
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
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
      tela: 'lista',             // 'lista' | 'conversa' | 'perfil' | 'adicionar' | 'novo' | 'novo-grupo'
      menu: false, menuMais: false,
      conversas: [], grupos: [],
      fixadas: [],               // [{ conversa, grupo, em }] do perfil atual (14/12/2026)
      figsMinhas: null,          // figurinhas salvas da conta: [{ id, largura, altura, minha, em }]
      silenciadas: [],           // [{ conversa, grupo }] do perfil atual: sem notificação nem tremor
      msgsFixadas: [],           // mensagens fixadas da conversa aberta (até 3, para todos)
      tipo: 'dm',                // conversa aberta: 'dm' (a dois) ou 'grupo'
      conversa: null, msgs: [], mais: false, carregandoMsgs: false,
      grupoDet: null,            // participantes do grupo aberto
      rascunhos: {}, respostas: {}, enviando: false,
      leitura: null,             // conversa a dois: até onde o outro lado recebeu/leu
      contato: false,            // painel do contato / dados do grupo aberto
      reacoes: new Map(),        // id da mensagem → [{ emoji, perfil, nome, minha }] (conversa aberta)
      recebidas: [],             // reações novas que outras pessoas deixaram nas minhas mensagens
      busca: { termo: '', escopo: null, r: null, erro: '' },   // busca nas conversas (30/12/2026)
      addGrupo: false,           // escolhendo contatos para o grupo aberto
      digitando: {},             // perfil → { nome, ate }
      enviandoFoto: false,
      audios: {},                // conversa → áudio sendo gravado ou ainda não enviado
      anexos: {},                // conversa → foto escolhida e ainda não enviada { blob, url, idem, largura, altura }
      adm: { conversas: [], grupos: [], conversa: null, tipo: 'dm', msgs: [], mais: false }
    };
    const perfilAtual = () => M.perfis.find(p => p.id === M.perfil) || null;
    const conversaAtual = () => M.tipo === 'dm' ? M.conversas.find(c => c.id === M.conversa) || null : null;
    const grupoAtual = () => M.tipo === 'grupo' ? M.grupos.find(g => g.id === M.conversa) || null : null;
    const abertaAtual = () => conversaAtual() || grupoAtual();
    const admAtual = () => (M.adm.tipo === 'grupo' ? M.adm.grupos : M.adm.conversas).find(c => c.id === M.adm.conversa) || null;
    const contatos = () => M.conversas.filter(c => !c.bloqueada);

    /* ---------------------------------------------------------------- formatação */
    const ini = nome => String(nome || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase() || '?';
    // Fotos ficam no bucket público "imsg-fotos" (foto de personagem ou de grupo, on-game).
    const CFG = window.DUODECIMA_ONLINE || {};
    const fotoUrl = caminho => caminho ? `${CFG.supabaseUrl}/storage/v1/object/public/imsg-fotos/${caminho.split('/').map(encodeURIComponent).join('/')}` : '';
    const avatar = (p, cls = '') => `<span class="im-av im-cor-${esc(p?.cor || 'cinza')}${cls ? ' ' + cls : ''}${p?.foto ? ' tem-foto' : ''}" aria-hidden="true"${p?.foto ? ` data-nome="${esc(p?.nome || '')}"` : ''}>${p?.foto ? `<img src="${esc(fotoUrl(p.foto))}" alt="" loading="lazy" decoding="async">` : esc(ini(p?.nome))}</span>`;
    const ICONE_GRUPO = '<svg class="os-svg" viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><circle cx="16.5" cy="8" r="2.6"/><path d="M15.5 13.2c2.6-.3 4.4 1.3 5 4.3"/></svg>';
    const ICONE_SINO = '<svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path d="M3 7.5 1.5 6M21 7.5 22.5 6M2.5 12H1M21.5 12H23"/></svg>';
    const ICONE_FIG = '<svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.4 2.1 2 3.5 2s2.6-.6 3.5-2"/><circle cx="9" cy="10" r=".9" fill="currentColor"/><circle cx="15" cy="10" r=".9" fill="currentColor"/></svg>';
    const avatarGrupo = (g, cls = '') => `<span class="im-av im-av--grupo${cls ? ' ' + cls : ''}${g?.foto ? ' tem-foto' : ''}" aria-hidden="true"${g?.foto ? ` data-nome="${esc(g?.nome || '')}"` : ''}>${g?.foto ? `<img src="${esc(fotoUrl(g.foto))}" alt="" loading="lazy" decoding="async">` : ICONE_GRUPO}</span>`;
    // Vistos: um tique = enviada, dois = entregue, dois coloridos = visualizada.
    const TIQUE = '<svg viewBox="0 0 18 12" aria-hidden="true"><path d="M1.5 6.5 5 10l7-8"/></svg>';
    const TIQUES = '<svg viewBox="0 0 22 12" aria-hidden="true"><path d="M1.5 6.5 5 10l7-8"/><path d="M9.5 9.2 10.3 10l7-8"/></svg>';
    function estadoVisto(id, l) {
      if (!l) return 'enviada';
      if (l.lida_ate >= id) return 'lida';
      if (l.entregue_ate >= id) return 'entregue';
      return 'enviada';
    }
    const tiques = estado => `<span class="im-tiques is-${estado}" title="${{ enviada: 'Enviada', entregue: 'Entregue', lida: 'Visualizada' }[estado]}">${estado === 'enviada' ? TIQUE : TIQUES}</span>`;
    // Formatadores prontos: toLocale* monta um novo a cada chamada, e a conversa chama centenas de vezes.
    const fmt = o => new Intl.DateTimeFormat('pt-BR', o);
    const F_HORA = fmt({ hour: '2-digit', minute: '2-digit' }), F_SEM = fmt({ weekday: 'long' }), F_SEMC = fmt({ weekday: 'short' }),
      F_DM = fmt({ day: '2-digit', month: '2-digit' }), F_DMA = fmt({ day: '2-digit', month: '2-digit', year: '2-digit' }), F_ROT = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
    // Só mexe na tela se o conteúdo mudou.
    const porHtml = (el, html) => { if (!el || el.__h === html) return false; el.innerHTML = html; el.__h = html; return true; };
    function quando(iso, curto) {
      const d = new Date(iso);
      if (isNaN(d)) return '';
      const hoje = new Date();
      const dias = Math.floor((new Date(hoje.toDateString()) - new Date(d.toDateString())) / 864e5);
      const hora = F_HORA.format(d);
      if (dias === 0) return hora;
      if (dias === 1) return curto ? 'ontem' : 'ontem, ' + hora;
      if (dias < 7) return (curto ? F_SEMC : F_SEM).format(d).replace('.', '') + (curto ? '' : ', ' + hora);
      return (dias > 300 ? F_DMA : F_DM).format(d) + (curto ? '' : ', ' + hora);
    }
    const hora = iso => quando(iso).split(', ').pop();
    const dia = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toDateString(); };
    function rotuloDia(iso) {
      const d = new Date(iso);
      const dias = Math.floor((new Date(new Date().toDateString()) - new Date(d.toDateString())) / 864e5);
      if (dias === 0) return 'Hoje';
      if (dias === 1) return 'Ontem';
      return F_ROT.format(d);
    }
    /* Formatação como no Discord: ***negrito e itálico***, **negrito**, *itálico* ou _itálico_,
       __sublinhado__, ~~riscado~~, ||spoiler||, `código` e ```bloco```.
       O texto é escapado antes; só estas marcas viram HTML. */
    function formatar(txt) {
      const guardados = [];
      const guardar = html => `\u0000${guardados.push(html) - 1}\u0000`;
      let s = esc(txt);
      s = s.replace(/```(?:[a-z0-9]+\n)?([\s\S]+?)```/gi, (_, c) => guardar(`<code class="im-code im-code--bloco">${c.replace(/^\n+|\n+$/g, '')}</code>`));
      s = s.replace(/`([^`\n]+)`/g, (_, c) => guardar(`<code class="im-code">${c}</code>`));
      s = window.PrincipiaLinks(s, guardar);
      s = s.replace(/\|\|([\s\S]+?)\|\|/g, '<span class="im-spoiler" role="button" tabindex="0" aria-label="Spoiler: toque para ver">$1</span>');
      s = s.replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<b><i>$1</i></b>');
      s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<b>$1</b>');
      s = s.replace(/__(?=\S)([\s\S]*?\S)__/g, '<u>$1</u>');
      s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<s>$1</s>');
      s = s.replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g, '$1<i>$2</i>');
      s = s.replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, '$1<i>$2</i>');
      return s.replace(/\u0000(\d+)\u0000/g, (_, i) => guardados[i]);
    }
    /* Respostas: a mensagem começa com ⟦resp:<id>⟧ (mesmo truque das figurinhas: sem mudar o banco).
       A bolha mostra a citação da original; tocar nela leva até ela. */
    const RE_RESP = /^⟦resp:(\d{1,18})⟧\n?/;
    const semResposta = t => String(t || '').replace(RE_RESP, '');
    const respostaA = t => { const m = RE_RESP.exec(String(t || '')); return m ? Number(m[1]) : null; };
    const ROTULO_AUDIO = '🎤 Áudio';
    const ehAudio = m => !!m && (m.audio === true || m.anexo?.tipo === 'audio');
    function trechoDe(m) {
      if (!m) return 'Mensagem anterior';
      if (m.apagada) return 'Mensagem apagada';
      const e = especial(semResposta(m.texto));
      if (e) return e.tipo === 'figp' ? 'Figurinha' : e.tipo === 'fig' ? `Figurinha: ${e.nome}` : 'Chamou a atenção';
      const t = semMarcas(semResposta(m.texto)).replace(/\s+/g, ' ').trim();
      if (m.anexo && !t) return ehAudio(m) ? ROTULO_AUDIO : 'Foto';
      return t.length > 110 ? t.slice(0, 108) + '…' : t;
    }
    function nomeDe(m) {
      if (!m) return '';
      if (m.minha) return 'Você';
      if (M.tipo === 'grupo') return m.autor_nome || 'Alguém';
      return abertaAtual()?.outro?.nome || 'Contato';
    }
    function citacao(texto, msgs, autorNome) {
      const id = respostaA(texto);
      if (!id) return '';
      const orig = msgs.find(x => x.id === id);
      const quem = orig ? (autorNome ? autorNome(orig) : nomeDe(orig)) : '';
      return `<button type="button" class="im-citacao" data-im="ir-msg" data-id="${id}" title="Ver a mensagem respondida"><b>${esc(quem || 'Resposta')}</b><span>${esc(trechoDe(orig))}</span></button>`;
    }
    // Prévia na lista: sem as marcas e com o spoiler escondido.
    const semMarcas = t => semResposta(t).replace(/\|\|[\s\S]+?\|\|/g, '▒▒▒').replace(/```(?:[a-z0-9]+\n)?([\s\S]+?)```/gi, '$1')
      .replace(/(\*\*\*|\*\*|__|~~|`)(?=\S)([\s\S]*?\S)\1/g, '$2').replace(/(^|[^\w*])[*_](?=\S)([^*_\n]*?\S)[*_](?![\w*])/g, '$1$2');
    const previaEspecial = (e, minha) => e.tipo === 'figp' ? 'Figurinha' : e.tipo === 'fig' ? `Figurinha: ${e.nome}` : minha ? 'Você chamou a atenção' : 'Chamou sua atenção!';
    const previa = c => {
      if (!c.ultima) return 'Conversa nova. Diga olá!';
      if (c.ultima.apagada) return 'Mensagem apagada';
      const e = especial(c.ultima.texto);
      if (ehAudio(c.ultima)) return ROTULO_AUDIO;
      if (c.ultima.foto || c.ultima.anexo) return '📷 ' + (semMarcas(c.ultima.texto).trim() || 'Foto');
      return e ? previaEspecial(e, c.ultima.minha) : semMarcas(c.ultima.texto);
    };
    function previaGrupo(g) {
      const u = g.ultima;
      if (!u) return 'Grupo novo.';
      if (u.tipo === 'sistema') return `<i>${esc(u.texto)}</i>`;
      if (u.apagada) return '<i>Mensagem apagada</i>';
      const e = especial(u.texto);
      if (e?.tipo === 'chamar') return `<i>${u.minha ? 'Você chamou a atenção do grupo' : `${esc(u.autor_nome || '?')} chamou a atenção do grupo`}</i>`;
      const txt = ehAudio(u) ? ROTULO_AUDIO : u.foto || u.anexo ? '📷 ' + (semMarcas(u.texto).trim() || 'Foto') : e ? previaEspecial(e, u.minha) : semMarcas(u.texto);
      return `<b class="im-prev-autor">${u.minha ? 'Você' : esc(u.autor_nome || '?')}:</b> ${esc(txt)}`;
    }
    const vazio = (titulo, texto, extra = '') => `<div class="on-empty im-empty"><span class="on-empty-seal" aria-hidden="true"></span><h2>${titulo}</h2><p>${texto}</p>${extra}</div>`;
    const carregando = txt => `<div class="on-loading" role="status"><span class="on-spin" aria-hidden="true"></span>${esc(txt)}</div>`;
    const nItens = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

    /* ---------------------------------------------------------------- selo */
    // Conversa silenciada não entra no número vermelho (app, ícone e aba) nem no ponto de "outro perfil" (30/12/2026).
    // Dentro da lista, a contagem dela continua.
    const avisosDe = p => Math.max(0, (p.nao_lidas || 0) - (p.nao_lidas_mudas || 0));
    function contarPerfil() {
      const p = perfilAtual();
      if (!p) return;
      p.nao_lidas = p.nao_lidas_mudas = 0;
      const soma = (tipo, c) => { const n = c.bloqueei ? 0 : c.nao_lidas || 0; p.nao_lidas += n; if (ehSilenciada(tipo, c.id)) p.nao_lidas_mudas += n; };
      M.conversas.forEach(c => soma('dm', c));
      M.grupos.forEach(g => soma('grupo', g));
    }
    function atualizarSelo() {
      const total = M.perfis.reduce((s, p) => s + avisosDe(p), 0) + M.recebidas.filter(x => !x.muda).length;
      A.badge?.('imessage', total);
      const t = $('#imWinSub', win);
      if (t) t.textContent = total ? `${nItens(total, 'mensagem não lida', 'mensagens não lidas')}` : 'Mensagens entre personagens';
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
      if (!perfilAtual()) { M.conversas = []; M.grupos = []; return; }
      // Grupos são opcionais: se o banco ainda não tiver a seção 9.2, as conversas a dois seguem normais.
      const [dms, grupos, fixadas] = await Promise.all([
        rpc('imsg_conversas_de', { perfil: M.perfil }),
        rpc('imsg_grupos_de', { perfil: M.perfil }).catch(() => []),
        rpc('imsg_fixadas_de', { perfil: M.perfil }).catch(() => M.fixadas),   // falhou: mantém o que já estava na tela
        rpc('imsg_silenciadas_de', { perfil: M.perfil }).catch(() => M.silenciadas)
      ]).then(([a, b, c, d]) => { M.silenciadas = Array.isArray(d) ? d : []; silCache.set(M.perfil, { em: Date.now(), l: M.silenciadas }); return [a, b, c]; });
      M.conversas = dms || [];
      M.grupos = grupos || [];
      M.fixadas = Array.isArray(fixadas) ? fixadas : [];
      if (!M.figsMinhas) carregarMinhas().catch(() => {});
      contarPerfil();
      atualizarSelo();
    }
    async function carregarMsgs(antes) {
      if (!M.conversa) return;
      const id = M.conversa, tipo = M.tipo;
      M.carregandoMsgs = true;
      try {
        const lote = tipo === 'grupo'
          ? await rpc('imsg_grupo_mensagens_de', { grupo: id, perfil: M.perfil, antes: antes || null }) || []
          : await rpc('imsg_mensagens_de', { conversa: id, perfil: M.perfil, antes: antes || null }) || [];
        if (M.conversa !== id) return;
        // Atualização de fundo: mantém as mensagens antigas já carregadas, para ninguém perder o lugar na leitura.
        const velhas = !antes && M.msgsDe === id && lote.length && M.msgs.some(m => m.id === lote[0].id) ? M.msgs.filter(m => m.id < lote[0].id) : [];
        if (!velhas.length) M.mais = lote.length >= 60;
        M.msgs = antes ? [...lote, ...M.msgs] : [...velhas, ...lote];
        M.msgsDe = id;
        if (!antes && pendentes.length) lote.forEach(m => { if (m.minha) chegouPendente(m, id); });
        await Promise.all([carregarReacoes(id, tipo).catch(() => {}), antes ? null : carregarMsgsFixadas(id, tipo)]);
      } finally { M.carregandoMsgs = false; }
    }
    /* ---------------------------------------------------------------- reações */
    async function carregarReacoes(id = M.conversa, tipo = M.tipo) {
      const ids = M.msgs.filter(m => m.tipo !== 'sistema').map(m => m.id);
      if (!id || M.modo !== 'perfil' || !ids.length) { M.reacoes = new Map(); return; }
      const r = await rpc('imsg_reacoes_de', { perfil: M.perfil, conversa: tipo === 'grupo' ? null : id, grupo: tipo === 'grupo' ? id : null, de_id: Math.min(...ids), ate_id: Math.max(...ids) });
      if (M.conversa !== id) return;
      const mapa = new Map();
      (r || []).forEach(x => { if (!mapa.has(x.msg)) mapa.set(x.msg, []); mapa.get(x.msg).push(x); });
      M.reacoes = mapa;
    }
    const chaveReac = x => x.conversa || x.grupo;
    const lerVistas = () => { try { return JSON.parse(lerLocal(CHAVE_REAC, 'null')); } catch { return null; } };
    const gravarVistas = v => gravarLocal(CHAVE_REAC, JSON.stringify(v));
    // Reações que outras pessoas deixaram nas minhas mensagens. Na primeira vez neste aparelho, o que já existe conta como visto.
    async function carregarRecebidas(avisar) {
      if (!uid() || !membro()) { M.recebidas = []; return; }
      const r = await rpc('imsg_reacoes_recebidas', { depois: 0 }) || [];
      let v = lerVistas();
      if (!v || typeof v !== 'object') { v = {}; r.forEach(x => { v[chaveReac(x)] = Math.max(v[chaveReac(x)] || 0, x.id); }); }
      const aberta = M.modo === 'perfil' && M.tela === 'conversa' && WM.isOpen('imessage') && document.visibilityState === 'visible' ? M.conversa : null;
      if (aberta) r.filter(x => chaveReac(x) === aberta).forEach(x => { v[aberta] = Math.max(v[aberta] || 0, x.id); });
      gravarVistas(v);
      const antes = new Set(M.recebidas.map(x => x.id));
      M.recebidas = r.filter(x => x.id > (v[chaveReac(x)] || 0));
      if (avisar) {
        const nova = M.recebidas.filter(x => !antes.has(x.id) && !x.muda).pop();
        if (nova) toast(`${nova.quem} reagiu ${nova.emoji} à sua mensagem`);
      }
      atualizarSelo();
      if (WM.isOpen('imessage')) renderLista();
    }
    function reacoesVistas(id) {
      const minhas = M.recebidas.filter(x => chaveReac(x) === id);
      if (!minhas.length) return;
      const v = lerVistas() || {};
      v[id] = Math.max(v[id] || 0, ...minhas.map(x => x.id));
      gravarVistas(v);
      M.recebidas = M.recebidas.filter(x => chaveReac(x) !== id);
      atualizarSelo();
      renderLista();
    }
    const reacNova = id => { const l = M.recebidas.filter(x => chaveReac(x) === id); return l.length ? `<em class="im-reac-nova" title="${esc(l.length === 1 ? `${l[0].quem} reagiu ${l[0].emoji}` : `${l.length} reações novas`)}">${esc(l[l.length - 1].emoji)}</em>` : ''; };
    function podeReagir() {
      const c = abertaAtual(), p = perfilAtual();
      if (!c || !p?.ativo || M.modo !== 'perfil') return false;
      return M.tipo === 'grupo' ? !!c.ativo : !c.bloqueada;
    }
    function chipsReacao(id) {
      const l = M.reacoes.get(id);
      if (!l?.length) return '';
      const por = new Map();
      l.forEach(x => { if (!por.has(x.emoji)) por.set(x.emoji, []); por.get(x.emoji).push(x); });
      return `<div class="im-reacoes">${[...por].map(([e, q]) => {
        const minha = q.some(x => x.minha);
        const nomes = q.map(x => x.minha ? 'Você' : x.nome || '?').join(', ');
        return `<button type="button" class="im-reacao${minha ? ' is-minha' : ''}" data-im="reacao" data-id="${id}" data-emoji="${esc(e)}" title="${esc(nomes)}" aria-label="${esc(e)} de ${esc(nomes)}${minha ? ' (toque para tirar a sua)' : ''}"${podeReagir() ? '' : ' disabled'}>${esc(e)}${q.length > 1 ? `<b>${q.length}</b>` : ''}</button>`;
      }).join('')}</div>`;
    }
    function fecharBarra() {
      $$('.im-reagir-barra', body).forEach(x => x.remove());
      $$('.im-msg.is-reagindo', body).forEach(x => x.classList.remove('is-reagindo'));
    }
    // Barra de reações. No celular (segurar o balão) vem junto o menu com Responder, Copiar e Apagar,
    // que ali não ficam mais soltos embaixo de cada balão.
    function abrirBarra(id, comAcoes = false) {
      fecharBarra();
      const msg = $(`.im-msgs .im-msg[data-msg="${id}"]`, body);
      const col = msg && $('.im-msg-col', msg);
      if (!col) return;
      const pode = podeReagir() && !!msg.querySelector('[data-im="reagir"]');
      const m = M.msgs.find(x => x.id === id);
      const texto = m && !m.apagada ? semResposta(m.texto).trim() : '';
      const acoes = !comAcoes ? '' : [
        msg.querySelector('[data-im="responder"]') ? `<button type="button" data-im="responder" data-id="${id}">Responder</button>` : '',
        msg.querySelector('[data-im="figp-salvar"]') ? `<button type="button" data-im="figp-salvar" data-fig="${esc(msg.querySelector('[data-im="figp-salvar"]').dataset.fig)}">Salvar figurinha</button>` : '',
        texto && !texto.startsWith('⟦') ? `<button type="button" data-im="copiar" data-id="${id}">Copiar texto</button>` : '',
        podeEditar(m) ? `<button type="button" data-im="editar-msg" data-id="${id}">Editar</button>` : '',
        M.modo === 'perfil' && m && !m.apagada && m.tipo !== 'sistema' ? `<button type="button" data-im="fixar-msg" data-id="${id}" data-fixar="${msgFixada(id) ? '0' : '1'}">${msgFixada(id) ? 'Desafixar mensagem' : 'Fixar mensagem'}</button>` : '',
        msg.querySelector('[data-im="apagar"]') ? `<button type="button" class="is-perigo" data-im="apagar" data-id="${id}">Apagar para todos</button>` : ''
      ].join('');
      if (!pode && !acoes) return;
      const minha = (M.reacoes.get(id) || []).find(x => x.minha)?.emoji;
      const barra = document.createElement('div');
      barra.className = 'im-reagir-barra' + (acoes ? ' com-acoes' : '');
      barra.setAttribute('role', 'toolbar');
      barra.setAttribute('aria-label', pode ? 'Reagir à mensagem' : 'Ações da mensagem');
      barra.innerHTML = (pode ? `<div class="im-reagir-emojis">${REACOES.map(e => `<button type="button" data-im="reacao" data-id="${id}" data-emoji="${e}" aria-pressed="${e === minha}" title="${e === minha ? 'Tirar a reação' : 'Reagir com ' + e}">${e}</button>`).join('')}</div>` : '')
        + (acoes ? `<div class="im-reagir-acoes">${acoes}</div>` : '');
      col.append(barra);
      msg.classList.add('is-reagindo');
      const box = $('.im-msgs', body);
      const rb = box?.getBoundingClientRect();
      let r = barra.getBoundingClientRect();
      if (rb && r.top < rb.top + 4) { barra.classList.add('is-baixo'); r = barra.getBoundingClientRect(); }
      // Nunca sai pelos lados da janela (balões estreitos, janela pequena).
      if (rb) {
        const dx = r.left < rb.left + 6 ? rb.left + 6 - r.left : r.right > rb.right - 6 ? rb.right - 6 - r.right : 0;
        if (dx) barra.style.translate = `${dx}px 0`;
        if (barra.classList.contains('is-baixo') && r.bottom > rb.bottom) barra.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      barra.querySelector('[aria-pressed="true"], button')?.focus({ preventScroll: true });
    }
    async function reagir(id, emoji) {
      if (!podeReagir() || !REACOES.includes(emoji)) return;
      const p = perfilAtual();
      const l = (M.reacoes.get(id) || []).filter(x => !x.minha);
      const antes = (M.reacoes.get(id) || []).find(x => x.minha)?.emoji;
      if (antes !== emoji) l.push({ msg: id, emoji, perfil: M.perfil, nome: p?.nome, minha: true });
      M.reacoes.set(id, l);
      fecharBarra();
      renderMsgs();
      try { await rpc('imsg_reagir', { perfil: M.perfil, mensagem: id, grupo: M.tipo === 'grupo', emoji }); }
      catch (err) { toast(msgErro(err)); await carregarReacoes().catch(() => {}); renderMsgs(); }
    }
    async function carregarLeitura() {
      if (!M.conversa || M.modo !== 'perfil') return;
      const id = M.conversa;
      try {
        if (M.tipo === 'grupo') {
          const d = await rpc('imsg_grupo_detalhes', { grupo: id, perfil: M.perfil });
          if (M.conversa === id) M.grupoDet = d;
        } else {
          const l = await rpc('imsg_leitura_do_outro', { conversa: id, perfil: M.perfil });
          if (M.conversa === id) M.leitura = l;
        }
      } catch {}
    }
    async function carregarAdm() {
      const [c, g] = await Promise.all([rpc('imsg_adm_conversas'), rpc('imsg_adm_grupos').catch(() => [])]);
      M.adm.conversas = c || [];
      M.adm.grupos = g || [];
    }
    async function carregarAdmMsgs(antes) {
      const lote = M.adm.tipo === 'grupo'
        ? await rpc('imsg_adm_grupo_mensagens', { grupo: M.adm.conversa, antes: antes || null }) || []
        : await rpc('imsg_adm_mensagens', { conversa: M.adm.conversa, antes: antes || null }) || [];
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
          // O app recebeu: marca "entregue" para quem mandou.
          if (M.perfis.some(p => p.nao_lidas)) rpc('imsg_marcar_entregue').catch(() => {});
          if (M.modo === 'perfil') {
            await carregarConversas();
            await carregarRecebidas(false).catch(() => {});
            if (M.conversa && !abertaAtual()) { M.conversa = null; M.msgs = []; if (M.tela === 'conversa') M.tela = 'lista'; }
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
      const c = abertaAtual();
      if (!c || M.modo !== 'perfil' || M.tela !== 'conversa' || !WM.isOpen('imessage') || document.visibilityState !== 'visible') return;
      const ultima = M.msgs[M.msgs.length - 1];
      if (!ultima || !(c.nao_lidas > 0)) return;
      if (ultima.id <= marcando) return;
      marcando = ultima.id;
      const p = perfilAtual();
      if (p) {
        p.nao_lidas = Math.max(0, (p.nao_lidas || 0) - c.nao_lidas);
        if (ehSilenciada(M.tipo, c.id)) p.nao_lidas_mudas = Math.max(0, (p.nao_lidas_mudas || 0) - c.nao_lidas);
      }
      c.nao_lidas = 0;
      atualizarSelo();
      renderLista();
      if (M.tipo === 'grupo') rpc('imsg_grupo_marcar_lida', { grupo: c.id, perfil: M.perfil, ate: ultima.id }).catch(() => {});
      else rpc('imsg_marcar_lida', { conversa: c.id, perfil: M.perfil, ate: ultima.id }).catch(() => {});
    }
    // Grupo: a mensagem fica "visualizada" quando todos os outros leram.
    function leituraGrupo() {
      const outros = (M.grupoDet?.membros || []).filter(m => !m.eu);
      if (!outros.length) return null;
      return { lida_ate: Math.min(...outros.map(m => m.lida_ate || 0)), entregue_ate: Math.min(...outros.map(m => m.entregue_ate || 0)), outros };
    }

    /* ---------------------------------------------------------------- render */
    function render() {
      aplicarTemaIm();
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
      const digitava = document.activeElement?.matches?.('[data-im-busca]') && lado.contains(document.activeElement) ? document.activeElement.selectionEnd : null;
      const novo = porHtml(lado, `
        <header class="im-side-head">
          <button class="im-quem" type="button" data-im="menu" aria-expanded="${M.menu}" aria-haspopup="true">
            ${adm ? '<span class="im-av im-av--dono" aria-hidden="true">' + svg('shield') + '</span>' : avatar(p)}
            <span class="im-quem-txt"><b>${adm ? 'Todas as conversas' : esc(p?.nome || '')}</b><small>${adm ? 'Visão dos Donos · só leitura' : esc(p?.recado || p?.personagem || '')}</small></span>
            <svg class="os-svg im-quem-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>
            ${!adm && outros.some(avisosDe) ? '<i class="im-ponto" title="Há mensagens em outro perfil"></i>' : ''}
          </button>
          ${adm ? '' : `<button class="im-icone" type="button" data-im="perfil" title="Editar meu perfil: foto e status" aria-label="Editar meu perfil: foto e status"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg></button>`}
          ${adm ? '' : `<button class="im-icone" type="button" data-im="mais-menu" title="Novo contato ou grupo" aria-label="Novo contato ou grupo" aria-expanded="${M.menuMais}" aria-haspopup="true"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`}
        </header>
        ${M.menu ? `<div class="im-menu" role="menu">
          ${M.perfis.map(x => `<button type="button" role="menuitemradio" aria-checked="${!adm && x.id === M.perfil}" data-im="usar" data-id="${esc(x.id)}">${avatar(x)}<span><b>${esc(x.nome)}</b><small>${esc(x.personagem)}${x.ativo ? '' : ' · excluído'}</small></span>${avisosDe(x) ? `<em class="im-n">${avisosDe(x) > 99 ? '99+' : avisosDe(x)}</em>` : ''}</button>`).join('')}
          ${M.livres.length ? '<button type="button" role="menuitem" data-im="novo" class="im-menu-acao"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Criar perfil para outro personagem</button>' : ''}
          ${dono() ? `<button type="button" role="menuitemradio" aria-checked="${adm}" data-im="modo-dono" class="im-menu-acao">${svg('shield')}Todas as conversas (Dono)</button>` : ''}
        </div>` : ''}
        ${M.menuMais ? `<div class="im-menu im-menu--mais" role="menu">
          <button type="button" role="menuitem" data-im="adicionar"><span class="im-menu-ico" aria-hidden="true"><svg class="os-svg" viewBox="0 0 24 24"><circle cx="10" cy="8.5" r="3.4"/><path d="M3.5 19c1-3.4 3.6-5.2 6.5-5.2 1.4 0 2.7.4 3.8 1.2"/><path d="M18 14v6M15 17h6"/></svg></span><span><b>Adicionar contato</b><small>pela chave de acesso</small></span></button>
          <button type="button" role="menuitem" data-im="novo-grupo"><span class="im-menu-ico" aria-hidden="true">${ICONE_GRUPO}</span><span><b>Novo grupo</b><small>com os seus contatos</small></span></button>
        </div>` : ''}
        ${M.erro ? `<p class="on-alert" role="alert">${esc(M.erro)}</p>` : ''}
        ${adm ? '' : campoBusca()}
        <div class="im-lista" role="list"></div>
        <footer class="im-side-foot">
          ${adm ? '' : `<button class="os-btn os-btn--ghost" type="button" data-im="perfil">${svg('user')}Meu perfil: foto, status e chave</button>`}
          ${adm ? '' : botaoNotificacoes()}
          <a class="im-discord" href="${esc(A.IMESSAGE_DISCORD || '#')}" target="_blank" rel="noopener noreferrer">Canal antigo no Discord ↗</a>
        </footer>`);
      renderLista();
      if (!novo) { const i = $('[data-im-busca]', lado); if (i && i.value !== M.busca.termo) i.value = M.busca.termo; }
      else if (digitava != null) { const i = $('[data-im-busca]', lado); i?.focus({ preventScroll: true }); try { i?.setSelectionRange(digitava, digitava); } catch {} }
    }
    /* ---------------------------------------------------------------- busca nas conversas (30/12/2026)
       Contatos e grupos pelo nome (na hora) e mensagens no banco: só o que este perfil já pode ler. */
    const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const LUPA = '<svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>';
    let buscaT = 0;
    const alvoDaBusca = (tipo, id) => tipo === 'grupo' ? M.grupos.find(g => g.id === id) : M.conversas.find(c => c.id === id);
    function campoBusca() {
      const e = M.busca.escopo, a = e && alvoDaBusca(e.tipo, e.id);
      return `<div class="im-busca" role="search">${LUPA}<input type="search" data-im-busca value="${esc(M.busca.termo)}" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="${a ? 'Buscar nesta conversa' : 'Buscar'}" aria-label="${a ? 'Buscar nesta conversa' : 'Buscar contatos e mensagens'}"></div>
        ${a ? `<button class="im-busca-em" type="button" data-im="busca-geral" title="Buscar em todas as conversas">Em ${esc(e.tipo === 'grupo' ? a.nome : a.outro.nome)} <span aria-hidden="true">×</span><span class="os-vh">, buscar em todas</span></button>` : ''}`;
    }
    function limparBusca() { clearTimeout(buscaT); M.busca = { termo: '', escopo: null, r: null, erro: '' }; }
    // Trecho em volta do termo, sem as marcas de formatação e com o spoiler coberto.
    function trechoBusca(texto, termo) {
      const t = semMarcas(texto).replace(/\s+/g, ' ').trim(), n = semAcento(t), i = n.length === t.length ? n.indexOf(semAcento(termo)) : -1;
      if (i < 0) return esc(t.length > 90 ? t.slice(0, 88) + '…' : t);
      const de = Math.max(0, i - 28), ate = Math.min(t.length, i + termo.length + 58);
      return (de ? '…' : '') + esc(t.slice(de, i)) + '<mark>' + esc(t.slice(i, i + termo.length)) + '</mark>' + esc(t.slice(i + termo.length, ate)) + (ate < t.length ? '…' : '');
    }
    function listaBusca() {
      const termo = M.busca.termo.trim(), q = semAcento(termo), e = M.busca.escopo;
      if (q.length < 2) return e ? '<div class="im-lista-vazia"><p>Digite uma palavra para procurar nesta conversa.</p></div>' : null;
      const nomes = e ? [] : [...M.conversas.filter(c => semAcento(c.outro.nome).includes(q)).map(itemDm), ...M.grupos.filter(g => semAcento(g.nome).includes(q)).map(itemGrupo)];
      const r = M.busca.r;
      const msgs = !r ? '' : r.map(m => {
        const a = alvoDaBusca(m.tipo, m.alvo);
        if (!a) return '';
        const nome = m.tipo === 'grupo' ? a.nome : a.outro.nome, quem = m.minha ? 'Você: ' : m.tipo === 'grupo' ? `${m.autor_nome || 'Alguém'}: ` : '';
        return `<button class="im-item im-achado" type="button" role="listitem" data-im="achado" data-id="${Number(m.id)}" data-tipo="${m.tipo === 'grupo' ? 'grupo' : 'dm'}" data-alvo="${esc(m.alvo)}">
            ${m.tipo === 'grupo' ? avatarGrupo(a) : avatar(a.outro)}
            <span class="im-item-txt"><b>${esc(nome)}</b><small>${esc(quem)}${trechoBusca(m.texto, termo)}</small></span>
            <span class="im-item-meta"><small>${esc(quando(m.em, true))}</small></span>
          </button>`;
      }).join('');
      return (nomes.length ? `<h4 class="im-lista-sec">Contatos e grupos</h4>${nomes.join('')}` : '')
        + (msgs ? `<h4 class="im-lista-sec">Mensagens${r.length >= 50 ? ' · as 50 mais recentes' : ''}</h4>${msgs}` : '')
        + (M.busca.erro ? `<p class="on-alert" role="alert">${esc(M.busca.erro)}</p>` : !r ? '<p class="im-lista-vazia" role="status">Procurando…</p>' : !msgs && !nomes.length ? `<div class="im-lista-vazia" role="status"><p>Nada encontrado para “${esc(termo)}”.</p></div>` : '');
    }
    function buscarMsgs() {
      clearTimeout(buscaT);
      const b = M.busca, termo = b.termo.trim();
      b.r = null; b.erro = '';
      renderLista();
      if (semAcento(termo).length < 2) return;
      const perfil = M.perfil;
      buscaT = setTimeout(async () => {
        let r = [], erro = '';
        try { r = await rpc('imsg_buscar', { perfil, termo, conversa: b.escopo?.tipo === 'dm' ? b.escopo.id : null, grupo: b.escopo?.tipo === 'grupo' ? b.escopo.id : null }) || []; }
        catch (err) { erro = msgErro(err); }
        if (M.busca !== b || b.termo.trim() !== termo || M.perfil !== perfil) return;
        b.r = r; b.erro = erro;
        renderLista();
      }, 280);
    }
    // Abre a conversa e volta no histórico até a mensagem (60 por vez, com limite para não travar).
    async function abrirAchado(tipo, alvo, id) {
      if (!(M.conversa === alvo && M.tipo === tipo && M.tela === 'conversa' && M.msgs.length)) await abrir(alvo, tipo);
      for (let i = 0; i < 40 && M.conversa === alvo && M.mais && !M.msgs.some(m => m.id === id); i++) {
        const antes = M.msgs[0]?.id;
        await carregarMsgs(antes);
        if (M.msgs[0]?.id === antes) break;
      }
      if (M.conversa !== alvo) return;
      renderMsgs();
      requestAnimationFrame(() => irParaMsg(id, true));
    }
    function renderLista() {
      const l = $('.im-lista', body);
      if (l) porHtml(l, M.modo === 'dono' ? listaAdm() : listaBusca() ?? listaPerfil());
    }
    const quemDigita = id => {
      if (id !== M.conversa) return [];
      const agora = Date.now();
      return Object.entries(M.digitando).filter(([, v]) => v.ate > agora).map(([, v]) => v.nome);
    };
    function itemDm(c) {
      const dig = quemDigita(c.id).length;
      return `<button class="im-item${c.id === M.conversa && M.tipo === 'dm' && M.tela === 'conversa' ? ' is-atual' : ''}${c.nao_lidas && !c.bloqueei ? ' is-nova' : ''}" type="button" role="listitem" data-im="abrir" data-id="${esc(c.id)}">
          ${avatar(c.outro)}
          <span class="im-item-txt"><b>${esc(c.outro.nome)}</b><small>${dig ? '<i class="im-digitando-txt">digitando…</i>' : `${c.bloqueada ? '<i>Bloqueada</i> · ' : ''}${c.ultima?.minha && !c.ultima.apagada ? tiques(estadoVisto(c.ultima.id, { lida_ate: c.outro_lida_ate || 0, entregue_ate: c.outro_entregue_ate || 0 })) : ''}${esc(previa(c))}`}</small></span>
          <span class="im-item-meta"><small>${ehSilenciada('dm', c.id) ? ICONE_MUDO : ''}${fixadaEm('dm', c.id) ? ICONE_PIN : ''}${esc(quando(c.ultima?.em || c.ultima_em, true))}</small>${reacNova(c.id)}${c.nao_lidas && !c.bloqueei ? `<em class="im-n">${c.nao_lidas > 99 ? '99+' : c.nao_lidas}</em>` : ''}</span>
        </button>`;
    }
    function itemGrupo(g) {
      const dig = quemDigita(g.id);
      return `<button class="im-item${g.id === M.conversa && M.tipo === 'grupo' && M.tela === 'conversa' ? ' is-atual' : ''}${g.nao_lidas ? ' is-nova' : ''}${g.ativo ? '' : ' is-inativo'}" type="button" role="listitem" data-im="abrir-grupo" data-id="${esc(g.id)}">
          ${avatarGrupo(g)}
          <span class="im-item-txt"><b>${esc(g.nome)}</b><small>${dig.length ? `<i class="im-digitando-txt">${esc(dig.length === 1 ? dig[0] + ' está digitando…' : dig.length + ' pessoas digitando…')}</i>` : previaGrupo(g)}</small></span>
          <span class="im-item-meta"><small>${ehSilenciada('grupo', g.id) ? ICONE_MUDO : ''}${fixadaEm('grupo', g.id) ? ICONE_PIN : ''}${esc(quando(g.ultima?.em || g.ultima_em, true))}</small>${reacNova(g.id)}${g.nao_lidas ? `<em class="im-n">${g.nao_lidas > 99 ? '99+' : g.nao_lidas}</em>` : ''}</span>
        </button>`;
    }
    /* Silenciar (14/12/2026): por perfil e conversa; o grupo vale para a conta toda (30/12/2026). Silenciada não notifica o aparelho nem treme com
       "chamar atenção"; o contador de não lidas continua. */
    const silCache = new Map();   // perfil → { em, l }
    const ehSilenciada = (tipo, id, l = M.silenciadas) => !!l?.some(s => (tipo === 'grupo' ? s.grupo : s.conversa) === id);
    async function silenciadaPara(perfil, tipo, id) {
      let c = silCache.get(perfil);
      if (!c || Date.now() - c.em > 60000) {
        const l = await rpc('imsg_silenciadas_de', { perfil }).catch(() => c?.l || []);
        c = { em: Date.now(), l: Array.isArray(l) ? l : [] };
        silCache.set(perfil, c);
      }
      return ehSilenciada(tipo, id, c.l);
    }
    const ICONE_MUDO = '<svg class="os-svg im-mudo" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8.5a6 6 0 0 1 10.2-4.3M18 10.5c0 4.4 2 5.8 2 5.8H8"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/><path d="m3 3 18 18"/></svg>';
    async function alternarSilencio(tipo, id) {
      if (!id || M.modo !== 'perfil') return;
      const silenciar = !ehSilenciada(tipo, id);
      const antes = M.silenciadas;
      M.silenciadas = silenciar ? [...antes, { conversa: tipo === 'grupo' ? null : id, grupo: tipo === 'grupo' ? id : null }]
                                : antes.filter(x => (tipo === 'grupo' ? x.grupo : x.conversa) !== id);
      renderLista(); renderContato($('.im-main', body)); renderStatus?.();
      try {
        const r = await rpc('imsg_silenciar', { perfil: M.perfil, conversa: tipo === 'grupo' ? null : id, grupo: tipo === 'grupo' ? id : null, silenciar });
        if (Array.isArray(r)) M.silenciadas = r;
        silCache.clear();   // o grupo silenciado vale para todos os personagens da conta
        toast(silenciar ? (tipo === 'grupo' ? 'Grupo silenciado para todos os seus personagens: sem notificações e sem tremer a tela.' : 'Conversa silenciada: sem notificações e sem tremer a tela.') : 'Som e notificações de volta nesta conversa.');
        carregarMeus().then(() => { contarPerfil(); atualizarSelo(); if (WM.isOpen('imessage')) renderLado(); return carregarRecebidas(false); }).catch(() => {});
      } catch (err) { M.silenciadas = antes; toast(msgErro(err)); }
      renderLista(); renderContato($('.im-main', body));
    }
    const botaoSilenciar = (tipo, id) => M.modo !== 'perfil' ? '' : `<button class="os-btn im-btn-fixar" type="button" data-im="silenciar" data-tipo="${tipo}" data-id="${esc(id)}" aria-pressed="${ehSilenciada(tipo, id)}">${ICONE_MUDO}${ehSilenciada(tipo, id) ? 'Reativar notificações' : 'Silenciar conversa'}</button>`;

    /* Mensagens fixadas (14/12/2026): até 3 por conversa, para todos; faixa no topo da conversa. */
    async function carregarMsgsFixadas(id = M.conversa, tipo = M.tipo) {
      if (!id || M.modo !== 'perfil') { M.msgsFixadas = []; return; }
      try {
        const l = await rpc('imsg_msgs_fixadas_de', { perfil: M.perfil, conversa: tipo === 'grupo' ? null : id, grupo: tipo === 'grupo' ? id : null });
        if (M.conversa === id) M.msgsFixadas = Array.isArray(l) ? l : [];
      } catch { /* sem a migração: sem faixa */ }
      renderFaixaFixadas();
    }
    let faixaIdx = 0;
    function renderFaixaFixadas() {
      const th = $('.im-thread', body);
      if (!th || th.classList.contains('im-thread--adm')) return;
      let f = $('.im-fixadas-faixa', th);
      const l = M.msgsFixadas || [];
      if (!l.length) { f?.remove(); return; }
      if (!f) { f = document.createElement('button'); f.type = 'button'; f.className = 'im-fixadas-faixa'; f.dataset.im = 'ir-fixada'; $('.im-thread-head', th).after(f); }
      faixaIdx = faixaIdx % l.length;
      const x = l[faixaIdx];
      const e = especial(semResposta(x.texto));
      const t = e ? (e.tipo === 'chamar' ? 'Chamou a atenção' : 'Figurinha') : (semMarcas(semResposta(x.texto)).replace(/\s+/g, ' ').trim() || (ehAudio(x) ? ROTULO_AUDIO : x.foto ? '📷 Foto' : ''));
      f.dataset.id = x.msg;
      f.title = 'Ir para a mensagem fixada';
      porHtml(f, `${ICONE_PIN}<span><b>${l.length > 1 ? `Mensagem fixada ${faixaIdx + 1} de ${l.length}` : 'Mensagem fixada'}</b><small>${esc((M.tipo === 'grupo' ? (x.minha ? 'Você' : x.autor_nome || '?') + ': ' : '') + t)}</small></span>`);
    }
    const msgFixada = id => (M.msgsFixadas || []).some(x => x.msg === id);
    async function fixarMsg(id, fixar) {
      try {
        const l = await rpc('imsg_fixar_msg', { perfil: M.perfil, mensagem: id, grupo: M.tipo === 'grupo', fixar });
        M.msgsFixadas = Array.isArray(l) ? l : M.msgsFixadas;
        faixaIdx = 0;
        renderFaixaFixadas();
        toast(fixar ? 'Mensagem fixada no topo da conversa, para todos.' : 'Mensagem desafixada.');
      } catch (err) { toast(msgErro(err)); }
    }

    /* Conversas fixadas: ficam no topo, na ordem em que foram fixadas. */
    const fixadaEm = (tipo, id) => M.fixadas.find(f => (tipo === 'grupo' ? f.grupo : f.conversa) === id)?.em || null;
    const ICONE_PIN = '<svg class="os-svg im-pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 3 3v1H7v-1l3-3-1-6Z"/><path d="M12 14v6"/></svg>';
    async function alternarFixada(tipo, id) {
      if (!id || M.modo !== 'perfil') return;
      const fixar = !fixadaEm(tipo, id);
      if (fixar && M.fixadas.length >= 9) return toast('Dá para fixar até 9 conversas. Desafixe uma antes.');
      const antes = M.fixadas;
      M.fixadas = fixar ? [...antes, { conversa: tipo === 'grupo' ? null : id, grupo: tipo === 'grupo' ? id : null, em: new Date().toISOString() }]
                        : antes.filter(f => (tipo === 'grupo' ? f.grupo : f.conversa) !== id);
      renderLista(); renderContato($('.im-main', body));
      try {
        const r = await rpc('imsg_fixar', { perfil: M.perfil, conversa: tipo === 'grupo' ? null : id, grupo: tipo === 'grupo' ? id : null, fixar });
        if (Array.isArray(r)) M.fixadas = r;
        toast(fixar ? 'Conversa fixada no topo.' : 'Conversa desafixada.');
      } catch (err) { M.fixadas = antes; toast(msgErro(err)); }
      renderLista(); renderContato($('.im-main', body));
    }
    // Menu do item da lista (botão direito no computador, segurar no celular).
    function menuItem(el, x, y) {
      fecharMenuItem();
      const tipo = el.dataset.im === 'abrir-grupo' ? 'grupo' : 'dm', id = el.dataset.id;
      const fix = !!fixadaEm(tipo, id);
      const m = document.createElement('div');
      m.className = 'im-pop'; m.setAttribute('role', 'menu');
      m.innerHTML = `<button type="button" role="menuitem" data-im="fixar" data-tipo="${tipo}" data-id="${esc(id)}">${ICONE_PIN}${fix ? 'Desafixar conversa' : 'Fixar no topo'}</button>`
        + `<button type="button" role="menuitem" data-im="silenciar" data-tipo="${tipo}" data-id="${esc(id)}">${ICONE_MUDO}${ehSilenciada(tipo, id) ? 'Reativar notificações' : 'Silenciar'}</button>`;
      body.append(m);
      const rb = body.getBoundingClientRect(), r = m.getBoundingClientRect();
      m.style.left = Math.max(6, Math.min(x - rb.left, rb.width - r.width - 6)) + 'px';
      m.style.top = Math.max(6, Math.min(y - rb.top, rb.height - r.height - 6)) + 'px';
      el.classList.add('is-menu');
      m.querySelector('button').focus({ preventScroll: true });
    }
    function fecharMenuItem() { $$('.im-pop', body).forEach(x => x.remove()); $$('.im-item.is-menu', body).forEach(x => x.classList.remove('is-menu')); }
    function listaPerfil() {
      const todos = [
        ...M.conversas.map(c => ({ em: c.ultima?.em || c.ultima_em, fix: fixadaEm('dm', c.id), html: () => itemDm(c) })),
        ...M.grupos.map(g => ({ em: g.ultima?.em || g.ultima_em, fix: fixadaEm('grupo', g.id), html: () => itemGrupo(g) }))
      ];
      const fixadas = todos.filter(i => i.fix).sort((a, b) => String(a.fix).localeCompare(String(b.fix)));
      const itens = todos.filter(i => !i.fix).sort((a, b) => String(b.em).localeCompare(String(a.em)));
      if (fixadas.length) {
        return `<h4 class="im-lista-sec">${ICONE_PIN}Fixadas</h4>${fixadas.map(i => i.html()).join('')}`
          + (itens.length ? `<h4 class="im-lista-sec">Conversas</h4>${itens.map(i => i.html()).join('')}` : '');
      }
      if (!itens.length) return `<div class="im-lista-vazia"><p>Nenhum contato ainda.</p><p>Peça a chave de acesso de outro personagem em on e adicione aqui.</p><button class="os-btn os-btn--primary" type="button" data-im="adicionar">Adicionar contato</button></div>`;
      return itens.map(i => i.html()).join('');
    }
    const ladoAdm = (c, i) => c.lados[i] || { nome: 'perfil excluído' };
    const arrobaJ = j => j ? '@' + j : 'jogador sem @';
    function listaAdm() {
      const itens = [
        ...M.adm.conversas.map(c => ({ em: c.ultima_em, html: `
          <button class="im-item${c.id === M.adm.conversa && M.adm.tipo === 'dm' && M.tela === 'conversa' ? ' is-atual' : ''}" type="button" role="listitem" data-im="abrir-adm" data-tipo="dm" data-id="${esc(c.id)}">
            <span class="im-item-txt"><b>${esc(ladoAdm(c, 0).nome)} ↔ ${esc(ladoAdm(c, 1).nome)}</b><small>${esc(arrobaJ(ladoAdm(c, 0).jogador))} · ${esc(arrobaJ(ladoAdm(c, 1).jogador))} · ${nItens(c.total, 'mensagem', 'mensagens')}${c.bloqueada ? ' · bloqueada' : ''}</small></span>
            <span class="im-item-meta"><small>${esc(quando(c.ultima_em, true))}</small></span>
          </button>` })),
        ...M.adm.grupos.map(g => ({ em: g.ultima_em, html: `
          <button class="im-item${g.id === M.adm.conversa && M.adm.tipo === 'grupo' && M.tela === 'conversa' ? ' is-atual' : ''}" type="button" role="listitem" data-im="abrir-adm" data-tipo="grupo" data-id="${esc(g.id)}">
            ${avatarGrupo(g)}
            <span class="im-item-txt"><b>${esc(g.nome)}</b><small>Grupo · ${nItens(g.membros.length, 'participante', 'participantes')} · ${nItens(g.total, 'mensagem', 'mensagens')}</small></span>
            <span class="im-item-meta"><small>${esc(quando(g.ultima_em, true))}</small></span>
          </button>` }))
      ].sort((a, b) => String(b.em).localeCompare(String(a.em)));
      return itens.map(i => i.html).join('') || '<div class="im-lista-vazia"><p>Nenhuma conversa no iMessage ainda.</p></div>';
    }

    const voltar = '<button class="im-voltar" type="button" data-im="voltar" aria-label="Voltar para as conversas"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg></button>';
    function renderMain() {
      const main = $('.im-main', body);
      if (!main) return;
      entrarDigitando();
      if (M.tela !== 'conversa') main.classList.remove('tem-contato');
      if (M.tela === 'perfil') { main.innerHTML = telaPerfil(); return; }
      if (M.tela === 'novo') { main.innerHTML = `<div class="im-painel">${voltar}${formPerfil(null)}</div>`; return; }
      if (M.tela === 'adicionar') { main.innerHTML = telaAdicionar(); $('input[name="codigo"]', main)?.focus(); return; }
      if (M.tela === 'novo-grupo') { main.innerHTML = telaNovoGrupo(); $('input[name="nome"]', main)?.focus(); return; }
      if (M.tela === 'conversa' && M.modo === 'dono' && admAtual()) { renderThreadAdm(main); return; }
      if (M.tela === 'conversa' && abertaAtual()) { renderThread(main); return; }
      main.innerHTML = `<div class="im-nada"><span class="im-nada-ico" aria-hidden="true">${svg('phone')}</span><p>${M.modo === 'dono' ? 'Escolha uma conversa para ler.' : 'Escolha uma conversa, adicione um contato pela chave de acesso ou crie um grupo no +.'}</p></div>`;
    }

    function formPerfil(p) {
      const editar = !!p;
      const livres = M.livres;
      return `<form class="on-form im-form" data-im-form="${editar ? 'editar' : 'criar'}">
        <h3 class="im-form-tit">${editar ? 'Nome, status e cor' : M.perfis.length ? 'Novo perfil' : 'Crie o perfil do seu personagem'}</h3>
        ${editar ? '' : '<p class="on-hint">Cada personagem tem o próprio perfil e a própria chave de acesso. Só quem tiver a chave consegue falar com ele.</p>'}
        ${editar ? '' : `<label class="on-field on-field--wide"><span>Personagem</span><select name="personagem" required>${livres.map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('')}</select></label>`}
        <label class="on-field on-field--wide"><span>Nome no iMessage</span><input name="nome" required maxlength="40" autocomplete="off" value="${esc(p?.nome || livres[0]?.nome || '')}" placeholder="Como os contatos veem este personagem"></label>
        <label class="on-field on-field--wide"><span>Status <small>(opcional, aparece embaixo do nome)</small></span><input name="recado" maxlength="140" autocomplete="off" value="${esc(p?.recado || '')}" placeholder="Ex.: em patrulha até o pôr do sol"></label>
        <fieldset class="im-cores"><legend>Cor</legend>${CORES.map(([c, nome], i) => `<label class="im-cor im-cor-${c}" title="${nome}"><input type="radio" name="cor" value="${c}"${(p ? p.cor === c : i === 0) ? ' checked' : ''}><span class="os-vh">${nome}</span></label>`).join('')}</fieldset>
        <div class="on-actions"><button class="os-btn os-btn--primary" type="submit">${editar ? 'Salvar alterações' : 'Criar perfil'}</button></div>
      </form>`;
    }
    const botaoFoto = (rotulo, attr) => `<label class="os-btn os-btn--primary im-foto-escolher">${rotulo}<input type="file" accept="image/*,.heic,.heif" ${attr} class="im-foto-input"${M.enviandoFoto ? ' disabled' : ''}></label>`;
    const CAMERA = '<svg class="os-svg" viewBox="0 0 24 24"><path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4z"/><circle cx="12" cy="13" r="3.4"/></svg>';
    function telaPerfil() {
      const p = perfilAtual();
      if (!p) return '';
      // Foto e dados editáveis direto, sem passo extra (como o perfil do WhatsApp).
      return `<div class="im-painel">${voltar}
        <div class="im-cartao">
          <label class="im-foto-edit" title="Escolher foto de perfil">
            ${avatar(p, 'im-av--g')}
            <span class="im-foto-btn" aria-hidden="true">${M.enviandoFoto ? '<span class="on-spin"></span>' : CAMERA}</span>
            <span class="os-vh">Escolher foto de perfil</span>
            <input type="file" accept="image/*,.heic,.heif" data-im-foto class="im-foto-input"${M.enviandoFoto ? ' disabled' : ''}>
          </label>
          <div class="im-foto-acoes">
            ${botaoFoto(p.foto ? 'Trocar foto' : 'Escolher foto', 'data-im-foto')}
            ${p.foto ? '<button class="os-btn os-btn--ghost" type="button" data-im="tirar-foto">Remover</button>' : ''}
          </div>
          <small class="im-foto-dica">${esc(p.personagem)}</small>
        </div>
        ${formPerfil(p)}
        <section class="im-chave">
          <h3>Chave de acesso</h3>
          <p>Passe esta chave em on para quem pode falar com ${esc(p.nome)}. Quem adicionar a chave aparece nas suas conversas.</p>
          <div class="im-chave-linha"><code>${esc(p.chave)}</code><button class="os-btn" type="button" data-im="copiar-chave">Copiar</button></div>
          <details class="im-chave-trocar"><summary>A chave vazou?</summary>
            <p>Gere uma chave nova: a antiga para de funcionar na hora. Quem já está nas suas conversas continua lá.</p>
            <button class="os-btn on-btn-danger" type="button" data-im="nova-chave">Gerar chave nova</button>
          </details>
        </section>
        <section class="im-chave im-temas">
          <h3>Tema do iMessage</h3>
          <p>Muda só o que você vê usando ${esc(p.nome)}: a janela inteira do iMessage (lista, conversa e campo de mensagem). Fica salvo na sua conta e vale em qualquer aparelho.</p>
          <div class="im-temas-grade" role="radiogroup" aria-label="Tema do iMessage">${TEMAS_IM.map(([id, nome, cor, fundo]) => `<button type="button" role="radio" aria-checked="${temaDe(p.id) === id}" data-im="tema-im" data-id="${id}" style="--t-cor:${cor};--t-fundo:${fundo}"><i aria-hidden="true"><span></span></i>${esc(nome)}</button>`).join('')}</div>
        </section>
        ${p.ativo ? '' : '<p class="on-alert">Este personagem foi excluído da conta: o perfil fica só para leitura.</p>'}
      </div>`;
    }
    // O tema mora no perfil, na conta (imsg_perfis.tema). O aparelho guarda uma cópia: serve quando o banco
    // ainda não tem a coluna e, na primeira vez, leva para a conta o tema escolhido antes nesse aparelho.
    const valido = t => TEMAS_IM.some(x => x[0] === t);
    const temaLocal = id => { try { return localStorage.getItem(CHAVE_TEMA(id)); } catch { return null; } };
    const subindo = new Set();
    function temaDe(id) {
      const p = M.perfis.find(x => x.id === id);
      const conta = p?.tema, local = temaLocal(id);
      if (!valido(conta)) return valido(local) ? local : 'legiao';   // banco sem a coluna: fica no aparelho
      let migrado = true;
      try { migrado = localStorage.getItem(CHAVE_TEMA(id) + '_conta') === '1'; } catch { /* sem armazenamento */ }
      // Só na primeira vez neste aparelho: o tema escolhido antes (só local) sobe para a conta.
      if (!migrado) {
        try { localStorage.setItem(CHAVE_TEMA(id) + '_conta', '1'); } catch { /* sem armazenamento */ }
        if (conta === 'legiao' && valido(local) && local !== 'legiao' && !subindo.has(id)) {
          subindo.add(id);
          p.tema = local;
          rpc('imsg_definir_tema', { perfil: id, tema: local }).catch(() => {});
          return local;
        }
      }
      if (local !== conta) { try { localStorage.setItem(CHAVE_TEMA(id), conta); } catch { /* sem armazenamento */ } }
      return conta;
    }
    async function escolherTema(id, tema) {
      const p = M.perfis.find(x => x.id === id);
      const antes = p?.tema;
      try { localStorage.setItem(CHAVE_TEMA(id), tema); } catch { /* sem armazenamento */ }
      if (p) p.tema = tema;
      aplicarTemaIm();
      try { await rpc('imsg_definir_tema', { perfil: id, tema }); }
      catch (err) { if (p) p.tema = antes; toast('O tema ficou só neste aparelho: ' + msgErro(err)); }
    }
    function aplicarTemaIm() {
      const t = M.perfil && M.modo === 'perfil' ? temaDe(M.perfil) : 'legiao';
      if (t === 'legiao') delete win.dataset.imTema; else win.dataset.imTema = t;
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
    // Lista de contatos para marcar (novo grupo ou adicionar ao grupo aberto).
    function escolherContatos(excluir = []) {
      const lista = contatos().filter(c => !excluir.includes(c.outro.id));
      if (!lista.length) return '<p class="on-hint im-escolha-vazia">Nenhum contato disponível. Adicione contatos pela chave de acesso primeiro.</p>';
      return `<div class="im-escolha" role="group" aria-label="Contatos">${lista.map(c => `
        <label class="im-escolha-item">${avatar(c.outro)}<span><b>${esc(c.outro.nome)}</b>${c.outro.recado ? `<small>${esc(c.outro.recado)}</small>` : ''}</span><input type="checkbox" name="membro" value="${esc(c.outro.id)}"><i class="im-check" aria-hidden="true"></i></label>`).join('')}</div>`;
    }
    function telaNovoGrupo() {
      return `<div class="im-painel">${voltar}
        <form class="on-form im-form" data-im-form="novo-grupo">
          <h3 class="im-form-tit">Novo grupo</h3>
          <p class="on-hint">Você administra o grupo: muda nome e foto e remove participantes. Qualquer participante pode adicionar os próprios contatos.</p>
          <label class="on-field on-field--wide"><span>Nome do grupo</span><input name="nome" required maxlength="60" autocomplete="off" placeholder="Ex.: Primeira Coorte"></label>
          <div class="on-field on-field--wide"><span>Participantes</span>${escolherContatos()}</div>
          <div class="on-actions"><button class="os-btn os-btn--primary" type="submit">Criar grupo</button></div>
        </form>
      </div>`;
    }

    // Devolve um HTML por balão (ou aviso), para trocar na tela só os que mudaram.
    function bolhas(msgs, autorNome) {
      const partes = [];
      let diaAnt = '';
      const grupo = M.tipo === 'grupo' && !autorNome;
      const vistos = !autorNome;
      const lg = grupo ? leituraGrupo() : null;
      const leitura = grupo ? lg : M.leitura;
      const ultimaMinha = vistos ? [...msgs].reverse().find(m => m.minha && !m.apagada && m.tipo !== 'sistema') : null;
      msgs.forEach((m, i) => {
        const d = dia(m.em);
        if (d !== diaAnt) { partes.push(`<div class="im-dia"><span>${esc(rotuloDia(m.em))}</span></div>`); diaAnt = d; }
        if (m.tipo === 'sistema') { partes.push(`<div class="im-aviso"><span>${esc(m.texto)}</span></div>`); return; }
        const esp = m.apagada ? null : especial(m.texto);
        if (esp?.tipo === 'chamar') {
          const quem = m.minha ? 'Você' : autorNome ? autorNome(m) : grupo ? (m.autor_nome || 'Alguém') : (abertaAtual()?.outro?.nome || 'Seu contato');
          const frase = m.minha ? 'chamou a atenção' : autorNome ? 'chamou a atenção' : grupo ? 'chamou a atenção do grupo' : 'está chamando sua atenção!';
          partes.push(`<div class="im-aviso im-aviso--chamar" data-msg="${m.id}"><span>${ICONE_SINO}<b>${esc(quem)}</b> ${frase} <small>${esc(hora(m.em))}</small></span></div>`);
          return;
        }
        const prox = msgs[i + 1];
        const ant = msgs[i - 1];
        const mesmoLado = prox && prox.tipo !== 'sistema' && prox.minha === m.minha && (!grupo || prox.autor === m.autor) && dia(prox.em) === d && (new Date(prox.em) - new Date(m.em)) < 5 * 6e4;
        const continua = grupo && !m.minha && ant && ant.tipo !== 'sistema' && !ant.minha && ant.autor === m.autor && dia(ant.em) === d && (new Date(m.em) - new Date(ant.em)) < 5 * 6e4;
        const estado = vistos && m.minha && !m.apagada ? estadoVisto(m.id, leitura) : null;
        const ehUltima = ultimaMinha && m.id === ultimaMinha.id;
        let legenda = '';
        if (ehUltima) {
          if (grupo && lg) {
            const leram = lg.outros.filter(o => (o.lida_ate || 0) >= m.id);
            legenda = leram.length === lg.outros.length ? 'Visualizada por todos' : leram.length ? `Visualizada por ${leram.length} de ${lg.outros.length}` : estado === 'entregue' ? 'Entregue' : 'Enviada';
          } else {
            legenda = estado === 'lida' ? `Visualizada${M.leitura?.lida_em ? ' ' + (quando(M.leitura.lida_em).includes(',') ? quando(M.leitura.lida_em) : 'às ' + quando(M.leitura.lida_em)) : ''}` : estado === 'entregue' ? 'Entregue' : 'Enviada';
          }
        }
        const quemLeu = ehUltima && grupo && lg ? lg.outros.filter(o => (o.lida_ate || 0) >= m.id).map(o => o.nome).join(', ') : '';
        const pend = !!m.pendente;   // acabou de ser enviada e o servidor ainda não respondeu
        if (pend) legenda = ehUltima ? 'Enviando…' : '';
        const nomeAutor = autorNome ? autorNome(m) : grupo && !m.minha && !continua ? (m.autor_nome || 'perfil excluído') : '';
        partes.push(`<div class="im-msg${pend ? ' is-pendente' : ''}${m.minha ? ' is-minha' : ''}${m.apagada ? ' is-apagada' : ''}${esp?.tipo === 'fig' || esp?.tipo === 'figp' ? ' is-fig' : ''}${!esp && !m.apagada && soEmojis(m.texto) ? ' is-emoji' : ''}${mesmoLado && !ehUltima ? ' is-seguida' : ''}${grupo && !m.minha ? ' is-grupo' : ''}"${pend ? '' : ` data-msg="${m.id}"`}>
          ${grupo && !m.minha ? `<span class="im-msg-av">${mesmoLado ? '' : avatar({ nome: m.autor_nome, cor: m.autor_cor, foto: m.autor_foto })}</span>` : ''}
          <div class="im-msg-col">
            ${nomeAutor ? `<small class="im-autor${grupo ? ' im-cor-' + esc(m.autor_cor || 'cinza') : ''}">${esc(nomeAutor)}</small>` : ''}
            <div class="im-bolha${m.anexo && (!m.apagada || autorNome) ? (ehAudio(m) ? ' tem-audio' : ' tem-anexo') : ''}">${m.anexo && (!m.apagada || autorNome) ? (ehAudio(m) ? (m.apagada ? '' : citacao(m.texto, msgs, autorNome)) + audioHTML(m.anexo.id, m.anexo.duracao, m.anexo.onda) : fotoAnexo(m.anexo)) : ''}${m.apagada || ehAudio(m) ? '' : citacao(m.texto, msgs, autorNome)}${m.apagada && !autorNome ? '<i>Mensagem apagada</i>' : m.anexo && !semResposta(m.texto).trim() ? '' : esp?.tipo === 'figp' ? `<img class="im-fig im-figp" data-figp="${esp.id}" alt="Figurinha" width="128" height="128" decoding="async">` : esp?.tipo === 'fig' ? `<img class="im-fig" src="${semMovimento.matches ? figParada(esp.id) : figAnimada(esp.id)}" alt="Figurinha: ${esc(esp.nome)}" title="${esc(esp.nome)}" width="128" height="128" loading="lazy" decoding="async">` : formatar(semResposta(m.texto))}${m.apagada && autorNome ? ' <em class="im-tag">apagada</em>' : ''}${estado ? `<span class="im-bolha-meta">${m.editada && !m.apagada ? '<i class="im-editada">editada</i>' : ''}${esc(hora(m.em))}${tiques(estado)}</span>` : ''}</div>
            ${!autorNome && !m.apagada ? chipsReacao(m.id) : ''}
            <span class="im-hora">${legenda ? `<b class="im-visto is-${estado}"${quemLeu ? ` title="Visualizada por: ${esc(quemLeu)}"` : ''}>${esc(legenda)}</b>` : estado ? '' : (m.editada && !m.apagada ? '<i class="im-editada">editada</i> ' : '') + esc(quando(m.em))}${!pend && !m.apagada && !autorNome && podeReagir() ? `<button type="button" class="im-apagar im-reagir" data-im="reagir" data-id="${m.id}" title="Reagir (ou segure o balão, no celular)">Reagir</button>` : ''}${!pend && !m.apagada && !autorNome ? `<button type="button" class="im-apagar im-responder" data-im="responder" data-id="${m.id}" title="Responder a esta mensagem (ou clique duas vezes no balão)">Responder</button>` : ''}${!pend && esp?.tipo === 'figp' && !autorNome && !figSalva(esp.id) ? `<button type="button" class="im-apagar" data-im="figp-salvar" data-fig="${esp.id}" title="Guardar nas suas figurinhas">Salvar figurinha</button>` : ''}${!pend && m.minha && !m.apagada && !autorNome ? `<button type="button" class="im-apagar" data-im="apagar" data-id="${m.id}" title="Apagar para todos">Apagar</button>` : ''}</span>
          </div>
        </div>`);
      });
      return partes;
    }

    function renderThread(main) {
      const grupo = M.tipo === 'grupo';
      const c = abertaAtual();
      const p = perfilAtual();
      const mesmo = main.querySelector(`.im-thread[data-conversa="${c.id}"]`);
      if (!mesmo) {
        main.innerHTML = `<div class="im-thread" data-conversa="${esc(c.id)}">
          <header class="im-thread-head">${voltar}
            <button class="im-thread-contato" type="button" data-im="contato" title="${grupo ? 'Ver os dados do grupo' : 'Ver o perfil do contato'}"><span class="im-thread-av"></span><span class="im-thread-quem"><b></b><small></small></span></button>
            <button class="im-icone im-thread-lupa" type="button" data-im="buscar-aqui" title="Buscar nesta conversa" aria-label="Buscar nesta conversa">${LUPA}</button>
          </header>
          <div class="im-msgs" tabindex="0" aria-label="Mensagens"></div>
          <div class="im-digitando" aria-hidden="true" hidden><span></span><span></span><span></span></div>
          <div class="im-resp" hidden><div class="im-resp-txt"><b></b><span></span></div><button type="button" class="im-resp-x" data-im="cancelar-resp" aria-label="Cancelar a resposta">×</button></div>
          <form class="im-compor" data-im-form="enviar">
            <div class="im-figs" role="dialog" aria-label="Emojis e figurinhas" hidden>
              <div class="im-figs-abas" role="tablist">
                <button type="button" role="tab" data-im="aba-emo" data-aba="emo" aria-selected="true">Emojis</button>
                <button type="button" role="tab" data-im="aba-emo" data-aba="fig" aria-selected="false">Figurinhas</button>
                <button type="button" role="tab" data-im="aba-emo" data-aba="minhas" aria-selected="false">Minhas</button>
              </div>
              <div class="im-emo-grade" data-painel="emo"></div>
              <div class="im-figs-grade" data-painel="fig" hidden>${FIGS.map(([id, nome]) => `<button type="button" data-im="fig" data-id="${id}" title="${esc(nome)}" aria-label="Enviar figurinha: ${esc(nome)}"><img data-src="${figParada(id)}" alt="" width="40" height="40" decoding="async"></button>`).join('')}</div>
              <small class="im-figs-pe" data-painel="fig" hidden>Figurinhas animadas Noto Emoji, do Google (CC BY 4.0)</small>
              <div class="im-figs-minhas" data-painel="minhas" hidden></div>
            </div>
            <div class="im-anexo-prev" hidden></div>
            <div class="im-extras">
              ${fotosLigadas() ? `<label class="im-extra im-extra-foto" title="Enviar foto" aria-label="Enviar foto">${CAMERA}<input type="file" accept="image/*,.heic,.heif" data-im-anexo class="im-foto-input"></label>` : ''}
              <button class="im-extra" type="button" data-im="figurinhas" aria-expanded="false" title="Emojis e figurinhas" aria-label="Emojis e figurinhas">${ICONE_FIG}</button>
              <button class="im-extra" type="button" data-im="chamar" title="Chamar a atenção (faz a tela do contato tremer)" aria-label="Chamar a atenção">${ICONE_SINO}</button>
            </div>
            <label class="os-vh" for="imTexto">Mensagem</label>
            <textarea id="imTexto" name="texto" rows="1" maxlength="${LIMITE}" title="Ctrl+B negrito · Ctrl+I itálico · Ctrl+U sublinhado · Ctrl+Shift+X riscado · Ctrl+E código · Ctrl+Shift+S spoiler"></textarea>
            <small class="im-cont" aria-live="polite"></small>
            ${AUD.suporte() ? `<button class="im-enviar im-mic" type="button" data-im="audio-gravar" title="Gravar áudio" aria-label="Gravar áudio">${ICONE_MIC}</button>` : ''}
            <div class="im-gravador" role="group" aria-label="Mensagem de áudio" hidden></div>
            <button class="im-enviar" type="submit" aria-label="Enviar"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
          </form>
        </div>`;
        const ta = $('#imTexto', main);
        ta.value = M.rascunhos[c.id] || '';
        crescer(ta);
      }
      porHtml($('.im-thread-av', main), grupo ? avatarGrupo(c) : avatar(c.outro));
      $('.im-thread-quem b', main).textContent = grupo ? c.nome : c.outro.nome;
      renderStatus();
      renderContato(main);
      const form = $('.im-compor', main);
      const ta = $('#imTexto', main);
      const travado = grupo ? !c.ativo || !p?.ativo : c.bloqueada || !p?.ativo;
      form.classList.toggle('is-travado', travado);
      ta.disabled = travado;
      const inFoto = $('[data-im-anexo]', form);
      if (inFoto) inFoto.disabled = travado;
      if (travado) { delete M.anexos[c.id]; descartarAudio(c.id); }
      renderAnexoPrev();
      renderGravador();
      ta.placeholder = grupo
        ? (!c.ativo ? 'Você não participa mais deste grupo.' : !p?.ativo ? 'Personagem excluído: só leitura.' : `Mensagem como ${p.nome}`)
        : c.bloqueada ? (c.bloqueei ? 'Você bloqueou esta conversa.' : 'Não é possível enviar mensagens nesta conversa.') : !p?.ativo ? 'Personagem excluído: só leitura.' : `Mensagem como ${p.nome}`;
      // No celular o campo é estreito: "Mensagem como Fulano" quebrava em duas linhas e saía cortado.
      if (!travado && matchMedia('(max-width:759px)').matches) { ta.setAttribute('aria-label', ta.placeholder); ta.placeholder = 'Mensagem'; }
      renderMsgs();
      renderResp();
    }

    /* Linha abaixo do nome: "digitando…", o status ou os participantes do grupo. */
    function renderStatus() {
      const c = abertaAtual();
      const st = $('.im-thread-quem small', body);
      const bolha = $('.im-digitando', body);
      const dig = c ? quemDigita(c.id) : [];
      const ativo = dig.length > 0;
      if (st && c) {
        if (M.tipo === 'grupo') {
          const nomes = (M.grupoDet?.membros || []).map(m => m.eu ? 'Você' : m.nome);
          st.textContent = ativo ? (dig.length === 1 ? `${dig[0]} está digitando…` : `${dig.join(', ')} estão digitando…`)
            : nomes.length ? nomes.join(', ') : nItens(c.membros || 0, 'participante', 'participantes');
        } else {
          st.textContent = ativo ? 'digitando…' : c.outro.recado || 'toque para ver o perfil';
        }
        st.classList.toggle('is-digitando', ativo);
      }
      if (bolha && bolha.hidden === ativo) {
        const box = $('.im-msgs', body);
        const noFim = box && box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        bolha.hidden = !ativo;
        if (ativo && noFim) box.scrollTop = box.scrollHeight;
      }
    }

    /* Painel lateral: "Dados do contato" (conversa a dois) ou "Dados do grupo". */
    function renderContato(main) {
      const c = abertaAtual();
      main.classList.toggle('tem-contato', !!(M.contato && c));
      let painel = $('.im-contato', main);
      if (!M.contato || !c) { painel?.remove(); return; }
      if (!painel) { painel = document.createElement('aside'); painel.className = 'im-contato'; painel.setAttribute('aria-label', M.tipo === 'grupo' ? 'Dados do grupo' : 'Perfil do contato'); main.append(painel); }
      const fechar = `<header class="im-contato-head"><button class="im-voltar im-contato-fechar" type="button" data-im="fechar-contato" aria-label="Fechar"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button><b>${M.tipo === 'grupo' ? (M.addGrupo ? 'Adicionar participantes' : 'Dados do grupo') : 'Dados do contato'}</b></header>`;
      if (M.tipo === 'grupo') { painel.innerHTML = fechar + painelGrupo(c); return; }
      const desde = c.criada_em ? new Date(c.criada_em).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      painel.innerHTML = fechar + `
        <div class="im-contato-corpo">
          ${avatar(c.outro, 'im-av--xg')}
          <h3>${esc(c.outro.nome)}</h3>
          ${c.outro.recado ? `<p class="im-contato-recado">“${window.PrincipiaLinks(esc(c.outro.recado))}”</p>` : ''}
          ${desde ? `<p class="im-contato-desde">Nas suas conversas desde ${esc(desde)}</p>` : ''}
          <div class="im-contato-botoes">${botaoFixar('dm', c.id)}${botaoSilenciar('dm', c.id)}</div>
          ${c.bloqueada && !c.bloqueei ? '<p class="im-contato-desde">Esta conversa está bloqueada.</p>' : `<button class="os-btn${c.bloqueei ? '' : ' on-btn-danger'}" type="button" data-im="bloquear">${c.bloqueei ? 'Desbloquear' : `Bloquear ${esc(c.outro.nome)}`}</button>`}
        </div>`;
    }
    const botaoFixar = (tipo, id) => M.modo !== 'perfil' ? '' : `<button class="os-btn im-btn-fixar" type="button" data-im="fixar" data-tipo="${tipo}" data-id="${esc(id)}" aria-pressed="${!!fixadaEm(tipo, id)}">${ICONE_PIN}${fixadaEm(tipo, id) ? 'Desafixar conversa' : 'Fixar no topo da lista'}</button>`;
    function painelGrupo(g) {
      const det = M.grupoDet && M.grupoDet.id === g.id ? M.grupoDet : null;
      if (!det) return `<div class="im-contato-corpo">${carregando('Carregando o grupo…')}</div>`;
      if (M.addGrupo) {
        return `<form class="im-contato-corpo im-add-grupo" data-im-form="add-grupo">
          <p class="on-hint">Só aparecem os seus contatos que ainda não estão no grupo.</p>
          ${escolherContatos(det.membros.map(m => m.id))}
          <div class="on-actions"><button class="os-btn" type="button" data-im="cancelar-add">Cancelar</button><button class="os-btn os-btn--primary" type="submit">Adicionar</button></div>
        </form>`;
      }
      const criado = det.criado_em ? new Date(det.criado_em).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      const admin = det.sou_admin && det.ativo;
      return `<div class="im-contato-corpo">
          ${admin ? `<label class="im-foto-edit" title="Trocar a foto do grupo">${avatarGrupo(det, 'im-av--xg')}<span class="im-foto-btn" aria-hidden="true">${M.enviandoFoto ? '<span class="on-spin"></span>' : CAMERA}</span><span class="os-vh">Trocar a foto do grupo</span><input type="file" accept="image/*,.heic,.heif" data-im-foto-grupo class="im-foto-input"${M.enviandoFoto ? ' disabled' : ''}></label>` : avatarGrupo(det, 'im-av--xg')}
          ${admin && det.foto ? '<button class="im-link" type="button" data-im="tirar-foto-grupo">Remover foto do grupo</button>' : ''}
          ${admin ? `<form class="im-grupo-nome" data-im-form="renomear"><label class="os-vh" for="imGrupoNome">Nome do grupo</label><input id="imGrupoNome" name="nome" maxlength="60" required value="${esc(det.nome)}"><button class="os-btn" type="submit">Salvar</button></form>` : `<h3>${esc(det.nome)}</h3>`}
          <p class="im-contato-desde">Grupo · ${nItens(det.membros.length, 'participante', 'participantes')}${criado ? ' · criado em ' + esc(criado) : ''}</p>
          ${det.ativo ? '' : '<p class="on-alert">Você não participa mais deste grupo.</p>'}
          <div class="im-contato-botoes">${botaoFixar('grupo', g.id)}${botaoSilenciar('grupo', g.id)}</div>
        </div>
        <section class="im-membros">
          <div class="im-membros-head"><h4>${nItens(det.membros.length, 'participante', 'participantes')}</h4>${det.ativo ? '<button class="os-btn os-btn--ghost" type="button" data-im="add-grupo">+ Adicionar</button>' : ''}</div>
          ${det.membros.map(m => {
            const dm = M.conversas.find(c => c.outro.id === m.id);
            return `<div class="im-membro" data-perfil="${esc(m.id)}">
              ${avatar(m)}
              <span class="im-membro-txt"><b>${esc(m.eu ? 'Você' : m.nome)}${m.admin ? ' <em class="im-tag im-tag--admin">admin</em>' : ''}</b>${m.recado ? `<small>${esc(m.recado)}</small>` : ''}</span>
              <span class="im-membro-acoes">
                ${m.eu ? '' : dm ? `<button class="im-link" type="button" data-im="abrir" data-id="${esc(dm.id)}">Conversar</button>` : det.ativo ? '<button class="im-link im-link--forte" type="button" data-im="add-do-grupo">Adicionar aos contatos</button>' : ''}
                ${admin && !m.eu ? '<button class="im-link im-link--perigo" type="button" data-im="remover-do-grupo">Remover</button>' : ''}
              </span>
            </div>`;
          }).join('')}
        </section>
        ${det.ativo ? '<div class="im-contato-corpo im-contato-pe"><button class="os-btn on-btn-danger" type="button" data-im="sair-grupo">Sair do grupo</button></div>' : ''}`;
    }

    /* "Digitando…": aviso efêmero pelo canal de transmissão do Supabase (nada vai para o banco). */
    let canalDig = null;
    let canalDigDe = null;
    let ultimoAviso = 0;
    let timerDig = 0;
    function entrarDigitando() {
      const c = sb();
      const conv = M.modo === 'perfil' && M.tela === 'conversa' ? M.conversa : null;
      if (canalDigDe === conv) return;
      if (canalDig) { try { c?.removeChannel(canalDig); } catch {} canalDig = null; }
      canalDigDe = conv;
      M.digitando = {};
      if (!c || !conv) return;
      try {
        canalDig = c.channel('imsg-digitando-' + conv, { config: { broadcast: { self: false } } })
          .on('broadcast', { event: 'digitando' }, ({ payload }) => {
            if (!payload || !payload.perfil || payload.perfil === M.perfil || canalDigDe !== conv) return;
            if (payload.on) M.digitando[payload.perfil] = { nome: String(payload.nome || 'Alguém').slice(0, 40), ate: Date.now() + 6000 };
            else delete M.digitando[payload.perfil];
            renderStatus(); renderLista();
            clearTimeout(timerDig);
            timerDig = setTimeout(() => { renderStatus(); renderLista(); }, 6100);
          })
          .subscribe();
      } catch { canalDig = null; }
    }
    function avisarDigitando(on) {
      if (!canalDig || !M.conversa) return;
      const agora = Date.now();
      if (on && agora - ultimoAviso < 2500) return;
      ultimoAviso = on ? agora : 0;
      try { canalDig.send({ type: 'broadcast', event: 'digitando', payload: { perfil: M.perfil, nome: perfilAtual()?.nome || '', on } }); } catch {}
    }

    /* Fotos: recorta no centro, reduz para até 720 px e envia como WebP (ou JPEG). */
    async function prepararFoto(arquivo) {
      // Abre com o leitor comum (principia-imagem.js): aceita HEIC do iPhone, arquivo sem tipo e fotos grandes.
      const GI = window.GUIA_IMAGEM;
      const img = await GI.abrir(arquivo);
      const W = GI.largura(img), H = GI.altura(img);
      const lado = Math.min(W, H);
      const tam = Math.min(720, lado);   // 720 px: nítida em tela cheia (era 320)
      const tela = document.createElement('canvas');
      tela.width = tela.height = tam;
      const g = tela.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, (W - lado) / 2, (H - lado) / 2, lado, lado, 0, 0, tam, tam);
      img.close?.();
      const gerar = (tipo, q) => new Promise(ok => tela.toBlob(ok, tipo, q));
      let blob = await gerar('image/webp', .86);
      if (!blob || blob.type !== 'image/webp') blob = await gerar('image/jpeg', .86);
      for (let q = .76; blob && blob.size > 290 * 1024 && q > .3; q -= .12) blob = await gerar(blob.type, q);
      if (!blob) throw new Error('Não consegui preparar a foto.');
      return blob;
    }
    // Enquadrador (21/12/2026): a pessoa arrasta e aproxima a foto num círculo antes de enviar.
    // null = cancelou; sem o enquadrador carregado, segue o recorte automático no centro.
    async function enquadrarFoto(arquivo, titulo) {
      const GE = window.GUIA_ENQUADRADOR;
      if (!GE) return undefined;
      const r = await GE.abrir(arquivo, { titulo, proporcao: 1, redondo: true, saida: 720, limite: 290 * 1024 });
      return r ? r.blob : null;
    }
    async function enviarFoto(arquivo, dono, pronta) {
      const blob = pronta || await prepararFoto(arquivo);
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const caminho = `${uid()}/${dono}-${Date.now()}.${ext}`;
      const { error } = await sb().storage.from('imsg-fotos').upload(caminho, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (error) throw error;
      return caminho;
    }
    // Só apaga do bucket a foto antiga que está na pasta desta conta.
    const apagarFotoAntiga = antiga => { if (antiga && antiga.startsWith(uid() + '/')) sb().storage.from('imsg-fotos').remove([antiga]).catch(() => {}); };
    async function trocarFoto(arquivo) {
      const p = perfilAtual();
      if (!p || M.enviandoFoto) return;
      const pronta = await enquadrarFoto(arquivo, 'Foto de perfil');
      if (pronta === null) return;
      M.enviandoFoto = true;
      renderMain();
      try {
        const caminho = await enviarFoto(arquivo, p.id, pronta);
        apagarFotoAntiga(await rpc('imsg_definir_foto', { perfil: p.id, caminho }));
        p.foto = caminho;
        toast('Foto de perfil atualizada.');
      } catch (err) { toast(msgErro(err)); }
      M.enviandoFoto = false;
      render();
    }
    async function tirarFoto() {
      const p = perfilAtual();
      if (!p?.foto) return;
      apagarFotoAntiga(await rpc('imsg_definir_foto', { perfil: p.id, caminho: null }));
      p.foto = null;
      toast('Foto removida.');
      render();
    }
    async function trocarFotoGrupo(arquivo) {
      const g = grupoAtual();
      if (!g || M.enviandoFoto) return;
      const pronta = await enquadrarFoto(arquivo, 'Foto do grupo');
      if (pronta === null) return;
      M.enviandoFoto = true;
      renderContato($('.im-main', body));
      try {
        const caminho = await enviarFoto(arquivo, g.id, pronta);
        apagarFotoAntiga(await rpc('imsg_grupo_definir_foto', { grupo: g.id, perfil: M.perfil, caminho }));
        g.foto = caminho;
        if (M.grupoDet) M.grupoDet.foto = caminho;
        toast('Foto do grupo atualizada.');
      } catch (err) { toast(msgErro(err)); }
      M.enviandoFoto = false;
      await atualizarGrupoAberto();
    }
    async function atualizarGrupoAberto() {
      await Promise.all([carregarConversas(), carregarLeitura(), carregarMsgs()]).catch(err => toast(msgErro(err)));
      render();
    }

    /* Troca só os balões que mudaram. Antes a lista inteira era refeita a cada mensagem nova ou
       aviso de leitura: um clique em "Responder" no meio disso caía num botão que já não existia. */
    // O endereço assinado da foto muda a cada poucos minutos: não conta como mudança (30/12/2026), senão a
    // foto era recriada e piscava a cada mensagem. Compara o texto de cada balão, sem ler a tela de volta.
    const semEndereco = h => h.includes('data-anexo=') ? h.replace(/(<img alt="Foto" data-anexo="[^"]*") src="[^"]*"/g, '$1') : h;
    function aplicarHtml(box, partes) {
      const chaves = partes.map(semEndereco), velhos = [...box.childNodes];
      let ini = 0, fv = velhos.length, fn = chaves.length;
      while (ini < fv && ini < fn && velhos[ini].__h === chaves[ini]) ini++;
      while (fv > ini && fn > ini && velhos[fv - 1].__h === chaves[fn - 1]) { fv--; fn--; }
      const sobra = new Map(), porMsg = new Map(), fim = velhos[fv] || null;
      // Balão que mudou (perdeu o "Enviada", ganhou reação) fica com a mesma imagem já aberta, sem piscar.
      const herdarImgs = n => {
        const v = n.dataset.msg && porMsg.get(n.dataset.msg);
        if (v) n.querySelectorAll('.im-bolha img').forEach(im => {
          const x = [...v.querySelectorAll('.im-bolha img')].find(y => y.getAttribute('src') && y.dataset.anexo === im.dataset.anexo && y.dataset.figp === im.dataset.figp
            && (im.dataset.anexo || im.dataset.figp || y.getAttribute('src') === im.getAttribute('src')));
          if (x) im.replaceWith(x);
        });
      };
      for (const v of velhos.slice(ini, fv)) {
        if (v.dataset?.msg) porMsg.set(v.dataset.msg, v);
        if (v.__h && !sobra.has(v.__h)) sobra.set(v.__h, v); else v.remove();
      }
      const usar = chaves.slice(ini, fn).map((k, i) => {
        const v = sobra.get(k);
        if (v) { sobra.delete(k); return v; }
        const t = document.createElement('template');
        t.innerHTML = partes[ini + i];
        const n = t.content.firstElementChild;
        n.__h = k;
        herdarImgs(n);
        return n;
      });
      sobra.forEach(v => v.remove());
      let ponto = ini ? velhos[ini - 1].nextSibling : box.firstChild;
      for (const n of usar) { if (n === ponto) ponto = ponto.nextSibling; else box.insertBefore(n, ponto || fim); }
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
      let lista = msgs;
      if (!adm && pendentes.length) lista = [...msgs, ...pendentes.filter(p => p.conversa === M.conversa && p.perfil === M.perfil)];
      if (adm) {
        const c = admAtual();
        if (M.adm.tipo === 'grupo') {
          nomes = m => m.autor_nome || 'perfil excluído';
          // Visão dos Donos: o criador do grupo fica à direita.
          const direita = c?.membros?.find(x => x.admin)?.id;
          lista = msgs.map(m => ({ ...m, minha: !!direita && m.autor === direita }));
        } else {
          const nomePor = Object.fromEntries((c?.lados || []).filter(Boolean).map(l => [l.id, l.nome]));
          nomes = m => nomePor[m.autor] || 'perfil excluído';
          const direita = c?.lados?.[0]?.id;
          lista = msgs.map(m => ({ ...m, minha: m.autor === direita }));
        }
      }
      aplicarHtml(box, [...(mais ? ['<div class="im-mais"><button class="os-btn os-btn--ghost" type="button" data-im="mais">Carregar mensagens anteriores</button></div>'] : []),
        ...(lista.length ? bolhas(lista, nomes) : [`<p class="im-comeco">${M.carregandoMsgs ? 'Carregando…' : 'Nenhuma mensagem ainda.'}</p>`])]);
      if (rolarPara === 'topo-mantido') box.scrollTop = box.scrollHeight - alturaAntes;
      else if (rolarPara === 'fim' || noFim) box.scrollTop = box.scrollHeight;
      carregarFotos();
      pintarAudio();
      renderFaixaFixadas();
    }
    function renderThreadAdm(main) {
      const c = admAtual();
      const grupo = M.adm.tipo === 'grupo';
      const titulo = grupo ? esc(c.nome) : `${esc(ladoAdm(c, 0).nome)} ↔ ${esc(ladoAdm(c, 1).nome)}`;
      const sub = grupo
        ? c.membros.map(m => `${esc(m.nome)} (${esc(arrobaJ(m.jogador))})${m.admin ? ' · admin' : ''}`).join(' · ')
        : `${esc(ladoAdm(c, 0).personagem || '')} (${esc(arrobaJ(ladoAdm(c, 0).jogador))}) · ${esc(ladoAdm(c, 1).personagem || '')} (${esc(arrobaJ(ladoAdm(c, 1).jogador))})`;
      main.innerHTML = `<div class="im-thread im-thread--adm" data-conversa="${esc(c.id)}">
        <header class="im-thread-head">${voltar}${grupo ? `<span class="im-thread-av">${avatarGrupo(c)}</span>` : ''}<span class="im-thread-quem"><b>${titulo}</b><small>${sub}</small></span></header>
        <div class="im-msgs" tabindex="0" aria-label="Mensagens"></div>
        <p class="im-adm-aviso">Só leitura. Mensagens apagadas aparecem marcadas; os participantes não veem o texto delas.</p>
      </div>`;
      renderMsgs('fim');
    }

    function crescer(ta) {
      const n = ta.value.length, quebras = ta.value.split('\n').length, a = ta.__alt;
      // Letra a mais na mesma linha não muda a altura: sem isto, cada tecla refazia a conversa inteira.
      const igual = a && ta.style.height && ta.clientWidth === a.larg && (a.linha || (n >= a.n && quebras >= a.quebras)) && ta.scrollHeight === a.rola;
      if (!igual) {
        ta.style.height = 'auto';
        const alt = ta.scrollHeight;
        ta.style.height = Math.min(alt, 160) + 'px';
        ta.style.overflowY = alt > 160 ? 'auto' : 'hidden';
        ta.__alt = { larg: ta.clientWidth, rola: ta.scrollHeight, linha: !n };
      }
      Object.assign(ta.__alt, { n, quebras });
      const cont = ta.parentElement.querySelector('.im-cont');
      if (cont) cont.textContent = n > LIMITE - 200 ? `${n}/${LIMITE}` : '';
    }

    /* ---------------------------------------------------------------- ações */
    async function abrir(id, tipo) {
      M.tipo = tipo;
      M.conversa = id;
      M.tela = 'conversa';
      M.msgs = [];
      M.mais = false;
      M.leitura = null;
      M.reacoes = new Map();
      M.msgsFixadas = [];
      M.addGrupo = false;
      if (tipo !== 'grupo' || M.grupoDet?.id !== id) M.grupoDet = null;
      M.contato = M.contato && innerWidth >= 1100;
      marcando = 0;
      render();
      try { await Promise.all([carregarMsgs(), carregarLeitura()]); } catch (err) { toast(msgErro(err)); }
      if (M.conversa !== id) return;
      renderStatus();
      renderContato($('.im-main', body));
      renderMsgs('fim');
      marcarLida();
      reacoesVistas(id);
      if (!toque.matches) $('#imTexto', body)?.focus();
    }
    const abrirConversa = id => abrir(id, 'dm');
    const abrirGrupo = id => abrir(id, 'grupo');
    // Manda um texto na conversa aberta (mensagem, figurinha ou chamado). Devolve true se foi.
    // O balão aparece na hora, como "Enviando…", e vira a mensagem de verdade quando o servidor responde
    // (30/12/2026). Várias seguidas vão em fila, na ordem em que foram escritas.
    const pendentes = [];
    let filaEnvio = Promise.resolve(), nPend = 0;
    // A mensagem de verdade chegou (tempo real ou recarga) antes da resposta do envio: tira o balão provisório.
    function chegouPendente(m, conversa) {
      const i = pendentes.findIndex(p => p.conversa === conversa && p.texto === m.texto && m.id > p.depois);
      if (i >= 0) pendentes.splice(i, 1);
    }
    async function mandar(texto, form) {
      const c = abertaAtual();
      if (!texto || !c || M.enviando) return false;
      const grupo = M.tipo === 'grupo', perfil = M.perfil;
      const p = { id: 'p' + (++nPend), conversa: c.id, perfil, pendente: true, minha: true, autor: perfil, texto, em: new Date().toISOString(), depois: M.msgs.at(-1)?.id || 0 };
      const naHora = texto !== COD_CHAMAR;
      if (naHora) { pendentes.push(p); renderMsgs('fim'); } else { M.enviando = true; form?.classList.add('is-enviando'); }
      const tirar = () => { const i = pendentes.indexOf(p); if (i >= 0) pendentes.splice(i, 1); };
      const vez = filaEnvio.then(async () => {
        try {
          const m = grupo
            ? await rpc('imsg_grupo_enviar', { grupo: c.id, perfil, texto })
            : await rpc('imsg_enviar', { conversa: c.id, perfil, texto });
          tirar();
          const aqui = M.modo === 'perfil' && M.conversa === c.id && M.perfil === perfil;
          if (m && aqui && !M.msgs.some(x => x.id === m.id)) M.msgs.push(m);
          const conv = alvoDaBusca(grupo ? 'grupo' : 'dm', c.id) || c;
          conv.ultima = m;
          conv.ultima_em = m.em;
          if (aqui) renderMsgs(naHora ? undefined : 'fim');
          renderLista();
          return true;
        } catch (err) { tirar(); if (naHora && M.conversa === c.id) renderMsgs(); toast(msgErro(err)); return false; }
        finally { if (!naHora) { M.enviando = false; form?.classList.remove('is-enviando'); } }
      });
      filaEnvio = vez;
      return vez;
    }
    async function enviar(form) {
      const ta = $('#imTexto', form);
      if (M.editando) return salvarEdicao(ta);
      const c = abertaAtual();
      const resp = M.respostas[c?.id];
      const texto = ta.value.trim() ? (resp ? `⟦resp:${resp}⟧\n` : '') + ta.value.trim() : '';
      const foto = c && M.anexos[c.id];
      if (foto) {
        if (await mandarFoto(c, foto, texto, form)) {
          ta.value = '';
          delete M.rascunhos[c.id];
          delete M.respostas[c.id];
          renderResp();
          crescer(ta);
          avisarDigitando(false);
        }
        if (!toque.matches) ta.focus();
        return;
      }
      if (!texto || !c || M.enviando) return;
      const escrito = ta.value;
      ta.value = '';
      delete M.rascunhos[c.id];
      delete M.respostas[c.id];
      renderResp();
      crescer(ta);
      const indo = mandar(texto, form);
      avisarDigitando(false);
      if (!toque.matches) ta.focus();
      if (!await indo) devolverTexto(c.id, escrito, resp);
    }
    // Não foi: o texto volta para o campo, antes do que a pessoa já tiver escrito depois.
    let devolvido = { id: null, texto: '' };
    function devolverTexto(id, escrito, resp) {
      const ta = M.conversa === id && !M.editando ? $('#imTexto', body) : null;
      const agora = ta ? ta.value : M.editando?.conversa === id ? M.rascunhoAntes || '' : M.rascunhos[id] || '';
      const antes = devolvido.id === id && devolvido.texto && agora.startsWith(devolvido.texto) ? devolvido.texto : '';
      const volta = antes ? antes + '\n' + escrito : escrito;
      const resto = agora.slice(antes.length).replace(/^\n/, '');
      const v = resto ? volta + '\n' + resto : volta;
      devolvido = { id, texto: volta };
      if (M.editando?.conversa === id) M.rascunhoAntes = v; else M.rascunhos[id] = v;
      if (resp && !M.respostas[id]) M.respostas[id] = resp;
      if (ta) { ta.value = v; crescer(ta); renderResp(); }
    }

    /* ---------------------------------------------------------------- fotos nas conversas
       Inteiras e nítidas: até 2048 px e 1 MB (principia-imagem.js, a mesma conta da Acta). O servidor
       confere de novo o tamanho e o formato real. */
    const FN = nome => `${CFG.supabaseUrl}/functions/v1/${nome}`;
    // Fotos liberadas para todos os membros (16/12/2026), depois da fase de teste com os Donos.
    // As fotos vão para o Cloudflare R2, com a cota e as travas de gasto de imsg_cota_anexos.
    function fotosLigadas() { return true; }
    const comprimirAnexo = arquivo => window.GUIA_IMAGEM.comprimir(arquivo);
    const novoIdem = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));
    async function escolherAnexo(arquivo) {
      const c = abertaAtual();
      if (!c) return;
      if (/^video\//i.test(arquivo.type || '')) { toast('Vídeos ainda não são aceitos no iMessage. Envie uma foto.'); return; }
      if (arquivo.type && !/^image\//i.test(arquivo.type) && !/\.(heic|heif)$/i.test(arquivo.name || '')) {
        toast('Este arquivo não é uma foto. Use JPG, PNG, WebP ou HEIC.'); return;
      }
      const prev = $('.im-anexo-prev', body);
      if (prev) { prev.hidden = false; prev.innerHTML = '<span class="on-spin" aria-hidden="true"></span><span>Preparando a foto…</span>'; }
      try {
        let r;
        try { r = await comprimirAnexo(arquivo); }
        catch (err) {
          throw /1 MB/.test(err?.message || '') ? err : new Error('Não consegui abrir esta foto. Tente outra (JPG, PNG, WebP ou HEIC).');
        }
        if (M.anexos[c.id]?.url) URL.revokeObjectURL(M.anexos[c.id].url);
        M.anexos[c.id] = { ...r, url: URL.createObjectURL(r.blob), idem: novoIdem() };
      } catch (err) { toast(msgErro(err)); }
      renderAnexoPrev();
      if (!toque.matches) $('#imTexto', body)?.focus();
    }
    /* Colar (Ctrl+V) ou arrastar uma imagem na conversa (17/12/2026): vira a mesma prévia do botão de
       foto, e só vai quando a pessoa mandar. Texto copiado continua colando como texto. */
    function imagemDaTransferencia(dt) {
      if (!dt) return null;
      return [...(dt.files || [])].find(f => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name || ''))
        || [...(dt.items || [])].find(i => i.kind === 'file' && /^image\//.test(i.type))?.getAsFile() || null;
    }
    const podeAnexarAqui = () => !M.audios[M.conversa] && fotosLigadas() && M.modo === 'perfil' && !!abertaAtual() && !!$('.im-compor', body) && !M.editando;
    body.addEventListener('paste', e => {
      if (!e.target.closest?.('.im-compor')) return;
      // Com o criador de figurinha ou a aba Minhas aberta, a imagem colada vira figurinha (outro ouvinte).
      if ($('.im-figcria', body) || ($('.im-figs', body) && !$('.im-figs', body).hidden && !$('.im-figs-minhas', body)?.hidden)) return;
      const arq = imagemDaTransferencia(e.clipboardData);
      if (!arq) return;
      // Copiou texto junto (de um documento, por exemplo): cola o texto, como antes.
      if ((e.clipboardData.getData('text/plain') || '').trim()) return;
      e.preventDefault();
      if (!podeAnexarAqui()) return toast(M.audios[M.conversa] ? 'Envie ou descarte o áudio antes de colar uma foto.' : M.editando ? 'Termine de editar a mensagem antes de colar uma foto.' : 'Abra uma conversa para colar a foto.');
      escolherAnexo(arq);
    });
    body.addEventListener('dragover', e => {
      if (!e.target.closest?.('.im-thread') || e.target.closest('.im-figcria') || !podeAnexarAqui()) return;
      if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
      e.preventDefault();
      $('.im-thread', body)?.classList.add('is-soltando');
    });
    body.addEventListener('dragleave', e => {
      if (e.target.closest?.('.im-thread') && !e.relatedTarget?.closest?.('.im-thread')) $('.im-thread', body)?.classList.remove('is-soltando');
    });
    body.addEventListener('drop', e => {
      const th = e.target.closest?.('.im-thread');
      if (!th || e.target.closest('.im-figcria')) return;
      th.classList.remove('is-soltando');
      const arq = imagemDaTransferencia(e.dataTransfer);
      if (!arq || !podeAnexarAqui()) return;
      e.preventDefault();
      escolherAnexo(arq);
    });
    function tirarAnexo(id) {
      const a = M.anexos[id];
      if (a?.url) URL.revokeObjectURL(a.url);
      delete M.anexos[id];
      renderAnexoPrev();
    }
    function renderAnexoPrev() {
      const prev = $('.im-anexo-prev', body);
      const c = abertaAtual();
      if (!prev) return;
      const a = c && M.anexos[c.id];
      prev.hidden = !a;
      prev.classList.remove('is-enviando');
      prev.innerHTML = a ? `<img src="${a.url}" alt="Foto escolhida" width="${a.largura}" height="${a.altura}"><span>${esc(Math.round(a.blob.size / 1024) + ' KB')} · a mensagem vira a legenda</span><button type="button" class="im-anexo-x" data-im="tirar-anexo" aria-label="Tirar a foto">×</button>` : '';
      $('.im-compor', body)?.classList.toggle('tem-anexo', !!a);
    }
    async function tokenAtual() {
      try { const { data } = await sb().auth.getSession(); return data?.session?.access_token || S().session?.access_token || ''; }
      catch { return S().session?.access_token || ''; }
    }
    async function chamarFuncao(nome, corpo, json) {
      const token = await tokenAtual();
      if (!token) throw new Error('Entre com o Discord para usar fotos e áudios.');
      const r = await fetch(FN(nome), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, apikey: CFG.supabaseKey, ...(json ? { 'Content-Type': 'application/json' } : {}) },
        body: json ? JSON.stringify(corpo) : corpo
      });
      let dados = null;
      try { dados = await r.json(); } catch {}
      if (!r.ok) { const e = new Error(dados?.erro || 'Não consegui falar com o servidor.'); e.codigo = dados?.codigo || ''; e.status = r.status; throw e; }
      return dados;
    }
    // Envio com progresso (fetch não informa o progresso do upload).
    async function enviarComProgresso(form, aoProgredir) {
      const token = await tokenAtual();
      if (!token) throw new Error('Entre com o Discord para usar fotos e áudios.');
      return new Promise((ok, falha) => {
        const x = new XMLHttpRequest();
        x.open('POST', FN('imsg-foto-enviar'));
        x.setRequestHeader('Authorization', `Bearer ${token}`);
        x.setRequestHeader('apikey', CFG.supabaseKey);
        x.timeout = 120000;
        x.upload.onprogress = ev => { if (ev.lengthComputable) aoProgredir(ev.loaded / ev.total); };
        x.onload = () => {
          let dados = null;
          try { dados = JSON.parse(x.responseText); } catch {}
          if (x.status >= 200 && x.status < 300) return ok(dados);
          const e = new Error(dados?.erro || 'O envio falhou. Tente de novo.');
          e.codigo = dados?.codigo || ''; e.status = x.status;
          falha(e);
        };
        x.onerror = x.ontimeout = () => falha(new Error('A conexão caiu durante o envio.'));
        x.send(form);
      });
    }
    function mostrarProgresso(fr) {
      const prev = $('.im-anexo-prev span', body);
      if (prev) prev.textContent = fr >= 1 ? 'Conferindo a foto no servidor…' : `Enviando… ${Math.round(fr * 100)}%`;
      const barra = $('.im-anexo-prev', body);
      barra?.style.setProperty('--progresso', String(Math.min(1, fr)));
      barra?.classList.add('is-enviando');
    }
    // Envia a foto com a legenda. O mesmo "idem" vale para as novas tentativas: o servidor não duplica.
    async function mandarFoto(c, foto, texto, form) {
      if (M.enviando) return false;
      M.enviando = true;
      form?.classList.add('is-enviando');
      await filaEnvio;
      let ok = false;
      const montar = () => {
        const f = new FormData();
        f.set('foto', foto.blob, foto.blob.type === 'image/webp' ? 'foto.webp' : 'foto.jpg');
        f.set('perfil', M.perfil);
        f.set(M.tipo === 'grupo' ? 'grupo' : 'conversa', c.id);
        f.set('idem', foto.idem);
        f.set('texto', texto);
        return f;
      };
      try {
        let r;
        mostrarProgresso(0);
        try { r = await enviarComProgresso(montar(), mostrarProgresso); }
        catch (err) {
          // Queda de conexão ou erro passageiro do servidor: tenta de novo uma vez, com o mesmo idem.
          if (err.status && err.status < 500) throw err;
          await new Promise(ok2 => setTimeout(ok2, 1500));
          r = await enviarComProgresso(montar(), mostrarProgresso);
        }
        const m = r.mensagem;
        if (m && !M.msgs.some(x => x.id === m.id)) M.msgs.push(m);
        if (m?.anexo) fotosUrl.set(m.anexo.id, { url: foto.url, ate: Infinity, local: true, largura: m.anexo.largura, altura: m.anexo.altura });
        delete M.anexos[c.id];
        c.ultima = m;
        c.ultima_em = m.em;
        renderAnexoPrev();
        renderMsgs('fim');
        renderLista();
        ok = true;
      } catch (err) {
        if (err.codigo === 'cota' || err.codigo === 'formato' || err.codigo === 'grande') {
          // Sem espaço ou foto recusada: a foto sai; o texto fica no campo para seguir como mensagem comum.
          tirarAnexo(c.id);
          toast(err.message);
        } else {
          renderAnexoPrev();   // a foto continua escolhida para tentar de novo
          toast(`${msgErro(err)} A foto continua aqui para tentar de novo; o texto também pode ir sozinho se você tirar a foto.`);
        }
      }
      M.enviando = false;
      form?.classList.remove('is-enviando');
      return ok;
    }
    // Leitura: URLs assinadas (5 min), pedidas em lote e renovadas quando vencem.
    const fotosUrl = new Map();    // id do anexo → { url, ate, largura, altura }
    const fotosPedindo = new Set();
    function fotoAnexo(a) {
      const w = a.largura || 4, h = a.altura || 3;
      const em = fotosUrl.get(a.id);
      const valida = em && em.ate > Date.now() + 15000;
      return `<button type="button" class="im-anexo" data-im="ver-anexo" aria-label="Abrir a foto" style="--r:${(Number(w) / Number(h)).toFixed(4)}"><img alt="Foto" data-anexo="${esc(a.id)}"${valida ? ` src="${esc(em.url)}"` : ''} width="${Number(w)}" height="${Number(h)}" decoding="async"></button>`;
    }
    let fotosTimer = 0;
    function carregarFotos() {
      clearTimeout(fotosTimer);
      fotosTimer = setTimeout(async () => {
        // Endereço que já temos (balão refeito): põe direto, sem pedir de novo.
        for (const img of body.querySelectorAll('img[data-anexo]:not([src])')) { const f = fotosUrl.get(img.dataset.anexo); if (f?.largura && f.ate > Date.now() + 15000) img.src = f.url; }
        const imgs = [...body.querySelectorAll('img[data-anexo]')].filter(i => !i.getAttribute('src') || i.dataset.vencida);
        const ids = [...new Set(imgs.map(i => i.dataset.anexo))].filter(id => !fotosPedindo.has(id) && fotosUrl.get(id)?.largura !== null).slice(0, 50);
        if (!ids.length) return;
        ids.forEach(id => fotosPedindo.add(id));
        try {
          const r = await chamarFuncao('imsg-foto-ler', { ids }, true);
          const ate = Date.now() + (Number(r.validade) || 300) * 1000;
          for (const [id, f] of Object.entries(r.fotos || {})) fotosUrl.set(id, { url: f.url, ate, largura: f.largura, altura: f.altura });
          for (const img of body.querySelectorAll('img[data-anexo]')) {
            const f = fotosUrl.get(img.dataset.anexo);
            if (!f) { if ((r.negadas || []).includes(img.dataset.anexo)) img.closest('.im-anexo')?.classList.add('is-indisponivel'); continue; }
            if (!f.largura) continue;   // áudio recém-chegado, ainda sem o tipo: a recarga troca o balão
            if (img.getAttribute('src') !== f.url) img.src = f.url;
            delete img.dataset.vencida;
            img.closest('.im-anexo')?.style.setProperty('--r', (f.largura / f.altura).toFixed(4));
          }
        } catch (err) { console.warn('[iMessage] fotos', err); }
        finally { ids.forEach(id => fotosPedindo.delete(id)); }
      }, 60);
    }
    // URL vencida (aba aberta por muito tempo): pede outra.
    body.addEventListener('error', e => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.anexo || img.dataset.vencida) return;
      const f = fotosUrl.get(img.dataset.anexo);
      if (f?.local) return;
      fotosUrl.delete(img.dataset.anexo);
      img.dataset.vencida = '1';
      carregarFotos();
    }, true);

    /* ---------------------------------------------------------------- áudios (02/01/2027)
       Com o campo vazio, o botão de enviar vira microfone. Um toque grava; dá para parar e ouvir antes de
       mandar. Sair da conversa para a gravação e o áudio fica guardado ali até ser enviado ou descartado. */
    const TOCADOR = AUD.tocador, audiosUrl = new Map();   // id do anexo → { url, ate }
    const relogio = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    function audioHTML(id, dur, onda) {
      const d = Math.max(1, Number(dur) || 1);
      return `<div class="im-audio" data-audio="${esc(id)}" data-dur="${d}"><button type="button" class="im-audio-tocar" data-im="audio-tocar" aria-label="Ouvir áudio de ${relogio(d)}">${ICONE_TOCAR}</button><div class="im-audio-onda" data-im="audio-ir" role="slider" tabindex="0" aria-label="Posição do áudio" aria-valuemin="0" aria-valuemax="${d}" aria-valuenow="0">${[...String(onda || '0').replace(/\D/g, '')].map(n => `<i style="--n:${n}"></i>`).join('')}</div><button type="button" class="im-audio-vel" data-im="audio-vel" aria-label="Velocidade" hidden>1×</button><span class="im-audio-tempo">${relogio(d)}</span></div>`;
    }
    function pintarAudio() {
      for (const el of body.querySelectorAll('.im-audio')) {
        const meu = TOCADOR.id === el.dataset.audio, d = Number(el.dataset.dur), pos = meu ? Math.min(d, TOCADOR.pos) : 0;
        if (!meu && !el.classList.contains('is-ativo')) continue;
        const toca = meu && (TOCADOR.tocando || TOCADOR.carregando);
        el.classList.toggle('is-ativo', meu);
        el.classList.toggle('is-carregando', meu && TOCADOR.carregando);
        if (el.__toca !== toca) { el.__toca = toca; const b = $('.im-audio-tocar', el); b.innerHTML = toca ? ICONE_PAUSA : ICONE_TOCAR; b.setAttribute('aria-label', toca ? 'Pausar' : `Ouvir áudio de ${relogio(d)}`); }
        const barras = $('.im-audio-onda', el), feitas = Math.round(pos / d * barras.children.length);
        if (el.__feitas !== feitas) { el.__feitas = feitas; [...barras.children].forEach((x, i) => x.classList.toggle('is-ouvida', i < feitas)); }
        barras.setAttribute('aria-valuenow', String(Math.round(pos)));
        $('.im-audio-tempo', el).textContent = relogio(pos || d);
        const v = $('.im-audio-vel', el);
        v.hidden = !meu; v.textContent = `${String(TOCADOR.vel).replace('.', ',')}×`;
      }
    }
    TOCADOR.aoMudar = pintarAudio;
    async function urlDoAudio(id, renovar) {
      const local = Object.values(M.audios).find(a => a.idem === id);
      if (local) return local.url;
      const t = audiosUrl.get(id);
      if (t && (t.local || (!renovar && t.ate > Date.now() + 15000))) return t.url;
      const falhar = msg => Object.assign(new Error(msg), { final: true });
      let r;
      try { r = await chamarFuncao('imsg-foto-ler', { ids: [id] }, true); } catch (e) { throw falhar(msgErro(e)); }
      const f = r.fotos?.[id];
      if (!f) throw falhar(r.aviso ? 'Os áudios e fotos atingiram o limite deste mês e voltam no próximo.' : 'Este áudio não está mais disponível.');
      audiosUrl.set(id, { url: f.url, ate: Date.now() + (Number(r.validade) || 300) * 1000 });
      return f.url;
    }
    const tocarAudio = el => Promise.resolve(TOCADOR.alternar(el.dataset.audio, renovar => urlDoAudio(el.dataset.audio, renovar), Number(el.dataset.dur))).catch(err => toast(msgErro(err)));

    function renderGravador() {
      const g = $('.im-gravador', body), c = abertaAtual(), a = c && M.audios[c.id];
      if (!g) return;
      g.hidden = !a;
      $('.im-compor', body)?.classList.toggle('is-gravando', !!a);
      const marca = a ? a.estado + a.idem : '';
      if (g.__marca === marca) return;
      g.__marca = marca;
      const lixo = `<button type="button" class="im-extra" data-im="audio-descartar" title="Descartar" aria-label="Descartar o áudio">${ICONE_LIXO}</button>`;
      const manda = `<button type="button" class="im-enviar" data-im="audio-enviar" aria-label="Enviar o áudio"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>`;
      g.innerHTML = !a ? '' : a.estado === 'pedindo' ? `${lixo}<span class="im-gravador-txt" role="status">Permita o uso do microfone para gravar…</span>`
        : a.estado === 'gravando' ? `${lixo}<span class="im-gravador-tempo" role="timer" aria-label="Gravando">0:00</span><div class="im-gravador-onda" aria-hidden="true">${'<i></i>'.repeat(40)}</div><button type="button" class="im-extra" data-im="audio-parar" title="Parar e ouvir" aria-label="Parar e ouvir antes de enviar">${ICONE_PARAR}</button>${manda}`
        : a.estado === 'enviando' ? '<span class="on-spin" aria-hidden="true"></span><span class="im-gravador-txt" role="status">Enviando o áudio…</span>'
        : `${lixo}${audioHTML(a.idem, a.duracao, a.onda)}${manda}`;
      pintarAudio();
    }
    function descartarAudio(id) {
      const a = M.audios[id];
      if (!a) return;
      delete M.audios[id];
      a.rec?.cancelar();
      if (TOCADOR.id === a.idem) TOCADOR.parar();
      if (a.url) URL.revokeObjectURL(a.url);
      renderGravador();
    }
    async function gravarAudio() {
      const c = abertaAtual();
      if (!c || M.audios[c.id] || M.enviando || M.editando) return;
      if (Object.values(M.audios).some(a => a.estado === 'gravando' || a.estado === 'pedindo')) return;
      TOCADOR.parar();
      gavetaFigs(false);
      const a = M.audios[c.id] = { estado: 'pedindo', idem: novoIdem(), conversa: c.id, tipo: M.tipo, perfil: M.perfil };
      renderGravador();
      const niveis = [];
      const aqui = () => WM.isOpen('imessage') && M.conversa === a.conversa && M.perfil === a.perfil && !!$('.im-gravador', body)?.getClientRects().length;
      try {
        const rec = await AUD.gravar({
          aoNivel(s, n) {
            if (!aqui()) { a.rec?.parar(); return; }
            niveis.push(n); if (niveis.length > 40) niveis.shift();
            const g = $('.im-gravador', body), t = $('.im-gravador-tempo', g);
            if (t) { const x = relogio(s); if (t.textContent !== x) t.textContent = x; t.classList.toggle('is-fim', s > AUD.MAX_S - 15); }
            const bs = $('.im-gravador-onda', g)?.children;
            if (bs) for (let i = 0; i < bs.length; i++) bs[i].style.setProperty('--n', Math.min(9, Math.sqrt(niveis[niveis.length - bs.length + i] || 0) * 14).toFixed(1));
          },
          aoAcabar(fim) { a.fim = fim.then(r => guardarGravacao(a, r)); }
        });
        // Descartou ou saiu enquanto o navegador perguntava do microfone.
        if (M.audios[a.conversa] !== a) { rec.cancelar(); return; }
        if (!aqui()) { descartarAudio(a.conversa); rec.cancelar(); return; }
        a.rec = rec; a.estado = 'gravando';
        renderGravador();
        $('.im-gravador [data-im="audio-enviar"]', body)?.focus({ preventScroll: true });
      } catch (err) {
        if (M.audios[a.conversa] === a) { delete M.audios[a.conversa]; renderGravador(); }
        toast(msgErro(err));
      }
    }
    function guardarGravacao(a, r) {
      if (M.audios[a.conversa] !== a) return;
      a.rec = null;
      if (!r || r.segundos < .7) { delete M.audios[a.conversa]; renderGravador(); toast('Áudio curto demais. Toque no microfone, fale e depois envie.'); return; }
      Object.assign(a, { blob: r.blob, duracao: r.duracao, onda: r.onda, url: URL.createObjectURL(r.blob), estado: 'pronto' });
      renderGravador();
    }
    async function enviarAudio() {
      const c = abertaAtual(), a = c && M.audios[c.id];
      if (!a || M.enviando) return;
      if (a.estado === 'gravando') { a.rec?.parar(); await a.fim; }
      if (M.audios[c.id] !== a || a.estado !== 'pronto' || M.enviando) return;
      if (TOCADOR.id === a.idem) TOCADOR.parar();
      a.estado = 'enviando'; M.enviando = true;
      renderGravador();
      const resp = M.respostas[c.id];
      const montar = () => {
        const f = new FormData();
        f.set('audio', a.blob, 'audio');
        f.set('duracao', String(a.duracao)); f.set('onda', a.onda);
        f.set('perfil', a.perfil); f.set(a.tipo === 'grupo' ? 'grupo' : 'conversa', a.conversa);
        f.set('idem', a.idem); f.set('texto', resp ? `⟦resp:${resp}⟧` : '');
        return f;
      };
      const progresso = fr => { const t = M.conversa === a.conversa && $('.im-gravador-txt', body); if (t) t.textContent = fr >= 1 ? 'Conferindo no servidor…' : `Enviando o áudio… ${Math.round(fr * 100)}%`; };
      try {
        await filaEnvio;
        let r;
        try { r = await enviarComProgresso(montar(), progresso); }
        catch (err) {
          // Queda de conexão ou erro passageiro: tenta de novo uma vez; o mesmo idem não duplica.
          if (err.status && err.status < 500) throw err;
          await new Promise(ok => setTimeout(ok, 1500));
          r = await enviarComProgresso(montar(), progresso);
        }
        const m = r.mensagem;
        audiosUrl.set(m.anexo.id, { url: a.url, local: true });
        delete M.audios[a.conversa];
        if (M.respostas[a.conversa] === resp) delete M.respostas[a.conversa];
        c.ultima = m; c.ultima_em = m.em;
        if (M.modo === 'perfil' && M.conversa === a.conversa && M.perfil === a.perfil) {
          const i = M.msgs.findIndex(x => x.id === m.id);   // o tempo real pode ter chegado antes
          if (i >= 0) M.msgs[i] = { ...M.msgs[i], anexo: m.anexo }; else M.msgs.push(m);
          renderResp();
          renderMsgs('fim');
        }
        renderLista();
      } catch (err) {
        a.estado = 'pronto';
        toast(err.codigo ? msgErro(err) : `${msgErro(err)} O áudio continua aqui para tentar de novo.`);
      }
      M.enviando = false;
      renderGravador();
      if (!toque.matches && !M.audios[a.conversa]) $('#imTexto', body)?.focus();
    }
    function irNoAudio(el, s) { TOCADOR.ir(el.dataset.audio, Math.min(Number(el.dataset.dur) - .1, Math.max(0, s))); }
    function aoTocarAudio(act, b, e) {
      const c = abertaAtual(), el = b.closest('.im-audio');
      if (act === 'audio-gravar') return gravarAudio();
      if (act === 'audio-descartar') { if (c) descartarAudio(c.id); if (!toque.matches) $('#imTexto', body)?.focus(); return; }
      if (act === 'audio-parar') return c && M.audios[c.id]?.rec?.parar();
      if (act === 'audio-enviar') return enviarAudio();
      if (act === 'audio-vel') return TOCADOR.trocarVelocidade();
      if (act === 'audio-tocar') {
        if (Object.values(M.audios).some(a => a.estado === 'gravando')) return toast('Termine a gravação antes de ouvir outro áudio.');
        return tocarAudio(el);
      }
      if (act === 'audio-ir') { const r = b.getBoundingClientRect(); irNoAudio(el, (e.clientX - r.left) / r.width * Number(el.dataset.dur)); }
    }
    body.addEventListener('keydown', e => {
      const b = e.target.closest?.('.im-audio-onda');
      if (!b) return;
      const el = b.closest('.im-audio'), pos = TOCADOR.id === el.dataset.audio ? TOCADOR.pos : 0;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); irNoAudio(el, pos + (e.key === 'ArrowRight' ? 2 : -2)); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tocarAudio(el); }
    });

    /* ---------------------------------------------------------------- figurinhas dos jogadores (14/12/2026)
       Como no WhatsApp: cada conta cria as suas (paradas, 512 × 512, até 100 KB) e salva as que recebe,
       até 50. O arquivo existe uma vez só: mandar, reenviar ou salvar só aponta para ele.
       Os links (imsg-figurinha) valem a semana toda e ficam guardados neste aparelho; o arquivo vem com
       cache de 1 ano, então o navegador baixa cada figurinha no máximo uma vez por semana. */
    const LIMITE_FIGS = 50, LIMITE_FIG = 100 * 1024, CHAVE_FIGP = 'imsg_figp_links';
    let figsOrganizar = false;
    const figpUrl = new Map();
    try {
      const salvo = JSON.parse(lerLocal(CHAVE_FIGP, '{}')) || {};
      for (const [id, v] of Object.entries(salvo)) if (v?.url && v.ate > Date.now() + 3600e3) figpUrl.set(id, v);
    } catch {}
    function gravarFigp() {
      const l = [...figpUrl].filter(([, v]) => !v.local && v.ate > Date.now() + 3600e3).slice(-400);
      try { gravarLocal(CHAVE_FIGP, JSON.stringify(Object.fromEntries(l))); } catch {}
    }
    const figSalva = id => !!M.figsMinhas?.some(f => f.id === id);
    async function carregarMinhas() {
      const r = await rpc('imsg_minhas_figurinhas', {});
      M.figsMinhas = Array.isArray(r) ? r : [];
      return M.figsMinhas;
    }
    const figpPedindo = new Set();
    let figpTimer = 0;
    function carregarFigp() {
      clearTimeout(figpTimer);
      figpTimer = setTimeout(async () => {
        const imgs = [...body.querySelectorAll('img[data-figp]')];
        for (const img of imgs) { const f = figpUrl.get(img.dataset.figp); if (f && !img.dataset.vencida && img.getAttribute('src') !== f.url) img.src = f.url; }
        const ids = [...new Set(imgs.filter(i => !i.getAttribute('src') || i.dataset.vencida).map(i => i.dataset.figp))].filter(id => !figpPedindo.has(id)).slice(0, 60);
        if (!ids.length) return;
        ids.forEach(id => figpPedindo.add(id));
        try {
          const r = await chamarFuncao('imsg-figurinha', { ids }, true);
          for (const [id, f] of Object.entries(r.figs || {})) figpUrl.set(id, { url: f.url, ate: f.ate });
          gravarFigp();
          for (const img of body.querySelectorAll('img[data-figp]')) {
            const f = figpUrl.get(img.dataset.figp);
            if (f) { if (img.getAttribute('src') !== f.url) img.src = f.url; delete img.dataset.vencida; }
            else if ((r.negadas || []).includes(img.dataset.figp)) img.classList.add('is-indisponivel');
          }
          if (r.aviso) toast(r.aviso);
        } catch (err) { console.warn('[iMessage] figurinhas', err); }
        finally { ids.forEach(id => figpPedindo.delete(id)); }
      }, 60);
    }
    body.addEventListener('error', e => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.figp || img.dataset.vencida) return;
      figpUrl.delete(img.dataset.figp); gravarFigp();
      img.dataset.vencida = '1';
      img.removeAttribute('src');
      carregarFigp();
    }, true);
    new MutationObserver(() => { if (body.querySelector('img[data-figp]:not([src]):not(.is-indisponivel)')) carregarFigp(); }).observe(body, { childList: true, subtree: true });

    function renderMinhas() {
      const p = $('.im-figs-minhas', body);
      if (!p) return;
      const l = M.figsMinhas;
      if (!l) { p.innerHTML = carregando('Carregando as suas figurinhas…'); return; }
      p.innerHTML = `<div class="im-figs-minhas-topo"><small>${l.length} de ${LIMITE_FIGS}</small>${l.length ? `<button type="button" class="im-link" data-im="figp-organizar" aria-pressed="${figsOrganizar}">${figsOrganizar ? 'Pronto' : 'Organizar'}</button>` : ''}</div>
        <div class="im-figs-grade im-figs-grade--minhas${figsOrganizar ? ' is-organizando' : ''}">
          ${figsOrganizar ? '' : `<button type="button" class="im-fig-criar" data-im="figp-criar" title="Criar figurinha" aria-label="Criar figurinha"${l.length >= LIMITE_FIGS ? ' disabled' : ''}><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Criar</span></button>`}
          ${l.map(f => figsOrganizar
            ? `<button type="button" class="im-fig-tile is-tirar" data-im="figp-tirar" data-id="${esc(f.id)}" aria-label="Tirar esta figurinha da coleção"><img data-figp="${esc(f.id)}" alt="" width="64" height="64" decoding="async"><span class="im-fig-x" aria-hidden="true">×</span></button>`
            : `<button type="button" class="im-fig-tile" data-im="figp" data-id="${esc(f.id)}" aria-label="Enviar figurinha"><img data-figp="${esc(f.id)}" alt="" width="64" height="64" decoding="async"></button>`).join('')}
        </div>
        ${l.length ? '' : '<p class="im-figs-vazio">Crie a sua primeira figurinha com uma imagem do aparelho ou colando com Ctrl+V. Figurinhas que você receber também podem ser salvas aqui.</p>'}`;
      carregarFigp();
    }
    async function salvarFig(id, salvar) {
      if (!id) return;
      if (salvar && M.figsMinhas && M.figsMinhas.length >= LIMITE_FIGS && !figSalva(id)) return toast(`Você já tem ${LIMITE_FIGS} figurinhas. Tire uma em Figurinhas › Minhas › Organizar.`);
      try {
        const r = await rpc('imsg_fig_salvar', { fig: id, salvar });
        M.figsMinhas = Array.isArray(r) ? r : M.figsMinhas;
        toast(salvar ? 'Figurinha salva em Minhas.' : 'Figurinha tirada da coleção.');
      } catch (err) { toast(msgErro(err)); }
      renderMinhas();
      if (salvar) renderMsgs();
    }

    /* Criar: escolher, arrastar ou colar uma imagem; enquadrar (arrastar e zoom); escolher a forma. */
    const criador = { img: null, W: 0, H: 0, zoom: 1, x: 0, y: 0, forma: 'quadrado', enviando: false };
    const FORMAS = [['inteira', 'Inteira'], ['quadrado', 'Quadrado'], ['arredondado', 'Arredondado'], ['circulo', 'Círculo']];
    function abrirCriador() {
      if (M.figsMinhas && M.figsMinhas.length >= LIMITE_FIGS) return toast(`Você já tem ${LIMITE_FIGS} figurinhas. Tire uma em Organizar para criar outra.`);
      fecharCriador();
      Object.assign(criador, { img: null, zoom: 1, x: 0, y: 0, forma: 'quadrado', enviando: false, voltar: document.activeElement });
      const d = document.createElement('div');
      d.className = 'im-figcria';
      d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Criar figurinha');
      d.innerHTML = `<div class="im-figcria-caixa">
          <header><b>Criar figurinha</b><button type="button" class="im-figcria-x" data-im="figp-cria-fechar" aria-label="Fechar">×</button></header>
          <div class="im-figcria-palco"></div>
          <div class="im-figcria-ctrl" hidden>
            <div class="im-figcria-formas" role="radiogroup" aria-label="Forma">${FORMAS.map(([k, n]) => `<button type="button" role="radio" data-im="figp-cria-forma" data-forma="${k}">${n}</button>`).join('')}</div>
            <label class="im-figcria-zoom"><span>Zoom</span><input type="range" min="1" max="4" step="0.01" value="1" data-figcria-zoom></label>
            <label class="im-link im-figcria-trocar">Trocar imagem<input type="file" accept="image/*,.heic,.heif" data-figcria-arquivo hidden></label>
          </div>
          <footer><button type="button" class="os-btn" data-im="figp-cria-fechar">Cancelar</button><button type="button" class="os-btn os-btn--primary" data-im="figp-cria-salvar" disabled>Criar figurinha</button></footer>
        </div>`;
      body.append(d);
      desenharCriador(true);
      $('.im-figcria-solta', d)?.focus();
    }
    function fecharCriador() {
      const d = $('.im-figcria', body);
      if (!d) return;
      d.remove();
      criador.img?.close?.(); criador.img = null;
      criador.voltar?.focus?.({ preventScroll: true });
    }
    async function usarImagem(arquivo) {
      if (!arquivo || !/^image\//.test(arquivo.type || 'image/')) return toast('Escolha uma imagem.');
      if (arquivo.size > 25 * 1024 * 1024) return toast('Essa imagem é grande demais (mais de 25 MB).');
      try {
        const GI = window.GUIA_IMAGEM;
        const img = await GI.abrir(arquivo);
        criador.img?.close?.();
        Object.assign(criador, { img, W: GI.largura(img), H: GI.altura(img), zoom: 1, x: 0, y: 0 });
        desenharCriador(true);
      } catch (err) { toast('Não consegui abrir essa imagem. Tente PNG, JPEG ou WebP.'); }
    }
    // Desenha a figurinha (512 × 512) num canvas: o mesmo desenho serve para a prévia e para o arquivo.
    function pintar(tela, lado) {
      const g = tela.getContext('2d');
      const k = lado / 512;
      g.clearRect(0, 0, lado, lado);
      if (!criador.img) return;
      g.save();
      const forma = criador.forma;
      if (forma === 'circulo') { g.beginPath(); g.arc(lado / 2, lado / 2, lado / 2, 0, Math.PI * 2); g.clip(); }
      else if (forma === 'arredondado') { g.beginPath(); g.roundRect ? g.roundRect(0, 0, lado, lado, 96 * k) : g.rect(0, 0, lado, lado); g.clip(); }
      const base = forma === 'inteira' ? Math.min(512 / criador.W, 512 / criador.H) : Math.max(512 / criador.W, 512 / criador.H);
      const esc2 = base * criador.zoom * k;
      const w = criador.W * esc2, h = criador.H * esc2;
      g.imageSmoothingQuality = 'high';
      g.drawImage(criador.img, (lado - w) / 2 + criador.x * k, (lado - h) / 2 + criador.y * k, w, h);
      g.restore();
    }
    function desenharCriador(estrutura) {
      const d = $('.im-figcria', body);
      if (!d) return;
      const palco = $('.im-figcria-palco', d);
      if (estrutura) {
        palco.innerHTML = criador.img
          ? `<canvas class="im-figcria-tela" width="512" height="512" aria-label="Arraste para enquadrar"></canvas><small>Arraste para enquadrar${toque.matches ? '' : ' · role para dar zoom'}</small>`
          : `<label class="im-figcria-solta" tabindex="0"><svg class="os-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg><b>Escolha uma imagem</b><small>${toque.matches ? 'ou cole uma imagem copiada' : 'ou cole com Ctrl+V · ou arraste para cá'}</small><input type="file" accept="image/*,.heic,.heif" data-figcria-arquivo hidden></label>`;
        $('.im-figcria-ctrl', d).hidden = !criador.img;
        $('[data-im="figp-cria-salvar"]', d).disabled = !criador.img || criador.enviando;
        $$('[data-forma]', d).forEach(b => b.setAttribute('aria-checked', String(b.dataset.forma === criador.forma)));
        const z = $('[data-figcria-zoom]', d); if (z) z.value = criador.zoom;
      }
      const tela = $('.im-figcria-tela', d);
      if (tela) pintar(tela, 512);
    }
    async function gerarFig() {
      const tentar = async (lado, tipo, q, fundo) => {
        const t = document.createElement('canvas');
        t.width = t.height = lado;
        if (fundo) { const g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, lado, lado); }
        const aux = document.createElement('canvas'); aux.width = aux.height = lado; pintar(aux, lado);
        t.getContext('2d').drawImage(aux, 0, 0);
        return await new Promise(ok => t.toBlob(ok, tipo, q));
      };
      for (const q of [.86, .76, .64, .5, .38]) {
        const b = await tentar(512, 'image/webp', q);
        if (!b || b.type !== 'image/webp') break;          // navegador sem WebP (Safari antigo): segue abaixo
        if (b.size <= LIMITE_FIG - 2048) return b;
      }
      for (const lado of [512, 384, 320, 256]) {            // PNG mantém o fundo transparente
        const b = await tentar(lado, 'image/png');
        if (b && b.size <= LIMITE_FIG - 2048) return b;
      }
      for (const q of [.85, .7, .55]) {                     // último recurso: JPEG com fundo branco
        const b = await tentar(512, 'image/jpeg', q, true);
        if (b && b.size <= LIMITE_FIG - 2048) return b;
      }
      return null;
    }
    async function criarFig() {
      if (!criador.img || criador.enviando) return;
      const d = $('.im-figcria', body);
      const btn = $('[data-im="figp-cria-salvar"]', d);
      criador.enviando = true; btn.disabled = true; btn.textContent = 'Criando…';
      try {
        const blob = await gerarFig();
        if (!blob) throw new Error('Não consegui deixar a figurinha com menos de 100 KB. Tente outra imagem.');
        const form = new FormData();
        form.append('figurinha', blob, 'figurinha');
        form.append('idem', crypto.randomUUID());
        let r;
        try { r = await chamarFuncao('imsg-figurinha', form, false); }
        catch (err) { if ((err.status || 0) >= 500) r = await chamarFuncao('imsg-figurinha', form, false); else throw err; }
        const id = r?.figurinha?.id;
        if (id) figpUrl.set(id, { url: URL.createObjectURL(blob), ate: Date.now() + 3600e3 * 6, local: true });
        fecharCriador();
        await carregarMinhas().catch(() => {});
        renderMinhas();
        toast('Figurinha criada. Toque nela para enviar.');
      } catch (err) {
        toast(err.message || msgErro(err));
        criador.enviando = false;
        if (btn.isConnected) { btn.disabled = false; btn.textContent = 'Criar figurinha'; }
      }
    }
    // Arrastar e zoom no enquadramento.
    let arrasto = null;
    body.addEventListener('pointerdown', e => {
      const tela = e.target.closest?.('.im-figcria-tela');
      if (!tela) return;
      e.preventDefault();
      tela.setPointerCapture?.(e.pointerId);
      arrasto = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: criador.x, oy: criador.y, k: 512 / tela.getBoundingClientRect().width };
    });
    body.addEventListener('pointermove', e => {
      if (!arrasto || e.pointerId !== arrasto.id) return;
      criador.x = arrasto.ox + (e.clientX - arrasto.x) * arrasto.k;
      criador.y = arrasto.oy + (e.clientY - arrasto.y) * arrasto.k;
      desenharCriador(false);
    });
    ['pointerup', 'pointercancel'].forEach(t => body.addEventListener(t, e => { if (arrasto && e.pointerId === arrasto.id) arrasto = null; }));
    body.addEventListener('wheel', e => {
      if (!e.target.closest?.('.im-figcria-tela')) return;
      e.preventDefault();
      criador.zoom = Math.min(4, Math.max(1, criador.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
      const z = $('[data-figcria-zoom]', body); if (z) z.value = criador.zoom;
      desenharCriador(false);
    }, { passive: false });
    body.addEventListener('input', e => {
      if (!e.target.matches?.('[data-figcria-zoom]')) return;
      criador.zoom = Number(e.target.value) || 1;
      desenharCriador(false);
    });
    body.addEventListener('change', e => {
      if (!e.target.matches?.('[data-figcria-arquivo]')) return;
      usarImagem(e.target.files?.[0]);
      e.target.value = '';
    });
    body.addEventListener('keydown', e => {
      if (e.key === 'Escape' && e.target.matches?.('[data-im-busca]') && (M.busca.termo || M.busca.escopo)) { e.preventDefault(); e.stopPropagation(); limparBusca(); renderLado(); $('[data-im-busca]', body)?.focus(); return; }
      if (e.target.matches?.('.im-figcria-solta') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('input', e.target)?.click(); }
      if (e.key === 'Escape' && $('.im-figcria', body)) { e.preventDefault(); e.stopPropagation(); fecharCriador(); }
    }, true);
    body.addEventListener('dragover', e => { if (e.target.closest?.('.im-figcria')) { e.preventDefault(); e.target.closest('.im-figcria').classList.add('is-soltando'); } });
    body.addEventListener('dragleave', e => { if (e.target.closest?.('.im-figcria') && !e.relatedTarget?.closest?.('.im-figcria')) $('.im-figcria', body)?.classList.remove('is-soltando'); });
    body.addEventListener('drop', e => {
      const d = e.target.closest?.('.im-figcria');
      if (!d) return;
      e.preventDefault(); d.classList.remove('is-soltando');
      usarImagem([...(e.dataTransfer?.files || [])].find(f => /^image\//.test(f.type)));
    });
    // Colar (Ctrl+V): com o criador aberto, a imagem entra nele; com a aba Minhas aberta, abre o criador.
    document.addEventListener('paste', e => {
      if (!body.isConnected) return;
      const aberto = $('.im-figcria', body);
      const minhas = $('.im-figs', body) && !$('.im-figs', body).hidden && !$('.im-figs-minhas', body)?.hidden;
      if (!aberto && !minhas) return;
      const arq = [...(e.clipboardData?.files || [])].find(f => /^image\//.test(f.type))
        || [...(e.clipboardData?.items || [])].find(i => i.kind === 'file' && /^image\//.test(i.type))?.getAsFile();
      if (!arq) { if (aberto) toast('Não tem imagem copiada. Copie uma imagem e cole de novo.'); return; }
      e.preventDefault();
      if (!aberto) abrirCriador();
      usarImagem(arq);
    });

    // Barra "Respondendo a …" acima do campo de mensagem.
    /* Editar mensagem (14/12/2026): só as minhas, até 15 minutos, sem figurinha nem chamado. */
    const podeEditar = m => !!m && M.modo === 'perfil' && m.minha && !m.apagada && m.tipo !== 'sistema' && !ehAudio(m)
      && !especial(semResposta(m.texto)) && Date.now() - new Date(m.em).getTime() < 15 * 60000 - 5000;
    function editarMsg(id) {
      const c = abertaAtual(), m = M.msgs.find(x => x.id === id), ta = $('#imTexto', body);
      if (!c || !ta || !podeEditar(m)) return toast('Só dá para editar as suas mensagens até 15 minutos depois de enviar.');
      if (M.audios[c.id]) return toast('Envie ou descarte o áudio antes de editar uma mensagem.');
      if (!M.editando) M.rascunhoAntes = ta.value;
      M.editando = { id, conversa: c.id };
      delete M.respostas[c.id];
      ta.value = semResposta(m.texto);
      crescer(ta);
      renderResp();
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }
    function sairEdicao() {
      if (!M.editando) return;
      M.editando = null;
      const ta = $('#imTexto', body);
      if (ta) { ta.value = M.rascunhoAntes || ''; crescer(ta); }
      M.rascunhoAntes = '';
      renderResp();
    }
    async function salvarEdicao(ta) {
      const ed = M.editando, m = M.msgs.find(x => x.id === ed.id);
      const novo = ta.value.trim();
      if (!novo && !m?.anexo) return toast('A mensagem não pode ficar vazia. Para tirar, use Apagar.');
      try {
        const r = await rpc('imsg_editar', { perfil: M.perfil, mensagem: ed.id, grupo: M.tipo === 'grupo', texto: novo });
        if (m && r) { m.texto = r.texto; m.editada = m.editada || !!r.editada; }
        sairEdicao();
        renderMsgs();
      } catch (err) { toast(msgErro(err)); }
    }
    function renderResp() {
      const barra = $('.im-resp', body);
      const c = abertaAtual();
      if (!barra) return;
      if (M.editando && c && M.editando.conversa !== c.id) { M.editando = null; M.rascunhoAntes = ''; }
      barra.classList.toggle('is-editando', !!M.editando);
      if (M.editando) {
        barra.hidden = false;
        $('b', barra).textContent = 'Editando mensagem';
        $('span', barra).textContent = trechoDe(M.msgs.find(x => x.id === M.editando.id));
        return;
      }
      const id = c && M.respostas[c.id];
      const orig = id && M.msgs.find(x => x.id === id);
      barra.hidden = !id;
      if (!id) return;
      $('b', barra).textContent = `Respondendo a ${orig ? nomeDe(orig) : 'uma mensagem'}`;
      $('span', barra).textContent = trechoDe(orig);
    }
    function irParaMsg(id, direto) {
      const alvo = $(`.im-msgs [data-msg="${Number(id)}"]`, body);
      if (!alvo) { toast('Essa mensagem é mais antiga: use “Carregar mensagens anteriores”.'); return; }
      alvo.scrollIntoView({ block: 'center', behavior: direto || semMovimento.matches ? 'auto' : 'smooth' });
      alvo.classList.remove('is-destaque'); void alvo.offsetWidth; alvo.classList.add('is-destaque');
      setTimeout(() => alvo.classList.remove('is-destaque'), 1600);
    }

    /* ---------------------------------------------------------------- figurinhas e chamar atenção */
    body.addEventListener('focusout', e => { if (e.target?.id === 'imTexto') cursorTexto = [e.target.selectionStart, e.target.selectionEnd]; });
    body.addEventListener('input', e => { if (e.target?.id === 'imTexto' && document.activeElement === e.target) cursorTexto = null; });
    // Cursor do texto: guardado ao sair do campo, para o emoji entrar no lugar certo (no celular o campo perde o foco).
    let cursorTexto = null;
    function gradeEmojis() {
      const g = $('.im-emo-grade', body);
      if (!g) return;
      let rec = [];
      try { rec = JSON.parse(lerLocal(CHAVE_EMO, '[]')) || []; } catch {}
      const bloco = (t, l) => `<b class="im-emo-tit">${esc(t)}</b><div class="im-emo-lista">${l.map(e => `<button type="button" data-im="emoji" data-e="${esc(e)}" aria-label="${esc(e)}">${e}</button>`).join('')}</div>`;
      g.innerHTML = (rec.length ? bloco('Recentes', rec) : '') + EMOJIS.map(([t, l]) => bloco(t, l.split(' '))).join('');
    }
    function porEmoji(e) {
      const ta = $('#imTexto', body);
      if (!ta) return;
      const ini = cursorTexto?.[0] ?? ta.value.length, fim = cursorTexto?.[1] ?? ini;
      if (ta.value.length + e.length > LIMITE) return;
      ta.value = ta.value.slice(0, ini) + e + ta.value.slice(fim);
      cursorTexto = [ini + e.length, ini + e.length];
      if (!toque.matches) { ta.focus(); ta.setSelectionRange(cursorTexto[0], cursorTexto[1]); }
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      try {
        let rec = JSON.parse(lerLocal(CHAVE_EMO, '[]')) || [];
        rec = [e, ...rec.filter(x => x !== e)].slice(0, 16);
        gravarLocal(CHAVE_EMO, JSON.stringify(rec));
      } catch {}
    }
    function abaEmo(qual) {
      const g = $('.im-figs', body);
      if (!g) return;
      $$('[data-im="aba-emo"]', g).forEach(b => b.setAttribute('aria-selected', String(b.dataset.aba === qual)));
      $$('[data-painel]', g).forEach(p => { p.hidden = p.dataset.painel !== qual; });
      if (qual === 'fig') $$('img[data-src]', g).forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
      else if (qual === 'minhas') { figsOrganizar = false; renderMinhas(); carregarMinhas().then(renderMinhas).catch(err => toast(msgErro(err))); }
      else if (!$('.im-emo-grade', g).children.length) gradeEmojis();
    }
    function gavetaFigs(abrir) {
      const g = $('.im-figs', body);
      if (!g) return;
      const vai = abrir ?? g.hidden;
      g.hidden = !vai;
      if (vai) { const ta = $('#imTexto', body); if (ta && document.activeElement === ta) cursorTexto = [ta.selectionStart, ta.selectionEnd]; gradeEmojis(); if (toque.matches) ta?.blur(); }
      // As imagens das figurinhas só carregam quando a aba delas abre.
      $('[data-im="figurinhas"]', body)?.setAttribute('aria-expanded', String(vai));
      if (vai) $('.im-figs button', g)?.focus({ preventScroll: true });
    }
    let ultimoChamado = {};
    async function chamar() {
      const c = abertaAtual();
      if (!c) return;
      const espera = 15000 - (Date.now() - (ultimoChamado[c.id] || 0));
      if (espera > 0) { toast(`Calma: dá para chamar de novo em ${Math.ceil(espera / 1000)} s.`); return; }
      if (await mandar(COD_CHAMAR, $('.im-compor', body))) {
        ultimoChamado[c.id] = Date.now();
        tremer(win, false);
      }
    }
    // Tremer: a janela do iMessage para quem chamou; a tela inteira para quem recebe (com vibração e som).
    let ultimoTremor = 0;
    function tremer(alvo, forte) {
      if (!alvo || Date.now() - ultimoTremor < 1500) return;
      ultimoTremor = Date.now();
      const classe = semMovimento.matches ? 'im-pisca' : forte ? 'im-tremor-tela' : 'im-tremor';
      alvo.classList.remove('im-tremor', 'im-tremor-tela', 'im-pisca');
      void alvo.offsetWidth;
      alvo.classList.add(classe);
      setTimeout(() => alvo.classList.remove(classe), forte ? 1700 : 900);
      if (forte) {
        // Chamar atenção (14/12/2026): treme mais e por mais tempo, pisca a tela em vermelho, vibra
        // forte (Android; o iPhone não deixa sites vibrarem) e toca o zumbido duas vezes.
        const flash = document.createElement('div');
        flash.className = 'im-chamado-flash';
        document.body.append(flash);
        setTimeout(() => flash.remove(), 1700);
        try { navigator.vibrate?.([500, 120, 500, 120, 800, 150, 300, 80, 300, 80, 1000]); } catch { /* sem vibração */ }
        zumbido();
        setTimeout(zumbido, 650);
      }
    }
    // Um "bzzz" curto, feito na hora (sem arquivo de som). Navegadores só tocam depois de algum clique na página.
    function zumbido() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = zumbido.ctx || (zumbido.ctx = new Ctx());
        if (ctx.state === 'suspended') ctx.resume();
        const t = ctx.currentTime;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        g.connect(ctx.destination);
        [[220, 0], [277, 0.12], [220, 0.24], [330, 0.36]].forEach(([f, d]) => {
          const o = ctx.createOscillator();
          o.type = 'square';
          o.frequency.setValueAtTime(f, t + d);
          o.connect(g);
          o.start(t + d);
          o.stop(t + d + 0.1);
        });
      } catch { /* sem áudio */ }
    }
    // Chegou um chamado agora, de outra pessoa, numa conversa do perfil em uso: treme a tela.
    // Vale para qualquer personagem da conta, com o iMessage aberto ou não: procura em qual dos meus
    // perfis está a conversa (com as mesmas funções da lista, em cache por 1 minuto). Para Donos, que
    // recebem todas as conversas no tempo real, isso também evita tremer com chamados entre outras pessoas.
    let mapaChamados = null;
    async function ondeEsta(id, tipo, recarregar) {
      if (!M.perfis.length) { try { await carregarMeus(); } catch { return null; } }
      if (recarregar || !mapaChamados || Date.now() - mapaChamados.em > 60000) {
        const lista = await Promise.all(M.perfis.filter(p => p.ativo !== false).map(async p => ({
          p,
          dms: await rpc('imsg_conversas_de', { perfil: p.id }).catch(() => []),
          grupos: await rpc('imsg_grupos_de', { perfil: p.id }).catch(() => [])
        })));
        mapaChamados = { em: Date.now(), lista };
      }
      for (const { p, dms, grupos } of mapaChamados.lista) {
        const achado = (tipo === 'dm' ? dms : grupos || []).find(x => x.id === id);
        if (achado) return { perfil: p, conversa: achado };
      }
      return recarregar ? null : ondeEsta(id, tipo, true);
    }
    let chamadoPendente = null;
    async function talvezTremer(m, tipo) {
      if (!m || especial(m.texto)?.tipo !== 'chamar' || m.apagada_em || !m.autor) return;
      if (Date.now() - new Date(m.criada_em || Date.now()).getTime() > 90000) return;
      if (M.perfis.some(p => p.id === m.autor)) return; // fui eu (ou outro personagem meu)
      const onde = await ondeEsta(tipo === 'dm' ? m.conversa_id : m.grupo_id, tipo).catch(() => null);
      if (!onde) return;
      if (await silenciadaPara(onde.perfil.id, tipo, onde.conversa.id).catch(() => false)) return;   // silenciada: nada
      const quem = tipo === 'dm' ? onde.conversa.outro?.nome : (M.grupoDet?.membros || []).find(x => x.id === m.autor)?.nome;
      const texto = tipo === 'dm'
        ? `${quem || 'Alguém'} está chamando a atenção de ${onde.perfil.nome} no iMessage!`
        : `${quem || 'Alguém'} chamou a atenção do grupo ${onde.conversa.nome || ''} (${onde.perfil.nome}) no iMessage!`;
      // Com o site em segundo plano, treme quando a pessoa voltar (até 1 minuto depois).
      if (document.visibilityState === 'hidden') { chamadoPendente = { texto, em: Date.now() }; return; }
      avisarChamado(texto);
    }
    function avisarChamado(texto) {
      tremer(document.getElementById('osDesktop') || document.body, true);
      toast(texto);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !chamadoPendente) return;
      const c = chamadoPendente;
      chamadoPendente = null;
      if (Date.now() - c.em < 60000) setTimeout(() => avisarChamado(c.texto), 250);
    });

    /* Atalhos de formatação (como no Discord): envolve a seleção com as marcas, ou tira se já estiver. */
    const ATALHOS = [
      [e => !e.shiftKey && e.key.toLowerCase() === 'b', '**'],
      [e => !e.shiftKey && e.key.toLowerCase() === 'i', '*'],
      [e => !e.shiftKey && e.key.toLowerCase() === 'u', '__'],
      [e => e.shiftKey && e.key.toLowerCase() === 'x', '~~'],
      [e => !e.shiftKey && e.key.toLowerCase() === 'e', '`'],
      [e => e.shiftKey && e.key.toLowerCase() === 's', '||']
    ];
    function marcar(ta, marca) {
      const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value, n = marca.length;
      const sel = v.slice(a, b);
      // *itálico* não pode confundir com **negrito**: confere o caractere vizinho.
      const vizinhoLivre = (i) => marca !== '*' || v[i] !== '*';
      let novo, ini, fim;
      if (v.slice(a - n, a) === marca && v.slice(b, b + n) === marca && vizinhoLivre(a - n - 1) && vizinhoLivre(b + n)) {
        ta.setSelectionRange(a - n, b + n); novo = sel; ini = a - n; fim = ini + sel.length;
      } else if (sel.length >= 2 * n && sel.startsWith(marca) && sel.endsWith(marca)) {
        novo = sel.slice(n, sel.length - n); ini = a; fim = a + novo.length;
      } else {
        novo = marca + sel + marca; ini = a + n; fim = ini + sel.length;
      }
      ta.focus();
      // insertText mantém o Ctrl+Z funcionando; setRangeText é o plano B.
      if (!document.execCommand?.('insertText', false, novo)) ta.setRangeText(novo, ta.selectionStart, ta.selectionEnd, 'end');
      ta.setSelectionRange(ini, fim);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function usarPerfil(id) {
      M.perfil = id;
      M.modo = 'perfil';
      M.fixadas = []; M.silenciadas = [];
      gravarLocal(CHAVE_PERFIL, id);
      M.conversa = null; M.msgs = []; M.tela = 'lista'; M.menu = false; M.grupoDet = null;
      render();
      carregarConversas().then(render).catch(err => toast(msgErro(err)));
    }
    const marcados = form => $$('input[name="membro"]:checked', form).map(i => i.value);
    /* Copiar (21/12/2026): o botão da chave caía no "copiar" das mensagens e copiava um texto vazio.
       Agora cada um tem o seu, e quando a área de transferência moderna falha (iPhone antigo, aba sem
       permissão) entra o jeito clássico, com um campo escondido. */
    async function copiarTexto(t) {
      if (!t) return false;
      try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(t); return true; } } catch {}
      try {
        const ta = document.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
        document.body.appendChild(ta);
        ta.focus(); ta.select(); ta.setSelectionRange(0, t.length);
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch { return false; }
    }

    body.addEventListener('click', async e => {
      const b = e.target.closest('[data-im]');
      if (!e.target.closest('.im-figs, [data-im="figurinhas"], .im-figcria') && !$('.im-figs', body)?.hidden) gavetaFigs(false);
      if (!e.target.closest('.im-reagir-barra, [data-im="reagir"]')) fecharBarra();
      if (!e.target.closest('.im-pop')) fecharMenuItem();
      if (!b || !body.contains(b)) {
        if ((M.menu && !e.target.closest('.im-menu')) || (M.menuMais && !e.target.closest('.im-menu'))) { M.menu = false; M.menuMais = false; renderLado(); }
        return;
      }
      const act = b.dataset.im;
      const id = b.dataset.id;
      if (act !== 'menu') M.menu = false;
      if (act !== 'mais-menu') M.menuMais = false;
      try {
        if (act === 'figurinhas') return gavetaFigs();
        if (act.startsWith('audio-')) return aoTocarAudio(act, b, e);
        if (act === 'tirar-anexo') { const c = abertaAtual(); if (c) tirarAnexo(c.id); return; }
        if (act === 'ver-anexo') { const img = $('img', b); if (img?.getAttribute('src')) verFoto(img, '', true); return; }
        if (act === 'aba-emo') return abaEmo(b.dataset.aba);
        if (act === 'emoji') return porEmoji(b.dataset.e);
        if (act === 'fig') { gavetaFigs(false); await mandar(codFig(id), $('.im-compor', body)); if (!toque.matches) $('#imTexto', body)?.focus(); return; }
        if (act === 'chamar') return chamar();
        if (b.closest('.im-reagir-barra') && act !== 'reacao') fecharBarra();
        if (act === 'copiar') {
          const m = M.msgs.find(x => x.id === Number(id));
          toast(await copiarTexto(semResposta(m?.texto || '').trim()) ? 'Texto copiado.' : 'Não deu para copiar neste navegador.');
          return;
        }
        if (act === 'responder') return responderA(Number(id));
        if (act === 'reagir') { const aberta = $(`.im-msg[data-msg="${id}"] .im-reagir-barra`, body); return aberta ? fecharBarra() : abrirBarra(Number(id)); }
        if (act === 'reacao') return reagir(Number(id), b.dataset.emoji);
        if (act === 'cancelar-resp') { if (M.editando) { sairEdicao(); $('#imTexto', body)?.focus(); return; } const c = abertaAtual(); if (c) delete M.respostas[c.id]; renderResp(); $('#imTexto', body)?.focus(); return; }
        if (act === 'editar-msg') return editarMsg(Number(id));
        if (act === 'ir-msg') return irParaMsg(id);
        if (act === 'achado') return abrirAchado(b.dataset.tipo, b.dataset.alvo, Number(id));
        if (act === 'busca-geral') { M.busca.escopo = null; renderLado(); $('[data-im-busca]', body)?.focus(); return buscarMsgs(); }
        if (act === 'buscar-aqui') {
          limparBusca(); M.busca.escopo = { tipo: M.tipo, id: M.conversa };
          M.contato = false;
          if ($('.im-side', body)?.offsetParent == null) M.tela = 'lista';   // celular: a busca fica na tela da lista
          render(); renderLado();
          return $('[data-im-busca]', body)?.focus();
        }
        if (act === 'tema-im') { if (M.perfil && valido(id)) { $$('[data-im="tema-im"]', body).forEach(x => x.setAttribute('aria-checked', String(x.dataset.id === id))); await escolherTema(M.perfil, id); } return; }
        if (act === 'recarregar') { M.erro = null; return recarregarTudo(); }
        if (act === 'menu') { M.menu = !M.menu; M.menuMais = false; return renderLado(); }
        if (act === 'mais-menu') { M.menuMais = !M.menuMais; return renderLado(); }
        if (act === 'usar') { limparBusca(); return usarPerfil(id); }
        if (act === 'novo') { M.tela = 'novo'; return render(); }
        if (act === 'novo-grupo') { M.tela = 'novo-grupo'; return render(); }
        if (act === 'modo-dono') {
          M.modo = 'dono'; M.tela = 'lista'; M.adm.conversa = null;
          render();
          await carregarAdm();
          return render();
        }
        if (act === 'abrir') { M.contato = M.contato && innerWidth >= 1100 && M.tipo === 'dm'; return abrirConversa(id); }
        if (act === 'abrir-grupo') return abrirGrupo(id);
        if (act === 'abrir-adm') {
          M.adm.conversa = id; M.adm.tipo = b.dataset.tipo === 'grupo' ? 'grupo' : 'dm'; M.tela = 'conversa'; M.adm.msgs = []; M.adm.mais = false;
          render();
          await carregarAdmMsgs();
          return renderMsgs('fim');
        }
        if (act === 'voltar') { M.tela = 'lista'; M.contato = false; M.addGrupo = false; return render(); }
        if (act === 'figp') { gavetaFigs(false); await mandar(`⟦figp:${id}⟧`, $('.im-compor', body)); if (!toque.matches) $('#imTexto', body)?.focus(); return; }
        if (act === 'figp-salvar') return salvarFig(b.dataset.fig, true);
        if (act === 'figp-tirar') return salvarFig(id, false);
        if (act === 'figp-organizar') { figsOrganizar = !figsOrganizar; return renderMinhas(); }
        if (act === 'figp-criar') return abrirCriador();
        if (act === 'figp-cria-fechar') return fecharCriador();
        if (act === 'figp-cria-forma') { criador.forma = b.dataset.forma; criador.zoom = 1; criador.x = criador.y = 0; return desenharCriador(true); }
        if (act === 'figp-cria-salvar') return criarFig();
        if (act === 'fixar') { fecharMenuItem(); return alternarFixada(b.dataset.tipo === 'grupo' ? 'grupo' : 'dm', id); }
        if (act === 'silenciar') { fecharMenuItem(); return alternarSilencio(b.dataset.tipo === 'grupo' ? 'grupo' : 'dm', id); }
        if (act === 'fixar-msg') return fixarMsg(Number(id), b.dataset.fixar === '1');
        if (act === 'ir-fixada') {
          const n = Number(id);
          if (M.msgsFixadas.length > 1) { faixaIdx = (faixaIdx + 1) % M.msgsFixadas.length; renderFaixaFixadas(); }
          if (M.msgs.some(m => m.id === n)) irParaMsg(n); else toast('Essa mensagem é mais antiga: role a conversa para cima para carregar.');
          return;
        }
        if (act === 'notificacoes') return alternarNotificacoes();
        if (act === 'contato') { M.contato = !M.contato; M.addGrupo = false; return renderContato($('.im-main', body)); }
        if (act === 'fechar-contato') { M.contato = false; M.addGrupo = false; return renderContato($('.im-main', body)); }
        if (act === 'tirar-foto') { if (confirm('Remover a foto de perfil?')) await tirarFoto(); return; }
        if (act === 'adicionar') { M.tela = 'adicionar'; return render(); }
        if (act === 'perfil') { M.tela = 'perfil'; return render(); }
        if (act === 'copiar-chave') {
          const k = perfilAtual()?.chave || '';
          if (await copiarTexto(k)) toast('Chave copiada.');
          else {
            // Sem acesso à área de transferência: deixa a chave selecionada para copiar à mão.
            const code = $('.im-chave code', body);
            if (code) { const r = document.createRange(); r.selectNodeContents(code); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
            toast('Chave selecionada: toque e segure para copiar.');
          }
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
          if (!confirm('Apagar esta mensagem para todos?')) return;
          await rpc(M.tipo === 'grupo' ? 'imsg_grupo_apagar' : 'imsg_apagar', { mensagem: Number(id) });
          const m = M.msgs.find(x => x.id === Number(id));
          if (m) { m.apagada = true; m.texto = ''; }
          const c = abertaAtual();
          if (c?.ultima?.id === Number(id)) { c.ultima.apagada = true; c.ultima.texto = ''; }
          renderMsgs();
          return renderLista();
        }
        if (act === 'mais') {
          if (M.modo === 'dono') { await carregarAdmMsgs(M.adm.msgs[0]?.id); return renderMsgs('topo-mantido'); }
          await carregarMsgs(M.msgs[0]?.id);
          return renderMsgs('topo-mantido');
        }
        /* ---- grupo ---- */
        const g = grupoAtual();
        const alvo = b.closest('[data-perfil]')?.dataset.perfil;
        const nomeAlvo = M.grupoDet?.membros.find(m => m.id === alvo)?.nome || 'esta pessoa';
        if (act === 'add-grupo') { M.addGrupo = true; return renderContato($('.im-main', body)); }
        if (act === 'cancelar-add') { M.addGrupo = false; return renderContato($('.im-main', body)); }
        if (act === 'add-do-grupo' && g && alvo) {
          const r = await rpc('imsg_adicionar_do_grupo', { perfil: M.perfil, outro: alvo, grupo: g.id });
          toast(`${r.nome} está nas suas conversas.`);
          await carregarConversas();
          return renderContato($('.im-main', body));
        }
        if (act === 'remover-do-grupo' && g && alvo) {
          if (!confirm(`Remover ${nomeAlvo} do grupo?`)) return;
          await rpc('imsg_grupo_remover', { grupo: g.id, perfil: M.perfil, alvo });
          toast(`${nomeAlvo} saiu do grupo.`);
          return atualizarGrupoAberto();
        }
        if (act === 'sair-grupo' && g) {
          if (!confirm(`Sair do grupo "${g.nome}"? Você deixa de receber as mensagens; o que já foi conversado continua visível para você.`)) return;
          await rpc('imsg_grupo_sair', { grupo: g.id, perfil: M.perfil });
          toast('Você saiu do grupo.');
          return atualizarGrupoAberto();
        }
        if (act === 'tirar-foto-grupo' && g) {
          if (!confirm('Remover a foto do grupo?')) return;
          apagarFotoAntiga(await rpc('imsg_grupo_definir_foto', { grupo: g.id, perfil: M.perfil, caminho: null }));
          return atualizarGrupoAberto();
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
          M.conversas = []; M.grupos = [];
          body.innerHTML = '';
          toast('Perfil criado. Escolha uma foto e passe a chave de acesso para quem pode falar com você.');
          await carregarConversas();
          return render();
        }
        if (tipo === 'editar') {
          await rpc('imsg_editar_perfil', { perfil: M.perfil, nome: (v.nome || '').trim(), recado: (v.recado || '').trim(), cor: v.cor || 'vermelho' });
          const p = perfilAtual();
          Object.assign(p, { nome: v.nome.trim(), recado: (v.recado || '').trim(), cor: v.cor });
          toast('Perfil atualizado.');
          return render();
        }
        if (tipo === 'adicionar') {
          const r = await rpc('imsg_adicionar', { perfil: M.perfil, codigo: v.codigo });
          await carregarConversas();
          toast(`${r.nome} está nas suas conversas.`);
          return abrirConversa(r.conversa);
        }
        if (tipo === 'novo-grupo') {
          const membros = marcados(form);
          if (!membros.length) { toast('Marque pelo menos um contato.'); return; }
          const g = await rpc('imsg_criar_grupo', { perfil: M.perfil, nome: (v.nome || '').trim(), membros });
          await carregarConversas();
          toast('Grupo criado.');
          return abrirGrupo(g);
        }
        if (tipo === 'add-grupo') {
          const novos = marcados(form);
          if (!novos.length) { toast('Marque pelo menos um contato.'); return; }
          await rpc('imsg_grupo_adicionar', { grupo: M.conversa, perfil: M.perfil, novos });
          M.addGrupo = false;
          toast(novos.length === 1 ? 'Participante adicionado.' : 'Participantes adicionados.');
          return atualizarGrupoAberto();
        }
        if (tipo === 'renomear') {
          await rpc('imsg_grupo_renomear', { grupo: M.conversa, perfil: M.perfil, nome: (v.nome || '').trim() });
          toast('Nome do grupo atualizado.');
          return atualizarGrupoAberto();
        }
      } catch (err) { toast(msgErro(err)); }
      finally { if (botao) botao.disabled = false; }
    });

    body.addEventListener('input', e => {
      if (e.target.matches?.('[data-im-busca]')) { M.busca.termo = e.target.value; if (!e.target.value && M.busca.escopo) { M.busca.r = null; } return buscarMsgs(); }
      if (e.target.id !== 'imTexto') return;
      const c = abertaAtual();
      if (c) M.rascunhos[c.id] = e.target.value;
      crescer(e.target);
      avisarDigitando(!!e.target.value.trim());
    });
    body.addEventListener('change', e => {
      if (e.target.matches('[data-im-anexo]')) {
        const arq = e.target.files?.[0];
        e.target.value = '';
        if (arq) escolherAnexo(arq);
        return;
      }
      if (e.target.matches('[data-im-foto], [data-im-foto-grupo]')) {
        const arq = e.target.files?.[0];
        const grupo = e.target.matches('[data-im-foto-grupo]');
        e.target.value = '';
        if (arq) (grupo ? trocarFotoGrupo : trocarFoto)(arq);
        return;
      }
      // Novo perfil: o nome acompanha o personagem escolhido até a pessoa mexer nele.
      const sel = e.target.closest('select[name="personagem"]');
      if (!sel) return;
      const nome = sel.form?.querySelector('input[name="nome"]');
      const antes = M.livres.map(x => x.nome);
      if (nome && (!nome.value.trim() || antes.includes(nome.value.trim()))) nome.value = sel.selectedOptions[0]?.textContent || '';
    });
    body.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('.im-figs', body)?.hidden) { e.preventDefault(); e.stopPropagation(); gavetaFigs(false); $('[data-im="figurinhas"]', body)?.focus(); return; }
      if (e.key === 'Escape' && e.target.id === 'imTexto' && M.editando) { e.preventDefault(); e.stopPropagation(); sairEdicao(); return; }
      // Seta para cima com o campo vazio: edita a sua última mensagem (como no Discord).
      if (e.key === 'ArrowUp' && e.target.id === 'imTexto' && !e.target.value && !M.editando) {
        const ult = [...M.msgs].reverse().find(m => m.minha && !m.apagada);
        if (ult && podeEditar(ult)) { e.preventDefault(); editarMsg(ult.id); return; }
      }
      if (e.key === 'Escape' && e.target.id === 'imTexto' && M.respostas[abertaAtual()?.id]) { e.preventDefault(); e.stopPropagation(); delete M.respostas[abertaAtual().id]; renderResp(); return; }
      if (e.target.id === 'imTexto' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.isComposing) {
        const at = ATALHOS.find(([teste]) => teste(e));
        if (at) { e.preventDefault(); marcar(e.target, at[1]); return; }
      }
      if (e.target.id !== 'imTexto' || e.key !== 'Enter' || e.shiftKey || e.isComposing || toque.matches) return;
      e.preventDefault();
      enviar(e.target.form);
    });
    body.addEventListener('scroll', e => {
      if (e.target.classList?.contains('im-msgs')) {
        const box = e.target;
        if (abertaAtual()?.nao_lidas > 0 && box.scrollHeight - box.scrollTop - box.clientHeight < 40) marcarLida();
      }
    }, { capture: true, passive: true });
    // Tocar em enviar não tira o foco do campo: o teclado do celular fica onde está, em vez de descer e subir.
    body.addEventListener('mousedown', e => { if (toque.matches && e.target.closest?.('.im-enviar') && document.activeElement?.id === 'imTexto') e.preventDefault(); });

    /* ---------------------------------------------------------------- tempo real */
    let canal = null;
    let canalOk = false;
    let canalDe = null;
    let pendente = 0;
    function agendarRecarga(atraso = 900) {
      clearTimeout(pendente);
      pendente = setTimeout(async () => {
        await recarregarTudo();
        if (M.tela === 'conversa' && M.modo === 'perfil' && abertaAtual()) marcarLida();
      }, atraso);
    }
    function aoChegar(ev) {
      const m = ev.new || {};
      if (ev.eventType === 'INSERT') talvezTremer(m, 'dm');
      if (M.modo === 'perfil' && M.tipo === 'dm' && m.conversa_id && m.conversa_id === M.conversa) {
        const minha = m.autor === M.perfil;
        const antesDm = M.msgs.find(x => x.id === m.id);
        const local = { id: m.id, texto: m.texto, apagada: !!m.apagada_em, editada: !!m.editada_em, minha, em: m.criada_em,
          ...(m.anexo_id && !m.apagada_em ? { anexo: antesDm?.anexo || { id: m.anexo_id } } : {}) };
        const i = M.msgs.findIndex(x => x.id === m.id);
        if (i >= 0) M.msgs[i] = local;
        else if (ev.eventType === 'INSERT') { M.msgs.push(local); if (minha) chegouPendente(local, m.conversa_id); }
        const c = conversaAtual();
        if (c && ev.eventType === 'INSERT') { c.ultima = local; if (!minha) { c.nao_lidas = (c.nao_lidas || 0) + 1; M.digitando = {}; } }
        if (WM.isOpen('imessage')) { renderMsgs(); renderStatus(); marcarLida(); }
      }
      agendarRecarga(semTipo(m.id) ? 150 : undefined);
    }
    // Anexo que chegou sem dizer se é foto ou áudio: recarrega logo.
    const semTipo = id => { const a = M.msgs.find(x => x.id === id)?.anexo; return !!a && !a.tipo; };
    function aoChegarGrupo(ev) {
      const m = ev.new || {};
      if (ev.eventType === 'INSERT' && m.tipo !== 'sistema') talvezTremer(m, 'grupo');
      if (M.modo === 'perfil' && M.tipo === 'grupo' && m.grupo_id && m.grupo_id === M.conversa) {
        const minha = m.autor === M.perfil;
        const quem = (M.grupoDet?.membros || []).find(x => x.id === m.autor);
        const antes = M.msgs.find(x => x.id === m.id);
        const local = { id: m.id, tipo: m.tipo, texto: m.texto, apagada: !!m.apagada_em, editada: !!m.editada_em, minha, autor: m.autor,
          autor_nome: quem?.nome || antes?.autor_nome, autor_cor: quem?.cor || antes?.autor_cor, autor_foto: quem?.foto || antes?.autor_foto, em: m.criada_em,
          ...(m.anexo_id && !m.apagada_em ? { anexo: antes?.anexo || { id: m.anexo_id } } : {}) };
        const i = M.msgs.findIndex(x => x.id === m.id);
        if (i >= 0) M.msgs[i] = local;
        else if (ev.eventType === 'INSERT') { M.msgs.push(local); if (minha) chegouPendente(local, m.grupo_id); }
        const g = grupoAtual();
        if (g && ev.eventType === 'INSERT') {
          g.ultima = local;
          if (!minha && m.tipo === 'texto') { g.nao_lidas = (g.nao_lidas || 0) + 1; delete M.digitando[m.autor]; }
        }
        // Aviso do sistema (alguém entrou, saiu, mudou o nome): recarrega os participantes.
        if (m.tipo === 'sistema') carregarLeitura().then(() => { if (WM.isOpen('imessage')) { renderStatus(); renderContato($('.im-main', body)); } });
        if (WM.isOpen('imessage')) { renderMsgs(); renderStatus(); marcarLida(); }
      }
      agendarRecarga(semTipo(m.id) ? 150 : undefined);
    }
    // O outro lado recebeu ou leu: atualiza os tiques na hora.
    function aoLer(ev) {
      const l = ev.new || {};
      if (M.modo !== 'perfil' || !l.conversa_id || l.perfil_id === M.perfil) return;
      const c = M.conversas.find(x => x.id === l.conversa_id);
      if (!c || c.outro.id !== l.perfil_id) return;
      c.outro_lida_ate = l.lida_ate || 0;
      c.outro_entregue_ate = l.entregue_ate || 0;
      if (M.tipo === 'dm' && l.conversa_id === M.conversa) {
        M.leitura = { lida_ate: l.lida_ate || 0, entregue_ate: l.entregue_ate || 0, lida_em: l.lida_em || null };
        if (WM.isOpen('imessage')) renderMsgs();
      }
      if (WM.isOpen('imessage')) renderLista();
    }
    function aoLerGrupo(ev) {
      const l = ev.new || {};
      if (M.modo !== 'perfil' || M.tipo !== 'grupo' || l.grupo_id !== M.conversa || !M.grupoDet) return;
      const m = M.grupoDet.membros.find(x => x.id === l.perfil_id);
      if (!m) { carregarLeitura().then(() => { if (WM.isOpen('imessage')) { renderStatus(); renderContato($('.im-main', body)); } }); return; }
      if (l.saiu_em) { carregarLeitura().then(() => { if (WM.isOpen('imessage')) { renderStatus(); renderContato($('.im-main', body)); renderMsgs(); } }); return; }
      Object.assign(m, { lida_ate: l.lida_ate || 0, entregue_ate: l.entregue_ate || 0, lida_em: l.lida_em || null });
      if (WM.isOpen('imessage')) renderMsgs();
    }
    // Alguém reagiu (ou tirou a reação): recarrega as da conversa aberta e as recebidas.
    let tReac = null;
    function aoReagir() {
      clearTimeout(tReac);
      tReac = setTimeout(async () => {
        if (M.modo === 'perfil' && M.tela === 'conversa' && M.conversa) {
          await Promise.all([carregarReacoes().catch(() => {}), carregarMsgsFixadas()]);
          if (WM.isOpen('imessage')) renderMsgs();
        }
        await carregarRecebidas(true).catch(() => {});
      }, 350);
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
          .on('postgres_changes', { event: '*', schema: 'public', table: 'imsg_leituras' }, aoLer)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'imsg_grupo_mensagens' }, aoChegarGrupo)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'imsg_grupo_membros' }, aoLerGrupo)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'imsg_reacoes' }, aoReagir)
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
        Promise.all([carregarMsgs(), carregarLeitura()]).then(() => { renderMsgs(); renderStatus(); marcarLida(); }).catch(() => {});
      }
      recarregarTudo();
    }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && uid() && membro()) { agendarRecarga(300); } });

    /* Responder: botão "Responder", clique duplo (mouse) ou toque duplo (celular) no balão. */
    function responderA(id) {
      const c = abertaAtual();
      const ta = $('#imTexto', body);
      if (!c || !id || M.modo !== 'perfil' || !ta || ta.disabled) return;
      M.respostas[c.id] = id;
      renderResp();
      const alvo = $(`.im-msgs [data-msg="${id}"]`, body);
      if (alvo) { alvo.classList.remove('is-destaque'); void alvo.offsetWidth; alvo.classList.add('is-destaque'); setTimeout(() => alvo.classList.remove('is-destaque'), 1600); }
      ta.focus({ preventScroll: true });
    }
    // Id da mensagem que o duplo clique/toque responde (só balões que têm "Responder"; links,
    // botões, citações e spoilers fechados ficam de fora).
    function alvoResposta(el) {
      const bolha = el?.closest?.('.im-bolha');
      if (!bolha || !body.contains(bolha)) return null;
      if (el.closest('a, button, input, textarea, img.im-fig, .im-spoiler:not(.is-visto)')) return null;
      const msg = bolha.closest('.im-msg[data-msg]');
      return msg && msg.querySelector('[data-im="responder"]') ? Number(msg.dataset.msg) : null;
    }
    let toqueAnt = null, ultimoDuplo = 0;
    body.addEventListener('mousedown', e => { if (e.detail === 2 && alvoResposta(e.target)) e.preventDefault(); });   // sem selecionar palavra
    body.addEventListener('dblclick', e => {
      if (performance.now() - ultimoDuplo < 700) return;   // o toque duplo já respondeu
      const id = alvoResposta(e.target);
      if (!id) return;
      window.getSelection?.()?.removeAllRanges();
      responderA(id);
    });
    body.addEventListener('pointerup', e => {
      if (e.pointerType === 'mouse' || performance.now() < engolirAte) return;
      const id = alvoResposta(e.target);
      const agora = performance.now();
      if (id && toqueAnt && toqueAnt.id === id && agora - toqueAnt.t < 400 && Math.hypot(e.clientX - toqueAnt.x, e.clientY - toqueAnt.y) < 30) {
        toqueAnt = null; ultimoDuplo = agora;
        responderA(id);
      } else toqueAnt = id ? { id, t: agora, x: e.clientX, y: e.clientY } : null;
    });

    // Clique (mouse) no balão: abre reações e ações, como segurar no celular. Espera um instante para
    // não atrapalhar o duplo clique (que responde) nem quem está selecionando texto.
    // Clique na figurinha: abre grande, como a foto de perfil.
    let tipoPonteiro = 'mouse', cliqueBarra = 0, barraAntes = null;
    body.addEventListener('pointerdown', e => { tipoPonteiro = e.pointerType || 'mouse'; }, true);
    body.addEventListener('click', e => { barraAntes = $('.im-reagir-barra', body)?.closest('.im-msg')?.dataset.msg || null; }, true);
    body.addEventListener('click', e => {
      const fig = e.target.closest?.('.im-msgs img.im-fig');
      if (fig && fig.getAttribute('src') && !fig.classList.contains('is-indisponivel')) {
        clearTimeout(cliqueBarra);
        verFoto(fig, fig.alt && fig.alt !== 'Figurinha' ? fig.alt.replace(/^Figurinha: /, '') : '');
        const tela = document.querySelector('.im-foto-tela');
        tela?.classList.add('is-figurinha');
        // Figurinha de jogador: dá para salvar direto daqui, como no WhatsApp.
        const idFig = fig.dataset.figp;
        if (tela && idFig && M.modo === 'perfil') {
          const salva = figSalva(idFig);
          const bt = document.createElement('button');
          bt.type = 'button';
          bt.className = 'im-foto-salvar';
          bt.disabled = salva;
          bt.textContent = salva ? 'Já está nas suas figurinhas' : 'Salvar nas minhas figurinhas';
          bt.addEventListener('click', async ev => {
            ev.stopPropagation();
            bt.disabled = true; bt.textContent = 'Salvando…';
            await salvarFig(idFig, true);
            bt.textContent = figSalva(idFig) ? 'Salva em Figurinhas › Minhas' : 'Salvar nas minhas figurinhas';
            bt.disabled = figSalva(idFig);
          });
          $('figure', tela)?.append(bt);
        }
        return;
      }
      if (tipoPonteiro !== 'mouse' || e.detail > 1) { clearTimeout(cliqueBarra); return; }
      const bolha = e.target.closest?.('.im-msgs .im-bolha');
      const msg = bolha?.closest('.im-msg[data-msg]');
      if (!msg || e.target.closest('a, button, input, .im-spoiler:not(.is-visto)')) return;
      if (window.getSelection?.()?.toString()) return;
      if (barraAntes === msg.dataset.msg) return;          // clicou de novo no mesmo balão: só fecha
      clearTimeout(cliqueBarra);
      cliqueBarra = setTimeout(() => abrirBarra(Number(msg.dataset.msg), true), 230);
    });
    body.addEventListener('dblclick', () => clearTimeout(cliqueBarra), true);

    // Segurar (toque): no balão abre reações e ações; na lista abre o menu de fixar.
    // Depois de segurar, o navegador ainda manda um clique ao soltar o dedo: esse clique é engolido,
    // senão a barra fechava na hora (ou a conversa abria por baixo do menu).
    let segurar = null, engolirAte = 0;
    const cancelarSegurar = () => { if (segurar) { clearTimeout(segurar.t); segurar = null; } };
    body.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      cancelarSegurar();
      const item = M.modo === 'perfil' && e.target.closest?.('.im-lista .im-item[data-im="abrir"], .im-lista .im-item[data-im="abrir-grupo"]');
      const bolha = item ? null : e.target.closest?.('.im-bolha');
      const msg = bolha ? bolha.closest('.im-msg[data-msg]') : null;
      if (!item && (!msg || e.target.closest('button, .im-spoiler:not(.is-visto)'))) return;
      if (msg && !msg.querySelector('[data-im="reagir"], [data-im="responder"], [data-im="apagar"]')) return;
      const x = e.clientX, y = e.clientY;
      segurar = { x, y, t: setTimeout(() => {
        segurar = null; engolirAte = performance.now() + 800; toqueAnt = null;
        navigator.vibrate?.(12);
        window.getSelection?.()?.removeAllRanges();
        if (item) menuItem(item, x, y); else abrirBarra(Number(msg.dataset.msg), true);
      }, 450) };
    });
    body.addEventListener('pointermove', e => { if (segurar && Math.hypot(e.clientX - segurar.x, e.clientY - segurar.y) > 10) cancelarSegurar(); });
    ['pointerup', 'pointercancel', 'scroll'].forEach(t => body.addEventListener(t, cancelarSegurar, true));
    body.addEventListener('click', e => {
      if (performance.now() < engolirAte && !e.target.closest('.im-reagir-barra, .im-pop')) { e.preventDefault(); e.stopPropagation(); engolirAte = 0; }
    }, true);
    // Botão direito (computador) faz o mesmo; no celular o menu do sistema fica desligado nesses lugares.
    body.addEventListener('contextmenu', e => {
      const item = M.modo === 'perfil' && e.target.closest?.('.im-lista .im-item[data-im="abrir"], .im-lista .im-item[data-im="abrir-grupo"]');
      const bolha = e.target.closest?.('.im-msgs .im-bolha');
      if (toque.matches) { if (item || bolha) e.preventDefault(); return; }
      if (item) { e.preventDefault(); return menuItem(item, e.clientX, e.clientY); }
      const msg = bolha?.closest('.im-msg[data-msg]');
      if (msg && !e.target.closest('a, img.im-anexo-img') && msg.querySelector('[data-im="reagir"]') && !window.getSelection?.()?.toString()) {
        e.preventDefault(); abrirBarra(Number(msg.dataset.msg), true);
      }
    });
    body.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if ($('.im-reagir-barra', body)) { e.preventDefault(); e.stopPropagation(); fecharBarra(); }
      else if ($('.im-pop', body)) { e.preventDefault(); e.stopPropagation(); const el = $('.im-item.is-menu', body); fecharMenuItem(); el?.focus(); }
    }, true);

    // Foto de perfil ou de grupo: abre em tela cheia (menos na lista de conversas, onde o toque abre a conversa).
    function verFoto(img, nome, inteira = false) {
      $('.im-foto-tela')?.remove();
      const voltar = document.activeElement;
      const tela = document.createElement('div');
      tela.className = 'im-foto-tela' + (inteira ? ' is-inteira' : '');
      tela.setAttribute('role', 'dialog');
      tela.setAttribute('aria-modal', 'true');
      tela.setAttribute('aria-label', nome ? `Foto de ${nome}` : 'Foto');
      tela.innerHTML = `<figure><img alt="${esc(nome ? 'Foto de ' + nome : 'Foto')}"><figcaption>${esc(nome || '')}</figcaption></figure><button type="button" class="im-foto-x" aria-label="Fechar">×</button>`;
      $('img', tela).src = img.currentSrc || img.src;
      const fechar = () => { document.removeEventListener('keydown', tecla, true); tela.classList.add('is-saindo'); setTimeout(() => tela.remove(), 160); voltar?.focus?.({ preventScroll: true }); };
      const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(); } };
      tela.addEventListener('click', fechar);
      document.addEventListener('keydown', tecla, true);
      document.body.append(tela);
      $('.im-foto-x', tela).focus({ preventScroll: true });
    }
    body.addEventListener('click', e => {
      const img = e.target.closest?.('.im-av.tem-foto img');
      if (!img || img.closest('label, button:not(.im-thread-contato)')) return;   // lista, menus e seleção: o toque segue sendo do botão
      e.preventDefault(); e.stopPropagation();
      verFoto(img, img.closest('.im-av')?.dataset.nome || '');
    }, true);

    // Spoiler: toque (ou Enter/Espaço) revela.
    const revelar = ev => {
      const sp = ev.target.closest?.('.im-spoiler');
      if (sp?.classList.contains('is-visto') && ev.target.closest('a')) return;   // link num spoiler já aberto
      if (!sp || (ev.type === 'keydown' && ev.key !== 'Enter' && ev.key !== ' ')) return;
      ev.preventDefault(); ev.stopPropagation();
      sp.classList.add('is-visto'); sp.removeAttribute('role'); sp.removeAttribute('tabindex'); sp.removeAttribute('aria-label');
    };
    body.addEventListener('click', revelar, true);
    body.addEventListener('keydown', revelar, true);


    /* ---------------------------------------------------------------- notificações no aparelho (14/12/2026)
       Web Push: com as notificações ligadas, as mensagens chegam mesmo com o site (ou o app instalado)
       fechado. O service worker (principia-sw.js) só cuida disso: não guarda páginas em cache.
       iPhone/iPad: só funciona com o Principia adicionado à Tela de Início (iOS 16.4 ou mais novo). */
    var PUSH = { estado: 'carregando', reg: null, sub: null };   // var: o botão pode ser desenhado antes desta linha
    const pushSuportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const ehIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const b64uParaBytes = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)), c => c.charCodeAt(0));
    function botaoNotificacoes() {
      const e = PUSH?.estado || 'carregando';
      if (e === 'sem-suporte' || e === 'carregando') return '';
      const ligado = e === 'ligado';
      const rotulo = e === 'ios-instalar' ? 'Notificações: instale o app' : e === 'negado' ? 'Notificações bloqueadas' : ligado ? 'Notificações ligadas' : 'Ativar notificações';
      return `<button class="os-btn os-btn--ghost im-btn-notif${ligado ? ' is-ligado' : ''}" type="button" data-im="notificacoes" aria-pressed="${ligado}">${ICONE_SINO}${rotulo}</button>`;
    }
    async function prepararPush() {
      if (!pushSuportado()) { PUSH.estado = ehIOS() && !instalado() ? 'ios-instalar' : 'sem-suporte'; return; }
      try {
        PUSH.reg = await navigator.serviceWorker.register('principia-sw.js', { scope: './' });
        PUSH.sub = await PUSH.reg.pushManager.getSubscription();
      } catch (err) { console.warn('[iMessage] service worker', err); PUSH.estado = 'sem-suporte'; return; }
      PUSH.estado = Notification.permission === 'denied' ? 'negado' : PUSH.sub && Notification.permission === 'granted' ? 'ligado' : 'desligado';
      // Inscrição já existente: garante que está na conta atual (troca de conta no mesmo aparelho).
      if (PUSH.estado === 'ligado' && uid() && membro()) registrarInscricao(PUSH.sub).catch(() => {});
    }
    async function chavePublica() {
      let k = await rpc('imsg_push_chave_publica').catch(() => null);
      if (!k) {   // primeira vez no projeto: a função gera as chaves
        await fetch(FN('imsg-push'), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey }, body: '{"acao":"preparar"}' }).catch(() => {});
        k = await rpc('imsg_push_chave_publica').catch(() => null);
      }
      return k;
    }
    async function registrarInscricao(sub) {
      const j = sub.toJSON();
      await rpc('imsg_push_registrar', { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, agente: navigator.userAgent.slice(0, 200) });
    }
    async function alternarNotificacoes() {
      if (PUSH.estado === 'ios-instalar') return toast('No iPhone, as notificações só funcionam com o Principia na Tela de Início: toque em Compartilhar › Adicionar à Tela de Início e abra por lá.');
      if (PUSH.estado === 'sem-suporte') return toast('Este navegador não recebe notificações de sites.');
      if (PUSH.estado === 'negado') return toast('As notificações foram bloqueadas para este site. Libere nas permissões do navegador (o cadeado ao lado do endereço) e tente de novo.');
      try {
        if (PUSH.estado === 'ligado') {
          const ep = PUSH.sub?.endpoint;
          await PUSH.sub?.unsubscribe().catch(() => {});
          if (ep) await rpc('imsg_push_remover', { endpoint: ep }).catch(() => {});
          PUSH.sub = null; PUSH.estado = 'desligado';
          toast('Notificações desligadas neste aparelho.');
        } else {
          const perm = await Notification.requestPermission();
          if (perm !== 'granted') { PUSH.estado = perm === 'denied' ? 'negado' : 'desligado'; renderLado(); return toast('Sem permissão, não dá para mandar notificações.'); }
          const k = await chavePublica();
          if (!k) throw new Error('As notificações ainda não estão prontas no servidor. Tente de novo em instantes.');
          PUSH.reg = PUSH.reg || await navigator.serviceWorker.ready;
          PUSH.sub = await PUSH.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uParaBytes(k) });
          await registrarInscricao(PUSH.sub);
          PUSH.estado = 'ligado';
          toast('Notificações ligadas neste aparelho. Conversas silenciadas não avisam.');
        }
      } catch (err) { toast(msgErro(err)); }
      renderLado();
    }
    // Pedidos vindos da notificação: abrir uma conversa (com o perfil certo).
    let pedidoAbrir = null;
    try {
      const q = new URLSearchParams(location.search);
      const alvo = q.get('imsg');
      if (alvo) {
        const [t, id] = alvo.split(':');
        pedidoAbrir = { tipo: t === 'grupo' ? 'grupo' : 'dm', id, perfil: q.get('perfil') };
        q.delete('imsg'); q.delete('perfil');
        history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
      }
    } catch {}
    async function cumprirPedido() {
      const p = pedidoAbrir;
      if (!p || !uid() || !membro()) return;
      pedidoAbrir = null;
      try {
        await A.openUtil('imessage', null);
        if (!M.carregado) await carregarMeus();
        if (p.perfil && M.perfis.some(x => x.id === p.perfil) && M.perfil !== p.perfil) {
          M.perfil = p.perfil; M.modo = 'perfil'; M.fixadas = []; M.silenciadas = [];
          gravarLocal(CHAVE_PERFIL, p.perfil);
        }
        M.modo = 'perfil';
        await carregarConversas().catch(() => {});
        await abrir(p.id, p.tipo);
      } catch (err) { console.warn('[iMessage] abrir pela notificação', err); }
    }
    navigator.serviceWorker?.addEventListener('message', e => {
      const d = e.data || {};
      if (d.tipo === 'imsg-abrir' && d.imsg) {
        const [t, id] = String(d.imsg).split(':');
        pedidoAbrir = { tipo: t === 'grupo' ? 'grupo' : 'dm', id, perfil: d.perfil };
        cumprirPedido();
      } else if (d.tipo === 'imsg-reinscrever') {
        PUSH.estado = 'desligado'; renderLado();
      }
    });
    const prontoPush = prepararPush().then(() => { if (WM.isOpen('imessage')) renderLado(); });

    /* ---------------------------------------------------------------- integração */
    let contaDe = undefined;
    window.addEventListener('duodecima:conta', () => {
      const quem = uid() && membro() ? uid() : null;
      if (quem !== contaDe) {
        contaDe = quem;
        limparBusca();
        Object.assign(M, { carregado: false, perfis: [], livres: [], conversas: [], grupos: [], fixadas: [], silenciadas: [], msgsFixadas: [], conversa: null, tipo: 'dm', msgs: [], tela: 'lista', modo: 'perfil', menu: false, menuMais: false, grupoDet: null });
        M.adm = { conversas: [], grupos: [], conversa: null, tipo: 'dm', msgs: [], mais: false };
        body.innerHTML = '';
        atualizarSelo();
        ligarCanal();
        if (quem) {
          Promise.resolve(recarregarTudo()).catch(() => {}).finally(cumprirPedido);
          if (PUSH.estado === 'ligado' && PUSH.sub) registrarInscricao(PUSH.sub).catch(() => {});
        }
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
    // aoReceberChamado: o que o tempo real chama ao receber uma mensagem (só treme se for um chamado de verdade numa conversa minha).
    P.imessage = { avisos: { estado: () => PUSH.estado, endpoint: () => PUSH.sub?.endpoint || null, alternar: alternarNotificacoes, pronto: prontoPush },
      estado: M, recarregar: recarregarTudo, aoReceberChamado: talvezTremer };
  }

  if (window.PRINCIPIA && window.PRINCIPIA.api) start();
  else window.addEventListener('principia:ready', start, { once: true });
})();
