/* GUIA DA DUODÉCIMA · Ficha · Cartão do personagem para compartilhar
   Uma imagem 1200×675 (formato bom para o Discord) desenhada na hora com a capa, o retrato e os dados
   que o jogador escolher mostrar. Fica só no aparelho até ele baixar ou copiar: nada vai para a conta. */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia;
    if (!FG) return;
    const { esc, ICO } = FG;
    const S = FG.S;
    const acoes = FG.acoes;
    const toast = m => window.PRINCIPIA.api.toast(m);
    const W = 1200, H = 675;
    const PADRAO = { fama: true, cargo: true, nivel: true, jogador: false, frase: '' };
    const opcoes = s => ({ ...PADRAO, ...(s.appearance?.cartao || {}) });

    function dados(M) {
      const s = M.state, g = M.god(), sub = M.secondaryGod();
      const tipo = s.lineage?.type || 'normal';
      const linhagem = M.isMortal() ? 'Mortal da Névoa'
        : tipo === 'direct' && sub ? `Legado direto de ${g.name} e ${sub.name}`
        : tipo === 'compound' && sub ? `Legado composto de ${g.name} e ${sub.name}`
        : `Prole de ${g?.name || '—'}`;
      const rank = (S.D.roma?.legionRanks || []).find(r => r.id === s.roma?.legionRank);
      // As carreiras não se acumulam: quem tem patente na Ars Magna mostra essa.
      const ars = (S.D.roma?.arsRanks || []).find(r => r.id && r.id === s.roma?.arsRank);
      const cargo = (rank?.id === 'outro' || s.roma?.religioRank === 'outro') ? String(s.roma?.customRank || '').trim() : ars ? ars.name : rank?.id ? rank.name : '';
      const banda = M.fameBand();
      return {
        nome: s.name || 'Personagem', linhagem, coorte: s.roma?.cohort || '', cargo,
        nivel: s.level, fama: M.fameTotal(), titulo: s.roma?.rebentoApproved ? 'Rebento de Roma' : banda?.name || '',
        jogador: s.player || '', retrato: s.history?.portraitUrl || '', capa: s.history?.bannerUrl || '',
        capaX: Number(s.history?.bannerPositionX ?? 50), capaY: Number(s.history?.bannerPositionY ?? 50),
        arte: FG.arteDe(s.godId), iniciais: M.initials(s.name || '?')
      };
    }
    const carregar = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => res(null); i.src = FG.src(src); });
    function cobrir(ctx, img, x, y, w, h, px = 50, py = 50) {
      const r = Math.max(w / img.width, h / img.height), iw = img.width * r, ih = img.height * r;
      ctx.drawImage(img, x + (w - iw) * px / 100, y + (h - ih) * py / 100, iw, ih);
    }
    function pilula(ctx, x, y, texto, cor, fundo) {
      ctx.font = '700 26px Inter, sans-serif';
      const w = ctx.measureText(texto).width + 36;
      ctx.fillStyle = fundo;
      ctx.beginPath(); ctx.roundRect(x, y, w, 46, 23); ctx.fill();
      ctx.fillStyle = cor;
      ctx.fillText(texto, x + 18, y + 32);
      return w;
    }
    function quebrar(ctx, texto, max, linhas) {
      const palavras = texto.split(/\s+/), out = [];
      let atual = '';
      for (const p of palavras) {
        const t = atual ? atual + ' ' + p : p;
        if (ctx.measureText(t).width > max && atual) { out.push(atual); atual = p; if (out.length === linhas) break; } else atual = t;
      }
      if (out.length < linhas && atual) out.push(atual);
      if (out.length === linhas && palavras.join(' ').length > out.join(' ').length) out[linhas - 1] = out[linhas - 1].replace(/\s*\S*$/, '') + '…';
      return out;
    }
    async function desenhar(canvas) {
      const M = S.M;
      if (!canvas || !M) return;
      const d = dados(M), o = opcoes(M.state);
      const acento = getComputedStyle(canvas.closest('.os-ficha') || document.body).getPropertyValue('--fg-accent').trim() || '#d3101f';
      await Promise.all(['400 100px Anton', '700 30px Inter', '600 30px Inter', 'italic 400 30px Cinzel', '700 30px Cinzel'].map(f => document.fonts?.load?.(f).catch(() => null)));
      const [capa, retrato] = await Promise.all([carregar(d.capa || d.arte), carregar(d.retrato)]);
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0b0809';
      ctx.fillRect(0, 0, W, H);
      if (capa) {
        ctx.save();
        if (!d.capa) ctx.filter = 'grayscale(1) contrast(1.1) brightness(1.05)';
        cobrir(ctx, capa, 0, 0, W, H, d.capa ? d.capaX : 50, d.capa ? d.capaY : 30);
        ctx.restore();
      }
      // Véu escuro à esquerda (leitura) e a cor de destaque da ficha na borda.
      let gr = ctx.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, 'rgba(10,6,7,.9)'); gr.addColorStop(.5, 'rgba(10,6,7,.72)'); gr.addColorStop(1, 'rgba(10,6,7,.25)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      gr = ctx.createLinearGradient(0, H, 0, H * .55);
      gr.addColorStop(0, 'rgba(10,6,7,.85)'); gr.addColorStop(1, 'rgba(10,6,7,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = acento; ctx.fillRect(0, 0, 14, H);

      // Retrato redondo com anel e o selo do nível.
      const cx = 250, cy = 318, r = 168;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 40;
      ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.fillStyle = acento; ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#1b1315'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      if (retrato) cobrir(ctx, retrato, cx - r, cy - r, r * 2, r * 2);
      else { ctx.fillStyle = '#f1ebe3'; ctx.font = '400 150px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(d.iniciais, cx, cy + 6); }
      ctx.restore();
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      if (o.nivel) {
        const bx = cx + r * .72, by = cy + r * .72;
        ctx.beginPath(); ctx.arc(bx, by, 46, 0, Math.PI * 2); ctx.fillStyle = '#0d090a'; ctx.fill();
        ctx.lineWidth = 5; ctx.strokeStyle = '#d9b45a'; ctx.stroke();
        ctx.fillStyle = '#d9b45a'; ctx.font = '400 46px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(d.nivel), bx, by + 2);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      }

      // Texto à direita.
      const x = 490, larg = W - x - 60;
      ctx.fillStyle = '#d9b45a';
      ctx.font = '700 20px Inter, sans-serif';
      ctx.letterSpacing = '6px';
      ctx.fillText('LEGIO XII FULMINATA', x, 150);
      ctx.fillStyle = acento;
      ctx.font = '800 22px Inter, sans-serif';
      ctx.letterSpacing = '3px';
      ctx.fillText(d.linhagem.toUpperCase(), x, 190, larg);
      ctx.letterSpacing = '0px';
      // Nome grande, encolhendo até caber (no máximo duas linhas).
      ctx.fillStyle = '#f6efe6';
      let tam = 110, linhasNome;
      for (;;) {
        ctx.font = `400 ${tam}px Anton, Impact, sans-serif`;
        linhasNome = quebrar(ctx, d.nome.toUpperCase(), larg, 2);
        if ((linhasNome.length === 1 && ctx.measureText(linhasNome[0]).width <= larg) || tam <= 64) break;
        tam -= 6;
      }
      let y = 190 + tam * .98;
      for (const l of linhasNome) { ctx.fillText(l, x, y, larg); y += tam * .96; }
      y -= tam * .96;
      // Coorte e cargo.
      const linha = [o.cargo ? d.cargo : '', o.cargo ? d.coorte : ''].filter(Boolean).join(' · ');
      if (linha) { ctx.fillStyle = '#d8cdc6'; ctx.font = '600 28px Inter, sans-serif'; y += 52; ctx.fillText(linha, x, y, larg); }
      // Pílulas: título e fama, nível, jogador.
      y += 34;
      let px = x;
      if (o.fama && (d.fama || (d.titulo && !/^sem/i.test(d.titulo)))) px += pilula(ctx, px, y, `${d.titulo && !/^sem/i.test(d.titulo) ? d.titulo + ' · ' : ''}${d.fama >= 0 ? '+' : '−'}${Math.abs(d.fama)} fama`, '#1a1205', '#d9b45a') + 12;
      if (o.nivel) px += pilula(ctx, px, y, `Nível ${d.nivel}`, '#f1ebe3', 'rgba(255,255,255,.12)') + 12;
      if (o.jogador && d.jogador) pilula(ctx, px, y, d.jogador, '#f1ebe3', 'rgba(255,255,255,.12)');
      // Frase.
      if (o.frase) {
        ctx.fillStyle = '#efe6de';
        ctx.font = 'italic 400 30px Cinzel, Georgia, serif';
        let fy = y + 104;
        for (const l of quebrar(ctx, `“${o.frase}”`, larg, 2)) { ctx.fillText(l, x, fy, larg); fy += 40; }
      }
      // Rodapé.
      ctx.fillStyle = 'rgba(241,235,227,.55)';
      ctx.font = '700 18px Inter, sans-serif';
      ctx.letterSpacing = '4px';
      ctx.fillText('GUIA DA DUODÉCIMA', x, H - 46);
      ctx.letterSpacing = '0px';
    }
    const nomeArquivo = () => `cartao-${String(S.M?.state?.name || 'personagem').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'personagem'}.png`;
    const tela = () => (FG.camada ? FG.camada().querySelector('.fg-cartao') : document.querySelector('.os-ficha .fg-layer .fg-cartao'));
    const blob = () => new Promise(res => tela()?.toBlob(res, 'image/png'));

    FG.gavetas.cartao = c => {
      const o = opcoes(c.s);
      setTimeout(() => desenhar(tela()), 0);
      const marca = (k, rotulo) => `<label class="fg-check"><input type="checkbox" data-a="cartao-op" data-k="${k}"${o[k] ? ' checked' : ''}> ${rotulo}</label>`;
      return `<div class="fg-drawer-body">
        <div class="fg-sec-head"><div style="display:flex;flex-direction:column;gap:6px"><span class="fg-kicker">Compartilhar</span><h3 style="margin:0">Cartão do personagem</h3></div><button class="fg-btn fg-btn--sm fg-btn--icon" type="button" data-a="fechar-gaveta" aria-label="Fechar">${ICO.close}</button></div>
        <canvas class="fg-cartao" width="${W}" height="${H}" role="img" aria-label="Prévia do cartão de ${esc(c.s.name || 'personagem')}"></canvas>
        <div class="fg-form">
          ${marca('fama', 'Título e fama')}${marca('cargo', 'Cargo e coorte')}${marca('nivel', 'Nível')}${marca('jogador', 'Nome do jogador')}
          <label class="fg-field fg-wide"><span>Frase (opcional)</span><input data-a="cartao-frase" data-vivo maxlength="120" value="${esc(o.frase)}" placeholder="Ex.: Veni, vidi, vici." autocomplete="off"></label>
        </div>
        <div class="fg-actions"><button class="fg-btn fg-btn--pri" type="button" data-a="cartao-baixar">Baixar imagem</button><button class="fg-btn" type="button" data-a="cartao-copiar">Copiar imagem</button></div>
        <p class="fg-muted" style="font-size:12.5px;margin:0">A imagem é montada aqui, com a capa e o retrato da ficha. Para mudar a capa ou o retrato, use “Capa e retrato” no topo da ficha.</p>
        ${blocoLink(c)}
      </div>`;
    };

    /* ---------- Link público (cartao.html?c=<código>) ----------
       Só a imagem e o nome vão para a conta, e só quando o jogador publica. "Tirar o link" apaga os dois. */
    const pidDe = () => S.rec?.nuvem?.pid || null;
    const linkDe = codigo => new URL('cartao.html?c=' + codigo, location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '')).href;
    function blocoLink() {
      const pid = pidDe(), conta = FG.nuvem?.cliente?.();
      const head = '<div class="fg-sec-head" style="margin-top:6px"><b class="fg-label">Link público</b></div>';
      if (!conta || !pid) return `${head}<p class="fg-note">Para ganhar um link que qualquer pessoa abre, salve esta ficha na sua conta (selo “Salvar na conta”, no topo).</p>`;
      const L = S.cartaoLink?.pid === pid ? S.cartaoLink : null;
      if (!L) { carregarLink(pid); return `${head}<p class="fg-empty-line">Conferindo o link…</p>`; }
      if (!L.codigo) return `${head}<p class="fg-muted" style="font-size:12.5px;margin:0">Publica esta imagem num endereço próprio, para mandar no Discord ou onde quiser. Quem tiver o link vê só o cartão; a ficha continua privada.</p>
        <div class="fg-actions"><button class="fg-btn fg-btn--pri" type="button" data-a="cartao-publicar">Criar link do cartão</button></div>`;
      const url = linkDe(L.codigo);
      return `${head}<div class="fg-cartao-link"><input class="fg-in" readonly value="${esc(url)}" aria-label="Link do cartão" onfocus="this.select()"><button class="fg-btn" type="button" data-a="cartao-link-copiar">Copiar link</button></div>
        <div class="fg-actions"><button class="fg-btn" type="button" data-a="cartao-publicar">Atualizar a imagem do link</button><a class="fg-btn fg-btn--ghost" href="${esc(url)}" target="_blank" rel="noopener">Abrir</a><button class="fg-btn fg-btn--ghost fg-btn--danger" type="button" data-a="cartao-tirar">Tirar o link</button></div>
        <p class="fg-muted" style="font-size:12px;margin:0">O link mostra a última imagem publicada${L.em ? ` (${new Date(L.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})` : ''}. Mudou algo na ficha? Toque em “Atualizar a imagem do link”.</p>`;
    }
    async function carregarLink(pid) {
      if (S.cartaoLinkCarregando === pid) return;
      S.cartaoLinkCarregando = pid;
      try {
        const { data, error } = await FG.nuvem.cliente().sb.rpc('cartao_meu', { personagem: pid });
        if (error) throw error;
        const r = Array.isArray(data) ? data[0] : data;
        S.cartaoLink = { pid, codigo: r?.codigo || null, versao: r?.versao || 0, em: r?.atualizado_em || null };
      } catch (e) { S.cartaoLink = { pid, codigo: null, erro: true }; console.warn('[Cartão]', e); }
      S.cartaoLinkCarregando = null;
      if (S.drawer?.tipo === 'cartao') FG.renderCamada();
    }
    const msgErro = e => window.PRINCIPIA.online?.msgErro?.(e) || String(e?.message || e);
    acoes['cartao-publicar'] = async el => {
      const pid = pidDe(), c = FG.nuvem?.cliente?.();
      if (!pid || !c) return;
      el.disabled = true;
      try {
        await desenhar(tela());
        const img = await blob();
        if (!img) throw new Error('Não consegui gerar a imagem.');
        const { data, error } = await c.sb.rpc('cartao_publicar', { personagem: pid, nome: S.M.state.name || 'Personagem' });
        if (error) throw error;
        const r = Array.isArray(data) ? data[0] : data;
        const up = await c.sb.storage.from('cartoes').upload(r.codigo + '.png', img, { contentType: 'image/png', upsert: true, cacheControl: '60' });
        if (up.error) throw up.error;
        S.cartaoLink = { pid, codigo: r.codigo, versao: r.versao, em: new Date().toISOString() };
        toast(r.versao > 1 ? 'Imagem do link atualizada.' : 'Link do cartão criado.');
        FG.renderCamada();
      } catch (e) { toast(msgErro(e)); el.disabled = false; }
    };
    acoes['cartao-link-copiar'] = async () => {
      const L = S.cartaoLink;
      if (!L?.codigo) return;
      try { await navigator.clipboard.writeText(linkDe(L.codigo)); toast('Link copiado.'); } catch { window.prompt('Copie o link do cartão:', linkDe(L.codigo)); }
    };
    acoes['cartao-tirar'] = async () => {
      const pid = pidDe(), c = FG.nuvem?.cliente?.(), L = S.cartaoLink;
      if (!pid || !c || !L?.codigo) return;
      if (!(await FG.confirmar('Tirar o link do cartão?', 'O endereço para de funcionar para todo mundo e a imagem publicada é apagada. Dá para criar outro depois (com outro endereço).', 'Tirar o link', true))) return;
      try {
        await c.sb.storage.from('cartoes').remove([L.codigo + '.png']);
        const { error } = await c.sb.rpc('cartao_tirar', { personagem: pid });
        if (error) throw error;
        S.cartaoLink = { pid, codigo: null };
        toast('Link tirado.');
        FG.renderCamada();
      } catch (e) { toast(msgErro(e)); }
    };
    const guardar = (k, v) => { const s = S.M.state; s.appearance = { ...(s.appearance || {}), cartao: { ...opcoes(s), [k]: v } }; FG.salvar(); };
    acoes.cartao = () => { S.menu = false; FG.renderAgora?.(); FG.abrirGaveta('cartao'); };
    acoes['cartao-op'] = el => { guardar(el.dataset.k, el.checked); desenhar(tela()); };
    let espera = 0;
    acoes['cartao-frase'] = el => { guardar('frase', el.value.trim()); clearTimeout(espera); espera = setTimeout(() => desenhar(tela()), 180); };
    acoes['cartao-baixar'] = async () => {
      await desenhar(tela());
      const b = await blob();
      if (!b) { toast('Não consegui gerar a imagem.'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = nomeArquivo();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      toast('Cartão baixado.');
    };
    acoes['cartao-copiar'] = async () => {
      await desenhar(tela());
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]);
        toast('Cartão copiado. Cole no Discord com Ctrl+V.');
      } catch { toast('Este navegador não deixa copiar imagens. Use “Baixar imagem”.'); }
    };
  }
  if (window.FichaGuia) iniciar();
  else window.addEventListener('fichaguia:pronta', iniciar, { once: true });
})();
