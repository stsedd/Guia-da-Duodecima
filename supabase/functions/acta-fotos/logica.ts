// Guia da Duodécima · Acta Diurna · fotos (lógica, sem dependência do Deno).
//
// Um endereço só, dois pedidos:
// - Envio (multipart/form-data: foto, perfil, uso = post | avatar | capa, idem): valida origem e sessão,
//   confere o formato REAL pelos bytes (WebP, JPEG ou PNG) e as dimensões, reserva no banco (acesso à
//   Acta, perfil da conta, cota do R2 compartilhada com o iMessage; chave sem identificação do dono),
//   sobe para o R2 e marca a foto como pronta. Foto de perfil e capa entram no perfil na hora; a anterior
//   é apagada do R2. Foto de post fica esperando o acta_postar. Reenvio com o mesmo "idem" devolve a
//   mesma foto. Se algo falhar depois da reserva, apaga o objeto e devolve a cota.
// - Leitura (application/json: { ids }): confere no banco quais fotos a conta pode ver e devolve URLs
//   assinadas. Cada link entregue entra na conta de leituras do mês do R2 (imsg_r2_reservar_leituras).
import { detectar, LIMITE_BYTES } from './formato.ts';

export const VALIDADE_S = 3600;
const LIMITE_PEDIDO = 400 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Resultado<T> = { data: T | null; error: { message?: string; code?: string; statusCode?: string | number } | null };
export type Deps = {
  origem: string;
  r2Ativo: boolean;
  usuario(token: string): Promise<string | null>;
  // deno-lint-ignore no-explicit-any
  rpc(fn: string, args: Record<string, unknown>): Promise<Resultado<any>>;
  guardar(chave: string, bytes: Uint8Array, mime: string): Promise<{ error: { message?: string } | null }>;
  remover(chaves: string[]): Promise<void>;
  assinar(chaves: string[], segundos: number): Promise<{ data: { path: string | null; signedUrl: string; error: string | null }[] | null; error: unknown }>;
  depois?(p: Promise<unknown>): void;
};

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

// Erro do banco → resposta. IM001 = cota; 42501/28000 = sem permissão; 54000 = muitos envios.
export function erroDoBanco(h: Record<string, string>, e: { message?: string; code?: string } | null) {
  const msg = e?.message || 'Algo deu errado.';
  if (e?.code === 'IM001') return json(h, 409, { erro: msg, codigo: 'cota' });
  if (e?.code === '42501' || e?.code === '28000') return json(h, 403, { erro: msg, codigo: 'proibido' });
  if (e?.code === '54000') return json(h, 429, { erro: msg, codigo: 'devagar' });
  if (e?.code === '22023' || e?.code === '22001' || e?.code === 'P0002') return json(h, 400, { erro: msg, codigo: 'invalido' });
  return json(h, 500, { erro: 'Não consegui registrar a foto. Tente de novo.', codigo: 'erro' });
}

// Apaga do R2 as fotos esquecidas (reservas que caíram, fotos prontas que não viraram post, fotos de
// perfil e capas trocadas) e devolve a cota.
export async function limparOrfas(d: Deps) {
  const { data } = await d.rpc('acta_midia_orfas', { limite: 10 });
  for (const o of (data || []) as { id: string; chave: string }[]) {
    try { await d.remover([o.chave]); } catch (_) { /* o objeto pode nem existir */ }
    await d.rpc('acta_midia_desistir', { midia: o.id });
  }
}

async function enviar(req: Request, d: Deps, h: Record<string, string>, jogador: string): Promise<Response> {
  if (!d.r2Ativo) return json(h, 503, { erro: 'O envio de fotos está desligado no momento.', codigo: 'desligado' });
  const tamanho = Number(req.headers.get('content-length') || 0);
  if (tamanho > LIMITE_PEDIDO) return json(h, 413, { erro: 'A foto passou de 300 KB.', codigo: 'grande' });
  let form: FormData;
  try { form = await req.formData(); } catch (_) { return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' }); }
  const arquivo = form.get('foto');
  const perfil = String(form.get('perfil') || '');
  const uso = String(form.get('uso') || '');
  const idem = String(form.get('idem') || '');
  if (!(arquivo instanceof Blob)) return json(h, 400, { erro: 'Escolha uma foto.', codigo: 'invalido' });
  if (!UUID.test(perfil) || !UUID.test(idem) || !['post', 'avatar', 'capa'].includes(uso)) return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' });
  if (arquivo.size > LIMITE_BYTES) return json(h, 413, { erro: 'A foto passou de 300 KB.', codigo: 'grande' });
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (bytes.length > LIMITE_BYTES) return json(h, 413, { erro: 'A foto passou de 300 KB.', codigo: 'grande' });
  if (!bytes.length) return json(h, 400, { erro: 'A foto chegou vazia.', codigo: 'invalido' });
  const info = detectar(bytes);
  if (!info) return json(h, 415, { erro: 'Formato de foto não aceito. Use WebP, JPEG ou PNG.', codigo: 'formato' });

  d.depois?.(limparOrfas(d).catch(() => {}));

  const res = await d.rpc('acta_midia_reservar', {
    jogador, perfil, uso, idem, bytes: bytes.length, mime: info.mime, largura: info.largura, altura: info.altura
  });
  if (res.error || !res.data) return erroDoBanco(h, res.error);
  const r = res.data as { id: string; chave: string; estado: string; repetido: boolean };

  if (r.estado === 'reservado') {
    const up = await d.guardar(r.chave, bytes, info.mime);
    if (up.error) {
      await d.remover([r.chave]).catch(() => {});
      await d.rpc('acta_midia_desistir', { midia: r.id });
      return json(h, 502, { erro: 'Não consegui guardar a foto. Tente de novo.', codigo: 'upload' });
    }
  }
  const pronta = await d.rpc('acta_midia_pronta', { jogador, midia: r.id });
  if (pronta.error || !pronta.data) {
    if (r.estado === 'reservado') {
      await d.remover([r.chave]).catch(() => {});
      await d.rpc('acta_midia_desistir', { midia: r.id });
    }
    return erroDoBanco(h, pronta.error);
  }
  // Foto de perfil ou capa trocada: a antiga sai do R2 já, sem esperar a próxima limpeza.
  if (uso !== 'post') d.depois?.(limparOrfas(d).catch(() => {}));
  return json(h, 200, { foto: pronta.data, repetido: r.repetido });
}

async function ler(req: Request, d: Deps, h: Record<string, string>, jogador: string): Promise<Response> {
  let corpo: { ids?: unknown };
  try { corpo = await req.json(); } catch (_) { return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' }); }
  const ids = Array.isArray(corpo?.ids) ? [...new Set(corpo.ids.map(String).filter(x => UUID.test(x)))].slice(0, 60) : [];
  if (!ids.length) return json(h, 400, { erro: 'Nenhuma foto pedida.', codigo: 'invalido' });
  const { data, error } = await d.rpc('acta_midias_legiveis', { jogador, ids });
  if (error) {
    if (error.code === '42501') return json(h, 403, { erro: error.message, codigo: 'proibido' });
    return json(h, 500, { erro: 'Não consegui conferir as fotos.', codigo: 'erro' });
  }
  const lote = (data || []) as { id: string; chave: string; largura: number; altura: number }[];
  const fotos: Record<string, { url: string; largura: number; altura: number }> = {};
  if (lote.length && d.r2Ativo) {
    const res = await d.rpc('imsg_r2_reservar_leituras', { n: lote.length });
    if (res.error || res.data !== true) {
      return json(h, 200, { fotos, negadas: ids, validade: VALIDADE_S, aviso: 'As fotos atingiram o limite gratuito deste mês e voltam no próximo.' });
    }
    const ass = await d.assinar(lote.map(p => p.chave), VALIDADE_S);
    if (ass.error || !ass.data) return json(h, 502, { erro: 'Não consegui abrir as fotos agora.', codigo: 'assinar' });
    const porChave = new Map(ass.data.filter(x => x.path && !x.error).map(x => [x.path as string, x.signedUrl]));
    for (const p of lote) {
      const url = porChave.get(p.chave);
      if (url) fotos[p.id] = { url, largura: p.largura, altura: p.altura };
    }
  }
  return json(h, 200, { fotos, negadas: ids.filter(id => !fotos[id]), validade: VALIDADE_S });
}

export async function tratar(req: Request, d: Deps): Promise<Response> {
  const h = cabecalhos(d, req);
  const origem = req.headers.get('origin');
  if (origem !== null && origem !== d.origem) return json(h, 403, { erro: 'Origem não permitida.', codigo: 'origem' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json(h, 405, { erro: 'Use POST.', codigo: 'metodo' });
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const jogador = token ? await d.usuario(token).catch(() => null) : null;
  if (!jogador) return json(h, 401, { erro: 'Entre com o Discord para usar as fotos da Acta.', codigo: 'sessao' });
  const tipo = req.headers.get('content-type') || '';
  if (tipo.startsWith('application/json')) return ler(req, d, h, jogador);
  if (tipo.startsWith('multipart/form-data')) return enviar(req, d, h, jogador);
  return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' });
}
