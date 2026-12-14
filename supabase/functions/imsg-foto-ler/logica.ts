// Guia da Duodécima · iMessage · leitura de fotos (lógica, sem dependência do Deno).
//
// Recebe ids de anexos, confere no banco quais a conta pode ver (participantes da conversa ou do
// grupo no período em que estavam nele; mensagem apagada só para os Donos) e devolve URLs
// assinadas, válidas por 5 minutos. A permissão vem só do banco; o provedor decide apenas como
// assinar (Supabase Storage ou Cloudflare R2). No R2, cada link entregue entra na conta do mês
// (imsg_r2_reservar_leituras); no teto, as fotos do R2 esperam o mês virar em vez de gerar cobrança.

export const VALIDADE_S = 300;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Deps = {
  origem: string;
  usuario(token: string): Promise<string | null>;
  rpc(fn: string, args: Record<string, unknown>): Promise<{ data: any; error: { message?: string; code?: string } | null }>;
  assinar(provedor: 'supabase' | 'r2', chaves: string[], segundos: number): Promise<{ data: { path: string | null; signedUrl: string; error: string | null }[] | null; error: unknown }>;
  r2Ativo: boolean;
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

export async function tratar(req: Request, d: Deps): Promise<Response> {
  const h = cabecalhos(d, req);
  const origem = req.headers.get('origin');
  if (origem !== null && origem !== d.origem) return json(h, 403, { erro: 'Origem não permitida.', codigo: 'origem' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json(h, 405, { erro: 'Use POST.', codigo: 'metodo' });

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const jogador = token ? await d.usuario(token).catch(() => null) : null;
  if (!jogador) return json(h, 401, { erro: 'Entre com o Discord para ver as fotos.', codigo: 'sessao' });

  let corpo: { ids?: unknown };
  try { corpo = await req.json(); } catch (_) { return json(h, 400, { erro: 'Pedido inválido.', codigo: 'invalido' }); }
  const ids = Array.isArray(corpo?.ids) ? [...new Set(corpo.ids.map(String).filter(x => UUID.test(x)))].slice(0, 50) : [];
  if (!ids.length) return json(h, 400, { erro: 'Nenhuma foto pedida.', codigo: 'invalido' });

  const { data, error } = await d.rpc('imsg_anexos_legiveis', { jogador, ids });
  if (error) {
    if (error.code === '42501') return json(h, 403, { erro: error.message, codigo: 'proibido' });
    return json(h, 500, { erro: 'Não consegui conferir as fotos.', codigo: 'erro' });
  }
  const todas = (data || []) as { id: string; provedor: 'supabase' | 'r2'; chave: string; largura: number; altura: number }[];
  const fotos: Record<string, { url: string; largura: number; altura: number }> = {};
  let limite = false;
  for (const prov of ['supabase', 'r2'] as const) {
    let lote = todas.filter(p => p.provedor === prov);
    if (!lote.length) continue;
    if (prov === 'r2') {
      if (!d.r2Ativo) continue;
      const res = await d.rpc('imsg_r2_reservar_leituras', { n: lote.length });
      if (res.error || res.data !== true) { limite = true; lote = []; continue; }
    }
    const ass = await d.assinar(prov, lote.map(p => p.chave), VALIDADE_S);
    if (ass.error || !ass.data) return json(h, 502, { erro: 'Não consegui abrir as fotos agora.', codigo: 'assinar' });
    const porChave = new Map(ass.data.filter(x => x.path && !x.error).map(x => [x.path as string, x.signedUrl]));
    for (const p of lote) {
      const url = porChave.get(p.chave);
      if (url) fotos[p.id] = { url, largura: p.largura, altura: p.altura };
    }
  }
  if (limite && !Object.keys(fotos).length) {
    return json(h, 200, { fotos, negadas: ids, validade: VALIDADE_S, aviso: 'As fotos do iMessage atingiram o limite gratuito deste mês e voltam no próximo.' });
  }
  return json(h, 200, { fotos, negadas: ids.filter(id => !fotos[id]), validade: VALIDADE_S });
}
