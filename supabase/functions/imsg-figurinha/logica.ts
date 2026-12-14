// Guia da Duodécima · iMessage · figurinhas dos jogadores (lógica, sem dependência do Deno).
//
// Dois pedidos na mesma função:
// - multipart com "figurinha" → CRIAR: confere sessão, formato real (WebP, PNG ou JPEG), que a
//   imagem é estática (sem animação), até 100 KB e até 512 × 512; reserva no banco (cota atômica,
//   limite de 50 por conta, chave gerada no servidor); guarda o arquivo; publica na coleção.
//   Reenvio com o mesmo "idem" devolve a mesma figurinha.
// - JSON { ids } → LER: devolve links assinados das figurinhas prontas. A assinatura usa uma data
//   fixa por semana (segunda-feira, 0h UTC) e vale 7 dias: o link é sempre o mesmo durante a semana,
//   e o arquivo vai com Cache-Control de 1 ano. Assim cada aparelho baixa cada figurinha no máximo
//   uma vez por semana, por mais que ela seja reenviada ou vista. No R2, cada link entregue ainda
//   entra na conta do mês (imsg_r2_reservar_leituras), com teto abaixo da faixa gratuita.

export const LIMITE_BYTES = 100 * 1024;
const LIMITE_PEDIDO = 160 * 1024;
export const SEMANA_S = 7 * 24 * 3600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Provedor = 'supabase' | 'r2';
export type Resultado<T> = { data: T | null; error: { message?: string; code?: string; statusCode?: string | number } | null };
export type Deps = {
  origem: string;
  provedor: Provedor;
  r2Ativo: boolean;
  agora?(): Date;
  usuario(token: string): Promise<string | null>;
  rpc(fn: string, args: Record<string, unknown>): Promise<Resultado<any>>;
  guardar(provedor: Provedor, chave: string, bytes: Uint8Array, mime: string, upsert: boolean, cache?: string): Promise<{ error: { message?: string } | null }>;
  remover(provedor: Provedor, chaves: string[]): Promise<void>;
  assinar(provedor: Provedor, chaves: string[], segundos: number, datetime?: string): Promise<{ data: { path: string | null; signedUrl: string; error: string | null }[] | null; error: unknown }>;
  depois?(p: Promise<unknown>): void;
};

/* ---------------------------------------------------------------- formato real */
export type Info = { mime: 'image/webp' | 'image/jpeg' | 'image/png'; largura: number; altura: number; animada: boolean };
const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

function pngAnimado(b: Uint8Array): boolean {
  // APNG tem o bloco acTL antes do primeiro IDAT.
  let i = 8;
  while (i + 8 <= b.length) {
    const len = u32be(b, i), tipo = ascii(b, i + 4, 4);
    if (tipo === 'acTL') return true;
    if (tipo === 'IDAT' || tipo === 'IEND') return false;
    i += 12 + len;
  }
  return false;
}

export function detectar(b: Uint8Array): Info | null {
  if (b.length < 30) return null;
  if (b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    if (ascii(b, 12, 4) !== 'IHDR') return null;
    return { mime: 'image/png', largura: u32be(b, 16), altura: u32be(b, 20), animada: pngAnimado(b) };
  }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      let m = b[i + 1];
      while (m === 0xff && i + 2 < b.length) { i++; m = b[i + 1]; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      if (m === 0xd9 || m === 0xda) return null;
      const len = u16be(b, i + 2);
      if (len < 2) return null;
      if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
        return { mime: 'image/jpeg', largura: u16be(b, i + 7), altura: u16be(b, i + 5), animada: false };
      }
      i += 2 + len;
    }
    return null;
  }
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const bloco = ascii(b, 12, 4);
    if (bloco === 'VP8 ') {
      if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
      return { mime: 'image/webp', largura: (b[26] | (b[27] << 8)) & 0x3fff, altura: (b[28] | (b[29] << 8)) & 0x3fff, animada: false };
    }
    if (bloco === 'VP8L') {
      if (b[20] !== 0x2f) return null;
      return { mime: 'image/webp', largura: 1 + (((b[22] & 0x3f) << 8) | b[21]),
               altura: 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6)), animada: false };
    }
    if (bloco === 'VP8X') {
      return { mime: 'image/webp', largura: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)),
               altura: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)), animada: (b[20] & 0x02) !== 0 };
    }
  }
  return null;
}

/* ---------------------------------------------------------------- respostas */
function cabecalhos(d: Deps, req: Request): Record<string, string> {
  const h: Record<string, string> = { 'Vary': 'Origin', 'Cache-Control': 'no-store' };
  if (req.headers.get('origin') === d.origem) {
    h['Access-Control-Allow-Origin'] = d.origem;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type, x-client-info';
    h['Access-Control-Max-Age'] = '600';
  }
  return h;
}
const json = (h: Record<string, string>, status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });

function erroDoBanco(h: Record<string, string>, e: { message?: string; code?: string } | null) {
  const msg = e?.message || 'Algo deu errado.';
  if (e?.code === 'IM001') return json(h, 409, { erro: msg, codigo: 'cota' });
  if (e?.code === 'IM002') return json(h, 409, { erro: msg, codigo: 'cheia' });
  if (e?.code === '42501' || e?.code === '28000') return json(h, 403, { erro: msg, codigo: 'proibido' });
  if (e?.code === '54000') return json(h, 429, { erro: msg, codigo: 'devagar' });
  if (e?.code === '22023') return json(h, 400, { erro: msg, codigo: 'invalido' });
  return json(h, 500, { erro: 'Não consegui registrar a figurinha. Tente de novo.', codigo: 'erro' });
}

// Começo da semana (segunda, 0h UTC) no formato da assinatura SigV4.
export function inicioSemana(agora: Date): { datetime: string; ate: number } {
  const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return { datetime: d.toISOString().replace(/[:-]|\.\d{3}/g, ''), ate: d.getTime() + SEMANA_S * 1000 };
}

async function limparOrfas(d: Deps) {
  const { data } = await d.rpc('imsg_fig_orfas', { limite: 5 });
  for (const o of (data || []) as { id: string; provedor: string; chave: string }[]) {
    if (o.provedor !== 'supabase' && o.provedor !== 'r2') continue;
    try { await d.remover(o.provedor as Provedor, [o.chave]); } catch (_) { /* pode nem existir */ }
    await d.rpc('imsg_fig_desistir', { fig: o.id });
  }
}

/* ---------------------------------------------------------------- pedido */
export async function tratar(req: Request, d: Deps): Promise<Response> {
  const h = cabecalhos(d, req);
  const origem = req.headers.get('origin');
  if (origem !== null && origem !== d.origem) return json(h, 403, { erro: 'Origem não permitida.', codigo: 'origem' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json(h, 405, { erro: 'Use POST.', codigo: 'metodo' });

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const jogador = token ? await d.usuario(token).catch(() => null) : null;
  if (!jogador) return json(h, 401, { erro: 'Entre com o Discord para usar figurinhas.', codigo: 'sessao' });

  const tipo = req.headers.get('content-type') || '';
  if (tipo.startsWith('multipart/form-data')) {
    if (d.provedor === 'r2' && !d.r2Ativo) return json(h, 503, { erro: 'Criar figurinhas está desligado no momento.', codigo: 'desligado' });
    return criar(req, d, h, jogador);
  }
  return ler(req, d, h, jogador);
}

async function criar(req: Request, d: Deps, h: Record<string, string>, jogador: string): Promise<Response> {
  if (Number(req.headers.get('content-length') || 0) > LIMITE_PEDIDO) return json(h, 413, { erro: 'A figurinha passou de 100 KB.', codigo: 'grande' });
  let form: FormData;
  try { form = await req.formData(); } catch (_) { return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' }); }
  const arquivo = form.get('figurinha');
  const idem = String(form.get('idem') || '');
  if (!(arquivo instanceof Blob) || !UUID.test(idem)) return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' });
  if (arquivo.size > LIMITE_BYTES) return json(h, 413, { erro: 'A figurinha passou de 100 KB.', codigo: 'grande' });
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!bytes.length || bytes.length > LIMITE_BYTES) return json(h, 413, { erro: 'A figurinha passou de 100 KB.', codigo: 'grande' });
  const info = detectar(bytes);
  if (!info) return json(h, 415, { erro: 'Formato não aceito. Use WebP, PNG ou JPEG.', codigo: 'formato' });
  if (info.animada) return json(h, 415, { erro: 'Por enquanto só figurinhas paradas (sem animação).', codigo: 'animada' });
  if (info.largura < 16 || info.altura < 16 || info.largura > 512 || info.altura > 512) {
    return json(h, 400, { erro: 'A figurinha precisa ter até 512 × 512.', codigo: 'invalido' });
  }

  d.depois?.(limparOrfas(d).catch(() => {}));

  const res = await d.rpc('imsg_fig_reservar', { jogador, idem, bytes: bytes.length, mime: info.mime, largura: info.largura, altura: info.altura, provedor: d.provedor });
  if (res.error || !res.data) return erroDoBanco(h, res.error);
  const r = res.data as { id: string; provedor: Provedor; chave: string; estado: string; repetido: boolean };
  if (r.estado !== 'pronta') {
    // O arquivo nunca muda (a chave é nova a cada figurinha): o navegador pode guardar por 1 ano.
    const up = await d.guardar(r.provedor, r.chave, bytes, info.mime, r.repetido, 'private, max-age=31536000, immutable');
    if (up.error) {
      await d.remover(r.provedor, [r.chave]).catch(() => {});
      await d.rpc('imsg_fig_desistir', { fig: r.id });
      return json(h, 502, { erro: 'Não consegui guardar a figurinha. Tente de novo.', codigo: 'upload' });
    }
  }
  const pub = await d.rpc('imsg_fig_publicar', { jogador, fig: r.id });
  if (pub.error || !pub.data) {
    if (r.estado !== 'pronta') {
      await d.remover(r.provedor, [r.chave]).catch(() => {});
      await d.rpc('imsg_fig_desistir', { fig: r.id });
    }
    return erroDoBanco(h, pub.error);
  }
  return json(h, 200, { figurinha: pub.data, repetido: r.repetido });
}

async function ler(req: Request, d: Deps, h: Record<string, string>, jogador: string): Promise<Response> {
  let corpo: { ids?: unknown };
  try { corpo = await req.json(); } catch (_) { return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' }); }
  const ids = Array.isArray(corpo?.ids) ? [...new Set(corpo.ids.map(String).filter(x => UUID.test(x)))].slice(0, 60) : [];
  if (!ids.length) return json(h, 400, { erro: 'Nenhuma figurinha pedida.', codigo: 'invalido' });

  const { data, error } = await d.rpc('imsg_fig_legiveis', { jogador, ids });
  if (error) return erroDoBanco(h, error);
  const todas = (data || []) as { id: string; provedor: Provedor; chave: string; largura: number; altura: number }[];
  const sem = inicioSemana(d.agora?.() || new Date());
  const figs: Record<string, { url: string; largura: number; altura: number; ate: number }> = {};
  let limite = false;
  for (const prov of ['supabase', 'r2'] as const) {
    let lote = todas.filter(p => p.provedor === prov);
    if (!lote.length) continue;
    if (prov === 'r2') {
      if (!d.r2Ativo) continue;
      const res = await d.rpc('imsg_r2_reservar_leituras', { n: lote.length });
      if (res.error || res.data !== true) { limite = true; lote = []; continue; }
    }
    // R2: data fixa da semana → link idêntico a semana toda. Supabase: o link muda a cada pedido,
    // então o site guarda o que recebeu até "ate".
    const ass = prov === 'r2'
      ? await d.assinar(prov, lote.map(p => p.chave), SEMANA_S, sem.datetime)
      : await d.assinar(prov, lote.map(p => p.chave), SEMANA_S);
    if (ass.error || !ass.data) return json(h, 502, { erro: 'Não consegui abrir as figurinhas agora.', codigo: 'assinar' });
    const porChave = new Map(ass.data.filter(x => x.path && !x.error).map(x => [x.path as string, x.signedUrl]));
    const ate = prov === 'r2' ? sem.ate : Date.now() + SEMANA_S * 1000;
    for (const p of lote) {
      const url = porChave.get(p.chave);
      if (url) figs[p.id] = { url, largura: p.largura, altura: p.altura, ate };
    }
  }
  return json(h, 200, { figs, negadas: ids.filter(id => !figs[id]), ...(limite ? { aviso: 'As figurinhas atingiram o limite gratuito deste mês e voltam no próximo.' } : {}) });
}
