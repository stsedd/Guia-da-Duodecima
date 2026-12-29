// Guia da Duodécima · detector de formato de foto (cópia do imsg-foto-enviar/logica.ts).
// Confere o formato REAL pelos bytes (WebP, JPEG ou PNG) e lê as dimensões, sem confiar no nome do arquivo.

export const LIMITE_BYTES = 1024 * 1024;

/* ---------------------------------------------------------------- formato real */
export type Info = { mime: 'image/webp' | 'image/jpeg' | 'image/png'; largura: number; altura: number };
const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

export function detectar(b: Uint8Array): Info | null {
  if (b.length < 26) return null;
  // PNG: assinatura de 8 bytes e o bloco IHDR logo em seguida.
  if (b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    if (ascii(b, 12, 4) !== 'IHDR') return null;
    return ok('image/png', u32be(b, 16), u32be(b, 20));
  }
  // JPEG: FF D8 FF e o primeiro marcador SOF traz as dimensões.
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      let m = b[i + 1];
      while (m === 0xff && i + 2 < b.length) { i++; m = b[i + 1]; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      if (m === 0xd9 || m === 0xda) return null;   // fim ou começo dos dados sem SOF antes
      const len = u16be(b, i + 2);
      if (len < 2) return null;
      if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
        return ok('image/jpeg', u16be(b, i + 7), u16be(b, i + 5));
      }
      i += 2 + len;
    }
    return null;
  }
  // WebP: contêiner RIFF/WEBP com VP8, VP8L ou VP8X.
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const tam = (b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24)) >>> 0;
    if (tam + 8 > b.length + 1 || tam < 12) return null;
    const bloco = ascii(b, 12, 4);
    if (bloco === 'VP8 ') {
      if (b.length < 30 || b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
      return ok('image/webp', (b[26] | (b[27] << 8)) & 0x3fff, (b[28] | (b[29] << 8)) & 0x3fff);
    }
    if (bloco === 'VP8L') {
      if (b[20] !== 0x2f) return null;
      const w = 1 + (((b[22] & 0x3f) << 8) | b[21]);
      const h = 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6));
      return ok('image/webp', w, h);
    }
    if (bloco === 'VP8X') {
      if (b.length < 30) return null;
      return ok('image/webp', 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16)));
    }
    return null;
  }
  return null;
}
function ok(mime: Info['mime'], largura: number, altura: number): Info | null {
  if (!(largura >= 1 && largura <= 4096 && altura >= 1 && altura <= 4096)) return null;
  return { mime, largura, altura };
}
