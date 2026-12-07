-- Kits Divinos: prévia dos Donos (07/12/2026). A chave é inserida à parte, nunca neste arquivo.
create table if not exists public.kits_previa_config (
  id smallint primary key default 1 check (id = 1),
  chave text not null,
  nivel text not null default 'dono' check (nivel in ('dono', 'mestre', 'todos')),
  atualizado_em timestamptz not null default now()
);
alter table public.kits_previa_config enable row level security;
revoke all on public.kits_previa_config from public, anon, authenticated;

create or replace function public.kits_previa_chave() returns text
language sql stable security definer set search_path = '' as $$
  select c.chave from public.kits_previa_config c
  where c.id = 1 and (
    public.eh_dono()
    or (c.nivel = 'mestre' and public.eh_mestre())
    or (c.nivel = 'todos' and public.eh_membro())
  );
$$;
revoke execute on function public.kits_previa_chave() from public, anon;
grant execute on function public.kits_previa_chave() to authenticated;
