// Guia da Duodécima · iMessage · Edge Function "imsg-foto-ler".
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
  // deno-lint-ignore no-explicit-any
  assinar: (chaves, segundos) => admin.storage.from(BUCKET).createSignedUrls(chaves, segundos) as any
}));
