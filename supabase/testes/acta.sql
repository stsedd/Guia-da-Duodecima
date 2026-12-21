-- Testes da Acta Diurna. Rode DEPOIS da migração 20261221150000 (ou junto, na mesma transação).
-- Tudo é criado em contas de teste e desfeito no fim: o bloco termina com um erro de propósito,
-- que mostra os resultados e desfaz tudo.
do $$
declare
  u1 uuid := gen_random_uuid();   -- Dono
  u2 uuid := gen_random_uuid();   -- membro
  u3 uuid := gen_random_uuid();   -- membro
  u4 uuid := gen_random_uuid();   -- Mestre (Staff, não Dono)
  p1 jsonb; p2 jsonb; p3 jsonb; r jsonb; x jsonb; t text; out text := ''; ok boolean;
  a1 uuid; a2 uuid; a3 uuid; principia uuid; post1 bigint; post2 bigint; resp1 bigint; m1 uuid; av1 uuid; av2 uuid; n int;
  modo0 text;
  procedure_falha text;
begin
  select valor into modo0 from public.config where chave = 'acta_acesso';
  insert into auth.users (id, aud, role, email) values
    (u1,'authenticated','authenticated','acta1@teste.invalid'),(u2,'authenticated','authenticated','acta2@teste.invalid'),
    (u3,'authenticated','authenticated','acta3@teste.invalid'),(u4,'authenticated','authenticated','acta4@teste.invalid');
  insert into public.perfis (id, membro, membro_verificado_em, discord_usuario) values
    (u1,true,now(),'dono_teste'),(u2,true,now(),'jogador2'),(u3,true,now(),'jogador3'),(u4,true,now(),'admin4')
  on conflict (id) do update set membro = true, membro_verificado_em = now(), discord_usuario = excluded.discord_usuario;
  insert into public.papeis (usuario_id, papel) values (u1, 'dono'), (u4, 'mestre') on conflict (usuario_id) do update set papel = excluded.papel;
  update public.config set valor = 'donos' where chave = 'acta_acesso';
  select id into principia from public.acta_perfis where arroba = 'principia' and excluido_em is null;

  -- 1. Modo "donos": membro comum não entra.
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r := public.acta_acesso();
  out := out || format('1 membro em modo donos pode=%s | ', r->>'pode');
  begin perform public.acta_meus(); out := out || '1b FALHOU (entrou) | ';
  exception when others then out := out || format('1b bloqueado %s | ', sqlstate); end;

  -- 2. Dono cria perfil; @ reservado, curto, com _ e repetido são recusados.
  perform set_config('request.jwt.claim.sub', u1::text, true);
  p1 := public.acta_criar_perfil('Fofoca', 'Fofocas da Via', 'quem sabe, sabe'); a1 := (p1->>'id')::uuid;
  out := out || format('2 dono criou @%s | ', p1->>'arroba');
  foreach t in array array['principia', 'a', 'ab_c', 'FOFOCA', 'abcdefghijklmnopq'] loop
    begin perform public.acta_criar_perfil(t, 'x'); out := out || format('2 FALHOU aceitou %s | ', t);
    exception when others then out := out || format('2 recusou %s (%s) | ', t, sqlstate); end;
  end loop;
  r := public.acta_meus();
  out := out || format('2c dono vê %s perfis (1 seu + 6 oficiais) | ', jsonb_array_length(r));

  -- 3. Libera para membros.
  perform public.acta_adm_acesso('membros');
  perform set_config('request.jwt.claim.sub', u2::text, true);
  p2 := public.acta_criar_perfil('Misterio', 'Mistério', ''); a2 := (p2->>'id')::uuid;
  perform set_config('request.jwt.claim.sub', u3::text, true);
  p3 := public.acta_criar_perfil('leitor', 'Leitor', ''); a3 := (p3->>'id')::uuid;
  out := out || '3 membros criaram perfis | ';

  -- 4. Limite de 10 perfis.
  for n in 2 .. 10 loop perform public.acta_criar_perfil('extra' || n, 'Extra'); end loop;
  begin perform public.acta_criar_perfil('extra11', 'Extra'); out := out || '4 FALHOU passou de 10 | ';
  exception when others then out := out || format('4 11º recusado (%s) | ', sqlstate); end;

  -- 5. Post, curtida, repost, resposta e notificações.
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r := public.acta_postar(a2, 'primeiro post da Acta'); post1 := (r->>'id')::bigint;
  begin perform public.acta_postar(a2, repeat('x', 281)); out := out || '5 FALHOU aceitou 281 | ';
  exception when others then out := out || format('5 281 recusado (%s) | ', sqlstate); end;
  begin perform public.acta_postar(a3, 'me passando por outro'); out := out || '5 FALHOU postou como perfil alheio | ';
  exception when others then out := out || format('5 perfil alheio recusado (%s) | ', sqlstate); end;
  perform set_config('request.jwt.claim.sub', u3::text, true);
  perform public.acta_curtir(a3, post1, true);
  perform public.acta_curtir(a3, post1, false);
  perform public.acta_curtir(a3, post1, true);
  perform public.acta_repostar(a3, post1, true);
  r := public.acta_postar(a3, 'quem é você?', '{}', post1); resp1 := (r->>'id')::bigint;
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r := public.acta_notificacoes_de(a2);
  out := out || format('5 notificações de @Misterio: %s (%s) | ', jsonb_array_length(r),
                       (select string_agg(e->>'tipo', ',') from jsonb_array_elements(r) e));
  out := out || format('5 selo=%s | ', public.acta_nao_lidas());

  -- 6. Anonimato: nada que sai para u3 leva o id da conta de u2.
  perform set_config('request.jwt.claim.sub', u3::text, true);
  x := jsonb_build_array(public.acta_linha(a3, 'todos'), public.acta_perfil('misterio', a3), public.acta_fio(post1, a3),
                         public.acta_buscar_perfis('mis'));
  out := out || format('6 anonimato: id de u2 aparece? %s | conta de u2 aparece? %s | meu=%s | ',
                       position(u2::text in x::text) > 0, position('jogador2' in x::text) > 0,
                       (public.acta_fio(post1, a3)->'post'->>'meu'));
  begin perform public.acta_adm_dono(a2); out := out || '6 FALHOU membro viu o dono | ';
  exception when others then out := out || format('6 membro não vê o dono (%s) | ', sqlstate); end;
  perform set_config('request.jwt.claim.sub', u1::text, true);
  out := out || format('6 Dono vê o dono: %s | ', public.acta_adm_dono(a2)->>'discord');

  -- 7. Linha do tempo: post + repost; aba Seguindo.
  perform set_config('request.jwt.claim.sub', u3::text, true);
  r := public.acta_linha(a3, 'todos');
  out := out || format('7 todos: %s itens (%s) | ', jsonb_array_length(r), (select string_agg(e->>'tipo', ',') from jsonb_array_elements(r) e));
  r := public.acta_linha(a3, 'seguindo');
  out := out || format('7 seguindo antes de seguir: %s | ', (select string_agg(e->>'tipo', ',') from jsonb_array_elements(r) e));
  perform public.acta_seguir(a3, a2, true);
  r := public.acta_linha(a3, 'seguindo');
  out := out || format('7 seguindo depois: %s | ', (select string_agg(e->>'tipo', ',') from jsonb_array_elements(r) e));

  -- 8. Bloqueio: @Misterio bloqueia @leitor.
  perform set_config('request.jwt.claim.sub', u2::text, true);
  perform public.acta_bloquear(a2, a3, true);
  r := public.acta_linha(a2, 'todos');
  out := out || format('8 quem bloqueou vê posts do bloqueado? %s | ', position(a3::text in r::text) > 0);
  perform set_config('request.jwt.claim.sub', u3::text, true);
  begin perform public.acta_curtir(a3, post1, true); out := out || '8 FALHOU bloqueado curtiu | ';
  exception when others then out := out || format('8 bloqueado não curte (%s) | ', sqlstate); end;
  out := out || format('8 seguir desfeito? %s | ', not exists (select 1 from public.acta_seguindo where seguidor = a3 and seguido = a2));
  perform set_config('request.jwt.claim.sub', u2::text, true);
  perform public.acta_bloquear(a2, a3, false);

  -- 9. Apagar: alheio não; autor sim; Donos continuam vendo; Staff apaga qualquer um.
  perform set_config('request.jwt.claim.sub', u3::text, true);
  begin perform public.acta_apagar(post1); out := out || '9 FALHOU apagou post alheio | ';
  exception when others then out := out || format('9 alheio não apaga (%s) | ', sqlstate); end;
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r := public.acta_postar(a2, 'segundo post'); post2 := (r->>'id')::bigint;
  perform public.acta_apagar(post1);
  perform set_config('request.jwt.claim.sub', u3::text, true);
  r := public.acta_linha(a3, 'todos');
  out := out || format('9 membro vê o apagado? %s | ', exists (select 1 from jsonb_array_elements(r) e where (e->'post'->>'id')::bigint = post1));
  perform set_config('request.jwt.claim.sub', u1::text, true);
  r := public.acta_linha(a1, 'todos');
  out := out || format('9 Dono vê o apagado com texto: %s | ',
    (select e->'post'->>'texto' from jsonb_array_elements(r) e where (e->'post'->>'id')::bigint = post1 and e->>'tipo' = 'post'));
  perform set_config('request.jwt.claim.sub', u4::text, true);
  perform public.acta_apagar(post2);
  out := out || format('9 Mestre apagou (pela staff=%s) | ', (select apagado_pela_staff from public.acta_posts where id = post2));
  begin perform public.acta_adm_dono(a2); out := out || '9 FALHOU Mestre viu o dono | ';
  exception when others then out := out || format('9 Mestre não vê o dono (%s) | ', sqlstate); end;

  -- 10. @ troca uma vez a cada 30 dias.
  perform set_config('request.jwt.claim.sub', u2::text, true);
  perform public.acta_editar_perfil(a2, 'Enigma', 'Enigma', 'bio');
  begin perform public.acta_editar_perfil(a2, 'Enigma2', 'Enigma', 'bio'); out := out || '10 FALHOU trocou 2x | ';
  exception when others then out := out || format('10 segunda troca recusada (%s) | ', sqlstate); end;

  -- 11. Conta oficial: membro não posta; Dono posta.
  begin perform public.acta_postar(principia, 'golpe!'); out := out || '11 FALHOU membro postou pela Principia | ';
  exception when others then out := out || format('11 membro não posta pela Principia (%s) | ', sqlstate); end;
  perform set_config('request.jwt.claim.sub', u1::text, true);
  r := public.acta_postar(principia, 'Aviso oficial.');
  out := out || format('11 Dono postou pela Principia (meu=%s) | ', r->>'meu');

  -- 12. Fotos (como a Edge Function chama).
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r := public.acta_midia_reservar(u2, a2, 'post', gen_random_uuid(), 100000, 'image/webp', 800, 600); m1 := (r->>'id')::uuid;
  perform public.acta_midia_pronta(u2, m1);
  out := out || format('12 chave sem dono? %s | ', position(u2::text in (r->>'chave')) = 0 and (r->>'chave') ~ '^acta/');
  r := public.acta_postar(a2, '', array[m1]);
  out := out || format('12 post só com foto: %s foto(s) | ', jsonb_array_length(r->'fotos'));
  r := public.acta_midias_legiveis(u3, array[m1]);
  out := out || format('12 outro membro vê a foto: %s | ', jsonb_array_length(r));
  r := public.acta_midia_reservar(u2, a2, 'avatar', gen_random_uuid(), 50000, 'image/webp', 400, 400); av1 := (r->>'id')::uuid;
  perform public.acta_midia_pronta(u2, av1);
  r := public.acta_midia_reservar(u2, a2, 'avatar', gen_random_uuid(), 50000, 'image/webp', 400, 400); av2 := (r->>'id')::uuid;
  perform public.acta_midia_pronta(u2, av2);
  out := out || format('12 foto de perfil trocada (antiga descartada=%s, na lista de limpeza=%s) | ',
    (select estado from public.acta_midias where id = av1) = 'descartado',
    position(av1::text in public.acta_midia_orfas(50)::text) > 0);
  begin perform public.acta_midia_reservar(u3, a2, 'post', gen_random_uuid(), 1000, 'image/webp', 10, 10); out := out || '12 FALHOU reservou foto em perfil alheio | ';
  exception when others then out := out || format('12 perfil alheio recusado (%s) | ', sqlstate); end;

  -- 13. Modo convidados: membro sem convite fica de fora.
  perform set_config('request.jwt.claim.sub', u1::text, true);
  perform public.acta_adm_acesso('convidados');
  perform set_config('request.jwt.claim.sub', u3::text, true);
  out := out || format('13 convidados: membro sem convite pode=%s | ', public.acta_acesso()->>'pode');

  -- 14. Permissões: nenhuma tabela da Acta é lida direto; funções de foto só com a chave de serviço.
  out := out || format('14 site lê acta_donos? %s | acta_posts? %s | anon chama acta_linha? %s | logado chama acta_linha? %s | logado chama acta_midia_reservar? %s',
    has_table_privilege('authenticated', 'public.acta_donos', 'select'),
    has_table_privilege('authenticated', 'public.acta_posts', 'select'),
    has_function_privilege('anon', 'public.acta_linha(uuid, text, timestamptz)', 'execute'),
    has_function_privilege('authenticated', 'public.acta_linha(uuid, text, timestamptz)', 'execute'),
    has_function_privilege('authenticated', 'public.acta_midia_reservar(uuid, uuid, text, uuid, integer, text, integer, integer)', 'execute'));

  raise exception 'RESULTADO (tudo desfeito): %', out;
end $$;
