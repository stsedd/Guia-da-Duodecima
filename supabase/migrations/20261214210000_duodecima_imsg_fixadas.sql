-- iMessage: conversas fixadas (14/12/2026).
-- Cada perfil fixa até 9 conversas (a dois ou grupos) no topo da lista. Fica no banco para valer
-- em todos os aparelhos. Só o próprio perfil vê e mexe; nada aparece para o outro lado.

create table if not exists public.imsg_fixadas (
  perfil_id uuid not null references public.imsg_perfis (id) on delete cascade,
  conversa_id uuid references public.imsg_conversas (id) on delete cascade,
  grupo_id uuid references public.imsg_grupos (id) on delete cascade,
  fixada_em timestamptz not null default now(),
  check ((conversa_id is null) <> (grupo_id is null))
);
create unique index if not exists imsg_fixadas_conversa on public.imsg_fixadas (perfil_id, conversa_id) where conversa_id is not null;
create unique index if not exists imsg_fixadas_grupo on public.imsg_fixadas (perfil_id, grupo_id) where grupo_id is not null;

alter table public.imsg_fixadas enable row level security;
revoke all on public.imsg_fixadas from public, anon, authenticated;

-- Fixar ou desafixar. Devolve a lista atualizada (a mesma de imsg_fixadas_de).
create or replace function public.imsg_fixar(perfil uuid, conversa uuid, grupo uuid, fixar boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if (conversa is null) = (grupo is null) then
    raise exception 'Escolha uma conversa.' using errcode = '22023';
  end if;
  if conversa is not null and not exists (select 1 from public.imsg_conversas c where c.id = conversa and (c.a = perfil or c.b = perfil)) then
    raise exception 'Esta conversa não é deste perfil.' using errcode = '42501';
  end if;
  if grupo is not null and not exists (select 1 from public.imsg_grupo_membros gm where gm.grupo_id = grupo and gm.perfil_id = perfil) then
    raise exception 'Este grupo não é deste perfil.' using errcode = '42501';
  end if;

  if fixar then
    if not exists (select 1 from public.imsg_fixadas f where f.perfil_id = perfil
                     and f.conversa_id is not distinct from conversa and f.grupo_id is not distinct from grupo) then
      if (select count(*) from public.imsg_fixadas f where f.perfil_id = perfil) >= 9 then
        raise exception 'Dá para fixar até 9 conversas. Desafixe uma antes.' using errcode = '22023';
      end if;
      insert into public.imsg_fixadas (perfil_id, conversa_id, grupo_id) values (perfil, conversa, grupo);
    end if;
  else
    delete from public.imsg_fixadas f where f.perfil_id = perfil
      and f.conversa_id is not distinct from conversa and f.grupo_id is not distinct from grupo;
  end if;
  return public.imsg_fixadas_de(perfil);
end $$;

-- Lista das fixadas do perfil, na ordem em que foram fixadas.
create or replace function public.imsg_fixadas_de(perfil uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  return coalesce((
    select jsonb_agg(jsonb_build_object('conversa', f.conversa_id, 'grupo', f.grupo_id, 'em', f.fixada_em) order by f.fixada_em)
      from public.imsg_fixadas f where f.perfil_id = perfil), '[]'::jsonb);
end $$;

revoke execute on function public.imsg_fixar(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.imsg_fixar(uuid, uuid, uuid, boolean) to authenticated;
revoke execute on function public.imsg_fixadas_de(uuid) from public, anon;
grant execute on function public.imsg_fixadas_de(uuid) to authenticated;
