// Guia da Duodécima · Acta Diurna · Edge Function "acta-fotos" (envio e leitura das fotos).
// Implantação: "Verify JWT" desligado (a sessão é validada aqui, com auth.getUser, e o pré-voo
// CORS precisa passar sem token).
import { tratar } from './logica.ts';
import { admin, assinar, guardar, remover, usuario, prepararR2 } from './armazem.ts';

Deno.serve(async req => tratar(req, {
  origem: 'https://stsedd.github.io',
  r2Ativo: await prepararR2().catch(() => false),
  usuario,
  rpc: (fn, args) => admin.rpc(fn, args),
  // Fotos da Acta são públicas para quem tem acesso, mas o link continua assinado: cache de 1 dia no navegador.
  guardar: (chave, bytes, mime) => guardar('r2', chave, bytes, mime, false, 'private, max-age=86400'),
  remover: chaves => remover('r2', chaves),
  assinar: (chaves, segundos) => assinar('r2', chaves, segundos),
  depois(p) {
    // deno-lint-ignore no-explicit-any
    const er = (globalThis as any).EdgeRuntime;
    if (er?.waitUntil) er.waitUntil(p); else p.catch(() => {});
  }
}));
