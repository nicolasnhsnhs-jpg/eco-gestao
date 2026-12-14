-- =============================================================================
-- O Administrador e o ADM principal concluem a OS com pendências ("Preencher
-- execução" no escritório): ex.: o cliente não deixou tirar foto. A tela pergunta
-- "Concluir mesmo assim?" e chama public.concluir_os_com_pendencias.
--
-- privado.concluir_os continua igual; só a checagem das pendências passa a ser
-- pulada quando a liberação foi ligada nesta transação por quem pode.
-- =============================================================================

/** Liberação ligada nesta transação, por Administrador ou ADM principal? */
create or replace function privado.concluir_com_pendencias_liberado()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(current_setting('app.os_com_pendencias', true), '') = 'sim'
     and privado.pode_preencher_execucao()
     and not privado.adm_restrito()
$$;

revoke execute on function privado.concluir_com_pendencias_liberado() from public;
grant execute on function privado.concluir_com_pendencias_liberado() to authenticated;

do $$
declare
  v_def text;
begin
  v_def := pg_get_functiondef('privado.concluir_os(uuid)'::regprocedure);
  if position('if cardinality(v_falta) > 0 then' in v_def) = 0 then
    raise exception 'Checagem das pendências não encontrada em privado.concluir_os';
  end if;
  execute replace(v_def, 'if cardinality(v_falta) > 0 then',
                  'if cardinality(v_falta) > 0 and not privado.concluir_com_pendencias_liberado() then');
end
$$;

create or replace function public.concluir_os_com_pendencias(os uuid)
returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if not privado.pode_preencher_execucao() or privado.adm_restrito() then
    raise exception 'Só o Administrador e o ADM principal concluem a OS com pendências.'
      using errcode = '42501';
  end if;
  -- Sem a data da execução (nenhum horário registrado), vale o dia agendado:
  -- o serviço realizado precisa de data.
  update public.os_execucao e
     set data = coalesce(o.data_agendada, current_date)
    from public.ordens_servico o
   where e.os_id = concluir_os_com_pendencias.os and o.id = e.os_id and e.data is null;
  perform set_config('app.os_com_pendencias', 'sim', true);
  perform privado.concluir_os(os);
  perform set_config('app.os_com_pendencias', '', true);
end
$$;

revoke execute on function public.concluir_os_com_pendencias(uuid) from public, anon;
grant execute on function public.concluir_os_com_pendencias(uuid) to authenticated;
