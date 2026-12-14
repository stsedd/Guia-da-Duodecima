-- Testes das funções de fotos do iMessage. Rode DEPOIS da migração 20261214180000, dentro de
-- "begin; ... " no SQL Editor: tudo é criado em contas de teste e desfeito no fim (o bloco termina
-- com um erro de propósito, que mostra os resultados e desfaz tudo).
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid();
  pe1 uuid; pe2 uuid; pe3 uuid; ip1 uuid; ip2 uuid; ip3 uuid; conv uuid; grp uuid;
  r jsonb; r2 jsonb; out text := ''; usados0 bigint; usados1 bigint; anx uuid; msg bigint; idem1 uuid := gen_random_uuid();
  procedure_ok boolean;
begin
  insert into auth.users (id, aud, role, email) values (u1,'authenticated','authenticated','t1@teste.invalid'),(u2,'authenticated','authenticated','t2@teste.invalid'),(u3,'authenticated','authenticated','t3@teste.invalid');
  -- O cadastro em auth.users já cria o perfil (gatilho); aqui só vira membro.
  insert into public.perfis (id, membro, membro_verificado_em) values (u1,true,now()),(u2,true,now()),(u3,true,now())
  on conflict (id) do update set membro = true, membro_verificado_em = now();
  insert into public.personagens (jogador_id, nome) values (u1,'Teste Um') returning id into pe1;
  insert into public.personagens (jogador_id, nome) values (u2,'Teste Dois') returning id into pe2;
  insert into public.personagens (jogador_id, nome) values (u3,'Teste Tres') returning id into pe3;
  insert into public.imsg_perfis (personagem_id, jogador_id, nome, chave) values (pe1,u1,'Um','TST1-AAAA') returning id into ip1;
  insert into public.imsg_perfis (personagem_id, jogador_id, nome, chave) values (pe2,u2,'Dois','TST2-AAAA') returning id into ip2;
  insert into public.imsg_perfis (personagem_id, jogador_id, nome, chave) values (pe3,u3,'Tres','TST3-AAAA') returning id into ip3;
  insert into public.imsg_conversas (a,b) values (least(ip1,ip2), greatest(ip1,ip2)) returning id into conv;
  select usados_bytes into usados0 from public.imsg_cota_anexos where provedor = 'supabase';

  -- 1 participante reserva
  r := public.imsg_anexo_reservar(u1, ip1, conv, null, idem1, 120000, 'image/webp', 800, 600);
  anx := (r->>'id')::uuid;
  select usados_bytes into usados1 from public.imsg_cota_anexos where provedor = 'supabase';
  out := out || format('1 reserva repetido=%s provedor=%s chave=%s cota+%s | ', r->>'repetido', r->>'provedor', left(r->>'chave',2), usados1-usados0);
  -- 2 idempotente
  r2 := public.imsg_anexo_reservar(u1, ip1, conv, null, idem1, 120000, 'image/webp', 800, 600);
  out := out || format('2 reenvio repetido=%s mesma=%s cota=%s | ', r2->>'repetido', (r2->>'chave')=(r->>'chave'), (select usados_bytes from public.imsg_cota_anexos where provedor = 'supabase')-usados0);
  -- 3 fora da conversa
  begin perform public.imsg_anexo_reservar(u3, ip3, conv, null, gen_random_uuid(), 1000, 'image/webp', 10, 10); out := out || '3 FALHOU(aceitou) | ';
  exception when others then out := out || '3 fora bloqueado: ' || sqlerrm || ' | '; end;
  -- 3b perfil de outra conta
  begin perform public.imsg_anexo_reservar(u3, ip1, conv, null, gen_random_uuid(), 1000, 'image/webp', 10, 10); out := out || '3b FALHOU | ';
  exception when others then out := out || '3b perfil alheio bloqueado: ' || sqlerrm || ' | '; end;
  -- 4 grande
  begin perform public.imsg_anexo_reservar(u1, ip1, conv, null, gen_random_uuid(), 307201, 'image/webp', 10, 10); out := out || '4 FALHOU | ';
  exception when others then out := out || '4 >300KB: ' || sqlerrm || ' | '; end;
  -- 5 formato
  begin perform public.imsg_anexo_reservar(u1, ip1, conv, null, gen_random_uuid(), 1000, 'image/gif', 10, 10); out := out || '5 FALHOU | ';
  exception when others then out := out || '5 gif: ' || sqlerrm || ' | '; end;
  -- 6 publicar sem objeto
  begin perform public.imsg_anexo_publicar(u1, anx, 'legenda'); out := out || '6 FALHOU | ';
  exception when others then out := out || '6 sem objeto: ' || sqlerrm || ' | '; end;
  -- 7 publicar com objeto, sem legenda
  insert into storage.objects (bucket_id, name, metadata) values ('duodecima-imessage', r->>'chave', jsonb_build_object('size',120000,'mimetype','image/webp'));
  r2 := public.imsg_anexo_publicar(u1, anx, '');
  msg := (r2->>'id')::bigint;
  out := out || format('7 publicada id=%s anexo=%s | ', msg is not null, r2->'anexo'->>'largura');
  r2 := public.imsg_anexo_publicar(u1, anx, 'outra');
  out := out || format('7b republicar mesma msg=%s | ', (r2->>'id')::bigint = msg);
  r2 := public.imsg_anexo_reservar(u1, ip1, conv, null, idem1, 120000, 'image/webp', 800, 600);
  out := out || format('7c reserva repetida estado=%s | ', r2->>'estado');
  -- 8 leitura
  out := out || format('8 legíveis u1=%s u2=%s u3=%s | ',
    jsonb_array_length(public.imsg_anexos_legiveis(u1, array[anx])), jsonb_array_length(public.imsg_anexos_legiveis(u2, array[anx])),
    jsonb_array_length(public.imsg_anexos_legiveis(u3, array[anx])));
  -- 9 mensagens_de do outro lado mostra o anexo; lista mostra foto
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r2 := public.imsg_mensagens_de(conv, ip2, null);
  out := out || format('9 mensagens_de anexo=%s lista.foto=%s | ', (r2->-1->'anexo'->>'id') = anx::text, public.imsg_conversas_de(ip2)->0->'ultima'->>'foto');
  -- 10 apagar: some para o outro participante
  perform set_config('request.jwt.claim.sub', u1::text, true);
  perform public.imsg_apagar(msg);
  out := out || format('10 apagada: legível u2=%s | ', jsonb_array_length(public.imsg_anexos_legiveis(u2, array[anx])));
  -- 11 desistir devolve a cota
  r := public.imsg_anexo_reservar(u1, ip1, conv, null, gen_random_uuid(), 50000, 'image/jpeg', 10, 10);
  usados1 := (select usados_bytes from public.imsg_cota_anexos where provedor = 'supabase');
  perform public.imsg_anexo_desistir((r->>'id')::uuid);
  out := out || format('11 desistir devolveu=%s | ', usados1 - (select usados_bytes from public.imsg_cota_anexos where provedor = 'supabase'));
  -- 12 cota esgotada
  update public.imsg_cota_anexos set teto_bytes = usados_bytes + 1000 where provedor = 'supabase';
  begin perform public.imsg_anexo_reservar(u1, ip1, conv, null, gen_random_uuid(), 5000, 'image/webp', 10, 10); out := out || '12 FALHOU | ';
  exception when others then out := out || format('12 cota [%s]: %s | ', sqlstate, sqlerrm); end;
  perform set_config('request.jwt.claim.sub', u1::text, true);
  r2 := public.imsg_enviar(conv, ip1, 'texto ainda vai');
  out := out || format('12b texto com cota cheia ok=%s | ', r2->>'id' is not null);
  update public.imsg_cota_anexos set teto_bytes = 300*1024*1024 where provedor = 'supabase';
  -- 13 grupo: membro envia; quem entra depois não lê
  insert into public.imsg_grupos (nome, admin, criado_por) values ('G', ip1, ip1) returning id into grp;
  insert into public.imsg_grupo_membros (grupo_id, perfil_id, entrou_em) values (grp, ip1, now() - interval '1 hour'), (grp, ip2, now() - interval '1 hour');
  r := public.imsg_anexo_reservar(u2, ip2, null, grp, gen_random_uuid(), 9000, 'image/png', 20, 20);
  insert into storage.objects (bucket_id, name, metadata) values ('duodecima-imessage', r->>'chave', '{"size":9000}');
  r2 := public.imsg_anexo_publicar(u2, (r->>'id')::uuid, 'no grupo');
  update public.imsg_grupo_mensagens set criada_em = now() - interval '30 minutes' where id = (r2->>'id')::bigint;
  insert into public.imsg_grupo_membros (grupo_id, perfil_id, entrou_em) values (grp, ip3, now());
  begin perform public.imsg_anexo_reservar(u3, ip3, null, grp, gen_random_uuid(), 9000, 'image/png', 20, 20); out := out || '13a membro novo pode enviar | ';
  exception when others then out := out || '13a ERRO membro novo: ' || sqlerrm || ' | '; end;
  out := out || format('13 grupo legível u1=%s u2=%s u3(entrou depois)=%s | ',
    jsonb_array_length(public.imsg_anexos_legiveis(u1, array[(r->>'id')::uuid])), jsonb_array_length(public.imsg_anexos_legiveis(u2, array[(r->>'id')::uuid])),
    jsonb_array_length(public.imsg_anexos_legiveis(u3, array[(r->>'id')::uuid])));
  delete from public.imsg_grupo_membros where grupo_id = grp and perfil_id = ip3;
  begin perform public.imsg_anexo_reservar(u3, ip3, null, grp, gen_random_uuid(), 9000, 'image/png', 20, 20); out := out || '13b FALHOU | ';
  exception when others then out := out || '13b não membro do grupo: ' || sqlerrm || ' | '; end;
  -- 13c Cloudflare R2: reserva conta espaço e envio do mês; travas de envio e de leitura
  usados0 := (select envios_mes from public.imsg_cota_anexos where provedor = 'r2');
  r := public.imsg_anexo_reservar(u1, ip1, conv, null, gen_random_uuid(), 2000, 'image/webp', 10, 10, 'r2');
  out := out || format('13c r2 provedor=%s envios+%s | ', r->>'provedor', (select envios_mes from public.imsg_cota_anexos where provedor = 'r2') - usados0);
  r2 := public.imsg_anexo_publicar(u1, (r->>'id')::uuid, 'no r2');
  out := out || format('13d r2 publicada sem conferir storage=%s | ', r2->>'id' is not null);
  update public.imsg_cota_anexos set teto_envios_mes = envios_mes where provedor = 'r2';
  begin perform public.imsg_anexo_reservar(u1, ip1, conv, null, gen_random_uuid(), 2000, 'image/webp', 10, 10, 'r2'); out := out || '13e FALHOU | ';
  exception when others then out := out || format('13e teto de envios do mês [%s] | ', sqlstate); end;
  update public.imsg_cota_anexos set teto_leituras_mes = leituras_mes + 5 where provedor = 'r2';
  out := out || format('13f leituras: 5 cabem=%s, mais 1 cabe=%s | ', public.imsg_r2_reservar_leituras(5), public.imsg_r2_reservar_leituras(1));
  -- 14 permissões
  out := out || format('14 authenticated pode reservar=%s ler=%s tabela=%s', has_function_privilege('authenticated','public.imsg_anexo_reservar(uuid,uuid,uuid,uuid,uuid,integer,text,integer,integer,text)','execute'),
     has_function_privilege('authenticated','public.imsg_anexos_legiveis(uuid,uuid[])','execute'), has_table_privilege('authenticated','public.imsg_anexos','select'));
  raise exception 'RESULTADOS: %', out;
end $$;
