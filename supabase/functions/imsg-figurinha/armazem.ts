// Guia da Duodécima · iMessage · onde as fotos ficam (usado pelas duas Edge Functions).
//
// (Cópia em imsg-foto-enviar/, imsg-foto-ler/ e imsg-figurinha/: cada função é implantada sozinha.
//  A versão de imsg-figurinha aceita, além disso, Cache-Control longo e assinatura com data fixa.)
// - Cloudflare R2 (API compatível com S3, assinatura SigV4 pelo aws4fetch) quando os segredos
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME (e R2_ENDPOINT, opcional)
//   existem nas Edge Functions. Acesso só servidor a servidor e por URL assinada: o bucket fica
//   privado e não precisa de CORS (a foto entra no site por <img>).
// - Supabase Storage (bucket privado "duodecima-imessage") enquanto o R2 não estiver ligado, e
//   sempre para as fotos que já foram para lá.
// A chave de serviço e as chaves do R2 ficam só nas variáveis do servidor.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AwsClient } from 'npm:aws4fetch@1.0.20';

export const BUCKET_SUPABASE = 'duodecima-imessage';

function chaveDeServico(): string {
  const antiga = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (antiga) return antiga;
  try { return Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'))[0] as string; } catch (_) { return ''; }
}
export const admin = createClient(Deno.env.get('SUPABASE_URL')!, chaveDeServico(), {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});

const env = (k: string) => (Deno.env.get(k) || '').trim();
// Conta e bucket não são segredos (aparecem no próprio endereço do R2): ficam aqui como padrão.
// Só as duas chaves (R2_ACCESS_KEY_ID e R2_SECRET_ACCESS_KEY) precisam estar nos segredos.
const conta = env('R2_ACCOUNT_ID') || '55d87afe1cc1e3200afa604bd78d41df';
const balde = env('R2_BUCKET_NAME') || 'duodecima-imessage';
const ponto = (env('R2_ENDPOINT') || (conta ? `https://${conta}.r2.cloudflarestorage.com` : '')).replace(/\/+$/, '');
const r2 = env('R2_ACCESS_KEY_ID') && env('R2_SECRET_ACCESS_KEY') && balde && ponto
  ? new AwsClient({ accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY'), service: 's3', region: 'auto' })
  : null;
export const r2Ativo = !!r2;
export const provedorNovo: 'supabase' | 'r2' = r2 ? 'r2' : 'supabase';
const urlR2 = (chave: string) => `${ponto}/${encodeURIComponent(balde)}/${chave.split('/').map(encodeURIComponent).join('/')}`;

export async function guardar(provedor: 'supabase' | 'r2', chave: string, bytes: Uint8Array, mime: string, upsert: boolean, cache = 'private, max-age=300') {
  if (provedor === 'r2') {
    if (!r2) return { error: { message: 'R2 não configurado.' } };
    const r = await r2.fetch(urlR2(chave), {
      method: 'PUT', body: bytes,
      headers: { 'Content-Type': mime, 'Cache-Control': cache, 'Content-Length': String(bytes.length) }
    });
    return r.ok ? { error: null } : { error: { message: `R2 respondeu ${r.status}`, statusCode: r.status } };
  }
  const { error } = await admin.storage.from(BUCKET_SUPABASE).upload(chave, bytes, { contentType: mime, upsert, cacheControl: (/max-age=(\d+)/.exec(cache) || [, '300'])[1] });
  return { error };
}

export async function remover(provedor: 'supabase' | 'r2', chaves: string[]) {
  if (provedor === 'r2') {
    if (!r2) return;
    for (const k of chaves) await r2.fetch(urlR2(k), { method: 'DELETE' }).catch(() => {});   // exclusão não é cobrada
    return;
  }
  await admin.storage.from(BUCKET_SUPABASE).remove(chaves);
}

// datetime (AAAAMMDDTHHMMSSZ) fixa a data da assinatura: o mesmo link sai igual a semana toda e o
// navegador reaproveita a imagem do cache em vez de baixar de novo.
export async function assinar(provedor: 'supabase' | 'r2', chaves: string[], segundos: number, datetime?: string) {
  if (provedor === 'r2') {
    if (!r2) return { data: null, error: 'R2 não configurado.' };
    const data = [];
    for (const k of chaves) {
      const u = new URL(urlR2(k));
      u.searchParams.set('X-Amz-Expires', String(segundos));
      const assinado = await r2.sign(new Request(u, { method: 'GET' }), { aws: datetime ? { signQuery: true, datetime } : { signQuery: true } });
      data.push({ path: k, signedUrl: assinado.url, error: null });
    }
    return { data, error: null };
  }
  // deno-lint-ignore no-explicit-any
  return await admin.storage.from(BUCKET_SUPABASE).createSignedUrls(chaves, segundos) as any;
}

export async function usuario(token: string) {
  const { data, error } = await admin.auth.getUser(token);
  return error ? null : data.user?.id ?? null;
}
