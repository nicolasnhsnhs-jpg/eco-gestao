-- =============================================================================
-- Ponto: a saída prevista acompanha a entrada da escala.
--
-- Quem entra mais cedo pela escala (ex.: 06:30) sai mais cedo o mesmo tanto: a saída
-- prevista é a entrada da escala + a jornada do dia (+ o almoço, quando a escala
-- começa antes dele). Ex.: 06:30 + 8h40 + 1h20 = 16:30; turno das 22h = 06:40.
-- Em dia sem jornada (sábado, domingo, feriado) vale o fim escrito na escala.
-- O fim_min devolvido aqui já é essa saída prevista (bater, dia da batida e app).
-- =============================================================================

create or replace function privado.ponto_escala(p_perfil uuid, p_data date)
returns table (inicio_min int, fim_min int)
language sql stable security definer
set search_path = ''
as $$
  with e as (
    select privado.minutos_da_escala(x->>'inicio') as ini,
           privado.minutos_da_escala(x->>'fim') as fim
      from public.agenda_dias d
      join public.agenda_tecnicos t on t.usuario_id = p_perfil
      cross join lateral jsonb_array_elements(d.escalas) x
     where d.data = p_data
       and jsonb_typeof(x->'tecnicos') = 'array'
       and x->'tecnicos' @> to_jsonb(t.numero)
       and not (t.numero = any (d.faltas || d.folgas || d.folgas_horas || d.folgas_simples))
  ), v as (
    select ini, case when fim <= ini then fim + 1440 else fim end as fim
      from e where ini is not null and fim is not null
  ), escala as (
    select min(ini) as ini, max(fim) as fim from v having count(*) > 0
  ), func as (
    select coalesce((f.jornada ->> extract(dow from p_data)::text)::int, 0) as jornada,
           (extract(epoch from f.saida_intervalo) / 60)::int as alm_ini,
           (extract(epoch from f.volta_intervalo) / 60)::int as alm_fim
      from public.ponto_funcionarios f where f.perfil_id = p_perfil
  ), feriado as (
    select exists (select 1 from public.feriados where data = p_data)
        or exists (select 1 from public.feriados_nacionais(extract(year from p_data)::int) n
                    where n.data = p_data and n.descricao not like '%bancos fechados%') as sim
  )
  select es.ini,
         case
           when fu.jornada > 0 and not fe.sim then
             es.ini + fu.jornada + case when es.ini < fu.alm_ini then fu.alm_fim - fu.alm_ini else 0 end
           else es.fim
         end
    from escala es
    cross join feriado fe
    left join func fu on true
$$;

revoke execute on all functions in schema privado from public;
grant execute on all functions in schema privado to authenticated;
