-- iMessage: figurinhas criadas pelos jogadores (14/12/2026).
--
-- Como no WhatsApp: cada um cria as suas (só estáticas, até 100 KB, no máximo 512 × 512) e quem
-- recebe pode salvar. O arquivo é guardado UMA vez; salvar ou reenviar só aponta para ele, sem cópia.
-- - Coleção por conta (jogador), valendo para todos os personagens dela: até 50 figurinhas salvas.
-- - Na conversa a figurinha vai como texto com o código ⟦figp:<id>⟧ (mesmo truque das figurinhas Noto),
--   então segue as regras de envio, leitura e tempo real das mensagens.
-- - Ver a figurinha: qualquer membro que tenha o id (só aparece para quem recebeu a mensagem).
-- - O arquivo usa o mesmo armazenamento e a mesma cota atômica das fotos (imsg_cota_anexos):
--   R2 quando as chaves estão nas Edge Functions, senão o bucket privado do Supabase.
-- - Tirar da coleção não apaga o arquivo: ele pode estar em mensagens de outras pessoas.

create table if not exists public.imsg_figurinhas (
  id uuid primary key default gen_random_uuid(),
  criador uuid not null,                       -- auth.users.id de quem criou
  provedor text not null check (provedor in ('supabase', 'r2')),
  chave text not null,
  bytes integer not null check (bytes between 1 and 102400),
  mime text not null check (mime in ('image/webp', 'image/png', 'image/jpeg')),
  largura integer not null check (largura between 16 and 512),
  altura integer not null check (altura between 16 and 512),
  idem uuid not null,
  estado text not null default 'reservada' check (estado in ('reservada', 'pronta')),
  criada_em timestamptz not null default now(),
  unique (criador, idem),
  unique (provedor, chave)
);
create index if not exists imsg_figurinhas_orfas on public.imsg_figurinhas (criada_em) where estado = 'reservada';

create table if not exists public.imsg_figurinhas_salvas (
  jogador uuid not null,
  figurinha uuid not null references public.imsg_figurinhas (id) on delete cascade,
  salva_em timestamptz not null default now(),
  primary key (jogador, figurinha)
);

alter table public.imsg_figurinhas enable row level security;
alter table public.imsg_figurinhas_salvas enable row level security;
revoke all on public.imsg_figurinhas, public.imsg_figurinhas_salvas from public, anon, authenticated;

/* ---------------------------------------------------------------- só a Edge Function (service_role) */

-- Reserva espaço e a chave do arquivo. Idempotente pelo idem.
create or replace function public.imsg_fig_reservar(jogador uuid, idem uuid, bytes integer, mime text,
                                                   largura integer, altura integer, provedor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  f public.imsg_figurinhas;
  k text;
begin
  if jogador is null or idem is null then raise exception 'Pedido incompleto.' using errcode = '22023'; end if;
  perform set_config('request.jwt.claim.sub', jogador::text, true);
  perform public.imsg_exigir_membro();
  if coalesce(provedor, '') not in ('supabase', 'r2') then raise exception 'Armazenamento desconhecido.' using errcode = '22023'; end if;

  select * into f from public.imsg_figurinhas x where x.criador = jogador and x.idem = imsg_fig_reservar.idem;
  if found then
    if f.bytes <> imsg_fig_reservar.bytes or f.provedor <> imsg_fig_reservar.provedor then
      raise exception 'Este reenvio não corresponde à figurinha original.' using errcode = '22023';
    end if;
    return jsonb_build_object('id', f.id, 'provedor', f.provedor, 'chave', f.chave, 'estado', f.estado, 'repetido', true);
  end if;

  if mime is null or mime not in ('image/webp', 'image/png', 'image/jpeg') then
    raise exception 'Formato não aceito.' using errcode = '22023';
  end if;
  if bytes is null or bytes < 1 or bytes > 102400 then raise exception 'A figurinha passou de 100 KB.' using errcode = '22023'; end if;
  if largura is null or altura is null or largura not between 16 and 512 or altura not between 16 and 512 then
    raise exception 'A figurinha precisa ter até 512 × 512.' using errcode = '22023';
  end if;
  if (select count(*) from public.imsg_figurinhas_salvas s where s.jogador = imsg_fig_reservar.jogador) >= 50 then
    raise exception 'Você já tem 50 figurinhas. Tire uma da coleção para criar outra.' using errcode = 'IM002';
  end if;
  if (select count(*) from public.imsg_figurinhas x where x.criador = jogador and x.criada_em > now() - interval '10 minutes') >= 20 then
    raise exception 'Muitas figurinhas seguidas. Espere alguns minutos.' using errcode = '54000';
  end if;

  update public.imsg_cota_anexos q set
         usados_bytes = q.usados_bytes + imsg_fig_reservar.bytes,
         envios_mes = case when q.mes = date_trunc('month', now())::date then q.envios_mes else 0 end + 1,
         leituras_mes = case when q.mes = date_trunc('month', now())::date then q.leituras_mes else 0 end,
         mes = date_trunc('month', now())::date
   where q.provedor = imsg_fig_reservar.provedor
     and q.usados_bytes + imsg_fig_reservar.bytes <= q.teto_bytes
     and (q.teto_envios_mes is null
          or case when q.mes = date_trunc('month', now())::date then q.envios_mes else 0 end + 1 <= q.teto_envios_mes);
  if not found then
    raise exception 'O espaço de arquivos do iMessage acabou. As figurinhas que já existem continuam funcionando.' using errcode = 'IM001';
  end if;

  k := 'f/' || gen_random_uuid()::text || case mime when 'image/webp' then '.webp' when 'image/jpeg' then '.jpg' else '.png' end;
  begin
    insert into public.imsg_figurinhas (criador, provedor, chave, bytes, mime, largura, altura, idem)
    values (jogador, imsg_fig_reservar.provedor, k, imsg_fig_reservar.bytes, mime, largura, altura, imsg_fig_reservar.idem)
    returning * into f;
  exception when unique_violation then
    update public.imsg_cota_anexos q set usados_bytes = greatest(0, q.usados_bytes - imsg_fig_reservar.bytes)
     where q.provedor = imsg_fig_reservar.provedor;
    select * into f from public.imsg_figurinhas x where x.criador = jogador and x.idem = imsg_fig_reservar.idem;
    return jsonb_build_object('id', f.id, 'provedor', f.provedor, 'chave', f.chave, 'estado', f.estado, 'repetido', true);
  end;
  return jsonb_build_object('id', f.id, 'provedor', f.provedor, 'chave', f.chave, 'estado', f.estado, 'repetido', false);
end $$;

-- Arquivo guardado: a figurinha fica pronta e entra na coleção de quem criou.
create or replace function public.imsg_fig_publicar(jogador uuid, fig uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.imsg_figurinhas;
begin
  update public.imsg_figurinhas x set estado = 'pronta' where x.id = fig and x.criador = jogador returning * into f;
  if not found then raise exception 'Figurinha não encontrada.' using errcode = '22023'; end if;
  insert into public.imsg_figurinhas_salvas (jogador, figurinha) values (jogador, fig) on conflict do nothing;
  return jsonb_build_object('id', f.id, 'largura', f.largura, 'altura', f.altura);
end $$;

-- Desiste da reserva (falha no envio ou reserva esquecida): apaga e devolve o espaço.
create or replace function public.imsg_fig_desistir(fig uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.imsg_figurinhas;
begin
  delete from public.imsg_figurinhas x where x.id = fig and x.estado = 'reservada' returning * into f;
  if not found then return jsonb_build_object('ok', false); end if;
  update public.imsg_cota_anexos q set usados_bytes = greatest(0, q.usados_bytes - f.bytes) where q.provedor = f.provedor;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.imsg_fig_orfas(limite integer)
returns table (id uuid, provedor text, chave text) language sql security definer set search_path = '' as $$
  select x.id, x.provedor, x.chave from public.imsg_figurinhas x
   where x.estado = 'reservada' and x.criada_em < now() - interval '1 hour'
   order by x.criada_em limit greatest(1, least(coalesce(limite, 5), 50));
$$;

-- Quais destas figurinhas a conta pode ver (qualquer membro, figurinha pronta).
create or replace function public.imsg_fig_legiveis(jogador uuid, ids uuid[])
returns table (id uuid, provedor text, chave text, largura integer, altura integer)
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('request.jwt.claim.sub', jogador::text, true);
  perform public.imsg_exigir_membro();
  return query select x.id, x.provedor, x.chave, x.largura, x.altura from public.imsg_figurinhas x
                where x.id = any(ids[1:60]) and x.estado = 'pronta';
end $$;

revoke execute on function public.imsg_fig_reservar(uuid, uuid, integer, text, integer, integer, text) from public, anon, authenticated;
revoke execute on function public.imsg_fig_publicar(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.imsg_fig_desistir(uuid) from public, anon, authenticated;
revoke execute on function public.imsg_fig_orfas(integer) from public, anon, authenticated;
revoke execute on function public.imsg_fig_legiveis(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.imsg_fig_reservar(uuid, uuid, integer, text, integer, integer, text) to service_role;
grant execute on function public.imsg_fig_publicar(uuid, uuid) to service_role;
grant execute on function public.imsg_fig_desistir(uuid) to service_role;
grant execute on function public.imsg_fig_orfas(integer) to service_role;
grant execute on function public.imsg_fig_legiveis(uuid, uuid[]) to service_role;

/* ---------------------------------------------------------------- site (authenticated) */

-- A coleção da conta, da mais recente para a mais antiga.
create or replace function public.imsg_minhas_figurinhas()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', f.id, 'largura', f.largura, 'altura', f.altura, 'minha', f.criador = auth.uid(), 'em', s.salva_em)
                     order by s.salva_em desc)
      from public.imsg_figurinhas_salvas s join public.imsg_figurinhas f on f.id = s.figurinha
     where s.jogador = auth.uid() and f.estado = 'pronta'), '[]'::jsonb);
end $$;

-- Salvar a figurinha que alguém mandou (ou tirar da coleção). Devolve a coleção atualizada.
create or replace function public.imsg_fig_salvar(fig uuid, salvar boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  if salvar then
    if not exists (select 1 from public.imsg_figurinhas x where x.id = fig and x.estado = 'pronta') then
      raise exception 'Esta figurinha não existe mais.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.imsg_figurinhas_salvas s where s.jogador = auth.uid() and s.figurinha = fig) then
      if (select count(*) from public.imsg_figurinhas_salvas s where s.jogador = auth.uid()) >= 50 then
        raise exception 'Você já tem 50 figurinhas. Tire uma da coleção para salvar outra.' using errcode = 'IM002';
      end if;
      insert into public.imsg_figurinhas_salvas (jogador, figurinha) values (auth.uid(), fig);
    end if;
  else
    delete from public.imsg_figurinhas_salvas s where s.jogador = auth.uid() and s.figurinha = fig;
  end if;
  return public.imsg_minhas_figurinhas();
end $$;

revoke execute on function public.imsg_minhas_figurinhas() from public, anon;
revoke execute on function public.imsg_fig_salvar(uuid, boolean) from public, anon;
grant execute on function public.imsg_minhas_figurinhas() to authenticated;
grant execute on function public.imsg_fig_salvar(uuid, boolean) to authenticated;
