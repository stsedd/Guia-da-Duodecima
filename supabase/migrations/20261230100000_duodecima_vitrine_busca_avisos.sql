-- Retrato na Tabula Famae, busca nas conversas do iMessage e avisos da Acta no aparelho (30/12/2026).
-- Só acrescenta: nenhuma tabela ou função existente muda de formato.
begin;

-- ================================================================ 1. Vitrine da Tabula Famae
-- Miniatura, retrato, capa e nível que a ficha do jogador publica (imagens já reduzidas pelo site).
-- Só membros do servidor veem; o ranking público continua igual para visitantes. O jogador pode esconder.
create table if not exists public.tabula_vitrine (
  personagem_id uuid primary key references public.personagens(id) on delete cascade,
  mostrar boolean not null default true,
  nivel integer check (nivel between 1 and 999),
  mini text check (mini is null or char_length(mini) <= 16000),
  foto text check (foto is null or char_length(foto) <= 160000),
  capa text check (capa is null or char_length(capa) <= 160000),
  atualizado_em timestamptz not null default now()
);
alter table public.tabula_vitrine enable row level security;
revoke all on public.tabula_vitrine from public, anon, authenticated;

create or replace function public.tabula_imagem_ok(img text, teto integer) returns boolean
language sql immutable set search_path = '' as $$
  select img = '' or (char_length(img) <= teto and img ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$');
$$;

create or replace function public.tabula_exigir_dono_da_ficha(personagem uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.eh_membro() or not exists (
    select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o jogador do personagem muda o retrato dele.' using errcode = '42501';
  end if;
end $$;

-- Imagem nula = não mexe; vazia = tira.
create or replace function public.tabula_vitrine_publicar(personagem uuid, nivel integer default null, mini text default null,
                                                          foto text default null, capa text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.tabula_exigir_dono_da_ficha(personagem);
  if not coalesce(public.tabula_imagem_ok(mini, 16000), true) or not coalesce(public.tabula_imagem_ok(foto, 160000), true)
     or not coalesce(public.tabula_imagem_ok(capa, 160000), true) then
    raise exception 'Imagem inválida.' using errcode = '22023';
  end if;
  insert into public.tabula_vitrine as v (personagem_id) values (personagem) on conflict (personagem_id) do nothing;
  update public.tabula_vitrine v set
      nivel = coalesce(greatest(1, least(tabula_vitrine_publicar.nivel, 999)), v.nivel),
      mini = case when tabula_vitrine_publicar.mini is null then v.mini else nullif(tabula_vitrine_publicar.mini, '') end,
      foto = case when tabula_vitrine_publicar.foto is null then v.foto else nullif(tabula_vitrine_publicar.foto, '') end,
      capa = case when tabula_vitrine_publicar.capa is null then v.capa else nullif(tabula_vitrine_publicar.capa, '') end,
      atualizado_em = now()
   where v.personagem_id = personagem and v.mostrar;
  return found;   -- falso: o jogador escondeu, nada foi guardado
end $$;

-- Esconder apaga as imagens guardadas; mostrar de novo espera a ficha publicar outra vez.
create or replace function public.tabula_vitrine_mostrar(personagem uuid, ligado boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.tabula_exigir_dono_da_ficha(personagem);
  insert into public.tabula_vitrine as v (personagem_id, mostrar) values (personagem, ligado)
  on conflict (personagem_id) do update set mostrar = excluded.mostrar, atualizado_em = now(),
    nivel = case when excluded.mostrar then v.nivel end, mini = case when excluded.mostrar then v.mini end,
    foto = case when excluded.mostrar then v.foto end, capa = case when excluded.mostrar then v.capa end;
end $$;

-- Miniaturas da lista (só membros; visitante recebe lista vazia).
create or replace function public.tabula_minis() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.eh_membro() then coalesce((
    select jsonb_object_agg(v.personagem_id, v.mini)
      from public.tabula_vitrine v join public.personagens p on p.id = v.personagem_id
     where v.mostrar and v.mini is not null and p.publico and p.excluido_em is null), '{}'::jsonb) else '{}'::jsonb end;
$$;

create or replace function public.tabula_cartao(personagem uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.eh_membro() then (
    select jsonb_build_object('nivel', case when v.mostrar then v.nivel end, 'foto', case when v.mostrar then v.foto end,
                              'capa', case when v.mostrar then v.capa end, 'mostrar', coalesce(v.mostrar, true),
                              'meu', p.jogador_id is not distinct from auth.uid())
      from public.personagens p left join public.tabula_vitrine v on v.personagem_id = p.id
     where p.id = personagem and p.publico and p.excluido_em is null) end;
$$;

-- ================================================================ 2. Busca nas conversas do iMessage
create or replace function public.imsg_norm(t text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(regexp_replace(coalesce(t, ''), '⟦[^⟧]*⟧', '', 'g')),
                   'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
$$;

-- Só o que este perfil já pode ler: as conversas dele e os grupos no período em que participou.
create or replace function public.imsg_buscar(perfil uuid, termo text, conversa uuid default null, grupo uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := btrim(public.imsg_norm(termo));
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if char_length(t) < 2 then return '[]'::jsonb; end if;
  t := left(t, 80);
  return coalesce((
    select jsonb_agg(jsonb_build_object('tipo', r.tipo, 'alvo', r.alvo, 'id', r.id, 'texto', r.texto, 'minha', r.minha,
                                        'autor_nome', r.autor_nome, 'em', r.em) order by r.em desc)
      from (
        select u.* from (
          select 'dm'::text as tipo, c.id as alvo, m.id, m.texto, m.autor = perfil as minha, a.nome as autor_nome, m.criada_em as em
            from public.imsg_conversas c
            join public.imsg_mensagens m on m.conversa_id = c.id
            join public.imsg_perfis a on a.id = m.autor
           where (c.a = perfil or c.b = perfil) and grupo is null and (conversa is null or c.id = conversa)
             and m.apagada_em is null and position(t in public.imsg_norm(m.texto)) > 0
          union all
          select 'grupo', gm.grupo_id, m.id, m.texto, m.autor is not distinct from perfil, a.nome, m.criada_em
            from public.imsg_grupo_membros gm
            join public.imsg_grupo_mensagens m on m.grupo_id = gm.grupo_id
             and m.criada_em >= gm.entrou_em and (gm.saiu_em is null or m.criada_em <= gm.saiu_em)
            left join public.imsg_perfis a on a.id = m.autor
           where gm.perfil_id = perfil and conversa is null and (grupo is null or gm.grupo_id = grupo)
             and m.tipo <> 'sistema' and m.apagada_em is null and position(t in public.imsg_norm(m.texto)) > 0
        ) u order by u.em desc limit 50) r
  ), '[]'::jsonb);
end $$;

-- ================================================================ 3. Avisos da Acta no aparelho
-- Usa a mesma inscrição do iMessage; cada aparelho liga ou desliga a Acta separadamente.
alter table public.imsg_push_inscricoes add column if not exists acta boolean not null default true;

create or replace function public.acta_push_estado(endpoint text) returns boolean
language sql stable security definer set search_path = '' as $$
  select i.acta from public.imsg_push_inscricoes i where i.endpoint = acta_push_estado.endpoint and i.jogador = auth.uid();
$$;
create or replace function public.acta_push_ligar(endpoint text, ligado boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.acta_exigir();
  update public.imsg_push_inscricoes i set acta = ligado where i.endpoint = acta_push_ligar.endpoint and i.jogador = auth.uid();
end $$;

-- A mesma regra de acta_pode(), para outra conta que não a atual (o envio roda sem usuário).
create or replace function public.acta_pode_jogador(jogador uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case public.acta_modo()
    when 'desligada' then false
    when 'membros' then exists (select 1 from public.perfis p where p.id = jogador and p.membro)
    when 'convidados' then exists (select 1 from public.papeis x where x.usuario_id = jogador and x.papel = 'dono')
      or (exists (select 1 from public.perfis p where p.id = jogador and p.membro) and exists (select 1 from public.acta_convidados c where c.jogador_id = jogador))
    else exists (select 1 from public.papeis x where x.usuario_id = jogador and x.papel = 'dono') end;
$$;

-- Quem recebe: o dono do perfil avisado (ou os gestores, nas contas oficiais), menos quem escreveu.
-- O aviso leva só o perfil público de quem escreveu, nunca a conta por trás dele.
create or replace function public.acta_push_destinos(aviso bigint)
returns table (inscricao uuid, endpoint text, p256dh text, auth text, perfil uuid, perfil_arroba text,
               de_nome text, de_arroba text, tipo text, texto text, foto boolean, post bigint, em timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.endpoint, i.p256dh, i.auth, p.id, p.arroba, d.nome, d.arroba, n.tipo, x.texto,
         exists (select 1 from public.acta_midias f where f.post_id = x.id), x.id, n.em
    from public.acta_notificacoes n
    join public.acta_perfis p on p.id = n.perfil_id and p.excluido_em is null
    join public.acta_perfis d on d.id = n.de_perfil and d.excluido_em is null
    join public.acta_posts x on x.id = n.post_id and x.apagado_em is null
    join lateral (
      select o.jogador_id from public.acta_donos o where o.perfil_id = p.id
      union select g.jogador_id from public.acta_gestores g where g.perfil_id = p.id and p.oficial) quem on true
    join public.imsg_push_inscricoes i on i.jogador = quem.jogador_id and i.acta
   where n.id = aviso and n.tipo in ('resposta', 'mencao', 'citacao') and public.acta_pode_jogador(quem.jogador_id)
     and not exists (select 1 from public.acta_donos eu where eu.perfil_id = d.id and eu.jogador_id = quem.jogador_id);
$$;

create or replace function public.acta_push_convite(jogador uuid)
returns table (inscricao uuid, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.endpoint, i.p256dh, i.auth from public.imsg_push_inscricoes i
   where i.jogador = acta_push_convite.jogador and i.acta and public.acta_modo() = 'convidados' and public.acta_pode_jogador(i.jogador);
$$;

-- Avisa a Edge Function (pg_net, sem esperar). Falha aqui nunca impede o post nem o convite.
create or replace function public.acta_push_gatilho() returns trigger
language plpgsql security definer set search_path = '' as $$
declare codigo text; corpo jsonb; l jsonb := to_jsonb(new);
begin
  begin
    if TG_TABLE_NAME = 'acta_convidados' then corpo := jsonb_build_object('tipo', 'acta-convite', 'jogador', l->>'jogador_id');
    elsif l->>'tipo' in ('resposta', 'mencao', 'citacao') then corpo := jsonb_build_object('tipo', 'acta', 'id', (l->>'id')::bigint);
    else return new; end if;
    select decrypted_secret into codigo from vault.decrypted_secrets where name = 'imsg_push_codigo' limit 1;
    if codigo is not null and exists (select 1 from public.imsg_push_inscricoes i where i.acta limit 1) then
      perform net.http_post(
        url := 'https://ovgshjdzowyxagqxrtny.supabase.co/functions/v1/imsg-push', body := corpo,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-codigo', codigo), timeout_milliseconds := 10000);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists acta_push_aviso on public.acta_notificacoes;
create trigger acta_push_aviso after insert on public.acta_notificacoes for each row execute function public.acta_push_gatilho();
drop trigger if exists acta_push_convidado on public.acta_convidados;
create trigger acta_push_convidado after insert on public.acta_convidados for each row execute function public.acta_push_gatilho();

-- ================================================================ permissões
do $$
declare f text;
begin
  foreach f in array array['tabula_imagem_ok(text, integer)', 'tabula_exigir_dono_da_ficha(uuid)', 'imsg_norm(text)', 'acta_pode_jogador(uuid)', 'acta_push_gatilho()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['acta_push_destinos(bigint)', 'acta_push_convite(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['tabula_vitrine_publicar(uuid, integer, text, text, text)', 'tabula_vitrine_mostrar(uuid, boolean)', 'tabula_minis()',
    'tabula_cartao(uuid)', 'imsg_buscar(uuid, text, uuid, uuid)', 'acta_push_estado(text)', 'acta_push_ligar(text, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

commit;
