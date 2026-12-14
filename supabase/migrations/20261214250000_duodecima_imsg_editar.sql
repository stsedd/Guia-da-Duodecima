-- iMessage: editar mensagem (14/12/2026).
-- Só quem mandou, até 15 minutos depois (como no iMessage e no WhatsApp). A mensagem ganha a marca
-- "editada" para todos. O texto original fica guardado (texto_original) para a Staff, se precisar.
-- Não dá para editar: mensagem apagada, chamar atenção, figurinha, aviso de sistema, conversa bloqueada.
-- A troca chega na hora pelo tempo real (UPDATE na própria linha da mensagem).

alter table public.imsg_mensagens add column if not exists editada_em timestamptz;
alter table public.imsg_mensagens add column if not exists texto_original text;
alter table public.imsg_grupo_mensagens add column if not exists editada_em timestamptz;
alter table public.imsg_grupo_mensagens add column if not exists texto_original text;

create or replace function public.imsg_editar(perfil uuid, mensagem bigint, grupo boolean, texto text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t text := coalesce(texto, '');
  antigo text; em timestamptz; apagada timestamptz; anexo uuid; autor uuid; tipo_m text; conv uuid; g uuid;
begin
  perform public.imsg_exigir_membro();
  perform public.imsg_perfil_meu(perfil);
  if grupo then
    select m.texto, m.criada_em, m.apagada_em, m.anexo_id, m.autor, m.tipo, m.grupo_id into antigo, em, apagada, anexo, autor, tipo_m, g
      from public.imsg_grupo_mensagens m where m.id = mensagem for update;
    if not found or autor is distinct from perfil or tipo_m = 'sistema' or not public.imsg_membro_ativo(g, perfil) then
      raise exception 'Só dá para editar as suas mensagens.' using errcode = '42501';
    end if;
  else
    select m.texto, m.criada_em, m.apagada_em, m.anexo_id, m.autor, m.conversa_id into antigo, em, apagada, anexo, autor, conv
      from public.imsg_mensagens m join public.imsg_conversas c on c.id = m.conversa_id
     where m.id = mensagem and c.bloqueada_por is null for update of m;
    if not found or autor <> perfil then raise exception 'Só dá para editar as suas mensagens.' using errcode = '42501'; end if;
  end if;
  if apagada is not null then raise exception 'Esta mensagem foi apagada.' using errcode = '22023'; end if;
  if now() - em > interval '15 minutes' then raise exception 'Só dá para editar até 15 minutos depois de enviar.' using errcode = '22023'; end if;
  if btrim(regexp_replace(antigo, '⟦resp:\d+⟧', '', 'g')) ~ '^⟦(chamar|figp?:[^⟧]+)⟧$' then
    raise exception 'Figurinhas e chamados não podem ser editados.' using errcode = '22023';
  end if;
  -- A resposta (⟦resp:N⟧ no começo) continua a mesma, seja qual for o texto novo.
  t := coalesce(substring(antigo from '^⟦resp:\d+⟧\n?'), '') || regexp_replace(t, '^⟦resp:\d+⟧\n?', '');
  if char_length(t) > 2000 then raise exception 'A mensagem passou de 2.000 caracteres.' using errcode = '22001'; end if;
  if char_length(btrim(regexp_replace(t, '^⟦resp:\d+⟧\n?', ''))) < 1 and anexo is null then
    raise exception 'A mensagem não pode ficar vazia. Para tirar, apague.' using errcode = '22023';
  end if;
  if t = antigo then return jsonb_build_object('id', mensagem, 'texto', t, 'editada', false); end if;
  if grupo then
    update public.imsg_grupo_mensagens m set texto = t, editada_em = now(), texto_original = coalesce(m.texto_original, antigo) where m.id = mensagem;
  else
    update public.imsg_mensagens m set texto = t, editada_em = now(), texto_original = coalesce(m.texto_original, antigo) where m.id = mensagem;
  end if;
  return jsonb_build_object('id', mensagem, 'texto', t, 'editada', true);
end $$;
revoke execute on function public.imsg_editar(uuid, bigint, boolean, text) from public, anon;
grant execute on function public.imsg_editar(uuid, bigint, boolean, text) to authenticated;

-- As listas de mensagens passam a dizer se foi editada.
do $$
begin
  execute replace(pg_get_functiondef('public.imsg_mensagens_de(uuid,uuid,bigint)'::regprocedure),
    '''apagada'', m.apagada_em is not null', '''apagada'', m.apagada_em is not null, ''editada'', m.editada_em is not null');
  execute replace(pg_get_functiondef('public.imsg_grupo_mensagens_de(uuid,uuid,bigint)'::regprocedure),
    '''apagada'', m.apagada_em is not null', '''apagada'', m.apagada_em is not null, ''editada'', m.editada_em is not null');
end $$;
