-- Testes da segunda versão da Acta (migração 20261229180000). Rode DEPOIS dela.
-- Tudo é criado em contas de teste e desfeito no fim: o bloco termina com um erro de propósito,
-- que mostra os resultados. "FALHOU" no texto indica problema.
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid(); u4 uuid := gen_random_uuid();
  a1 uuid; a2 uuid; a3 uuid; r jsonb; x jsonb; out text := ''; falhas int := 0;
  p1 bigint; p2 bigint; p3 bigint; p4 bigint; enq bigint; seq bigint; f text;
  m uuid;
begin
  create temp table ok_(nome text, passou boolean) on commit drop;
  insert into auth.users (id, aud, role, email) values
    (u1,'authenticated','authenticated','v1@teste.invalid'),(u2,'authenticated','authenticated','v2@teste.invalid'),
    (u3,'authenticated','authenticated','v3@teste.invalid'),(u4,'authenticated','authenticated','v4@teste.invalid');
  insert into public.perfis (id, membro, membro_verificado_em, discord_usuario) values
    (u1,true,now(),'v2_dono'),(u2,true,now(),'v2_jogador2'),(u3,true,now(),'v2_jogador3'),(u4,true,now(),'v2_jogador4')
  on conflict (id) do update set membro = true, membro_verificado_em = now(), discord_usuario = excluded.discord_usuario;
  insert into public.papeis (usuario_id, papel) values (u1, 'dono') on conflict (usuario_id) do update set papel = excluded.papel;
  update public.config set valor = 'membros' where chave = 'acta_acesso';

  perform set_config('request.jwt.claim.sub', u1::text, true); a1 := (public.acta_criar_perfil('vum', 'Um', '')->>'id')::uuid;
  perform set_config('request.jwt.claim.sub', u2::text, true); a2 := (public.acta_criar_perfil('v.dois', 'Dois', '')->>'id')::uuid;
  perform set_config('request.jwt.claim.sub', u3::text, true); a3 := (public.acta_criar_perfil('vtres', 'Três Águias', '')->>'id')::uuid;

  -- Menções
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r := public.acta_postar(a2, 'Olá @VTRES, viu? @vtres #SaturnaliaTeste. mail@vum.com'); p1 := (r->>'id')::bigint;
  insert into ok_ select 'menção avisa uma vez só', (select count(*) = 1 from public.acta_notificacoes where perfil_id = a3 and tipo = 'mencao' and post_id = p1);
  insert into ok_ select 'e-mail não vira menção', not exists (select 1 from public.acta_notificacoes where perfil_id = a1);
  perform set_config('request.jwt.claim.sub', u3::text, true);
  r := public.acta_postar(a3, 'oi @v.dois.', '{}', p1); p2 := (r->>'id')::bigint;
  insert into ok_ select 'resposta com @ do autor avisa uma vez', (select array_agg(tipo) = array['resposta'] from public.acta_notificacoes where perfil_id = a2);

  -- Reações
  r := public.acta_curtir(a3, p1, true);
  insert into ok_ values ('curtir no formato antigo', r->>'minha_reacao' = 'curtir' and (r->>'n_curtidas')::int = 1);
  r := public.acta_curtir(a3, p1, true, 'luto');
  insert into ok_ values ('trocar reação não soma', (r->>'n_curtidas')::int = 1 and r->'reacoes' = '{"luto":1}'::jsonb);
  begin perform public.acta_curtir(a3, p1, true, 'xx'); insert into ok_ values ('reação desconhecida recusada', false); exception when invalid_parameter_value then insert into ok_ values ('reação desconhecida recusada', true); end;
  insert into ok_ select 'uma notificação de reação', (select count(*) = 1 from public.acta_notificacoes where perfil_id = a2 and tipo = 'curtida');

  -- Citação
  r := public.acta_postar(a3, 'vejam isto', '{}', null, p1); p3 := (r->>'id')::bigint;
  insert into ok_ values ('citação traz o post', (r->'cita'->>'id')::bigint = p1 and r->'cita'->>'texto' like 'Olá%');
  insert into ok_ select 'citação avisa', exists (select 1 from public.acta_notificacoes where perfil_id = a2 and tipo = 'citacao');

  -- Busca e em alta
  insert into ok_ values ('hashtag inteira', jsonb_array_length(public.acta_buscar_posts(a3, '#saturnaliateste')) = 1);
  insert into ok_ values ('hashtag pela metade não acha', jsonb_array_length(public.acta_buscar_posts(a3, '#saturnalia')) = 0);
  insert into ok_ values ('texto sem acento acha', jsonb_array_length(public.acta_buscar_posts(a3, 'ola @vtres')) = 1);
  insert into ok_ values ('nome sem acento acha perfil', jsonb_array_length(public.acta_buscar_perfis('tres aguias')) = 1);
  insert into ok_ values ('% não é curinga', jsonb_array_length(public.acta_buscar_posts(a3, '%%%')) = 0);
  perform public.acta_postar(a3, 'também #saturnaliateste');
  insert into ok_ select 'em alta conta 2', exists (select 1 from jsonb_array_elements(public.acta_descobrir(a3)->'em_alta') e where lower(e->>'tag') = 'saturnaliateste' and (e->>'n')::int = 2);
  insert into ok_ select 'sugestões sem mim', not exists (select 1 from jsonb_array_elements(public.acta_descobrir(a3)->'sugestoes') e where (e->>'id')::uuid = a3);

  -- Fio em árvore
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r := public.acta_postar(a2, 'resposta da resposta', '{}', p2); p4 := (r->>'id')::bigint;
  r := public.acta_fio(p1, a2);
  insert into ok_ values ('fio traz as aninhadas', jsonb_array_length(r->'respostas') = 2);
  insert into ok_ values ('fio de baixo traz os de cima', jsonb_array_length(public.acta_fio(p4, a2)->'acima') = 2);

  -- Sequência
  r := public.acta_postar_sequencia(a2, array['um', 'dois', 'três']); seq := (r->>'id')::bigint;
  insert into ok_ values ('sequência marcada', (r->>'sequencia')::boolean and jsonb_array_length(public.acta_fio(seq, a2)->'respostas') = 2);
  begin perform public.acta_postar_sequencia(a2, array['fica', repeat('x', 281)]); insert into ok_ values ('sequência é tudo ou nada', false);
  exception when others then insert into ok_ select 'sequência é tudo ou nada', not exists (select 1 from public.acta_posts where perfil_id = a2 and texto = 'fica'); end;

  -- Enquete
  r := public.acta_postar(a2, 'qual?', '{}', null, null, '{}', '{"opcoes":["Marte","Vênus",""],"horas":72}'); enq := (r->>'id')::bigint;
  insert into ok_ values ('enquete criada com 2 opções', jsonb_array_length(r->'enquete'->'opcoes') = 2);
  begin perform public.acta_postar(a2, 'q', '{}', null, null, '{}', '{"opcoes":["só uma"]}'); insert into ok_ values ('enquete com 1 opção recusada', false); exception when others then insert into ok_ values ('enquete com 1 opção recusada', true); end;
  perform set_config('request.jwt.claim.sub', u3::text, true);
  r := public.acta_fio(enq, a3)->'post'->'enquete';
  insert into ok_ values ('votos escondidos antes de votar', r->'opcoes'->0->'votos' = 'null'::jsonb);
  r := public.acta_votar(a3, enq, 2)->'enquete';
  insert into ok_ values ('voto contado', (r->>'meu_voto')::int = 2 and (r->'opcoes'->1->>'votos')::int = 1);
  begin perform public.acta_votar(a3, enq, 1); insert into ok_ values ('segundo voto recusado', false); exception when unique_violation then insert into ok_ values ('segundo voto recusado', true); end;
  perform set_config('request.jwt.claim.sub', u1::text, true);
  begin perform public.acta_votar(a1, enq, 3); insert into ok_ values ('opção inexistente recusada', false); exception when invalid_parameter_value then insert into ok_ values ('opção inexistente recusada', true); end;
  update public.acta_enquetes set encerra_em = now() - interval '1 minute' where post_id = enq;
  begin perform public.acta_votar(a1, enq, 1); insert into ok_ values ('enquete encerrada não aceita voto', false); exception when invalid_parameter_value then insert into ok_ values ('enquete encerrada não aceita voto', true); end;

  -- Fixar, salvar, listas
  perform set_config('request.jwt.claim.sub', u2::text, true);
  perform public.acta_fixar(a2, p1);
  insert into ok_ values ('fixado aparece no perfil', (public.acta_perfil('v.dois', a2)->'fixado'->>'id')::bigint = p1);
  begin perform public.acta_fixar(a2, p3); insert into ok_ values ('não fixa post alheio', false); exception when insufficient_privilege then insert into ok_ values ('não fixa post alheio', true); end;
  perform set_config('request.jwt.claim.sub', u3::text, true);
  perform public.acta_salvar(a3, p1);
  insert into ok_ values ('salvo na lista', (public.acta_salvos_de(a3)->0->'post'->>'id')::bigint = p1);
  begin perform public.acta_salvos_de(a2); insert into ok_ values ('salvos são privados', false); exception when others then insert into ok_ values ('salvos são privados', true); end;
  perform public.acta_seguir(a3, a2, true);
  insert into ok_ values ('listas de seguidores', (public.acta_ligados(a2, a3, 'seguidores')->0->>'arroba') = 'vtres' and (public.acta_ligados(a3, a3, 'seguindo')->0->>'eu_sigo')::boolean);

  -- Silenciar
  perform set_config('request.jwt.claim.sub', u1::text, true);
  perform public.acta_silenciar(a1, a2);
  insert into ok_ select 'silenciado some da linha', not exists (select 1 from jsonb_array_elements(public.acta_linha(a1, 'todos')) e where e->'post'->'autor'->>'arroba' = 'v.dois');
  insert into ok_ values ('perfil mostra silenciado', (public.acta_perfil('v.dois', a1)->>'silenciei')::boolean);
  perform set_config('request.jwt.claim.sub', u2::text, true);
  perform public.acta_postar(a2, '@vum olhe aqui');
  insert into ok_ select 'silenciado não avisa', not exists (select 1 from public.acta_notificacoes where perfil_id = a1);

  -- Bloqueio nas novidades
  perform public.acta_bloquear(a2, a3, true);
  perform set_config('request.jwt.claim.sub', u3::text, true);
  begin perform public.acta_postar(a3, 'cito', '{}', null, p1); insert into ok_ values ('bloqueado não cita', false); exception when others then insert into ok_ values ('bloqueado não cita', true); end;
  begin perform public.acta_votar(a3, enq, 1); insert into ok_ values ('bloqueado não vota', false); exception when others then insert into ok_ values ('bloqueado não vota', true); end;
  perform public.acta_postar(a3, 'ei @v.dois sou eu');
  insert into ok_ select 'bloqueado não menciona', not exists (select 1 from public.acta_notificacoes where perfil_id = a2 and tipo = 'mencao');
  perform set_config('request.jwt.claim.sub', u2::text, true);
  perform public.acta_bloquear(a2, a3, false);

  -- Descrição da foto
  r := public.acta_midia_reservar(u2, a2, 'post', gen_random_uuid(), 1000, 'image/webp', 80, 60); m := (r->>'id')::uuid;
  perform public.acta_midia_pronta(u2, m);
  r := public.acta_postar(a2, '', array[m], null, null, array['uma águia']);
  insert into ok_ values ('descrição da foto', r->'fotos'->0->>'descricao' = 'uma águia');

  -- Notificações: filtro
  insert into ok_ select 'filtro de menções', not exists (select 1 from jsonb_array_elements(public.acta_notificacoes_de(a2, null, 'mencoes')) e where e->>'tipo' not in ('mencao','resposta','citacao'))
    and jsonb_array_length(public.acta_notificacoes_de(a2, null, 'mencoes')) > 0;

  -- Apagar limpa fixado, salvo e citação
  perform public.acta_apagar(p1);
  insert into ok_ values ('apagado sai do fixado', public.acta_perfil('v.dois', a2)->'fixado' = 'null'::jsonb);
  perform set_config('request.jwt.claim.sub', u3::text, true);
  insert into ok_ values ('apagado sai dos salvos', jsonb_array_length(public.acta_salvos_de(a3)) = 0);
  insert into ok_ values ('citação de apagado fica oculta', (public.acta_fio(p3, a3)->'post'->'cita'->>'oculto')::boolean);

  -- Convidados: só Donos
  begin perform public.acta_adm_convidados('v2'); insert into ok_ values ('membro não vê convidados', false); exception when others then insert into ok_ values ('membro não vê convidados', true); end;
  perform set_config('request.jwt.claim.sub', u1::text, true);
  insert into ok_ values ('Dono procura membro', jsonb_array_length(public.acta_adm_convidados('v2_jogador4')) = 1);
  perform public.acta_adm_convidar(u4, true);
  perform public.acta_adm_acesso('convidados');
  perform set_config('request.jwt.claim.sub', u4::text, true);
  insert into ok_ values ('convidado entra', (public.acta_acesso()->>'pode')::boolean);
  perform set_config('request.jwt.claim.sub', u1::text, true);
  perform public.acta_adm_convidar(u4, false);
  perform set_config('request.jwt.claim.sub', u4::text, true);
  insert into ok_ values ('convite retirado', not (public.acta_acesso()->>'pode')::boolean);

  -- Anonimato: nada que sai para outro membro leva a conta de ninguém.
  perform set_config('request.jwt.claim.sub', u1::text, true); perform public.acta_adm_acesso('membros');
  perform set_config('request.jwt.claim.sub', u3::text, true);
  x := jsonb_build_array(public.acta_linha(a3), public.acta_fio(enq, a3), public.acta_perfil('v.dois', a3), public.acta_buscar_posts(a3, 'olhe'), public.acta_descobrir(a3),
                         public.acta_ligados(a2, a3), public.acta_notificacoes_de(a3), public.acta_salvos_de(a3));
  insert into ok_ values ('anonimato', position(u2::text in x::text) = 0 and position(u1::text in x::text) = 0 and position('v2_' in x::text) = 0);

  -- Permissões
  insert into ok_ select 'tabela fechada: ' || t, not has_table_privilege('authenticated', 'public.' || t, 'select') and not has_table_privilege('anon', 'public.' || t, 'select')
    from unnest(array['acta_salvos', 'acta_silenciados', 'acta_enquetes', 'acta_votos']) t;
  insert into ok_ select 'anon não chama ' || p.proname, not has_function_privilege('anon', p.oid, 'execute')
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname like 'acta\_%';
  insert into ok_ select 'interna fechada: ' || p.proname, not has_function_privilege('authenticated', p.oid, 'execute')
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'
     and p.proname in ('acta_silenciou', 'acta_norm', 'acta_enquete_json', 'acta_reacoes_json', 'acta_post_oculto', 'acta_fotos_json', 'acta_post_json', 'acta_notificar');
  insert into ok_ select 'sem versões repetidas', not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname like 'acta\_%' group by p.proname having count(*) > 1);

  select count(*) filter (where not coalesce(passou, false)), string_agg(nome, ' | ') filter (where not coalesce(passou, false)) into falhas, out from ok_;
  raise exception 'RESULTADO (tudo desfeito): % verificações, % falhas. %', (select count(*) from ok_), falhas, coalesce('FALHOU: ' || out, '');
end $$;
