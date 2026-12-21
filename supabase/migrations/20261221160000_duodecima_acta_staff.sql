-- Acta Diurna: moderação pela Staff (21/12/2026).
-- No banco atual os papéis são 'mestre' e 'dono' (eh_admin = só Donos). Quem apaga qualquer post é a
-- Staff = Mestres e Donos (eh_mestre). Ver quem é o dono de cada perfil continua sendo só dos Donos.

create or replace function public.acta_acesso() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pode', public.acta_pode(), 'modo', case when public.eh_dono() then public.acta_modo() end,
                            'dono', public.eh_dono(), 'staff', public.eh_mestre());
$$;

create or replace function public.acta_post_json(p public.acta_posts, como uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  dono boolean := public.eh_dono();
  au public.acta_perfis;
  pai public.acta_posts;
  pai_au public.acta_perfis;
  apagado boolean := p.apagado_em is not null;
  resp jsonb := null;
begin
  select * into au from public.acta_perfis where id = p.perfil_id;
  if p.resposta_a is not null then
    select * into pai from public.acta_posts where id = p.resposta_a;
    if found then
      select * into pai_au from public.acta_perfis where id = pai.perfil_id;
      resp := jsonb_build_object('id', pai.id, 'arroba', pai_au.arroba, 'apagado', pai.apagado_em is not null);
    end if;
  end if;
  return jsonb_build_object(
    'id', p.id,
    'autor', public.acta_perfil_json(au),
    'texto', case when not apagado then p.texto when dono then coalesce((select a.texto from public.acta_apagados a where a.post_id = p.id), '') else '' end,
    'fotos', case when not apagado or dono then public.acta_fotos_json(p.id) else '[]'::jsonb end,
    'em', p.criado_em,
    'resposta_a', resp,
    'apagado', apagado,
    'apagado_pela_staff', case when dono then p.apagado_pela_staff end,
    'n_curtidas', (select count(*) from public.acta_curtidas c where c.post_id = p.id),
    'n_repostes', (select count(*) from public.acta_repostes r where r.post_id = p.id),
    'n_respostas', (select count(*) from public.acta_posts x join public.acta_perfis xa on xa.id = x.perfil_id
                     where x.resposta_a = p.id and x.apagado_em is null and xa.excluido_em is null),
    'eu_curti', como is not null and exists (select 1 from public.acta_curtidas c where c.post_id = p.id and c.perfil_id = como),
    'eu_repostei', como is not null and exists (select 1 from public.acta_repostes r where r.post_id = p.id and r.perfil_id = como),
    'meu', public.acta_posso_usar(p.perfil_id),
    'pode_apagar', not apagado and (public.acta_posso_usar(p.perfil_id) or public.eh_mestre())
  );
end $$;

create or replace function public.acta_apagar(post bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.acta_posts; meu boolean;
begin
  perform public.acta_exigir();
  select * into p from public.acta_posts where id = post for update;
  if not found or p.apagado_em is not null then return; end if;
  meu := public.acta_posso_usar(p.perfil_id);
  if not meu and not public.eh_mestre() then raise exception 'Você não pode apagar este post.' using errcode = '42501'; end if;
  insert into public.acta_apagados (post_id, texto) values (p.id, p.texto) on conflict (post_id) do nothing;
  update public.acta_posts set apagado_em = now(), texto = '', apagado_pela_staff = not meu where id = p.id;
  delete from public.acta_repostes where post_id = p.id;
  delete from public.acta_notificacoes where post_id = p.id;
end $$;
