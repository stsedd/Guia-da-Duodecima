// Guia da Duodécima · iMessage · Edge Function TEMPORÁRIA "imsg-r2-migrar".
// Só atende quem manda o código guardado no Vault (cabeçalho x-codigo). Ações (JSON { acao }):
// - "situacao": confere se as chaves do R2 existem e abrem o bucket; conta o que ainda está no Supabase.
// - "migrar": copia cada arquivo do Supabase para o R2 (mesma chave), troca o provedor no banco e
//   apaga o original. Pode rodar de novo sem problema: só pega o que ainda está no Supabase.
// Depois da migração, esta função pode ser apagada.
import { admin, guardar, prepararR2, testarR2, baixarSupabase, BUCKET_SUPABASE } from './armazem.ts';

const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

Deno.serve(async req => {
  if (req.method !== 'POST') return json(405, { erro: 'Use POST.' });
  const { data: codigo } = await admin.rpc('imsg_migracao_codigo');
  if (!codigo || req.headers.get('x-codigo') !== codigo) return json(403, { erro: 'Código inválido.' });
  let acao = '';
  try { acao = String((await req.json())?.acao || ''); } catch (_) { /* vazio */ }
  const { data: situacaoChaves } = await admin.rpc('imsg_r2_situacao');
  const teste = await testarR2().catch(e => ({ ok: false, erro: String(e) }));
  const { data: pendentes } = await admin.rpc('imsg_no_supabase');
  if (acao !== 'migrar') return json(200, { chaves: situacaoChaves, r2: teste, no_supabase: (pendentes || []).length });
  if (!(await prepararR2()) || !teste.ok) return json(409, { erro: 'O R2 ainda não abre: confira as chaves.', r2: teste });

  const feitos: string[] = [], falhas: { id: string; motivo: string }[] = [];
  for (const p of (pendentes || []) as { tipo: string; id: string; chave: string; bytes: number }[]) {
    const bytes = await baixarSupabase(p.chave);
    if (!bytes) { falhas.push({ id: p.id, motivo: 'não achei o arquivo no Supabase' }); continue; }
    const mime = p.chave.endsWith('.png') ? 'image/png' : p.chave.endsWith('.jpg') ? 'image/jpeg' : 'image/webp';
    const cache = p.tipo === 'figurinha' ? 'private, max-age=31536000, immutable' : 'private, max-age=300';
    const up = await guardar('r2', p.chave, bytes, mime, true, cache);
    if (up.error) { falhas.push({ id: p.id, motivo: up.error.message || 'erro no R2' }); continue; }
    const { data: ok } = await admin.rpc('imsg_mover_para_r2', { tipo: p.tipo, item: p.id });
    if (!ok) { falhas.push({ id: p.id, motivo: 'banco não trocou o provedor' }); continue; }
    await admin.storage.from(BUCKET_SUPABASE).remove([p.chave]);
    feitos.push(p.id);
  }
  return json(200, { movidos: feitos.length, falhas });
});
