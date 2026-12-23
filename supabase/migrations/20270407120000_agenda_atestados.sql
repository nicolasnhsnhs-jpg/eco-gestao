-- =============================================================================
-- Agenda: atestados.
--
-- Quem cuida do pessoal (admin, financeiro, ADM) lança o atestado do técnico
-- uma vez, e ele aparece na escala operacional de todas as agendas (com o nº do
-- técnico) até ser removido. "Até" vazio = até remover. Remover no meio do
-- atestado fecha no dia anterior (os dias que já passaram continuam com ele);
-- atestado que ainda nem começou some de vez.
--
-- No quadro, quem está de atestado sai da escala (como falta e folga), conta na
-- aba Presença e não tem escala no ponto.
-- =============================================================================

create table public.agenda_atestados (
  id              uuid primary key default gen_random_uuid(),
  tecnico         int not null references public.agenda_tecnicos (numero) on update cascade on delete cascade,
  inicio          date not null,
  -- Último dia do atestado. Vazio: vale até alguém remover.
  fim             date check (fim is null or fim >= inicio),
  observacao      text not null default '',
  criado_em       timestamptz not null default now(),
  criado_por      uuid references public.perfis (id),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid references public.perfis (id)
);

comment on table public.agenda_atestados is 'Atestados dos técnicos: aparecem na escala de todas as agendas do período.';

create index agenda_atestados_tecnico on public.agenda_atestados (tecnico, inicio);

create trigger carimbar before insert or update on public.agenda_atestados
  for each row execute function privado.carimbar();

alter table public.agenda_atestados enable row level security;
revoke all on public.agenda_atestados from anon, authenticated;
grant select, insert, update, delete on public.agenda_atestados to authenticated;
grant all on public.agenda_atestados to service_role;

create policy "atestados: quem vê a agenda vê" on public.agenda_atestados for select to authenticated
  using (privado.pode_ver_cadastro_agenda());
create policy "atestados: gestão lança" on public.agenda_atestados for insert to authenticated
  with check (privado.tem_acesso_gestao());
create policy "atestados: gestão altera" on public.agenda_atestados for update to authenticated
  using (privado.tem_acesso_gestao()) with check (privado.tem_acesso_gestao());
create policy "atestados: gestão apaga" on public.agenda_atestados for delete to authenticated
  using (privado.tem_acesso_gestao());

alter publication supabase_realtime add table public.agenda_atestados;

-- Ponto: quem está de atestado no dia não tem escala (igual falta e folga).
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
       and not exists (select 1 from public.agenda_atestados a
                        where a.tecnico = t.numero and a.inicio <= p_data
                          and (a.fim is null or a.fim >= p_data))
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
