-- Acta Diurna · tirar a foto de perfil ou a capa (21/12/2026).
-- O perfil volta às iniciais (foto) ou ao fundo padrão (capa). A imagem antiga vira "descartado":
-- a limpeza de órfãs apaga do R2 e devolve a cota, como já acontece quando ela é trocada.
-- Contas oficiais: só os Donos, como na troca.
create or replace function public.acta_tirar_midia(perfil uuid, uso text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.acta_perfis; antiga uuid;
begin
  if uso not in ('avatar', 'capa') then raise exception 'Escolha a foto de perfil ou a capa.' using errcode = '22023'; end if;
  p := public.acta_perfil_meu(perfil);
  if p.oficial and not public.eh_dono() then raise exception 'Só os Donos mexem nas contas oficiais.' using errcode = '42501'; end if;
  select case when uso = 'avatar' then avatar_id else capa_id end into antiga from public.acta_perfis where id = p.id for update;
  if uso = 'avatar' then update public.acta_perfis set avatar_id = null where id = p.id;
  else update public.acta_perfis set capa_id = null where id = p.id; end if;
  if antiga is not null then update public.acta_midias set estado = 'descartado' where id = antiga; end if;
  return jsonb_build_object('perfil', p.id, 'uso', uso, 'tirada', antiga is not null);
end $$;

revoke execute on function public.acta_tirar_midia(uuid, text) from public, anon;
grant execute on function public.acta_tirar_midia(uuid, text) to authenticated;
