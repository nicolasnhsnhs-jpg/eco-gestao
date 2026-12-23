-- =============================================================================
-- Ponto: batida antes das 4h da manhã é a saída do dia anterior.
-- 23/12/2026 (RS): três técnicos chegaram do serviço e bateram às 00:32. O dia 22
-- estava sem saída, mas a regra só olhava para ontem quando a última batida tinha
-- sido perto da saída prevista (a deles foi a volta do almoço), e as 00:32 viraram a
-- entrada do dia 23.
--
-- Agora: antes das 4h, com o dia anterior sem saída, a batida é a saída dele. Dia
-- anterior já fechado (ou sem batida nenhuma) continua como era. O ajuste/"Esqueci" com
-- hora antes das 4h também passa a valer como a madrugada seguinte (22/12 às 00:32 =
-- saída do dia 22), igual ao cálculo da tela (regras.ts, minutosDoAjuste).
-- A batida continua livre a qualquer hora: só muda o dia em que ela conta.
-- =============================================================================

create or replace function privado.ponto_batidas_dia(p_perfil uuid, p_data date)
returns table (quantas int, ultima timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select count(*)::int, max(x.momento)
    from (
      select m.momento
        from public.ponto_marcacoes m
       where m.perfil_id = p_perfil
         and m.data = p_data
         and not exists (select 1 from public.ponto_ajustes a
                          where a.marcacao_id = m.id
                            and a.tipo = 'desconsiderar'
                            and a.status = 'aprovado')
      union
      -- Pedido repetido com a mesma hora conta uma vez só.
      -- Hora antes das 4h = madrugada seguinte (a saída de quem terminou depois da
      -- meia-noite), salvo dia com escala que começa antes das 4h.
      select distinct (p_data + a.hora
               + case when a.hora < time '04:00'
                       and not exists (select 1 from privado.ponto_escala(p_perfil, p_data) e
                                        where e.inicio_min < 240)
                      then interval '1 day' else interval '0' end)
             at time zone 'America/Sao_Paulo'
        from public.ponto_ajustes a
       where a.perfil_id = p_perfil
         and a.data = p_data
         and a.tipo = 'incluir'
         and a.status in ('aprovado', 'pendente')
    ) x
$$;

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
  v_agora_h int := (extract(epoch from v_local - v_local::date::timestamp) / 60)::int;
begin
  select b.quantas, b.ultima into v_qtd, v_ultima
    from privado.ponto_batidas_dia(p_perfil, v_ontem) b;
  if v_qtd = 0 then
    return v_hoje;
  end if;

  -- Turno da noite pela escala (ex.: 22h às 06h).
  select e.fim_min into v_fim from privado.ponto_escala(p_perfil, v_ontem) e;
  if v_qtd % 2 = 1 and v_fim is not null and v_fim > 1440 and v_agora <= v_fim + 240 then
    return v_ontem;
  end if;

  if v_fim is null then
    v_fim := privado.ponto_saida_cadastro(p_perfil, v_ontem);
  end if;
  v_ult_min := (extract(epoch from (v_ultima at time zone 'America/Sao_Paulo') - v_ontem::timestamp) / 60)::int;
  select e.inicio_min into v_ini_hj from privado.ponto_escala(p_perfil, v_hoje) e;

  -- Antes das 4h ninguém entra: se ontem ficou sem saída, a batida é a saída de ontem.
  -- Sem saída = número ímpar de batidas, ou só a entrada e a saída para o almoço (a 2ª
  -- mais de 1 h antes da saída prevista). Exceção: a escala de hoje já está para começar.
  if v_agora_h < 240
     and (v_ini_hj is null or v_agora_h < v_ini_hj - 60)
     and (v_qtd % 2 = 1 or (v_qtd = 2 and v_fim is not null and v_ult_min < v_fim - 60)) then
    return v_ontem;
  end if;
  if v_qtd % 2 = 0 then
    return v_hoje;
  end if;

  -- Volta à noite: entrada extra depois da saída do dia, ainda em aberto.
  if v_ini_hj is null then
    select (extract(epoch from entrada) / 60)::int into v_ini_hj
      from public.ponto_funcionarios where perfil_id = p_perfil;
  end if;
  if v_fim is not null
     and v_ult_min >= v_fim - 60
     and p_momento - v_ultima <= interval '8 hours'
     and v_agora - 1440 < coalesce(v_ini_hj, 360) - 60 then
    return v_ontem;
  end if;

  return v_hoje;
end
$$;

revoke execute on all functions in schema privado from public;
grant execute on all functions in schema privado to authenticated;
