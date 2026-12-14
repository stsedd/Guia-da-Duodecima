-- iMessage: chaves do R2 no Vault + mudança única do Supabase Storage para o R2 (14/12/2026).
-- (Aplicadas em produção como "duodecima_imsg_r2_credenciais_vault" e "duodecima_imsg_mover_para_r2".)
-- As chaves entram pelo SQL Editor, sem passar por ninguém:
--   select vault.create_secret('<Access Key ID>', 'r2_access_key_id');
--   select vault.create_secret('<Secret Access Key>', 'r2_secret_access_key');

create or replace function public.imsg_r2_credenciais()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', (select decrypted_secret from vault.decrypted_secrets where name = 'r2_access_key_id' order by created_at desc limit 1),
    'segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'r2_secret_access_key' order by created_at desc limit 1));
$$;
revoke execute on function public.imsg_r2_credenciais() from public, anon, authenticated;
grant execute on function public.imsg_r2_credenciais() to service_role;

create or replace function public.imsg_r2_situacao()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id_salvo', exists (select 1 from vault.decrypted_secrets where name = 'r2_access_key_id' and length(btrim(decrypted_secret)) between 20 and 64),
    'segredo_salvo', exists (select 1 from vault.decrypted_secrets where name = 'r2_secret_access_key' and length(btrim(decrypted_secret)) between 40 and 128));
$$;
revoke execute on function public.imsg_r2_situacao() from public, anon, authenticated;

select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'imsg_migracao_codigo', 'Código da migração única Supabase → R2 do iMessage')
where not exists (select 1 from vault.secrets where name = 'imsg_migracao_codigo');

create or replace function public.imsg_migracao_codigo()
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'imsg_migracao_codigo' limit 1;
$$;
revoke execute on function public.imsg_migracao_codigo() from public, anon, authenticated;
grant execute on function public.imsg_migracao_codigo() to service_role;

create or replace function public.imsg_no_supabase()
returns table (tipo text, id uuid, chave text, bytes integer) language sql stable security definer set search_path = '' as $$
  select 'anexo', a.id, a.chave, a.bytes from public.imsg_anexos a where a.provedor = 'supabase'
  union all
  select 'figurinha', f.id, f.chave, f.bytes from public.imsg_figurinhas f where f.provedor = 'supabase';
$$;
revoke execute on function public.imsg_no_supabase() from public, anon, authenticated;
grant execute on function public.imsg_no_supabase() to service_role;

create or replace function public.imsg_mover_para_r2(tipo text, item uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare b integer;
begin
  if tipo = 'anexo' then
    update public.imsg_anexos set provedor = 'r2' where id = item and provedor = 'supabase' returning bytes into b;
  else
    update public.imsg_figurinhas set provedor = 'r2' where id = item and provedor = 'supabase' returning bytes into b;
  end if;
  if b is null then return false; end if;
  update public.imsg_cota_anexos set usados_bytes = greatest(0, usados_bytes - b) where provedor = 'supabase';
  update public.imsg_cota_anexos set usados_bytes = usados_bytes + b where provedor = 'r2';
  return true;
end $$;
revoke execute on function public.imsg_mover_para_r2(text, uuid) from public, anon, authenticated;
grant execute on function public.imsg_mover_para_r2(text, uuid) to service_role;

-- Nada novo no Supabase.
update public.imsg_cota_anexos set teto_bytes = 0 where provedor = 'supabase';
