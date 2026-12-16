-- =============================================================================
-- Ponto: volta à noite para um serviço extra (ex.: aplicação em Canoas).
--
-- O técnico sai às 18h, volta às 22h (nova entrada) e sai de novo à 00:30. A batida
-- da 00:30 conta no dia em que ele entrou (o de ontem), e não abre o dia seguinte:
-- ontem com batida em aberto, a última dela depois da saída prevista do dia (é uma
-- entrada extra, não uma saída esquecida), há no máximo 8 h e ainda longe da entrada
-- de hoje (1 h antes).
--
-- ponto_ultima_hoje passa a dizer também qual é o dia do ponto, para o app.
-- =============================================================================

create or replace function privado.ponto_dia_da_batida(p_perfil uuid, p_momento timestamptz)
returns date
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_local   timestamp := p_momento at time zone 'America/Sao_Paulo';
  v_hoje    date := v_local::date;
  v_ontem   date := v_local::date - 1;
  v_agora   int := (extract(epoch from v_local - v_ontem::timestamp) / 60)::int;
  v_fim     int;
  v_qtd     int;
  v_ultima  timestamptz;
  v_ult_min int;
  v_ini_hj  int;
begin
  select count(*), max(momento) into v_qtd, v_ultima
    from public.ponto_marcacoes
   where perfil_id = p_perfil and data = v_ontem;
  if v_qtd % 2 = 0 then
    return v_hoje;
  end if;

  -- Turno da noite pela escala (ex.: 22h às 06h).
  select e.fim_min into v_fim from privado.ponto_escala(p_perfil, v_ontem) e;
  if v_fim is not null and v_fim > 1440 and v_agora <= v_fim + 240 then
    return v_ontem;
  end if;

  -- Volta à noite: entrada extra depois da saída do dia, ainda em aberto.
  if v_fim is null then
    select (extract(epoch from saida) / 60)::int into v_fim
      from public.ponto_funcionarios where perfil_id = p_perfil;
  end if;
  select e.inicio_min into v_ini_hj from privado.ponto_escala(p_perfil, v_hoje) e;
  if v_ini_hj is null then
    select (extract(epoch from entrada) / 60)::int into v_ini_hj
      from public.ponto_funcionarios where perfil_id = p_perfil;
  end if;
  v_ult_min := (extract(epoch from (v_ultima at time zone 'America/Sao_Paulo') - v_ontem::timestamp) / 60)::int;
  if v_fim is not null
     and v_ult_min >= v_fim - 60
     and p_momento - v_ultima <= interval '8 hours'
     and v_agora - 1440 < coalesce(v_ini_hj, 360) - 60 then
    return v_ontem;
  end if;

  return v_hoje;
end
$$;

drop function if exists public.ponto_ultima_hoje(uuid);
create function public.ponto_ultima_hoje(p_perfil uuid default null)
returns table (momento timestamptz, quantas int, data date)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(p_perfil, auth.uid());
  v_dia    date;
begin
  if v_perfil <> auth.uid() and not (privado.e_aparelho_ponto() or privado.gere_ponto()) then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  v_dia := privado.ponto_dia_da_batida(v_perfil, now());
  return query
    select max(m.momento), count(*)::int, v_dia
      from public.ponto_marcacoes m
     where m.perfil_id = v_perfil
       and m.data = v_dia;
end
$$;

revoke execute on function public.ponto_ultima_hoje(uuid) from public, anon;
grant execute on function public.ponto_ultima_hoje(uuid) to authenticated;

revoke execute on all functions in schema privado from public;
grant execute on all functions in schema privado to authenticated;
