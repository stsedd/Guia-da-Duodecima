// Guia da Duodécima · iMessage · envio de foto (lógica, sem dependência do Deno).
//
// Fluxo: valida origem e sessão → lê o arquivo (até 1 MB) → confere o formato REAL pelos bytes
// (WebP, JPEG ou PNG) e as dimensões → reserva no banco (conta, perfil, conversa/grupo e cota
// atômica; chave do objeto gerada no servidor) → sobe para o bucket privado → publica a mensagem.
// Se algo falhar depois da reserva, apaga o objeto e devolve a cota. Reenvio com o mesmo "idem"
// devolve a mesma mensagem (idempotente). Reservas esquecidas são limpas aos poucos.
//
// Provedor: Cloudflare R2 quando os segredos R2_* existem; senão, o bucket privado do Supabase.
// O banco guarda o provedor de cada anexo e aplica as travas do plano gratuito. Vídeo segue
// desligado: só fotos e áudios passam pelo detector de formato.
//
// Áudio (02/01/2027): campo 'audio' no lugar de 'foto', com 'duracao' (1 a 185 s) e 'onda' (níveis 0 a 9).
// Até 3 MB, em WebM, Ogg (Opus) ou MP4 (AAC), o que o navegador gravar; arquivo com vídeo é recusado.

export const LIMITE_BYTES = 1024 * 1024;
export const LIMITE_AUDIO = 3 * 1024 * 1024;
const LIMITE_PEDIDO = LIMITE_AUDIO + 200 * 1024;   // arquivo + campos do formulário
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Resultado<T> = { data: T | null; error: { message?: string; code?: string; statusCode?: string | number } | null };
export type Provedor = 'supabase' | 'r2';
export type Deps = {
  origem: string;
  provedor: Provedor;
  r2Ativo?: boolean;
  usuario(token: string): Promise<string | null>;
  rpc(fn: string, args: Record<string, unknown>): Promise<Resultado<any>>;
  guardar(provedor: Provedor, chave: string, bytes: Uint8Array, mime: string, upsert: boolean): Promise<{ error: { message?: string; statusCode?: string | number } | null }>;
  remover(provedor: Provedor, chaves: string[]): Promise<void>;
  depois?(p: Promise<unknown>): void;
};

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

// Áudio gravado no navegador: confere o contêiner pelos bytes e que só há trilha de som.
export type Som = { mime: 'audio/webm' | 'audio/ogg' | 'audio/mp4' };
export function detectarAudio(b: Uint8Array): Som | null {
  if (b.length < 64) return null;
  const inicio = Array.from(b.subarray(0, 4096), x => String.fromCharCode(x)).join('');
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
    return inicio.slice(0, 64).includes('webm') && inicio.includes('A_OPUS') && !/V_(VP|AV1|MPEG)/.test(inicio) ? { mime: 'audio/webm' } : null;
  }
  if (inicio.startsWith('OggS')) return inicio.slice(0, 128).includes('OpusHead') && !inicio.includes('theora') ? { mime: 'audio/ogg' } : null;
  if (inicio.slice(4, 8) === 'ftyp') {
    // "hdlr" diz o tipo de cada trilha: soun = som, vide = vídeo. O índice pode estar no começo ou no fim.
    let som = false;
    for (let i = 4; i + 16 <= b.length; i++) {
      if (b[i] !== 0x68 || b[i + 1] !== 0x64 || b[i + 2] !== 0x6c || b[i + 3] !== 0x72) continue;
      const t = ascii(b, i + 12, 4);
      if (t === 'vide') return null;
      if (t === 'soun') som = true;
    }
    return som ? { mime: 'audio/mp4' } : null;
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

// Erro do banco → resposta. IM001 = cota de fotos; 42501 = sem permissão; 54000 = muitos envios.
export function erroDoBanco(h: Record<string, string>, e: { message?: string; code?: string } | null) {
  const msg = e?.message || 'Algo deu errado.';
  if (e?.code === 'IM001') return json(h, 409, { erro: msg, codigo: 'cota' });
  if (e?.code === '42501' || e?.code === '28000') return json(h, 403, { erro: msg, codigo: 'proibido' });
  if (e?.code === '54000') return json(h, 429, { erro: msg, codigo: 'devagar' });
  if (e?.code === '22023' || e?.code === '22001') return json(h, 400, { erro: msg, codigo: 'invalido' });
  return json(h, 500, { erro: 'Não consegui registrar o envio. Tente de novo.', codigo: 'erro' });
}

export async function limparOrfaos(d: Deps) {
  const { data } = await d.rpc('imsg_anexo_orfaos', { limite: 5 });
  for (const o of (data || []) as { id: string; provedor: string; chave: string }[]) {
    if (o.provedor !== 'supabase' && o.provedor !== 'r2') continue;
    try { await d.remover(o.provedor as Provedor, [o.chave]); } catch (_) { /* o objeto pode nem existir */ }
    await d.rpc('imsg_anexo_desistir', { anexo: o.id });
  }
}

/* ---------------------------------------------------------------- pedido */
export async function tratar(req: Request, d: Deps): Promise<Response> {
  const h = cabecalhos(d, req);
  const origem = req.headers.get('origin');
  // Só o Guia (navegador) pode chamar; pedidos de outra origem nem chegam ao banco.
  if (origem !== null && origem !== d.origem) return json(h, 403, { erro: 'Origem não permitida.', codigo: 'origem' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json(h, 405, { erro: 'Use POST.', codigo: 'metodo' });

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const jogador = token ? await d.usuario(token).catch(() => null) : null;
  if (!jogador) return json(h, 401, { erro: 'Entre com o Discord para enviar fotos e áudios.', codigo: 'sessao' });
  if (d.provedor === 'r2' && d.r2Ativo === false) return json(h, 503, { erro: 'O envio de fotos e áudios está desligado no momento.', codigo: 'desligado' });

  const tamanho = Number(req.headers.get('content-length') || 0);
  if (tamanho > LIMITE_PEDIDO) return json(h, 413, { erro: 'O arquivo é grande demais.', codigo: 'grande' });
  let form: FormData;
  try { form = await req.formData(); } catch (_) { return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' }); }

  const som = form.get('audio');
  const ehAudio = som instanceof Blob;
  const arquivo = ehAudio ? som : form.get('foto');
  const limite = ehAudio ? LIMITE_AUDIO : LIMITE_BYTES;
  const grande = ehAudio ? 'O áudio passou de 3 MB.' : 'A foto passou de 1 MB.';
  const duracao = Math.round(Number(form.get('duracao') || 0));
  const onda = String(form.get('onda') || '');
  const perfil = String(form.get('perfil') || '');
  const conversa = String(form.get('conversa') || '');
  const grupo = String(form.get('grupo') || '');
  const idem = String(form.get('idem') || '');
  const texto = String(form.get('texto') || '');
  if (!(arquivo instanceof Blob)) return json(h, 400, { erro: 'Escolha uma foto.', codigo: 'invalido' });
  if (!UUID.test(perfil) || !UUID.test(idem) || (conversa ? !UUID.test(conversa) : !UUID.test(grupo)) || (conversa && grupo)) {
    return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' });
  }
  if (texto.length > 2000) return json(h, 400, { erro: 'A mensagem passou de 2.000 caracteres.', codigo: 'invalido' });
  if (arquivo.size > limite) return json(h, 413, { erro: grande, codigo: 'grande' });
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (bytes.length > limite) return json(h, 413, { erro: grande, codigo: 'grande' });
  if (!bytes.length) return json(h, 400, { erro: 'O arquivo chegou vazio.', codigo: 'invalido' });
  let info: { mime: string; largura?: number; altura?: number } | null;
  if (ehAudio) {
    if (!(duracao >= 1 && duracao <= 185) || !/^[0-9]{1,64}$/.test(onda)) return json(h, 400, { erro: 'Áudio inválido. Grave de novo, com até 3 minutos.', codigo: 'invalido' });
    info = detectarAudio(bytes);
    if (!info) return json(h, 415, { erro: 'Este aparelho gravou num formato de áudio que o Guia não aceita.', codigo: 'formato' });
  } else {
    info = detectar(bytes);
    if (!info) return json(h, 415, { erro: 'Formato de foto não aceito. Use WebP, JPEG ou PNG.', codigo: 'formato' });
  }

  // Limpeza das reservas esquecidas, sem atrasar a resposta.
  d.depois?.(limparOrfaos(d).catch(() => {}));

  const res = await d.rpc('imsg_anexo_reservar', {
    jogador, perfil, conversa: conversa || null, grupo: grupo || null, idem,
    bytes: bytes.length, mime: info.mime, largura: info.largura ?? null, altura: info.altura ?? null, provedor: d.provedor,
    ...(ehAudio ? { duracao, onda } : {})
  });
  if (res.error || !res.data) return erroDoBanco(h, res.error);
  const r = res.data as { id: string; provedor: Provedor; chave: string; estado: string; repetido: boolean };

  if (r.estado === 'anexado') {
    const pub = await d.rpc('imsg_anexo_publicar', { jogador, anexo: r.id, texto });
    if (pub.error) return erroDoBanco(h, pub.error);
    return json(h, 200, { mensagem: pub.data, repetido: true });
  }

  const up = await d.guardar(r.provedor, r.chave, bytes, info.mime, r.repetido);
  if (up.error) {
    await d.remover(r.provedor, [r.chave]).catch(() => {});
    await d.rpc('imsg_anexo_desistir', { anexo: r.id });
    return json(h, 502, { erro: 'Não consegui guardar o arquivo. Tente de novo.', codigo: 'upload' });
  }
  const pub = await d.rpc('imsg_anexo_publicar', { jogador, anexo: r.id, texto });
  if (pub.error || !pub.data) {
    await d.remover(r.provedor, [r.chave]).catch(() => {});
    await d.rpc('imsg_anexo_desistir', { anexo: r.id });
    return erroDoBanco(h, pub.error);
  }
  return json(h, 200, { mensagem: pub.data, repetido: r.repetido });
}
