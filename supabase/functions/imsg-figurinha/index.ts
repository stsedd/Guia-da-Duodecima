// Guia da Duodécima · iMessage · Edge Function "imsg-figurinha" (criar e ver figurinhas dos jogadores).
// Implantação: "Verify JWT" desligado (a sessão é validada aqui, com auth.getUser, e o pré-voo
// CORS precisa passar sem token).
import { tratar } from './logica.ts';
import { admin, guardar, remover, assinar, usuario, prepararR2 } from './armazem.ts';

Deno.serve(async req => tratar(req, {
  origem: 'https://stsedd.github.io',
  provedor: 'r2',
  r2Ativo: await prepararR2().catch(() => false),
  usuario,
  rpc: (fn, args) => admin.rpc(fn, args),
  guardar,
  remover,
  assinar,
  depois(p) {
    // deno-lint-ignore no-explicit-any
    const er = (globalThis as any).EdgeRuntime;
    if (er?.waitUntil) er.waitUntil(p); else p.catch(() => {});
  }
}));
