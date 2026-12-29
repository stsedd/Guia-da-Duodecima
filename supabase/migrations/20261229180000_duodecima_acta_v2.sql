-- Acta Diurna · segunda versão (29/12/2026).
-- Menções que avisam, reações, citação, enquete, sequência de posts, post fixado, posts salvos, silenciar,
-- listas de seguidores, busca de posts e hashtags, em alta, sugestões, respostas aninhadas, descrição das
-- fotos e lista de convidados. As regras de anonimato continuam as mesmas: tudo guarda só o PERFIL, e
-- nenhuma tabela é lida direto pelo site.

-- ---------------------------------------------------------------- tabelas
alter table public.acta_posts add column if not exists cita_id bigint references public.acta_posts(id) on delete set null;
create index if not exists acta_posts_cita on public.acta_posts (cita_id) where cita_id is not null;
alter table public.acta_perfis add column if not exists fixado_id bigint references public.acta_posts(id) on delete set null;
alter table public.acta_midias add column if not exists descricao text not null default '' check (char_length(descricao) <= 300);
alter table public.acta_curtidas add column if not exists tipo text not null default 'curtir'
  check (tipo in ('curtir', 'louro', 'riso', 'luto', 'furia'));
alter table public.acta_notificacoes drop constraint if exists acta_notificacoes_tipo_check;
alter table public.acta_notificacoes add constraint acta_notificacoes_tipo_check
  check (tipo in ('curtida', 'resposta', 'repost', 'seguidor', 'mencao', 'citacao'));

create table if not exists public.acta_salvos (
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  post_id bigint not null references public.acta_posts(id) on delete cascade,
  em timestamptz not null default clock_timestamp(),
  primary key (perfil_id, post_id)
);
create index if not exists acta_salvos_lista on public.acta_salvos (perfil_id, em desc);

-- Silenciar: os posts somem da linha de quem silenciou e o silenciado não gera avisos. Ele não fica sabendo.
create table if not exists public.acta_silenciados (
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  silenciado_id uuid not null references public.acta_perfis(id) on delete cascade,
  em timestamptz not null default now(),
  primary key (perfil_id, silenciado_id),
  check (perfil_id <> silenciado_id)
);

create table if not exists public.acta_enquetes (
  post_id bigint primary key references public.acta_posts(id) on delete cascade,
  opcoes text[] not null check (cardinality(opcoes) between 2 and 4),
  encerra_em timestamptz not null
);
create table if not exists public.acta_votos (
  post_id bigint not null references public.acta_enquetes(post_id) on delete cascade,
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  opcao smallint not null check (opcao between 1 and 4),
  em timestamptz not null default now(),
  primary key (post_id, perfil_id)
);

do $$
declare t text;
begin
  foreach t in array array['acta_salvos', 'acta_silenciados', 'acta_enquetes', 'acta_votos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- ajudantes
create or replace function public.acta_silenciou(quem uuid, alvo uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.acta_silenciados s where s.perfil_id = quem and s.silenciado_id = alvo);
$$;

-- Texto sem acento e em minúsculas, para a busca.
create or replace function public.acta_norm(t text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(coalesce(t, '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');
$$;

create or replace function public.acta_fotos_json(post bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'largura', m.largura, 'altura', m.altura, 'descricao', m.descricao) order by m.ordem), '[]'::jsonb)
    from public.acta_midias m where m.post_id = post and m.estado = 'usado' and m.uso = 'post';
$$;

-- Enquete: os votos só aparecem para quem já votou, para o autor ou depois de encerrada.
create or replace function public.acta_enquete_json(post bigint, como uuid, autor uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e public.acta_enquetes; meu smallint; ver boolean;
begin
  select * into e from public.acta_enquetes where post_id = post;
  if not found then return null; end if;
  select v.opcao into meu from public.acta_votos v where v.post_id = post and v.perfil_id = como;
  ver := meu is not null or e.encerra_em <= now() or como = autor;
  return jsonb_build_object('encerra_em', e.encerra_em, 'encerrada', e.encerra_em <= now(), 'meu_voto', meu,
    'total', (select count(*) from public.acta_votos v where v.post_id = post),
    'opcoes', (select jsonb_agg(jsonb_build_object('n', o.n, 'texto', o.texto,
                 'votos', case when ver then (select count(*) from public.acta_votos v where v.post_id = post and v.opcao = o.n) end) order by o.n)
                 from unnest(e.opcoes) with ordinality o(texto, n)));
end $$;

create or replace function public.acta_reacoes_json(post bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.tipo, x.n), '{}'::jsonb)
    from (select c.tipo, count(*) as n from public.acta_curtidas c where c.post_id = post group by c.tipo) x;
$$;

create or replace function public.acta_post_json(p public.acta_posts, como uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  dono boolean := public.eh_dono();
  au public.acta_perfis;
  pai public.acta_posts;
  pai_au public.acta_perfis;
  ci public.acta_posts;
  ci_au public.acta_perfis;
  apagado boolean := p.apagado_em is not null;
  resp jsonb := null;
  cita jsonb := null;
  minha text;
begin
  select * into au from public.acta_perfis where id = p.perfil_id;
  if p.resposta_a is not null then
    select * into pai from public.acta_posts where id = p.resposta_a;
    if found then
      select * into pai_au from public.acta_perfis where id = pai.perfil_id;
      resp := jsonb_build_object('id', pai.id, 'arroba', pai_au.arroba, 'apagado', pai.apagado_em is not null);
    end if;
  end if;
  if p.cita_id is not null and (not apagado or dono) then
    select * into ci from public.acta_posts where id = p.cita_id;
    if found and ci.apagado_em is null and public.acta_visivel(ci, como, false) then
      select * into ci_au from public.acta_perfis where id = ci.perfil_id;
      cita := jsonb_build_object('id', ci.id, 'autor', public.acta_perfil_json(ci_au), 'texto', ci.texto, 'em', ci.criado_em,
                                 'fotos', public.acta_fotos_json(ci.id));
    else
      cita := jsonb_build_object('id', p.cita_id, 'oculto', true);
    end if;
  end if;
  select c.tipo into minha from public.acta_curtidas c where c.post_id = p.id and c.perfil_id = como;
  return jsonb_build_object(
    'id', p.id,
    'autor', public.acta_perfil_json(au),
    'texto', case when not apagado then p.texto when dono then coalesce((select a.texto from public.acta_apagados a where a.post_id = p.id), '') else '' end,
    'fotos', case when not apagado or dono then public.acta_fotos_json(p.id) else '[]'::jsonb end,
    'em', p.criado_em,
    'resposta_a', resp,
    'cita', cita,
    'enquete', case when not apagado or dono then public.acta_enquete_json(p.id, como, p.perfil_id) end,
    'sequencia', exists (select 1 from public.acta_posts x where x.resposta_a = p.id and x.perfil_id = p.perfil_id and x.apagado_em is null),
    'fixado', coalesce(au.fixado_id = p.id, false),
    'apagado', apagado,
    'apagado_pela_staff', case when dono then p.apagado_pela_staff end,
    'n_curtidas', (select count(*) from public.acta_curtidas c where c.post_id = p.id),
    'reacoes', public.acta_reacoes_json(p.id),
    'n_repostes', (select count(*) from public.acta_repostes r where r.post_id = p.id),
    'n_respostas', (select count(*) from public.acta_posts x join public.acta_perfis xa on xa.id = x.perfil_id
                     where x.resposta_a = p.id and x.apagado_em is null and xa.excluido_em is null),
    'eu_curti', minha is not null,
    'minha_reacao', minha,
    'eu_repostei', como is not null and exists (select 1 from public.acta_repostes r where r.post_id = p.id and r.perfil_id = como),
    'eu_salvei', como is not null and exists (select 1 from public.acta_salvos s where s.post_id = p.id and s.perfil_id = como),
    'meu', public.acta_posso_usar(p.perfil_id),
    'pode_apagar', not apagado and (public.acta_posso_usar(p.perfil_id) or public.eh_mestre())
  );
end $$;

-- Lugar de um post que não pode ser visto (apagado, ou de alguém bloqueado), para o fio não quebrar.
create or replace function public.acta_post_oculto(p public.acta_posts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'oculto', true, 'apagado', p.apagado_em is not null,
                            'resposta_a', case when p.resposta_a is not null then jsonb_build_object('id', p.resposta_a) end);
$$;

-- ---------------------------------------------------------------- avisos
create or replace function public.acta_notificar(para uuid, tipo text, de uuid, post bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if para is null or para = de then return; end if;
  if public.acta_bloqueado_por(para, de) or public.acta_silenciou(para, de) then return; end if;
  if tipo in ('curtida', 'repost', 'seguidor') and exists (
       select 1 from public.acta_notificacoes n where n.perfil_id = para and n.tipo = acta_notificar.tipo and n.de_perfil = de
          and n.post_id is not distinct from post and n.em > now() - interval '1 day') then
    return;   -- curtir e descurtir várias vezes não enche o sino
  end if;
  insert into public.acta_notificacoes (perfil_id, tipo, de_perfil, post_id) values (para, tipo, de, post);
end $$;

drop function if exists public.acta_notificacoes_de(uuid, bigint);
create or replace function public.acta_notificacoes_de(como uuid, antes bigint default null, filtro text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'tipo', n.tipo, 'em', n.em, 'lida', n.lida,
                                        'de', public.acta_perfil_json(dp),
                                        'reacao', case when n.tipo = 'curtida' then (select c.tipo from public.acta_curtidas c where c.post_id = n.post_id and c.perfil_id = n.de_perfil) end,
                                        'post', case when n.post_id is not null then jsonb_build_object('id', n.post_id, 'texto', left(n.texto, 140), 'apagado', n.apagado_em is not null) end)
                     order by n.id desc)
      from (select x.*, p.texto, p.apagado_em from public.acta_notificacoes x
              join public.acta_perfis d on d.id = x.de_perfil and d.excluido_em is null
              left join public.acta_posts p on p.id = x.post_id
             where x.perfil_id = como and (antes is null or x.id < antes)
               and (filtro is distinct from 'mencoes' or x.tipo in ('mencao', 'resposta', 'citacao'))
               and not public.acta_bloqueado_por(como, x.de_perfil) and not public.acta_silenciou(como, x.de_perfil)
             order by x.id desc limit 40) n
      join public.acta_perfis dp on dp.id = n.de_perfil
  ), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- linha do tempo
create or replace function public.acta_linha(como uuid, aba text default 'todos', antes timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare dono boolean;
begin
  perform public.acta_perfil_meu(como);
  dono := public.eh_dono();
  return coalesce((
    select jsonb_agg(jsonb_build_object('tipo', i.tipo, 'em', i.em,
                                        'por', case when i.por is not null then (select public.acta_perfil_json(pp) from public.acta_perfis pp where pp.id = i.por) end,
                                        'post', public.acta_post_json(p, como)) order by i.em desc)
      from (
        select u.* from (
          (select 'post'::text as tipo, p0.id as post_id, null::uuid as por, p0.criado_em as em
             from public.acta_posts p0
            where p0.resposta_a is null and (antes is null or p0.criado_em < antes)
              and (aba <> 'seguindo' or p0.perfil_id = como or exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = p0.perfil_id))
              and public.acta_visivel(p0, como, dono) and not public.acta_silenciou(como, p0.perfil_id)
            order by p0.criado_em desc limit 30)
          union all
          (select 'repost', r.post_id, r.perfil_id, r.em
             from public.acta_repostes r
             join public.acta_perfis rp on rp.id = r.perfil_id and rp.excluido_em is null
             join public.acta_posts p1 on p1.id = r.post_id
            where (antes is null or r.em < antes)
              and (aba <> 'seguindo' or r.perfil_id = como or exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = r.perfil_id))
              and not public.acta_bloqueado_por(como, r.perfil_id) and not public.acta_silenciou(como, r.perfil_id)
              and public.acta_visivel(p1, como, dono) and not public.acta_silenciou(como, p1.perfil_id)
            order by r.em desc limit 30)
        ) u order by u.em desc limit 30
      ) i
      join public.acta_posts p on p.id = i.post_id
  ), '[]'::jsonb);
end $$;

create or replace function public.acta_do_perfil(perfil uuid, como uuid, aba text default 'posts', antes timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare dono boolean;
begin
  perform public.acta_perfil_meu(como);
  dono := public.eh_dono();
  return coalesce((
    select jsonb_agg(jsonb_build_object('tipo', i.tipo, 'em', i.em,
                                        'por', case when i.tipo = 'repost' then (select public.acta_perfil_json(pp) from public.acta_perfis pp where pp.id = perfil) end,
                                        'post', public.acta_post_json(p, como)) order by i.em desc)
      from (
        select x.* from (
          select 'post'::text as tipo, p0.id as post_id, p0.criado_em as em
            from public.acta_posts p0
           where p0.perfil_id = perfil and public.acta_visivel(p0, como, dono)
             and case aba when 'respostas' then p0.resposta_a is not null
                          when 'midia' then exists (select 1 from public.acta_midias m where m.post_id = p0.id and m.estado = 'usado')
                          else p0.resposta_a is null end
          union all
          select 'repost', r.post_id, r.em from public.acta_repostes r join public.acta_posts p1 on p1.id = r.post_id
           where aba = 'posts' and r.perfil_id = perfil and public.acta_visivel(p1, como, dono)
        ) x
        where antes is null or x.em < antes
        order by x.em desc limit 30
      ) i
      join public.acta_posts p on p.id = i.post_id
  ), '[]'::jsonb);
end $$;

create or replace function public.acta_novos(como uuid, aba text default 'todos', depois timestamptz default null) returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  if depois is null then return 0; end if;
  return (select count(*) from public.acta_posts p
           where p.resposta_a is null and p.criado_em > depois and p.apagado_em is null and p.perfil_id <> como
             and (aba <> 'seguindo' or exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = p.perfil_id))
             and public.acta_visivel(p, como, false) and not public.acta_silenciou(como, p.perfil_id));
end $$;

-- O fio: os posts acima e TODAS as respostas abaixo (as respostas das respostas também), da mais antiga à
-- mais nova. O site monta a árvore por resposta_a.id.
create or replace function public.acta_fio(post bigint, como uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.acta_posts; dono boolean; acima jsonb := '[]'::jsonb; cur public.acta_posts; n int := 0;
begin
  perform public.acta_perfil_meu(como);
  dono := public.eh_dono();
  select * into p from public.acta_posts where id = post;
  if not found or not (public.acta_visivel(p, como, dono) or p.apagado_em is not null) then
    raise exception 'Post não encontrado.' using errcode = 'P0002';
  end if;
  cur := p;
  while cur.resposta_a is not null and n < 20 loop
    select * into cur from public.acta_posts where id = cur.resposta_a;
    exit when not found;
    acima := jsonb_build_array(case when public.acta_visivel(cur, como, dono) then public.acta_post_json(cur, como)
                                    else public.acta_post_oculto(cur) end) || acima;
    n := n + 1;
  end loop;
  return jsonb_build_object(
    'acima', acima,
    'post', case when public.acta_visivel(p, como, dono) then public.acta_post_json(p, como) else public.acta_post_oculto(p) end,
    'respostas', coalesce((
      with recursive abaixo as (
        select x.id, 1 as nivel from public.acta_posts x where x.resposta_a = p.id
        union all
        select x.id, a.nivel + 1 from public.acta_posts x join abaixo a on x.resposta_a = a.id where a.nivel < 25
      )
      select jsonb_agg(case when public.acta_visivel(r, como, dono) then public.acta_post_json(r, como) else public.acta_post_oculto(r) end
                       order by r.criado_em, r.id)
        from public.acta_posts r
       where r.id in (select y.id from abaixo a join public.acta_posts y on y.id = a.id order by y.criado_em, y.id limit 300)), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- postar
drop function if exists public.acta_postar(uuid, text, uuid[], bigint);
create or replace function public.acta_postar(como uuid, texto text, fotos uuid[] default '{}', responde bigint default null,
                                              cita bigint default null, descricoes text[] default '{}', enquete jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  eu public.acta_perfis; pai public.acta_posts; ci public.acta_posts; p public.acta_posts; t text := btrim(coalesce(texto, ''));
  fs uuid[] := coalesce(fotos, '{}'); i int; ops text[]; horas int; alvo uuid;
begin
  eu := public.acta_perfil_meu(como);
  if char_length(t) > 280 then raise exception 'O post passou de 280 caracteres.' using errcode = '22001'; end if;
  if cardinality(fs) > 5 then raise exception 'Cada post leva até 5 fotos.' using errcode = '22023'; end if;
  if cardinality(fs) <> (select count(distinct x) from unnest(fs) x) then raise exception 'Foto repetida no post.' using errcode = '22023'; end if;
  if t = '' and cardinality(fs) = 0 then raise exception 'Escreva algo ou escolha uma foto.' using errcode = '22023'; end if;
  if (select count(*) from public.acta_posts x join public.acta_donos d on d.perfil_id = x.perfil_id
       where d.jogador_id = auth.uid() and x.criado_em > now() - interval '10 minutes') >= 30 then
    raise exception 'Muitos posts seguidos. Espere alguns minutos.' using errcode = '54000';
  end if;
  if responde is not null then
    select * into pai from public.acta_posts where id = responde;
    if not found or pai.apagado_em is not null or not public.acta_visivel(pai, como, false) then raise exception 'Este post não está mais disponível.' using errcode = 'P0002'; end if;
    if public.acta_bloqueado_por(pai.perfil_id, como) then raise exception 'Você não pode responder a este perfil.' using errcode = '42501'; end if;
  end if;
  if cita is not null then
    select * into ci from public.acta_posts where id = cita;
    if not found or ci.apagado_em is not null or not public.acta_visivel(ci, como, false) then raise exception 'O post citado não está mais disponível.' using errcode = 'P0002'; end if;
    if public.acta_bloqueado_por(ci.perfil_id, como) then raise exception 'Você não pode citar posts deste perfil.' using errcode = '42501'; end if;
  end if;
  if enquete is not null and jsonb_typeof(enquete) = 'object' then
    if t = '' then raise exception 'Escreva a pergunta da enquete.' using errcode = '22023'; end if;
    if responde is not null or cardinality(fs) > 0 then raise exception 'A enquete vai num post novo, sem fotos.' using errcode = '22023'; end if;
    if jsonb_typeof(enquete->'opcoes') is distinct from 'array' then raise exception 'A enquete precisa de opções.' using errcode = '22023'; end if;
    select array_agg(btrim(o.v) order by o.n) into ops from jsonb_array_elements_text(enquete->'opcoes') with ordinality o(v, n) where btrim(o.v) <> '';
    if coalesce(cardinality(ops), 0) not between 2 and 4 then raise exception 'A enquete precisa de 2 a 4 opções.' using errcode = '22023'; end if;
    if exists (select 1 from unnest(ops) o where char_length(o) > 40) then raise exception 'Cada opção leva até 40 caracteres.' using errcode = '22023'; end if;
    horas := case when enquete->>'horas' in ('24', '72', '168') then (enquete->>'horas')::int else 24 end;
  end if;
  if cardinality(fs) > 0 and (select count(*) from public.acta_midias m
       where m.id = any(fs) and m.perfil_id = como and m.uso = 'post' and m.estado = 'pronto' and m.post_id is null) <> cardinality(fs) then
    raise exception 'Uma das fotos não terminou de enviar. Tente de novo.' using errcode = '22023';
  end if;
  insert into public.acta_posts (perfil_id, texto, resposta_a, cita_id, criado_em) values (como, t, responde, cita, clock_timestamp()) returning * into p;
  for i in 1 .. cardinality(fs) loop
    update public.acta_midias set estado = 'usado', post_id = p.id, ordem = i, descricao = left(btrim(coalesce(descricoes[i], '')), 300) where id = fs[i];
  end loop;
  if ops is not null then
    insert into public.acta_enquetes (post_id, opcoes, encerra_em) values (p.id, ops, now() + make_interval(hours => horas));
  end if;
  if responde is not null then perform public.acta_notificar(pai.perfil_id, 'resposta', como, p.id); end if;
  if cita is not null and ci.perfil_id is distinct from pai.perfil_id then perform public.acta_notificar(ci.perfil_id, 'citacao', como, p.id); end if;
  -- Menções: até 10 por post; quem já foi avisado pela resposta ou citação não recebe dois avisos.
  for alvo in
    select distinct x.id from (
      select lower(m[1]) as a from regexp_matches(t, '(?:^|[^A-Za-z0-9_/.@])@([A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)', 'g') m limit 10) q
      join public.acta_perfis x on lower(x.arroba) = q.a and x.excluido_em is null
     where x.id is distinct from pai.perfil_id and x.id is distinct from ci.perfil_id
  loop
    perform public.acta_notificar(alvo, 'mencao', como, p.id);
  end loop;
  return public.acta_post_json(p, como);
end $$;

-- Sequência: o primeiro post e as continuações, tudo ou nada. Fotos e enquete vão no primeiro.
create or replace function public.acta_postar_sequencia(como uuid, textos text[], fotos uuid[] default '{}', responde bigint default null,
                                                         cita bigint default null, descricoes text[] default '{}', enquete jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare primeiro jsonb; ultimo jsonb; i int; p public.acta_posts;
begin
  if coalesce(cardinality(textos), 0) not between 1 and 10 then raise exception 'A sequência leva de 1 a 10 posts.' using errcode = '22023'; end if;
  primeiro := public.acta_postar(como, textos[1], fotos, responde, cita, descricoes, enquete);
  ultimo := primeiro;
  for i in 2 .. cardinality(textos) loop
    ultimo := public.acta_postar(como, textos[i], '{}', (ultimo->>'id')::bigint);
  end loop;
  select * into p from public.acta_posts where id = (primeiro->>'id')::bigint;
  return public.acta_post_json(p, como);
end $$;

create or replace function public.acta_votar(como uuid, post bigint, opcao integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.acta_posts; e public.acta_enquetes;
begin
  perform public.acta_perfil_meu(como);
  select * into p from public.acta_posts where id = post;
  if not found or p.apagado_em is not null or not public.acta_visivel(p, como, false) then raise exception 'Este post não está mais disponível.' using errcode = 'P0002'; end if;
  if public.acta_bloqueado_por(p.perfil_id, como) then raise exception 'Você não pode votar nas enquetes deste perfil.' using errcode = '42501'; end if;
  select * into e from public.acta_enquetes where post_id = post;
  if not found then raise exception 'Este post não tem enquete.' using errcode = 'P0002'; end if;
  if e.encerra_em <= now() then raise exception 'Esta enquete já terminou.' using errcode = '22023'; end if;
  if opcao is null or opcao not between 1 and cardinality(e.opcoes) then raise exception 'Escolha uma das opções.' using errcode = '22023'; end if;
  insert into public.acta_votos (post_id, perfil_id, opcao) values (post, como, opcao) on conflict do nothing;
  if not found then raise exception 'Este perfil já votou nesta enquete.' using errcode = '23505'; end if;
  return jsonb_build_object('enquete', public.acta_enquete_json(post, como, p.perfil_id));
end $$;

-- ---------------------------------------------------------------- interações
drop function if exists public.acta_curtir(uuid, bigint, boolean);
create or replace function public.acta_curtir(como uuid, post bigint, ligar boolean default true, reacao text default 'curtir') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.acta_posts; nova boolean;
begin
  perform public.acta_perfil_meu(como);
  select * into p from public.acta_posts where id = post;
  if not found or p.apagado_em is not null or not public.acta_visivel(p, como, false) then raise exception 'Este post não está mais disponível.' using errcode = 'P0002'; end if;
  if ligar then
    if reacao is null or reacao not in ('curtir', 'louro', 'riso', 'luto', 'furia') then raise exception 'Reação desconhecida.' using errcode = '22023'; end if;
    if public.acta_bloqueado_por(p.perfil_id, como) then raise exception 'Você não pode reagir aos posts deste perfil.' using errcode = '42501'; end if;
    nova := not exists (select 1 from public.acta_curtidas c where c.post_id = post and c.perfil_id = como);
    insert into public.acta_curtidas (perfil_id, post_id, tipo) values (como, post, reacao)
    on conflict (post_id, perfil_id) do update set tipo = excluded.tipo;
    if nova then perform public.acta_notificar(p.perfil_id, 'curtida', como, post); end if;
  else
    delete from public.acta_curtidas where perfil_id = como and post_id = post;
  end if;
  return jsonb_build_object('eu_curti', ligar, 'minha_reacao', case when ligar then reacao end, 'reacoes', public.acta_reacoes_json(post),
                            'n_curtidas', (select count(*) from public.acta_curtidas c where c.post_id = post));
end $$;

create or replace function public.acta_salvar(como uuid, post bigint, ligar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.acta_posts;
begin
  perform public.acta_perfil_meu(como);
  if ligar then
    select * into p from public.acta_posts where id = post;
    if not found or p.apagado_em is not null or not public.acta_visivel(p, como, false) then raise exception 'Este post não está mais disponível.' using errcode = 'P0002'; end if;
    insert into public.acta_salvos (perfil_id, post_id) values (como, post) on conflict do nothing;
  else
    delete from public.acta_salvos where perfil_id = como and post_id = post;
  end if;
  return jsonb_build_object('eu_salvei', ligar);
end $$;

create or replace function public.acta_salvos_de(como uuid, antes timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  return coalesce((
    select jsonb_agg(jsonb_build_object('tipo', 'post', 'em', i.em, 'por', null, 'post', public.acta_post_json(p, como)) order by i.em desc)
      from (select s.post_id, s.em from public.acta_salvos s join public.acta_posts x on x.id = s.post_id
             where s.perfil_id = como and x.apagado_em is null and (antes is null or s.em < antes) and public.acta_visivel(x, como, false)
             order by s.em desc limit 30) i
      join public.acta_posts p on p.id = i.post_id), '[]'::jsonb);
end $$;

create or replace function public.acta_fixar(como uuid, post bigint, ligar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  if ligar then
    if not exists (select 1 from public.acta_posts p where p.id = post and p.perfil_id = como and p.apagado_em is null) then
      raise exception 'Só dá para fixar um post deste perfil.' using errcode = '42501';
    end if;
    update public.acta_perfis set fixado_id = post where id = como;
  else
    update public.acta_perfis set fixado_id = null where id = como and fixado_id = post;
  end if;
  return jsonb_build_object('fixado', ligar);
end $$;

create or replace function public.acta_silenciar(como uuid, alvo uuid, ligar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  if alvo = como then raise exception 'Um perfil não pode silenciar a si mesmo.' using errcode = '22023'; end if;
  if ligar then
    if not exists (select 1 from public.acta_perfis p where p.id = alvo and p.excluido_em is null) then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
    insert into public.acta_silenciados (perfil_id, silenciado_id) values (como, alvo) on conflict do nothing;
  else
    delete from public.acta_silenciados where perfil_id = como and silenciado_id = alvo;
  end if;
  return jsonb_build_object('silenciei', ligar);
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
  update public.acta_perfis set fixado_id = null where fixado_id = p.id;
  delete from public.acta_repostes where post_id = p.id;
  delete from public.acta_notificacoes where post_id = p.id;
end $$;

-- ---------------------------------------------------------------- perfis e busca
create or replace function public.acta_perfil(alvo text, como uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.acta_perfis; dono boolean; f public.acta_posts;
begin
  perform public.acta_exigir();
  if como is not null then perform public.acta_perfil_meu(como); end if;
  dono := public.eh_dono();
  select * into p from public.acta_perfis x
   where (x.id::text = alvo or lower(x.arroba) = lower(regexp_replace(coalesce(alvo, ''), '^@', '')))
     and (x.excluido_em is null or dono)
   order by x.excluido_em nulls first limit 1;
  if not found then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
  if p.fixado_id is not null then select * into f from public.acta_posts x where x.id = p.fixado_id and x.apagado_em is null; end if;
  return public.acta_perfil_json(p) || jsonb_build_object(
    'bio', p.bio, 'capa', p.capa_id, 'criado_em', p.criado_em,
    'fixado', case when f.id is not null and public.acta_visivel(f, como, false) then public.acta_post_json(f, como) end,
    'n_posts', (select count(*) from public.acta_posts x where x.perfil_id = p.id and x.apagado_em is null),
    'n_seguidores', (select count(*) from public.acta_seguindo s join public.acta_perfis sp on sp.id = s.seguidor where s.seguido = p.id and sp.excluido_em is null),
    'n_seguindo', (select count(*) from public.acta_seguindo s join public.acta_perfis sp on sp.id = s.seguido where s.seguidor = p.id and sp.excluido_em is null),
    'eu_sigo', como is not null and exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = p.id),
    'me_segue', como is not null and exists (select 1 from public.acta_seguindo s where s.seguidor = p.id and s.seguido = como),
    'bloqueei', como is not null and public.acta_bloqueado_por(como, p.id),
    'silenciei', como is not null and public.acta_silenciou(como, p.id),
    'meu', public.acta_posso_usar(p.id));
end $$;

create or replace function public.acta_buscar_perfis(termo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := public.acta_norm(btrim(regexp_replace(coalesce(termo, ''), '^\s*@', '')));
begin
  perform public.acta_exigir();
  if char_length(t) < 1 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(public.acta_perfil_json(p) || jsonb_build_object('bio', p.bio) order by p.oficial desc, p.arroba)
                     from (select * from public.acta_perfis x
                            where x.excluido_em is null and (starts_with(lower(x.arroba), t) or position(t in public.acta_norm(x.nome)) > 0)
                            order by x.oficial desc, x.arroba limit 20) p), '[]'::jsonb);
end $$;

-- lista: 'seguidores' ou 'seguindo'.
create or replace function public.acta_ligados(perfil uuid, como uuid, lista text default 'seguidores') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  return coalesce((
    select jsonb_agg(public.acta_perfil_json(p) || jsonb_build_object('bio', p.bio,
             'eu_sigo', exists (select 1 from public.acta_seguindo m where m.seguidor = como and m.seguido = p.id)) order by l.em desc)
      from (select case when lista = 'seguindo' then s.seguido else s.seguidor end as id, s.em from public.acta_seguindo s
             where case when lista = 'seguindo' then s.seguidor else s.seguido end = perfil
             order by s.em desc limit 300) l
      join public.acta_perfis p on p.id = l.id and p.excluido_em is null), '[]'::jsonb);
end $$;

-- Busca nos posts (e respostas). "#algo" procura a hashtag inteira; o resto procura o trecho, sem ligar para acento.
create or replace function public.acta_buscar_posts(como uuid, termo text, antes bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := public.acta_norm(btrim(coalesce(termo, ''))); tag boolean;
begin
  perform public.acta_perfil_meu(como);
  tag := t ~ '^#[[:alnum:]_]+$';
  if char_length(t) < 2 then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('tipo', 'post', 'em', p.criado_em, 'por', null, 'post', public.acta_post_json(p, como)) order by p.id desc)
      from (select x.* from public.acta_posts x
             where x.apagado_em is null and (antes is null or x.id < antes)
               and case when tag then public.acta_norm(x.texto) ~ ('(^|[^[:alnum:]_&])' || t || '($|[^[:alnum:]_])')
                        else position(t in public.acta_norm(x.texto)) > 0 end
               and public.acta_visivel(x, como, false)
             order by x.id desc limit 30) p), '[]'::jsonb);
end $$;

-- Coluna da direita: hashtags da semana (usadas em pelo menos 2 posts) e perfis para seguir.
create or replace function public.acta_descobrir(como uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  return jsonb_build_object(
    'em_alta', coalesce((select jsonb_agg(jsonb_build_object('tag', h.tag, 'n', h.n) order by h.n desc, h.tag)
      from (select min(m.t) as tag, count(distinct m.id) as n
              from (select x.id, (regexp_matches(x.texto, '(?:^|[^[:alnum:]_&])#([[:alnum:]_]{2,40})', 'g'))[1] as t
                      from (select * from public.acta_posts q where q.apagado_em is null and q.criado_em > now() - interval '7 days'
                             order by q.criado_em desc limit 1000) x
                     where public.acta_visivel(x, como, false)) m
             group by public.acta_norm(m.t) having count(distinct m.id) >= 2 order by 2 desc, 1 limit 5) h), '[]'::jsonb),
    'sugestoes', coalesce((select jsonb_agg(public.acta_perfil_json(p) order by p0.n desc, p0.oficial desc, p0.arroba)
      from (select x.id, x.oficial, x.arroba, (select count(*) from public.acta_seguindo s where s.seguido = x.id) as n from public.acta_perfis x
             where x.excluido_em is null and x.id <> como
               and not (not x.oficial and public.acta_posso_usar(x.id))
               and not exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = x.id)
               and not public.acta_bloqueado_por(como, x.id) and not public.acta_bloqueado_por(x.id, como) and not public.acta_silenciou(como, x.id)
             order by n desc, x.oficial desc, x.arroba limit 4) p0
      join public.acta_perfis p on p.id = p0.id), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- convidados (Donos)
create or replace function public.acta_adm_convidados(termo text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := public.acta_norm(btrim(regexp_replace(coalesce(termo, ''), '^\s*@', '')));
begin
  perform public.acta_exigir_dono();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'discord', x.discord_usuario, 'nome', x.nome_exibicao, 'convidado', x.convidado) order by x.convidado desc, x.discord_usuario)
      from (select pf.id, pf.discord_usuario, pf.nome_exibicao, c.jogador_id is not null as convidado
              from public.perfis pf left join public.acta_convidados c on c.jogador_id = pf.id
             where case when t = '' then c.jogador_id is not null
                        else pf.membro and (position(t in public.acta_norm(pf.discord_usuario)) > 0 or position(t in public.acta_norm(pf.nome_exibicao)) > 0) end
             order by pf.discord_usuario limit case when t = '' then 300 else 12 end) x), '[]'::jsonb);
end $$;

create or replace function public.acta_adm_convidar(jogador uuid, ligar boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_exigir_dono();
  if ligar then
    if not exists (select 1 from public.perfis p where p.id = jogador and p.membro) then raise exception 'Só membros do servidor podem ser convidados.' using errcode = '22023'; end if;
    insert into public.acta_convidados (jogador_id, convidado_por) values (jogador, auth.uid()) on conflict do nothing;
  else
    delete from public.acta_convidados where jogador_id = jogador;
  end if;
end $$;

-- ---------------------------------------------------------------- permissões
do $$
declare f text;
begin
  foreach f in array array[
    'acta_silenciou(uuid, uuid)', 'acta_norm(text)', 'acta_enquete_json(bigint, uuid, uuid)', 'acta_reacoes_json(bigint)',
    'acta_post_oculto(public.acta_posts)', 'acta_fotos_json(bigint)', 'acta_post_json(public.acta_posts, uuid)',
    'acta_notificar(uuid, text, uuid, bigint)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'acta_notificacoes_de(uuid, bigint, text)', 'acta_postar(uuid, text, uuid[], bigint, bigint, text[], jsonb)',
    'acta_postar_sequencia(uuid, text[], uuid[], bigint, bigint, text[], jsonb)', 'acta_votar(uuid, bigint, integer)',
    'acta_curtir(uuid, bigint, boolean, text)', 'acta_salvar(uuid, bigint, boolean)', 'acta_salvos_de(uuid, timestamptz)',
    'acta_fixar(uuid, bigint, boolean)', 'acta_silenciar(uuid, uuid, boolean)', 'acta_ligados(uuid, uuid, text)',
    'acta_buscar_posts(uuid, text, bigint)', 'acta_descobrir(uuid)', 'acta_adm_convidados(text)', 'acta_adm_convidar(uuid, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
