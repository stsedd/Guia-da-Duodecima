-- Tabula Famae: retrato e capa vindos da ficha já salva na conta (30/12/2026).
-- O navegador do jogador monta as miniaturas dos personagens dele; o do Dono, as de todos que faltarem.
begin;

-- De qual retrato e capa saíram as imagens guardadas (para refazer só quando mudarem).
alter table public.tabula_vitrine add column if not exists marca text;

create or replace function public.tabula_marca(dados jsonb) returns text
language sql immutable set search_path = '' as $$
  select md5(concat_ws('|', coalesce(h->>'portraitUrl', ''), coalesce(h->>'bannerUrl', ''), coalesce(h->>'bannerPositionX', ''),
                       coalesce(h->>'bannerPositionY', ''), coalesce(h->>'bannerScale', '')))
    from (select dados->'history' as h) x;
$$;

-- Personagens cujo retrato ou capa mudou desde a última vez. Quem escondeu fica de fora.
create or replace function public.tabula_pendentes(so_meus boolean default true) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null or not public.eh_membro() then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'marca', public.tabula_marca(p.dados),
             'retrato', coalesce(p.dados#>>'{history,portraitUrl}', ''), 'capa', coalesce(p.dados#>>'{history,bannerUrl}', ''),
             'x', p.dados#>'{history,bannerPositionX}', 'y', p.dados#>'{history,bannerPositionY}', 'zoom', p.dados#>'{history,bannerScale}')
             order by p.jogador_id is distinct from auth.uid())
      from public.personagens p left join public.tabula_vitrine v on v.personagem_id = p.id
     where p.publico and p.excluido_em is null and p.ficha_salva_em is not null and coalesce(v.mostrar, true)
       and (p.jogador_id = auth.uid() or (not so_meus and exists (select 1 from public.papeis x where x.usuario_id = auth.uid() and x.papel = 'dono')))
       and v.marca is distinct from public.tabula_marca(p.dados)
       and (coalesce(p.dados#>>'{history,portraitUrl}', '') <> '' or coalesce(p.dados#>>'{history,bannerUrl}', '') <> ''
            or v.mini is not null or v.foto is not null or v.capa is not null)), '[]'::jsonb) end;
$$;

-- Guarda as imagens de um pendente. Só o jogador ou o Dono, e só se a ficha ainda for a mesma.
create or replace function public.tabula_vitrine_preencher(personagem uuid, marca text, mini text default null, foto text default null, capa text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.eh_membro() or not exists (
    select 1 from public.personagens p where p.id = personagem and p.excluido_em is null and (p.jogador_id = auth.uid()
      or exists (select 1 from public.papeis x where x.usuario_id = auth.uid() and x.papel = 'dono'))) then
    raise exception 'Só o jogador do personagem ou o Dono muda o retrato.' using errcode = '42501';
  end if;
  if not coalesce(public.tabula_imagem_ok(mini, 16000), true) or not coalesce(public.tabula_imagem_ok(foto, 160000), true)
     or not coalesce(public.tabula_imagem_ok(capa, 160000), true) then
    raise exception 'Imagem inválida.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.personagens p where p.id = personagem and public.tabula_marca(p.dados) = tabula_vitrine_preencher.marca) then return false; end if;
  insert into public.tabula_vitrine as v (personagem_id) values (personagem) on conflict (personagem_id) do nothing;
  update public.tabula_vitrine v set marca = tabula_vitrine_preencher.marca, atualizado_em = now(),
      mini = case when tabula_vitrine_preencher.mini is null then v.mini else nullif(tabula_vitrine_preencher.mini, '') end,
      foto = case when tabula_vitrine_preencher.foto is null then v.foto else nullif(tabula_vitrine_preencher.foto, '') end,
      capa = case when tabula_vitrine_preencher.capa is null then v.capa else nullif(tabula_vitrine_preencher.capa, '') end
   where v.personagem_id = personagem and v.mostrar;
  return found;
end $$;

-- Esconder também esquece a marca: ao mostrar de novo, as imagens voltam.
create or replace function public.tabula_vitrine_mostrar(personagem uuid, ligado boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.tabula_exigir_dono_da_ficha(personagem);
  insert into public.tabula_vitrine as v (personagem_id, mostrar) values (personagem, ligado)
  on conflict (personagem_id) do update set mostrar = excluded.mostrar, atualizado_em = now(), marca = null,
    nivel = case when excluded.mostrar then v.nivel end, mini = case when excluded.mostrar then v.mini end,
    foto = case when excluded.mostrar then v.foto end, capa = case when excluded.mostrar then v.capa end;
end $$;

-- O nível vem da ficha salva; o publicado pela ficha aberta fica de reserva.
create or replace function public.tabula_cartao(personagem uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.eh_membro() then (
    select jsonb_build_object('nivel', case when coalesce(v.mostrar, true) then coalesce(
                                case when p.ficha_salva_em is not null and p.dados->>'level' ~ '^[0-9]{1,3}$' then (p.dados->>'level')::integer end, v.nivel) end,
                              'foto', case when v.mostrar then v.foto end,
                              'capa', case when v.mostrar then v.capa end, 'mostrar', coalesce(v.mostrar, true),
                              'meu', p.jogador_id is not distinct from auth.uid())
      from public.personagens p left join public.tabula_vitrine v on v.personagem_id = p.id
     where p.id = personagem and p.publico and p.excluido_em is null) end;
$$;

revoke execute on function public.tabula_marca(jsonb) from public, anon, authenticated;
revoke execute on function public.tabula_pendentes(boolean), public.tabula_vitrine_preencher(uuid, text, text, text, text) from public, anon;
grant execute on function public.tabula_pendentes(boolean), public.tabula_vitrine_preencher(uuid, text, text, text, text) to authenticated;

commit;
