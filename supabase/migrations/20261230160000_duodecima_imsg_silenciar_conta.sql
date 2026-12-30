-- iMessage (30/12/2026): silenciar de verdade.
-- 1. Grupo silenciado vale para a conta: quem tem dois personagens no mesmo grupo silenciava um e recebia pelo outro.
--    Vale também para um personagem que entrar no grupo depois. Conversa a dois continua por personagem.
-- 2. O site passa a saber quantas não lidas são de conversas silenciadas (fora do número vermelho) e quais
--    reações vieram delas (sem aviso na tela).

create or replace function public.imsg_silenciada(perfil uuid, conversa uuid, grupo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when conversa is not null then
    exists (select 1 from public.imsg_silenciadas s where s.perfil_id = perfil and s.conversa_id = conversa)
  else
    exists (select 1 from public.imsg_silenciadas s
              join public.imsg_perfis q on q.id = s.perfil_id
              join public.imsg_perfis eu on eu.id = perfil and eu.jogador_id = q.jogador_id
             where s.grupo_id = grupo)
  end;
$$;
revoke execute on function public.imsg_silenciada(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.imsg_silenciadas_de(perfil uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  return coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('conversa', s.conversa_id, 'grupo', null) x from public.imsg_silenciadas s where s.perfil_id = perfil and s.conversa_id is not null
      union all
      select jsonb_build_object('conversa', null, 'grupo', gm.grupo_id) from public.imsg_grupo_membros gm
       where gm.perfil_id = perfil and public.imsg_silenciada(perfil, null, gm.grupo_id)) l), '[]'::jsonb);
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
  elsif conversa is not null then
    delete from public.imsg_silenciadas s where s.perfil_id = perfil and s.conversa_id = conversa;
  else
    delete from public.imsg_silenciadas s using public.imsg_perfis q
     where q.id = s.perfil_id and q.jogador_id = auth.uid() and s.grupo_id = grupo;
  end if;
  return public.imsg_silenciadas_de(perfil);
end $$;

create or replace function public.imsg_meus()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  return jsonb_build_object(
    'perfis', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ip.id, 'personagem_id', ip.personagem_id, 'personagem', pe.nome,
               'nome', ip.nome, 'recado', ip.recado, 'cor', ip.cor, 'chave', ip.chave, 'foto', ip.foto,
               'tema', ip.tema,
               'ativo', pe.excluido_em is null,
               'nao_lidas', public.imsg_nao_lidas_de(ip.id) + public.imsg_nao_lidas_grupos_de(ip.id),
               'nao_lidas_mudas',
                 coalesce((select sum(public.imsg_nao_lidas_de(ip.id, s.conversa_id)) from public.imsg_silenciadas s
                             join public.imsg_conversas c on c.id = s.conversa_id and c.bloqueada_por is distinct from ip.id
                            where s.perfil_id = ip.id), 0)
                 + coalesce((select sum(public.imsg_grupo_nao_lidas(gm.grupo_id, ip.id)) from public.imsg_grupo_membros gm
                              where gm.perfil_id = ip.id and gm.saiu_em is null and public.imsg_silenciada(ip.id, null, gm.grupo_id)), 0))
             order by ip.criado_em)
        from public.imsg_perfis ip
        join public.personagens pe on pe.id = ip.personagem_id
       where ip.jogador_id = auth.uid()), '[]'::jsonb),
    'livres', coalesce((
      select jsonb_agg(jsonb_build_object('id', pe.id, 'nome', pe.nome) order by pe.nome)
        from public.personagens pe
       where pe.jogador_id = auth.uid() and pe.excluido_em is null
         and not exists (select 1 from public.imsg_perfis ip where ip.personagem_id = pe.id)), '[]'::jsonb));
end $$;

create or replace function public.imsg_reacoes_recebidas(depois bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  return coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', r.id, 'perfil', alvo.id, 'conversa', r.conversa_id, 'grupo', r.grupo_id,
                              'msg', coalesce(r.msg_id, r.gmsg_id), 'emoji', r.emoji, 'quem', quem.nome, 'em', r.criada_em,
                              'muda', public.imsg_silenciada(alvo.id, r.conversa_id, r.grupo_id)) x
      from public.imsg_reacoes r
      left join public.imsg_mensagens im on im.id = r.msg_id
      left join public.imsg_grupo_mensagens gm on gm.id = r.gmsg_id
      join public.imsg_perfis alvo on alvo.id = coalesce(im.autor, gm.autor)
      join public.imsg_perfis quem on quem.id = r.perfil_id
     where alvo.jogador_id = auth.uid() and quem.jogador_id <> auth.uid()
       and r.id > coalesce(depois, 0) and r.criada_em > now() - interval '14 days'
     order by r.id desc limit 100) s), '[]'::jsonb);
end $$;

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
         and not public.imsg_silenciada(d.id, c.id, null);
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
         and not public.imsg_silenciada(d.id, null, g.id);
  end if;
end $$;
