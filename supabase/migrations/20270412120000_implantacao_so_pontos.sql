-- =============================================================================
-- OS de implantação: só os pontos (quantidade e local) são obrigatórios.
-- Pedido de 28/12/2026.
--
-- Nível de infestação, monitoramento de insetos, situação das armadilhas, horários e
-- assinaturas são da visita de atendimento: na implantação ficam opcionais. Continua
-- valendo a resposta das ocorrências, quando o escritório pôs alguma na OS.
-- Sem data informada, vale o dia agendado (o serviço realizado precisa de data).
--
-- A mesma regra está em src/features/os/offline/pendencias.ts.
-- =============================================================================

create or replace function privado.pendencias_implantacao(p_os uuid)
returns text[]
language plpgsql stable security definer
set search_path = ''
as $$
declare
  falta text[] := '{}';
begin
  if not exists (select 1 from public.os_pontos where os_id = p_os) then
    falta := array_append(falta, 'pontos instalados');
  end if;
  if exists (
    select 1
      from public.os_ocorrencias l
      left join public.os_execucao e on e.os_id = l.os_id
     where l.os_id = p_os
       and coalesce(e.ocorrencias_resultado ->> l.ocorrencia_id::text, '') not in ('sanado', 'reforco')
  ) then
    falta := array_append(falta, 'confirmação da ocorrência');
  end if;
  return falta;
end
$$;

revoke execute on function privado.pendencias_implantacao(uuid) from public;

do $$
declare
  v_def  text;
  v_onde text;
begin
  -- Pendências: a implantação tem a lista dela.
  v_def := pg_get_functiondef('privado.pendencias_os(uuid)'::regprocedure);
  v_onde := '  if e.data is null then falta := array_append(falta, ''data''); end if;';
  if position(v_onde in v_def) = 0 then
    raise exception 'Início das pendências não encontrado em privado.pendencias_os';
  end if;
  execute replace(v_def, v_onde,
    '  if v_form = ''pragas'' and exists (' || E'\n' ||
    '    select 1 from public.ordens_servico where id = p_os and implantacao' || E'\n' ||
    '  ) then' || E'\n' ||
    '    return privado.pendencias_implantacao(p_os);' || E'\n' ||
    '  end if;' || E'\n' || v_onde);

  -- Conclusão: a implantação sem data fica com o dia agendado.
  v_def := pg_get_functiondef('privado.concluir_os(uuid)'::regprocedure);
  v_onde := '  v_falta := privado.pendencias_os(p_os);';
  if position(v_onde in v_def) = 0 then
    raise exception 'Checagem das pendências não encontrada em privado.concluir_os';
  end if;
  execute replace(v_def, v_onde,
    '  if v_os.implantacao and v_exec.data is null then' || E'\n' ||
    '    v_exec.data := coalesce(v_os.data_agendada, (now() at time zone ''America/Sao_Paulo'')::date);' || E'\n' ||
    '    update public.os_execucao set data = v_exec.data where os_id = p_os;' || E'\n' ||
    '  end if;' || E'\n' || v_onde);
end
$$;
