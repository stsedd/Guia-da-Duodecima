-- iMessage: mensagens de áudio (02/01/2027).
-- O áudio é um anexo como a foto (mesmo armazenamento privado, mesma cota, mesmas permissões de leitura),
-- com duração em segundos e o desenho da onda (até 64 níveis de 0 a 9). Até 3 minutos e 3 MB.
-- Nada do que existe muda: só afrouxa as regras de formato para tipo = 'audio'.
alter table public.imsg_anexos add column if not exists duracao integer;
alter table public.imsg_anexos add column if not exists onda text;
alter table public.imsg_anexos alter column largura drop not null, alter column altura drop not null;
alter table public.imsg_anexos drop constraint imsg_anexos_tipo_check, drop constraint imsg_anexos_chave_check,
  drop constraint imsg_anexos_mime_check, drop constraint imsg_anexos_bytes_check;
alter table public.imsg_anexos
  add constraint imsg_anexos_tipo_check check (tipo in ('foto', 'video', 'audio')),
  add constraint imsg_anexos_chave_check check (chave ~ '^(c|g)/[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg|png|webm|ogg|m4a)$'),
  add constraint imsg_anexos_mime_check check (mime in ('image/webp', 'image/jpeg', 'image/png', 'audio/webm', 'audio/ogg', 'audio/mp4')),
  add constraint imsg_anexos_bytes_check check (bytes between 1 and case when tipo = 'audio' then 3145728 else 1048576 end),
  add constraint imsg_anexos_medidas_check check (case when tipo = 'audio'
    then duracao is not null and duracao between 1 and 185 and onda ~ '^[0-9]{1,64}$' and mime like 'audio/%'
    else largura is not null and altura is not null and mime like 'image/%' end);

create or replace function public.imsg_anexo_json(a public.imsg_anexos)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', a.id, 'tipo', a.tipo, 'largura', a.largura, 'altura', a.altura)
    || case when a.tipo = 'audio' then jsonb_build_object('duracao', a.duracao, 'onda', a.onda) else '{}'::jsonb end;
$$;

create or replace function public.imsg_anexo_eh_audio(anexo uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.imsg_anexos x where x.id = anexo and x.tipo = 'audio');
$$;
revoke all on function public.imsg_anexo_eh_audio(uuid) from public, anon, authenticated;
grant execute on function public.imsg_anexo_eh_audio(uuid) to service_role;

-- Troca só os trechos necessários nas funções que já existem; se algum não for encontrado, desfaz tudo.
create function pg_temp.trocar(f regprocedure, de text, para text, vezes int) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f); n int;
begin
  n := (length(d) - length(replace(d, de, ''))) / length(de);
  if n <> vezes then raise exception '% em %: esperava %, achei %', de, f, vezes, n; end if;
  execute replace(d, de, para);
end $$;

-- Lista de conversas, grupos e mensagens fixadas: dizem quando o anexo é áudio.
select pg_temp.trocar('public.imsg_conversas_de(uuid)', '''foto'', m.anexo_id is not null', '''audio'', public.imsg_anexo_eh_audio(m.anexo_id), ''foto'', m.anexo_id is not null', 1);
select pg_temp.trocar('public.imsg_grupos_de(uuid)', '''foto'', m.anexo_id is not null', '''audio'', public.imsg_anexo_eh_audio(m.anexo_id), ''foto'', m.anexo_id is not null', 1);
select pg_temp.trocar('public.imsg_msgs_fixadas_de(uuid,uuid,uuid)', '''foto'', m.anexo_id is not null', '''audio'', public.imsg_anexo_eh_audio(m.anexo_id), ''foto'', m.anexo_id is not null', 2);
-- Aviso no aparelho: "🎤 Áudio" no lugar de "📷 Foto".
select pg_temp.trocar('public.imsg_push_destinos(text,bigint)', 'm.texto, m.anexo_id is not null',
  'case when public.imsg_anexo_eh_audio(m.anexo_id) then ''🎤 Áudio'' else m.texto end, m.anexo_id is not null and not public.imsg_anexo_eh_audio(m.anexo_id)', 2);

-- Reserva: dois parâmetros novos no fim (duracao e onda). Assinatura muda, então a antiga sai na mesma transação.
do $$
declare d text := pg_get_functiondef('public.imsg_anexo_reservar(uuid,uuid,uuid,uuid,uuid,integer,text,integer,integer,text)'::regprocedure);
  par text[] := array[
    'provedor text DEFAULT ''supabase''::text)', 'provedor text DEFAULT ''supabase''::text, duracao integer DEFAULT NULL::integer, onda text DEFAULT NULL::text)',
    E'  k text;\nbegin', E'  k text;\n  aud boolean := coalesce(mime, '''') like ''audio/%'';\nbegin',
    'Escolha a conversa da foto.', 'Escolha a conversa do envio.',
    'não corresponde à foto original', 'não corresponde ao envio original',
    'mime not in (''image/webp'', ''image/jpeg'', ''image/png'')', 'mime not in (''image/webp'', ''image/jpeg'', ''image/png'', ''audio/webm'', ''audio/ogg'', ''audio/mp4'')',
    'Formato de foto não aceito. Use WebP, JPEG ou PNG.', 'Formato não aceito.',
    'if bytes is null or bytes < 1 or bytes > 1048576 then', E'if aud and (bytes is null or bytes < 1 or bytes > 3145728) then\n    raise exception ''O áudio passou de 3 MB.'' using errcode = ''22023'';\n  end if;\n  if aud and (duracao is null or duracao not between 1 and 185 or coalesce(onda, '''') !~ ''^[0-9]{1,64}$'') then\n    raise exception ''Áudio inválido. Grave de novo, com até 3 minutos.'' using errcode = ''22023'';\n  end if;\n  if not aud and (bytes is null or bytes < 1 or bytes > 1048576) then',
    'if largura is null or altura is null or largura not between 1 and 4096 or altura not between 1 and 4096 then', 'if not aud and (largura is null or altura is null or largura not between 1 and 4096 or altura not between 1 and 4096) then',
    'Muitas fotos seguidas.', 'Muitos envios seguidos.',
    'O espaço para fotos do iMessage acabou. Mensagens de texto continuam funcionando, e as fotos já enviadas seguem disponíveis.', 'O espaço para fotos e áudios do iMessage acabou. Mensagens de texto continuam funcionando, e o que já foi enviado segue disponível.',
    'when ''image/jpeg'' then ''jpg'' else ''png'' end;', 'when ''image/jpeg'' then ''jpg'' when ''image/png'' then ''png'' when ''audio/webm'' then ''webm'' when ''audio/ogg'' then ''ogg'' else ''m4a'' end;',
    'provedor, chave, bytes, mime, largura, altura, idem)', 'provedor, tipo, chave, bytes, mime, largura, altura, duracao, onda, idem)',
    'imsg_anexo_reservar.provedor, k, imsg_anexo_reservar.bytes, mime, largura, altura, imsg_anexo_reservar.idem)',
    'imsg_anexo_reservar.provedor, case when aud then ''audio'' else ''foto'' end, k, imsg_anexo_reservar.bytes, mime, case when not aud then largura end, case when not aud then altura end, case when aud then duracao end, case when aud then onda end, imsg_anexo_reservar.idem)'];
  i int;
begin
  for i in 1 .. array_length(par, 1) by 2 loop
    if (length(d) - length(replace(d, par[i], ''))) / length(par[i]) <> 1 then raise exception 'Trecho não encontrado uma vez: %', par[i]; end if;
    d := replace(d, par[i], par[i + 1]);
  end loop;
  drop function public.imsg_anexo_reservar(uuid,uuid,uuid,uuid,uuid,integer,text,integer,integer,text);
  execute d;
end $$;
revoke all on function public.imsg_anexo_reservar(uuid,uuid,uuid,uuid,uuid,integer,text,integer,integer,text,integer,text) from public, anon, authenticated;
grant execute on function public.imsg_anexo_reservar(uuid,uuid,uuid,uuid,uuid,integer,text,integer,integer,text,integer,text) to service_role;
