-- iMessage: fotos nas conversas e nos grupos (14/12/2026).
--
-- - Arquivos no bucket PRIVADO "duodecima-imessage". Nenhuma política de storage para o site:
--   só as Edge Functions (com a chave de serviço) enviam e geram URLs de leitura.
-- - imsg_anexos guarda a chave do objeto ligada à conversa (ou grupo) e à mensagem.
-- - Cota atômica (imsg_cota_anexos): cada envio reserva os bytes antes de subir; envios
--   simultâneos disputam a mesma linha, então ninguém passa do teto. Falha no envio devolve
--   a reserva. Há também um teto do projeto inteiro (todos os buckets), para deixar margem.
-- - As fotos de perfil e de grupo continuam no bucket público "imsg-fotos" (fluxo antigo).
-- - Sem exclusão automática: fotos ficam até a Staff decidir uma regra.
-- - Provedor por anexo: "r2" (Cloudflare R2, padrão quando os segredos R2_* existem nas funções) ou
--   "supabase" (bucket privado acima, enquanto o R2 não estiver ligado). A permissão de leitura
--   depende só da conversa/grupo, nunca do provedor. Tipo: "foto" ("video" fica desligado).
-- - Travas do plano gratuito do R2 (10 GB, 1 mi de escritas e 10 mi de leituras por mês): 9 GB,
--   900 mil envios e 9 mi de links de leitura por mês, contados aqui de forma atômica. No Supabase:
--   300 MB para o iMessage e 900 MB para o projeto inteiro (o plano Free tem 1 GB).
--
-- As funções imsg_anexo_* recebem o id da conta (jogador) que a Edge Function validou e só
-- podem ser chamadas com a chave de serviço. Dentro delas, auth.uid() passa a valer esse id
-- (set_config local), então as regras de sempre (membro, perfil, conversa, grupo) se aplicam.

-- ---------------------------------------------------------------- bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('duodecima-imessage', 'duodecima-imessage', false, 307200, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 307200,
  allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

-- ---------------------------------------------------------------- tabelas
create table if not exists public.imsg_anexos (
  id uuid primary key default gen_random_uuid(),
  jogador_id uuid not null references public.perfis(id) on delete cascade,
  perfil_id uuid not null references public.imsg_perfis(id) on delete cascade,
  conversa_id uuid references public.imsg_conversas(id) on delete cascade,
  grupo_id uuid references public.imsg_grupos(id) on delete cascade,
  msg_id bigint,
  gmsg_id bigint,
  provedor text not null default 'supabase' check (provedor in ('supabase', 'r2')),
  tipo text not null default 'foto' check (tipo in ('foto', 'video')),
  chave text not null check (chave ~ '^(c|g)/[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg|png)$'),
  bytes integer not null check (bytes between 1 and 307200),
  mime text not null check (mime in ('image/webp', 'image/jpeg', 'image/png')),
  largura integer not null check (largura between 1 and 4096),
  altura integer not null check (altura between 1 and 4096),
  idem uuid not null,
  estado text not null default 'reservado' check (estado in ('reservado', 'anexado')),
  criado_em timestamptz not null default now(),
  anexado_em timestamptz,
  unique (jogador_id, idem),
  unique (provedor, chave),
  check ((conversa_id is null) <> (grupo_id is null))
);
create index if not exists imsg_anexos_reservados on public.imsg_anexos (criado_em) where estado = 'reservado';
create index if not exists imsg_anexos_jogador on public.imsg_anexos (jogador_id, criado_em desc);
alter table public.imsg_anexos enable row level security;
revoke all on public.imsg_anexos from public, anon, authenticated;

-- Orçamento por provedor (14/12/2026). Hoje: fichas ~47 MB, fotos de perfil ~2 MB, cartões ~1 MB no Supabase.
create table if not exists public.imsg_cota_anexos (
  provedor text primary key check (provedor in ('supabase', 'r2')),
  teto_bytes bigint not null,
  teto_projeto_bytes bigint,                 -- só Supabase: soma de todos os buckets do projeto
  usados_bytes bigint not null default 0 check (usados_bytes >= 0),
  teto_envios_mes integer,                   -- só R2: operações de escrita (Classe A)
  teto_leituras_mes integer,                 -- só R2: links de leitura entregues (Classe B)
  mes date not null default date_trunc('month', now())::date,
  envios_mes integer not null default 0,
  leituras_mes integer not null default 0
);
insert into public.imsg_cota_anexos (provedor, teto_bytes, teto_projeto_bytes) values ('supabase', 300 * 1024 * 1024, 900 * 1024 * 1024)
on conflict (provedor) do nothing;
insert into public.imsg_cota_anexos (provedor, teto_bytes, teto_envios_mes, teto_leituras_mes) values ('r2', 9000000000, 900000, 9000000)
on conflict (provedor) do nothing;
alter table public.imsg_cota_anexos enable row level security;
revoke all on public.imsg_cota_anexos from public, anon, authenticated;

alter table public.imsg_mensagens add column if not exists anexo_id uuid references public.imsg_anexos(id) on delete set null;
alter table public.imsg_grupo_mensagens add column if not exists anexo_id uuid references public.imsg_anexos(id) on delete set null;
-- Foto sem legenda: o texto pode ficar vazio quando há anexo.
alter table public.imsg_mensagens drop constraint if exists imsg_mensagens_check;
alter table public.imsg_mensagens add constraint imsg_mensagens_check
  check (apagada_em is not null or anexo_id is not null or char_length(btrim(texto)) >= 1);
alter table public.imsg_grupo_mensagens drop constraint if exists imsg_grupo_mensagens_check;
alter table public.imsg_grupo_mensagens add constraint imsg_grupo_mensagens_check
  check (apagada_em is not null or anexo_id is not null or char_length(btrim(texto)) >= 1);

-- ---------------------------------------------------------------- funções da Edge Function
-- Reserva: confere conta, perfil e conversa/grupo, aplica a cota e cria a chave do objeto.
-- Reenvio com o mesmo idem devolve a mesma reserva (ou a mensagem, se já foi publicada).
create or replace function public.imsg_anexo_reservar(jogador uuid, perfil uuid, conversa uuid, grupo uuid, idem uuid,
                                                     bytes integer, mime text, largura integer, altura integer,
                                                     provedor text default 'supabase')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ax public.imsg_anexos;
  c public.imsg_conversas;
  cota public.imsg_cota_anexos;
  k text;
begin
  if jogador is null or idem is null then raise exception 'Pedido incompleto.' using errcode = '22023'; end if;
  perform set_config('request.jwt.claim.sub', jogador::text, true);
  perform public.imsg_exigir_membro();
  if (conversa is null) = (grupo is null) then raise exception 'Escolha a conversa da foto.' using errcode = '22023'; end if;
  if coalesce(provedor, '') not in ('supabase', 'r2') then
    raise exception 'Armazenamento desconhecido.' using errcode = '22023';
  end if;

  select * into ax from public.imsg_anexos x where x.jogador_id = jogador and x.idem = imsg_anexo_reservar.idem;
  if found then
    if ax.bytes <> imsg_anexo_reservar.bytes or ax.perfil_id <> perfil or ax.provedor <> imsg_anexo_reservar.provedor
       or ax.conversa_id is distinct from conversa or ax.grupo_id is distinct from grupo then
      raise exception 'Este reenvio não corresponde à foto original.' using errcode = '22023';
    end if;
    return jsonb_build_object('id', ax.id, 'provedor', ax.provedor, 'chave', ax.chave, 'mime', ax.mime, 'estado', ax.estado, 'repetido', true);
  end if;

  if mime is null or mime not in ('image/webp', 'image/jpeg', 'image/png') then
    raise exception 'Formato de foto não aceito. Use WebP, JPEG ou PNG.' using errcode = '22023';
  end if;
  if bytes is null or bytes < 1 or bytes > 307200 then
    raise exception 'A foto passou de 300 KB.' using errcode = '22023';
  end if;
  if largura is null or altura is null or largura not between 1 and 4096 or altura not between 1 and 4096 then
    raise exception 'Dimensões da foto inválidas.' using errcode = '22023';
  end if;

  perform public.imsg_perfil_meu(perfil);
  if exists (select 1 from public.imsg_perfis ip join public.personagens pe on pe.id = ip.personagem_id
              where ip.id = perfil and pe.excluido_em is not null) then
    raise exception 'Este personagem foi excluído da conta.' using errcode = '42501';
  end if;
  if conversa is not null then
    select * into c from public.imsg_conversas where id = conversa and (a = perfil or b = perfil);
    if not found then raise exception 'Esta conversa não é deste perfil.' using errcode = '42501'; end if;
    if c.bloqueada_por is not null then raise exception 'Não é possível enviar mensagens nesta conversa.' using errcode = '42501'; end if;
  else
    perform public.imsg_grupo_meu(grupo, perfil);
  end if;
  if (select count(*) from public.imsg_anexos x where x.jogador_id = jogador and x.criado_em > now() - interval '10 minutes') >= 30 then
    raise exception 'Muitas fotos seguidas. Espere alguns minutos.' using errcode = '54000';
  end if;

  -- Cota atômica: uma linha por provedor; quem chega junto espera o outro terminar. No R2 conta também
  -- o envio do mês (a contagem zera quando o mês vira).
  update public.imsg_cota_anexos q set
         usados_bytes = q.usados_bytes + imsg_anexo_reservar.bytes,
         envios_mes = case when q.mes = date_trunc('month', now())::date then q.envios_mes else 0 end + 1,
         leituras_mes = case when q.mes = date_trunc('month', now())::date then q.leituras_mes else 0 end,
         mes = date_trunc('month', now())::date
   where q.provedor = imsg_anexo_reservar.provedor
     and q.usados_bytes + imsg_anexo_reservar.bytes <= q.teto_bytes
     and (q.teto_envios_mes is null
          or case when q.mes = date_trunc('month', now())::date then q.envios_mes else 0 end + 1 <= q.teto_envios_mes)
  returning * into cota;
  if not found then
    raise exception 'O espaço para fotos do iMessage acabou. Mensagens de texto continuam funcionando, e as fotos já enviadas seguem disponíveis.'
      using errcode = 'IM001';
  end if;
  -- Supabase: teto do projeto inteiro (todos os buckets mais as reservas ainda não enviadas).
  if cota.teto_projeto_bytes is not null and
     (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o)
     + (select coalesce(sum(x.bytes), 0) from public.imsg_anexos x where x.estado = 'reservado' and x.provedor = 'supabase')
     + imsg_anexo_reservar.bytes > cota.teto_projeto_bytes then
    raise exception 'O espaço de arquivos do Guia está quase cheio. Fotos estão pausadas; mensagens de texto continuam funcionando.'
      using errcode = 'IM001';
  end if;

  k := case when conversa is not null then 'c/' || conversa::text else 'g/' || grupo::text end
       || '/' || gen_random_uuid()::text || '.' || case mime when 'image/webp' then 'webp' when 'image/jpeg' then 'jpg' else 'png' end;
  begin
    insert into public.imsg_anexos (jogador_id, perfil_id, conversa_id, grupo_id, provedor, chave, bytes, mime, largura, altura, idem)
    values (jogador, perfil, conversa, grupo, imsg_anexo_reservar.provedor, k, imsg_anexo_reservar.bytes, mime, largura, altura, imsg_anexo_reservar.idem)
    returning * into ax;
  exception when unique_violation then
    -- Dois reenvios ao mesmo tempo: o outro ganhou. O update da cota foi feito antes deste bloco
    -- (não volta sozinho), então devolve os bytes aqui e responde com a reserva do outro.
    update public.imsg_cota_anexos q set usados_bytes = greatest(0, q.usados_bytes - imsg_anexo_reservar.bytes)
     where q.provedor = imsg_anexo_reservar.provedor;
    select * into ax from public.imsg_anexos x where x.jogador_id = jogador and x.idem = imsg_anexo_reservar.idem;
    return jsonb_build_object('id', ax.id, 'provedor', ax.provedor, 'chave', ax.chave, 'mime', ax.mime, 'estado', ax.estado, 'repetido', true);
  end;
  return jsonb_build_object('id', ax.id, 'provedor', ax.provedor, 'chave', ax.chave, 'mime', ax.mime, 'estado', ax.estado, 'repetido', false);
end $$;

-- Mensagem no formato que o site já usa, com o anexo.
create or replace function public.imsg_anexo_json(a public.imsg_anexos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'tipo', a.tipo, 'largura', a.largura, 'altura', a.altura);
$$;

-- Publica: o objeto já está no bucket; cria a mensagem com a legenda (pode ser vazia).
create or replace function public.imsg_anexo_publicar(jogador uuid, anexo uuid, texto text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ax public.imsg_anexos;
  c public.imsg_conversas;
  t text := btrim(coalesce(texto, ''));
  m public.imsg_mensagens;
  gm public.imsg_grupo_mensagens;
  eu public.imsg_perfis;
begin
  perform set_config('request.jwt.claim.sub', jogador::text, true);
  perform public.imsg_exigir_membro();
  select * into ax from public.imsg_anexos where id = anexo and jogador_id = jogador for update;
  if not found then raise exception 'Foto não encontrada.' using errcode = '42501'; end if;
  select * into eu from public.imsg_perfis where id = ax.perfil_id;

  if ax.estado = 'anexado' then
    if ax.conversa_id is not null then
      select * into m from public.imsg_mensagens where id = ax.msg_id;
      return jsonb_build_object('id', m.id, 'texto', m.texto, 'apagada', m.apagada_em is not null, 'minha', true, 'em', m.criada_em,
                                'anexo', public.imsg_anexo_json(ax));
    end if;
    select * into gm from public.imsg_grupo_mensagens where id = ax.gmsg_id;
    return jsonb_build_object('id', gm.id, 'tipo', gm.tipo, 'texto', gm.texto, 'apagada', gm.apagada_em is not null, 'minha', true,
                              'autor', ax.perfil_id, 'autor_nome', eu.nome, 'autor_cor', eu.cor, 'autor_foto', eu.foto, 'em', gm.criada_em,
                              'anexo', public.imsg_anexo_json(ax));
  end if;

  -- No Supabase Storage o banco confere o objeto; no R2 (futuro) quem confere é a função antes de publicar.
  if ax.provedor = 'supabase' and not exists (select 1 from storage.objects o where o.bucket_id = 'duodecima-imessage' and o.name = ax.chave) then
    raise exception 'A foto não chegou ao servidor. Tente de novo.' using errcode = '22023';
  end if;
  if char_length(t) > 2000 then raise exception 'A mensagem passou de 2.000 caracteres.' using errcode = '22001'; end if;
  perform public.imsg_perfil_meu(ax.perfil_id);
  if exists (select 1 from public.personagens pe where pe.id = eu.personagem_id and pe.excluido_em is not null) then
    raise exception 'Este personagem foi excluído da conta.' using errcode = '42501';
  end if;

  if ax.conversa_id is not null then
    select * into c from public.imsg_conversas where id = ax.conversa_id and (a = ax.perfil_id or b = ax.perfil_id);
    if not found then raise exception 'Esta conversa não é deste perfil.' using errcode = '42501'; end if;
    if c.bloqueada_por is not null then raise exception 'Não é possível enviar mensagens nesta conversa.' using errcode = '42501'; end if;
    if (select count(*) from public.imsg_mensagens x where x.autor = ax.perfil_id and x.criada_em > now() - interval '30 seconds') >= 20 then
      raise exception 'Muitas mensagens seguidas. Espere alguns segundos.' using errcode = '54000';
    end if;
    insert into public.imsg_mensagens (conversa_id, autor, texto, anexo_id) values (ax.conversa_id, ax.perfil_id, t, ax.id) returning * into m;
    update public.imsg_conversas set ultima_em = m.criada_em where id = ax.conversa_id;
    insert into public.imsg_leituras (conversa_id, perfil_id, lida_ate) values (ax.conversa_id, ax.perfil_id, m.id)
    on conflict (conversa_id, perfil_id) do update set lida_ate = greatest(public.imsg_leituras.lida_ate, excluded.lida_ate);
    update public.imsg_anexos set estado = 'anexado', msg_id = m.id, anexado_em = now() where id = ax.id returning * into ax;
    return jsonb_build_object('id', m.id, 'texto', m.texto, 'apagada', false, 'minha', true, 'em', m.criada_em,
                              'anexo', public.imsg_anexo_json(ax));
  end if;

  perform public.imsg_grupo_meu(ax.grupo_id, ax.perfil_id);
  if (select count(*) from public.imsg_grupo_mensagens x where x.autor = ax.perfil_id and x.criada_em > now() - interval '30 seconds') >= 20 then
    raise exception 'Muitas mensagens seguidas. Espere alguns segundos.' using errcode = '54000';
  end if;
  insert into public.imsg_grupo_mensagens (grupo_id, autor, tipo, texto, anexo_id) values (ax.grupo_id, ax.perfil_id, 'texto', t, ax.id) returning * into gm;
  update public.imsg_grupos set ultima_em = gm.criada_em where id = ax.grupo_id;
  update public.imsg_grupo_membros set lida_ate = greatest(lida_ate, gm.id), entregue_ate = greatest(entregue_ate, gm.id)
   where grupo_id = ax.grupo_id and perfil_id = ax.perfil_id;
  update public.imsg_anexos set estado = 'anexado', gmsg_id = gm.id, anexado_em = now() where id = ax.id returning * into ax;
  return jsonb_build_object('id', gm.id, 'tipo', 'texto', 'texto', gm.texto, 'apagada', false, 'minha', true, 'autor', ax.perfil_id,
                            'autor_nome', eu.nome, 'autor_cor', eu.cor, 'autor_foto', eu.foto, 'em', gm.criada_em,
                            'anexo', public.imsg_anexo_json(ax));
end $$;

-- Desiste de uma reserva que não virou mensagem: devolve os bytes e a chave (a função apaga o objeto).
create or replace function public.imsg_anexo_desistir(anexo uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.imsg_anexos;
begin
  delete from public.imsg_anexos where id = anexo and estado = 'reservado' returning * into a;
  if not found then return null; end if;
  -- Devolve o espaço. O envio do mês não volta: no R2 a escrita já pode ter acontecido.
  update public.imsg_cota_anexos q set usados_bytes = greatest(0, q.usados_bytes - a.bytes) where q.provedor = a.provedor;
  return jsonb_build_object('provedor', a.provedor, 'chave', a.chave);
end $$;

-- Reservas esquecidas (a função caiu no meio do envio): mais de 15 minutos sem virar mensagem.
create or replace function public.imsg_anexo_orfaos(limite integer default 10) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'provedor', x.provedor, 'chave', x.chave)), '[]'::jsonb)
    from (select id, provedor, chave from public.imsg_anexos where estado = 'reservado' and criado_em < now() - interval '15 minutes'
           order by criado_em limit greatest(1, least(coalesce(limite, 10), 50))) x;
$$;

-- Quais destes anexos a conta pode ver: participantes da conversa (ou do grupo, no período em que
-- estavam nele) e os Donos. Mensagem apagada: só os Donos.
create or replace function public.imsg_anexos_legiveis(jogador uuid, ids uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare dono boolean;
begin
  perform set_config('request.jwt.claim.sub', jogador::text, true);
  if not public.eh_membro() then raise exception 'O iMessage é só para membros da Duodécima.' using errcode = '42501'; end if;
  dono := public.eh_dono();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'provedor', a.provedor, 'chave', a.chave, 'tipo', a.tipo, 'largura', a.largura, 'altura', a.altura))
      from public.imsg_anexos a
      left join public.imsg_mensagens m on m.id = a.msg_id and a.conversa_id is not null
      left join public.imsg_grupo_mensagens gm on gm.id = a.gmsg_id and a.grupo_id is not null
     where a.id = any(ids[1:50]) and a.estado = 'anexado'
       and (
         (a.conversa_id is not null and m.id is not null and (dono or (m.apagada_em is null and exists (
            select 1 from public.imsg_conversas c join public.imsg_perfis p on p.id = c.a or p.id = c.b
             where c.id = a.conversa_id and p.jogador_id = jogador))))
         or
         (a.grupo_id is not null and gm.id is not null and (dono or (gm.apagada_em is null and exists (
            select 1 from public.imsg_grupo_membros x join public.imsg_perfis p on p.id = x.perfil_id
             where x.grupo_id = a.grupo_id and p.jogador_id = jogador
               and gm.criada_em >= x.entrou_em and (x.saiu_em is null or gm.criada_em <= x.saiu_em)))))
       )), '[]'::jsonb);
end $$;

-- R2: reserva n links de leitura no mês. Devolve false quando passaria do teto (as fotos esperam o mês virar).
create or replace function public.imsg_r2_reservar_leituras(n integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if n is null or n < 1 then return true; end if;
  update public.imsg_cota_anexos q set
         leituras_mes = case when q.mes = date_trunc('month', now())::date then q.leituras_mes else 0 end + n,
         envios_mes = case when q.mes = date_trunc('month', now())::date then q.envios_mes else 0 end,
         mes = date_trunc('month', now())::date
   where q.provedor = 'r2'
     and case when q.mes = date_trunc('month', now())::date then q.leituras_mes else 0 end + n <= q.teto_leituras_mes;
  return found;
end $$;

revoke execute on function public.imsg_anexo_reservar(uuid, uuid, uuid, uuid, uuid, integer, text, integer, integer, text),
                           public.imsg_anexo_json(public.imsg_anexos), public.imsg_anexo_publicar(uuid, uuid, text),
                           public.imsg_anexo_desistir(uuid), public.imsg_anexo_orfaos(integer),
                           public.imsg_anexos_legiveis(uuid, uuid[]), public.imsg_r2_reservar_leituras(integer) from public, anon, authenticated;
grant execute on function public.imsg_anexo_reservar(uuid, uuid, uuid, uuid, uuid, integer, text, integer, integer, text),
                          public.imsg_anexo_publicar(uuid, uuid, text), public.imsg_anexo_desistir(uuid),
                          public.imsg_anexo_orfaos(integer), public.imsg_anexos_legiveis(uuid, uuid[]),
                          public.imsg_r2_reservar_leituras(integer) to service_role;

-- ---------------------------------------------------------------- leitura das mensagens com o anexo
-- Mesmas funções de antes; só ganham "anexo" ({ id, largura, altura }) e, nas listas, "foto" na última mensagem.
create or replace function public.imsg_mensagens_de(conversa uuid, perfil uuid, antes bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if not exists (select 1 from public.imsg_conversas c where c.id = conversa and (c.a = perfil or c.b = perfil)) then
    raise exception 'Esta conversa não é deste perfil.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'texto', m.texto, 'apagada', m.apagada_em is not null,
                                        'minha', m.autor = perfil, 'em', m.criada_em)
                     || case when an.id is not null and m.apagada_em is null then jsonb_build_object('anexo', public.imsg_anexo_json(an)) else '{}'::jsonb end
                     order by m.id)
      from (select * from public.imsg_mensagens
             where conversa_id = conversa and (antes is null or id < antes)
             order by id desc limit 60) m
      left join public.imsg_anexos an on an.id = m.anexo_id), '[]'::jsonb);
end $$;

create or replace function public.imsg_grupo_mensagens_de(grupo uuid, perfil uuid, antes bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare gm public.imsg_grupo_membros;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  select * into gm from public.imsg_grupo_membros where grupo_id = grupo and perfil_id = perfil;
  if not found then raise exception 'Este perfil não está neste grupo.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'texto', m.texto, 'apagada', m.apagada_em is not null,
                                        'minha', m.autor is not distinct from perfil, 'autor', m.autor,
                                        'autor_nome', ap.nome, 'autor_cor', ap.cor, 'autor_foto', ap.foto, 'em', m.criada_em)
                     || case when an.id is not null and m.apagada_em is null then jsonb_build_object('anexo', public.imsg_anexo_json(an)) else '{}'::jsonb end
                     order by m.id)
      from (select * from public.imsg_grupo_mensagens x
             where x.grupo_id = grupo and x.criada_em >= gm.entrou_em and (gm.saiu_em is null or x.criada_em <= gm.saiu_em)
               and (antes is null or x.id < antes)
             order by x.id desc limit 60) m
      left join public.imsg_perfis ap on ap.id = m.autor
      left join public.imsg_anexos an on an.id = m.anexo_id), '[]'::jsonb);
end $$;

create or replace function public.imsg_adm_mensagens(conversa uuid, antes bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos veem as conversas do iMessage.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'autor', m.autor, 'em', m.criada_em,
                                        'texto', coalesce(ap.texto, m.texto), 'apagada', m.apagada_em is not null)
                     || case when an.id is not null then jsonb_build_object('anexo', public.imsg_anexo_json(an)) else '{}'::jsonb end
                     order by m.id)
      from (select * from public.imsg_mensagens
             where conversa_id = conversa and (antes is null or id < antes)
             order by id desc limit 100) m
      left join public.imsg_apagadas ap on ap.mensagem_id = m.id
      left join public.imsg_anexos an on an.id = m.anexo_id), '[]'::jsonb);
end $$;

create or replace function public.imsg_adm_grupo_mensagens(grupo uuid, antes bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos veem as conversas do iMessage.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'autor', m.autor, 'autor_nome', ap.nome, 'em', m.criada_em,
                                        'texto', coalesce(apg.texto, m.texto), 'apagada', m.apagada_em is not null)
                     || case when an.id is not null then jsonb_build_object('anexo', public.imsg_anexo_json(an)) else '{}'::jsonb end
                     order by m.id)
      from (select * from public.imsg_grupo_mensagens x where x.grupo_id = grupo and (antes is null or x.id < antes)
             order by x.id desc limit 100) m
      left join public.imsg_perfis ap on ap.id = m.autor
      left join public.imsg_grupo_apagadas apg on apg.mensagem_id = m.id
      left join public.imsg_anexos an on an.id = m.anexo_id), '[]'::jsonb);
end $$;

create or replace function public.imsg_conversas_de(perfil uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  return coalesce((
    select jsonb_agg(x.j order by x.ultima_em desc) from (
      select c.ultima_em, jsonb_build_object(
        'id', c.id, 'ultima_em', c.ultima_em, 'criada_em', c.criada_em,
        'bloqueei', coalesce(c.bloqueada_por = perfil, false),
        'bloqueada', c.bloqueada_por is not null,
        'outro', jsonb_build_object('id', o.id, 'nome', o.nome, 'recado', o.recado, 'cor', o.cor, 'foto', o.foto),
        'outro_lida_ate', coalesce(lo.lida_ate, 0), 'outro_lida_em', lo.lida_em, 'outro_entregue_ate', coalesce(lo.entregue_ate, 0),
        'ultima', (select jsonb_build_object('id', m.id, 'texto', m.texto, 'apagada', m.apagada_em is not null, 'minha', m.autor = perfil, 'em', m.criada_em,
                                             'foto', m.anexo_id is not null and m.apagada_em is null)
                     from public.imsg_mensagens m where m.conversa_id = c.id order by m.id desc limit 1),
        'nao_lidas', public.imsg_nao_lidas_de(perfil, c.id)) j
      from public.imsg_conversas c
      join public.imsg_perfis o on o.id = case when c.a = perfil then c.b else c.a end
      left join public.imsg_leituras lo on lo.conversa_id = c.id and lo.perfil_id = o.id
      where c.a = perfil or c.b = perfil) x), '[]'::jsonb);
end $$;

create or replace function public.imsg_grupos_de(perfil uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  return coalesce((
    select jsonb_agg(x.j order by x.ultima_em desc) from (
      select g.ultima_em, jsonb_build_object(
        'id', g.id, 'nome', g.nome, 'foto', g.foto, 'ultima_em', g.ultima_em, 'criado_em', g.criado_em,
        'sou_admin', g.admin is not distinct from perfil, 'ativo', gm.saiu_em is null,
        'membros', (select count(*) from public.imsg_grupo_membros x where x.grupo_id = g.id and x.saiu_em is null),
        'ultima', (select jsonb_build_object('id', m.id, 'tipo', m.tipo, 'texto', m.texto, 'apagada', m.apagada_em is not null,
                                             'minha', m.autor is not distinct from perfil, 'autor_nome', ap.nome, 'em', m.criada_em,
                                             'foto', m.anexo_id is not null and m.apagada_em is null)
                     from public.imsg_grupo_mensagens m left join public.imsg_perfis ap on ap.id = m.autor
                    where m.grupo_id = g.id and m.criada_em >= gm.entrou_em and (gm.saiu_em is null or m.criada_em <= gm.saiu_em)
                    order by m.id desc limit 1),
        'nao_lidas', public.imsg_grupo_nao_lidas(g.id, perfil)) j
      from public.imsg_grupos g
      join public.imsg_grupo_membros gm on gm.grupo_id = g.id and gm.perfil_id = perfil) x), '[]'::jsonb);
end $$;
