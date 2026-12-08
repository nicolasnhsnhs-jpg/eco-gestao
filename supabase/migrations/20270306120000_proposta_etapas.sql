-- =============================================================================
-- Serviço em mais de uma etapa (pedido de 08/12/2026).
--
-- Ex.: limpeza de reservatório feita em 3 dias. Ao aprovar (ou depois), o vendedor
-- marca "mais de uma etapa" e põe o dia/horário de cada uma. Quem emite a O.S
-- emite uma O.S por etapa ("Etapa 2 de 3").
--
-- A 1ª etapa continua em propostas.execucao_data/execucao_hora: comissão, vendas
-- do mês e o resto do sistema seguem contando pela 1ª etapa. Esta tabela guarda
-- só da 2ª etapa em diante.
-- =============================================================================

create table public.proposta_etapas (
  proposta_id uuid not null references public.propostas (id) on delete cascade,
  etapa       smallint not null check (etapa between 2 and 30),
  data        date not null,
  hora        time,
  primary key (proposta_id, etapa)
);

comment on table public.proposta_etapas is
  'Da 2ª etapa em diante do serviço da proposta (a 1ª é propostas.execucao_data/hora).';

create index proposta_etapas_data_idx on public.proposta_etapas (data);

alter table public.proposta_etapas enable row level security;

-- Mesma regra dos itens: quem vê a proposta vê e mexe nas etapas dela.
create policy "ver etapas" on public.proposta_etapas for select to authenticated
  using (privado.pode_ver_proposta(proposta_id));
create policy "cadastrar etapas" on public.proposta_etapas for insert to authenticated
  with check (privado.pode_ver_proposta(proposta_id));
create policy "alterar etapas" on public.proposta_etapas for update to authenticated
  using (privado.pode_ver_proposta(proposta_id))
  with check (privado.pode_ver_proposta(proposta_id));
create policy "apagar etapas" on public.proposta_etapas for delete to authenticated
  using (privado.pode_ver_proposta(proposta_id));

revoke all on public.proposta_etapas from anon, authenticated;
grant select, insert, update, delete on public.proposta_etapas to authenticated;
grant all on public.proposta_etapas to service_role;

-- Troca as etapas 2..n da proposta de uma vez (lista vazia = só a 1ª etapa).
-- Roda com as permissões de quem chama: as regras acima continuam valendo.
create function public.salvar_etapas_proposta(proposta uuid, etapas jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not privado.pode_ver_proposta(proposta) then
    raise exception 'Proposta não encontrada.' using errcode = 'P0002';
  end if;
  delete from public.proposta_etapas where proposta_id = proposta;
  insert into public.proposta_etapas (proposta_id, etapa, data, hora)
  select proposta,
         (e.ord + 1)::smallint,
         (e.valor ->> 'data')::date,
         nullif(e.valor ->> 'hora', '')::time
    from jsonb_array_elements(coalesce(etapas, '[]'::jsonb)) with ordinality as e(valor, ord);
end
$$;

revoke execute on function public.salvar_etapas_proposta(uuid, jsonb) from public, anon;
grant execute on function public.salvar_etapas_proposta(uuid, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- A O.S emitida de uma etapa: "Etapa 2 de 3".
-- -----------------------------------------------------------------------------
alter table public.ordens_servico
  add column etapa smallint,
  add column etapas_total smallint,
  add constraint ordens_servico_etapa_check
    check ((etapa is null and etapas_total is null)
           or (etapa between 1 and etapas_total and etapas_total between 2 and 30));

comment on column public.ordens_servico.etapa is
  'Serviço em várias etapas: qual etapa esta O.S é (com etapas_total).';

grant update (etapa, etapas_total) on public.ordens_servico to authenticated;

-- -----------------------------------------------------------------------------
-- Aviso na agenda do dia: um por etapa.
-- -----------------------------------------------------------------------------
alter table public.agenda_lembretes_conferidos
  add column etapa smallint not null default 1;
alter table public.agenda_lembretes_conferidos
  drop constraint agenda_lembretes_conferidos_pkey,
  add primary key (proposta_id, etapa);

drop function public.lembretes_agenda(date);
drop function public.conferir_lembrete_agenda(uuid);

-- Todas as etapas de execução das propostas (1ª da proposta + as da tabela).
create function privado.execucoes_proposta()
returns table (proposta_id uuid, etapa smallint, etapas smallint, data date, hora time)
language sql stable
set search_path = ''
as $$
  with todas as (
    select p.id as proposta_id, 1::smallint as etapa, p.execucao_data as data, p.execucao_hora as hora
      from public.propostas p
     where p.execucao_data is not null
    union all
    select e.proposta_id, e.etapa, e.data, e.hora
      from public.proposta_etapas e
  )
  select t.proposta_id, t.etapa,
         (count(*) over (partition by t.proposta_id))::smallint,
         t.data, t.hora
    from todas t
$$;

create function public.lembretes_agenda(dia date)
returns table (
  proposta_id uuid,
  numero      text,
  cliente     text,
  hora        time,
  servicos    text,
  endereco    text,
  vendedor    text,
  etapa       smallint,
  etapas      smallint
)
language sql stable security definer
set search_path = ''
as $$
  select
    p.id,
    p.numero,
    coalesce(nullif(c.nome_fantasia, ''), c.nome),
    x.hora,
    (select string_agg(i.descricao, ' · ' order by i.ordem)
       from public.proposta_itens i where i.proposta_id = p.id),
    case when e.id is not null then
      concat_ws(' · ', nullif(e.apelido, ''),
        concat(e.logradouro, ', ', coalesce(e.numero, 's/n')),
        concat(e.cidade, '/', e.uf))
    end,
    v.nome,
    x.etapa,
    x.etapas
  from privado.execucoes_proposta() x
  join public.propostas p on p.id = x.proposta_id
  join public.clientes c on c.id = p.cliente_id
  left join public.enderecos e on e.id = p.endereco_id
  left join public.perfis v on v.id = p.vendedor_id
  left join public.agenda_lembretes_conferidos k
    on k.proposta_id = p.id and k.etapa = x.etapa
  where privado.pode_usar_agenda()
    and p.status = 'aprovada'
    and x.data = dia
    and (k.proposta_id is null
         or k.data is distinct from x.data
         or k.hora is distinct from x.hora)
  order by x.hora nulls last, p.numero, x.etapa
$$;

-- Tira o aviso (quem edita a agenda). Vale para o dia/horário marcado agora naquela etapa.
create function public.conferir_lembrete_agenda(proposta uuid, etapa smallint default 1)
returns void
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not privado.pode_editar_agenda() then
    raise exception 'Só quem monta a agenda pode tirar o aviso.' using errcode = '42501';
  end if;
  insert into public.agenda_lembretes_conferidos as k (proposta_id, etapa, data, hora, por)
  select x.proposta_id, x.etapa, x.data, x.hora, (select auth.uid())
    from privado.execucoes_proposta() x
    join public.propostas p on p.id = x.proposta_id
   where x.proposta_id = proposta and x.etapa = conferir_lembrete_agenda.etapa
     and p.status = 'aprovada'
  on conflict (proposta_id, etapa) do update
    set data = excluded.data, hora = excluded.hora, por = excluded.por, em = now();
  if not found then
    raise exception 'Proposta não encontrada.' using errcode = 'P0002';
  end if;
end
$$;

revoke execute on function privado.execucoes_proposta() from public, anon, authenticated;
revoke execute on function public.lembretes_agenda(date) from public, anon;
revoke execute on function public.conferir_lembrete_agenda(uuid, smallint) from public, anon;
grant execute on function public.lembretes_agenda(date) to authenticated;
grant execute on function public.conferir_lembrete_agenda(uuid, smallint) to authenticated;
