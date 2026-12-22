-- Acta Diurna · ponto no @ (21/12/2026).
-- Regra: de 2 a 16 caracteres, letras, números e ponto; o ponto não abre nem fecha o @ e não vem
-- dois seguidos (cs.augustus vale; .cs, cs. e cs..a não). Maiúsculas e minúsculas continuam iguais.
-- Os @ reservados (Principia e coortes) são comparados sem os pontos: ninguém registra "prin.cipia".
alter table public.acta_perfis drop constraint if exists acta_perfis_arroba_check;
alter table public.acta_perfis add constraint acta_perfis_arroba_check
  check (char_length(arroba) between 2 and 16 and arroba ~ '^[A-Za-z0-9]+(\.[A-Za-z0-9]+)*$');

create or replace function public.acta_validar_arroba(a text, ignorar uuid default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare x text := btrim(coalesce(a, ''));
begin
  x := regexp_replace(x, '^@', '');
  if char_length(x) not between 2 and 16 or x !~ '^[A-Za-z0-9]+(\.[A-Za-z0-9]+)*$' then
    raise exception 'O @ precisa ter de 2 a 16 caracteres: letras, números e ponto (o ponto não pode abrir, fechar nem vir repetido).' using errcode = '22023';
  end if;
  if exists (select 1 from public.acta_reservados r where r.arroba = lower(replace(x, '.', '')))
     and not exists (select 1 from public.acta_perfis p where p.id = ignorar and lower(p.arroba) = lower(x)) then
    raise exception 'Este @ é reservado.' using errcode = '23505';
  end if;
  if exists (select 1 from public.acta_perfis p where lower(p.arroba) = lower(x) and p.excluido_em is null and p.id is distinct from ignorar) then
    raise exception 'Este @ já está em uso.' using errcode = '23505';
  end if;
  return x;
end $$;
