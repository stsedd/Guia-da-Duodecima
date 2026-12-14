// Guia da Duodécima · iMessage · Edge Function "imsg-push" (notificações no aparelho).
// Implantação: "Verify JWT" desligado — quem chama é o gatilho do banco, com o código interno do Vault.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { tratar } from './logica.ts';

function chaveDeServico(): string {
  const antiga = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (antiga) return antiga;
  try { return Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'))[0] as string; } catch (_) { return ''; }
}
const admin = createClient(Deno.env.get('SUPABASE_URL')!, chaveDeServico(), {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});

Deno.serve(req => tratar(req, { rpc: (fn, args) => admin.rpc(fn, args) }));
