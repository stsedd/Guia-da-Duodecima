// Banco de mentira da Acta, com estado, para testar todas as telas sem login.
(() => {
  const P = window.PRINCIPIA;
  const agora = () => new Date().toISOString();
  let seq = 100, fotoSeq = 1;
  const D = window.__ACTA = {
    perfis: [
      { id: 'po', arroba: 'principia', nome: 'Principia', oficial: true, bio: 'Conta oficial da Principia.', avatar: null, capa: null, meu: true, dono: 'eu' },
      { id: 'px', arroba: 'Misterio', nome: 'Mistério', oficial: false, bio: 'Ninguém sabe.', avatar: null, capa: null, dono: 'outro' }
    ],
    posts: [], curt: new Set(), rep: new Set(), seg: new Set(), bloq: new Set(), notifs: [], fotos: new Map(), chamadas: [], erros: []
  };
  const perfil = id => D.perfis.find(p => p.id === id || p.arroba.toLowerCase() === String(id).toLowerCase());
  const pj = p => p && ({ id: p.id, arroba: p.arroba, nome: p.nome, avatar: p.avatar, oficial: p.oficial });
  const postJ = (p, como) => ({ id: p.id, autor: pj(perfil(p.autor)), texto: p.texto, fotos: p.fotos.map(f => ({ id: f, largura: 800, altura: 600 })), em: p.em,
    resposta_a: p.resp ? { id: p.resp, arroba: perfil(D.posts.find(x => x.id === p.resp)?.autor)?.arroba } : null, apagado: !!p.apagado,
    n_curtidas: [...D.curt].filter(k => k.endsWith(':' + p.id)).length, n_repostes: [...D.rep].filter(k => k.endsWith(':' + p.id)).length,
    n_respostas: D.posts.filter(x => x.resp === p.id && !x.apagado).length, eu_curti: D.curt.has(como + ':' + p.id), eu_repostei: D.rep.has(como + ':' + p.id),
    meu: perfil(p.autor)?.dono === 'eu', pode_apagar: true });
  const perfilCompleto = (p, como) => ({ ...pj(p), bio: p.bio, capa: p.capa, criado_em: agora(), n_posts: D.posts.filter(x => x.autor === p.id && !x.apagado).length,
    n_seguidores: [...D.seg].filter(k => k.endsWith(':' + p.id)).length, n_seguindo: [...D.seg].filter(k => k.startsWith(p.id + ':')).length,
    eu_sigo: D.seg.has(como + ':' + p.id), me_segue: D.seg.has(p.id + ':' + como), bloqueei: D.bloq.has(como + ':' + p.id), meu: p.dono === 'eu', excluido: !!p.excluido });
  const erro = (m, code = 'P0001') => { const e = { message: m, code }; return { data: null, error: e }; };
  const F = {
    acta_acesso: () => ({ pode: true, modo: 'donos', dono: true, staff: true }),
    acta_meus: () => D.perfis.filter(p => p.dono === 'eu' && !p.excluido).map(p => ({ ...pj(p), bio: p.bio, capa: p.capa, nao_lidas: D.notifs.filter(n => n.para === p.id && !n.lida).length, personagem: null })),
    acta_criar_perfil: a => { if (perfil(a.arroba)) return erro('Este @ já está em uso.', '23505'); const p = { id: 'p' + (++seq), arroba: a.arroba, nome: a.nome, bio: a.bio || '', oficial: false, avatar: null, capa: null, dono: 'eu' }; D.perfis.push(p); return { ...pj(p), bio: p.bio }; },
    acta_editar_perfil: a => { const p = perfil(a.perfil); Object.assign(p, { arroba: a.arroba, nome: a.nome, bio: a.bio }); return { ...pj(p), bio: p.bio }; },
    acta_excluir_perfil: a => { perfil(a.perfil).excluido = true; return null; },
    acta_linha: a => D.posts.filter(p => !p.apagado && !p.resp && (a.aba !== 'seguindo' || D.seg.has(a.como + ':' + p.autor) || p.autor === a.como)).slice().reverse().map(p => ({ tipo: 'post', em: p.em, post: postJ(p, a.como) })),
    acta_novos: () => 0, acta_nao_lidas: () => D.notifs.filter(n => !n.lida).length,
    acta_postar: a => { if ((a.texto || '').length > 280) return erro('O post passou de 280 caracteres.', '22001'); const p = { id: ++seq, autor: a.como, texto: a.texto || '', fotos: a.fotos || [], em: agora(), resp: a.responde || null }; D.posts.push(p); if (p.resp) { const alvo = D.posts.find(x => x.id === p.resp); if (alvo && alvo.autor !== a.como) D.notifs.push({ id: ++seq, para: alvo.autor, tipo: 'resposta', de: a.como, post: p.id, lida: false, em: agora() }); } return postJ(p, a.como); },
    acta_fio: a => { const p = D.posts.find(x => x.id === a.post); return { acima: [], post: postJ(p, a.como), respostas: D.posts.filter(x => x.resp === p.id && !x.apagado).map(x => postJ(x, a.como)) }; },
    acta_apagar: a => { D.posts.find(x => x.id === a.post).apagado = true; return null; },
    acta_curtir: a => { const k = a.como + ':' + a.post; a.ligar ? D.curt.add(k) : D.curt.delete(k); return postJ(D.posts.find(x => x.id === a.post), a.como); },
    acta_repostar: a => { const k = a.como + ':' + a.post; a.ligar ? D.rep.add(k) : D.rep.delete(k); return postJ(D.posts.find(x => x.id === a.post), a.como); },
    acta_perfil: a => { const p = perfil(a.alvo); if (!p) return erro('Perfil não encontrado.', 'P0002'); return perfilCompleto(p, a.como); },
    acta_do_perfil: a => D.posts.filter(p => p.autor === a.perfil && !p.apagado && (a.aba === 'respostas' ? p.resp : a.aba === 'midia' ? p.fotos.length : !p.resp)).slice().reverse().map(p => ({ tipo: 'post', em: p.em, post: postJ(p, a.como) })),
    acta_seguir: a => { const k = a.como + ':' + a.alvo; a.ligar ? D.seg.add(k) : D.seg.delete(k); return perfilCompleto(perfil(a.alvo), a.como); },
    acta_bloquear: a => { const k = a.como + ':' + a.alvo; a.ligar ? D.bloq.add(k) : D.bloq.delete(k); return perfilCompleto(perfil(a.alvo), a.como); },
    acta_denunciar: () => null,
    acta_buscar_perfis: a => D.perfis.filter(p => !p.excluido && (p.arroba + p.nome).toLowerCase().includes(String(a.termo).toLowerCase().replace('@', ''))).map(p => ({ ...pj(p), bio: p.bio })),
    acta_notificacoes_de: a => D.notifs.filter(n => n.para === a.como).map(n => ({ id: n.id, tipo: n.tipo, em: n.em, lida: n.lida, de: pj(perfil(n.de)), post: n.post ? { id: n.post, texto: D.posts.find(x => x.id === n.post)?.texto } : null })),
    acta_marcar_lidas: a => { D.notifs.filter(n => n.para === a.como).forEach(n => n.lida = true); return null; },
    acta_tirar_midia: a => { const p = perfil(a.perfil); if (a.uso === 'capa') p.capa = null; else p.avatar = null; return { tirada: true }; },
    acta_adm_dono: () => ({ jogador: 'outra pessoa', discord: 'alguem#0001' }),
    acta_adm_denuncias: () => [], acta_adm_acesso: a => ({ modo: a.modo }), acta_adm_resolver: () => null
  };
  const canal = { on() { return canal; }, subscribe() { return canal; }, send() {}, unsubscribe() {} };
  const est = P.online.estado;
  est.sb = {
    rpc: async (fn, a) => { D.chamadas.push(fn); await new Promise(r => setTimeout(r, 30)); const f = F[fn]; if (!f) return { data: null, error: null }; const r = f(a || {}); return r && r.error !== undefined && 'data' in r ? r : { data: r ?? null, error: null }; },
    channel: () => canal, removeChannel() {}, removeAllChannels() {},
    storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({}) }) },
    auth: { getSession: async () => ({ data: { session: { access_token: 'x', user: { id: 'u-acta' } } } }) }
  };
  // Função de fotos (envio por XHR e leitura por fetch)
  const URLFN = 'acta-fotos';
  const f0 = window.fetch;
  window.fetch = async (u, o) => {
    if (String(u).includes(URLFN)) { const ids = JSON.parse(o.body).ids; const fotos = {}; for (const id of ids) if (D.fotos.has(id)) fotos[id] = { url: D.fotos.get(id) }; return new Response(JSON.stringify({ fotos, validade: 3600 }), { status: 200 }); }
    return f0(u, o);
  };
  const X0 = window.XMLHttpRequest;
  window.XMLHttpRequest = function () {
    const x = new X0(); let falsa = false; const abrir = x.open.bind(x);
    const fake = { upload: {}, setRequestHeader() {}, open(m, u) { if (String(u).includes(URLFN)) falsa = true; else abrir(m, u); }, send(form) {
      if (!falsa) return x.send(form);
      const foto = form.get('foto'), uso = form.get('uso'), pf = form.get('perfil'); const id = 'f' + (fotoSeq++);
      D.fotos.set(id, URL.createObjectURL(foto)); D.chamadas.push('upload:' + uso + ':' + foto.size);
      if (uso === 'avatar') perfil(pf).avatar = id; if (uso === 'capa') perfil(pf).capa = id;
      setTimeout(() => { fake.status = 200; fake.responseText = JSON.stringify({ foto: { id, largura: 800, altura: 600 } }); fake.onload?.(); }, 60);
    } };
    return new Proxy(fake, { get: (t, k) => (k in t ? t[k] : (typeof x[k] === 'function' ? x[k].bind(x) : x[k])), set: (t, k, v) => { if (k in t || falsa || /^on/.test(k)) t[k] = v; else x[k] = v; return true; } });
  };
  window.addEventListener('error', e => D.erros.push(String(e.message)));
  window.addEventListener('unhandledrejection', e => D.erros.push('promessa: ' + String(e.reason?.message || e.reason)));
  const ce = console.error.bind(console); console.error = (...a) => { D.erros.push('console: ' + a.map(String).join(' ')); ce(...a); };
  est.session = { user: { id: 'u-acta' } }; est.conta = { membro: true, papel: 'dono' }; est.meus = [];
  window.dispatchEvent(new CustomEvent('duodecima:conta'));
})();
