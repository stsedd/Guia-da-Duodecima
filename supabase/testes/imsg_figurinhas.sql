-- Testes das funções de figurinhas do iMessage (migração 20261214220000). Contas de teste,
-- tudo desfeito no fim: o bloco termina com um erro de propósito que mostra os resultados.
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid();
  r jsonb; out text := ''; fig uuid; idem1 uuid := gen_random_uuid(); usados0 bigint; n int;
begin
  insert into auth.users (id, aud, role, email) values (u1,'authenticated','authenticated','f1@teste.invalid'),(u2,'authenticated','authenticated','f2@teste.invalid'),(u3,'authenticated','authenticated','f3@teste.invalid');
  insert into public.perfis (id, membro, membro_verificado_em) values (u1,true,now()),(u2,true,now())
  on conflict (id) do update set membro = true, membro_verificado_em = now();
  update public.perfis set membro = false where id = u3;
  select usados_bytes into usados0 from public.imsg_cota_anexos where provedor = 'supabase';

  r := public.imsg_fig_reservar(u1, idem1, 40000, 'image/webp', 512, 512, 'supabase');
  fig := (r->>'id')::uuid;
  out := out || format('1 reserva chave=%s cota+%s | ', left(r->>'chave', 2), (select usados_bytes from public.imsg_cota_anexos where provedor = 'supabase') - usados0);
  r := public.imsg_fig_reservar(u1, idem1, 40000, 'image/webp', 512, 512, 'supabase');
  out := out || format('2 idempotente=%s mesma=%s | ', r->>'repetido', (r->>'id')::uuid = fig);
  begin perform public.imsg_fig_reservar(u3, gen_random_uuid(), 1000, 'image/webp', 64, 64, 'supabase'); out := out || '3 FALHOU | ';
  exception when others then out := out || '3 não membro bloqueado | '; end;
  begin perform public.imsg_fig_reservar(u1, gen_random_uuid(), 102401, 'image/webp', 64, 64, 'supabase'); out := out || '4 FALHOU | ';
  exception when others then out := out || '4 >100KB: ' || sqlerrm || ' | '; end;
  begin perform public.imsg_fig_reservar(u1, gen_random_uuid(), 1000, 'image/webp', 600, 600, 'supabase'); out := out || '5 FALHOU | ';
  exception when others then out := out || '5 >512 bloqueado | '; end;

  -- legível só depois de pronta
  select count(*) into n from public.imsg_fig_legiveis(u2, array[fig]);
  out := out || format('6 reservada legível=%s | ', n);
  r := public.imsg_fig_publicar(u1, fig);
  select count(*) into n from public.imsg_fig_legiveis(u2, array[fig]);
  out := out || format('7 pronta legível por outro membro=%s | ', n);
  begin perform public.imsg_fig_legiveis(u3, array[fig]); out := out || '8 FALHOU | ';
  exception when others then out := out || '8 não membro não lê | '; end;

  -- coleção do criador e do outro
  perform set_config('request.jwt.claim.sub', u1::text, true);
  out := out || format('9 coleção u1=%s minha=%s | ', jsonb_array_length(public.imsg_minhas_figurinhas()), public.imsg_minhas_figurinhas()->0->>'minha');
  perform set_config('request.jwt.claim.sub', u2::text, true);
  r := public.imsg_fig_salvar(fig, true);
  r := public.imsg_fig_salvar(fig, true);
  out := out || format('10 u2 salvou (2x)=%s minha=%s | ', jsonb_array_length(r), r->0->>'minha');
  r := public.imsg_fig_salvar(fig, false);
  out := out || format('11 u2 tirou=%s, arquivo segue=%s | ', jsonb_array_length(r), exists (select 1 from public.imsg_figurinhas where id = fig));

  -- limite de 50: u2 salva 50 figurinhas; a 51ª (salvar ou criar) é recusada
  insert into public.imsg_figurinhas (criador, provedor, chave, bytes, mime, largura, altura, idem, estado)
  select u2, 'supabase', 'f/teste-' || gen_random_uuid(), 10, 'image/webp', 64, 64, gen_random_uuid(), 'pronta' from generate_series(1, 50);
  insert into public.imsg_figurinhas_salvas (jogador, figurinha) select u2, id from public.imsg_figurinhas where criador = u2;
  begin perform public.imsg_fig_salvar(fig, true); out := out || '12 FALHOU | ';
  exception when others then out := out || '12 salvar a 51ª: ' || sqlstate || ' | '; end;
  begin perform public.imsg_fig_reservar(u2, gen_random_uuid(), 1000, 'image/webp', 64, 64, 'supabase'); out := out || '13 FALHOU | ';
  exception when others then out := out || '13 criar a 51ª: ' || sqlstate || ' | '; end;

  -- desistir devolve a cota
  r := public.imsg_fig_reservar(u1, gen_random_uuid(), 5000, 'image/png', 64, 64, 'supabase');
  perform public.imsg_fig_desistir((r->>'id')::uuid);
  out := out || format('14 cota após desistir=+%s (só a 1ª, 40000) | ', (select usados_bytes from public.imsg_cota_anexos where provedor = 'supabase') - usados0);
  out := out || format('15 authenticated sem acesso às tabelas=%s', not has_table_privilege('authenticated', 'public.imsg_figurinhas', 'select'));
  raise exception 'RESULTADO: %', out;
end $$;
