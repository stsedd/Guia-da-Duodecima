-- Acta Diurna: a rede social da Legião (21/12/2026).
--
-- O que é: perfis livres (até 10 por jogador), posts de até 280 caracteres com até 5 fotos, linha do
-- tempo (Todos e Seguindo), curtir, responder, repostar, seguir, bloquear, denunciar e notificações.
--
-- Anonimato (o ponto mais importante): ninguém sabe de quem é um perfil, só o próprio jogador e os Donos.
-- - O dono de cada perfil fica em acta_donos, que nenhum jogador lê.
-- - Posts, curtidas, reposts, seguidores e notificações guardam só o PERFIL, nunca o jogador.
-- - As chaves das fotos não levam nenhuma identificação (acta/<uuid>.webp).
-- - Nenhuma tabela da Acta é lida direto pelo site: tudo passa pelas funções acta_*, que conferem a
--   permissão e devolvem só o que é público. O campo "meu" de um post só diz ao próprio dono que é dele.
--
-- Acesso (lançamento escondido): config.acta_acesso = 'desligada' | 'donos' | 'convidados' | 'membros'.
-- Começa em 'donos'. 'convidados' = Donos + as contas em acta_convidados. Os Donos sempre entram,
-- menos com a Acta desligada.
--
-- Moderação: o autor apaga os próprios posts; a Staff (Mestres e Donos) apaga qualquer um. O texto apagado
-- fica em acta_apagados, e os Donos continuam vendo os posts apagados (marcados como apagados).
-- Só os Donos veem de quem é cada perfil e recebem as denúncias.
--
-- Contas oficiais (Principia e as cinco coortes): perfis com oficial = true e sem dono. Por enquanto só os
-- Donos postam por elas; acta_gestores fica pronta para os Donos liberarem jogadores depois.
--
-- Fotos: Cloudflare R2, pelas Edge Functions acta-foto-enviar e acta-foto-ler, com a mesma cota do
-- iMessage (imsg_cota_anexos, linha 'r2'). As funções acta_midia_* só aceitam a chave de serviço.

-- ---------------------------------------------------------------- configuração
insert into public.config (chave, valor) values ('acta_acesso', 'donos')
on conflict (chave) do nothing;

-- ---------------------------------------------------------------- tabelas
create table if not exists public.acta_convidados (
  jogador_id uuid primary key references public.perfis(id) on delete cascade,
  convidado_por uuid references public.perfis(id) on delete set null,
  convidado_em timestamptz not null default now()
);

create table if not exists public.acta_perfis (
  id uuid primary key default gen_random_uuid(),
  arroba text not null check (arroba ~ '^[A-Za-z0-9]{2,16}$'),
  nome text not null check (char_length(btrim(nome)) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar_id uuid,
  capa_id uuid,
  oficial boolean not null default false,
  criado_em timestamptz not null default now(),
  arroba_trocado_em timestamptz,
  excluido_em timestamptz
);
-- @ sem diferenciar maiúsculas; um @ de perfil excluído volta a ficar livre.
create unique index if not exists acta_perfis_arroba on public.acta_perfis (lower(arroba)) where excluido_em is null;

-- De quem é cada perfil pessoal. Só o próprio jogador (pelas funções) e os Donos chegam aqui.
create table if not exists public.acta_donos (
  perfil_id uuid primary key references public.acta_perfis(id) on delete cascade,
  jogador_id uuid not null references public.perfis(id) on delete cascade,
  personagem_id uuid references public.personagens(id) on delete set null   -- de qual personagem é (opcional, privado)
);
create index if not exists acta_donos_jogador on public.acta_donos (jogador_id);

-- Quem pode postar por uma conta oficial (além dos Donos). Liberado conta por conta pelos Donos.
create table if not exists public.acta_gestores (
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  jogador_id uuid not null references public.perfis(id) on delete cascade,
  liberado_por uuid references public.perfis(id) on delete set null,
  liberado_em timestamptz not null default now(),
  primary key (perfil_id, jogador_id)
);

-- @ que ninguém pode pegar (as contas oficiais e alguns nomes da casa).
create table if not exists public.acta_reservados (
  arroba text primary key check (arroba = lower(arroba))
);
insert into public.acta_reservados (arroba) values
  ('principia'), ('primeiracoorte'), ('segundacoorte'), ('terceiracoorte'), ('quartacoorte'), ('quintacoorte'),
  ('acta'), ('actadiurna'), ('staff'), ('admin'), ('dono'), ('donos'), ('legiao'), ('duodecima'), ('pretor'), ('pretoria')
on conflict do nothing;

create table if not exists public.acta_posts (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  texto text not null default '' check (char_length(texto) <= 280),
  resposta_a bigint references public.acta_posts(id) on delete set null,
  criado_em timestamptz not null default now(),
  apagado_em timestamptz,
  apagado_pela_staff boolean not null default false
);
create index if not exists acta_posts_linha on public.acta_posts (criado_em desc) where resposta_a is null;
create index if not exists acta_posts_perfil on public.acta_posts (perfil_id, criado_em desc);
create index if not exists acta_posts_resposta on public.acta_posts (resposta_a, criado_em) where resposta_a is not null;

-- Texto dos posts apagados: some para todos e fica só para os Donos.
create table if not exists public.acta_apagados (
  post_id bigint primary key references public.acta_posts(id) on delete cascade,
  texto text not null,
  apagado_em timestamptz not null default now()
);

create table if not exists public.acta_midias (
  id uuid primary key default gen_random_uuid(),
  jogador_id uuid not null references public.perfis(id) on delete cascade,
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  uso text not null check (uso in ('post', 'avatar', 'capa')),
  post_id bigint references public.acta_posts(id) on delete set null,
  ordem smallint,
  provedor text not null default 'r2' check (provedor = 'r2'),
  chave text not null unique check (chave ~ '^acta/[0-9a-f-]{36}\.(webp|jpg|png)$'),
  bytes integer not null check (bytes between 1 and 307200),
  mime text not null check (mime in ('image/webp', 'image/jpeg', 'image/png')),
  largura integer not null check (largura between 1 and 4096),
  altura integer not null check (altura between 1 and 4096),
  -- reservado (antes de subir) → pronto (no R2, esperando o post) → usado (no post, na foto ou na capa)
  -- descartado = trocada por outra foto de perfil/capa: a função apaga do R2 e devolve a cota.
  estado text not null default 'reservado' check (estado in ('reservado', 'pronto', 'usado', 'descartado')),
  idem uuid not null,
  criado_em timestamptz not null default now(),
  unique (jogador_id, idem)
);
create index if not exists acta_midias_post on public.acta_midias (post_id, ordem) where post_id is not null;
create index if not exists acta_midias_limpeza on public.acta_midias (criado_em) where estado in ('reservado', 'pronto', 'descartado');

alter table public.acta_perfis add constraint acta_perfis_avatar_fk foreign key (avatar_id) references public.acta_midias(id) on delete set null;
alter table public.acta_perfis add constraint acta_perfis_capa_fk foreign key (capa_id) references public.acta_midias(id) on delete set null;

create table if not exists public.acta_curtidas (
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  post_id bigint not null references public.acta_posts(id) on delete cascade,
  em timestamptz not null default now(),
  primary key (post_id, perfil_id)
);
create table if not exists public.acta_repostes (
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  post_id bigint not null references public.acta_posts(id) on delete cascade,
  em timestamptz not null default now(),
  primary key (post_id, perfil_id)
);
create index if not exists acta_repostes_linha on public.acta_repostes (em desc);
create index if not exists acta_repostes_perfil on public.acta_repostes (perfil_id, em desc);

create table if not exists public.acta_seguindo (
  seguidor uuid not null references public.acta_perfis(id) on delete cascade,
  seguido uuid not null references public.acta_perfis(id) on delete cascade,
  em timestamptz not null default now(),
  primary key (seguidor, seguido),
  check (seguidor <> seguido)
);
create index if not exists acta_seguindo_seguido on public.acta_seguindo (seguido);

-- perfil_id bloqueou bloqueado_id: os posts do bloqueado somem para quem bloqueou, e o bloqueado não
-- consegue seguir, curtir, responder nem repostar os posts de quem bloqueou.
create table if not exists public.acta_bloqueios (
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,
  bloqueado_id uuid not null references public.acta_perfis(id) on delete cascade,
  em timestamptz not null default now(),
  primary key (perfil_id, bloqueado_id),
  check (perfil_id <> bloqueado_id)
);

create table if not exists public.acta_denuncias (
  id bigint generated always as identity primary key,
  denunciante_perfil uuid references public.acta_perfis(id) on delete set null,
  denunciante_jogador uuid references public.perfis(id) on delete set null,
  alvo_perfil uuid not null references public.acta_perfis(id) on delete cascade,
  post_id bigint references public.acta_posts(id) on delete set null,
  motivo text not null check (char_length(btrim(motivo)) between 1 and 500),
  criada_em timestamptz not null default now(),
  resolvida_em timestamptz,
  resolvida_por uuid references public.perfis(id) on delete set null
);

create table if not exists public.acta_notificacoes (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.acta_perfis(id) on delete cascade,     -- quem recebe
  tipo text not null check (tipo in ('curtida', 'resposta', 'repost', 'seguidor')),
  de_perfil uuid not null references public.acta_perfis(id) on delete cascade,
  post_id bigint references public.acta_posts(id) on delete cascade,
  em timestamptz not null default now(),
  lida boolean not null default false
);
create index if not exists acta_notificacoes_perfil on public.acta_notificacoes (perfil_id, id desc);
create index if not exists acta_notificacoes_nao_lidas on public.acta_notificacoes (perfil_id) where not lida;

-- Nenhuma tabela é lida direto pelo site.
do $$
declare t text;
begin
  foreach t in array array['acta_convidados', 'acta_perfis', 'acta_donos', 'acta_gestores', 'acta_reservados', 'acta_posts',
                           'acta_apagados', 'acta_midias', 'acta_curtidas', 'acta_repostes', 'acta_seguindo', 'acta_bloqueios',
                           'acta_denuncias', 'acta_notificacoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Contas oficiais.
insert into public.acta_perfis (arroba, nome, bio, oficial)
select v.arroba, v.nome, v.bio, true
  from (values ('principia', 'Principia', 'Conta oficial da Principia da Legio XII Fulminata.'),
               ('primeiracoorte', 'Primeira Coorte', 'Conta oficial da Primeira Coorte.'),
               ('segundacoorte', 'Segunda Coorte', 'Conta oficial da Segunda Coorte.'),
               ('terceiracoorte', 'Terceira Coorte', 'Conta oficial da Terceira Coorte.'),
               ('quartacoorte', 'Quarta Coorte', 'Conta oficial da Quarta Coorte.'),
               ('quintacoorte', 'Quinta Coorte', 'Conta oficial da Quinta Coorte.')) v(arroba, nome, bio)
 where not exists (select 1 from public.acta_perfis p where lower(p.arroba) = v.arroba and p.excluido_em is null);

-- ---------------------------------------------------------------- acesso
create or replace function public.acta_modo() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select valor from public.config where chave = 'acta_acesso'), 'desligada');
$$;

-- A conta atual (auth.uid()) pode usar a Acta?
create or replace function public.acta_pode() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare m text := public.acta_modo();
begin
  if auth.uid() is null or m = 'desligada' then return false; end if;
  if public.eh_dono() then return true; end if;
  if not public.eh_membro() then return false; end if;
  if m = 'membros' then return true; end if;
  if m = 'convidados' then return exists (select 1 from public.acta_convidados where jogador_id = auth.uid()); end if;
  return false;
end $$;

create or replace function public.acta_exigir() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Entre com o Discord primeiro.' using errcode = '28000'; end if;
  if not public.acta_pode() then raise exception 'A Acta Diurna ainda não está aberta para você.' using errcode = '42501'; end if;
end $$;

-- O site pergunta isto para mostrar (ou não) o ícone.
create or replace function public.acta_acesso() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pode', public.acta_pode(), 'modo', case when public.eh_dono() then public.acta_modo() end,
                            'dono', public.eh_dono(), 'staff', public.eh_mestre());
$$;

-- Este perfil pode ser usado pela conta atual? (dono do perfil pessoal; Donos e gestores nas oficiais)
create or replace function public.acta_posso_usar(perfil uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.acta_perfis p
     where p.id = perfil and p.excluido_em is null
       and (exists (select 1 from public.acta_donos d where d.perfil_id = p.id and d.jogador_id = auth.uid())
            or (p.oficial and (public.eh_dono() or exists (select 1 from public.acta_gestores g where g.perfil_id = p.id and g.jogador_id = auth.uid())))));
$$;

create or replace function public.acta_perfil_meu(perfil uuid) returns public.acta_perfis
language plpgsql stable security definer set search_path = '' as $$
declare r public.acta_perfis;
begin
  perform public.acta_exigir();
  if perfil is null or not public.acta_posso_usar(perfil) then
    raise exception 'Este perfil da Acta não é seu.' using errcode = '42501';
  end if;
  select * into r from public.acta_perfis where id = perfil;
  return r;
end $$;

-- ---------------------------------------------------------------- formatos de saída
-- Perfil público: nunca leva o dono.
create or replace function public.acta_perfil_json(p public.acta_perfis) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'arroba', p.arroba, 'nome', p.nome, 'avatar', p.avatar_id, 'oficial', p.oficial,
                            'excluido', p.excluido_em is not null);
$$;

create or replace function public.acta_fotos_json(post bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'largura', m.largura, 'altura', m.altura) order by m.ordem), '[]'::jsonb)
    from public.acta_midias m where m.post_id = post and m.estado = 'usado' and m.uso = 'post';
$$;

-- Post visto por "como" (perfil escolhido de quem está olhando). Donos veem o texto dos apagados.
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

-- O post aparece para quem olha como "como"? (apagados e de perfil excluído só para Donos; bloqueados somem)
create or replace function public.acta_visivel(p public.acta_posts, como uuid, dono boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select (dono or (p.apagado_em is null and not exists (select 1 from public.acta_perfis a where a.id = p.perfil_id and a.excluido_em is not null)))
     and (como is null or not exists (select 1 from public.acta_bloqueios b where b.perfil_id = como and b.bloqueado_id = p.perfil_id));
$$;

-- ---------------------------------------------------------------- perfis
create or replace function public.acta_validar_arroba(a text, ignorar uuid default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare x text := btrim(coalesce(a, ''));
begin
  x := regexp_replace(x, '^@', '');
  if x !~ '^[A-Za-z0-9]{2,16}$' then
    raise exception 'O @ precisa ter de 2 a 16 caracteres, só letras e números.' using errcode = '22023';
  end if;
  if exists (select 1 from public.acta_reservados r where r.arroba = lower(x))
     and not exists (select 1 from public.acta_perfis p where p.id = ignorar and lower(p.arroba) = lower(x)) then
    raise exception 'Este @ é reservado.' using errcode = '23505';
  end if;
  if exists (select 1 from public.acta_perfis p where lower(p.arroba) = lower(x) and p.excluido_em is null and p.id is distinct from ignorar) then
    raise exception 'Este @ já está em uso.' using errcode = '23505';
  end if;
  return x;
end $$;

create or replace function public.acta_meus() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_exigir();
  return coalesce((
    select jsonb_agg(public.acta_perfil_json(p) || jsonb_build_object(
             'bio', p.bio, 'capa', p.capa_id, 'criado_em', p.criado_em, 'personagem', d.personagem_id,
             'arroba_trocado_em', p.arroba_trocado_em,
             'nao_lidas', (select count(*) from public.acta_notificacoes n where n.perfil_id = p.id and not n.lida))
             order by p.oficial, p.criado_em)
      from public.acta_perfis p
      left join public.acta_donos d on d.perfil_id = p.id
     where p.excluido_em is null and public.acta_posso_usar(p.id)), '[]'::jsonb);
end $$;

create or replace function public.acta_criar_perfil(arroba text, nome text, bio text default '', personagem uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a text; p public.acta_perfis;
begin
  perform public.acta_exigir();
  if (select count(*) from public.acta_donos d join public.acta_perfis x on x.id = d.perfil_id
       where d.jogador_id = auth.uid() and x.excluido_em is null) >= 10 then
    raise exception 'Cada jogador pode ter até 10 perfis na Acta.' using errcode = '54000';
  end if;
  if char_length(btrim(coalesce(nome, ''))) not between 1 and 40 then raise exception 'O nome precisa ter de 1 a 40 caracteres.' using errcode = '22023'; end if;
  if char_length(coalesce(bio, '')) > 160 then raise exception 'A bio passou de 160 caracteres.' using errcode = '22023'; end if;
  if personagem is not null and not exists (select 1 from public.personagens pe where pe.id = personagem and pe.jogador_id = auth.uid() and pe.excluido_em is null) then
    raise exception 'Este personagem não é seu.' using errcode = '42501';
  end if;
  a := public.acta_validar_arroba(arroba);
  begin
    insert into public.acta_perfis (arroba, nome, bio) values (a, btrim(nome), coalesce(bio, '')) returning * into p;
  exception when unique_violation then
    raise exception 'Este @ já está em uso.' using errcode = '23505';
  end;
  insert into public.acta_donos (perfil_id, jogador_id, personagem_id) values (p.id, auth.uid(), personagem);
  return public.acta_perfil_json(p) || jsonb_build_object('bio', p.bio, 'capa', p.capa_id, 'criado_em', p.criado_em, 'personagem', personagem, 'nao_lidas', 0);
end $$;

-- O @ só muda uma vez a cada 30 dias (contas oficiais: só os Donos mexem, sem prazo).
create or replace function public.acta_editar_perfil(perfil uuid, arroba text, nome text, bio text, personagem uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.acta_perfis; a text;
begin
  p := public.acta_perfil_meu(perfil);
  if p.oficial and not public.eh_dono() then raise exception 'Só os Donos editam as contas oficiais.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(nome, ''))) not between 1 and 40 then raise exception 'O nome precisa ter de 1 a 40 caracteres.' using errcode = '22023'; end if;
  if char_length(coalesce(bio, '')) > 160 then raise exception 'A bio passou de 160 caracteres.' using errcode = '22023'; end if;
  a := public.acta_validar_arroba(arroba, p.id);
  if a <> p.arroba then
    if not p.oficial and p.arroba_trocado_em is not null and p.arroba_trocado_em > now() - interval '30 days' then
      raise exception 'O @ só pode ser trocado uma vez a cada 30 dias. Próxima troca liberada em %.',
        to_char((p.arroba_trocado_em + interval '30 days') at time zone 'America/Sao_Paulo', 'DD/MM') using errcode = '54000';
    end if;
  end if;
  if not p.oficial then
    if personagem is not null and not exists (select 1 from public.personagens pe where pe.id = personagem and pe.jogador_id = auth.uid() and pe.excluido_em is null) then
      raise exception 'Este personagem não é seu.' using errcode = '42501';
    end if;
    update public.acta_donos set personagem_id = personagem where perfil_id = p.id;
  end if;
  begin
    update public.acta_perfis set arroba = a, nome = btrim(acta_editar_perfil.nome), bio = coalesce(acta_editar_perfil.bio, ''),
           arroba_trocado_em = case when a <> p.arroba then now() else arroba_trocado_em end
     where id = p.id returning * into p;
  exception when unique_violation then
    raise exception 'Este @ já está em uso.' using errcode = '23505';
  end;
  return public.acta_perfil_json(p) || jsonb_build_object('bio', p.bio, 'capa', p.capa_id, 'criado_em', p.criado_em,
           'personagem', (select personagem_id from public.acta_donos where perfil_id = p.id), 'arroba_trocado_em', p.arroba_trocado_em);
end $$;

-- Excluir um perfil: some para todos (posts junto). Os Donos continuam vendo.
create or replace function public.acta_excluir_perfil(perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.acta_perfis;
begin
  p := public.acta_perfil_meu(perfil);
  if p.oficial then raise exception 'As contas oficiais não podem ser excluídas por aqui.' using errcode = '42501'; end if;
  update public.acta_perfis set excluido_em = now() where id = p.id;
  delete from public.acta_seguindo where seguidor = p.id or seguido = p.id;
  delete from public.acta_repostes where perfil_id = p.id;
  delete from public.acta_curtidas where perfil_id = p.id;
end $$;

-- Página de um perfil (por @ ou id), vista como "como".
create or replace function public.acta_perfil(alvo text, como uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.acta_perfis; dono boolean;
begin
  perform public.acta_exigir();
  if como is not null then perform public.acta_perfil_meu(como); end if;
  dono := public.eh_dono();
  select * into p from public.acta_perfis x
   where (x.id::text = alvo or lower(x.arroba) = lower(regexp_replace(coalesce(alvo, ''), '^@', '')))
     and (x.excluido_em is null or dono)
   order by x.excluido_em nulls first limit 1;
  if not found then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
  return public.acta_perfil_json(p) || jsonb_build_object(
    'bio', p.bio, 'capa', p.capa_id, 'criado_em', p.criado_em,
    'n_posts', (select count(*) from public.acta_posts x where x.perfil_id = p.id and x.apagado_em is null),
    'n_seguidores', (select count(*) from public.acta_seguindo s join public.acta_perfis sp on sp.id = s.seguidor where s.seguido = p.id and sp.excluido_em is null),
    'n_seguindo', (select count(*) from public.acta_seguindo s join public.acta_perfis sp on sp.id = s.seguido where s.seguidor = p.id and sp.excluido_em is null),
    'eu_sigo', como is not null and exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = p.id),
    'me_segue', como is not null and exists (select 1 from public.acta_seguindo s where s.seguidor = p.id and s.seguido = como),
    'bloqueei', como is not null and exists (select 1 from public.acta_bloqueios b where b.perfil_id = como and b.bloqueado_id = p.id),
    'meu', public.acta_posso_usar(p.id));
end $$;

-- Busca de perfis por @ ou nome (para achar quem seguir).
create or replace function public.acta_buscar_perfis(termo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := lower(btrim(regexp_replace(coalesce(termo, ''), '^@', '')));
begin
  perform public.acta_exigir();
  if char_length(t) < 1 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(public.acta_perfil_json(p) || jsonb_build_object('bio', p.bio) order by p.oficial desc, p.arroba)
                     from (select * from public.acta_perfis x
                            where x.excluido_em is null and (lower(x.arroba) like t || '%' or lower(x.nome) like '%' || t || '%')
                            order by x.oficial desc, x.arroba limit 20) p), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- linha do tempo
-- aba: 'todos' | 'seguindo'. Itens: posts (sem as respostas) e reposts, do mais novo ao mais velho.
-- Página de 30; "antes" = o "em" do último item recebido.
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
        select x.* from (
          select 'post'::text as tipo, p0.id as post_id, null::uuid as por, p0.criado_em as em
            from public.acta_posts p0
           where p0.resposta_a is null
             and (aba <> 'seguindo' or p0.perfil_id = como or exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = p0.perfil_id))
          union all
          select 'repost', r.post_id, r.perfil_id, r.em
            from public.acta_repostes r
            join public.acta_perfis rp on rp.id = r.perfil_id and rp.excluido_em is null
           where (aba <> 'seguindo' or r.perfil_id = como or exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = r.perfil_id))
             and not exists (select 1 from public.acta_bloqueios b where b.perfil_id = como and b.bloqueado_id = r.perfil_id)
        ) x
        where antes is null or x.em < antes
        order by x.em desc
        limit 60
      ) i
      join public.acta_posts p on p.id = i.post_id
     where public.acta_visivel(p, como, dono)
  ), '[]'::jsonb);
end $$;

-- Posts de um perfil: aba 'posts' (posts e reposts), 'respostas' ou 'midia'.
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
           where p0.perfil_id = perfil
             and case aba when 'respostas' then p0.resposta_a is not null
                          when 'midia' then exists (select 1 from public.acta_midias m where m.post_id = p0.id and m.estado = 'usado')
                          else p0.resposta_a is null end
          union all
          select 'repost', r.post_id, r.em from public.acta_repostes r where aba = 'posts' and r.perfil_id = perfil
        ) x
        where antes is null or x.em < antes
        order by x.em desc limit 30
      ) i
      join public.acta_posts p on p.id = i.post_id
     where public.acta_visivel(p, como, dono)
  ), '[]'::jsonb);
end $$;

-- Um post com o fio: os posts acima (a quem ele responde) e as respostas diretas.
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
                                    else jsonb_build_object('id', cur.id, 'apagado', true, 'oculto', true) end) || acima;
    n := n + 1;
  end loop;
  return jsonb_build_object(
    'acima', acima,
    'post', case when public.acta_visivel(p, como, dono) then public.acta_post_json(p, como) else jsonb_build_object('id', p.id, 'apagado', true, 'oculto', true) end,
    'respostas', coalesce((select jsonb_agg(public.acta_post_json(r, como) order by r.criado_em)
                             from public.acta_posts r where r.resposta_a = p.id and public.acta_visivel(r, como, dono)), '[]'::jsonb));
end $$;

-- Quantos posts novos saíram desde "depois" (para o aviso "3 novos posts").
create or replace function public.acta_novos(como uuid, aba text default 'todos', depois timestamptz default null) returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  if depois is null then return 0; end if;
  return (select count(*) from public.acta_posts p
           where p.resposta_a is null and p.criado_em > depois and p.apagado_em is null and p.perfil_id <> como
             and (aba <> 'seguindo' or exists (select 1 from public.acta_seguindo s where s.seguidor = como and s.seguido = p.perfil_id))
             and public.acta_visivel(p, como, false));
end $$;

-- ---------------------------------------------------------------- postar e apagar
create or replace function public.acta_notificar(para uuid, tipo text, de uuid, post bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if para is null or para = de then return; end if;
  if tipo in ('curtida', 'repost', 'seguidor') and exists (
       select 1 from public.acta_notificacoes n where n.perfil_id = para and n.tipo = acta_notificar.tipo and n.de_perfil = de
          and n.post_id is not distinct from post and n.em > now() - interval '1 day') then
    return;   -- curtir e descurtir várias vezes não enche o sino
  end if;
  insert into public.acta_notificacoes (perfil_id, tipo, de_perfil, post_id) values (para, tipo, de, post);
end $$;

create or replace function public.acta_bloqueado_por(alvo uuid, eu uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.acta_bloqueios b where b.perfil_id = alvo and b.bloqueado_id = eu);
$$;

-- fotos: ids das fotos já enviadas (estado 'pronto', deste perfil), na ordem em que aparecem. Até 5.
create or replace function public.acta_postar(como uuid, texto text, fotos uuid[] default '{}', responde bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  eu public.acta_perfis; pai public.acta_posts; p public.acta_posts; t text := btrim(coalesce(texto, ''));
  fs uuid[] := coalesce(fotos, '{}'); i int;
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
    if not found or not public.acta_visivel(pai, como, false) then raise exception 'Este post não está mais disponível.' using errcode = 'P0002'; end if;
    if public.acta_bloqueado_por(pai.perfil_id, como) then raise exception 'Você não pode responder a este perfil.' using errcode = '42501'; end if;
  end if;
  if cardinality(fs) > 0 and (select count(*) from public.acta_midias m
       where m.id = any(fs) and m.perfil_id = como and m.uso = 'post' and m.estado = 'pronto' and m.post_id is null) <> cardinality(fs) then
    raise exception 'Uma das fotos não terminou de enviar. Tente de novo.' using errcode = '22023';
  end if;
  insert into public.acta_posts (perfil_id, texto, resposta_a) values (como, t, responde) returning * into p;
  for i in 1 .. cardinality(fs) loop
    update public.acta_midias set estado = 'usado', post_id = p.id, ordem = i where id = fs[i];
  end loop;
  if responde is not null then perform public.acta_notificar(pai.perfil_id, 'resposta', como, p.id); end if;
  return public.acta_post_json(p, como);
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

-- ---------------------------------------------------------------- interações
create or replace function public.acta_curtir(como uuid, post bigint, ligar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.acta_posts;
begin
  perform public.acta_perfil_meu(como);
  select * into p from public.acta_posts where id = post;
  if not found or not public.acta_visivel(p, como, false) then raise exception 'Este post não está mais disponível.' using errcode = 'P0002'; end if;
  if ligar then
    if public.acta_bloqueado_por(p.perfil_id, como) then raise exception 'Você não pode curtir posts deste perfil.' using errcode = '42501'; end if;
    insert into public.acta_curtidas (perfil_id, post_id) values (como, post) on conflict do nothing;
    if found then perform public.acta_notificar(p.perfil_id, 'curtida', como, post); end if;
  else
    delete from public.acta_curtidas where perfil_id = como and post_id = post;
  end if;
  return jsonb_build_object('eu_curti', ligar, 'n_curtidas', (select count(*) from public.acta_curtidas c where c.post_id = post));
end $$;

create or replace function public.acta_repostar(como uuid, post bigint, ligar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.acta_posts;
begin
  perform public.acta_perfil_meu(como);
  select * into p from public.acta_posts where id = post;
  if not found or not public.acta_visivel(p, como, false) then raise exception 'Este post não está mais disponível.' using errcode = 'P0002'; end if;
  if ligar then
    if public.acta_bloqueado_por(p.perfil_id, como) then raise exception 'Você não pode repostar posts deste perfil.' using errcode = '42501'; end if;
    insert into public.acta_repostes (perfil_id, post_id) values (como, post) on conflict do nothing;
    if found then perform public.acta_notificar(p.perfil_id, 'repost', como, post); end if;
  else
    delete from public.acta_repostes where perfil_id = como and post_id = post;
  end if;
  return jsonb_build_object('eu_repostei', ligar, 'n_repostes', (select count(*) from public.acta_repostes r where r.post_id = post));
end $$;

create or replace function public.acta_seguir(como uuid, alvo uuid, ligar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  if alvo = como then raise exception 'Um perfil não pode seguir a si mesmo.' using errcode = '22023'; end if;
  if not exists (select 1 from public.acta_perfis p where p.id = alvo and p.excluido_em is null) then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
  if ligar then
    if public.acta_bloqueado_por(alvo, como) then raise exception 'Você não pode seguir este perfil.' using errcode = '42501'; end if;
    insert into public.acta_seguindo (seguidor, seguido) values (como, alvo) on conflict do nothing;
    if found then perform public.acta_notificar(alvo, 'seguidor', como, null); end if;
  else
    delete from public.acta_seguindo where seguidor = como and seguido = alvo;
  end if;
  return jsonb_build_object('eu_sigo', ligar,
    'n_seguidores', (select count(*) from public.acta_seguindo s join public.acta_perfis sp on sp.id = s.seguidor where s.seguido = alvo and sp.excluido_em is null));
end $$;

-- Bloquear também desfaz o seguir nos dois sentidos.
create or replace function public.acta_bloquear(como uuid, alvo uuid, ligar boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  if alvo = como then raise exception 'Um perfil não pode bloquear a si mesmo.' using errcode = '22023'; end if;
  if ligar then
    if not exists (select 1 from public.acta_perfis p where p.id = alvo) then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
    insert into public.acta_bloqueios (perfil_id, bloqueado_id) values (como, alvo) on conflict do nothing;
    delete from public.acta_seguindo where (seguidor = como and seguido = alvo) or (seguidor = alvo and seguido = como);
  else
    delete from public.acta_bloqueios where perfil_id = como and bloqueado_id = alvo;
  end if;
  return jsonb_build_object('bloqueei', ligar);
end $$;

create or replace function public.acta_denunciar(como uuid, alvo uuid, post bigint, motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  if char_length(btrim(coalesce(motivo, ''))) not between 1 and 500 then raise exception 'Conte em até 500 caracteres o que aconteceu.' using errcode = '22023'; end if;
  if post is not null and not exists (select 1 from public.acta_posts p where p.id = post and p.perfil_id = alvo) then
    raise exception 'Post não encontrado.' using errcode = 'P0002';
  end if;
  if (select count(*) from public.acta_denuncias d where d.denunciante_jogador = auth.uid() and d.criada_em > now() - interval '1 hour') >= 10 then
    raise exception 'Muitas denúncias seguidas. Espere um pouco.' using errcode = '54000';
  end if;
  insert into public.acta_denuncias (denunciante_perfil, denunciante_jogador, alvo_perfil, post_id, motivo)
  values (como, auth.uid(), alvo, post, btrim(motivo));
end $$;

-- ---------------------------------------------------------------- notificações
create or replace function public.acta_notificacoes_de(como uuid, antes bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'tipo', n.tipo, 'em', n.em, 'lida', n.lida,
                                        'de', public.acta_perfil_json(dp),
                                        'post', case when p.id is not null then jsonb_build_object('id', p.id, 'texto', left(p.texto, 140), 'apagado', p.apagado_em is not null) end)
                     order by n.id desc)
      from (select * from public.acta_notificacoes x where x.perfil_id = como and (antes is null or x.id < antes) order by x.id desc limit 40) n
      join public.acta_perfis dp on dp.id = n.de_perfil and dp.excluido_em is null
      left join public.acta_posts p on p.id = n.post_id
     where not exists (select 1 from public.acta_bloqueios b where b.perfil_id = como and b.bloqueado_id = n.de_perfil)
  ), '[]'::jsonb);
end $$;

create or replace function public.acta_marcar_lidas(como uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_perfil_meu(como);
  update public.acta_notificacoes set lida = true where perfil_id = como and not lida;
end $$;

-- Soma das não lidas de todos os perfis da conta (selo do ícone).
create or replace function public.acta_nao_lidas() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.acta_pode() then return 0; end if;
  return (select count(*) from public.acta_notificacoes n join public.acta_perfis p on p.id = n.perfil_id
           where not n.lida and p.excluido_em is null and public.acta_posso_usar(p.id));
end $$;

-- ---------------------------------------------------------------- Donos
create or replace function public.acta_exigir_dono() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos.' using errcode = '42501'; end if;
end $$;

-- De quem é um perfil (só Donos).
create or replace function public.acta_adm_dono(perfil uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_exigir_dono();
  return (select jsonb_build_object('oficial', p.oficial, 'jogador', d.jogador_id, 'discord', pf.discord_usuario, 'nome', pf.nome_exibicao,
                                    'personagem', pe.nome,
                                    'outros', (select coalesce(jsonb_agg(public.acta_perfil_json(o) order by o.criado_em), '[]'::jsonb)
                                                 from public.acta_donos od join public.acta_perfis o on o.id = od.perfil_id
                                                where od.jogador_id = d.jogador_id and o.id <> p.id))
            from public.acta_perfis p
            left join public.acta_donos d on d.perfil_id = p.id
            left join public.perfis pf on pf.id = d.jogador_id
            left join public.personagens pe on pe.id = d.personagem_id
           where p.id = perfil);
end $$;

create or replace function public.acta_adm_denuncias(abertas boolean default true) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acta_exigir_dono();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'em', d.criada_em, 'motivo', d.motivo, 'resolvida_em', d.resolvida_em,
                                        'alvo', public.acta_perfil_json(a), 'alvo_dono', public.acta_adm_dono(a.id),
                                        'denunciante', public.acta_perfil_json(dp),
                                        'denunciante_discord', (select pf.discord_usuario from public.perfis pf where pf.id = d.denunciante_jogador),
                                        'post', case when p.id is not null then public.acta_post_json(p, null) end)
                     order by d.id desc)
      from public.acta_denuncias d
      join public.acta_perfis a on a.id = d.alvo_perfil
      left join public.acta_perfis dp on dp.id = d.denunciante_perfil
      left join public.acta_posts p on p.id = d.post_id
     where (abertas and d.resolvida_em is null) or (not abertas)
  ), '[]'::jsonb);
end $$;

create or replace function public.acta_adm_resolver(denuncia bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_exigir_dono();
  update public.acta_denuncias set resolvida_em = now(), resolvida_por = auth.uid() where id = denuncia and resolvida_em is null;
end $$;

-- Liga a Acta para quem deve ver: 'desligada' | 'donos' | 'convidados' | 'membros'.
create or replace function public.acta_adm_acesso(modo text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_exigir_dono();
  if modo not in ('desligada', 'donos', 'convidados', 'membros') then raise exception 'Modo desconhecido.' using errcode = '22023'; end if;
  insert into public.config (chave, valor) values ('acta_acesso', modo) on conflict (chave) do update set valor = excluded.valor;
  return modo;
end $$;

-- ---------------------------------------------------------------- fotos (só Edge Functions)
-- Reserva: confere conta, acesso e perfil, aplica a cota do R2 (a mesma do iMessage) e cria a chave.
create or replace function public.acta_midia_reservar(jogador uuid, perfil uuid, uso text, idem uuid,
                                                      bytes integer, mime text, largura integer, altura integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.acta_midias; k text;
begin
  if jogador is null or idem is null then raise exception 'Pedido incompleto.' using errcode = '22023'; end if;
  perform set_config('request.jwt.claim.sub', jogador::text, true);
  perform public.acta_perfil_meu(perfil);
  if uso not in ('post', 'avatar', 'capa') then raise exception 'Uso da foto desconhecido.' using errcode = '22023'; end if;
  if uso in ('avatar', 'capa') and exists (select 1 from public.acta_perfis p where p.id = perfil and p.oficial) and not public.eh_dono() then
    raise exception 'Só os Donos trocam a foto das contas oficiais.' using errcode = '42501';
  end if;

  select * into m from public.acta_midias x where x.jogador_id = jogador and x.idem = acta_midia_reservar.idem;
  if found then
    if m.bytes <> acta_midia_reservar.bytes or m.perfil_id <> perfil or m.uso <> acta_midia_reservar.uso then
      raise exception 'Este reenvio não corresponde à foto original.' using errcode = '22023';
    end if;
    return jsonb_build_object('id', m.id, 'chave', m.chave, 'estado', m.estado, 'repetido', true);
  end if;

  if mime is null or mime not in ('image/webp', 'image/jpeg', 'image/png') then raise exception 'Formato de foto não aceito. Use WebP, JPEG ou PNG.' using errcode = '22023'; end if;
  if bytes is null or bytes < 1 or bytes > 307200 then raise exception 'A foto passou de 300 KB.' using errcode = '22023'; end if;
  if largura is null or altura is null or largura not between 1 and 4096 or altura not between 1 and 4096 then raise exception 'Dimensões da foto inválidas.' using errcode = '22023'; end if;
  if (select count(*) from public.acta_midias x where x.jogador_id = jogador and x.criado_em > now() - interval '10 minutes') >= 40 then
    raise exception 'Muitas fotos seguidas. Espere alguns minutos.' using errcode = '54000';
  end if;

  update public.imsg_cota_anexos q set
         usados_bytes = q.usados_bytes + acta_midia_reservar.bytes,
         envios_mes = case when q.mes = date_trunc('month', now())::date then q.envios_mes else 0 end + 1,
         leituras_mes = case when q.mes = date_trunc('month', now())::date then q.leituras_mes else 0 end,
         mes = date_trunc('month', now())::date
   where q.provedor = 'r2'
     and q.usados_bytes + acta_midia_reservar.bytes <= q.teto_bytes
     and (q.teto_envios_mes is null or case when q.mes = date_trunc('month', now())::date then q.envios_mes else 0 end + 1 <= q.teto_envios_mes);
  if not found then
    raise exception 'O espaço para fotos acabou. Posts de texto continuam funcionando.' using errcode = 'IM001';
  end if;

  k := 'acta/' || gen_random_uuid()::text || '.' || case mime when 'image/webp' then 'webp' when 'image/jpeg' then 'jpg' else 'png' end;
  begin
    insert into public.acta_midias (jogador_id, perfil_id, uso, chave, bytes, mime, largura, altura, idem)
    values (jogador, perfil, uso, k, acta_midia_reservar.bytes, mime, largura, altura, acta_midia_reservar.idem)
    returning * into m;
  exception when unique_violation then
    update public.imsg_cota_anexos q set usados_bytes = greatest(0, q.usados_bytes - acta_midia_reservar.bytes) where q.provedor = 'r2';
    select * into m from public.acta_midias x where x.jogador_id = jogador and x.idem = acta_midia_reservar.idem;
    return jsonb_build_object('id', m.id, 'chave', m.chave, 'estado', m.estado, 'repetido', true);
  end;
  return jsonb_build_object('id', m.id, 'chave', m.chave, 'estado', m.estado, 'repetido', false);
end $$;

-- A foto subiu. Foto de post: fica "pronta" esperando o post. Foto de perfil ou capa: entra no perfil
-- na hora, e a anterior vira "descartada" (a função apaga do R2).
create or replace function public.acta_midia_pronta(jogador uuid, midia uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.acta_midias; antiga uuid;
begin
  perform set_config('request.jwt.claim.sub', jogador::text, true);
  select * into m from public.acta_midias where id = midia and jogador_id = jogador for update;
  if not found then raise exception 'Foto não encontrada.' using errcode = 'P0002'; end if;
  if m.estado = 'reservado' then
    if m.uso = 'post' then
      update public.acta_midias set estado = 'pronto' where id = m.id;
    else
      perform public.acta_perfil_meu(m.perfil_id);
      select case when m.uso = 'avatar' then avatar_id else capa_id end into antiga from public.acta_perfis where id = m.perfil_id for update;
      update public.acta_midias set estado = 'usado' where id = m.id;
      if m.uso = 'avatar' then update public.acta_perfis set avatar_id = m.id where id = m.perfil_id;
      else update public.acta_perfis set capa_id = m.id where id = m.perfil_id; end if;
      if antiga is not null then update public.acta_midias set estado = 'descartado' where id = antiga; end if;
    end if;
  end if;
  return jsonb_build_object('id', m.id, 'uso', m.uso, 'largura', m.largura, 'altura', m.altura);
end $$;

create or replace function public.acta_midia_desistir(midia uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.acta_midias;
begin
  delete from public.acta_midias where id = midia and estado in ('reservado', 'pronto', 'descartado') and post_id is null returning * into m;
  if not found then return null; end if;
  update public.imsg_cota_anexos q set usados_bytes = greatest(0, q.usados_bytes - m.bytes) where q.provedor = 'r2';
  return jsonb_build_object('chave', m.chave);
end $$;

-- Para limpar: reservas esquecidas (15 min), fotos prontas que não viraram post (2 h) e descartadas.
create or replace function public.acta_midia_orfas(limite integer default 10) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'chave', x.chave)), '[]'::jsonb)
    from (select id, chave from public.acta_midias
           where post_id is null and ((estado = 'reservado' and criado_em < now() - interval '15 minutes')
                                   or (estado = 'pronto' and criado_em < now() - interval '2 hours')
                                   or estado = 'descartado')
           order by criado_em limit greatest(1, least(coalesce(limite, 10), 50))) x;
$$;

-- Quais destas fotos a conta pode ver: fotos de posts visíveis, fotos de perfil e capas em uso e as
-- próprias fotos prontas (prévia antes de postar). Donos veem também as dos posts apagados.
create or replace function public.acta_midias_legiveis(jogador uuid, ids uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare dono boolean;
begin
  perform set_config('request.jwt.claim.sub', jogador::text, true);
  if not public.acta_pode() then raise exception 'A Acta Diurna ainda não está aberta para você.' using errcode = '42501'; end if;
  dono := public.eh_dono();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'chave', m.chave, 'largura', m.largura, 'altura', m.altura))
      from public.acta_midias m
      join public.acta_perfis pf on pf.id = m.perfil_id
      left join public.acta_posts p on p.id = m.post_id
     where m.id = any(ids[1:60])
       and (
         (m.estado = 'pronto' and m.jogador_id = jogador)
         or (m.estado = 'usado' and m.uso in ('avatar', 'capa') and (pf.excluido_em is null or dono)
             and (pf.avatar_id = m.id or pf.capa_id = m.id))
         or (m.estado = 'usado' and m.uso = 'post' and p.id is not null and (dono or (p.apagado_em is null and pf.excluido_em is null)))
       )), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- permissões das funções
do $$
declare f text;
begin
  -- Ajudantes internos: ninguém chama direto.
  foreach f in array array[
    'acta_modo()', 'acta_exigir()', 'acta_posso_usar(uuid)', 'acta_perfil_meu(uuid)', 'acta_perfil_json(public.acta_perfis)',
    'acta_fotos_json(bigint)', 'acta_post_json(public.acta_posts, uuid)', 'acta_visivel(public.acta_posts, uuid, boolean)',
    'acta_validar_arroba(text, uuid)', 'acta_notificar(uuid, text, uuid, bigint)', 'acta_bloqueado_por(uuid, uuid)', 'acta_exigir_dono()',
    'acta_pode()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  -- Funções do site: só contas logadas (cada uma confere o acesso por dentro).
  foreach f in array array[
    'acta_acesso()', 'acta_meus()', 'acta_criar_perfil(text, text, text, uuid)', 'acta_editar_perfil(uuid, text, text, text, uuid)',
    'acta_excluir_perfil(uuid)', 'acta_perfil(text, uuid)', 'acta_buscar_perfis(text)', 'acta_linha(uuid, text, timestamptz)',
    'acta_do_perfil(uuid, uuid, text, timestamptz)', 'acta_fio(bigint, uuid)', 'acta_novos(uuid, text, timestamptz)',
    'acta_postar(uuid, text, uuid[], bigint)', 'acta_apagar(bigint)', 'acta_curtir(uuid, bigint, boolean)',
    'acta_repostar(uuid, bigint, boolean)', 'acta_seguir(uuid, uuid, boolean)', 'acta_bloquear(uuid, uuid, boolean)',
    'acta_denunciar(uuid, uuid, bigint, text)', 'acta_notificacoes_de(uuid, bigint)', 'acta_marcar_lidas(uuid)', 'acta_nao_lidas()',
    'acta_adm_dono(uuid)', 'acta_adm_denuncias(boolean)', 'acta_adm_resolver(bigint)', 'acta_adm_acesso(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Fotos: só as Edge Functions, com a chave de serviço.
  foreach f in array array[
    'acta_midia_reservar(uuid, uuid, text, uuid, integer, text, integer, integer)', 'acta_midia_pronta(uuid, uuid)',
    'acta_midia_desistir(uuid)', 'acta_midia_orfas(integer)', 'acta_midias_legiveis(uuid, uuid[])'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
