-- =============================================================================
-- "Última limpeza" das O.S abertas acompanha as visitas concluídas (30/11/2026).
--
-- A data da última limpeza (bebedouro, reservatório, ar-condicionado, coleta de
-- água) era calculada UMA vez, quando a O.S nascia (copiar_pontos_os). Se a O.S da
-- segunda visita já existia quando a primeira foi concluída (ex.: metade dos
-- reservatórios num dia e o resto uma semana depois), o celular do técnico
-- continuava mostrando a data antiga.
--
-- Agora o cálculo fica numa função só (privado.ultima_limpeza_ponto) e as O.S
-- ainda abertas (rascunho, agendada, em execução) do mesmo ponto são recalculadas:
--   * quando uma O.S é concluída/conferida ou reaberta (status muda);
--   * quando o escritório corrige a data da execução de uma O.S concluída;
--   * quando o escritório corrige "limpo"/"coletado"/limpezas do ar numa O.S concluída;
--   * quando muda a "última limpeza informada" do ponto no modelo.
-- O.S concluídas não mudam (o PDF delas fica com a data daquele dia).
-- O insert de privado.inserir_pontos_os é o de 20270118120000_pontos_novos_os_em_execucao.sql.
-- =============================================================================

create or replace function privado.ultima_limpeza_ponto(p_ponto uuid, p_os uuid)
returns date
language sql stable security definer
set search_path = ''
as $$
  select case when p.tipo in ('bebedouro', 'bebedouro_garrafao', 'ponto_coleta', 'ar_condicionado', 'reservatorio') then
           greatest(
             p.limpeza_informada,
             (select max(e.data)
                from public.os_pontos ant
                join public.os_execucao e on e.os_id = ant.os_id
                join public.ordens_servico s on s.id = ant.os_id
               where ant.ponto_id = p.id and ant.os_id <> p_os
                 and s.status in ('concluida', 'conferida')
                 and case p.tipo
                       when 'ponto_coleta' then ant.coletado
                       when 'ar_condicionado' then
                         'sim' in (ant.limpeza_serpentina, ant.limpeza_gabinete, ant.limpeza_dreno)
                       else ant.limpo
                     end))
         end
    from public.pontos_controle p
   where p.id = p_ponto
$$;

revoke execute on function privado.ultima_limpeza_ponto(uuid, uuid) from public, authenticated;

create or replace function privado.inserir_pontos_os(p_os uuid, p_so_novos boolean)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  insert into public.os_pontos
    (os_id, ponto_id, tipo, numero, area, forma_iscagem, tipo_isca, modelo_armadilha,
     material, quantidade, quantidade_telas, codigo_filtro, btu, marca, numero_serie, capacidade_litros,
     com_chuva, ultima_troca_lampada, ultima_limpeza, situacao, observacao_fixa,
     incluido_na_execucao)
  select p_os, p.id, p.tipo, p.numero, p.area, p.forma_iscagem, p.tipo_isca, p.modelo_armadilha,
         p.material, p.quantidade, p.quantidade_telas, p.codigo_filtro, p.btu, p.marca,
         p.numero_serie, p.capacidade_litros, p.com_chuva,
         p.ultima_troca_lampada,
         privado.ultima_limpeza_ponto(p.id, p_os),
         case
           when p.tipo <> 'porta_isca' then null
           when p.tipo_isca = 'CO' then 'M'
           else 'MS'
         end,
         p.observacao_fixa,
         p_so_novos
    from public.pontos_controle p
    join public.ordens_servico s on s.id = p_os and s.modelo_id = p.modelo_id
   where p.ativo
     and (not p_so_novos or not exists (
       select 1 from public.os_pontos o where o.os_id = p_os and o.ponto_id = p.id
     ))
  -- Mesmo tipo, área e número de um ponto que já está na OS: fica o que já está.
  on conflict do nothing;
  get diagnostics v_total = row_count;
  return v_total;
end
$$;

revoke execute on function privado.inserir_pontos_os(uuid, boolean) from public;

-- Recalcula a última limpeza destes pontos nas O.S ainda abertas.
create or replace function privado.recalcular_ultima_limpeza_abertas(p_pontos uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.os_pontos o
     set ultima_limpeza = privado.ultima_limpeza_ponto(o.ponto_id, o.os_id)
    from public.ordens_servico s
   where s.id = o.os_id
     and s.status in ('rascunho', 'agendada', 'em_execucao')
     and o.ponto_id = any (p_pontos)
     and o.tipo in ('bebedouro', 'bebedouro_garrafao', 'ponto_coleta', 'ar_condicionado', 'reservatorio')
     and o.ultima_limpeza is distinct from privado.ultima_limpeza_ponto(o.ponto_id, o.os_id);
end
$$;

revoke execute on function privado.recalcular_ultima_limpeza_abertas(uuid[]) from public, authenticated;

-- O.S concluída, conferida ou reaberta.
create or replace function privado.ultima_limpeza_status_os()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if (old.status in ('concluida', 'conferida')) is distinct from (new.status in ('concluida', 'conferida')) then
    perform privado.recalcular_ultima_limpeza_abertas(array(
      select ponto_id from public.os_pontos where os_id = new.id and ponto_id is not null
    ));
  end if;
  return null;
end
$$;

create trigger ultima_limpeza_abertas after update of status on public.ordens_servico
  for each row execute function privado.ultima_limpeza_status_os();

-- Data da execução corrigida numa O.S já concluída.
create or replace function privado.ultima_limpeza_data_execucao()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.data is distinct from old.data and exists (
    select 1 from public.ordens_servico
     where id = new.os_id and status in ('concluida', 'conferida')
  ) then
    perform privado.recalcular_ultima_limpeza_abertas(array(
      select ponto_id from public.os_pontos where os_id = new.os_id and ponto_id is not null
    ));
  end if;
  return null;
end
$$;

create trigger ultima_limpeza_abertas after update of data on public.os_execucao
  for each row execute function privado.ultima_limpeza_data_execucao();

-- "Limpo", "coletado" ou limpezas do ar corrigidos numa O.S já concluída.
create or replace function privado.ultima_limpeza_item_os()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.ponto_id is not null
     and (new.limpo, new.coletado, new.limpeza_serpentina, new.limpeza_gabinete, new.limpeza_dreno)
         is distinct from
         (old.limpo, old.coletado, old.limpeza_serpentina, old.limpeza_gabinete, old.limpeza_dreno)
     and exists (
       select 1 from public.ordens_servico
        where id = new.os_id and status in ('concluida', 'conferida')
     ) then
    perform privado.recalcular_ultima_limpeza_abertas(array[new.ponto_id]);
  end if;
  return null;
end
$$;

create trigger ultima_limpeza_abertas
  after update of limpo, coletado, limpeza_serpentina, limpeza_gabinete, limpeza_dreno
  on public.os_pontos
  for each row execute function privado.ultima_limpeza_item_os();

-- "Última limpeza informada" do ponto mudou no modelo.
create or replace function privado.ultima_limpeza_informada()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.limpeza_informada is distinct from old.limpeza_informada then
    perform privado.recalcular_ultima_limpeza_abertas(array[new.id]);
  end if;
  return null;
end
$$;

create trigger ultima_limpeza_abertas after update of limpeza_informada on public.pontos_controle
  for each row execute function privado.ultima_limpeza_informada();

revoke execute on function privado.ultima_limpeza_status_os(), privado.ultima_limpeza_data_execucao(),
  privado.ultima_limpeza_item_os(), privado.ultima_limpeza_informada()
  from public, authenticated;

-- As O.S abertas de hoje ficam com a data certa.
update public.os_pontos o
   set ultima_limpeza = privado.ultima_limpeza_ponto(o.ponto_id, o.os_id)
  from public.ordens_servico s
 where s.id = o.os_id
   and s.status in ('rascunho', 'agendada', 'em_execucao')
   and o.ponto_id is not null
   and o.tipo in ('bebedouro', 'bebedouro_garrafao', 'ponto_coleta', 'ar_condicionado', 'reservatorio')
   and o.ultima_limpeza is distinct from privado.ultima_limpeza_ponto(o.ponto_id, o.os_id);
