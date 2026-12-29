/* Retrato na Tabula Famae (30/12/2026): a ficha do próprio jogador publica uma miniatura, o retrato, a capa
   e o nível, já reduzidos. Só quando mudam. Só membros veem; dá para esconder no cartão da Tabula. */
(() => {
  'use strict';
  function iniciar() {
    const FG = window.FichaGuia, P = window.PRINCIPIA;
    if (!FG || FG.vitrine) return;
    const O = () => P?.online;
    const uid = () => O()?.estado?.session?.user?.id || null;
    const chaveDe = pid => 'guia_vitrine_' + pid;
    const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };
    const gravar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
    const n = (v, d) => Number.isFinite(Number(v)) ? Number(v) : d;
    const impressao = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + '.' + t.length; };
    let parado = false;
    const timers = new Map();

    const abrirImagem = url => new Promise(res => {
      const u = String(url || '');
      if (!/^(data:image\/|https:\/\/)/.test(u)) return res(null);
      const img = new Image();
      if (u.startsWith('https://')) img.crossOrigin = 'anonymous';
      img.onload = () => res(img); img.onerror = () => res(null);
      img.src = u;
    });
    // Recorta preenchendo w×h, com o mesmo enquadramento da ficha (posição em % e zoom).
    function recortar(img, w, h, teto, px = 50, py = 38, zoom = 1) {
      for (const [e, q] of [[1, .84], [1, .7], [.8, .62], [.6, .55]]) {
        const cv = document.createElement('canvas');
        cv.width = Math.round(w * e); cv.height = Math.round(h * e);
        const s = Math.max(cv.width / img.naturalWidth, cv.height / img.naturalHeight) * zoom;
        const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        const cx = cv.getContext('2d');
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(img, (cv.width - dw) * px / 100, (cv.height - dh) * py / 100, dw, dh);
        let d = cv.toDataURL('image/webp', q);
        if (!d.startsWith('data:image/webp')) d = cv.toDataURL('image/jpeg', q);   // navegadores sem webp no canvas
        if (d.length <= teto) return d;
      }
      return null;
    }
    /* Retratos e capas das fichas já salvas na conta (30/12/2026): sem precisar abrir a ficha. O jogador
       preenche os dele; o Dono, ao abrir a Tabula, os de todos. Uma ficha por vez, em segundo plano. */
    async function daConta(url) {
      if (!url) return { img: null, tirar: true };
      if (!url.startsWith('duo-img:')) return { img: await abrirImagem(url) };
      const { data, error } = await O().estado.sb.storage.from('fichas').download(url.slice(8));
      if (error) {
        if (/not.?found|não encontrad/i.test(String(error.message || ''))) return { img: null, tirar: true };
        throw error;   // conexão ou sessão: tenta de novo na próxima vez
      }
      const u = URL.createObjectURL(data);
      const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = u; });
      return { img, solta: () => URL.revokeObjectURL(u) };
    }
    let correndo = null, pedirTodos = false;
    function preencher(todos) {
      if (todos) pedirTodos = true;
      if (correndo) return correndo;
      correndo = (async () => {
        do {
          const tudo = pedirTodos, dono = uid();
          pedirTodos = false;
          if (!dono || !O()?.estado?.conta?.membro) return;
          const sb = O().estado.sb;
          const { data, error } = await sb.rpc('tabula_pendentes', { so_meus: !tudo });
          if (error) return;
          let falhas = 0;
          for (const p of data || []) {
            if (uid() !== dono || falhas > 3) return;
            try {
              const [r, c] = [await daConta(p.retrato), await daConta(p.capa)];
              // '' tira a imagem; nulo (não deu para ler) mantém a que houver.
              const mini = r.img ? recortar(r.img, 112, 112, 16000) : r.tirar ? '' : null;
              const foto = r.img ? recortar(r.img, 420, 525, 160000) : r.tirar ? '' : null;
              const capa = c.img ? recortar(c.img, 960, 360, 160000, n(p.x, 50), n(p.y, 50), Math.max(1, Math.min(3, n(p.zoom, 100) / 100))) : c.tirar ? '' : null;
              r.solta?.(); c.solta?.();
              const { data: ok, error: e } = await sb.rpc('tabula_vitrine_preencher', { personagem: p.id, marca: p.marca, mini, foto, capa });
              if (e) throw e;
              if (ok) O().tabulaMudou?.(p.id, mini);
            } catch (e) { falhas++; console.warn('[Tabula] retrato', p.id, e?.message || e); }
          }
        } while (pedirTodos);
      })().catch(e => console.warn('[Tabula] retratos', e?.message || e)).finally(() => { correndo = null; });
      return correndo;
    }
    async function publicar(rec, M) {

      const pid = rec?.nuvem?.pid;
      if (parado || !pid || rec.nuvem.dono !== uid() || !uid() || !O()?.estado?.conta?.membro) return;
      const st = M.state, h = st.history || {};
      const chave = [uid(), st.level, impressao(String(h.portraitUrl || '')), impressao(String(h.bannerUrl || '')), h.bannerPositionX, h.bannerPositionY, h.bannerScale].join('|');
      if (ler(chaveDe(pid)) === chave) return;
      const [ret, cap] = await Promise.all([abrirImagem(h.portraitUrl), abrirImagem(h.bannerUrl)]);
      let args;
      // Imagem que existe mas não pôde ser lida (link externo sem permissão): nulo, mantém a anterior.
      try {
        args = {
          personagem: pid, nivel: Number(st.level) || null,
          mini: ret ? recortar(ret, 112, 112, 16000) : h.portraitUrl ? null : '',
          foto: ret ? recortar(ret, 420, 525, 160000) : h.portraitUrl ? null : '',
          capa: cap ? recortar(cap, 960, 360, 160000, n(h.bannerPositionX, 50), n(h.bannerPositionY, 50), Math.max(1, Math.min(3, n(h.bannerScale, 100) / 100))) : h.bannerUrl ? null : ''
        };
      } catch { args = { personagem: pid, nivel: Number(st.level) || null }; }
      const { error } = await O().estado.sb.rpc('tabula_vitrine_publicar', args);
      if (error) { if (/PGRST202|does not exist|not find/i.test(`${error.code} ${error.message}`)) parado = true; console.warn('[Ficha] retrato da Tabula', error.message); return; }
      gravar(chaveDe(pid), chave);
      O().tabulaMudou?.(pid);
    }
    function agendar(rec, M, espera) {
      const pid = rec?.nuvem?.pid;
      if (!pid || rec.temporaria || !M?.state?.isCreated || M.state.laboratorio) return;
      clearTimeout(timers.get(pid));
      timers.set(pid, setTimeout(() => { timers.delete(pid); publicar(rec, M).catch(e => console.warn('[Ficha] retrato da Tabula', e)); }, espera));
    }
    // Conta que entrou (ou sincronizou) depois de a ficha abrir.
    window.addEventListener('duodecima:conta', () => FG.cadaJanela?.(() => { if (FG.S.rec && FG.S.M) agendar(FG.S.rec, FG.S.M, 6000); }));
    let contaT = 0;
    window.addEventListener('duodecima:conta', () => { clearTimeout(contaT); contaT = setTimeout(() => preencher(false), 15000); });
    FG.vitrine = {
      preencher,
      aoAbrir: (rec, M) => agendar(rec, M, 6000),
      aoSalvar: (rec, M) => agendar(rec, M, 4000),
      // Depois de "mostrar de novo": publica a ficha que estiver aberta.
      esquecer(pid) { gravar(chaveDe(pid), null); FG.cadaJanela?.(() => { if (FG.S.rec?.nuvem?.pid === pid && FG.S.M) agendar(FG.S.rec, FG.S.M, 0); }); return preencher(false); }
    };
  }
  if (window.FichaGuia) iniciar();
  window.addEventListener('fichaguia:pronta', iniciar);
  window.addEventListener('principia:ready', iniciar);
})();
