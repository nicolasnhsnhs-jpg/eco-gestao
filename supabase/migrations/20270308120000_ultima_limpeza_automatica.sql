-- =============================================================================
-- Última limpeza automática também para o escritório e para a coifa (08/12/2026).
--
-- A data da última limpeza já vinha das O.S concluídas para o técnico (os_pontos.
-- ultima_limpeza), mas a tela do escritório (escopo do local) só mostrava a data
-- digitada à mão (pontos_controle.limpeza_informada). Em serviço feito em etapas
-- (Square, Ibis Aeroporto) o ADM via o campo vazio e redigitava a data de cada
-- caixa. Agora:
--   * public.ultimas_limpezas_modelo(modelo) devolve, por ponto do local, a data
--     da última limpeza das O.S concluídas e o número da O.S, para a tela mostrar
--     sozinha (o campo manual fica só para limpeza feita fora do sistema);
--   * a coifa entra na conta: limpa quando a O.S foi concluída e a coifa não foi
--     marcada "não realizado"/"outra visita"/sem acesso/desativada;
--   * O.S inteira marcada "não realizado" não conta como limpeza.
-- As O.S abertas são recalculadas no fim.
-- =============================================================================

-- Data da última limpeza registrada nas O.S concluídas (sem a informada à mão).
create or replace function privado.ultima_limpeza_historico(p_ponto uuid, p_os uuid)
returns table (data date, os_id uuid)
language sql stable security definer
set search_path = ''
as $$
  select e.data, ant.os_id
    from public.os_pontos ant
    join public.os_execucao e on e.os_id = ant.os_id
    join public.ordens_servico s on s.id = ant.os_id
   where ant.ponto_id = p_ponto
     and ant.os_id is distinct from p_os
     and s.status in ('concluida', 'conferida')
     and e.data is not null
     and not e.nao_realizado
     and case ant.tipo
           when 'ponto_coleta' then ant.coletado
           when 'ar_condicionado' then
             'sim' in (ant.limpeza_serpentina, ant.limpeza_gabinete, ant.limpeza_dreno)
           when 'coifa' then ant.nao_realizado is null
           else ant.limpo
         end
   order by e.data desc, s.numero desc
   limit 1
$$;

revoke execute on function privado.ultima_limpeza_historico(uuid, uuid) from public, authenticated;

create or replace function privado.ultima_limpeza_ponto(p_ponto uuid, p_os uuid)
returns date
language sql stable security definer
set search_path = ''
as $$
  select case when p.tipo in ('bebedouro', 'bebedouro_garrafao', 'ponto_coleta', 'ar_condicionado',
                              'reservatorio', 'coifa') then
           greatest(p.limpeza_informada,
                    (select h.data from privado.ultima_limpeza_historico(p.id, p_os) h))
         end
    from public.pontos_controle p
   where p.id = p_ponto
$$;

revoke execute on function privado.ultima_limpeza_ponto(uuid, uuid) from public, authenticated;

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
     and o.tipo in ('bebedouro', 'bebedouro_garrafao', 'ponto_coleta', 'ar_condicionado',
                    'reservatorio', 'coifa')
     and o.ultima_limpeza is distinct from privado.ultima_limpeza_ponto(o.ponto_id, o.os_id);
end
$$;

revoke execute on function privado.recalcular_ultima_limpeza_abertas(uuid[]) from public, authenticated;

-- Item corrigido numa O.S concluída: agora também "não realizado" (coifa).
create or replace function privado.ultima_limpeza_item_os()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.ponto_id is not null
     and (new.limpo, new.coletado, new.limpeza_serpentina, new.limpeza_gabinete, new.limpeza_dreno,
          new.nao_realizado)
         is distinct from
         (old.limpo, old.coletado, old.limpeza_serpentina, old.limpeza_gabinete, old.limpeza_dreno,
          old.nao_realizado)
     and exists (
       select 1 from public.ordens_servico
        where id = new.os_id and status in ('concluida', 'conferida')
     ) then
    perform privado.recalcular_ultima_limpeza_abertas(array[new.ponto_id]);
  end if;
  return null;
end
$$;

drop trigger ultima_limpeza_abertas on public.os_pontos;
create trigger ultima_limpeza_abertas
  after update of limpo, coletado, limpeza_serpentina, limpeza_gabinete, limpeza_dreno, nao_realizado
  on public.os_pontos
  for each row execute function privado.ultima_limpeza_item_os();

-- O.S inteira marcada (ou desmarcada) "não realizado" depois de concluída.
create or replace function privado.ultima_limpeza_execucao_os()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if (new.data is distinct from old.data or new.nao_realizado is distinct from old.nao_realizado)
     and exists (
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

drop trigger ultima_limpeza_abertas on public.os_execucao;
drop function privado.ultima_limpeza_data_execucao();
create trigger ultima_limpeza_abertas after update of data, nao_realizado on public.os_execucao
  for each row execute function privado.ultima_limpeza_execucao_os();

revoke execute on function privado.ultima_limpeza_item_os(), privado.ultima_limpeza_execucao_os()
  from public, authenticated;

-- Para a tela do escritório: a última limpeza de cada ponto do local, pelas O.S.
create or replace function public.ultimas_limpezas_modelo(modelo uuid)
returns table (ponto_id uuid, data date, os_id uuid, os_numero text)
language sql stable security definer
set search_path = ''
as $$
  select p.id, h.data, h.os_id, s.numero
    from public.pontos_controle p
    cross join lateral privado.ultima_limpeza_historico(p.id, null) h
    join public.ordens_servico s on s.id = h.os_id
   where p.modelo_id = modelo
     and p.tipo in ('bebedouro', 'bebedouro_garrafao', 'ponto_coleta', 'ar_condicionado',
                    'reservatorio', 'coifa')
     and privado.pode_gerir_os()
     and privado.pode_ver_modelo(modelo)
$$;

revoke execute on function public.ultimas_limpezas_modelo(uuid) from public, anon;
grant execute on function public.ultimas_limpezas_modelo(uuid) to authenticated;

-- As O.S abertas de hoje ficam com a data certa (coifas incluídas).
update public.os_pontos o
   set ultima_limpeza = privado.ultima_limpeza_ponto(o.ponto_id, o.os_id)
  from public.ordens_servico s
 where s.id = o.os_id
   and s.status in ('rascunho', 'agendada', 'em_execucao')
   and o.ponto_id is not null
   and o.tipo in ('bebedouro', 'bebedouro_garrafao', 'ponto_coleta', 'ar_condicionado',
                  'reservatorio', 'coifa')
   and o.ultima_limpeza is distinct from privado.ultima_limpeza_ponto(o.ponto_id, o.os_id);
