-- Fotos do iMessage e da Acta Diurna: o limite por foto passa de 300 KB para 1 MB (29/12/2026).
-- As fotos chegavam com pouca definição porque eram espremidas para caber em 300 KB. A cota total do
-- armazenamento (imsg_cota_anexos, 9 GB no R2), os limites por tempo e as permissões não mudam.
-- Só troca o número dentro das duas funções de reserva; o resto delas fica exatamente como está no banco.
begin;

alter table public.imsg_anexos drop constraint imsg_anexos_bytes_check;
alter table public.imsg_anexos add constraint imsg_anexos_bytes_check check (bytes between 1 and 1048576);
alter table public.acta_midias drop constraint acta_midias_bytes_check;
alter table public.acta_midias add constraint acta_midias_bytes_check check (bytes between 1 and 1048576);

do $$
declare f regprocedure; d text;
begin
  foreach f in array array[
    'public.imsg_anexo_reservar(uuid,uuid,uuid,uuid,uuid,integer,text,integer,integer,text)'::regprocedure,
    'public.acta_midia_reservar(uuid,uuid,text,uuid,integer,text,integer,integer)'::regprocedure
  ] loop
    d := pg_get_functiondef(f);
    if position('307200' in d) = 0 then raise exception 'Limite antigo não encontrado em %', f; end if;
    execute replace(replace(d, '307200', '1048576'), '300 KB', '1 MB');
  end loop;
end $$;

commit;
