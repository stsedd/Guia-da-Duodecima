// Guia da Duodécima · iMessage · Edge Function "imsg-foto-enviar".
// Implantação: "Verify JWT" desligado (a sessão é validada aqui, com auth.getUser, e o pré-voo
// CORS precisa passar sem token). A chave de serviço fica só no servidor (variável do projeto).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { tratar } from './logica.ts';

const BUCKET = 'duodecima-imessage';
const ORIGEM = 'https://stsedd.github.io';

function chaveDeServico(): string {
  const antiga = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (antiga) return antiga;
  try { return Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'))[0] as string; } catch (_) { return ''; }
}
const admin = createClient(Deno.env.get('SUPABASE_URL')!, chaveDeServico(), {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});

Deno.serve(req => tratar(req, {
  origem: ORIGEM,
  async usuario(token) {
    const { data, error } = await admin.auth.getUser(token);
    return error ? null : data.user?.id ?? null;
  },
  rpc: (fn, args) => admin.rpc(fn, args),
  upload: (chave, bytes, mime, upsert) =>
    admin.storage.from(BUCKET).upload(chave, bytes, { contentType: mime, upsert, cacheControl: '300' }),
  async remover(chaves) { await admin.storage.from(BUCKET).remove(chaves); },
  depois(p) {
    // deno-lint-ignore no-explicit-any
    const er = (globalThis as any).EdgeRuntime;
    if (er?.waitUntil) er.waitUntil(p); else p.catch(() => {});
  }
}));
