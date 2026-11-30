-- =============================================================================
-- Notas de contrato do mês seguinte prontas no último dia útil do mês
-- (pedido de 30/11/2026): o financeiro confere na véspera e no dia 1 só emite.
-- A emissão continua travada até o dia 1 (função nfse: "A competência ainda não começou").
-- =============================================================================

-- Último dia útil do mês (fim de semana, feriado nacional e feriado cadastrado não contam).
create function privado.ultimo_dia_util(p_dia date)
returns date
language plpgsql stable
set search_path = ''
as $$
declare
  v_dia date := (date_trunc('month', p_dia) + interval '1 month - 1 day')::date;
begin
  while not privado.e_dia_util(v_dia) loop
    v_dia := v_dia - 1;
  end loop;
  return v_dia;
end
$$;

revoke execute on function privado.ultimo_dia_util(date) from public, authenticated;

-- Do último dia útil até o fim do mês: mensalidades e rascunhos do mês seguinte.
-- Rodar de novo não duplica (os dois geradores pulam o que já existe).
create function privado.preparar_notas_mes_seguinte(p_hoje date)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_mes   date := (date_trunc('month', p_hoje) + interval '1 month')::date;
  v_total int;
begin
  if p_hoje < privado.ultimo_dia_util(p_hoje) then
    return 0;
  end if;

  perform privado.gerar_cobrancas_contratos(v_mes);
  v_total := privado.gerar_rascunhos_notas(v_mes);

  -- O aviso diz que só se emite a partir do dia 1.
  update public.avisos
     set mensagem = n.total || ' nota(s) prontas em rascunho. Confira agora; a emissão fica liberada a partir de '
                    || to_char(v_mes, 'DD/MM/YYYY') || '.'
    from (select count(*) as total from public.notas_fiscais
           where status = 'rascunho' and competencia = v_mes) n
   where chave_unica = 'rascunhos:' || to_char(v_mes, 'YYYY-MM');

  return v_total;
end
$$;

revoke execute on function privado.preparar_notas_mes_seguinte(date) from public, authenticated;

-- Todo dia às 6h (depois das mensalidades e rascunhos do próprio mês); só age do último dia útil em diante.
select cron.schedule(
  'preparar-notas-mes-seguinte',
  '0 9 * * *',
  $$select privado.preparar_notas_mes_seguinte(privado.hoje())$$
);

-- Hoje já pode ser o último dia útil (30/11/2026): prepara agora, sem esperar o cron.
select privado.preparar_notas_mes_seguinte(privado.hoje());
