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
