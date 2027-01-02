/* ==========================================================================
   GUIA DA DUODÉCIMA · Gravar e ouvir áudios (02/01/2027), usado pelo iMessage.

   GUIA_AUDIO.gravar({ aoNivel, aoAcabar }) liga o microfone e devolve { parar, cancelar, segundos }.
   Grava em AAC (MP4) quando o aparelho consegue, porque todos tocam; senão, Opus (WebM ou Ogg).
   Até 3 minutos e 3 MB, os mesmos limites do servidor.
   GUIA_AUDIO.tocador toca um áudio por vez; quem desenha a tela acompanha por "aoMudar".
   ========================================================================== */
(() => {
  'use strict';
  const MAX_S = 180, MAX_BYTES = 3 * 1024 * 1024 - 96 * 1024, BARRAS = 36, PASSO = 100;
  const TIPOS = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
  const suporte = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

  function erroMicrofone(e) {
    const n = e?.name || '';
    if (n === 'NotAllowedError' || n === 'SecurityError') return new Error('O microfone está bloqueado para o Guia. Libere nas permissões do site e tente de novo.');
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return new Error('Não encontrei um microfone neste aparelho.');
    if (n === 'NotReadableError' || n === 'AbortError') return new Error('O microfone está sendo usado por outro aplicativo.');
    return new Error('Não consegui ligar o microfone. Tente de novo.');
  }

  // Níveis medidos durante a gravação → BARRAS algarismos de 0 a 9, na proporção do trecho mais alto.
  function onda(niveis) {
    const l = niveis.length ? niveis : [0], topo = Math.max(.04, ...l);
    return Array.from({ length: BARRAS }, (_, i) => {
      const a = Math.floor(i * l.length / BARRAS), b = Math.max(a + 1, Math.floor((i + 1) * l.length / BARRAS));
      return Math.min(9, Math.round(Math.sqrt(Math.max(...l.slice(a, b)) / topo) * 9));
    }).join('');
  }

  async function gravar({ aoNivel, aoAcabar } = {}) {
    if (!suporte()) throw new Error('Este navegador não grava áudio. Atualize o navegador ou use outro.');
    // O medidor nasce junto com o toque: o Safari só o liga dentro do gesto da pessoa.
    const Ctx = window.AudioContext || window.webkitAudioContext;
    let ctx = null;
    try { ctx = Ctx ? new Ctx() : null; } catch {}
    let som;
    try { som = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { ctx?.close().catch(() => {}); throw erroMicrofone(e); }
    const soltar = () => { som.getTracks().forEach(t => t.stop()); ctx?.close().catch(() => {}); ctx = null; };
    let rec;
    try {
      const mimeType = TIPOS.find(t => MediaRecorder.isTypeSupported?.(t));
      rec = new MediaRecorder(som, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 64000 });
    } catch { soltar(); throw new Error('Este navegador não grava áudio. Atualize o navegador ou use outro.'); }

    const partes = [], niveis = [];
    let bytes = 0, inicio = 0, durou = 0, relogio = 0, fim = null;
    let medidor = null, dados = null;
    try { if (ctx) { medidor = ctx.createAnalyser(); medidor.fftSize = 1024; dados = new Uint8Array(medidor.fftSize); ctx.createMediaStreamSource(som).connect(medidor); ctx.resume?.().catch(() => {}); } } catch { medidor = null; }
    const segundos = () => durou || (inicio ? Math.min(MAX_S, (performance.now() - inicio) / 1000) : 0);

    const acabou = new Promise(ok => {
      rec.ondataavailable = e => { if (e.data?.size) { partes.push(e.data); bytes += e.data.size; } };
      rec.onstop = () => {
        durou = segundos();
        clearInterval(relogio); soltar();
        ok(partes.length ? { blob: new Blob(partes, { type: (rec.mimeType || partes[0].type || 'audio/webm').split(';')[0] }), duracao: Math.max(1, Math.round(durou)), segundos: durou, onda: onda(niveis) } : null);
      };
    });
    function parar() {
      if (!fim) { fim = acabou; clearInterval(relogio); if (rec.state !== 'inactive') rec.stop(); aoAcabar?.(fim); }
      return fim;
    }
    rec.onerror = parar;
    som.getAudioTracks()[0].addEventListener('ended', parar);   // ligação, microfone desconectado
    rec.start(1000);
    inicio = performance.now();
    relogio = setInterval(() => {
      let n = 0;
      if (medidor) { medidor.getByteTimeDomainData(dados); let s = 0; for (const v of dados) s += (v - 128) ** 2; n = Math.sqrt(s / dados.length) / 128; }
      niveis.push(n);
      aoNivel?.(segundos(), n);
      if (segundos() >= MAX_S || bytes > MAX_BYTES) parar();
    }, PASSO);
    return { parar, cancelar() { aoAcabar = null; parar(); }, segundos };
  }

  /* ---------------------------------------------------------------- tocador */
  const MUDO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  const VELOCIDADES = [1, 1.5, 2];
  const tocador = (() => {
    const t = { id: null, tocando: false, carregando: false, pos: 0, vel: 1, aoMudar: null };
    let som = null, vez = 0, real = false, quadro = 0;
    const avisar = () => t.aoMudar?.(t);
    function andar() { cancelAnimationFrame(quadro); if (!t.tocando) return; if (real) { t.pos = som.currentTime; avisar(); } quadro = requestAnimationFrame(andar); }
    function criar() {
      som = new Audio();
      som.preload = 'auto';
      som.addEventListener('playing', () => { if (!real) return; t.carregando = false; t.tocando = true; avisar(); andar(); });
      som.addEventListener('waiting', () => { if (real) { t.carregando = true; avisar(); } });
      som.addEventListener('pause', () => { if (!real) return; t.tocando = false; avisar(); });
      som.addEventListener('ended', () => { if (!real) return; t.tocando = false; t.pos = 0; avisar(); });
    }
    // obter(renovar) devolve o endereço; com renovar = true, pede um novo (o assinado vale 5 minutos).
    async function tocar(id, obter, desde = 0) {
      if (!som) criar();
      const minha = ++vez;
      real = false;
      som.pause();
      Object.assign(t, { id, tocando: false, carregando: true, pos: desde });
      avisar();
      // Toca um silêncio já no gesto: depois disso o iPhone aceita tocar quando o endereço chegar.
      som.src = MUDO; som.play().catch(() => {});
      for (const renovar of [false, true]) {
        try {
          const url = await obter(renovar);
          if (minha !== vez) return;
          som.src = url; som.playbackRate = som.defaultPlaybackRate = t.vel;
          real = true;
          if (desde) som.currentTime = desde;
          await som.play();
          return;
        } catch (e) {
          if (minha !== vez || e?.name === 'AbortError') return;
          real = false;
          if (!renovar && e?.name !== 'NotAllowedError' && !e?.final) continue;
          Object.assign(t, { tocando: false, carregando: false });
          avisar();
          if (e?.name === 'NotAllowedError') return;   // o navegador pede mais um toque
          throw e?.final ? e : new Error('Não consegui tocar este áudio neste aparelho.');
        }
      }
    }
    t.alternar = (id, obter, dur) => {
      if (t.id === id && t.carregando) return t.parar();
      if (t.id === id && som && real && !som.ended && som.src) {
        if (t.tocando) { som.pause(); return; }
        return som.play().catch(() => tocar(id, obter, t.pos < dur ? t.pos : 0));
      }
      return tocar(id, obter, t.id === id && t.pos < dur ? t.pos : 0);
    };
    t.ir = (id, s) => {
      if (t.id !== id) { t.parar(); t.id = id; }
      t.pos = Math.max(0, s);
      if (real && som) try { som.currentTime = t.pos; } catch {}
      avisar();
    };
    t.parar = () => { vez++; real = false; som?.pause(); Object.assign(t, { id: null, tocando: false, carregando: false, pos: 0 }); avisar(); };
    t.trocarVelocidade = () => { t.vel = VELOCIDADES[(VELOCIDADES.indexOf(t.vel) + 1) % VELOCIDADES.length]; if (som) som.playbackRate = som.defaultPlaybackRate = t.vel; avisar(); };
    return t;
  })();

  window.GUIA_AUDIO = { suporte, gravar, onda, tocador, MAX_S };
})();
