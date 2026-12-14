-- iMessage (14/12/2026): mensagens fixadas, silenciar conversas e notificações no aparelho (Web Push).
--
-- 1. Mensagens fixadas: até 3 por conversa (a dois ou grupo), vistas por todos que leem a mensagem.
--    Fixar a 4ª tira a mais antiga (como no WhatsApp). Mensagem apagada sai da faixa.
-- 2. Silenciar: por perfil e por conversa. Silenciada não manda notificação ao aparelho nem faz a tela
--    tremer com "chamar atenção"; as mensagens e o contador de não lidas continuam normais.
-- 3. Web Push: cada aparelho que ligar as notificações deixa a inscrição aqui (por conta). Ao chegar
--    mensagem, um gatilho chama a Edge Function imsg-push pelo pg_net (assíncrono: não atrasa o envio).
--    As chaves VAPID são geradas pela própria função e guardadas no Vault; o código interno que
--    autoriza o gatilho também fica no Vault.

create extension if not exists pg_net with schema extensions;

/* ---------------------------------------------------------------- 1. mensagens fixadas */
create table if not exists public.imsg_msgs_fixadas (
  id bigint generated always as identity primary key,
  conversa_id uuid references public.imsg_conversas (id) on delete cascade,
  grupo_id uuid references public.imsg_grupos (id) on delete cascade,
  msg_id bigint references public.imsg_mensagens (id) on delete cascade,
  gmsg_id bigint references public.imsg_grupo_mensagens (id) on delete cascade,
  fixada_por uuid references public.imsg_perfis (id) on delete set null,
  fixada_em timestamptz not null default now(),
  check ((msg_id is not null and conversa_id is not null and gmsg_id is null and grupo_id is null)
      or (gmsg_id is not null and grupo_id is not null and msg_id is null and conversa_id is null))
);
create unique index if not exists imsg_msgs_fixadas_msg on public.imsg_msgs_fixadas (msg_id) where msg_id is not null;
create unique index if not exists imsg_msgs_fixadas_gmsg on public.imsg_msgs_fixadas (gmsg_id) where gmsg_id is not null;
alter table public.imsg_msgs_fixadas enable row level security;
revoke all on public.imsg_msgs_fixadas from public, anon, authenticated;

create or replace function public.imsg_msgs_fixadas_de(perfil uuid, conversa uuid, grupo uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare entrou timestamptz;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if conversa is not null then
    if not exists (select 1 from public.imsg_conversas c where c.id = conversa and (c.a = perfil or c.b = perfil)) then
      raise exception 'Esta conversa não é deste perfil.' using errcode = '42501';
    end if;
    return coalesce((select jsonb_agg(jsonb_build_object('msg', m.id, 'texto', m.texto, 'minha', m.autor = perfil,
                       'autor_nome', ap.nome, 'em', m.criada_em, 'foto', m.anexo_id is not null, 'por', pp.nome, 'fixada_em', f.fixada_em)
                     order by f.fixada_em desc, f.id desc)
      from public.imsg_msgs_fixadas f join public.imsg_mensagens m on m.id = f.msg_id
      left join public.imsg_perfis ap on ap.id = m.autor left join public.imsg_perfis pp on pp.id = f.fixada_por
     where f.conversa_id = conversa and m.apagada_em is null), '[]'::jsonb);
  end if;
  select gm.entrou_em into entrou from public.imsg_grupo_membros gm where gm.grupo_id = grupo and gm.perfil_id = perfil;
  if not found then raise exception 'Este grupo não é deste perfil.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('msg', m.id, 'texto', m.texto, 'minha', m.autor is not distinct from perfil,
                     'autor_nome', ap.nome, 'em', m.criada_em, 'foto', m.anexo_id is not null, 'por', pp.nome, 'fixada_em', f.fixada_em)
                   order by f.fixada_em desc, f.id desc)
    from public.imsg_msgs_fixadas f join public.imsg_grupo_mensagens m on m.id = f.gmsg_id
    left join public.imsg_perfis ap on ap.id = m.autor left join public.imsg_perfis pp on pp.id = f.fixada_por
   where f.grupo_id = grupo and m.apagada_em is null and m.criada_em >= entrou), '[]'::jsonb);
end $$;

create or replace function public.imsg_fixar_msg(perfil uuid, mensagem bigint, grupo boolean, fixar boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m_conv uuid; m_grupo uuid; m_em timestamptz; m_apagada timestamptz; m_tipo text;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if grupo then
    select gm.grupo_id, gm.criada_em, gm.apagada_em, gm.tipo into m_grupo, m_em, m_apagada, m_tipo
      from public.imsg_grupo_mensagens gm where gm.id = mensagem;
    if not found or m_tipo = 'sistema' or not public.imsg_membro_ativo(m_grupo, perfil)
       or not exists (select 1 from public.imsg_grupo_membros x where x.grupo_id = m_grupo and x.perfil_id = perfil and m_em >= x.entrou_em) then
      raise exception 'Esta mensagem não é deste perfil.' using errcode = '42501';
    end if;
  else
    select im.conversa_id, im.apagada_em into m_conv, m_apagada
      from public.imsg_mensagens im join public.imsg_conversas c on c.id = im.conversa_id
     where im.id = mensagem and (c.a = perfil or c.b = perfil) and c.bloqueada_por is null;
    if not found then raise exception 'Esta mensagem não é deste perfil.' using errcode = '42501'; end if;
  end if;

  if fixar then
    if m_apagada is not null then raise exception 'Esta mensagem foi apagada.' using errcode = '22023'; end if;
    if grupo then
      insert into public.imsg_msgs_fixadas (grupo_id, gmsg_id, fixada_por) values (m_grupo, mensagem, perfil) on conflict do nothing;
      delete from public.imsg_msgs_fixadas f where f.id in (
        select x.id from public.imsg_msgs_fixadas x join public.imsg_grupo_mensagens gm on gm.id = x.gmsg_id
         where x.grupo_id = m_grupo and gm.apagada_em is null order by x.fixada_em desc, x.id desc offset 3);
    else
      insert into public.imsg_msgs_fixadas (conversa_id, msg_id, fixada_por) values (m_conv, mensagem, perfil) on conflict do nothing;
      delete from public.imsg_msgs_fixadas f where f.id in (
        select x.id from public.imsg_msgs_fixadas x join public.imsg_mensagens im on im.id = x.msg_id
         where x.conversa_id = m_conv and im.apagada_em is null order by x.fixada_em desc, x.id desc offset 3);
    end if;
  else
    delete from public.imsg_msgs_fixadas f where (grupo and f.gmsg_id = mensagem) or (not grupo and f.msg_id = mensagem);
  end if;
  return public.imsg_msgs_fixadas_de(perfil, m_conv, m_grupo);
end $$;

revoke execute on function public.imsg_msgs_fixadas_de(uuid, uuid, uuid) from public, anon;
revoke execute on function public.imsg_fixar_msg(uuid, bigint, boolean, boolean) from public, anon;
grant execute on function public.imsg_msgs_fixadas_de(uuid, uuid, uuid) to authenticated;
grant execute on function public.imsg_fixar_msg(uuid, bigint, boolean, boolean) to authenticated;

/* ---------------------------------------------------------------- 2. silenciar */
create table if not exists public.imsg_silenciadas (
  perfil_id uuid not null references public.imsg_perfis (id) on delete cascade,
  conversa_id uuid references public.imsg_conversas (id) on delete cascade,
  grupo_id uuid references public.imsg_grupos (id) on delete cascade,
  silenciada_em timestamptz not null default now(),
  check ((conversa_id is null) <> (grupo_id is null))
);
create unique index if not exists imsg_silenciadas_conversa on public.imsg_silenciadas (perfil_id, conversa_id) where conversa_id is not null;
create unique index if not exists imsg_silenciadas_grupo on public.imsg_silenciadas (perfil_id, grupo_id) where grupo_id is not null;
alter table public.imsg_silenciadas enable row level security;
revoke all on public.imsg_silenciadas from public, anon, authenticated;

create or replace function public.imsg_silenciadas_de(perfil uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  return coalesce((select jsonb_agg(jsonb_build_object('conversa', s.conversa_id, 'grupo', s.grupo_id))
                     from public.imsg_silenciadas s where s.perfil_id = perfil), '[]'::jsonb);
end $$;

create or replace function public.imsg_silenciar(perfil uuid, conversa uuid, grupo uuid, silenciar boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if (conversa is null) = (grupo is null) then raise exception 'Escolha uma conversa.' using errcode = '22023'; end if;
  if conversa is not null and not exists (select 1 from public.imsg_conversas c where c.id = conversa and (c.a = perfil or c.b = perfil)) then
    raise exception 'Esta conversa não é deste perfil.' using errcode = '42501';
  end if;
  if grupo is not null and not exists (select 1 from public.imsg_grupo_membros gm where gm.grupo_id = grupo and gm.perfil_id = perfil) then
    raise exception 'Este grupo não é deste perfil.' using errcode = '42501';
  end if;
  if silenciar then
    if not exists (select 1 from public.imsg_silenciadas s where s.perfil_id = perfil
                     and s.conversa_id is not distinct from conversa and s.grupo_id is not distinct from grupo) then
      insert into public.imsg_silenciadas (perfil_id, conversa_id, grupo_id) values (perfil, conversa, grupo);
    end if;
  else
    delete from public.imsg_silenciadas s where s.perfil_id = perfil
      and s.conversa_id is not distinct from conversa and s.grupo_id is not distinct from grupo;
  end if;
  return public.imsg_silenciadas_de(perfil);
end $$;

revoke execute on function public.imsg_silenciadas_de(uuid) from public, anon;
revoke execute on function public.imsg_silenciar(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.imsg_silenciadas_de(uuid) to authenticated;
grant execute on function public.imsg_silenciar(uuid, uuid, uuid, boolean) to authenticated;

/* ---------------------------------------------------------------- 3. Web Push */
create table if not exists public.imsg_push_inscricoes (
  id uuid primary key default gen_random_uuid(),
  jogador uuid not null,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth text not null check (char_length(auth) between 16 and 32),
  agente text,
  criada_em timestamptz not null default now(),
  usada_em timestamptz
);
create index if not exists imsg_push_inscricoes_jogador on public.imsg_push_inscricoes (jogador);
alter table public.imsg_push_inscricoes enable row level security;
revoke all on public.imsg_push_inscricoes from public, anon, authenticated;

-- O site registra o aparelho (o mesmo endpoint passa para a conta que entrou por último nele).
-- (#variable_conflict use_column: o parâmetro "endpoint" tem o mesmo nome da coluna.)
create or replace function public.imsg_push_registrar(endpoint text, p256dh text, auth text, agente text)
returns boolean language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare ep text := imsg_push_registrar.endpoint;
begin
  perform public.imsg_exigir_membro();
  if ep is null or ep !~ '^https://' then raise exception 'Inscrição inválida.' using errcode = '22023'; end if;
  if (select count(*) from public.imsg_push_inscricoes i where i.jogador = auth.uid()) >= 10
     and not exists (select 1 from public.imsg_push_inscricoes i where i.endpoint = ep) then
    delete from public.imsg_push_inscricoes i where i.id = (select x.id from public.imsg_push_inscricoes x where x.jogador = auth.uid() order by coalesce(x.usada_em, x.criada_em) limit 1);
  end if;
  insert into public.imsg_push_inscricoes as i (jogador, endpoint, p256dh, auth, agente)
  values (auth.uid(), ep, imsg_push_registrar.p256dh, imsg_push_registrar.auth, left(imsg_push_registrar.agente, 200))
  on conflict on constraint imsg_push_inscricoes_endpoint_key
  do update set jogador = excluded.jogador, p256dh = excluded.p256dh, auth = excluded.auth, agente = excluded.agente;
  return true;
end $$;

create or replace function public.imsg_push_remover(endpoint text)
returns boolean language sql security definer set search_path = '' as $$
  delete from public.imsg_push_inscricoes i where i.endpoint = imsg_push_remover.endpoint and i.jogador = auth.uid() returning true;
$$;

create or replace function public.imsg_push_chave_publica()
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'imsg_vapid_publica' limit 1;
$$;

revoke execute on function public.imsg_push_registrar(text, text, text, text) from public, anon;
revoke execute on function public.imsg_push_remover(text) from public, anon;
revoke execute on function public.imsg_push_chave_publica() from public, anon;
grant execute on function public.imsg_push_registrar(text, text, text, text) to authenticated;
grant execute on function public.imsg_push_remover(text) to authenticated;
grant execute on function public.imsg_push_chave_publica() to authenticated;

-- Só a Edge Function: chaves VAPID (geradas por ela na primeira vez) e código interno.
create or replace function public.imsg_push_vapid()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'publica', (select decrypted_secret from vault.decrypted_secrets where name = 'imsg_vapid_publica' limit 1),
    'privada', (select decrypted_secret from vault.decrypted_secrets where name = 'imsg_vapid_privada' limit 1),
    'codigo', (select decrypted_secret from vault.decrypted_secrets where name = 'imsg_push_codigo' limit 1));
$$;
create or replace function public.imsg_push_guardar_vapid(publica text, privada text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from vault.secrets where name = 'imsg_vapid_privada') then return false; end if;
  perform vault.create_secret(privada, 'imsg_vapid_privada', 'Chave privada VAPID das notificações do iMessage');
  perform vault.create_secret(publica, 'imsg_vapid_publica', 'Chave pública VAPID das notificações do iMessage');
  return true;
end $$;

select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'imsg_push_codigo', 'Código interno: gatilho → Edge Function imsg-push')
where not exists (select 1 from vault.secrets where name = 'imsg_push_codigo');

-- Quem recebe a notificação de uma mensagem: aparelhos das contas dos outros participantes,
-- menos quem silenciou a conversa, quem bloqueou, quem saiu do grupo e a própria conta do autor.
create or replace function public.imsg_push_destinos(tipo text, mensagem bigint)
returns table (inscricao uuid, endpoint text, p256dh text, auth text, perfil uuid, perfil_nome text,
               conversa uuid, grupo uuid, grupo_nome text, autor_nome text, texto text, foto boolean, em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if tipo = 'dm' then
    return query
      select i.id, i.endpoint, i.p256dh, i.auth, d.id, d.nome, c.id, null::uuid, null::text, a.nome, m.texto, m.anexo_id is not null, m.criada_em
        from public.imsg_mensagens m
        join public.imsg_conversas c on c.id = m.conversa_id and c.bloqueada_por is null
        join public.imsg_perfis a on a.id = m.autor
        join public.imsg_perfis d on d.id = case when c.a = m.autor then c.b else c.a end
        join public.perfis pf on pf.id = d.jogador_id and pf.membro
        join public.imsg_push_inscricoes i on i.jogador = d.jogador_id
       where m.id = mensagem and m.apagada_em is null and d.jogador_id <> a.jogador_id
         and not exists (select 1 from public.imsg_silenciadas s where s.perfil_id = d.id and s.conversa_id = c.id);
  else
    return query
      select i.id, i.endpoint, i.p256dh, i.auth, d.id, d.nome, null::uuid, g.id, g.nome, a.nome, m.texto, m.anexo_id is not null, m.criada_em
        from public.imsg_grupo_mensagens m
        join public.imsg_grupos g on g.id = m.grupo_id
        join public.imsg_perfis a on a.id = m.autor
        join public.imsg_grupo_membros gm on gm.grupo_id = g.id and gm.saiu_em is null and gm.perfil_id <> m.autor
        join public.imsg_perfis d on d.id = gm.perfil_id
        join public.perfis pf on pf.id = d.jogador_id and pf.membro
        join public.imsg_push_inscricoes i on i.jogador = d.jogador_id
       where m.id = mensagem and m.tipo <> 'sistema' and m.apagada_em is null and d.jogador_id <> a.jogador_id
         and not exists (select 1 from public.imsg_silenciadas s where s.perfil_id = d.id and s.grupo_id = g.id);
  end if;
end $$;

create or replace function public.imsg_push_resultado(validas uuid[], vencidas uuid[])
returns void language sql security definer set search_path = '' as $$
  update public.imsg_push_inscricoes set usada_em = now() where id = any(validas);
  delete from public.imsg_push_inscricoes where id = any(vencidas);
$$;

revoke execute on function public.imsg_push_vapid() from public, anon, authenticated;
revoke execute on function public.imsg_push_guardar_vapid(text, text) from public, anon, authenticated;
revoke execute on function public.imsg_push_destinos(text, bigint) from public, anon, authenticated;
revoke execute on function public.imsg_push_resultado(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.imsg_push_vapid() to service_role;
grant execute on function public.imsg_push_guardar_vapid(text, text) to service_role;
grant execute on function public.imsg_push_destinos(text, bigint) to service_role;
grant execute on function public.imsg_push_resultado(uuid[], uuid[]) to service_role;

-- Gatilho: avisa a Edge Function (pg_net, sem esperar resposta). Falhas aqui nunca impedem a mensagem.
-- (new.tipo só existe nas mensagens de grupo: lido por to_jsonb, senão o gatilho quebra as conversas a dois.)
create or replace function public.imsg_push_gatilho()
returns trigger language plpgsql security definer set search_path = '' as $$
declare codigo text; tipo text;
begin
  begin
    if TG_TABLE_NAME = 'imsg_grupo_mensagens' then
      if to_jsonb(new)->>'tipo' = 'sistema' then return new; end if;
      tipo := 'grupo';
    else
      tipo := 'dm';
    end if;
    select decrypted_secret into codigo from vault.decrypted_secrets where name = 'imsg_push_codigo' limit 1;
    if codigo is not null and exists (select 1 from public.imsg_push_inscricoes limit 1) then
      perform net.http_post(
        url := 'https://ovgshjdzowyxagqxrtny.supabase.co/functions/v1/imsg-push',
        body := jsonb_build_object('tipo', tipo, 'id', new.id),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-codigo', codigo),
        timeout_milliseconds := 10000);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke execute on function public.imsg_push_gatilho() from public, anon, authenticated;

drop trigger if exists imsg_push_dm on public.imsg_mensagens;
create trigger imsg_push_dm after insert on public.imsg_mensagens for each row execute function public.imsg_push_gatilho();
drop trigger if exists imsg_push_grupo on public.imsg_grupo_mensagens;
create trigger imsg_push_grupo after insert on public.imsg_grupo_mensagens for each row execute function public.imsg_push_gatilho();
