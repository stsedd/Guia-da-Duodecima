// Roteiro completo da Acta com o banco de mentira (acta-falsa.js). Resultado em window.__RES.
window.__RES = null;
(async () => {
  const sl = ms => new Promise(r => setTimeout(r, ms)); const log = []; const ok = (n, c) => log.push((c ? 'OK  ' : 'FALHA ') + n);
  const imagem = async (w, h, cor) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = cor; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(w / 3, h / 3, w / 3, h / 3); return new File([await new Promise(r => c.toBlob(r, 'image/png'))], 't.png', { type: 'image/png' }); };
  window.__proxArquivo = null; const clk = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () { if (this.type === 'file' && window.__proxArquivo) { const dt = new DataTransfer(); dt.items.add(window.__proxArquivo); this.files = dt.files; window.__proxArquivo = null; setTimeout(() => this.dispatchEvent(new Event('change', { bubbles: true })), 10); return; } return clk.call(this); };
  const usarEnq = async (nome) => { let i = 0; for (; i < 60 && !document.querySelector('.enq'); i++) await sl(100); const abriu = !!document.querySelector('.enq'); for (i = 0; i < 60 && !document.querySelector('.enq [data-enq="usar"]:not(:disabled)'); i++) await sl(100); const pronto = !!document.querySelector('.enq [data-enq="usar"]:not(:disabled)'); document.querySelector('.enq [data-enq="usar"]')?.click(); for (i = 0; i < 60 && document.querySelector('.enq'); i++) await sl(100); log.push(`  (${nome}: enquadrador abriu=${abriu} pronto=${pronto} fechou=${!document.querySelector('.enq')})`); };
  const X_PERFIL = () => window.PRINCIPIA.acta.estado.perfil;
  try {
    await window.PRINCIPIA.api.openUtil('acta', null); await sl(1200);
    const b = document.getElementById('actaBody'); const $ = s => b.querySelector(s);
    const clicar = async (s, ms = 500) => { const e = typeof s === 'string' ? $(s) : s; if (!e) { log.push('SEM ELEMENTO ' + s); return false; } e.click(); await sl(ms); return true; };
    await clicar('[data-a="meus"]'); await clicar('[data-a="novo"]');
    const f = $('form[data-form="perfil"]'); f.arroba.value = 'cs.augustus'; f.nome.value = 'Cássius'; f.bio.value = 'Pretor da Duodécima';
    ok('@ com ponto passa no formulário', f.arroba.checkValidity());
    f.arroba.value = '.cs'; ok('@ começando com ponto recusado', !f.arroba.checkValidity()); f.arroba.value = 'cs.augustus';
    f.requestSubmit(); await sl(900);
    ok('perfil criado, edição aberta', !!$('form[data-form="perfil"]') && __ACTA.perfis.some(p => p.arroba === 'cs.augustus'));
    // campo da edição sobrevive a redesenho
    const bio = $('textarea[name="bio"]'); bio.focus(); bio.value = 'bio digitada agora'; bio.dispatchEvent(new Event('input', { bubbles: true }));
    window.dispatchEvent(new CustomEvent('duodecima:conta')); window.PRINCIPIA.hooks.acta.open(); await sl(600);
    ok('bio digitada sobrevive ao redesenho', $('textarea[name="bio"]')?.value === 'bio digitada agora');
    window.__proxArquivo = await imagem(900, 700, '#836'); await clicar('.ac-edit-av', 400); await usarEnq('foto'); await sl(500);
    ok('foto de perfil enviada', __ACTA.chamadas.some(c => c.startsWith('upload:avatar')));
    ok('bio continua depois da foto', $('textarea[name="bio"]')?.value === 'bio digitada agora');
    window.__proxArquivo = await imagem(1600, 600, '#358'); await clicar('.ac-edit-capa-btn', 400); await usarEnq('capa'); await sl(500);
    ok('capa enviada', __ACTA.chamadas.some(c => c.startsWith('upload:capa')));
    await clicar('[data-a="voltar"]'); if ($('[data-a="voltar"]')) await clicar('[data-a="voltar"]');
    await clicar('[data-a="trocar"]', 300);
    await clicar([...b.querySelectorAll('.ac-pop--trocar [data-a="usar"]')].find(x => x.textContent.includes('cs.augustus')), 900);
    ok('usando @cs.augustus', $('.ac-eu')?.textContent.includes('cs.augustus'));
    const ta = $('[data-compor-texto="rascunho"]'); ta.value = 'Bom dia, Roma. Falei com @Misterio e com @cs.augustus. #jogos'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    await clicar('.ac-postar', 900);
    ok('post aparece na linha', b.innerText.includes('Bom dia, Roma'));
    ok('caixa de post esvaziou', $('[data-compor-texto="rascunho"]')?.value === '');
    const menc = [...b.querySelectorAll('.ac-mencao')].map(x => x.dataset.arroba); ok('menções: ' + menc.join(','), menc.includes('Misterio') && menc.includes('cs.augustus'));
    const inpF = $('input[data-fotos="rascunho"]'); const dt = new DataTransfer(); dt.items.add(await imagem(1200, 900, '#a52')); inpF.files = dt.files; inpF.dispatchEvent(new Event('change', { bubbles: true })); await sl(900);
    ok('foto no compositor', b.querySelectorAll('.ac-compor-fotos figure').length === 1);
    await clicar('.ac-postar', 1200); ok('post com foto publicado', __ACTA.posts.some(p => p.fotos.length));
    ok('compositor sem foto depois de postar', b.querySelectorAll('.ac-compor-fotos figure').length === 0);
    await sl(500); ok('foto do post carregou', [...b.querySelectorAll('.ac-foto img')].some(i => i.src.startsWith('blob:')));
    const pid = __ACTA.posts[0].id;
    await clicar(`[data-a="curtir"][data-id="${pid}"]`, 600); ok('curtir', __ACTA.curt.size === 1 && $(`[data-a="curtir"][data-id="${pid}"]`)?.classList.contains('is-on'));
    await clicar(`[data-a="repostar"][data-id="${pid}"]`, 600); ok('repostar', __ACTA.rep.size === 1);
    await clicar($(`.ac-post[data-post="${pid}"] .ac-texto`), 800); ok('fio aberto', !!$('[data-compor="resposta"]'));
    const tr = $('[data-compor-texto="resposta"]'); tr.value = 'Respondendo a mim mesmo'; tr.dispatchEvent(new Event('input', { bubbles: true })); await clicar('[data-compor="resposta"] .ac-postar', 900);
    ok('resposta no fio', b.innerText.includes('Respondendo a mim mesmo'));
    ok('caixa de resposta esvaziou', $('[data-compor-texto="resposta"]')?.value === '');
    await clicar([...b.querySelectorAll('.ac-mencao')].find(x => x.dataset.arroba === 'Misterio') || '[data-x]', 900);
    if (!$('.ac-perfil-nome')) { await clicar('[data-a="voltar"]', 600); await clicar([...b.querySelectorAll('.ac-mencao')].find(x => x.dataset.arroba === 'Misterio'), 900); }
    ok('perfil do @Misterio abriu', $('.ac-perfil-nome')?.textContent.includes('Mistério'));
    await clicar('[data-a="seguir"]', 700); ok('seguir', __ACTA.seg.size === 1);
    while ($('[data-a="voltar"]')) await clicar('[data-a="voltar"]', 500);
    await clicar('[data-a="busca"]', 400); const bu = $('[data-busca]'); bu.value = 'cs.'; bu.dispatchEvent(new Event('input', { bubbles: true })); await sl(900);
    ok('busca acha @cs.augustus', b.innerText.includes('@cs.augustus')); await clicar('[data-a="voltar"]', 500);
    await clicar('[data-a="notif"]', 700); ok('notificações abrem', !!$('.ac-notifs') || b.innerText.includes('notifica')); await clicar('[data-a="voltar"]', 500);
    await clicar('[data-a="trocar"]', 300); await clicar('.ac-pop-eu', 900);
    ok('meu perfil abriu', !!$('.ac-perfil-segredo'));
    ok('minha linha do tempo no perfil', b.innerText.includes('Bom dia, Roma'));
    ok('meu perfil não tem edição pela foto', !$('.ac-perfil-av') && !$('.ac-capa .ac-edit-capa-btn') && !!$('[data-a="editar"]'));
    await clicar('[data-a="editar"]', 600);
    await clicar('.ac-edit-av', 300); await clicar('[data-a="tirar-midia"]', 700); ok('tirar foto', !__ACTA.perfis.find(p => p.arroba === 'cs.augustus').avatar);
    await clicar('.ac-edit-capa-btn', 300); await clicar('[data-a="tirar-midia"]', 700); ok('tirar capa', !__ACTA.perfis.find(p => p.arroba === 'cs.augustus').capa);
    while ($('[data-a="voltar"]')) await clicar('[data-a="voltar"]', 500);
    // seguir a Principia com o perfil pessoal (a Principia também é "minha", como Dono)
    await clicar('[data-a="busca"]', 400); const bu2 = $('[data-busca]'); bu2.value = 'principia'; bu2.dispatchEvent(new Event('input', { bubbles: true })); await sl(900);
    await clicar([...b.querySelectorAll('.ac-resultado')].find(x => x.textContent.includes('@principia')), 900);
    ok('perfil da Principia mostra Seguir, não Editar', !!$('[data-a="seguir"]') && !$('.ac-perfil-botoes [data-a="editar"]'));
    await clicar('[data-a="seguir"]', 700); ok('seguir a Principia', __ACTA.seg.has(X_PERFIL() + ':po'));
    while ($('[data-a="voltar"]')) await clicar('[data-a="voltar"]', 500);
    await clicar(`[data-a="menu-post"][data-id="${pid}"]`, 300); await clicar('[data-a="apagar"]', 500);
    document.querySelector('.enq [type="submit"], .enq .ac-btn-perigo')?.click(); await sl(800);
    ok('apagar post', __ACTA.posts.find(p => p.id === pid).apagado);
    // Curtir lá embaixo não pode pular para o topo
    for (let i = 0; i < 14; i++) await window.PRINCIPIA.online.estado.sb.rpc('acta_postar', { como: X_PERFIL(), texto: 'Post de enchimento número ' + i });
    await clicar('[data-a="aba"][data-v="seguindo"]', 600); await clicar('[data-a="aba"][data-v="todos"]', 900);
    const rolo = $('.ac-rolo'); rolo.scrollTop = rolo.scrollHeight; await sl(300); const antes = rolo.scrollTop;
    const posts = [...b.querySelectorAll('[data-a="curtir"]')]; const ultimo = posts[posts.length - 1];
    ultimo.click(); await sl(900);
    ok(`curtir lá embaixo mantém a rolagem (antes ${Math.round(antes)}, depois ${Math.round($('.ac-rolo').scrollTop)})`, antes > 200 && Math.abs($('.ac-rolo').scrollTop - antes) < 5);
    // caixa de post sem contorno quadrado
    const caixa = $('[data-compor-texto="rascunho"]'); caixa.focus(); const cs = getComputedStyle(caixa);
    ok(`caixa de post sem contorno (${cs.outlineStyle}, raio ${cs.borderRadius})`, cs.outlineStyle === 'none' && cs.borderRadius === '14px');
    // Esc com o enquadrador aberto não fecha a Acta
    window.__proxArquivo = await imagem(600, 600, '#333'); await clicar('[data-a="trocar"]', 300); await clicar('.ac-pop-item[data-a="editar"]', 700); await clicar('.ac-edit-av', 400);
    for (let i = 0; i < 30 && !document.querySelector('.enq'); i++) await sl(100);
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sl(500);
    ok('Esc fecha só o enquadrador', !document.querySelector('.enq') && window.PRINCIPIA.api.WM.isOpen('acta'));
  } catch (e) { log.push('ERRO NO ROTEIRO: ' + e.message); }
  window.__RES = { log, erros: __ACTA.erros.slice() };
})();
