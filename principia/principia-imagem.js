/* ==========================================================================
   GUIA DA DUODÉCIMA · Abrir imagens enviadas (13/12/2026)

   Usado pela ficha (retrato, capa, artes) e pelo iMessage (fotos de perfil).
   Antes cada um abria a imagem do seu jeito e falhava em silêncio com:
   - fotos HEIC/HEIF (iPhone e alguns Android), que o Chrome não abre;
   - arquivos sem tipo informado (comum no Windows e em galerias do Android);
   - fotos de câmera muito grandes lidas como texto (travavam o celular).

   GUIA_IMAGEM.abrir(arquivo) devolve algo desenhável num canvas (ImageBitmap
   ou <img>) ou lança um erro com uma mensagem pronta para mostrar à pessoa.
   ========================================================================== */
(() => {
  'use strict';
  const EXT = /\.(jpe?g|jfif|pjpeg|pjp|png|webp|gif|avif|bmp|heic|heif|tiff?)$/i;
  const MAX_BYTES = 40 * 1024 * 1024;
  const ehHeic = f => /image\/hei[cf]/i.test(f.type || '') || /\.hei[cf]$/i.test(f.name || '');

  let lib = null;
  function carregarHeic() {
    if (window.heic2any) return Promise.resolve(window.heic2any);
    if (lib) return lib;
    lib = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
      sc.async = true;
      sc.onload = () => (window.heic2any ? res(window.heic2any) : rej(new Error('conversor')));
      sc.onerror = () => { lib = null; rej(new Error('conversor')); };
      document.head.appendChild(sc);
    });
    return lib;
  }

  async function decodificar(blob) {
    // createImageBitmap: rápido, leve e já aplica a rotação gravada pela câmera.
    if (window.createImageBitmap) {
      try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (_) {}
    }
    const url = URL.createObjectURL(blob);
    try {
      return await new Promise((res, rej) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('decodificar'));
        img.src = url;
      });
    } finally { setTimeout(() => URL.revokeObjectURL(url), 30000); }
  }

  async function abrir(arquivo) {
    if (!arquivo) throw new Error('Nenhuma imagem escolhida.');
    // Só recusa de cara o que com certeza não é imagem; "tipo desconhecido" (octet-stream) ainda tenta abrir.
    const naoImagem = /^(text|video|audio)\//i.test(arquivo.type || '') || /^application\/(pdf|json|zip|x-zip|msword|vnd\.)/i.test(arquivo.type || '');
    if (naoImagem && !EXT.test(arquivo.name || '')) throw new Error('Esse arquivo não é uma imagem. Use JPG, PNG, WebP ou uma foto do celular.');
    if (arquivo.size > MAX_BYTES) throw new Error('Essa imagem é grande demais (mais de 40 MB). Tente uma menor ou um print dela.');
    try { return await decodificar(arquivo); }
    catch (_) {
      if (ehHeic(arquivo)) {
        try {
          const h2a = await carregarHeic();
          const r = await h2a({ blob: arquivo, toType: 'image/jpeg', quality: 0.9 });
          return await decodificar(Array.isArray(r) ? r[0] : r);
        } catch (_) {
          throw new Error('Essa foto está em HEIC (formato do iPhone) e não deu para converter aqui. Envie um print da foto, ou no iPhone: Ajustes > Câmera > Formatos > "Mais Compatível".');
        }
      }
      throw new Error('Não deu para abrir essa imagem. Tente um JPG ou PNG (no celular, um print da foto também serve).');
    }
  }
  const largura = img => img.width || img.naturalWidth || 0;
  const altura = img => img.height || img.naturalHeight || 0;

  /* Foto de post ou de conversa (Acta e iMessage), inteira e nítida: lado maior até 2048 px, WebP (JPEG onde
     o navegador não gera WebP), até 1 MB. Perde qualidade aos poucos só se passar do limite; tamanho, por último.
     Redesenhar no canvas também tira os dados escondidos da câmera (local, aparelho). */
  const LIMITE_FOTO = 1024 * 1024, FOLGA = 4096;
  async function comprimir(arquivo, { lado = 2048, limite = LIMITE_FOTO } = {}) {
    const img = await abrir(arquivo);
    const W = largura(img), H = altura(img);
    let maior = Math.min(lado, Math.max(W, H)), blob = null, w = 0, h = 0;
    for (let t = 0; t < 6 && !blob; t++) {
      const k = maior / Math.max(W, H);
      w = Math.max(1, Math.round(W * k)); h = Math.max(1, Math.round(H * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
      const gerar = (tipo, q) => new Promise(ok => c.toBlob(ok, tipo, q));
      let b = await gerar('image/webp', .9);
      if (!b || b.type !== 'image/webp') {
        // JPEG não tem transparência: põe branco atrás, senão o fundo sai preto.
        g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
        b = await gerar('image/jpeg', .9);
      }
      for (let q = .83; b && b.size > limite - FOLGA && q > .6; q -= .07) b = await gerar(b.type, q);
      if (b && b.size <= limite - FOLGA) blob = b; else maior = Math.round(maior * .8);
    }
    img.close?.();
    if (!blob) throw new Error('Não consegui deixar esta foto com até 1 MB. Tente outra.');
    return { blob, largura: w, altura: h };
  }

  window.GUIA_IMAGEM = { abrir, largura, altura, comprimir };
})();
