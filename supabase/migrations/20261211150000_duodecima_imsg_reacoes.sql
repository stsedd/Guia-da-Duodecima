-- iMessage: reações às mensagens (11/12/2026).
-- Uma reação por perfil por mensagem (como no iMessage): reagir de novo com outro emoji troca,
-- com o mesmo emoji tira. Vale para conversas a dois e para grupos.
-- Quem vê: quem pode ler a mensagem (mesmas regras das mensagens). Quem reage: decide imsg_reagir.

create table if not exists public.imsg_reacoes (
  id bigint generated always as identity primary key,
  msg_id bigint references public.imsg_mensagens (id) on delete cascade,
  gmsg_id bigint references public.imsg_grupo_mensagens (id) on delete cascade,
  conversa_id uuid references public.imsg_conversas (id) on delete cascade,
  grupo_id uuid references public.imsg_grupos (id) on delete cascade,
  msg_em timestamptz not null,
  perfil_id uuid not null references public.imsg_perfis (id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '👍', '👎', '😂', '😮', '😢', '🔥', '❓')),
  criada_em timestamptz not null default now(),
  check ((msg_id is not null and conversa_id is not null and gmsg_id is null and grupo_id is null)
      or (gmsg_id is not null and grupo_id is not null and msg_id is null and conversa_id is null))
);
create unique index if not exists imsg_reacoes_msg_perfil on public.imsg_reacoes (msg_id, perfil_id) where msg_id is not null;
create unique index if not exists imsg_reacoes_gmsg_perfil on public.imsg_reacoes (gmsg_id, perfil_id) where gmsg_id is not null;
create index if not exists imsg_reacoes_conversa on public.imsg_reacoes (conversa_id, msg_id) where conversa_id is not null;
create index if not exists imsg_reacoes_grupo on public.imsg_reacoes (grupo_id, gmsg_id) where grupo_id is not null;

alter table public.imsg_reacoes enable row level security;
revoke all on public.imsg_reacoes from public, anon, authenticated;
grant select on public.imsg_reacoes to authenticated;
drop policy if exists "imsg reacoes: quem lê a mensagem" on public.imsg_reacoes;
create policy "imsg reacoes: quem lê a mensagem" on public.imsg_reacoes for select to authenticated
  using (case when conversa_id is not null then (select public.imsg_pode_ler(conversa_id))
              else (select public.imsg_grupo_pode_ler(grupo_id, msg_em)) end);

-- Reagir / trocar / tirar. emoji null (ou o mesmo emoji de antes) tira a reação.
create or replace function public.imsg_reagir(perfil uuid, mensagem bigint, grupo boolean, emoji text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m_conv uuid; m_grupo uuid; m_em timestamptz; m_apagada timestamptz;
  antes text;
  e text := nullif(btrim(coalesce(emoji, '')), '');
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if e is not null and e not in ('❤️', '👍', '👎', '😂', '😮', '😢', '🔥', '❓') then
    raise exception 'Reação inválida.' using errcode = '22023';
  end if;
  if grupo then
    select gm.grupo_id, gm.criada_em, gm.apagada_em into m_grupo, m_em, m_apagada
      from public.imsg_grupo_mensagens gm where gm.id = mensagem and gm.tipo <> 'sistema';
    if not found or not public.imsg_membro_ativo(m_grupo, perfil)
       or not exists (select 1 from public.imsg_grupo_membros x where x.grupo_id = m_grupo and x.perfil_id = perfil and m_em >= x.entrou_em) then
      raise exception 'Esta mensagem não é deste perfil.' using errcode = '42501';
    end if;
    select r.emoji into antes from public.imsg_reacoes r where r.gmsg_id = mensagem and r.perfil_id = perfil;
  else
    select im.conversa_id, im.criada_em, im.apagada_em into m_conv, m_em, m_apagada
      from public.imsg_mensagens im join public.imsg_conversas c on c.id = im.conversa_id
     where im.id = mensagem and (c.a = perfil or c.b = perfil) and c.bloqueada_por is null;
    if not found then raise exception 'Esta mensagem não é deste perfil.' using errcode = '42501'; end if;
    select r.emoji into antes from public.imsg_reacoes r where r.msg_id = mensagem and r.perfil_id = perfil;
  end if;
  if m_apagada is not null then raise exception 'Esta mensagem foi apagada.' using errcode = '22023'; end if;

  -- Trocar = apagar e criar de novo (id novo, para o aviso de quem recebeu).
  if antes is not null then
    delete from public.imsg_reacoes r where r.perfil_id = perfil and (case when grupo then r.gmsg_id else r.msg_id end) = mensagem;
  end if;
  if e is null or e = antes then
    return jsonb_build_object('emoji', null);
  end if;
  if (select count(*) from public.imsg_reacoes r where r.perfil_id = perfil and r.criada_em > now() - interval '1 minute') >= 40 then
    raise exception 'Muitas reações seguidas. Espere alguns segundos.' using errcode = '54000';
  end if;
  if grupo then
    insert into public.imsg_reacoes (gmsg_id, grupo_id, msg_em, perfil_id, emoji) values (mensagem, m_grupo, m_em, perfil, e);
  else
    insert into public.imsg_reacoes (msg_id, conversa_id, msg_em, perfil_id, emoji) values (mensagem, m_conv, m_em, perfil, e);
  end if;
  return jsonb_build_object('emoji', e);
end $$;
revoke execute on function public.imsg_reagir(uuid, bigint, boolean, text) from public, anon;
grant execute on function public.imsg_reagir(uuid, bigint, boolean, text) to authenticated;

-- Reações das mensagens de uma conversa (ou grupo) entre dois ids, para o perfil que lê.
create or replace function public.imsg_reacoes_de(perfil uuid, conversa uuid, grupo uuid, de_id bigint, ate_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if grupo is not null then
    if not exists (select 1 from public.imsg_grupo_membros x where x.grupo_id = grupo and x.perfil_id = perfil) then
      raise exception 'Este perfil não está neste grupo.' using errcode = '42501';
    end if;
    return coalesce((select jsonb_agg(jsonb_build_object('msg', r.gmsg_id, 'emoji', r.emoji, 'perfil', r.perfil_id,
                                                         'nome', p.nome, 'minha', r.perfil_id = perfil) order by r.criada_em)
      from public.imsg_reacoes r join public.imsg_perfis p on p.id = r.perfil_id
     where r.grupo_id = grupo and r.gmsg_id between de_id and ate_id), '[]'::jsonb);
  end if;
  if not exists (select 1 from public.imsg_conversas c where c.id = conversa and (c.a = perfil or c.b = perfil)) then
    raise exception 'Esta conversa não é deste perfil.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('msg', r.msg_id, 'emoji', r.emoji, 'perfil', r.perfil_id,
                                                       'nome', p.nome, 'minha', r.perfil_id = perfil) order by r.criada_em)
    from public.imsg_reacoes r join public.imsg_perfis p on p.id = r.perfil_id
   where r.conversa_id = conversa and r.msg_id between de_id and ate_id), '[]'::jsonb);
end $$;
revoke execute on function public.imsg_reacoes_de(uuid, uuid, uuid, bigint, bigint) from public, anon;
grant execute on function public.imsg_reacoes_de(uuid, uuid, uuid, bigint, bigint) to authenticated;

-- Reações que outras pessoas deixaram nas mensagens dos meus perfis (para o selo e o aviso).
create or replace function public.imsg_reacoes_recebidas(depois bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  return coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', r.id, 'perfil', alvo.id, 'conversa', r.conversa_id, 'grupo', r.grupo_id,
                              'msg', coalesce(r.msg_id, r.gmsg_id), 'emoji', r.emoji, 'quem', quem.nome, 'em', r.criada_em) x
      from public.imsg_reacoes r
      left join public.imsg_mensagens im on im.id = r.msg_id
      left join public.imsg_grupo_mensagens gm on gm.id = r.gmsg_id
      join public.imsg_perfis alvo on alvo.id = coalesce(im.autor, gm.autor)
      join public.imsg_perfis quem on quem.id = r.perfil_id
     where alvo.jogador_id = auth.uid() and quem.jogador_id <> auth.uid()
       and r.id > coalesce(depois, 0) and r.criada_em > now() - interval '14 days'
     order by r.id desc limit 100) s), '[]'::jsonb);
end $$;
revoke execute on function public.imsg_reacoes_recebidas(bigint) from public, anon;
grant execute on function public.imsg_reacoes_recebidas(bigint) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'imsg_reacoes') then
    alter publication supabase_realtime add table public.imsg_reacoes;
  end if;
end $$;
