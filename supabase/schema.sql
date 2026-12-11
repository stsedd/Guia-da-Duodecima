-- =====================================================================
-- Guia da Duodécima · banco de dados no Supabase
-- Contas (login com Discord), papéis da Staff, personagens, fama e auditoria.
--
-- Como usar: Supabase → SQL Editor → New query → cole este arquivo inteiro → Run.
-- Pode rodar de novo sem perder dados: tudo usa "if not exists" / "create or replace".
--
-- Segurança: toda regra de permissão está aqui, no banco (RLS + funções).
-- Esconder botões no site é só conforto visual; quem decide é o banco.
-- =====================================================================

create extension if not exists http with schema extensions;

-- ---------------------------------------------------------------------
-- 1. Configuração
-- ---------------------------------------------------------------------
create table if not exists public.config (
  chave text primary key,
  valor text not null
);
insert into public.config (chave, valor) values
  ('discord_guild_id', '1498461819902234624'),  -- servidor da Duodécima
  ('membro_validade_dias', '90')                 -- depois disso, o site pede um novo login
on conflict (chave) do nothing;

alter table public.config enable row level security;
drop policy if exists "config: leitura" on public.config;
create policy "config: leitura" on public.config for select using (true);

-- ---------------------------------------------------------------------
-- 2. Perfis (um por conta do Discord) e papéis da Staff
-- ---------------------------------------------------------------------
create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  discord_id text unique,
  discord_usuario text,
  nome_exibicao text,
  avatar_url text,
  membro boolean not null default false,
  membro_verificado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.papeis (
  usuario_id uuid primary key references public.perfis(id) on delete cascade,
  papel text not null check (papel in ('admin', 'dono')),
  concedido_por uuid references public.perfis(id) on delete set null,
  concedido_em timestamptz not null default now()
);

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.papeis where usuario_id = auth.uid() and papel in ('admin', 'dono'));
$$;

create or replace function public.eh_dono() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.papeis where usuario_id = auth.uid() and papel = 'dono');
$$;

-- Membro = conta do Discord que está no servidor da Duodécima (verificada no login).
-- Ninguém lê cargos do Discord: só "está ou não está no servidor".
create or replace function public.eh_membro() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.eh_admin() or exists (
    select 1 from public.perfis p
    where p.id = auth.uid()
      and p.membro
      and p.membro_verificado_em > now() - make_interval(days => coalesce(
        (select valor::int from public.config where chave = 'membro_validade_dias'), 90))
  );
$$;

-- Cria o perfil; a identidade e o avatar são confirmados pela API do Discord.
create or replace function public.sincronizar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- O perfil nasce sem identidade pública: os dados vêm da API do Discord
  -- após a confirmação do token, nunca dos metadados editáveis pelo usuário.
  insert into public.perfis (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists perfil_ao_criar_conta on auth.users;
create trigger perfil_ao_criar_conta
  after insert or update of raw_user_meta_data on auth.users
  for each row execute function public.sincronizar_perfil();

alter table public.perfis enable row level security;
drop policy if exists "perfis: o próprio e a Staff" on public.perfis;
create policy "perfis: o próprio e a Staff" on public.perfis
  for select using (id = (select auth.uid()) or (select public.eh_admin()));

alter table public.papeis enable row level security;
drop policy if exists "papeis: o próprio e a Staff" on public.papeis;
create policy "papeis: o próprio e a Staff" on public.papeis
  for select using (usuario_id = (select auth.uid()) or (select public.eh_admin()));

-- ---------------------------------------------------------------------
-- 3. Personagens
-- ---------------------------------------------------------------------
create table if not exists public.personagens (
  id uuid primary key default gen_random_uuid(),
  jogador_id uuid references public.perfis(id) on delete cascade,   -- vazio = cadastro feito pela Staff
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  linhagem text not null default 'prole' check (linhagem in ('prole', 'legado')),
  panteao text not null default 'romano' check (panteao in ('romano', 'grego', 'celta', 'nordico', 'egipcio', 'outro')),
  divindade text check (divindade is null or divindade ~ '^[a-z0-9-]{2,40}$'),   -- id do deus no Core (mecânica romana)
  coorte text check (coorte is null or char_length(coorte) <= 40),
  titulo_minimo text check (titulo_minimo is null or titulo_minimo in ('conhecido', 'influente', 'famoso')),  -- só a Staff (ex.: Centurião → influente)
  rebento_confirmado boolean not null default false,                                                       -- só a Staff
  publico boolean not null default true,      -- aparece na Tabula Famae
  dados jsonb not null default '{}'::jsonb check (pg_column_size(dados) < 600000),  -- a ficha (JSON da Ficha Oficial; imagens no Storage)
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  excluido_em timestamptz
);
create index if not exists personagens_jogador on public.personagens (jogador_id) where excluido_em is null;
-- Ficha na conta: revisão, data e autor do último salvamento (preenchidos pelo banco, ver seção 3.1).
alter table public.personagens add column if not exists ficha_revisao integer not null default 0;
alter table public.personagens add column if not exists ficha_salva_em timestamptz;
alter table public.personagens add column if not exists ficha_salva_por uuid references public.perfis(id) on delete set null;

create or replace function public.proteger_personagem() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.atualizado_em := now();
  -- Staff e o SQL Editor (sem usuário) podem tudo.
  if auth.uid() is null or public.eh_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.criado_em := now();
    new.excluido_em := null;
    if new.jogador_id is distinct from auth.uid() then
      raise exception 'O personagem precisa ficar na sua conta.' using errcode = '42501';
    end if;
    if new.rebento_confirmado or new.titulo_minimo is not null then
      raise exception 'Títulos especiais são definidos pela Staff.' using errcode = '42501';
    end if;
    if (select count(*) from public.personagens where jogador_id = auth.uid() and excluido_em is null) >= 12 then
      raise exception 'Limite de 12 personagens por conta.' using errcode = '54000';
    end if;
  else
    if new.jogador_id is distinct from old.jogador_id
       or new.rebento_confirmado is distinct from old.rebento_confirmado
       or new.titulo_minimo is distinct from old.titulo_minimo
       or new.linhagem is distinct from old.linhagem
       or new.panteao is distinct from old.panteao
       or new.criado_em is distinct from old.criado_em
       or (old.divindade is not null and new.divindade is distinct from old.divindade) then
      raise exception 'Prole, panteão e títulos só mudam com a Staff.' using errcode = '42501';
    end if;
    if old.excluido_em is not null and new.excluido_em is distinct from old.excluido_em then
      raise exception 'Só a Staff restaura personagens excluídos.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists proteger_personagem on public.personagens;
create trigger proteger_personagem
  before insert or update on public.personagens
  for each row execute function public.proteger_personagem();

alter table public.personagens enable row level security;
drop policy if exists "personagens: ver os seus" on public.personagens;
create policy "personagens: ver os seus" on public.personagens
  for select using (jogador_id = (select auth.uid()) or (select public.eh_admin()));
drop policy if exists "personagens: criar" on public.personagens;
create policy "personagens: criar" on public.personagens
  for insert with check ((jogador_id = (select auth.uid()) and (select public.eh_membro())) or (select public.eh_admin()));
drop policy if exists "personagens: editar" on public.personagens;
create policy "personagens: editar" on public.personagens
  for update using ((jogador_id = (select auth.uid()) and (select public.eh_membro())) or (select public.eh_admin()))
  with check ((jogador_id = (select auth.uid()) and (select public.eh_membro())) or (select public.eh_admin()));

-- ---------------------------------------------------------------------
-- 3.1 Ficha na conta
-- A ficha é o mesmo JSON da Ficha Oficial, guardado em personagens.dados.
-- As imagens (retrato, capa, artes) vão para o Storage, no bucket privado
-- "fichas"; o JSON guarda só a referência ("duo-img:<id da conta>/<hash>.webp").
-- Quem lê: o dono e a Staff. Quem salva: o dono (membro do servidor) e a Staff.
-- ---------------------------------------------------------------------
create table if not exists public.fichas_versoes (
  id bigint generated always as identity primary key,
  personagem_id uuid not null references public.personagens(id) on delete cascade,
  revisao integer not null,
  dados jsonb not null,
  motivo text check (motivo is null or char_length(motivo) <= 80),
  salva_em timestamptz,
  salva_por uuid references public.perfis(id) on delete set null,
  criada_em timestamptz not null default now()
);
create index if not exists fichas_versoes_personagem on public.fichas_versoes (personagem_id, id desc);

-- Revisão, data e autor da ficha são do banco: o site não consegue forjar.
-- Antes de cada troca, a ficha anterior vira uma versão: no máximo uma a cada 15 minutos,
-- ou sempre que o site informar o motivo (ex.: "antes de restaurar"). Ficam as 20 mais recentes.
create or replace function public.versionar_ficha() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  motivo text := nullif(current_setting('duodecima.motivo_versao', true), '');
begin
  if tg_op = 'INSERT' then
    new.ficha_revisao := case when new.dados = '{}'::jsonb then 0 else 1 end;
    new.ficha_salva_em := case when new.dados = '{}'::jsonb then null else now() end;
    new.ficha_salva_por := case when new.dados = '{}'::jsonb then null else auth.uid() end;
    return new;
  end if;
  if new.dados is not distinct from old.dados then
    new.ficha_revisao := old.ficha_revisao;
    new.ficha_salva_em := old.ficha_salva_em;
    new.ficha_salva_por := old.ficha_salva_por;
    return new;
  end if;
  -- A revisão só cresce (nunca volta a 0), para nenhum aparelho confundir uma ficha nova com a antiga.
  -- Ficha tirada da conta (dados = {}) fica sem data: "ficha_salva_em vazio" = sem ficha na conta.
  new.ficha_revisao := old.ficha_revisao + 1;
  new.ficha_salva_em := case when new.dados = '{}'::jsonb then null else now() end;
  new.ficha_salva_por := auth.uid();
  if old.dados is distinct from '{}'::jsonb and (motivo is not null or not exists (
       select 1 from public.fichas_versoes v where v.personagem_id = old.id and v.criada_em > now() - interval '15 minutes')) then
    insert into public.fichas_versoes (personagem_id, revisao, dados, motivo, salva_em, salva_por)
    values (old.id, old.ficha_revisao, old.dados, coalesce(motivo, 'automática'), old.ficha_salva_em, old.ficha_salva_por);
    delete from public.fichas_versoes v
     where v.personagem_id = old.id
       and v.id not in (select x.id from public.fichas_versoes x where x.personagem_id = old.id order by x.id desc limit 20);
  end if;
  return new;
end $$;

drop trigger if exists versionar_ficha on public.personagens;
create trigger versionar_ficha
  before insert or update on public.personagens
  for each row execute function public.versionar_ficha();

alter table public.fichas_versoes enable row level security;
drop policy if exists "versões: as dos seus personagens" on public.fichas_versoes;
create policy "versões: as dos seus personagens" on public.fichas_versoes
  for select using (
    (select public.eh_admin())
    or exists (select 1 from public.personagens p where p.id = personagem_id and p.jogador_id = (select auth.uid()))
  );
-- Sem INSERT/UPDATE/DELETE para o site: as versões só nascem pelo gatilho acima.

-- Salva a ficha se ninguém salvou outra por cima desde a revisão que o aparelho conhece.
-- Se outro aparelho salvou antes, devolve {conflito: true} e o site pergunta qual versão manter.
create or replace function public.salvar_ficha(personagem uuid, ficha jsonb, revisao_base integer, motivo text default null)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  p record;
  nova integer;
  em timestamptz;
begin
  if auth.uid() is null then raise exception 'Entre com o Discord primeiro.' using errcode = '28000'; end if;
  if ficha is null or jsonb_typeof(ficha) <> 'object' then raise exception 'Ficha inválida.' using errcode = '22023'; end if;
  -- Roda com as permissões de quem chamou: o RLS só mostra os próprios personagens (ou todos, para a Staff).
  select x.jogador_id, x.ficha_revisao, x.ficha_salva_em, x.excluido_em into p
    from public.personagens x where x.id = personagem;
  if not found then raise exception 'Personagem não encontrado na sua conta.' using errcode = '42501'; end if;
  if not (public.eh_admin() or (p.jogador_id = auth.uid() and public.eh_membro())) then
    raise exception 'Só o dono do personagem (membro do servidor) ou a Staff salva esta ficha.' using errcode = '42501';
  end if;
  if p.excluido_em is not null then raise exception 'Este personagem foi excluído da conta.' using errcode = '42501'; end if;
  if p.ficha_revisao is distinct from revisao_base then
    return jsonb_build_object('ok', false, 'conflito', true, 'revisao', p.ficha_revisao, 'salva_em', p.ficha_salva_em);
  end if;
  perform set_config('duodecima.motivo_versao', coalesce(left(btrim(motivo), 80), ''), true);
  update public.personagens x set dados = ficha
   where x.id = personagem and x.ficha_revisao = revisao_base
  returning x.ficha_revisao, x.ficha_salva_em into nova, em;
  perform set_config('duodecima.motivo_versao', '', true);
  if nova is null then
    select x.ficha_revisao, x.ficha_salva_em into nova, em from public.personagens x where x.id = personagem;
    return jsonb_build_object('ok', false, 'conflito', true, 'revisao', nova, 'salva_em', em);
  end if;
  return jsonb_build_object('ok', true, 'revisao', nova, 'salva_em', em);
exception when check_violation then
  raise exception 'A ficha passou do limite de tamanho da conta (600 KB sem as imagens).' using errcode = '54000';
end $$;

-- Imagens das fichas: bucket privado; cada conta escreve só na própria pasta (<id da conta>/…),
-- até 1 MB por imagem e uma cota por conta. Ler: o dono e a Staff.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fichas', 'fichas', false, 1048576, array['image/webp', 'image/jpeg', 'image/png', 'image/gif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.cota_imagens_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 400 and coalesce(sum((o.metadata->>'size')::bigint), 0) < 100 * 1024 * 1024
  from storage.objects o
  where o.bucket_id = 'fichas' and (storage.foldername(o.name))[1] = auth.uid()::text;
$$;

drop policy if exists "fichas: ver imagens" on storage.objects;
create policy "fichas: ver imagens" on storage.objects for select to authenticated
  using (bucket_id = 'fichas' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.eh_admin())));
drop policy if exists "fichas: enviar imagens" on storage.objects;
create policy "fichas: enviar imagens" on storage.objects for insert to authenticated
  with check (bucket_id = 'fichas' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.eh_membro()) and (select public.cota_imagens_ok()));
drop policy if exists "fichas: apagar imagens" on storage.objects;
create policy "fichas: apagar imagens" on storage.objects for delete to authenticated
  using (bucket_id = 'fichas' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.eh_admin())));

-- ---------------------------------------------------------------------
-- 4. Fama: cada ganho ou perda é um registro com o link da mensagem no Discord
-- ---------------------------------------------------------------------
create table if not exists public.fama_registros (
  id uuid primary key default gen_random_uuid(),
  personagem_id uuid not null references public.personagens(id) on delete cascade,
  quantidade integer not null check (quantidade between -500 and 500 and quantidade <> 0),
  motivo text not null check (char_length(btrim(motivo)) between 3 and 300),
  link_discord text not null check (char_length(link_discord) <= 200),
  criado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  removido_em timestamptz,
  removido_por uuid references public.perfis(id) on delete set null,
  motivo_remocao text check (motivo_remocao is null or char_length(motivo_remocao) <= 300)
);
create index if not exists fama_por_personagem on public.fama_registros (personagem_id) where removido_em is null;
create unique index if not exists fama_link_ativo_unico on public.fama_registros (personagem_id, link_discord) where removido_em is null;

create or replace function public.validar_fama() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  guild text := (select valor from public.config where chave = 'discord_guild_id');
begin
  new.link_discord := btrim(coalesce(new.link_discord, ''));
  -- Donos e Staff podem ajustar a fama de qualquer jogador sem uma mensagem do Discord:
  -- o registro ganha um marcador único "staff:<id>" (o site mostra "ajuste da Staff").
  if new.link_discord = '' and auth.uid() is not null and public.eh_admin() then
    new.link_discord := 'staff:' || gen_random_uuid()::text;
  elsif new.link_discord !~ ('^https://(www\.|ptb\.|canary\.)?discord(app)?\.com/channels/' || guild || '/[0-9]{5,25}/[0-9]{5,25}/?$') then
    raise exception 'Use o link de uma mensagem do servidor da Duodécima (botão direito na mensagem → Copiar link da mensagem).' using errcode = '22023';
  end if;
  -- Canonicaliza host e barra final para detectar links repetidos.
  new.link_discord := regexp_replace(regexp_replace(new.link_discord,
    '^https://(www\.|ptb\.|canary\.)?discord(app)?\.com/', 'https://discord.com/'), '/$', '');
  new.motivo := btrim(new.motivo);
  if auth.uid() is not null then
    new.criado_por := auth.uid();
  end if;
  if auth.uid() is null or public.eh_admin() then
    return new;
  end if;
  new.criado_em := now();
  new.removido_em := null;
  new.removido_por := null;
  new.motivo_remocao := null;
  if exists (select 1 from public.fama_registros f
             where f.personagem_id = new.personagem_id and f.link_discord = new.link_discord and f.removido_em is null) then
    raise exception 'Esse link já foi lançado para este personagem.' using errcode = '23505';
  end if;
  if (select count(*) from public.fama_registros where criado_por = auth.uid() and criado_em > now() - interval '1 day') >= 40 then
    raise exception 'Muitos registros em pouco tempo. Tente de novo amanhã ou fale com a Staff.' using errcode = '54000';
  end if;
  return new;
end $$;

drop trigger if exists validar_fama on public.fama_registros;
create trigger validar_fama
  before insert on public.fama_registros
  for each row execute function public.validar_fama();

alter table public.fama_registros enable row level security;
drop policy if exists "fama: ver a dos seus personagens" on public.fama_registros;
create policy "fama: ver a dos seus personagens" on public.fama_registros
  for select using (
    (select public.eh_admin())
    or exists (select 1 from public.personagens p where p.id = personagem_id and p.jogador_id = (select auth.uid()))
  );
drop policy if exists "fama: lançar nos seus personagens" on public.fama_registros;
create policy "fama: lançar nos seus personagens" on public.fama_registros
  for insert with check (
    (select public.eh_admin())
    or ((select public.eh_membro()) and exists (
      select 1 from public.personagens p
      where p.id = personagem_id and p.jogador_id = (select auth.uid()) and p.excluido_em is null))
  );
-- Sem UPDATE/DELETE direto: apagar é pela função apagar_fama (confere quem pode e fica na auditoria).

create or replace function public.remover_fama(registro uuid, motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  select f.*, p.jogador_id into r
  from public.fama_registros f join public.personagens p on p.id = f.personagem_id
  where f.id = registro;
  if not found then raise exception 'Registro não encontrado.'; end if;
  if auth.uid() is null or not coalesce(public.eh_admin() or (r.jogador_id = auth.uid() and r.criado_por = auth.uid()), false) then
    raise exception 'Você não pode remover este registro.' using errcode = '42501';
  end if;
  update public.fama_registros
     set removido_em = now(), removido_por = auth.uid(), motivo_remocao = left(btrim(remover_fama.motivo), 300)
   where id = registro and removido_em is null;
end $$;

create or replace function public.restaurar_fama(registro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só a Staff restaura registros.' using errcode = '42501'; end if;
  update public.fama_registros set removido_em = null, removido_por = null, motivo_remocao = null where id = registro;
end $$;

-- Apagar de verdade (25/11/2026, pedido da Staff): o lançamento sai da conta e da Tabula, e o link fica livre
-- para lançar de novo. Quem pode: quem lançou, no próprio personagem, ou a Staff. A auditoria guarda a cópia.
create or replace function public.apagar_fama(registro uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  select f.*, p.jogador_id into r
  from public.fama_registros f join public.personagens p on p.id = f.personagem_id
  where f.id = registro;
  if not found then raise exception 'Registro não encontrado.'; end if;
  if auth.uid() is null or not coalesce(public.eh_admin() or (r.jogador_id = auth.uid() and r.criado_por = auth.uid()), false) then
    raise exception 'Você não pode apagar este registro.' using errcode = '42501';
  end if;
  delete from public.fama_registros where id = registro;
end $$;

-- Fama inicial automática (regras do Guia):
--   gregos −10; celtas −15; nórdicos e egípcios 0;
--   filhos (prole romana) de Iuppiter, Bellona ou Marte Ultor recebem +15 ao serem reclamados.
create or replace function public.fama_inicial(panteao text, linhagem text, divindade text) returns integer
language sql immutable set search_path = '' as $$
  select (case panteao when 'grego' then -10 when 'celta' then -15 else 0 end)
       + (case when panteao = 'romano' and linhagem = 'prole' and divindade in ('iuppiter', 'bellona', 'marte') then 15 else 0 end);
$$;

-- Título pela fama (regras do Guia):
--   < 0 Odiado · 25 Conhecido · 50 Influente · 80 Famoso · Rebento só com confirmação da Staff.
--   Gregos, celtas e filhos de Netuno continuam Odiados até chegarem a 25.
--   Filhos de Iuppiter, Bellona e Marte Ultor são Conhecidos desde a reclamação.
--   "titulo_minimo" é o piso dado pela Staff (ex.: Centuriões são Influentes).
-- Requisitos narrativos de cada título (missão, MVP, Legionário) não são checados aqui.
create or replace function public.titulo_fama(total integer, panteao text, linhagem text, divindade text,
                                              titulo_minimo text, rebento boolean) returns text
language plpgsql immutable set search_path = '' as $$
declare
  ordem text[] := array['odiado', 'nenhum', 'conhecido', 'influente', 'famoso'];
  n int;
  piso int := 1;
begin
  if rebento then return 'rebento'; end if;
  n := case when total >= 80 then 5 when total >= 50 then 4 when total >= 25 then 3 when total >= 0 then 2 else 1 end;
  if n < 3 and (panteao in ('grego', 'celta') or (divindade = 'netuno' and linhagem = 'prole')) then n := 1; end if;
  if panteao = 'romano' and linhagem = 'prole' and divindade in ('iuppiter', 'bellona', 'marte') then piso := 3; end if;
  if titulo_minimo is not null then piso := greatest(piso, array_position(ordem, titulo_minimo)); end if;
  return nullif(ordem[greatest(n, piso)], 'nenhum');
end $$;

-- Personagens com fama total e título (respeita as permissões de quem pergunta).
-- Colunas explícitas: a ficha (dados) não passa por aqui. Recriada do zero porque as colunas mudaram.
drop view if exists public.personagens_fama;
create view public.personagens_fama with (security_invoker = true) as
select p.id, p.jogador_id, p.nome, p.linhagem, p.panteao, p.divindade, p.coorte, p.titulo_minimo,
       p.rebento_confirmado, p.publico, p.criado_em, p.atualizado_em, p.excluido_em,
       p.ficha_revisao, p.ficha_salva_em, t.fama,
       public.titulo_fama(t.fama, p.panteao, p.linhagem, p.divindade, p.titulo_minimo, p.rebento_confirmado) as titulo,
       (t.fama >= 100 and not p.rebento_confirmado) as elegivel_rebento
from public.personagens p
cross join lateral (
  select public.fama_inicial(p.panteao, p.linhagem, p.divindade)
       + coalesce((select sum(f.quantidade) from public.fama_registros f
                   where f.personagem_id = p.id and f.removido_em is null), 0)::int as fama
) t;

-- Tabula Famae: ranking público. O @ do jogador só aparece para membros do servidor.
create or replace function public.tabula_famae()
returns table (posicao bigint, personagem_id uuid, nome text, linhagem text, panteao text, divindade text,
               coorte text, fama integer, titulo text, elegivel_rebento boolean, jogador text, jogador_avatar text)
language sql stable security definer set search_path = '' as $$
  with eu as (select public.eh_membro() as membro),
  soma as (
    select p.*, public.fama_inicial(p.panteao, p.linhagem, p.divindade)
         + coalesce((select sum(f.quantidade) from public.fama_registros f
                     where f.personagem_id = p.id and f.removido_em is null), 0)::int as total
    from public.personagens p
    where p.excluido_em is null and p.publico
  )
  select rank() over (order by s.total desc), s.id, s.nome, s.linhagem, s.panteao, s.divindade, s.coorte, s.total,
         public.titulo_fama(s.total, s.panteao, s.linhagem, s.divindade, s.titulo_minimo, s.rebento_confirmado),
         s.total >= 100 and not s.rebento_confirmado,
         case when eu.membro then pf.discord_usuario end,
         case when eu.membro then pf.avatar_url end
  from soma s cross join eu left join public.perfis pf on pf.id = s.jogador_id
  order by s.total desc, s.nome;
$$;

-- ---------------------------------------------------------------------
-- 5. Verificação de membro (Discord) e conta
-- ---------------------------------------------------------------------
-- O site manda o token do Discord que acabou de receber no login (escopo "guilds").
-- O banco confere se o token é desta mesma conta e se a lista de servidores inclui a Duodécima.
-- Nada além de "membro: sim/não" é guardado; o token não é salvo.
create or replace function public.verificar_membro(token_discord text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  meu_discord text;
  guild text := (select valor from public.config where chave = 'discord_guild_id');
  ua text := 'GuiaDuodecima (https://stsedd.github.io/Guia-da-Duodecima, 1.0)';
  ultimo timestamptz;
  r extensions.http_response;
  achou boolean;
  identidade jsonb;
begin
  if uid is null then raise exception 'Entre com o Discord primeiro.' using errcode = '28000'; end if;
  if token_discord is null or char_length(token_discord) not between 10 and 300 then
    raise exception 'Token do Discord inválido.' using errcode = '22023';
  end if;
  select membro_verificado_em into ultimo from public.perfis where id = uid;
  if ultimo > now() - interval '20 seconds' then
    return jsonb_build_object('membro', (select membro from public.perfis where id = uid), 'verificado_em', ultimo);
  end if;
  select coalesce(i.provider_id, i.identity_data->>'sub') into meu_discord
  from auth.identities i where i.user_id = uid and i.provider = 'discord' limit 1;
  if meu_discord is null then raise exception 'Esta conta não entrou pelo Discord.' using errcode = '28000'; end if;

  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '8000');
  exception when others then null;
  end;

  r := extensions.http(('GET', 'https://discord.com/api/v10/users/@me',
        array[extensions.http_header('Authorization', 'Bearer ' || token_discord), extensions.http_header('User-Agent', ua)],
        null, null)::extensions.http_request);
  if r.status <> 200 then raise exception 'O Discord não confirmou o login (%). Entre de novo.', r.status; end if;
  identidade := r.content::jsonb;
  if (identidade ->> 'id') is distinct from meu_discord then
    raise exception 'Esse token não é desta conta.' using errcode = '42501';
  end if;

  r := extensions.http(('GET', 'https://discord.com/api/v10/users/@me/guilds?limit=200',
        array[extensions.http_header('Authorization', 'Bearer ' || token_discord), extensions.http_header('User-Agent', ua)],
        null, null)::extensions.http_request);
  if r.status <> 200 then raise exception 'O Discord não listou os servidores (%). Entre de novo.', r.status; end if;
  select exists (select 1 from jsonb_array_elements(r.content::jsonb) g where g->>'id' = guild) into achou;

  update public.perfis set
    discord_id = meu_discord,
    discord_usuario = identidade->>'username',
    nome_exibicao = coalesce(nullif(identidade->>'global_name', ''), identidade->>'username'),
    avatar_url = case when identidade->>'avatar' ~ '^(a_)?[a-f0-9]+$'
      then 'https://cdn.discordapp.com/avatars/' || meu_discord || '/' || (identidade->>'avatar') || '.png'
      else null end,
    membro = achou, membro_verificado_em = now(), atualizado_em = now()
  where id = uid;
  return jsonb_build_object('membro', achou, 'verificado_em', now());
end $$;

-- Resumo da conta para o site: perfil, papel e se vale como membro agora.
create or replace function public.minha_conta() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'perfil', (select to_jsonb(p) from public.perfis p where p.id = auth.uid()),
    'papel', (select papel from public.papeis where usuario_id = auth.uid()),
    'membro', public.eh_membro()
  ) end;
$$;

-- Staff: marcar alguém como membro ou visitante à mão (ex.: problema no login).
create or replace function public.definir_membro(alvo uuid, valor boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só a Staff pode fazer isso.' using errcode = '42501'; end if;
  update public.perfis set membro = valor, membro_verificado_em = now() where id = alvo;
end $$;

-- Dono: dar ou tirar papéis ("admin", "dono" ou null para tirar).
create or replace function public.definir_papel(alvo uuid, novo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só o dono pode mudar papéis.' using errcode = '42501'; end if;
  if novo is not null and novo not in ('admin', 'dono') then raise exception 'Papel inválido.'; end if;
  if alvo = auth.uid() and novo is distinct from 'dono'
     and (select count(*) from public.papeis where papel = 'dono') <= 1 then
    raise exception 'Você é o único dono: promova outra pessoa antes.';
  end if;
  if novo is null then
    delete from public.papeis where usuario_id = alvo;
  else
    insert into public.papeis (usuario_id, papel, concedido_por) values (alvo, novo, auth.uid())
    on conflict (usuario_id) do update set papel = excluded.papel, concedido_por = excluded.concedido_por, concedido_em = now();
  end if;
end $$;

-- Excluir a própria conta: apaga perfil, personagens e fama (LGPD). A auditoria guarda o histórico da Staff.
create or replace function public.excluir_minha_conta() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Entre primeiro.' using errcode = '28000'; end if;
  if public.eh_dono() and (select count(*) from public.papeis where papel = 'dono') <= 1 then
    raise exception 'Você é o único dono: passe o cargo para outra pessoa antes de excluir a conta.';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------------------------------------------------------------------
-- 6. Auditoria (só a Staff lê; ninguém edita)
-- ---------------------------------------------------------------------
create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  quem uuid,
  acao text not null,
  tabela text not null,
  registro text,
  antes jsonb,
  depois jsonb
);
create index if not exists auditoria_quando on public.auditoria (quando desc);

create or replace function public.registrar_auditoria() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  -- A ficha tem o próprio histórico (fichas_versoes); salvar a ficha não enche a auditoria.
  ignorar text[] := array['dados', 'atualizado_em', 'membro_verificado_em', 'ficha_revisao', 'ficha_salva_em', 'ficha_salva_por'];
  a jsonb;
  d jsonb;
begin
  if tg_op in ('UPDATE', 'DELETE') then a := to_jsonb(old) - ignorar; end if;
  if tg_op in ('INSERT', 'UPDATE') then d := to_jsonb(new) - ignorar; end if;
  if tg_op = 'UPDATE' and a = d then return new; end if;
  insert into public.auditoria (quem, acao, tabela, registro, antes, depois)
  values (auth.uid(), lower(tg_op), tg_table_name,
          coalesce(d->>'id', a->>'id', d->>'usuario_id', a->>'usuario_id'), a, d);
  return coalesce(new, old);
end $$;

drop trigger if exists auditoria on public.personagens;
create trigger auditoria after insert or update or delete on public.personagens
  for each row execute function public.registrar_auditoria();
drop trigger if exists auditoria on public.fama_registros;
create trigger auditoria after insert or update or delete on public.fama_registros
  for each row execute function public.registrar_auditoria();
drop trigger if exists auditoria on public.papeis;
create trigger auditoria after insert or update or delete on public.papeis
  for each row execute function public.registrar_auditoria();
drop trigger if exists auditoria on public.perfis;
create trigger auditoria after insert or update or delete on public.perfis
  for each row execute function public.registrar_auditoria();

alter table public.auditoria enable row level security;
drop policy if exists "auditoria: só a Staff" on public.auditoria;
create policy "auditoria: só a Staff" on public.auditoria for select using ((select public.eh_admin()));

-- ---------------------------------------------------------------------
-- 7. Sinal de vida (o GitHub chama todo dia para o projeto não pausar)
-- ---------------------------------------------------------------------
create table if not exists public.sinal_vida (
  id smallint primary key default 1 check (id = 1),
  ultimo timestamptz not null default now(),
  total bigint not null default 0
);
insert into public.sinal_vida (id) values (1) on conflict (id) do nothing;
alter table public.sinal_vida enable row level security;
drop policy if exists "sinal: leitura" on public.sinal_vida;
create policy "sinal: leitura" on public.sinal_vida for select using (true);

create or replace function public.manter_ativo() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz;
begin
  update public.sinal_vida set ultimo = now(), total = total + 1
   where id = 1 and ultimo < now() - interval '10 minutes'
  returning ultimo into t;
  return coalesce(t, (select ultimo from public.sinal_vida where id = 1));
end $$;

-- ---------------------------------------------------------------------
-- 8. Permissões de acesso (além do RLS)
-- ---------------------------------------------------------------------
revoke all on public.config, public.perfis, public.papeis, public.personagens, public.fama_registros,
              public.auditoria, public.sinal_vida, public.personagens_fama from anon, authenticated;
grant select on public.config, public.sinal_vida to anon, authenticated;
grant select on public.perfis, public.papeis, public.auditoria, public.personagens_fama to authenticated;
grant select, insert, update on public.personagens to authenticated;
grant select, insert on public.fama_registros to authenticated;
revoke all on public.fichas_versoes from anon, authenticated;
grant select on public.fichas_versoes to authenticated;
revoke execute on function public.salvar_ficha(uuid, jsonb, integer, text), public.cota_imagens_ok() from public, anon;
grant execute on function public.salvar_ficha(uuid, jsonb, integer, text), public.cota_imagens_ok() to authenticated;
revoke execute on function public.versionar_ficha() from public, anon, authenticated;

-- Funções que mexem em conta, papéis ou fama: só para quem está logado (o banco ainda confere quem é).
revoke execute on function public.verificar_membro(text), public.minha_conta(),
                           public.remover_fama(uuid, text), public.restaurar_fama(uuid), public.apagar_fama(uuid),
                           public.definir_membro(uuid, boolean), public.definir_papel(uuid, text),
                           public.excluir_minha_conta() from public, anon;
grant execute on function public.verificar_membro(text), public.minha_conta(),
                          public.remover_fama(uuid, text), public.restaurar_fama(uuid), public.apagar_fama(uuid),
                          public.definir_membro(uuid, boolean), public.definir_papel(uuid, text),
                          public.excluir_minha_conta() to authenticated;
-- Funções de gatilho não são endpoints públicos.
revoke execute on function public.sincronizar_perfil(), public.proteger_personagem(), public.validar_fama(), public.registrar_auditoria() from public, anon, authenticated;
-- Leitura pública: ranking, sinal de vida e as regras de título.
grant execute on function public.tabula_famae(), public.manter_ativo(), public.eh_admin(), public.eh_dono(),
                          public.eh_membro(), public.fama_inicial(text, text, text),
                          public.titulo_fama(integer, text, text, text, text, boolean) to anon, authenticated;
revoke execute on function public.eh_admin(), public.eh_dono(), public.eh_membro() from public, anon;
grant execute on function public.eh_admin(), public.eh_dono(), public.eh_membro() to authenticated;

-- ---------------------------------------------------------------------
-- 9. iMessage: conversas entre personagens (on-game)
--    - Cada personagem cadastrado na conta pode ter um perfil (nome, recado, cor).
--    - Cada perfil tem uma chave de acesso (ex.: K7QM-2XPA). Quem recebe a chave
--      adiciona o perfil e a conversa passa a existir para os dois.
--    - Quem lê uma conversa: os dois participantes e os Donos (papel 'dono').
--      Staff/admin (futuros mestres) NÃO leem conversas.
--    - Tudo é escrito por funções (rpc); o site não grava direto nas tabelas.
--    - Mensagens não vão para a auditoria.
-- ---------------------------------------------------------------------
create table if not exists public.imsg_perfis (
  id uuid primary key default gen_random_uuid(),
  personagem_id uuid not null unique references public.personagens(id) on delete cascade,
  jogador_id uuid not null references public.perfis(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 40),
  recado text not null default '' check (char_length(recado) <= 140),
  cor text not null default 'vermelho' check (cor in ('vermelho', 'ouro', 'verde', 'azul', 'violeta', 'cinza')),
  chave text not null unique check (chave ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists imsg_perfis_jogador on public.imsg_perfis (jogador_id);

-- Conversa entre dois perfis (a < b, uma por par). bloqueada_por = quem bloqueou.
create table if not exists public.imsg_conversas (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.imsg_perfis(id) on delete cascade,
  b uuid not null references public.imsg_perfis(id) on delete cascade,
  criada_em timestamptz not null default now(),
  ultima_em timestamptz not null default now(),
  bloqueada_por uuid references public.imsg_perfis(id) on delete set null,
  check (a < b),
  unique (a, b)
);
create index if not exists imsg_conversas_b on public.imsg_conversas (b);

create table if not exists public.imsg_mensagens (
  id bigint generated always as identity primary key,
  conversa_id uuid not null references public.imsg_conversas(id) on delete cascade,
  autor uuid not null references public.imsg_perfis(id) on delete cascade,
  texto text not null check (char_length(texto) <= 2000),
  criada_em timestamptz not null default now(),
  apagada_em timestamptz,
  check (apagada_em is not null or char_length(btrim(texto)) >= 1)
);
create index if not exists imsg_mensagens_conversa on public.imsg_mensagens (conversa_id, id desc);
create index if not exists imsg_mensagens_autor on public.imsg_mensagens (autor, criada_em desc);

-- Mensagem apagada: o texto some para os participantes e fica guardado só para os Donos.
create table if not exists public.imsg_apagadas (
  mensagem_id bigint primary key references public.imsg_mensagens(id) on delete cascade,
  texto text not null,
  apagada_em timestamptz not null default now()
);

-- Até onde cada perfil leu cada conversa (para o selo de não lidas).
create table if not exists public.imsg_leituras (
  conversa_id uuid not null references public.imsg_conversas(id) on delete cascade,
  perfil_id uuid not null references public.imsg_perfis(id) on delete cascade,
  lida_ate bigint not null default 0,
  primary key (conversa_id, perfil_id)
);

alter table public.imsg_perfis enable row level security;
alter table public.imsg_conversas enable row level security;
alter table public.imsg_mensagens enable row level security;
alter table public.imsg_apagadas enable row level security;
alter table public.imsg_leituras enable row level security;

/* ---------- utilidades internas ---------- */
create or replace function public.imsg_pode_ler(conversa uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.eh_dono() or exists (
    select 1 from public.imsg_conversas c
    join public.imsg_perfis p on p.id = c.a or p.id = c.b
    where c.id = conversa and p.jogador_id = auth.uid());
$$;

-- Leitura direta só de mensagens (o tempo real do Supabase usa esta regra).
drop policy if exists "imsg: participantes e Donos" on public.imsg_mensagens;
create policy "imsg: participantes e Donos" on public.imsg_mensagens
  for select to authenticated using ((select public.imsg_pode_ler(conversa_id)));

create or replace function public.imsg_exigir_membro() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Entre com o Discord primeiro.' using errcode = '28000'; end if;
  if not public.eh_membro() then raise exception 'O iMessage é só para membros da Duodécima.' using errcode = '42501'; end if;
end $$;

create or replace function public.imsg_perfil_meu(perfil uuid) returns public.imsg_perfis
language plpgsql stable security definer set search_path = '' as $$
declare r public.imsg_perfis;
begin
  select * into r from public.imsg_perfis where id = perfil and jogador_id = auth.uid();
  if not found then raise exception 'Este perfil do iMessage não é seu.' using errcode = '42501'; end if;
  return r;
end $$;

-- Chave no formato XXXX-XXXX, sem letras que confundem (0/O, 1/I).
create or replace function public.imsg_gerar_chave() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  h text;
  k text;
begin
  loop
    h := md5(gen_random_uuid()::text || clock_timestamp()::text);
    k := '';
    for i in 0..7 loop
      k := k || substr(alfabeto, 1 + (('x' || substr(h, i * 2 + 1, 2))::bit(8)::int % 32), 1);
    end loop;
    k := substr(k, 1, 4) || '-' || substr(k, 5, 4);
    exit when not exists (select 1 from public.imsg_perfis where chave = k);
  end loop;
  return k;
end $$;

create or replace function public.imsg_nao_lidas_de(perfil uuid, conversa uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int
    from public.imsg_conversas c
    join public.imsg_mensagens m on m.conversa_id = c.id
    left join public.imsg_leituras l on l.conversa_id = c.id and l.perfil_id = perfil
   where (c.a = perfil or c.b = perfil)
     and (conversa is null or c.id = conversa)
     and c.bloqueada_por is distinct from perfil
     and m.autor <> perfil
     and m.apagada_em is null
     and m.id > coalesce(l.lida_ate, 0);
$$;

/* ---------- perfis ---------- */
-- Meus perfis (com a chave e as não lidas) e os personagens que ainda não têm perfil.
create or replace function public.imsg_meus() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  return jsonb_build_object(
    'perfis', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ip.id, 'personagem_id', ip.personagem_id, 'personagem', pe.nome,
               'nome', ip.nome, 'recado', ip.recado, 'cor', ip.cor, 'chave', ip.chave,
               'ativo', pe.excluido_em is null, 'nao_lidas', public.imsg_nao_lidas_de(ip.id))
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

create or replace function public.imsg_criar_perfil(personagem uuid, nome text, recado text default '', cor text default 'vermelho') returns uuid
language plpgsql security definer set search_path = '' as $$
declare novo uuid;
begin
  perform public.imsg_exigir_membro();
  if not exists (select 1 from public.personagens where id = personagem and jogador_id = auth.uid() and excluido_em is null) then
    raise exception 'Escolha um personagem cadastrado na sua conta.' using errcode = '42501';
  end if;
  if exists (select 1 from public.imsg_perfis where personagem_id = personagem) then
    raise exception 'Este personagem já tem um perfil no iMessage.' using errcode = '23505';
  end if;
  insert into public.imsg_perfis (personagem_id, jogador_id, nome, recado, cor, chave)
  values (personagem, auth.uid(), btrim(nome), btrim(coalesce(recado, '')), coalesce(cor, 'vermelho'), public.imsg_gerar_chave())
  returning id into novo;
  return novo;
end $$;

create or replace function public.imsg_editar_perfil(perfil uuid, nome text, recado text, cor text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  update public.imsg_perfis
     set nome = btrim(imsg_editar_perfil.nome), recado = btrim(coalesce(imsg_editar_perfil.recado, '')),
         cor = coalesce(imsg_editar_perfil.cor, 'vermelho'), atualizado_em = now()
   where id = perfil;
end $$;

-- Troca a chave (a antiga para de funcionar; quem já é contato continua).
create or replace function public.imsg_nova_chave(perfil uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  k := public.imsg_gerar_chave();
  update public.imsg_perfis set chave = k, atualizado_em = now() where id = perfil;
  return k;
end $$;

/* ---------- contatos e conversas ---------- */
create or replace function public.imsg_adicionar(perfil uuid, codigo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  eu public.imsg_perfis;
  outro public.imsg_perfis;
  k text;
  cid uuid;
begin
  perform public.imsg_exigir_membro();
  eu := public.imsg_perfil_meu(perfil);
  k := upper(regexp_replace(coalesce(codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  if char_length(k) <> 8 then raise exception 'A chave tem 8 letras e números, no formato XXXX-XXXX.' using errcode = '22023'; end if;
  k := substr(k, 1, 4) || '-' || substr(k, 5, 4);
  select * into outro from public.imsg_perfis where chave = k;
  if not found then raise exception 'Chave não encontrada. Confira com quem te passou: ela pode ter sido trocada.' using errcode = 'P0002'; end if;
  if outro.id = eu.id then raise exception 'Essa é a chave deste mesmo perfil.' using errcode = '22023'; end if;
  insert into public.imsg_conversas (a, b) values (least(eu.id, outro.id), greatest(eu.id, outro.id))
  on conflict (a, b) do nothing;
  select id into cid from public.imsg_conversas where a = least(eu.id, outro.id) and b = greatest(eu.id, outro.id);
  return jsonb_build_object('conversa', cid, 'nome', outro.nome);
end $$;

-- Conversas de um perfil meu, da mais recente para a mais antiga.
create or replace function public.imsg_conversas_de(perfil uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  return coalesce((
    select jsonb_agg(x.j order by x.ultima_em desc) from (
      select c.ultima_em, jsonb_build_object(
        'id', c.id, 'ultima_em', c.ultima_em,
        'bloqueei', coalesce(c.bloqueada_por = perfil, false),
        'bloqueada', c.bloqueada_por is not null,
        'outro', jsonb_build_object('id', o.id, 'nome', o.nome, 'recado', o.recado, 'cor', o.cor),
        'ultima', (select jsonb_build_object('id', m.id, 'texto', m.texto, 'apagada', m.apagada_em is not null, 'minha', m.autor = perfil, 'em', m.criada_em)
                     from public.imsg_mensagens m where m.conversa_id = c.id order by m.id desc limit 1),
        'nao_lidas', public.imsg_nao_lidas_de(perfil, c.id)) j
      from public.imsg_conversas c
      join public.imsg_perfis o on o.id = case when c.a = perfil then c.b else c.a end
      where c.a = perfil or c.b = perfil) x), '[]'::jsonb);
end $$;

-- Mensagens de uma conversa (as 60 mais recentes, ou as anteriores a "antes"), em ordem.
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
                                        'minha', m.autor = perfil, 'em', m.criada_em) order by m.id)
      from (select * from public.imsg_mensagens
             where conversa_id = conversa and (antes is null or id < antes)
             order by id desc limit 60) m), '[]'::jsonb);
end $$;

create or replace function public.imsg_enviar(conversa uuid, perfil uuid, texto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.imsg_conversas;
  t text := btrim(coalesce(texto, ''));
  m public.imsg_mensagens;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  select * into c from public.imsg_conversas where id = conversa and (a = perfil or b = perfil);
  if not found then raise exception 'Esta conversa não é deste perfil.' using errcode = '42501'; end if;
  if c.bloqueada_por is not null then raise exception 'Não é possível enviar mensagens nesta conversa.' using errcode = '42501'; end if;
  if exists (select 1 from public.imsg_perfis ip join public.personagens pe on pe.id = ip.personagem_id
              where ip.id = perfil and pe.excluido_em is not null) then
    raise exception 'Este personagem foi excluído da conta.' using errcode = '42501';
  end if;
  if t = '' then raise exception 'Escreva alguma coisa antes de enviar.' using errcode = '22023'; end if;
  if char_length(t) > 2000 then raise exception 'A mensagem passou de 2.000 caracteres.' using errcode = '22001'; end if;
  if (select count(*) from public.imsg_mensagens where autor = perfil and criada_em > now() - interval '30 seconds') >= 20 then
    raise exception 'Muitas mensagens seguidas. Espere alguns segundos.' using errcode = '54000';
  end if;
  insert into public.imsg_mensagens (conversa_id, autor, texto) values (conversa, perfil, t) returning * into m;
  update public.imsg_conversas set ultima_em = m.criada_em where id = conversa;
  insert into public.imsg_leituras (conversa_id, perfil_id, lida_ate) values (conversa, perfil, m.id)
  on conflict (conversa_id, perfil_id) do update set lida_ate = greatest(public.imsg_leituras.lida_ate, excluded.lida_ate);
  return jsonb_build_object('id', m.id, 'texto', m.texto, 'apagada', false, 'minha', true, 'em', m.criada_em);
end $$;

-- Apagar uma mensagem própria: some para os dois; o texto fica só para os Donos.
create or replace function public.imsg_apagar(mensagem bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.imsg_mensagens;
begin
  perform public.imsg_exigir_membro();
  select * into m from public.imsg_mensagens where id = mensagem;
  if not found or not exists (select 1 from public.imsg_perfis where id = m.autor and jogador_id = auth.uid()) then
    raise exception 'Só dá para apagar mensagens que você mesmo enviou.' using errcode = '42501';
  end if;
  if m.apagada_em is not null then return; end if;
  insert into public.imsg_apagadas (mensagem_id, texto) values (m.id, m.texto) on conflict do nothing;
  update public.imsg_mensagens set texto = '', apagada_em = now() where id = m.id;
end $$;

create or replace function public.imsg_marcar_lida(conversa uuid, perfil uuid, ate bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.imsg_perfil_meu(perfil);
  if not exists (select 1 from public.imsg_conversas c where c.id = conversa and (c.a = perfil or c.b = perfil)) then
    raise exception 'Esta conversa não é deste perfil.' using errcode = '42501';
  end if;
  insert into public.imsg_leituras (conversa_id, perfil_id, lida_ate) values (conversa, perfil, coalesce(ate, 0))
  on conflict (conversa_id, perfil_id) do update set lida_ate = greatest(public.imsg_leituras.lida_ate, excluded.lida_ate);
end $$;

-- Bloquear: ninguém envia na conversa até quem bloqueou desbloquear.
create or replace function public.imsg_bloquear(conversa uuid, perfil uuid, bloquear boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.imsg_conversas;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  select * into c from public.imsg_conversas where id = conversa and (a = perfil or b = perfil);
  if not found then raise exception 'Esta conversa não é deste perfil.' using errcode = '42501'; end if;
  if bloquear then
    if c.bloqueada_por is null then update public.imsg_conversas set bloqueada_por = perfil where id = conversa; end if;
  else
    if c.bloqueada_por is distinct from perfil then raise exception 'Só quem bloqueou pode desbloquear.' using errcode = '42501'; end if;
    update public.imsg_conversas set bloqueada_por = null where id = conversa;
  end if;
end $$;

-- Total de não lidas da conta (selo no ícone).
create or replace function public.imsg_total_nao_lidas() returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(public.imsg_nao_lidas_de(ip.id)), 0)::int
    from public.imsg_perfis ip where ip.jogador_id = auth.uid();
$$;

/* ---------- Donos: leitura de qualquer conversa (só leitura) ---------- */
create or replace function public.imsg_adm_conversas() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos veem as conversas do iMessage.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.ultima_em desc) from (
      select c.ultima_em, jsonb_build_object(
        'id', c.id, 'ultima_em', c.ultima_em, 'criada_em', c.criada_em, 'bloqueada', c.bloqueada_por is not null,
        'total', (select count(*) from public.imsg_mensagens m where m.conversa_id = c.id),
        'lados', jsonb_build_array(
          (select jsonb_build_object('id', p.id, 'nome', p.nome, 'personagem', pe.nome, 'jogador', pf.discord_usuario)
             from public.imsg_perfis p join public.personagens pe on pe.id = p.personagem_id
             left join public.perfis pf on pf.id = p.jogador_id where p.id = c.a),
          (select jsonb_build_object('id', p.id, 'nome', p.nome, 'personagem', pe.nome, 'jogador', pf.discord_usuario)
             from public.imsg_perfis p join public.personagens pe on pe.id = p.personagem_id
             left join public.perfis pf on pf.id = p.jogador_id where p.id = c.b))) j
      from public.imsg_conversas c) x), '[]'::jsonb);
end $$;

create or replace function public.imsg_adm_mensagens(conversa uuid, antes bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos veem as conversas do iMessage.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'autor', m.autor, 'em', m.criada_em,
                                        'texto', coalesce(ap.texto, m.texto), 'apagada', m.apagada_em is not null) order by m.id)
      from (select * from public.imsg_mensagens
             where conversa_id = conversa and (antes is null or id < antes)
             order by id desc limit 100) m
      left join public.imsg_apagadas ap on ap.mensagem_id = m.id), '[]'::jsonb);
end $$;

-- Tempo real: o site escuta mensagens novas (o Supabase aplica a regra de leitura acima).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'imsg_mensagens') then
    alter publication supabase_realtime add table public.imsg_mensagens;
  end if;
end $$;

/* ---------- permissões ---------- */
revoke all on public.imsg_perfis, public.imsg_conversas, public.imsg_mensagens, public.imsg_apagadas, public.imsg_leituras from anon, authenticated;
grant select on public.imsg_mensagens to authenticated;
revoke execute on function public.imsg_exigir_membro(), public.imsg_perfil_meu(uuid), public.imsg_gerar_chave(),
                           public.imsg_nao_lidas_de(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.imsg_pode_ler(uuid), public.imsg_meus(), public.imsg_criar_perfil(uuid, text, text, text),
                           public.imsg_editar_perfil(uuid, text, text, text), public.imsg_nova_chave(uuid), public.imsg_adicionar(uuid, text),
                           public.imsg_conversas_de(uuid), public.imsg_mensagens_de(uuid, uuid, bigint), public.imsg_enviar(uuid, uuid, text),
                           public.imsg_apagar(bigint), public.imsg_marcar_lida(uuid, uuid, bigint), public.imsg_bloquear(uuid, uuid, boolean),
                           public.imsg_total_nao_lidas(), public.imsg_adm_conversas(), public.imsg_adm_mensagens(uuid, bigint) from public, anon;
grant execute on function public.imsg_pode_ler(uuid), public.imsg_meus(), public.imsg_criar_perfil(uuid, text, text, text),
                          public.imsg_editar_perfil(uuid, text, text, text), public.imsg_nova_chave(uuid), public.imsg_adicionar(uuid, text),
                          public.imsg_conversas_de(uuid), public.imsg_mensagens_de(uuid, uuid, bigint), public.imsg_enviar(uuid, uuid, text),
                          public.imsg_apagar(bigint), public.imsg_marcar_lida(uuid, uuid, bigint), public.imsg_bloquear(uuid, uuid, boolean),
                          public.imsg_total_nao_lidas(), public.imsg_adm_conversas(), public.imsg_adm_mensagens(uuid, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 9.1 iMessage: foto de perfil, entregue/visualizada e leitura em tempo real
--    - Foto: bucket público "imsg-fotos" (foto de personagem, on-game), pasta por
--      conta (<id da conta>/<id do perfil>-<data>.webp), até 300 KB, 30 por conta.
--    - Entregue: o app do destinatário recebeu a mensagem; visualizada: abriu a conversa.
--    - imsg_leituras entra no tempo real para o remetente ver "visualizada" na hora.
-- ---------------------------------------------------------------------
alter table public.imsg_perfis add column if not exists foto text
  check (foto is null or foto ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}-[0-9]{10,16}\.(webp|jpg|png)$');
alter table public.imsg_leituras add column if not exists entregue_ate bigint not null default 0;
alter table public.imsg_leituras add column if not exists lida_em timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imsg-fotos', 'imsg-fotos', true, 307200, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.imsg_cota_fotos_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 30 from storage.objects o
   where o.bucket_id = 'imsg-fotos' and (storage.foldername(o.name))[1] = auth.uid()::text;
$$;

drop policy if exists "imsg-fotos: ver as suas" on storage.objects;
create policy "imsg-fotos: ver as suas" on storage.objects for select to authenticated
  using (bucket_id = 'imsg-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "imsg-fotos: enviar" on storage.objects;
create policy "imsg-fotos: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'imsg-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.eh_membro()) and (select public.imsg_cota_fotos_ok()));
drop policy if exists "imsg-fotos: apagar" on storage.objects;
create policy "imsg-fotos: apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'imsg-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Troca a foto do perfil (caminho já enviado ao bucket) ou tira (null). Devolve a antiga para o site apagar.
create or replace function public.imsg_definir_foto(perfil uuid, caminho text) returns text
language plpgsql security definer set search_path = '' as $$
declare antiga text;
begin
  perform public.imsg_exigir_membro();
  select foto into antiga from public.imsg_perfil_meu(perfil);
  if caminho is not null and caminho not like auth.uid()::text || '/' || perfil::text || '-%' then
    raise exception 'Foto em lugar inválido.' using errcode = '22023';
  end if;
  update public.imsg_perfis set foto = caminho, atualizado_em = now() where id = perfil;
  return antiga;
end $$;

create or replace function public.imsg_meus() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  return jsonb_build_object(
    'perfis', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ip.id, 'personagem_id', ip.personagem_id, 'personagem', pe.nome,
               'nome', ip.nome, 'recado', ip.recado, 'cor', ip.cor, 'chave', ip.chave, 'foto', ip.foto,
               'ativo', pe.excluido_em is null, 'nao_lidas', public.imsg_nao_lidas_de(ip.id))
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
        'ultima', (select jsonb_build_object('id', m.id, 'texto', m.texto, 'apagada', m.apagada_em is not null, 'minha', m.autor = perfil, 'em', m.criada_em)
                     from public.imsg_mensagens m where m.conversa_id = c.id order by m.id desc limit 1),
        'nao_lidas', public.imsg_nao_lidas_de(perfil, c.id)) j
      from public.imsg_conversas c
      join public.imsg_perfis o on o.id = case when c.a = perfil then c.b else c.a end
      left join public.imsg_leituras lo on lo.conversa_id = c.id and lo.perfil_id = o.id
      where c.a = perfil or c.b = perfil) x), '[]'::jsonb);
end $$;

-- Até onde o outro lado recebeu e leu (para os vistos da conversa aberta).
create or replace function public.imsg_leitura_do_outro(conversa uuid, perfil uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.imsg_conversas;
begin
  perform public.imsg_perfil_meu(perfil);
  select * into c from public.imsg_conversas where id = conversa and (a = perfil or b = perfil);
  if not found then raise exception 'Esta conversa não é deste perfil.' using errcode = '42501'; end if;
  return coalesce((select jsonb_build_object('lida_ate', l.lida_ate, 'lida_em', l.lida_em, 'entregue_ate', l.entregue_ate)
                     from public.imsg_leituras l
                    where l.conversa_id = conversa and l.perfil_id = case when c.a = perfil then c.b else c.a end),
                  jsonb_build_object('lida_ate', 0, 'lida_em', null, 'entregue_ate', 0));
end $$;

create or replace function public.imsg_marcar_lida(conversa uuid, perfil uuid, ate bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.imsg_perfil_meu(perfil);
  if not exists (select 1 from public.imsg_conversas c where c.id = conversa and (c.a = perfil or c.b = perfil)) then
    raise exception 'Esta conversa não é deste perfil.' using errcode = '42501';
  end if;
  insert into public.imsg_leituras (conversa_id, perfil_id, lida_ate, entregue_ate, lida_em)
  values (conversa, perfil, coalesce(ate, 0), coalesce(ate, 0), now())
  on conflict (conversa_id, perfil_id) do update
     set lida_ate = greatest(public.imsg_leituras.lida_ate, excluded.lida_ate),
         entregue_ate = greatest(public.imsg_leituras.entregue_ate, excluded.lida_ate),
         lida_em = case when excluded.lida_ate > public.imsg_leituras.lida_ate then now() else public.imsg_leituras.lida_em end
   where excluded.lida_ate > public.imsg_leituras.lida_ate or excluded.lida_ate > public.imsg_leituras.entregue_ate;
end $$;

-- O app recebeu as mensagens: marca "entregue" em todas as conversas dos perfis da conta.
create or replace function public.imsg_marcar_entregue() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.imsg_leituras (conversa_id, perfil_id, entregue_ate)
  select c.id, ip.id, mx.ultimo
    from public.imsg_perfis ip
    join public.imsg_conversas c on c.a = ip.id or c.b = ip.id
    cross join lateral (select max(m.id) ultimo from public.imsg_mensagens m where m.conversa_id = c.id and m.autor <> ip.id) mx
   where ip.jogador_id = auth.uid() and mx.ultimo is not null and c.bloqueada_por is distinct from ip.id
  on conflict (conversa_id, perfil_id) do update set entregue_ate = excluded.entregue_ate
   where public.imsg_leituras.entregue_ate < excluded.entregue_ate;
end $$;

create or replace function public.imsg_adm_conversas() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos veem as conversas do iMessage.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.ultima_em desc) from (
      select c.ultima_em, jsonb_build_object(
        'id', c.id, 'ultima_em', c.ultima_em, 'criada_em', c.criada_em, 'bloqueada', c.bloqueada_por is not null,
        'total', (select count(*) from public.imsg_mensagens m where m.conversa_id = c.id),
        'lados', jsonb_build_array(
          (select jsonb_build_object('id', p.id, 'nome', p.nome, 'cor', p.cor, 'foto', p.foto, 'personagem', pe.nome, 'jogador', pf.discord_usuario)
             from public.imsg_perfis p join public.personagens pe on pe.id = p.personagem_id
             left join public.perfis pf on pf.id = p.jogador_id where p.id = c.a),
          (select jsonb_build_object('id', p.id, 'nome', p.nome, 'cor', p.cor, 'foto', p.foto, 'personagem', pe.nome, 'jogador', pf.discord_usuario)
             from public.imsg_perfis p join public.personagens pe on pe.id = p.personagem_id
             left join public.perfis pf on pf.id = p.jogador_id where p.id = c.b))) j
      from public.imsg_conversas c) x), '[]'::jsonb);
end $$;

-- Leitura direta de imsg_leituras (só para o tempo real dos vistos): participantes e Donos.
drop policy if exists "imsg leituras: participantes e Donos" on public.imsg_leituras;
create policy "imsg leituras: participantes e Donos" on public.imsg_leituras
  for select to authenticated using ((select public.imsg_pode_ler(conversa_id)));
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'imsg_leituras') then
    alter publication supabase_realtime add table public.imsg_leituras;
  end if;
end $$;

grant select on public.imsg_leituras to authenticated;
revoke execute on function public.imsg_cota_fotos_ok(), public.imsg_definir_foto(uuid, text), public.imsg_leitura_do_outro(uuid, uuid),
                           public.imsg_marcar_entregue() from public, anon;
grant execute on function public.imsg_cota_fotos_ok(), public.imsg_definir_foto(uuid, text), public.imsg_leitura_do_outro(uuid, uuid),
                          public.imsg_marcar_entregue() to authenticated;

-- ---------------------------------------------------------------------
-- 9.2 iMessage: grupos (como um grupo de WhatsApp)
--    - Quem cria é o admin (nome, foto, remover). Qualquer participante adiciona
--      os PRÓPRIOS contatos. Dentro do grupo, dá para adicionar outro participante
--      aos contatos sem a chave (imsg_adicionar_do_grupo).
--    - Quem entra vê as mensagens a partir da entrada; quem sai lê até a saída.
--    - Leem: os participantes e os Donos. Staff/admin não.
--    - Até 30 participantes. Avisos ("X adicionou Y") são mensagens do tipo 'sistema'.
-- ---------------------------------------------------------------------
create table if not exists public.imsg_grupos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  foto text check (foto is null or foto ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}-[0-9]{10,16}\.(webp|jpg|png)$'),
  criado_por uuid references public.imsg_perfis(id) on delete set null,
  admin uuid references public.imsg_perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  ultima_em timestamptz not null default now()
);

create table if not exists public.imsg_grupo_membros (
  grupo_id uuid not null references public.imsg_grupos(id) on delete cascade,
  perfil_id uuid not null references public.imsg_perfis(id) on delete cascade,
  adicionado_por uuid references public.imsg_perfis(id) on delete set null,
  entrou_em timestamptz not null default now(),
  saiu_em timestamptz,
  lida_ate bigint not null default 0,
  entregue_ate bigint not null default 0,
  lida_em timestamptz,
  primary key (grupo_id, perfil_id)
);
create index if not exists imsg_grupo_membros_perfil on public.imsg_grupo_membros (perfil_id);

create table if not exists public.imsg_grupo_mensagens (
  id bigint generated always as identity primary key,
  grupo_id uuid not null references public.imsg_grupos(id) on delete cascade,
  autor uuid references public.imsg_perfis(id) on delete set null,
  tipo text not null default 'texto' check (tipo in ('texto', 'sistema')),
  texto text not null check (char_length(texto) <= 2000),
  criada_em timestamptz not null default now(),
  apagada_em timestamptz,
  check (apagada_em is not null or char_length(btrim(texto)) >= 1)
);
create index if not exists imsg_grupo_mensagens_grupo on public.imsg_grupo_mensagens (grupo_id, id desc);
create index if not exists imsg_grupo_mensagens_autor on public.imsg_grupo_mensagens (autor, criada_em desc);

create table if not exists public.imsg_grupo_apagadas (
  mensagem_id bigint primary key references public.imsg_grupo_mensagens(id) on delete cascade,
  texto text not null,
  apagada_em timestamptz not null default now()
);

alter table public.imsg_grupos enable row level security;
alter table public.imsg_grupo_membros enable row level security;
alter table public.imsg_grupo_mensagens enable row level security;
alter table public.imsg_grupo_apagadas enable row level security;

/* ---------- utilidades internas ---------- */
create or replace function public.imsg_sao_contatos(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.imsg_conversas where a = least(x, y) and b = greatest(x, y));
$$;

create or replace function public.imsg_membro_ativo(grupo uuid, perfil uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.imsg_grupo_membros where grupo_id = grupo and perfil_id = perfil and saiu_em is null);
$$;

-- Tempo real e leitura direta: Dono, ou um perfil da conta que estava no grupo quando a mensagem saiu.
create or replace function public.imsg_grupo_pode_ler(grupo uuid, quando timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.eh_dono() or exists (
    select 1 from public.imsg_grupo_membros gm join public.imsg_perfis p on p.id = gm.perfil_id
     where gm.grupo_id = grupo and p.jogador_id = auth.uid()
       and quando >= gm.entrou_em and (gm.saiu_em is null or quando <= gm.saiu_em));
$$;

create or replace function public.imsg_grupo_sou_membro(grupo uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.eh_dono() or exists (
    select 1 from public.imsg_grupo_membros gm join public.imsg_perfis p on p.id = gm.perfil_id
     where gm.grupo_id = grupo and p.jogador_id = auth.uid() and gm.saiu_em is null);
$$;

drop policy if exists "imsg grupo: participantes e Donos" on public.imsg_grupo_mensagens;
create policy "imsg grupo: participantes e Donos" on public.imsg_grupo_mensagens
  for select to authenticated using ((select public.imsg_grupo_pode_ler(grupo_id, criada_em)));
drop policy if exists "imsg grupo membros: participantes e Donos" on public.imsg_grupo_membros;
create policy "imsg grupo membros: participantes e Donos" on public.imsg_grupo_membros
  for select to authenticated using ((select public.imsg_grupo_sou_membro(grupo_id)));

create or replace function public.imsg_grupo_aviso(grupo uuid, txt text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.imsg_grupo_mensagens (grupo_id, autor, tipo, texto) values (grupo, null, 'sistema', left(txt, 2000));
  update public.imsg_grupos set ultima_em = now() where id = grupo;
end $$;

create or replace function public.imsg_grupo_nao_lidas(grupo uuid, perfil uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int
    from public.imsg_grupo_membros gm
    join public.imsg_grupo_mensagens m on m.grupo_id = gm.grupo_id
   where gm.grupo_id = grupo and gm.perfil_id = perfil and gm.saiu_em is null
     and m.tipo = 'texto' and m.apagada_em is null and m.autor is distinct from perfil
     and m.criada_em >= gm.entrou_em and m.id > gm.lida_ate;
$$;

create or replace function public.imsg_nao_lidas_grupos_de(perfil uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(public.imsg_grupo_nao_lidas(gm.grupo_id, perfil)), 0)::int
    from public.imsg_grupo_membros gm where gm.perfil_id = perfil and gm.saiu_em is null;
$$;

-- Confere o participante (perfil da conta, ainda no grupo) e devolve o grupo.
create or replace function public.imsg_grupo_meu(grupo uuid, perfil uuid) returns public.imsg_grupos
language plpgsql stable security definer set search_path = '' as $$
declare g public.imsg_grupos;
begin
  perform public.imsg_perfil_meu(perfil);
  select * into g from public.imsg_grupos where id = grupo;
  if not found or not public.imsg_membro_ativo(grupo, perfil) then
    raise exception 'Este perfil não está neste grupo.' using errcode = '42501';
  end if;
  return g;
end $$;

-- Adiciona uma lista de contatos de "perfil" ao grupo (usado ao criar e ao adicionar).
create or replace function public.imsg_grupo_incluir(grupo uuid, perfil uuid, novos uuid[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  m uuid;
  o public.imsg_perfis;
  nomes text[] := '{}';
begin
  for m in select distinct x from unnest(coalesce(novos, '{}'::uuid[])) x loop
    if m = perfil or public.imsg_membro_ativo(grupo, m) then continue; end if;
    select * into o from public.imsg_perfis where id = m;
    if not found then raise exception 'Contato não encontrado.' using errcode = 'P0002'; end if;
    if not public.imsg_sao_contatos(perfil, m) then
      raise exception 'Só dá para adicionar quem está nas suas conversas (%).', o.nome using errcode = '42501';
    end if;
    if exists (select 1 from public.imsg_conversas where a = least(perfil, m) and b = greatest(perfil, m) and bloqueada_por is not null) then
      raise exception 'A conversa com % está bloqueada.', o.nome using errcode = '42501';
    end if;
    if (select count(*) from public.imsg_grupo_membros where grupo_id = grupo and saiu_em is null) >= 30 then
      raise exception 'Um grupo tem no máximo 30 participantes.' using errcode = '54000';
    end if;
    insert into public.imsg_grupo_membros (grupo_id, perfil_id, adicionado_por, entrou_em)
    values (grupo, m, perfil, now())
    on conflict (grupo_id, perfil_id) do update
       set saiu_em = null, entrou_em = now(), adicionado_por = excluded.adicionado_por;
    nomes := nomes || o.nome;
  end loop;
  return nomes;
end $$;

/* ---------- criar, adicionar, remover, sair, editar ---------- */
create or replace function public.imsg_criar_grupo(perfil uuid, nome text, membros uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  eu public.imsg_perfis;
  g uuid;
  nomes text[];
begin
  perform public.imsg_exigir_membro();
  eu := public.imsg_perfil_meu(perfil);
  if btrim(coalesce(nome, '')) = '' then raise exception 'Dê um nome ao grupo.' using errcode = '22023'; end if;
  if char_length(btrim(nome)) > 60 then raise exception 'O nome do grupo tem no máximo 60 caracteres.' using errcode = '22001'; end if;
  if coalesce(array_length(array_remove(membros, perfil), 1), 0) = 0 then
    raise exception 'Escolha pelo menos um contato para o grupo.' using errcode = '22023';
  end if;
  if (select count(*) from public.imsg_grupos where criado_por = perfil and criado_em > now() - interval '1 day') >= 20 then
    raise exception 'Muitos grupos criados hoje. Tente amanhã.' using errcode = '54000';
  end if;
  insert into public.imsg_grupos (nome, criado_por, admin) values (btrim(nome), perfil, perfil) returning id into g;
  insert into public.imsg_grupo_membros (grupo_id, perfil_id, adicionado_por) values (g, perfil, perfil);
  perform public.imsg_grupo_aviso(g, eu.nome || ' criou o grupo "' || btrim(nome) || '"');
  nomes := public.imsg_grupo_incluir(g, perfil, membros);
  if coalesce(array_length(nomes, 1), 0) > 0 then
    perform public.imsg_grupo_aviso(g, eu.nome || ' adicionou ' || array_to_string(nomes, ', '));
  end if;
  return g;
end $$;

create or replace function public.imsg_grupo_adicionar(grupo uuid, perfil uuid, novos uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  nomes text[];
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_grupo_meu(grupo, perfil);
  nomes := public.imsg_grupo_incluir(grupo, perfil, novos);
  if coalesce(array_length(nomes, 1), 0) > 0 then
    perform public.imsg_grupo_aviso(grupo, (select nome from public.imsg_perfis where id = perfil) || ' adicionou ' || array_to_string(nomes, ', '));
  end if;
end $$;

create or replace function public.imsg_grupo_remover(grupo uuid, perfil uuid, alvo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.imsg_grupos;
begin
  perform public.imsg_exigir_membro();
  g := public.imsg_grupo_meu(grupo, perfil);
  if g.admin is distinct from perfil then raise exception 'Só quem administra o grupo remove participantes.' using errcode = '42501'; end if;
  if alvo = perfil then raise exception 'Para sair, use "Sair do grupo".' using errcode = '22023'; end if;
  if not public.imsg_membro_ativo(grupo, alvo) then raise exception 'Essa pessoa não está no grupo.' using errcode = 'P0002'; end if;
  perform public.imsg_grupo_aviso(grupo, (select nome from public.imsg_perfis where id = perfil) || ' removeu ' || (select nome from public.imsg_perfis where id = alvo));
  update public.imsg_grupo_membros set saiu_em = now() where grupo_id = grupo and perfil_id = alvo;
end $$;

-- Sair: se quem sai é o admin, o participante mais antigo vira admin.
create or replace function public.imsg_grupo_sair(grupo uuid, perfil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.imsg_grupos;
  novo uuid;
begin
  g := public.imsg_grupo_meu(grupo, perfil);
  perform public.imsg_grupo_aviso(grupo, (select nome from public.imsg_perfis where id = perfil) || ' saiu do grupo');
  update public.imsg_grupo_membros set saiu_em = now() where grupo_id = grupo and perfil_id = perfil;
  if g.admin is not distinct from perfil or g.admin is null then
    select perfil_id into novo from public.imsg_grupo_membros
     where grupo_id = grupo and saiu_em is null order by entrou_em, perfil_id limit 1;
    update public.imsg_grupos set admin = novo where id = grupo;
    if novo is not null then
      perform public.imsg_grupo_aviso(grupo, (select nome from public.imsg_perfis where id = novo) || ' agora administra o grupo');
    end if;
  end if;
end $$;

create or replace function public.imsg_grupo_renomear(grupo uuid, perfil uuid, nome text) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.imsg_grupos;
begin
  perform public.imsg_exigir_membro();
  g := public.imsg_grupo_meu(grupo, perfil);
  if g.admin is distinct from perfil then raise exception 'Só quem administra o grupo muda o nome.' using errcode = '42501'; end if;
  if btrim(coalesce(nome, '')) = '' then raise exception 'Dê um nome ao grupo.' using errcode = '22023'; end if;
  if char_length(btrim(nome)) > 60 then raise exception 'O nome do grupo tem no máximo 60 caracteres.' using errcode = '22001'; end if;
  if btrim(nome) = g.nome then return; end if;
  update public.imsg_grupos set nome = btrim(imsg_grupo_renomear.nome) where id = grupo;
  perform public.imsg_grupo_aviso(grupo, (select p.nome from public.imsg_perfis p where p.id = perfil) || ' mudou o nome do grupo para "' || btrim(imsg_grupo_renomear.nome) || '"');
end $$;

-- Foto do grupo: o admin envia para a própria pasta (<conta>/<grupo>-<data>.webp). Devolve a antiga.
create or replace function public.imsg_grupo_definir_foto(grupo uuid, perfil uuid, caminho text) returns text
language plpgsql security definer set search_path = '' as $$
declare g public.imsg_grupos;
begin
  perform public.imsg_exigir_membro();
  g := public.imsg_grupo_meu(grupo, perfil);
  if g.admin is distinct from perfil then raise exception 'Só quem administra o grupo muda a foto.' using errcode = '42501'; end if;
  if caminho is not null and caminho not like auth.uid()::text || '/' || grupo::text || '-%' then
    raise exception 'Foto em lugar inválido.' using errcode = '22023';
  end if;
  update public.imsg_grupos set foto = caminho where id = grupo;
  perform public.imsg_grupo_aviso(grupo, (select nome from public.imsg_perfis where id = perfil) || case when caminho is null then ' removeu a foto do grupo' else ' mudou a foto do grupo' end);
  return g.foto;
end $$;

/* ---------- leitura ---------- */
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
                                             'minha', m.autor is not distinct from perfil, 'autor_nome', ap.nome, 'em', m.criada_em)
                     from public.imsg_grupo_mensagens m left join public.imsg_perfis ap on ap.id = m.autor
                    where m.grupo_id = g.id and m.criada_em >= gm.entrou_em and (gm.saiu_em is null or m.criada_em <= gm.saiu_em)
                    order by m.id desc limit 1),
        'nao_lidas', public.imsg_grupo_nao_lidas(g.id, perfil)) j
      from public.imsg_grupos g
      join public.imsg_grupo_membros gm on gm.grupo_id = g.id and gm.perfil_id = perfil) x), '[]'::jsonb);
end $$;

-- Dados do grupo: participantes (com "é seu contato" e até onde cada um leu).
create or replace function public.imsg_grupo_detalhes(grupo uuid, perfil uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.imsg_grupos;
begin
  perform public.imsg_perfil_meu(perfil);
  select * into g from public.imsg_grupos where id = grupo;
  if not found or not exists (select 1 from public.imsg_grupo_membros where grupo_id = grupo and perfil_id = perfil) then
    raise exception 'Este perfil não está neste grupo.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'id', g.id, 'nome', g.nome, 'foto', g.foto, 'criado_em', g.criado_em,
    'sou_admin', g.admin is not distinct from perfil, 'ativo', public.imsg_membro_ativo(grupo, perfil),
    'membros', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'nome', p.nome, 'cor', p.cor, 'foto', p.foto, 'recado', p.recado,
               'admin', g.admin is not distinct from p.id, 'eu', p.id = perfil,
               'contato', p.id <> perfil and public.imsg_sao_contatos(perfil, p.id),
               'lida_ate', gm.lida_ate, 'entregue_ate', gm.entregue_ate, 'lida_em', gm.lida_em)
             order by (g.admin is not distinct from p.id) desc, (p.id = perfil) desc, p.nome)
        from public.imsg_grupo_membros gm join public.imsg_perfis p on p.id = gm.perfil_id
       where gm.grupo_id = grupo and gm.saiu_em is null), '[]'::jsonb));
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
                                        'autor_nome', ap.nome, 'autor_cor', ap.cor, 'autor_foto', ap.foto, 'em', m.criada_em) order by m.id)
      from (select * from public.imsg_grupo_mensagens x
             where x.grupo_id = grupo and x.criada_em >= gm.entrou_em and (gm.saiu_em is null or x.criada_em <= gm.saiu_em)
               and (antes is null or x.id < antes)
             order by x.id desc limit 60) m
      left join public.imsg_perfis ap on ap.id = m.autor), '[]'::jsonb);
end $$;

create or replace function public.imsg_grupo_enviar(grupo uuid, perfil uuid, texto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t text := btrim(coalesce(texto, ''));
  m public.imsg_grupo_mensagens;
  eu public.imsg_perfis;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_grupo_meu(grupo, perfil);
  select * into eu from public.imsg_perfis where id = perfil;
  if exists (select 1 from public.personagens pe where pe.id = eu.personagem_id and pe.excluido_em is not null) then
    raise exception 'Este personagem foi excluído da conta.' using errcode = '42501';
  end if;
  if t = '' then raise exception 'Escreva alguma coisa antes de enviar.' using errcode = '22023'; end if;
  if char_length(t) > 2000 then raise exception 'A mensagem passou de 2.000 caracteres.' using errcode = '22001'; end if;
  if (select count(*) from public.imsg_grupo_mensagens where autor = perfil and criada_em > now() - interval '30 seconds') >= 20 then
    raise exception 'Muitas mensagens seguidas. Espere alguns segundos.' using errcode = '54000';
  end if;
  insert into public.imsg_grupo_mensagens (grupo_id, autor, tipo, texto) values (grupo, perfil, 'texto', t) returning * into m;
  update public.imsg_grupos set ultima_em = m.criada_em where id = grupo;
  update public.imsg_grupo_membros set lida_ate = greatest(lida_ate, m.id), entregue_ate = greatest(entregue_ate, m.id)
   where grupo_id = grupo and perfil_id = perfil;
  return jsonb_build_object('id', m.id, 'tipo', 'texto', 'texto', m.texto, 'apagada', false, 'minha', true, 'autor', perfil,
                            'autor_nome', eu.nome, 'autor_cor', eu.cor, 'autor_foto', eu.foto, 'em', m.criada_em);
end $$;

create or replace function public.imsg_grupo_apagar(mensagem bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.imsg_grupo_mensagens;
begin
  perform public.imsg_exigir_membro();
  select * into m from public.imsg_grupo_mensagens where id = mensagem;
  if not found or m.tipo <> 'texto' or not exists (select 1 from public.imsg_perfis where id = m.autor and jogador_id = auth.uid()) then
    raise exception 'Só dá para apagar mensagens que você mesmo enviou.' using errcode = '42501';
  end if;
  if m.apagada_em is not null then return; end if;
  insert into public.imsg_grupo_apagadas (mensagem_id, texto) values (m.id, m.texto) on conflict do nothing;
  update public.imsg_grupo_mensagens set texto = '', apagada_em = now() where id = m.id;
end $$;

create or replace function public.imsg_grupo_marcar_lida(grupo uuid, perfil uuid, ate bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.imsg_grupo_meu(grupo, perfil);
  update public.imsg_grupo_membros
     set lida_ate = greatest(lida_ate, coalesce(ate, 0)),
         entregue_ate = greatest(entregue_ate, coalesce(ate, 0)),
         lida_em = case when coalesce(ate, 0) > lida_ate then now() else lida_em end
   where grupo_id = grupo and perfil_id = perfil and coalesce(ate, 0) > lida_ate;
end $$;

-- Dentro do grupo: adiciona outro participante às suas conversas, sem a chave.
create or replace function public.imsg_adicionar_do_grupo(perfil uuid, outro uuid, grupo uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_grupo_meu(grupo, perfil);
  if outro = perfil then raise exception 'Esse é o seu próprio perfil.' using errcode = '22023'; end if;
  if not public.imsg_membro_ativo(grupo, outro) then raise exception 'Essa pessoa não está mais no grupo.' using errcode = 'P0002'; end if;
  insert into public.imsg_conversas (a, b) values (least(perfil, outro), greatest(perfil, outro)) on conflict (a, b) do nothing;
  select id into cid from public.imsg_conversas where a = least(perfil, outro) and b = greatest(perfil, outro);
  return jsonb_build_object('conversa', cid, 'nome', (select nome from public.imsg_perfis where id = outro));
end $$;

/* ---------- não lidas e entregue (incluem grupos) ---------- */
create or replace function public.imsg_meus() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  return jsonb_build_object(
    'perfis', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ip.id, 'personagem_id', ip.personagem_id, 'personagem', pe.nome,
               'nome', ip.nome, 'recado', ip.recado, 'cor', ip.cor, 'chave', ip.chave, 'foto', ip.foto,
               'ativo', pe.excluido_em is null,
               'nao_lidas', public.imsg_nao_lidas_de(ip.id) + public.imsg_nao_lidas_grupos_de(ip.id))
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

create or replace function public.imsg_total_nao_lidas() returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(public.imsg_nao_lidas_de(ip.id) + public.imsg_nao_lidas_grupos_de(ip.id)), 0)::int
    from public.imsg_perfis ip where ip.jogador_id = auth.uid();
$$;

create or replace function public.imsg_marcar_entregue() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.imsg_leituras (conversa_id, perfil_id, entregue_ate)
  select c.id, ip.id, mx.ultimo
    from public.imsg_perfis ip
    join public.imsg_conversas c on c.a = ip.id or c.b = ip.id
    cross join lateral (select max(m.id) ultimo from public.imsg_mensagens m where m.conversa_id = c.id and m.autor <> ip.id) mx
   where ip.jogador_id = auth.uid() and mx.ultimo is not null and c.bloqueada_por is distinct from ip.id
  on conflict (conversa_id, perfil_id) do update set entregue_ate = excluded.entregue_ate
   where public.imsg_leituras.entregue_ate < excluded.entregue_ate;
  update public.imsg_grupo_membros gm
     set entregue_ate = sub.ultimo
    from (select g2.grupo_id, g2.perfil_id,
                 (select max(m.id) from public.imsg_grupo_mensagens m
                   where m.grupo_id = g2.grupo_id and m.autor is distinct from g2.perfil_id and m.criada_em >= g2.entrou_em) ultimo
            from public.imsg_grupo_membros g2
            join public.imsg_perfis ip on ip.id = g2.perfil_id
           where ip.jogador_id = auth.uid() and g2.saiu_em is null) sub
   where gm.grupo_id = sub.grupo_id and gm.perfil_id = sub.perfil_id
     and sub.ultimo is not null and gm.entregue_ate < sub.ultimo;
end $$;

/* ---------- Donos: grupos (só leitura) ---------- */
create or replace function public.imsg_adm_grupos() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos veem as conversas do iMessage.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.ultima_em desc) from (
      select g.ultima_em, jsonb_build_object(
        'id', g.id, 'nome', g.nome, 'foto', g.foto, 'ultima_em', g.ultima_em, 'criado_em', g.criado_em, 'grupo', true,
        'total', (select count(*) from public.imsg_grupo_mensagens m where m.grupo_id = g.id and m.tipo = 'texto'),
        'membros', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'personagem', pe.nome, 'jogador', pf.discord_usuario,
                                                                 'admin', g.admin is not distinct from p.id) order by p.nome)
                               from public.imsg_grupo_membros gm join public.imsg_perfis p on p.id = gm.perfil_id
                               join public.personagens pe on pe.id = p.personagem_id
                               left join public.perfis pf on pf.id = p.jogador_id
                              where gm.grupo_id = g.id and gm.saiu_em is null), '[]'::jsonb)) j
      from public.imsg_grupos g) x), '[]'::jsonb);
end $$;

create or replace function public.imsg_adm_grupo_mensagens(grupo uuid, antes bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos veem as conversas do iMessage.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'autor', m.autor, 'autor_nome', ap.nome, 'em', m.criada_em,
                                        'texto', coalesce(apg.texto, m.texto), 'apagada', m.apagada_em is not null) order by m.id)
      from (select * from public.imsg_grupo_mensagens x where x.grupo_id = grupo and (antes is null or x.id < antes)
             order by x.id desc limit 100) m
      left join public.imsg_perfis ap on ap.id = m.autor
      left join public.imsg_grupo_apagadas apg on apg.mensagem_id = m.id), '[]'::jsonb);
end $$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'imsg_grupo_mensagens') then
      alter publication supabase_realtime add table public.imsg_grupo_mensagens;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'imsg_grupo_membros') then
      alter publication supabase_realtime add table public.imsg_grupo_membros;
    end if;
  end if;
end $$;

/* ---------- permissões ---------- */
revoke all on public.imsg_grupos, public.imsg_grupo_membros, public.imsg_grupo_mensagens, public.imsg_grupo_apagadas from anon, authenticated;
grant select on public.imsg_grupo_mensagens, public.imsg_grupo_membros to authenticated;
revoke execute on function public.imsg_sao_contatos(uuid, uuid), public.imsg_membro_ativo(uuid, uuid), public.imsg_grupo_aviso(uuid, text),
                           public.imsg_grupo_nao_lidas(uuid, uuid), public.imsg_nao_lidas_grupos_de(uuid), public.imsg_grupo_meu(uuid, uuid),
                           public.imsg_grupo_incluir(uuid, uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.imsg_grupo_pode_ler(uuid, timestamptz), public.imsg_grupo_sou_membro(uuid),
                           public.imsg_criar_grupo(uuid, text, uuid[]), public.imsg_grupo_adicionar(uuid, uuid, uuid[]),
                           public.imsg_grupo_remover(uuid, uuid, uuid), public.imsg_grupo_sair(uuid, uuid), public.imsg_grupo_renomear(uuid, uuid, text),
                           public.imsg_grupo_definir_foto(uuid, uuid, text), public.imsg_grupos_de(uuid), public.imsg_grupo_detalhes(uuid, uuid),
                           public.imsg_grupo_mensagens_de(uuid, uuid, bigint), public.imsg_grupo_enviar(uuid, uuid, text), public.imsg_grupo_apagar(bigint),
                           public.imsg_grupo_marcar_lida(uuid, uuid, bigint), public.imsg_adicionar_do_grupo(uuid, uuid, uuid),
                           public.imsg_adm_grupos(), public.imsg_adm_grupo_mensagens(uuid, bigint) from public, anon;
grant execute on function public.imsg_grupo_pode_ler(uuid, timestamptz), public.imsg_grupo_sou_membro(uuid),
                          public.imsg_criar_grupo(uuid, text, uuid[]), public.imsg_grupo_adicionar(uuid, uuid, uuid[]),
                          public.imsg_grupo_remover(uuid, uuid, uuid), public.imsg_grupo_sair(uuid, uuid), public.imsg_grupo_renomear(uuid, uuid, text),
                          public.imsg_grupo_definir_foto(uuid, uuid, text), public.imsg_grupos_de(uuid), public.imsg_grupo_detalhes(uuid, uuid),
                          public.imsg_grupo_mensagens_de(uuid, uuid, bigint), public.imsg_grupo_enviar(uuid, uuid, text), public.imsg_grupo_apagar(bigint),
                          public.imsg_grupo_marcar_lida(uuid, uuid, bigint), public.imsg_adicionar_do_grupo(uuid, uuid, uuid),
                          public.imsg_adm_grupos(), public.imsg_adm_grupo_mensagens(uuid, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 10. Cargo de Mestre (substitui o antigo cargo "Staff"/admin)
--    - Papéis: 'mestre' e 'dono'. Só os Donos dão ou tiram cargos (Praetorium).
--    - Mestre: vê os personagens e as fichas de todos (só leitura) e os @ dos
--      jogadores. Não lança fama, não edita personagens, não lê conversas.
--    - O que era da Staff (fama sem link, editar/excluir personagens, auditoria,
--      marcar membro) passa a ser só dos Donos: eh_admin() agora é "é dono".
-- ---------------------------------------------------------------------
update public.papeis set papel = 'mestre' where papel = 'admin';
alter table public.papeis drop constraint if exists papeis_papel_check;
alter table public.papeis add constraint papeis_papel_check check (papel in ('mestre', 'dono'));

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.papeis where usuario_id = auth.uid() and papel = 'dono');
$$;

create or replace function public.eh_mestre() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.papeis where usuario_id = auth.uid() and papel in ('mestre', 'dono'));
$$;

-- Mestres leem personagens (com a ficha), os perfis (para o @) e as imagens das fichas.
drop policy if exists "personagens: ver os seus" on public.personagens;
create policy "personagens: ver os seus" on public.personagens
  for select using (jogador_id = (select auth.uid()) or (select public.eh_mestre()));
drop policy if exists "perfis: o próprio e a Staff" on public.perfis;
drop policy if exists "perfis: o próprio, mestres e Donos" on public.perfis;
create policy "perfis: o próprio, mestres e Donos" on public.perfis
  for select using (id = (select auth.uid()) or (select public.eh_mestre()));
drop policy if exists "fichas: ver imagens" on storage.objects;
create policy "fichas: ver imagens" on storage.objects for select to authenticated
  using (bucket_id = 'fichas' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.eh_mestre())));

create or replace function public.definir_papel(alvo uuid, novo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos mudam cargos.' using errcode = '42501'; end if;
  if novo is not null and novo not in ('mestre', 'dono') then raise exception 'Cargo inválido.'; end if;
  if alvo = auth.uid() and novo is distinct from 'dono'
     and (select count(*) from public.papeis where papel = 'dono') <= 1 then
    raise exception 'Você é o único dono: promova outra pessoa antes.';
  end if;
  if novo is null then
    delete from public.papeis where usuario_id = alvo;
  else
    insert into public.papeis (usuario_id, papel, concedido_por) values (alvo, novo, auth.uid())
    on conflict (usuario_id) do update set papel = excluded.papel, concedido_por = excluded.concedido_por, concedido_em = now();
  end if;
end $$;

revoke execute on function public.eh_mestre() from public, anon;
grant execute on function public.eh_mestre() to authenticated;

-- =====================================================================
-- Depois do seu primeiro login no site, rode SÓ a linha abaixo (trocando
-- SEU_ID_DISCORD pelo ID numérico da sua conta Discord verificada) para virar o dono:
--
-- insert into public.papeis (usuario_id, papel) select id, 'dono' from public.perfis where discord_id = 'SEU_ID_DISCORD' and membro;
-- =====================================================================

-- ---------------------------------------------------------------------
-- 11. Contubernium: a party da mesa (fase 1, em teste)
--    - Liberação gradual: party_config.nivel = 'dono' (só Donos veem),
--      'mestre' (Mestres e Donos) ou 'todos' (membros). Só Donos mudam.
--    - O Mestre cria a mesa e adiciona personagens. Os jogadores daquela
--      mesa veem as cartas dos outros só como barras (em degraus de 10%);
--      o número de HP/Energia/Sanidade só chega ao dono da carta, ao Mestre
--      da mesa e aos Donos. A filtragem é feita aqui, não na tela.
--    - O resumo (HP, máximos, efeitos) é publicado pelo aparelho do jogador
--      ao salvar a ficha. Dano e cura do Mestre viram ajustes pendentes, que
--      a ficha do jogador aplica quando está aberta; até lá o resumo já
--      mostra o valor com o ajuste.
--    - Acta Diurna: rolagens (pública / para o Mestre / cega / só para mim),
--      ajustes e avisos. Rolagens feitas aqui são sorteadas no banco.
--    - Tudo passa por funções; as tabelas não têm leitura direta.
-- ---------------------------------------------------------------------
create table if not exists public.party_config (
  id int primary key default 1 check (id = 1),
  nivel text not null default 'dono' check (nivel in ('dono', 'mestre', 'todos'))
);
insert into public.party_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.party_mesas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  mestre_id uuid not null references public.perfis(id) on delete cascade,
  cena text not null default '' check (char_length(cena) <= 400),
  criada_em timestamptz not null default now(),
  arquivada_em timestamptz
);
create table if not exists public.party_membros (
  mesa_id uuid not null references public.party_mesas(id) on delete cascade,
  personagem_id uuid not null references public.personagens(id) on delete cascade,
  entrou_em timestamptz not null default now(),
  primary key (mesa_id, personagem_id)
);
create index if not exists party_membros_personagem on public.party_membros (personagem_id);
create table if not exists public.party_resumos (
  personagem_id uuid primary key references public.personagens(id) on delete cascade,
  hp int not null default 0, hp_max int not null default 0,
  en int not null default 0, en_max int not null default 0,
  san int not null default 100,
  efeitos jsonb not null default '[]'::jsonb check (pg_column_size(efeitos) < 8000),
  atualizado_em timestamptz not null default now()
);
create table if not exists public.party_ajustes (
  id bigint generated always as identity primary key,
  mesa_id uuid not null references public.party_mesas(id) on delete cascade,
  personagem_id uuid not null references public.personagens(id) on delete cascade,
  campo text not null check (campo in ('hp', 'en', 'san')),
  delta int not null check (delta between -100000 and 100000 and delta <> 0),
  autor_id uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  aplicado_em timestamptz
);
create index if not exists party_ajustes_pendentes on public.party_ajustes (personagem_id) where aplicado_em is null;
create table if not exists public.party_acta (
  id bigint generated always as identity primary key,
  mesa_id uuid not null references public.party_mesas(id) on delete cascade,
  autor_id uuid references public.perfis(id) on delete set null,
  personagem_id uuid references public.personagens(id) on delete set null,
  tipo text not null check (tipo in ('rolagem', 'ajuste', 'aviso', 'entrada')),
  modo text not null default 'publica' check (modo in ('publica', 'mestre', 'cega', 'propria')),
  origem text not null default 'mesa' check (origem in ('mesa', 'ficha')),
  texto text not null default '' check (char_length(texto) <= 500),
  dados jsonb not null default '{}'::jsonb check (pg_column_size(dados) < 8000),
  revelada boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists party_acta_mesa on public.party_acta (mesa_id, id desc);
alter table public.party_config enable row level security;
alter table public.party_mesas enable row level security;
alter table public.party_membros enable row level security;
alter table public.party_resumos enable row level security;
alter table public.party_ajustes enable row level security;
alter table public.party_acta enable row level security;

create or replace function public.party_nivel() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nivel from public.party_config where id = 1), 'dono');
$$;
create or replace function public.party_liberada() returns boolean
language sql stable security definer set search_path = '' as $$
  select case public.party_nivel() when 'todos' then public.eh_membro() when 'mestre' then public.eh_mestre() else public.eh_dono() end;
$$;
create or replace function public.party_definir_nivel(novo text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'Só os Donos liberam o Contubernium.'; end if;
  if novo not in ('dono', 'mestre', 'todos') then raise exception 'Nível inválido.'; end if;
  update public.party_config set nivel = novo where id = 1;
  return novo;
end $$;

-- 'mestre' (Mestre da mesa ou Dono), 'jogador' (tem personagem na mesa) ou null.
create or replace function public.party_papel(mesa uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not public.party_liberada() then null
    when public.eh_dono() or exists (select 1 from public.party_mesas m where m.id = mesa and m.mestre_id = auth.uid()) then 'mestre'
    when exists (select 1 from public.party_membros pm join public.personagens p on p.id = pm.personagem_id
                 where pm.mesa_id = mesa and p.jogador_id = auth.uid() and p.excluido_em is null) then 'jogador'
  end;
$$;

-- Mesas que a pessoa vê, mais o nível de liberação e se pode criar mesa.
create or replace function public.party_mesas_de() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.party_liberada() then
    return jsonb_build_object('liberada', false, 'nivel', public.party_nivel(), 'mesas', '[]'::jsonb);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nome', m.nome, 'cena', m.cena, 'mestre_id', m.mestre_id,
           'mestre', coalesce(pf.discord_usuario, ''), 'criada_em', m.criada_em, 'papel', public.party_papel(m.id),
           'membros', (select count(*) from public.party_membros x where x.mesa_id = m.id)) order by m.criada_em desc), '[]'::jsonb)
    into r
    from public.party_mesas m left join public.perfis pf on pf.id = m.mestre_id
   where m.arquivada_em is null and public.party_papel(m.id) is not null;
  return jsonb_build_object('liberada', true, 'nivel', public.party_nivel(), 'pode_criar', public.eh_mestre(), 'eh_dono', public.eh_dono(), 'mesas', r);
end $$;

create or replace function public.party_criar_mesa(nome text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare novo uuid;
begin
  if not public.party_liberada() or not public.eh_mestre() then raise exception 'Só Mestres criam mesas.'; end if;
  if (select count(*) from public.party_mesas m where m.mestre_id = auth.uid() and m.arquivada_em is null) >= 10 then raise exception 'Limite de 10 mesas abertas.'; end if;
  insert into public.party_mesas (nome, mestre_id) values (btrim(party_criar_mesa.nome), auth.uid()) returning id into novo;
  return novo;
end $$;

create or replace function public.party_editar_mesa(mesa uuid, nome text default null, cena text default null, arquivar boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre da mesa edita.'; end if;
  update public.party_mesas m set
    nome = coalesce(nullif(btrim(party_editar_mesa.nome), ''), m.nome),
    cena = coalesce(left(party_editar_mesa.cena, 400), m.cena),
    arquivada_em = case when arquivar then now() else m.arquivada_em end
  where m.id = mesa;
end $$;

create or replace function public.party_adicionar(mesa uuid, personagem uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare nomep text; novos int;
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre da mesa adiciona personagens.'; end if;
  select p.nome into nomep from public.personagens p where p.id = personagem and p.excluido_em is null and p.jogador_id is not null;
  if nomep is null then raise exception 'Personagem não encontrado (precisa ter jogador).'; end if;
  if (select count(*) from public.party_membros x where x.mesa_id = mesa) >= 12 then raise exception 'A mesa já tem 12 personagens.'; end if;
  insert into public.party_membros (mesa_id, personagem_id) values (mesa, personagem) on conflict do nothing;
  get diagnostics novos = row_count;
  if novos > 0 then
    insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, texto) values (mesa, auth.uid(), personagem, 'entrada', nomep || ' entrou no contubernium.');
  end if;
end $$;

create or replace function public.party_remover(mesa uuid, personagem uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre da mesa remove personagens.'; end if;
  delete from public.party_membros x where x.mesa_id = mesa and x.personagem_id = personagem;
end $$;

-- Valor atual = resumo publicado + ajustes ainda não aplicados pela ficha, dentro de [0, máximo].
create or replace function public.party_atual(personagem uuid, campo text) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, least(
    case campo when 'hp' then r.hp_max when 'en' then r.en_max else 100 end,
    case campo when 'hp' then r.hp when 'en' then r.en else r.san end
      + coalesce((select sum(a.delta) from public.party_ajustes a where a.personagem_id = r.personagem_id and a.campo = party_atual.campo and a.aplicado_em is null), 0)))::int
  from public.party_resumos r where r.personagem_id = personagem;
$$;
-- Barra sem número: degraus de 10% (0 só quando o valor é 0).
create or replace function public.party_degrau(v int, mx int) returns int
language sql immutable set search_path = '' as $$
  select case when coalesce(mx, 0) <= 0 then null when coalesce(v, 0) <= 0 then 0 else least(100, greatest(1, ceil(10.0 * v / mx)::int) * 10) end;
$$;

create or replace function public.party_estado(mesa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa); m record; cartas jsonb;
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  select * into m from public.party_mesas x where x.id = mesa;
  select coalesce(jsonb_agg(c order by c->>'nome'), '[]'::jsonb) into cartas from (
    select jsonb_build_object(
      'id', p.id, 'nome', p.nome, 'divindade', p.divindade, 'linhagem', p.linhagem,
      'jogador', coalesce(pf.discord_usuario, ''), 'meu', p.jogador_id = auth.uid(),
      'sincronizada', r.personagem_id is not null, 'atualizado_em', r.atualizado_em,
      'efeitos', coalesce(r.efeitos, '[]'::jsonb),
      'pendentes', (select count(*) from public.party_ajustes a where a.personagem_id = p.id and a.aplicado_em is null),
      'hp_pct', public.party_degrau(public.party_atual(p.id, 'hp'), r.hp_max),
      'en_pct', public.party_degrau(public.party_atual(p.id, 'en'), r.en_max),
      'san_pct', case when r.personagem_id is null then null else public.party_degrau(public.party_atual(p.id, 'san'), 100) end
    ) || case when papel = 'mestre' or p.jogador_id = auth.uid() then jsonb_build_object(
      'hp', public.party_atual(p.id, 'hp'), 'hp_max', r.hp_max,
      'en', public.party_atual(p.id, 'en'), 'en_max', r.en_max,
      'san', public.party_atual(p.id, 'san')) else '{}'::jsonb end as c
    from public.party_membros pm
    join public.personagens p on p.id = pm.personagem_id and p.excluido_em is null
    left join public.perfis pf on pf.id = p.jogador_id
    left join public.party_resumos r on r.personagem_id = p.id
    where pm.mesa_id = mesa) x;
  return jsonb_build_object('id', m.id, 'nome', m.nome, 'cena', m.cena, 'papel', papel, 'eu', auth.uid(), 'cartas', cartas);
end $$;

-- O aparelho do jogador publica o resumo da própria ficha.
create or replace function public.party_publicar_resumo(personagem uuid, hp int, hp_max int, en int, en_max int, san int, efeitos jsonb default '[]'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha publica o resumo.';
  end if;
  insert into public.party_resumos as r (personagem_id, hp, hp_max, en, en_max, san, efeitos, atualizado_em)
  values (personagem, greatest(0, least(hp, 100000)), greatest(0, least(hp_max, 100000)), greatest(0, least(en, 100000)), greatest(0, least(en_max, 100000)),
          greatest(0, least(san, 100)), case when jsonb_typeof(efeitos) = 'array' then efeitos else '[]'::jsonb end, now())
  on conflict (personagem_id) do update set hp = excluded.hp, hp_max = excluded.hp_max, en = excluded.en, en_max = excluded.en_max,
    san = excluded.san, efeitos = excluded.efeitos, atualizado_em = now();
end $$;

create or replace function public.party_ajustar(mesa uuid, personagem uuid, campo text, delta int, motivo text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare nomep text; rotulo text;
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre da mesa aplica dano e cura.'; end if;
  if not exists (select 1 from public.party_membros x where x.mesa_id = mesa and x.personagem_id = personagem) then raise exception 'Personagem fora da mesa.'; end if;
  if campo not in ('hp', 'en', 'san') or coalesce(delta, 0) = 0 then raise exception 'Ajuste inválido.'; end if;
  if not exists (select 1 from public.party_resumos r where r.personagem_id = personagem) then raise exception 'Esta ficha ainda não foi sincronizada com a party.'; end if;
  select p.nome into nomep from public.personagens p where p.id = personagem;
  insert into public.party_ajustes (mesa_id, personagem_id, campo, delta, autor_id) values (mesa, personagem, campo, delta, auth.uid());
  rotulo := case campo when 'hp' then case when delta < 0 then 'sofreu dano' else 'recuperou HP' end
                       when 'en' then case when delta < 0 then 'perdeu Energia' else 'recuperou Energia' end
                       else case when delta < 0 then 'perdeu Sanidade' else 'recuperou Sanidade' end end;
  insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, texto, dados)
  values (mesa, auth.uid(), personagem, 'ajuste', nomep || ' ' || rotulo || '.',
          jsonb_build_object('campo', campo, 'delta', delta, 'motivo', left(coalesce(motivo, ''), 120)));
end $$;

create or replace function public.party_ajustes_pendentes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'personagem_id', a.personagem_id, 'campo', a.campo, 'delta', a.delta) order by a.id), '[]'::jsonb)
  from public.party_ajustes a join public.personagens p on p.id = a.personagem_id
  where a.aplicado_em is null and p.jogador_id = auth.uid();
$$;
-- A ficha "pega" os ajustes antes de aplicar: só aplica os que esta chamada marcou,
-- então dois aparelhos (ou duas conferências) nunca aplicam o mesmo dano duas vezes.
create or replace function public.party_marcar_aplicados(ids jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  with marcados as (
    update public.party_ajustes a set aplicado_em = now()
    from public.personagens p
    where a.id in (select (x #>> '{}')::bigint from jsonb_array_elements(case when jsonb_typeof(ids) = 'array' then ids else '[]'::jsonb end) x)
      and a.aplicado_em is null and p.id = a.personagem_id and p.jogador_id = auth.uid()
    returning a.id, a.personagem_id, a.campo, a.delta)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'personagem_id', personagem_id, 'campo', campo, 'delta', delta) order by id), '[]'::jsonb) from marcados;
$$;

-- Sorteio no banco. Aceita termos como 2d6+1d4+3-1 (até 50 dados, faces 2 a 1000).
create or replace function public.party_sortear(expressao text) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare e text := lower(regexp_replace(coalesce(expressao, ''), '\s', '', 'g')); t text[]; termos jsonb := '[]'::jsonb;
        total int := 0; mods int := 0; qtd int; faces int; sinal int; dados int[]; ndados int := 0; s int; i int; v int;
begin
  if e = '' or char_length(e) > 60 or e !~ '^[+-]?(\d{0,3}d\d{1,4}|\d{1,5})([+-](\d{0,3}d\d{1,4}|\d{1,5}))*$' then
    raise exception 'Expressão de dados inválida (ex.: 1d20+5).';
  end if;
  for t in select regexp_matches(e, '([+-]?)(\d*d\d+|\d+)', 'g') loop
    sinal := case when t[1] = '-' then -1 else 1 end;
    if position('d' in t[2]) > 0 then
      qtd := coalesce(nullif(split_part(t[2], 'd', 1), '')::int, 1); faces := split_part(t[2], 'd', 2)::int;
      if qtd < 1 or faces < 2 or faces > 1000 then raise exception 'Dado inválido: %.', t[2]; end if;
      ndados := ndados + qtd;
      if ndados > 50 then raise exception 'No máximo 50 dados por rolagem.'; end if;
      dados := '{}'; s := 0;
      for i in 1..qtd loop v := 1 + floor(random() * faces)::int; dados := dados || v; s := s + v; end loop;
      total := total + sinal * s;
      termos := termos || jsonb_build_object('sinal', sinal, 'qtd', qtd, 'faces', faces, 'dados', to_jsonb(dados));
    else
      mods := mods + sinal * t[2]::int; total := total + sinal * t[2]::int;
    end if;
  end loop;
  return jsonb_build_object('expressao', e, 'termos', termos, 'mod', mods, 'total', total);
end $$;

create or replace function public.party_rolar(mesa uuid, expressao text, rotulo text default '', modo text default 'publica', personagem uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa); res jsonb;
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  if modo not in ('publica', 'mestre', 'cega', 'propria') then raise exception 'Modo inválido.'; end if;
  if personagem is not null and not exists (select 1 from public.party_membros pm join public.personagens p on p.id = pm.personagem_id
      where pm.mesa_id = mesa and pm.personagem_id = personagem and (p.jogador_id = auth.uid() or papel = 'mestre')) then
    raise exception 'Personagem fora da mesa.';
  end if;
  res := public.party_sortear(expressao);
  insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, modo, texto, dados)
  values (mesa, auth.uid(), personagem, 'rolagem', modo, left(btrim(coalesce(rotulo, '')), 80), res);
  return res;
end $$;

-- Rolagem feita na ficha (o motor da ficha sorteia; fica marcada como "da ficha").
create or replace function public.party_registrar_rolagem(personagem uuid, rotulo text, dado int, modificador int, total int, modo text default 'publica', extra jsonb default '{}'::jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0; mesa uuid;
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha registra rolagens dela.';
  end if;
  if modo not in ('publica', 'mestre', 'cega', 'propria') then raise exception 'Modo inválido.'; end if;
  if dado is null or dado < 1 or dado > 20 then raise exception 'Dado inválido.'; end if;
  for mesa in select pm.mesa_id from public.party_membros pm join public.party_mesas m on m.id = pm.mesa_id
              where pm.personagem_id = personagem and m.arquivada_em is null loop
    if public.party_papel(mesa) is null then continue; end if;
    insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, modo, origem, texto, dados)
    values (mesa, auth.uid(), personagem, 'rolagem', modo, 'ficha', left(btrim(coalesce(rotulo, '')), 80),
            jsonb_build_object('termos', jsonb_build_array(jsonb_build_object('sinal', 1, 'qtd', 1, 'faces', 20, 'dados', jsonb_build_array(dado))),
                               'mod', coalesce(modificador, 0), 'total', coalesce(total, 0),
                               'extra', case when jsonb_typeof(extra) = 'object' then extra else '{}'::jsonb end));
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.party_avisar(mesa uuid, texto text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre da mesa publica avisos.'; end if;
  if char_length(btrim(coalesce(texto, ''))) = 0 then raise exception 'Aviso vazio.'; end if;
  insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'aviso', left(btrim(texto), 500));
end $$;

create or replace function public.party_revelar(entrada bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select * into a from public.party_acta x where x.id = entrada and x.tipo = 'rolagem';
  if not found then raise exception 'Rolagem não encontrada.'; end if;
  if public.party_papel(a.mesa_id) = 'mestre' or (a.autor_id = auth.uid() and a.modo in ('mestre', 'propria')) then
    update public.party_acta x set revelada = true where x.id = entrada;
  else raise exception 'Você não pode revelar esta rolagem.'; end if;
end $$;

-- Acta Diurna filtrada por quem lê. Rolagem cega: o autor vê que rolou, sem o resultado.
create or replace function public.party_acta_de(mesa uuid, depois bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa); eu uuid := auth.uid(); r jsonb;
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  select coalesce(jsonb_agg(s.x order by (s.x->>'id')::bigint), '[]'::jsonb) into r from (
    select jsonb_build_object('id', a.id, 'tipo', a.tipo, 'modo', a.modo, 'origem', a.origem, 'texto', a.texto, 'criado_em', a.criado_em,
             'revelada', a.revelada, 'meu', a.autor_id = eu, 'personagem_id', a.personagem_id, 'personagem', coalesce(p.nome, ''),
             'autor', coalesce(pf.discord_usuario, ''),
             'oculto', (a.tipo = 'rolagem' and a.modo = 'cega' and not a.revelada and papel <> 'mestre'),
             'dados', case
               when a.tipo = 'rolagem' and a.modo = 'cega' and not a.revelada and papel <> 'mestre' then '{}'::jsonb
               when a.tipo = 'ajuste' and papel <> 'mestre' and p.jogador_id is distinct from eu
                 then jsonb_build_object('campo', a.dados->'campo', 'sinal', sign((a.dados->>'delta')::int))
               else a.dados end) as x
    from public.party_acta a
    left join public.personagens p on p.id = a.personagem_id
    left join public.perfis pf on pf.id = a.autor_id
    where a.mesa_id = mesa and a.id > coalesce(depois, 0)
      and (a.tipo <> 'rolagem' or a.revelada or a.modo = 'publica'
           or (a.modo in ('mestre', 'cega') and (papel = 'mestre' or a.autor_id = eu))
           or (a.modo = 'propria' and a.autor_id = eu))
    order by a.id desc limit 150) s;
  return r;
end $$;

revoke execute on function public.party_nivel(), public.party_liberada(), public.party_definir_nivel(text), public.party_papel(uuid),
  public.party_mesas_de(), public.party_criar_mesa(text), public.party_editar_mesa(uuid, text, text, boolean),
  public.party_adicionar(uuid, uuid), public.party_remover(uuid, uuid), public.party_atual(uuid, text), public.party_degrau(int, int),
  public.party_estado(uuid), public.party_publicar_resumo(uuid, int, int, int, int, int, jsonb),
  public.party_ajustar(uuid, uuid, text, int, text), public.party_ajustes_pendentes(), public.party_marcar_aplicados(jsonb),
  public.party_sortear(text), public.party_rolar(uuid, text, text, text, uuid),
  public.party_registrar_rolagem(uuid, text, int, int, int, text, jsonb), public.party_avisar(uuid, text),
  public.party_revelar(bigint), public.party_acta_de(uuid, bigint) from public, anon;
grant execute on function public.party_definir_nivel(text), public.party_mesas_de(), public.party_criar_mesa(text),
  public.party_editar_mesa(uuid, text, text, boolean), public.party_adicionar(uuid, uuid), public.party_remover(uuid, uuid),
  public.party_estado(uuid), public.party_publicar_resumo(uuid, int, int, int, int, int, jsonb),
  public.party_ajustar(uuid, uuid, text, int, text), public.party_ajustes_pendentes(), public.party_marcar_aplicados(jsonb),
  public.party_rolar(uuid, text, text, text, uuid), public.party_registrar_rolagem(uuid, text, int, int, int, text, jsonb),
  public.party_avisar(uuid, text), public.party_revelar(bigint), public.party_acta_de(uuid, bigint) to authenticated;
-- No Supabase, funções novas já nascem liberadas para "authenticated": as internas (HP exato, papel) ficam fechadas.
revoke execute on function public.party_nivel(), public.party_liberada(), public.party_papel(uuid), public.party_atual(uuid, text),
  public.party_degrau(int, int), public.party_sortear(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 11.1 Contubernium: iniciativa, rodadas, durações, cartas na mesa,
--      retrato/nível na carta e dados no formato do Rollem
--    - Iniciativa: personagens da mesa e inimigos criados pelo Mestre
--      (inimigo oculto só o Mestre vê). Ordem: maior valor primeiro.
--      O Mestre começa o combate, avança, volta e encerra; o dono do
--      personagem da vez também pode encerrar o próprio turno.
--      Rolagem "Iniciativa" feita na ficha entra sozinha na ordem.
--    - Durações: marcador "nome · N rodadas" preso a quem está na ordem.
--      Desconta 1 no fim do turno de quem o carrega; em 0 termina e a
--      Acta registra.
--    - Cartas na mesa: o jogador mostra uma habilidade da ficha; todos da
--      mesa veem a carta (título, estaca, texto, custo).
--    - Dados: 1d20+5, 2d20kh1+5 (vantagem), 2d20kl1 (desvantagem),
--      4d6k3, 4d6dl1, d20, e repetição 2#1d20+5 (até 10 vezes).
-- ---------------------------------------------------------------------
alter table public.party_mesas add column if not exists rodada int not null default 0;
alter table public.party_mesas add column if not exists turno bigint;
alter table public.party_resumos add column if not exists nivel int;
alter table public.party_resumos add column if not exists foto text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'party_resumos_foto_tamanho') then
    alter table public.party_resumos add constraint party_resumos_foto_tamanho check (foto is null or (char_length(foto) < 160000 and foto like 'data:image/%'));
  end if;
end $$;

create table if not exists public.party_iniciativa (
  id bigint generated always as identity primary key,
  mesa_id uuid not null references public.party_mesas(id) on delete cascade,
  personagem_id uuid references public.personagens(id) on delete cascade,
  nome text not null default '' check (char_length(nome) <= 40),
  valor int check (valor between -99 and 999),
  inimigo boolean not null default false,
  oculto boolean not null default false,
  hp int check (hp >= 0), hp_max int check (hp_max > 0),
  criado_em timestamptz not null default now()
);
create unique index if not exists party_iniciativa_personagem on public.party_iniciativa (mesa_id, personagem_id) where personagem_id is not null;
create table if not exists public.party_duracoes (
  id bigint generated always as identity primary key,
  mesa_id uuid not null references public.party_mesas(id) on delete cascade,
  entrada_id bigint not null references public.party_iniciativa(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  rodadas int not null check (rodadas between 1 and 99),
  autor_id uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);
create table if not exists public.party_cartas (
  id bigint generated always as identity primary key,
  mesa_id uuid not null references public.party_mesas(id) on delete cascade,
  personagem_id uuid not null references public.personagens(id) on delete cascade,
  autor_id uuid references public.perfis(id) on delete set null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 80),
  subtitulo text not null default '' check (char_length(subtitulo) <= 120),
  texto text not null default '' check (char_length(texto) <= 4000),
  custo text not null default '' check (char_length(custo) <= 40),
  arte text not null default '' check (char_length(arte) <= 300 and (arte = '' or arte ~ '^(https://|assets/)')),
  criado_em timestamptz not null default now()
);
create index if not exists party_cartas_mesa on public.party_cartas (mesa_id, id desc);
alter table public.party_iniciativa enable row level security;
alter table public.party_duracoes enable row level security;
alter table public.party_cartas enable row level security;

-- Ordem da iniciativa (ids), maior valor primeiro; sem valor vai para o fim.
create or replace function public.party_ini_ordem(mesa uuid) returns bigint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(i.id order by i.valor desc nulls last, i.id), '{}') from public.party_iniciativa i where i.mesa_id = mesa;
$$;
-- Quem pode mexer numa entrada: Mestre da mesa ou dono do personagem.
create or replace function public.party_ini_pode(entrada bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.party_iniciativa i where i.id = entrada and (
    public.party_papel(i.mesa_id) = 'mestre'
    or (public.party_papel(i.mesa_id) = 'jogador' and exists (select 1 from public.personagens p where p.id = i.personagem_id and p.jogador_id = auth.uid()))));
$$;

create or replace function public.party_ini_definir(mesa uuid, personagem uuid, valor int) returns void
language plpgsql security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa);
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  if not exists (select 1 from public.party_membros pm join public.personagens p on p.id = pm.personagem_id
                 where pm.mesa_id = mesa and pm.personagem_id = personagem and (papel = 'mestre' or p.jogador_id = auth.uid())) then
    raise exception 'Personagem fora da mesa.';
  end if;
  if valor is null or valor not between -99 and 999 then raise exception 'Iniciativa inválida.'; end if;
  insert into public.party_iniciativa (mesa_id, personagem_id, valor) values (mesa, personagem, valor)
  on conflict (mesa_id, personagem_id) where personagem_id is not null do update set valor = excluded.valor;
end $$;

create or replace function public.party_ini_inimigo(mesa uuid, nome text, valor int default null, hp_max int default null, oculto boolean default false) returns bigint
language plpgsql security definer set search_path = '' as $$
declare novo bigint;
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre adiciona inimigos.'; end if;
  if char_length(btrim(coalesce(nome, ''))) = 0 then raise exception 'Dê um nome ao inimigo.'; end if;
  if (select count(*) from public.party_iniciativa x where x.mesa_id = mesa) >= 40 then raise exception 'A ordem já tem 40 entradas.'; end if;
  insert into public.party_iniciativa (mesa_id, nome, valor, inimigo, oculto, hp, hp_max)
  values (mesa, left(btrim(nome), 40), valor, true, coalesce(oculto, false), case when hp_max > 0 then hp_max end, case when hp_max > 0 then hp_max end)
  returning id into novo;
  return novo;
end $$;

create or replace function public.party_ini_editar(entrada bigint, valor int default null, nome text default null, oculto boolean default null, hp_delta int default null, hp_max int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e record; mestre boolean;
begin
  select * into e from public.party_iniciativa x where x.id = entrada;
  if not found or not public.party_ini_pode(entrada) then raise exception 'Você não pode mexer nesta entrada.'; end if;
  mestre := public.party_papel(e.mesa_id) = 'mestre';
  if not mestre and (nome is not null or oculto is not null or hp_delta is not null or hp_max is not null) then raise exception 'Só o Mestre muda isso.'; end if;
  if valor is not null and valor not between -99 and 999 then raise exception 'Iniciativa inválida.'; end if;
  update public.party_iniciativa x set
    valor = coalesce(party_ini_editar.valor, x.valor),
    nome = case when e.inimigo and nullif(btrim(party_ini_editar.nome), '') is not null then left(btrim(party_ini_editar.nome), 40) else x.nome end,
    oculto = case when e.inimigo then coalesce(party_ini_editar.oculto, x.oculto) else false end,
    hp_max = case when e.inimigo and party_ini_editar.hp_max is not null then nullif(greatest(party_ini_editar.hp_max, 0), 0) else x.hp_max end,
    hp = case when not e.inimigo then null
              when party_ini_editar.hp_max is not null then nullif(greatest(party_ini_editar.hp_max, 0), 0)
              when party_ini_editar.hp_delta is not null and x.hp_max is not null then greatest(0, least(x.hp_max, coalesce(x.hp, x.hp_max) + party_ini_editar.hp_delta))
              else x.hp end
  where x.id = entrada;
end $$;

create or replace function public.party_ini_remover(entrada bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare e record; ids bigint[]; pos int;
begin
  select * into e from public.party_iniciativa x where x.id = entrada;
  if not found or not public.party_ini_pode(entrada) then raise exception 'Você não pode tirar esta entrada.'; end if;
  if (select m.turno from public.party_mesas m where m.id = e.mesa_id) = entrada then
    ids := public.party_ini_ordem(e.mesa_id); pos := array_position(ids, entrada);
    update public.party_mesas m set turno = case when cardinality(ids) <= 1 then null when pos >= cardinality(ids) then ids[1] else ids[pos + 1] end where m.id = e.mesa_id;
  end if;
  delete from public.party_iniciativa x where x.id = entrada;
end $$;

create or replace function public.party_ini_iniciar(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ids bigint[];
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre começa o combate.'; end if;
  ids := public.party_ini_ordem(mesa);
  if cardinality(ids) = 0 then raise exception 'Ninguém na iniciativa ainda.'; end if;
  update public.party_mesas m set rodada = 1, turno = ids[1] where m.id = mesa;
  insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', 'Combate começou · Rodada 1.');
end $$;

-- Fim do turno de quem está na vez: desconta as durações dele e passa para o próximo.
create or replace function public.party_ini_avancar(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; ids bigint[]; pos int; prox bigint; nova int; d record; atual record; quem text;
begin
  select * into m from public.party_mesas x where x.id = mesa for update;
  if not found or public.party_papel(mesa) is null then raise exception 'Você não está nesta mesa.'; end if;
  if m.rodada = 0 then raise exception 'O combate não começou.'; end if;
  if public.party_papel(mesa) <> 'mestre' and not (m.turno is not null and public.party_ini_pode(m.turno)) then
    raise exception 'Só o Mestre ou quem está na vez passa o turno.';
  end if;
  ids := public.party_ini_ordem(mesa);
  if cardinality(ids) = 0 then raise exception 'Ninguém na iniciativa.'; end if;
  select i.*, coalesce(p.nome, i.nome) as rotulo into atual from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id where i.id = m.turno;
  if found then
    for d in delete from public.party_duracoes x where x.entrada_id = m.turno and x.rodadas <= 1 returning x.nome loop
      if not atual.oculto then
        insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', d.nome || ' terminou (' || atual.rotulo || ').');
      end if;
    end loop;
    update public.party_duracoes x set rodadas = x.rodadas - 1 where x.entrada_id = m.turno;
  end if;
  pos := array_position(ids, m.turno);
  nova := m.rodada;
  if pos is null or pos >= cardinality(ids) then
    prox := ids[1];
    if pos is not null then nova := m.rodada + 1; end if;
  else prox := ids[pos + 1]; end if;
  update public.party_mesas x set turno = prox, rodada = nova where x.id = mesa;
  if nova <> m.rodada then
    insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', 'Rodada ' || nova || '.');
  end if;
end $$;

create or replace function public.party_ini_voltar(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; ids bigint[]; pos int;
begin
  select * into m from public.party_mesas x where x.id = mesa for update;
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre volta o turno.'; end if;
  if m.rodada = 0 then raise exception 'O combate não começou.'; end if;
  ids := public.party_ini_ordem(mesa); pos := array_position(ids, m.turno);
  if cardinality(ids) = 0 then return; end if;
  if pos is null or pos <= 1 then
    if m.rodada <= 1 then update public.party_mesas x set turno = ids[1] where x.id = mesa;
    else update public.party_mesas x set turno = ids[cardinality(ids)], rodada = m.rodada - 1 where x.id = mesa; end if;
  else update public.party_mesas x set turno = ids[pos - 1] where x.id = mesa; end if;
end $$;

create or replace function public.party_ini_encerrar(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r int;
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre encerra o combate.'; end if;
  select x.rodada into r from public.party_mesas x where x.id = mesa;
  delete from public.party_iniciativa x where x.mesa_id = mesa;
  update public.party_mesas x set rodada = 0, turno = null where x.id = mesa;
  if r > 0 then
    insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', 'Combate encerrado depois de ' || r || case when r = 1 then ' rodada.' else ' rodadas.' end);
  end if;
end $$;

create or replace function public.party_duracao_adicionar(entrada bigint, nome text, rodadas int) returns void
language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  select * into e from public.party_iniciativa x where x.id = entrada;
  if not found or not public.party_ini_pode(entrada) then raise exception 'Você não pode marcar duração aqui.'; end if;
  if char_length(btrim(coalesce(nome, ''))) = 0 or rodadas is null or rodadas not between 1 and 99 then raise exception 'Informe o nome e de 1 a 99 rodadas.'; end if;
  if (select count(*) from public.party_duracoes x where x.entrada_id = entrada) >= 12 then raise exception 'Limite de 12 durações por entrada.'; end if;
  insert into public.party_duracoes (mesa_id, entrada_id, nome, rodadas, autor_id) values (e.mesa_id, entrada, left(btrim(nome), 60), rodadas, auth.uid());
end $$;

create or replace function public.party_duracao_remover(duracao bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare d record;
begin
  select * into d from public.party_duracoes x where x.id = duracao;
  if not found or not public.party_ini_pode(d.entrada_id) then raise exception 'Você não pode tirar esta duração.'; end if;
  delete from public.party_duracoes x where x.id = duracao;
end $$;

-- Retrato (miniatura) e nível da carta, publicados pela ficha do jogador.
create or replace function public.party_publicar_extra(personagem uuid, nivel int default null, foto text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha publica o retrato.';
  end if;
  if foto is not null and foto <> '' and (char_length(foto) >= 160000 or foto not like 'data:image/%') then raise exception 'Retrato inválido.'; end if;
  update public.party_resumos r set nivel = greatest(0, least(coalesce(party_publicar_extra.nivel, r.nivel), 999)),
    foto = case when party_publicar_extra.foto is null then r.foto else nullif(party_publicar_extra.foto, '') end
  where r.personagem_id = personagem;
end $$;

create or replace function public.party_mostrar_carta(personagem uuid, titulo text, subtitulo text default '', texto text default '', custo text default '', arte text default '') returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0; mesa uuid;
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha mostra cartas dela.';
  end if;
  if char_length(btrim(coalesce(titulo, ''))) = 0 then raise exception 'Carta sem nome.'; end if;
  for mesa in select pm.mesa_id from public.party_membros pm join public.party_mesas m on m.id = pm.mesa_id
              where pm.personagem_id = personagem and m.arquivada_em is null loop
    if public.party_papel(mesa) is null then continue; end if;
    insert into public.party_cartas (mesa_id, personagem_id, autor_id, titulo, subtitulo, texto, custo, arte)
    values (mesa, personagem, auth.uid(), left(btrim(titulo), 80), left(coalesce(subtitulo, ''), 120), left(coalesce(texto, ''), 4000), left(coalesce(custo, ''), 40),
            case when coalesce(arte, '') ~ '^(https://|assets/)' and char_length(arte) <= 300 then arte else '' end);
    delete from public.party_cartas x where x.mesa_id = mesa and x.id not in (select y.id from public.party_cartas y where y.mesa_id = mesa order by y.id desc limit 30);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.party_tirar_carta(carta bigint, todas boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select * into c from public.party_cartas x where x.id = carta;
  if not found then raise exception 'Carta não encontrada.'; end if;
  if todas then
    if public.party_papel(c.mesa_id) is distinct from 'mestre' then raise exception 'Só o Mestre limpa a mesa.'; end if;
    delete from public.party_cartas x where x.mesa_id = c.mesa_id;
  elsif public.party_papel(c.mesa_id) = 'mestre' or exists (select 1 from public.personagens p where p.id = c.personagem_id and p.jogador_id = auth.uid()) then
    delete from public.party_cartas x where x.id = carta;
  else raise exception 'Você não pode tirar esta carta.'; end if;
end $$;

-- Estado completo: cartas dos personagens (com retrato e nível), iniciativa, durações e cartas na mesa.
create or replace function public.party_estado(mesa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa); m record; cartas jsonb; ini jsonb; mesa_cartas jsonb;
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  select * into m from public.party_mesas x where x.id = mesa;
  select coalesce(jsonb_agg(c order by c->>'nome'), '[]'::jsonb) into cartas from (
    select jsonb_build_object(
      'id', p.id, 'nome', p.nome, 'divindade', p.divindade, 'linhagem', p.linhagem,
      'jogador', coalesce(pf.discord_usuario, ''), 'meu', p.jogador_id = auth.uid(),
      'sincronizada', r.personagem_id is not null, 'atualizado_em', r.atualizado_em,
      'nivel', r.nivel, 'foto', r.foto,
      'efeitos', coalesce(r.efeitos, '[]'::jsonb),
      'pendentes', (select count(*) from public.party_ajustes a where a.personagem_id = p.id and a.aplicado_em is null),
      'hp_pct', public.party_degrau(public.party_atual(p.id, 'hp'), r.hp_max),
      'en_pct', public.party_degrau(public.party_atual(p.id, 'en'), r.en_max),
      'san_pct', case when r.personagem_id is null then null else public.party_degrau(public.party_atual(p.id, 'san'), 100) end
    ) || case when papel = 'mestre' or p.jogador_id = auth.uid() then jsonb_build_object(
      'hp', public.party_atual(p.id, 'hp'), 'hp_max', r.hp_max,
      'en', public.party_atual(p.id, 'en'), 'en_max', r.en_max,
      'san', public.party_atual(p.id, 'san')) else '{}'::jsonb end as c
    from public.party_membros pm
    join public.personagens p on p.id = pm.personagem_id and p.excluido_em is null
    left join public.perfis pf on pf.id = p.jogador_id
    left join public.party_resumos r on r.personagem_id = p.id
    where pm.mesa_id = mesa) x;
  select coalesce(jsonb_agg(e order by (e->>'pos')::int), '[]'::jsonb) into ini from (
    select jsonb_build_object(
      'id', i.id, 'pos', array_position(public.party_ini_ordem(mesa), i.id), 'personagem_id', i.personagem_id,
      'nome', coalesce(p.nome, i.nome), 'valor', i.valor, 'inimigo', i.inimigo, 'oculto', i.oculto,
      'meu', p.jogador_id = auth.uid(),
      'hp_pct', case when i.inimigo then public.party_degrau(i.hp, i.hp_max) end,
      'duracoes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'nome', d.nome, 'rodadas', d.rodadas) order by d.id), '[]'::jsonb) from public.party_duracoes d where d.entrada_id = i.id)
    ) || case when papel = 'mestre' and i.inimigo then jsonb_build_object('hp', i.hp, 'hp_max', i.hp_max) else '{}'::jsonb end as e
    from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id
    where i.mesa_id = mesa and (papel = 'mestre' or not i.oculto)) y;
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'personagem_id', c.personagem_id, 'personagem', coalesce(p.nome, ''), 'titulo', c.titulo,
           'subtitulo', c.subtitulo, 'texto', c.texto, 'custo', c.custo, 'arte', c.arte, 'criado_em', c.criado_em,
           'meu', p.jogador_id = auth.uid()) order by c.id desc), '[]'::jsonb) into mesa_cartas
    from (select * from public.party_cartas x where x.mesa_id = mesa order by x.id desc limit 12) c left join public.personagens p on p.id = c.personagem_id;
  return jsonb_build_object('id', m.id, 'nome', m.nome, 'cena', m.cena, 'papel', papel, 'eu', auth.uid(), 'cartas', cartas,
    'rodada', m.rodada,
    'turno', case when m.turno is null then null when papel = 'mestre' or not coalesce((select i.oculto from public.party_iniciativa i where i.id = m.turno), false) then m.turno else -1 end,
    'iniciativa', ini, 'mesa_cartas', mesa_cartas);
end $$;

-- Rolagem "Iniciativa" feita na ficha também entra na ordem da iniciativa.
create or replace function public.party_registrar_rolagem(personagem uuid, rotulo text, dado int, modificador int, total int, modo text default 'publica', extra jsonb default '{}'::jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0; mesa uuid;
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha registra rolagens dela.';
  end if;
  if modo not in ('publica', 'mestre', 'cega', 'propria') then raise exception 'Modo inválido.'; end if;
  if dado is null or dado < 1 or dado > 20 then raise exception 'Dado inválido.'; end if;
  for mesa in select pm.mesa_id from public.party_membros pm join public.party_mesas m on m.id = pm.mesa_id
              where pm.personagem_id = personagem and m.arquivada_em is null loop
    if public.party_papel(mesa) is null then continue; end if;
    insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, modo, origem, texto, dados)
    values (mesa, auth.uid(), personagem, 'rolagem', modo, 'ficha', left(btrim(coalesce(rotulo, '')), 80),
            jsonb_build_object('termos', jsonb_build_array(jsonb_build_object('sinal', 1, 'qtd', 1, 'faces', 20, 'dados', jsonb_build_array(dado))),
                               'mod', coalesce(modificador, 0), 'total', coalesce(total, 0),
                               'extra', case when jsonb_typeof(extra) = 'object' then extra else '{}'::jsonb end));
    if btrim(coalesce(rotulo, '')) ~* '^iniciativa' and coalesce(total, 0) between -99 and 999 then
      insert into public.party_iniciativa (mesa_id, personagem_id, valor) values (mesa, personagem, total)
      on conflict (mesa_id, personagem_id) where personagem_id is not null do update set valor = excluded.valor;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Dados no formato do Rollem: NdF, kh/kl/k (manter), dh/dl (descartar), e N#expressão.
create or replace function public.party_sortear(expressao text) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare e text := lower(regexp_replace(coalesce(expressao, ''), '\s', '', 'g')); rep int := 1; corpo text; r int;
        t text[]; termos jsonb; total int; mods int; qtd int; faces int; sinal int; dados int[]; ord int[]; manter int[];
        ndados int := 0; s int; i int; v int; kmodo text; kn int; res jsonb := '[]'::jsonb; um jsonb;
begin
  if position('#' in e) > 0 then
    if e !~ '^\d{1,2}#' then raise exception 'Repetição inválida (ex.: 2#1d20+5).'; end if;
    rep := split_part(e, '#', 1)::int; corpo := substr(e, position('#' in e) + 1);
    if rep < 1 or rep > 10 then raise exception 'Repita de 1 a 10 vezes.'; end if;
  else corpo := e; end if;
  if corpo = '' or char_length(corpo) > 60
     or corpo !~ '^[+-]?(\d{0,3}d\d{1,4}((k[hl]?|d[hl])\d{1,3})?|\d{1,5})([+-](\d{0,3}d\d{1,4}((k[hl]?|d[hl])\d{1,3})?|\d{1,5}))*$' then
    raise exception 'Expressão de dados inválida (ex.: 1d20+5, 2d20kh1+5, 2#1d20+5).';
  end if;
  for r in 1..rep loop
    termos := '[]'::jsonb; total := 0; mods := 0;
    for t in select regexp_matches(corpo, '([+-]?)(?:(\d*)d(\d+)(k[hl]?|d[hl])?(\d+)?|(\d+))', 'g') loop
      sinal := case when t[1] = '-' then -1 else 1 end;
      if t[3] is not null then
        qtd := coalesce(nullif(t[2], '')::int, 1); faces := t[3]::int;
        if qtd < 1 or faces < 2 or faces > 1000 then raise exception 'Dado inválido: %d%.', qtd, faces; end if;
        ndados := ndados + qtd;
        if ndados > 100 then raise exception 'No máximo 100 dados por rolagem.'; end if;
        dados := '{}';
        for i in 1..qtd loop v := 1 + floor(random() * faces)::int; dados := dados || v; end loop;
        -- índices (1..qtd) mantidos
        kmodo := t[4]; kn := nullif(t[5], '')::int;
        if kmodo is null then manter := (select array_agg(g) from generate_series(1, qtd) g);
        else
          if kn is null or kn < 1 or kn > qtd then raise exception 'Quantidade a manter/descartar inválida.'; end if;
          select array_agg(x.ix order by x.v desc, x.ix) into ord from unnest(dados) with ordinality x(v, ix);  -- maior → menor
          manter := case kmodo
            when 'k' then ord[1:kn] when 'kh' then ord[1:kn]
            when 'kl' then ord[cardinality(ord) - kn + 1:cardinality(ord)]
            when 'dl' then ord[1:cardinality(ord) - kn]
            when 'dh' then ord[kn + 1:cardinality(ord)] end;
          if kmodo in ('dl', 'dh') and kn >= qtd then raise exception 'Não dá para descartar todos os dados.'; end if;
        end if;
        s := (select coalesce(sum(dados[g]), 0) from unnest(manter) g);
        total := total + sinal * s;
        termos := termos || jsonb_build_object('sinal', sinal, 'qtd', qtd, 'faces', faces, 'dados', to_jsonb(dados),
                                               'mantidos', to_jsonb(coalesce(manter, '{}'::int[])), 'regra', coalesce(kmodo || kn, ''));
      else
        mods := mods + sinal * t[6]::int; total := total + sinal * t[6]::int;
      end if;
    end loop;
    um := jsonb_build_object('termos', termos, 'mod', mods, 'total', total);
    res := res || um;
  end loop;
  if rep = 1 then return um || jsonb_build_object('expressao', e); end if;
  return jsonb_build_object('expressao', e, 'repeticoes', res, 'total', (select string_agg(x->>'total', ' · ') from jsonb_array_elements(res) x));
end $$;

revoke execute on function public.party_ini_ordem(uuid), public.party_ini_pode(bigint), public.party_sortear(text) from public, anon, authenticated;
revoke execute on function public.party_ini_definir(uuid, uuid, int), public.party_ini_inimigo(uuid, text, int, int, boolean),
  public.party_ini_editar(bigint, int, text, boolean, int, int), public.party_ini_remover(bigint), public.party_ini_iniciar(uuid),
  public.party_ini_avancar(uuid), public.party_ini_voltar(uuid), public.party_ini_encerrar(uuid),
  public.party_duracao_adicionar(bigint, text, int), public.party_duracao_remover(bigint), public.party_publicar_extra(uuid, int, text),
  public.party_mostrar_carta(uuid, text, text, text, text, text), public.party_tirar_carta(bigint, boolean) from public, anon;
grant execute on function public.party_ini_definir(uuid, uuid, int), public.party_ini_inimigo(uuid, text, int, int, boolean),
  public.party_ini_editar(bigint, int, text, boolean, int, int), public.party_ini_remover(bigint), public.party_ini_iniciar(uuid),
  public.party_ini_avancar(uuid), public.party_ini_voltar(uuid), public.party_ini_encerrar(uuid),
  public.party_duracao_adicionar(bigint, text, int), public.party_duracao_remover(bigint), public.party_publicar_extra(uuid, int, text),
  public.party_mostrar_carta(uuid, text, text, text, text, text), public.party_tirar_carta(bigint, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 11.2 Contubernium: iniciativa aberta pelo Mestre e ajuste pelo dono da carta.
-- Só com a iniciativa aberta as rolagens "Iniciativa" da ficha entram na ordem.
-- ---------------------------------------------------------------------------
alter table public.party_mesas add column if not exists ini_aberta boolean not null default false;

create or replace function public.party_ajustar(mesa uuid, personagem uuid, campo text, delta int, motivo text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare nomep text; rotulo text;
begin
  if public.party_papel(mesa) is distinct from 'mestre'
     and not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid()) then
    raise exception 'Só o Mestre ou o dono da ficha ajustam esta carta.';
  end if;
  if not exists (select 1 from public.party_membros x where x.mesa_id = mesa and x.personagem_id = personagem) then raise exception 'Personagem fora da mesa.'; end if;
  if campo not in ('hp', 'en', 'san') or coalesce(delta, 0) = 0 then raise exception 'Ajuste inválido.'; end if;
  if not exists (select 1 from public.party_resumos r where r.personagem_id = personagem) then raise exception 'Esta ficha ainda não foi sincronizada com a party.'; end if;
  select p.nome into nomep from public.personagens p where p.id = personagem;
  insert into public.party_ajustes (mesa_id, personagem_id, campo, delta, autor_id) values (mesa, personagem, campo, delta, auth.uid());
  rotulo := case campo when 'hp' then case when delta < 0 then 'sofreu dano' else 'recuperou HP' end
                       when 'en' then case when delta < 0 then 'perdeu Energia' else 'recuperou Energia' end
                       else case when delta < 0 then 'perdeu Sanidade' else 'recuperou Sanidade' end end;
  insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, texto, dados)
  values (mesa, auth.uid(), personagem, 'ajuste', nomep || ' ' || rotulo || '.',
          jsonb_build_object('campo', campo, 'delta', delta, 'motivo', left(coalesce(motivo, ''), 120)));
end $$;

create or replace function public.party_ini_iniciar(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ids bigint[];
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre começa o combate.'; end if;
  ids := public.party_ini_ordem(mesa);
  if cardinality(ids) = 0 then raise exception 'Ninguém na iniciativa ainda.'; end if;
  update public.party_mesas m set rodada = 1, turno = ids[1], ini_aberta = false where m.id = mesa;
  insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', 'Combate começou · Rodada 1.');
end $$;

create or replace function public.party_ini_encerrar(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r int;
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre encerra o combate.'; end if;
  select x.rodada into r from public.party_mesas x where x.id = mesa;
  delete from public.party_iniciativa x where x.mesa_id = mesa;
  update public.party_mesas x set rodada = 0, turno = null, ini_aberta = false where x.id = mesa;
  if r > 0 then
    insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', 'Combate encerrado depois de ' || r || case when r = 1 then ' rodada.' else ' rodadas.' end);
  end if;
end $$;

create or replace function public.party_registrar_rolagem(personagem uuid, rotulo text, dado int, modificador int, total int, modo text default 'publica', extra jsonb default '{}'::jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0; mesa uuid;
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha registra rolagens dela.';
  end if;
  if modo not in ('publica', 'mestre', 'cega', 'propria') then raise exception 'Modo inválido.'; end if;
  if dado is null or dado < 1 or dado > 20 then raise exception 'Dado inválido.'; end if;
  for mesa in select pm.mesa_id from public.party_membros pm join public.party_mesas m on m.id = pm.mesa_id
              where pm.personagem_id = personagem and m.arquivada_em is null loop
    if public.party_papel(mesa) is null then continue; end if;
    insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, modo, origem, texto, dados)
    values (mesa, auth.uid(), personagem, 'rolagem', modo, 'ficha', left(btrim(coalesce(rotulo, '')), 80),
            jsonb_build_object('termos', jsonb_build_array(jsonb_build_object('sinal', 1, 'qtd', 1, 'faces', 20, 'dados', jsonb_build_array(dado))),
                               'mod', coalesce(modificador, 0), 'total', coalesce(total, 0),
                               'extra', case when jsonb_typeof(extra) = 'object' then extra else '{}'::jsonb end));
    if btrim(coalesce(rotulo, '')) ~* '^iniciativa' and (select m.ini_aberta from public.party_mesas m where m.id = mesa) and coalesce(total, 0) between -99 and 999 then
      insert into public.party_iniciativa (mesa_id, personagem_id, valor) values (mesa, personagem, total)
      on conflict (mesa_id, personagem_id) where personagem_id is not null do update set valor = excluded.valor;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.party_estado(mesa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa); m record; cartas jsonb; ini jsonb; mesa_cartas jsonb;
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  select * into m from public.party_mesas x where x.id = mesa;
  select coalesce(jsonb_agg(c order by c->>'nome'), '[]'::jsonb) into cartas from (
    select jsonb_build_object(
      'id', p.id, 'nome', p.nome, 'divindade', p.divindade, 'linhagem', p.linhagem,
      'jogador', coalesce(pf.discord_usuario, ''), 'meu', p.jogador_id = auth.uid(),
      'sincronizada', r.personagem_id is not null, 'atualizado_em', r.atualizado_em,
      'nivel', r.nivel, 'foto', r.foto,
      'efeitos', coalesce(r.efeitos, '[]'::jsonb),
      'pendentes', (select count(*) from public.party_ajustes a where a.personagem_id = p.id and a.aplicado_em is null),
      'hp_pct', public.party_degrau(public.party_atual(p.id, 'hp'), r.hp_max),
      'en_pct', public.party_degrau(public.party_atual(p.id, 'en'), r.en_max),
      'san_pct', case when r.personagem_id is null then null else public.party_degrau(public.party_atual(p.id, 'san'), 100) end
    ) || case when papel = 'mestre' or p.jogador_id = auth.uid() then jsonb_build_object(
      'hp', public.party_atual(p.id, 'hp'), 'hp_max', r.hp_max,
      'en', public.party_atual(p.id, 'en'), 'en_max', r.en_max,
      'san', public.party_atual(p.id, 'san')) else '{}'::jsonb end as c
    from public.party_membros pm
    join public.personagens p on p.id = pm.personagem_id and p.excluido_em is null
    left join public.perfis pf on pf.id = p.jogador_id
    left join public.party_resumos r on r.personagem_id = p.id
    where pm.mesa_id = mesa) x;
  select coalesce(jsonb_agg(e order by (e->>'pos')::int), '[]'::jsonb) into ini from (
    select jsonb_build_object(
      'id', i.id, 'pos', array_position(public.party_ini_ordem(mesa), i.id), 'personagem_id', i.personagem_id,
      'nome', coalesce(p.nome, i.nome), 'valor', i.valor, 'inimigo', i.inimigo, 'oculto', i.oculto,
      'meu', p.jogador_id = auth.uid(),
      'hp_pct', case when i.inimigo then public.party_degrau(i.hp, i.hp_max) end,
      'duracoes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'nome', d.nome, 'rodadas', d.rodadas) order by d.id), '[]'::jsonb) from public.party_duracoes d where d.entrada_id = i.id)
    ) || case when papel = 'mestre' and i.inimigo then jsonb_build_object('hp', i.hp, 'hp_max', i.hp_max) else '{}'::jsonb end as e
    from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id
    where i.mesa_id = mesa and (papel = 'mestre' or not i.oculto)) y;
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'personagem_id', c.personagem_id, 'personagem', coalesce(p.nome, ''), 'titulo', c.titulo,
           'subtitulo', c.subtitulo, 'texto', c.texto, 'custo', c.custo, 'arte', c.arte, 'criado_em', c.criado_em,
           'meu', p.jogador_id = auth.uid()) order by c.id desc), '[]'::jsonb) into mesa_cartas
    from (select * from public.party_cartas x where x.mesa_id = mesa order by x.id desc limit 12) c left join public.personagens p on p.id = c.personagem_id;
  return jsonb_build_object('id', m.id, 'nome', m.nome, 'cena', m.cena, 'papel', papel, 'eu', auth.uid(), 'cartas', cartas,
    'rodada', m.rodada, 'ini_aberta', m.ini_aberta,
    'turno', case when m.turno is null then null when papel = 'mestre' or not coalesce((select i.oculto from public.party_iniciativa i where i.id = m.turno), false) then m.turno else -1 end,
    'iniciativa', ini, 'mesa_cartas', mesa_cartas);
end $$;

-- O Mestre abre (ou fecha) a coleta: enquanto aberta, a rolagem "Iniciativa" da ficha entra na ordem.
create or replace function public.party_ini_abrir(mesa uuid, aberta boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare antes boolean;
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre pede iniciativa.'; end if;
  select x.ini_aberta into antes from public.party_mesas x where x.id = mesa for update;
  if antes is not distinct from coalesce(aberta, false) then return; end if;
  update public.party_mesas x set ini_aberta = coalesce(aberta, false) where x.id = mesa;
  insert into public.party_acta (mesa_id, autor_id, tipo, texto)
  values (mesa, auth.uid(), 'entrada', case when aberta then 'O Mestre pediu iniciativa: role Iniciativa na ficha.' else 'Iniciativa fechada.' end);
end $$;

revoke execute on function public.party_ini_abrir(uuid, boolean) from public, anon;
grant execute on function public.party_ini_abrir(uuid, boolean) to authenticated;


-- ---------------------------------------------------------------------------
-- 11.3 Contubernium: condições na iniciativa.
-- A duração ganha "condicao" (id da condição do Core) e "fim": por rodadas,
-- até o início do próximo turno de quem carrega, ou até alguém tirar.
-- Condição do Core em personagem de jogador vai para a ficha pela fila de ajustes.
-- ---------------------------------------------------------------------------
alter table public.party_duracoes add column if not exists condicao text;
alter table public.party_duracoes add column if not exists fim text not null default 'rodadas';
alter table public.party_duracoes add column if not exists personagem_id uuid references public.personagens(id) on delete set null;
alter table public.party_duracoes alter column rodadas drop not null;
alter table public.party_duracoes drop constraint if exists party_duracoes_fim_check;
alter table public.party_duracoes add constraint party_duracoes_fim_check
  check (fim in ('rodadas', 'inicio', 'manual') and (fim <> 'rodadas' or rodadas is not null) and (condicao is null or char_length(condicao) <= 40));

alter table public.party_ajustes add column if not exists condicao text;
alter table public.party_ajustes add column if not exists ligar boolean;
alter table public.party_ajustes drop constraint if exists party_ajustes_campo_check;
alter table public.party_ajustes drop constraint if exists party_ajustes_delta_check;
alter table public.party_ajustes add constraint party_ajustes_campo_check check (campo in ('hp', 'en', 'san', 'cond'));
alter table public.party_ajustes add constraint party_ajustes_delta_check
  check (delta between -100000 and 100000 and (delta <> 0 or campo = 'cond') and (campo <> 'cond' or (condicao is not null and ligar is not null)));

-- Liga/desliga a condição na ficha do jogador. Só manda "desligar" quando não sobra
-- outra marca da mesma condição no mesmo personagem.
create or replace function public.party_duracoes_ficha() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if tg_op = 'INSERT' then r := new; else r := old; end if;
  if r.condicao is null or r.personagem_id is null then return null; end if;
  if not exists (select 1 from public.party_mesas m where m.id = r.mesa_id) then return null; end if;
  if exists (select 1 from public.party_duracoes x where x.personagem_id = r.personagem_id and x.condicao = r.condicao and x.id <> r.id) then return null; end if;
  insert into public.party_ajustes (mesa_id, personagem_id, campo, delta, autor_id, condicao, ligar)
  values (r.mesa_id, r.personagem_id, 'cond', 0, auth.uid(), r.nome, tg_op = 'INSERT');
  return null;
end $$;
drop trigger if exists party_duracoes_ficha on public.party_duracoes;
create trigger party_duracoes_ficha after insert or delete on public.party_duracoes
  for each row execute function public.party_duracoes_ficha();

-- Qualquer um da mesa marca condição numa entrada que enxerga (inimigo oculto: só o Mestre).
create or replace function public.party_condicao_adicionar(entrada bigint, nome text, condicao text default null, fim text default 'rodadas', rodadas int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e record; papel text; rot text; quando text;
begin
  select i.*, coalesce(p.nome, i.nome) as rotulo into e from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id where i.id = entrada;
  if not found then raise exception 'Entrada não encontrada.'; end if;
  papel := public.party_papel(e.mesa_id);
  if papel is null or (e.oculto and papel <> 'mestre') then raise exception 'Você não pode marcar condição aqui.'; end if;
  if char_length(btrim(coalesce(nome, ''))) = 0 then raise exception 'Escolha a condição.'; end if;
  if fim not in ('rodadas', 'inicio', 'manual') then raise exception 'Fim inválido.'; end if;
  if fim = 'rodadas' and (rodadas is null or rodadas not between 1 and 99) then raise exception 'Informe de 1 a 99 rodadas.'; end if;
  if (select count(*) from public.party_duracoes x where x.entrada_id = entrada) >= 12 then raise exception 'Limite de 12 marcas por entrada.'; end if;
  rot := left(btrim(nome), 60);
  insert into public.party_duracoes (mesa_id, entrada_id, nome, rodadas, autor_id, condicao, fim, personagem_id)
  values (e.mesa_id, entrada, rot, case when fim = 'rodadas' then rodadas end, auth.uid(), nullif(left(btrim(coalesce(condicao, '')), 40), ''), fim, e.personagem_id);
  if not e.oculto then
    quando := case fim when 'rodadas' then ' (' || rodadas || case when rodadas = 1 then ' rodada)' else ' rodadas)' end
                       when 'inicio' then ' (até o início do próximo turno)' else '' end;
    insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, texto)
    values (e.mesa_id, auth.uid(), e.personagem_id, 'entrada', e.rotulo || ': ' || rot || quando || '.');
  end if;
end $$;

-- Tira: o Mestre, quem marcou ou o dono da entrada.
create or replace function public.party_duracao_remover(duracao bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare d record;
begin
  select * into d from public.party_duracoes x where x.id = duracao;
  if not found or not (public.party_ini_pode(d.entrada_id) or (d.autor_id = auth.uid() and public.party_papel(d.mesa_id) is not null)) then
    raise exception 'Você não pode tirar esta marca.';
  end if;
  delete from public.party_duracoes x where x.id = duracao;
end $$;

-- Fim do turno: desconta as marcas por rodadas de quem estava na vez; no início do turno
-- seguinte, caem as marcas "até o início do próximo turno" de quem passa a agir.
create or replace function public.party_ini_avancar(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; ids bigint[]; pos int; prox bigint; nova int; d record; atual record; seguinte record;
begin
  select * into m from public.party_mesas x where x.id = mesa for update;
  if not found or public.party_papel(mesa) is null then raise exception 'Você não está nesta mesa.'; end if;
  if m.rodada = 0 then raise exception 'O combate não começou.'; end if;
  if public.party_papel(mesa) <> 'mestre' and not (m.turno is not null and public.party_ini_pode(m.turno)) then
    raise exception 'Só o Mestre ou quem está na vez passa o turno.';
  end if;
  ids := public.party_ini_ordem(mesa);
  if cardinality(ids) = 0 then raise exception 'Ninguém na iniciativa.'; end if;
  select i.*, coalesce(p.nome, i.nome) as rotulo into atual from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id where i.id = m.turno;
  if found then
    for d in delete from public.party_duracoes x where x.entrada_id = m.turno and x.fim = 'rodadas' and x.rodadas <= 1 returning x.nome loop
      if not atual.oculto then
        insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', d.nome || ' terminou (' || atual.rotulo || ').');
      end if;
    end loop;
    update public.party_duracoes x set rodadas = x.rodadas - 1 where x.entrada_id = m.turno and x.fim = 'rodadas';
  end if;
  pos := array_position(ids, m.turno);
  nova := m.rodada;
  if pos is null or pos >= cardinality(ids) then
    prox := ids[1];
    if pos is not null then nova := m.rodada + 1; end if;
  else prox := ids[pos + 1]; end if;
  update public.party_mesas x set turno = prox, rodada = nova where x.id = mesa;
  if nova <> m.rodada then
    insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', 'Rodada ' || nova || '.');
  end if;
  perform public.party_ini_inicio_turno(prox);
end $$;

-- Início do turno de uma entrada: caem as marcas "até o início do próximo turno".
create or replace function public.party_ini_inicio_turno(entrada bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare e record; d record;
begin
  select i.*, coalesce(p.nome, i.nome) as rotulo into e from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id where i.id = entrada;
  if not found then return; end if;
  for d in delete from public.party_duracoes x where x.entrada_id = entrada and x.fim = 'inicio' returning x.nome loop
    if not e.oculto then
      insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (e.mesa_id, auth.uid(), 'entrada', d.nome || ' terminou (' || e.rotulo || ').');
    end if;
  end loop;
end $$;

create or replace function public.party_ajustes_pendentes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'personagem_id', a.personagem_id, 'campo', a.campo, 'delta', a.delta, 'condicao', a.condicao, 'ligar', a.ligar) order by a.id), '[]'::jsonb)
  from public.party_ajustes a join public.personagens p on p.id = a.personagem_id
  where a.aplicado_em is null and p.jogador_id = auth.uid();
$$;

create or replace function public.party_marcar_aplicados(ids jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  with marcados as (
    update public.party_ajustes a set aplicado_em = now()
    from public.personagens p
    where a.id in (select (x #>> '{}')::bigint from jsonb_array_elements(case when jsonb_typeof(ids) = 'array' then ids else '[]'::jsonb end) x)
      and a.aplicado_em is null and p.id = a.personagem_id and p.jogador_id = auth.uid()
    returning a.id, a.personagem_id, a.campo, a.delta, a.condicao, a.ligar)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'personagem_id', personagem_id, 'campo', campo, 'delta', delta, 'condicao', condicao, 'ligar', ligar) order by id), '[]'::jsonb) from marcados;
$$;
create or replace function public.party_ini_iniciar(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ids bigint[];
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre começa o combate.'; end if;
  ids := public.party_ini_ordem(mesa);
  if cardinality(ids) = 0 then raise exception 'Ninguém na iniciativa ainda.'; end if;
  update public.party_mesas m set rodada = 1, turno = ids[1], ini_aberta = false where m.id = mesa;
  insert into public.party_acta (mesa_id, autor_id, tipo, texto) values (mesa, auth.uid(), 'entrada', 'Combate começou · Rodada 1.');
  perform public.party_ini_inicio_turno(ids[1]);
end $$;

create or replace function public.party_estado(mesa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa); m record; cartas jsonb; ini jsonb; mesa_cartas jsonb;
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  select * into m from public.party_mesas x where x.id = mesa;
  select coalesce(jsonb_agg(c order by c->>'nome'), '[]'::jsonb) into cartas from (
    select jsonb_build_object(
      'id', p.id, 'nome', p.nome, 'divindade', p.divindade, 'linhagem', p.linhagem,
      'jogador', coalesce(pf.discord_usuario, ''), 'meu', p.jogador_id = auth.uid(),
      'sincronizada', r.personagem_id is not null, 'atualizado_em', r.atualizado_em,
      'nivel', r.nivel, 'foto', r.foto,
      'efeitos', coalesce(r.efeitos, '[]'::jsonb),
      'pendentes', (select count(*) from public.party_ajustes a where a.personagem_id = p.id and a.aplicado_em is null),
      'hp_pct', public.party_degrau(public.party_atual(p.id, 'hp'), r.hp_max),
      'en_pct', public.party_degrau(public.party_atual(p.id, 'en'), r.en_max),
      'san_pct', case when r.personagem_id is null then null else public.party_degrau(public.party_atual(p.id, 'san'), 100) end
    ) || case when papel = 'mestre' or p.jogador_id = auth.uid() then jsonb_build_object(
      'hp', public.party_atual(p.id, 'hp'), 'hp_max', r.hp_max,
      'en', public.party_atual(p.id, 'en'), 'en_max', r.en_max,
      'san', public.party_atual(p.id, 'san')) else '{}'::jsonb end as c
    from public.party_membros pm
    join public.personagens p on p.id = pm.personagem_id and p.excluido_em is null
    left join public.perfis pf on pf.id = p.jogador_id
    left join public.party_resumos r on r.personagem_id = p.id
    where pm.mesa_id = mesa) x;
  select coalesce(jsonb_agg(e order by (e->>'pos')::int), '[]'::jsonb) into ini from (
    select jsonb_build_object(
      'id', i.id, 'pos', array_position(public.party_ini_ordem(mesa), i.id), 'personagem_id', i.personagem_id,
      'nome', coalesce(p.nome, i.nome), 'valor', i.valor, 'inimigo', i.inimigo, 'oculto', i.oculto,
      'meu', p.jogador_id = auth.uid(),
      'hp_pct', case when i.inimigo then public.party_degrau(i.hp, i.hp_max) end,
      'duracoes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'nome', d.nome, 'rodadas', d.rodadas, 'condicao', d.condicao, 'fim', d.fim, 'minha', d.autor_id = auth.uid()) order by d.id), '[]'::jsonb) from public.party_duracoes d where d.entrada_id = i.id)
    ) || case when papel = 'mestre' and i.inimigo then jsonb_build_object('hp', i.hp, 'hp_max', i.hp_max) else '{}'::jsonb end as e
    from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id
    where i.mesa_id = mesa and (papel = 'mestre' or not i.oculto)) y;
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'personagem_id', c.personagem_id, 'personagem', coalesce(p.nome, ''), 'titulo', c.titulo,
           'subtitulo', c.subtitulo, 'texto', c.texto, 'custo', c.custo, 'arte', c.arte, 'criado_em', c.criado_em,
           'meu', p.jogador_id = auth.uid()) order by c.id desc), '[]'::jsonb) into mesa_cartas
    from (select * from public.party_cartas x where x.mesa_id = mesa order by x.id desc limit 12) c left join public.personagens p on p.id = c.personagem_id;
  return jsonb_build_object('id', m.id, 'nome', m.nome, 'cena', m.cena, 'papel', papel, 'eu', auth.uid(), 'cartas', cartas,
    'rodada', m.rodada, 'ini_aberta', m.ini_aberta,
    'turno', case when m.turno is null then null when papel = 'mestre' or not coalesce((select i.oculto from public.party_iniciativa i where i.id = m.turno), false) then m.turno else -1 end,
    'iniciativa', ini, 'mesa_cartas', mesa_cartas);
end $$;

revoke execute on function public.party_duracoes_ficha(), public.party_ini_inicio_turno(bigint) from public, anon, authenticated;
revoke execute on function public.party_condicao_adicionar(bigint, text, text, text, int) from public, anon;
grant execute on function public.party_condicao_adicionar(bigint, text, text, text, int) to authenticated;

-- =====================================================================
-- 12. Cartão do personagem com link público (30/11/2026)
--    O jogador publica a imagem do cartão (montada na ficha) e ganha um link
--    …/cartao.html?c=<código>. Público: só código, nome, versão e data; a imagem
--    fica no bucket público "cartoes" como <código>.png. Só o dono do personagem
--    publica, troca ou tira. Nada da ficha vai para cá além da própria imagem.
-- =====================================================================
create table if not exists public.cartoes (
  codigo text primary key check (codigo ~ '^[a-f0-9]{12}$'),
  personagem_id uuid not null unique references public.personagens(id) on delete cascade,
  jogador_id uuid not null references public.perfis(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  versao integer not null default 1,
  atualizado_em timestamptz not null default now()
);
alter table public.cartoes enable row level security;
drop policy if exists "cartoes: ver" on public.cartoes;
create policy "cartoes: ver" on public.cartoes for select to anon, authenticated using (true);
-- Leitura pública só destas colunas (personagem e jogador não aparecem para ninguém).
revoke all on public.cartoes from public, anon, authenticated;
grant select (codigo, nome, versao, atualizado_em) on public.cartoes to anon, authenticated;

-- Publica (ou atualiza) o cartão de um personagem do próprio jogador. Devolve código e versão.
create or replace function public.cartao_publicar(personagem uuid, nome text)
returns table (codigo text, versao integer)
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  if auth.uid() is null or not public.eh_membro() then raise exception 'Entre com a conta da Duodécima para publicar o cartão.' using errcode = '42501'; end if;
  select x.id, x.jogador_id, x.excluido_em into p from public.personagens x where x.id = personagem;
  if not found or p.jogador_id is distinct from auth.uid() or p.excluido_em is not null then
    raise exception 'Este personagem não é seu.' using errcode = '42501';
  end if;
  return query
    insert into public.cartoes as c (codigo, personagem_id, jogador_id, nome)
    values (substr(md5(gen_random_uuid()::text), 1, 12), personagem, auth.uid(), left(btrim(cartao_publicar.nome), 80))
    on conflict (personagem_id) do update set nome = excluded.nome, versao = c.versao + 1, atualizado_em = now()
    returning c.codigo, c.versao;
end $$;

-- O cartão do meu personagem (para a ficha saber se já há link).
create or replace function public.cartao_meu(personagem uuid)
returns table (codigo text, versao integer, atualizado_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.codigo, c.versao, c.atualizado_em from public.cartoes c
   where c.personagem_id = personagem and c.jogador_id = auth.uid();
$$;

-- Tira o link. Devolve o código para o site apagar a imagem.
create or replace function public.cartao_tirar(personagem uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare cod text;
begin
  delete from public.cartoes c where c.personagem_id = personagem and c.jogador_id = auth.uid() returning c.codigo into cod;
  return cod;
end $$;

revoke execute on function public.cartao_publicar(uuid, text), public.cartao_meu(uuid), public.cartao_tirar(uuid) from public, anon;
grant execute on function public.cartao_publicar(uuid, text), public.cartao_meu(uuid), public.cartao_tirar(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cartoes', 'cartoes', true, 1572864, array['image/png', 'image/webp', 'image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Só quem tem o código (o dono do cartão) envia, troca ou apaga <código>.png.
create or replace function public.cartao_dono_do_arquivo(arquivo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cartoes c where c.jogador_id = auth.uid() and arquivo = c.codigo || '.png');
$$;
revoke execute on function public.cartao_dono_do_arquivo(text) from public, anon;
grant execute on function public.cartao_dono_do_arquivo(text) to authenticated;
drop policy if exists "cartoes: ver o seu" on storage.objects;
create policy "cartoes: ver o seu" on storage.objects for select to authenticated
  using (bucket_id = 'cartoes' and (select public.cartao_dono_do_arquivo(name)));
drop policy if exists "cartoes: enviar" on storage.objects;
create policy "cartoes: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'cartoes' and (select public.cartao_dono_do_arquivo(name)));
drop policy if exists "cartoes: trocar" on storage.objects;
create policy "cartoes: trocar" on storage.objects for update to authenticated
  using (bucket_id = 'cartoes' and (select public.cartao_dono_do_arquivo(name)))
  with check (bucket_id = 'cartoes' and (select public.cartao_dono_do_arquivo(name)));
drop policy if exists "cartoes: apagar" on storage.objects;
create policy "cartoes: apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'cartoes' and (select public.cartao_dono_do_arquivo(name)));

-- =====================================================================
-- 12.1 iMessage: tema da conversa guardado no perfil (30/11/2026)
--    Cada perfil escolhe o tema que VÊ no iMessage (não muda nada para o contato).
--    Antes ficava só no aparelho; agora acompanha o perfil em qualquer aparelho.
-- =====================================================================
alter table public.imsg_perfis add column if not exists tema text not null default 'legiao';
alter table public.imsg_perfis drop constraint if exists imsg_perfis_tema_valido;
alter table public.imsg_perfis add constraint imsg_perfis_tema_valido
  check (tema in ('legiao', 'noite', 'papiro', 'mar', 'bosque', 'violeta', 'rosa', 'lavanda', 'rose', 'ouro'));

create or replace function public.imsg_definir_tema(perfil uuid, tema text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  update public.imsg_perfis set tema = imsg_definir_tema.tema, atualizado_em = now() where id = perfil;
end $$;
revoke execute on function public.imsg_definir_tema(uuid, text) from public, anon;
grant execute on function public.imsg_definir_tema(uuid, text) to authenticated;

create or replace function public.imsg_meus() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.imsg_exigir_membro();
  return jsonb_build_object(
    'perfis', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ip.id, 'personagem_id', ip.personagem_id, 'personagem', pe.nome,
               'nome', ip.nome, 'recado', ip.recado, 'cor', ip.cor, 'chave', ip.chave, 'foto', ip.foto,
               'tema', ip.tema,
               'ativo', pe.excluido_em is null,
               'nao_lidas', public.imsg_nao_lidas_de(ip.id) + public.imsg_nao_lidas_grupos_de(ip.id))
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


-- ---------------------------------------------------------------------------
-- 11.4 Contubernium: cartão de rolagem, alvo e "aplicar dano".
-- A ficha manda a conta da rolagem (partes, crítico, arma, alvo) como cartão.
-- Rolagem com alvo vira botão de aplicar (Mestre ou dono do alvo), uma vez só.
-- ---------------------------------------------------------------------------

-- Alvo de uma rolagem: entrada da iniciativa nesta mesa (inimigo oculto, só o Mestre).
create or replace function public.party_alvo_json(mesa uuid, entrada bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e record; papel text := public.party_papel(mesa);
begin
  if entrada is null then return null; end if;
  select i.id, i.oculto, i.inimigo, i.personagem_id, coalesce(p.nome, i.nome) as nome into e
  from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id
  where i.id = entrada and i.mesa_id = mesa;
  if not found then return null; end if;
  if e.oculto and papel is distinct from 'mestre' then return null; end if;
  return jsonb_build_object('entrada', e.id, 'nome', e.nome, 'inimigo', e.inimigo);
end $$;

create or replace function public.party_registrar_cartao(personagem uuid, rotulo text, total int, modo text default 'publica', cartao jsonb default '{}'::jsonb, alvo bigint default null) returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0; mesa uuid; c jsonb; a jsonb;
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha registra rolagens dela.';
  end if;
  if modo not in ('publica', 'mestre', 'cega', 'propria') then raise exception 'Modo inválido.'; end if;
  if total is null or total not between -1000 and 100000 then raise exception 'Total inválido.'; end if;
  if jsonb_typeof(cartao) is distinct from 'object' or char_length(cartao::text) > 6000 then raise exception 'Cartão inválido.'; end if;
  c := (cartao - 'alvo' - 'total') || jsonb_build_object('total', total);
  for mesa in select pm.mesa_id from public.party_membros pm join public.party_mesas m on m.id = pm.mesa_id
              where pm.personagem_id = personagem and m.arquivada_em is null loop
    if public.party_papel(mesa) is null then continue; end if;
    a := public.party_alvo_json(mesa, alvo);
    insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, modo, origem, texto, dados)
    values (mesa, auth.uid(), personagem, 'rolagem', modo, 'ficha', left(btrim(coalesce(rotulo, '')), 80),
            case when a is null then c else c || jsonb_build_object('alvo', a) end);
    if (c->>'tipo' = 'iniciativa' or btrim(coalesce(rotulo, '')) ~* '^iniciativa')
       and (select m.ini_aberta from public.party_mesas m where m.id = mesa) and total between -99 and 999 then
      insert into public.party_iniciativa (mesa_id, personagem_id, valor) values (mesa, personagem, total)
      on conflict (mesa_id, personagem_id) where personagem_id is not null do update set valor = excluded.valor;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Rolador da mesa: agora com alvo opcional.
drop function if exists public.party_rolar(uuid, text, text, text, uuid);
create or replace function public.party_rolar(mesa uuid, expressao text, rotulo text default '', modo text default 'publica', personagem uuid default null, alvo bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa); res jsonb; a jsonb;
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  if modo not in ('publica', 'mestre', 'cega', 'propria') then raise exception 'Modo inválido.'; end if;
  if personagem is not null and not exists (select 1 from public.party_membros pm join public.personagens p on p.id = pm.personagem_id
      where pm.mesa_id = mesa and pm.personagem_id = personagem and (p.jogador_id = auth.uid() or papel = 'mestre')) then
    raise exception 'Personagem fora da mesa.';
  end if;
  res := public.party_sortear(expressao);
  a := public.party_alvo_json(mesa, alvo);
  if a is not null then res := res || jsonb_build_object('alvo', a); end if;
  insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, modo, texto, dados)
  values (mesa, auth.uid(), personagem, 'rolagem', modo, left(btrim(coalesce(rotulo, '')), 80), res);
  return res;
end $$;

-- Aplica o total da rolagem no alvo: fator 1 (dano), 0.5 (metade), 2 (dobro) ou -1 (cura).
-- Só uma vez por rolagem. Personagem de jogador: vai pela fila de ajustes; inimigo: muda o HP dele.
create or replace function public.party_cartao_aplicar(acta bigint, fator numeric default 1) returns int
language plpgsql security definer set search_path = '' as $$
declare a record; e record; papel text; total int; v int; delta int; nomep text; rot text;
begin
  select * into a from public.party_acta x where x.id = acta and x.tipo = 'rolagem' for update;
  if not found then raise exception 'Rolagem não encontrada.'; end if;
  papel := public.party_papel(a.mesa_id);
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  if a.dados ? 'aplicado' then raise exception 'Esta rolagem já foi aplicada.'; end if;
  if fator not in (1, 0.5, 2, -1) then raise exception 'Fator inválido.'; end if;
  if jsonb_typeof(a.dados->'total') is distinct from 'number' then raise exception 'Rolagem com repetições: aplique à mão.'; end if;
  select i.*, coalesce(p.nome, i.nome) as rotulo, p.jogador_id into e
  from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id
  where i.id = (a.dados->'alvo'->>'entrada')::bigint and i.mesa_id = a.mesa_id;
  if not found then raise exception 'O alvo não está mais na iniciativa.'; end if;
  if papel <> 'mestre' and e.jogador_id is distinct from auth.uid() then raise exception 'Só o Mestre ou o dono do alvo aplicam.'; end if;
  total := (a.dados->>'total')::int;
  v := floor(greatest(total, 0) * abs(fator))::int;
  if v <= 0 then raise exception 'Nada para aplicar.'; end if;
  delta := case when fator < 0 then v else -v end;
  rot := coalesce(nullif(a.texto, ''), 'rolagem');
  if e.personagem_id is not null then
    if not exists (select 1 from public.party_resumos r where r.personagem_id = e.personagem_id) then raise exception 'A ficha do alvo ainda não foi sincronizada.'; end if;
    insert into public.party_ajustes (mesa_id, personagem_id, campo, delta, autor_id) values (a.mesa_id, e.personagem_id, 'hp', delta, auth.uid());
    insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, texto, dados)
    values (a.mesa_id, auth.uid(), e.personagem_id, 'ajuste', e.rotulo || case when delta < 0 then ' sofreu dano.' else ' recuperou HP.' end,
            jsonb_build_object('campo', 'hp', 'delta', delta, 'motivo', left(rot, 120)));
  else
    if e.hp_max is null then raise exception 'Este inimigo não tem HP marcado.'; end if;
    update public.party_iniciativa x set hp = greatest(0, least(x.hp_max, coalesce(x.hp, x.hp_max) + delta)) where x.id = e.id;
    if not e.oculto then
      insert into public.party_acta (mesa_id, autor_id, tipo, texto, dados)
      values (a.mesa_id, auth.uid(), 'ajuste', e.rotulo || case when delta < 0 then ' sofreu dano.' else ' recuperou HP.' end,
              jsonb_build_object('campo', 'hp', 'delta', delta, 'motivo', left(rot, 120)));
    end if;
  end if;
  update public.party_acta x set dados = x.dados || jsonb_build_object('aplicado', delta) where x.id = acta;
  return delta;
end $$;

revoke execute on function public.party_alvo_json(uuid, bigint) from public, anon, authenticated;
revoke execute on function public.party_registrar_cartao(uuid, text, int, text, jsonb, bigint), public.party_rolar(uuid, text, text, text, uuid, bigint),
  public.party_cartao_aplicar(bigint, numeric) from public, anon;
grant execute on function public.party_registrar_cartao(uuid, text, int, text, jsonb, bigint), public.party_rolar(uuid, text, text, text, uuid, bigint),
  public.party_cartao_aplicar(bigint, numeric) to authenticated;


-- ---------------------------------------------------------------------------
-- 11.5 Mesa: conversa na Acta, carta inteira com a imagem do jogador e
-- condições da ficha aparecendo (e saindo) na mesa.
-- ---------------------------------------------------------------------------

-- Conversa: qualquer um da mesa fala na Acta, como um personagem seu ou como si mesmo.
alter table public.party_acta drop constraint if exists party_acta_tipo_check;
alter table public.party_acta add constraint party_acta_tipo_check check (tipo in ('rolagem', 'ajuste', 'aviso', 'entrada', 'fala'));

create or replace function public.party_falar(mesa uuid, texto text, personagem uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa);
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  if char_length(btrim(coalesce(texto, ''))) = 0 then raise exception 'Mensagem vazia.'; end if;
  if personagem is not null and not exists (select 1 from public.party_membros pm join public.personagens p on p.id = pm.personagem_id
      where pm.mesa_id = mesa and pm.personagem_id = personagem and (p.jogador_id = auth.uid() or papel = 'mestre')) then
    raise exception 'Personagem fora da mesa.';
  end if;
  if (select count(*) from public.party_acta a where a.mesa_id = mesa and a.autor_id = auth.uid() and a.tipo = 'fala'
      and a.criado_em > now() - interval '1 minute') >= 20 then
    raise exception 'Muitas mensagens em pouco tempo. Espere um pouco.';
  end if;
  insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, texto) values (mesa, auth.uid(), personagem, 'fala', left(btrim(texto), 500));
end $$;

-- Cartas: texto maior (todas as estacas) e a imagem que o jogador pôs na habilidade (reduzida).
alter table public.party_cartas drop constraint if exists party_cartas_arte_check;
alter table public.party_cartas drop constraint if exists party_cartas_texto_check;
alter table public.party_cartas add constraint party_cartas_arte_check
  check (arte = '' or (char_length(arte) <= 300 and arte ~ '^(https://|assets/)') or (char_length(arte) <= 48000 and arte ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$'));
alter table public.party_cartas add constraint party_cartas_texto_check check (char_length(texto) <= 8000);

create or replace function public.party_mostrar_carta(personagem uuid, titulo text, subtitulo text default '', texto text default '', custo text default '', arte text default '') returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0; mesa uuid; a text := coalesce(arte, '');
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha mostra cartas dela.';
  end if;
  if char_length(btrim(coalesce(titulo, ''))) = 0 then raise exception 'Carta sem nome.'; end if;
  a := case when char_length(a) <= 300 and a ~ '^(https://|assets/)' then a
            when char_length(a) <= 48000 and a ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$' then a
            else '' end;
  for mesa in select pm.mesa_id from public.party_membros pm join public.party_mesas m on m.id = pm.mesa_id
              where pm.personagem_id = personagem and m.arquivada_em is null loop
    if public.party_papel(mesa) is null then continue; end if;
    insert into public.party_cartas (mesa_id, personagem_id, autor_id, titulo, subtitulo, texto, custo, arte)
    values (mesa, personagem, auth.uid(), left(btrim(titulo), 80), left(coalesce(subtitulo, ''), 120), left(coalesce(texto, ''), 8000), left(coalesce(custo, ''), 40), a);
    delete from public.party_cartas x where x.mesa_id = mesa and x.id not in (select y.id from public.party_cartas y where y.mesa_id = mesa order by y.id desc limit 30);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Condições da ficha: o resumo publicado pela ficha passa a levar a lista de condições.
-- A ficha é a fonte: condição do Core que ela não tem mais sai da mesa — mas só quando
-- não há nada da mesa ainda a caminho da ficha (para não apagar o que acabou de ser marcado).
alter table public.party_resumos add column if not exists condicoes jsonb not null default '[]'::jsonb;
alter table public.party_resumos drop constraint if exists party_resumos_condicoes_check;
alter table public.party_resumos add constraint party_resumos_condicoes_check check (jsonb_typeof(condicoes) = 'array' and pg_column_size(condicoes) < 4000);

drop function if exists public.party_publicar_resumo(uuid, int, int, int, int, int, jsonb);
create or replace function public.party_publicar_resumo(personagem uuid, hp int, hp_max int, en int, en_max int, san int,
  efeitos jsonb default '[]'::jsonb, condicoes jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare conds jsonb; d record; ent record;
begin
  if not exists (select 1 from public.personagens p where p.id = personagem and p.jogador_id = auth.uid() and p.excluido_em is null) then
    raise exception 'Só o dono da ficha publica o resumo.';
  end if;
  -- null = ficha antiga (sem a lista): mantém o que havia e não mexe nas marcas da mesa.
  if jsonb_typeof(condicoes) = 'array' then
    select coalesce(jsonb_agg(left(x #>> '{}', 40)), '[]'::jsonb) into conds
    from (select x from jsonb_array_elements(condicoes) x where jsonb_typeof(x) = 'string' limit 20) s;
  end if;
  insert into public.party_resumos as r (personagem_id, hp, hp_max, en, en_max, san, efeitos, condicoes, atualizado_em)
  values (personagem, greatest(0, least(hp, 100000)), greatest(0, least(hp_max, 100000)), greatest(0, least(en, 100000)), greatest(0, least(en_max, 100000)),
          greatest(0, least(san, 100)), case when jsonb_typeof(efeitos) = 'array' then efeitos else '[]'::jsonb end, coalesce(conds, '[]'::jsonb), now())
  on conflict (personagem_id) do update set hp = excluded.hp, hp_max = excluded.hp_max, en = excluded.en, en_max = excluded.en_max,
    san = excluded.san, efeitos = excluded.efeitos, condicoes = coalesce(conds, r.condicoes), atualizado_em = now();
  if conds is not null and not exists (select 1 from public.party_ajustes a where a.personagem_id = personagem and a.campo = 'cond' and a.aplicado_em is null) then
    for d in delete from public.party_duracoes x where x.personagem_id = personagem and x.condicao is not null and not (conds ? x.nome)
             returning x.mesa_id, x.entrada_id, x.nome loop
      select i.oculto, coalesce(p.nome, i.nome) as rotulo into ent from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id where i.id = d.entrada_id;
      if found and not ent.oculto then
        insert into public.party_acta (mesa_id, autor_id, personagem_id, tipo, texto)
        values (d.mesa_id, auth.uid(), personagem, 'entrada', d.nome || ' terminou (' || ent.rotulo || ', pela ficha).');
      end if;
    end loop;
  end if;
end $$;
create or replace function public.party_estado(mesa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare papel text := public.party_papel(mesa); m record; cartas jsonb; ini jsonb; mesa_cartas jsonb;
begin
  if papel is null then raise exception 'Você não está nesta mesa.'; end if;
  select * into m from public.party_mesas x where x.id = mesa;
  select coalesce(jsonb_agg(c order by c->>'nome'), '[]'::jsonb) into cartas from (
    select jsonb_build_object(
      'id', p.id, 'nome', p.nome, 'divindade', p.divindade, 'linhagem', p.linhagem,
      'jogador', coalesce(pf.discord_usuario, ''), 'meu', p.jogador_id = auth.uid(),
      'sincronizada', r.personagem_id is not null, 'atualizado_em', r.atualizado_em,
      'nivel', r.nivel, 'foto', r.foto,
      'efeitos', coalesce(r.efeitos, '[]'::jsonb), 'condicoes', coalesce(r.condicoes, '[]'::jsonb),
      'pendentes', (select count(*) from public.party_ajustes a where a.personagem_id = p.id and a.aplicado_em is null),
      'hp_pct', public.party_degrau(public.party_atual(p.id, 'hp'), r.hp_max),
      'en_pct', public.party_degrau(public.party_atual(p.id, 'en'), r.en_max),
      'san_pct', case when r.personagem_id is null then null else public.party_degrau(public.party_atual(p.id, 'san'), 100) end
    ) || case when papel = 'mestre' or p.jogador_id = auth.uid() then jsonb_build_object(
      'hp', public.party_atual(p.id, 'hp'), 'hp_max', r.hp_max,
      'en', public.party_atual(p.id, 'en'), 'en_max', r.en_max,
      'san', public.party_atual(p.id, 'san')) else '{}'::jsonb end as c
    from public.party_membros pm
    join public.personagens p on p.id = pm.personagem_id and p.excluido_em is null
    left join public.perfis pf on pf.id = p.jogador_id
    left join public.party_resumos r on r.personagem_id = p.id
    where pm.mesa_id = mesa) x;
  select coalesce(jsonb_agg(e order by (e->>'pos')::int), '[]'::jsonb) into ini from (
    select jsonb_build_object(
      'id', i.id, 'pos', array_position(public.party_ini_ordem(mesa), i.id), 'personagem_id', i.personagem_id,
      'nome', coalesce(p.nome, i.nome), 'valor', i.valor, 'inimigo', i.inimigo, 'oculto', i.oculto,
      'meu', p.jogador_id = auth.uid(),
      'hp_pct', case when i.inimigo then public.party_degrau(i.hp, i.hp_max) end,
      'duracoes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'nome', d.nome, 'rodadas', d.rodadas, 'condicao', d.condicao, 'fim', d.fim, 'minha', d.autor_id = auth.uid()) order by d.id), '[]'::jsonb) from public.party_duracoes d where d.entrada_id = i.id)
    ) || case when papel = 'mestre' and i.inimigo then jsonb_build_object('hp', i.hp, 'hp_max', i.hp_max) else '{}'::jsonb end as e
    from public.party_iniciativa i left join public.personagens p on p.id = i.personagem_id
    where i.mesa_id = mesa and (papel = 'mestre' or not i.oculto)) y;
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'personagem_id', c.personagem_id, 'personagem', coalesce(p.nome, ''), 'titulo', c.titulo,
           'subtitulo', c.subtitulo, 'texto', c.texto, 'custo', c.custo, 'arte', c.arte, 'criado_em', c.criado_em,
           'meu', p.jogador_id = auth.uid()) order by c.id desc), '[]'::jsonb) into mesa_cartas
    from (select * from public.party_cartas x where x.mesa_id = mesa order by x.id desc limit 12) c left join public.personagens p on p.id = c.personagem_id;
  return jsonb_build_object('id', m.id, 'nome', m.nome, 'cena', m.cena, 'papel', papel, 'eu', auth.uid(), 'cartas', cartas,
    'rodada', m.rodada, 'ini_aberta', m.ini_aberta,
    'turno', case when m.turno is null then null when papel = 'mestre' or not coalesce((select i.oculto from public.party_iniciativa i where i.id = m.turno), false) then m.turno else -1 end,
    'iniciativa', ini, 'mesa_cartas', mesa_cartas);
end $$;

revoke execute on function public.party_falar(uuid, text, uuid), public.party_publicar_resumo(uuid, int, int, int, int, int, jsonb, jsonb) from public, anon;
grant execute on function public.party_falar(uuid, text, uuid), public.party_publicar_resumo(uuid, int, int, int, int, int, jsonb, jsonb) to authenticated;


-- ---------------------------------------------------------------------------
-- 11.6 Mesa: apagar a mesa de vez (o Mestre dela ou um Dono). Leva junto membros,
-- Acta, iniciativa, condições, cartas e ajustes ainda não aplicados. As fichas não mudam.
-- ---------------------------------------------------------------------------
create or replace function public.party_apagar_mesa(mesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.party_papel(mesa) is distinct from 'mestre' then raise exception 'Só o Mestre da mesa (ou um Dono) apaga a mesa.'; end if;
  delete from public.party_mesas m where m.id = mesa;
end $$;
revoke execute on function public.party_apagar_mesa(uuid) from public, anon;
grant execute on function public.party_apagar_mesa(uuid) to authenticated;


-- =====================================================================
-- 14. iMessage: reações (11/12/2026)
-- =====================================================================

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
