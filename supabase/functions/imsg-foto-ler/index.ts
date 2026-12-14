// Guia da Duodécima · iMessage · Edge Function "imsg-foto-ler".
// Implantação: "Verify JWT" desligado (a sessão é validada aqui, com auth.getUser, e o pré-voo
// CORS precisa passar sem token).
import { tratar } from './logica.ts';
import { admin, assinar, usuario, prepararR2 } from './armazem.ts';

Deno.serve(async req => tratar(req, {
  origem: 'https://stsedd.github.io',
  usuario,
  rpc: (fn, args) => admin.rpc(fn, args),
  assinar,
  r2Ativo: await prepararR2().catch(() => false)
}));
