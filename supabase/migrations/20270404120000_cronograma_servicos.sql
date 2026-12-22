-- =============================================================================
-- Cronograma dos serviços de contrato (Serviços > Serviços de contrato).
--
-- Substitui a planilha "CRONOG. - CONTRATOS - SERVIÇOS": quando cada cliente fez a
-- última desinsetização, limpeza de reservatório, coifa, bebedouro, ar-condicionado e
-- sucção, e quando é a próxima. A partir daqui a data anda sozinha, pelas O.S concluídas.
--
--   cronograma_servicos          a linha da planilha (cliente/etapa/periodicidade)
--   cronograma_servicos_pontos   os itens do local (reservatório, coifa, bebedouro, ar)
--                                que pertencem à linha
--   cronograma_servicos_feitos   cada vez que foi feito: pela O.S ou digitado à mão. Com
--                                "pontos", só aqueles itens; sem, a linha inteira
--   cronograma_servicos_conferir O.S em que o sistema não sabe qual é a linha: o
--                                escritório escolhe uma vez e os itens ficam ligados
--
-- Serviço em partes: a data é de cada item. 5 caixas no dia 10 e 5 no dia 15 = a linha
-- mostra os dois grupos, e a próxima data conta do grupo mais antigo.
-- =============================================================================

create table public.cronograma_servicos (
  id                  uuid primary key default gen_random_uuid(),
  categoria           text not null check (categoria in
                        ('insetos', 'reservatorio', 'coifa', 'bebedouro', 'ar_condicionado',
                         'succao', 'veiculo')),
  -- Nome como o escritório conhece ("Cond. Las Brisas - 2ª etapa").
  nome                text not null check (char_length(trim(nome)) between 2 and 300),
  -- Sem cliente ligado a linha aparece, mas não se atualiza sozinha.
  cliente_id          uuid references public.clientes (id) on delete set null,
  endereco_id         uuid references public.enderecos (id) on delete set null,
  tipo                public.categoria_os not null default 'contrato',
  -- "02 - 2m³ e 01 - 5m³", "04 bebedouros", "Gordura 2m³"…
  itens               text check (char_length(itens) <= 500),
  quantidade          smallint check (quantidade between 1 and 999),
  -- Litros de cada caixa da linha, em ordem: reconhece a etapa pela O.S.
  capacidades         integer[],
  filtro              text check (char_length(filtro) <= 120),
  periodicidade_meses smallint not null default 6 check (periodicidade_meses between 1 and 60),
  -- Horário combinado, taxa, quem avisar…
  observacoes         text check (char_length(observacoes) <= 2000),
  ativo               boolean not null default true,
  -- Aba e linha da planilha de onde veio (a carga pode rodar de novo sem duplicar).
  origem              text unique,
  criado_em           timestamptz not null default now(),
  criado_por          uuid references public.perfis (id),
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid references public.perfis (id)
);
create index cronograma_servicos_local_idx
  on public.cronograma_servicos (cliente_id, categoria) where ativo;
create index cronograma_servicos_endereco_idx on public.cronograma_servicos (endereco_id);

create table public.cronograma_servicos_pontos (
  ponto_id uuid primary key references public.pontos_controle (id) on delete cascade,
  linha_id uuid not null references public.cronograma_servicos (id) on delete cascade
);
create index cronograma_servicos_pontos_linha_idx on public.cronograma_servicos_pontos (linha_id);

create table public.cronograma_servicos_feitos (
  id             uuid primary key default gen_random_uuid(),
  linha_id       uuid not null references public.cronograma_servicos (id) on delete cascade,
  data           date not null,
  os_id          uuid references public.ordens_servico (id) on delete cascade,
  pontos         uuid[],
  operadores     text check (char_length(operadores) <= 300),
  hora_inicio    time,
  hora_termino   time,
  observacao     text check (char_length(observacao) <= 1000),
  criado_em      timestamptz not null default now(),
  criado_por     uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id),
  constraint uma_vez_por_os unique (linha_id, os_id)
);
create index cronograma_servicos_feitos_linha_idx
  on public.cronograma_servicos_feitos (linha_id, data desc);
create index cronograma_servicos_feitos_os_idx on public.cronograma_servicos_feitos (os_id);

create table public.cronograma_servicos_conferir (
  os_id         uuid primary key references public.ordens_servico (id) on delete cascade,
  categoria     text not null,
  -- Itens feitos na O.S que ainda não são de nenhuma linha (vazio: serviço sem itens).
  pontos        uuid[] not null default '{}',
  criado_em     timestamptz not null default now(),
  resolvido_em  timestamptz,
  resolvido_por uuid references public.perfis (id)
);

create trigger carimbar before insert or update on public.cronograma_servicos
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.cronograma_servicos
  for each row execute function privado.registrar_auditoria();
create trigger carimbar before insert or update on public.cronograma_servicos_feitos
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.cronograma_servicos_feitos
  for each row execute function privado.registrar_auditoria();

alter table public.cronograma_servicos          enable row level security;
alter table public.cronograma_servicos_pontos   enable row level security;
alter table public.cronograma_servicos_feitos   enable row level security;
alter table public.cronograma_servicos_conferir enable row level security;

create policy "escritório cuida das linhas" on public.cronograma_servicos for all to authenticated
  using ((select privado.pode_gerir_os())) with check ((select privado.pode_gerir_os()));
create policy "escritório vê os itens" on public.cronograma_servicos_pontos for select to authenticated
  using ((select privado.pode_gerir_os()));
create policy "escritório vê os feitos" on public.cronograma_servicos_feitos for select to authenticated
  using ((select privado.pode_gerir_os()));
-- À mão só se mexe no que foi digitado à mão; o que veio da O.S muda pela O.S.
create policy "escritório digita feito" on public.cronograma_servicos_feitos for insert to authenticated
  with check (os_id is null and (select privado.pode_gerir_os()));
create policy "escritório corrige feito" on public.cronograma_servicos_feitos for update to authenticated
  using (os_id is null and (select privado.pode_gerir_os()))
  with check (os_id is null and (select privado.pode_gerir_os()));
create policy "escritório apaga feito" on public.cronograma_servicos_feitos for delete to authenticated
  using (os_id is null and (select privado.pode_gerir_os()));
create policy "escritório vê o conferir" on public.cronograma_servicos_conferir for select to authenticated
  using ((select privado.pode_gerir_os()));

revoke all on public.cronograma_servicos, public.cronograma_servicos_pontos,
  public.cronograma_servicos_feitos, public.cronograma_servicos_conferir from anon, authenticated;
grant select, insert, update, delete on public.cronograma_servicos, public.cronograma_servicos_feitos
  to authenticated;
grant select on public.cronograma_servicos_pontos, public.cronograma_servicos_conferir to authenticated;
grant all on public.cronograma_servicos, public.cronograma_servicos_pontos,
  public.cronograma_servicos_feitos, public.cronograma_servicos_conferir to service_role;

-- -----------------------------------------------------------------------------
-- Baixa automática pela O.S
-- -----------------------------------------------------------------------------

-- A que parte do cronograma a O.S pertence (nulo: não entra).
create function privado.cronograma_categoria_os(p_os uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select case
           when t.formulario_os = 'reservatorio' then 'reservatorio'
           when t.formulario_os = 'coifa' or t.nome ilike '%exaustor%' then 'coifa'
           when t.formulario_os = 'bebedouro' then 'bebedouro'
           when t.formulario_os = 'ar_condicionado' then 'ar_condicionado'
           when t.nome ~* 'fossa|gordura|suc[cç]|desentup|hidrojat' then 'succao'
           when t.formulario_os = 'pragas_simples' and t.nome !~* 'roedor' then 'insetos'
           -- A visita do monitoramento só conta como desinsetização se aplicou inseticida.
           when t.formulario_os = 'pragas' and exists (
             select 1 from public.os_produtos p where p.os_id = o.id and p.controle = 'insetos'
           ) then 'insetos'
         end
    from public.ordens_servico o
    join public.tipos_servico t on t.id = o.tipo_servico_id
   where o.id = p_os
$$;

create function privado.cronograma_operadores_os(p_os uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select left(string_agg(split_part(p.nome, ' ', 1), ', ' order by p.nome), 300)
    from public.os_operadores x join public.perfis p on p.id = x.operador_id
   where x.os_id = p_os
$$;

-- Cria a linha de um serviço de contrato que ainda não estava no cronograma.
create function privado.cronograma_criar_linha(p_os uuid, p_categoria text)
returns uuid
language sql security definer
set search_path = ''
as $$
  insert into public.cronograma_servicos
    (categoria, nome, cliente_id, endereco_id, tipo, itens, periodicidade_meses)
  select p_categoria,
         left(coalesce(nullif(c.nome_fantasia, ''), c.nome)
              || coalesce(' - ' || nullif(e.apelido, ''), ''), 300),
         o.cliente_id, o.endereco_id, coalesce(m.categoria, 'contrato'),
         case when p_categoria = 'succao' then t.nome end,
         coalesce(t.periodicidade_meses_padrao, 6)
    from public.ordens_servico o
    join public.clientes c on c.id = o.cliente_id
    join public.tipos_servico t on t.id = o.tipo_servico_id
    left join public.enderecos e on e.id = o.endereco_id
    left join public.os_modelos m on m.id = o.modelo_id
   where o.id = p_os
  returning id
$$;

create function privado.cronograma_aplicar_os(p_os uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v           record;
  v_cat       text;
  v_linhas    uuid[];
  v_tem_item  boolean;
  v_feitos    uuid[];
  v_sobra     uuid[];
  v_linha     uuid;
  v_resolvida boolean;
  v_oper      text;
  v_incerta   boolean;
begin
  select o.id, o.status, o.treinamento, o.cliente_id, o.endereco_id, o.modelo_id,
         e.data, e.nao_realizado, m.categoria as contrato, t.formulario_os, t.nome as tipo,
         (e.hora_inicio  at time zone 'America/Sao_Paulo')::time as inicio,
         (e.hora_termino at time zone 'America/Sao_Paulo')::time as termino
    into v
    from public.ordens_servico o
    join public.os_execucao e on e.os_id = o.id
    join public.tipos_servico t on t.id = o.tipo_servico_id
    left join public.os_modelos m on m.id = o.modelo_id
   where o.id = p_os;

  if v.id is null or v.status not in ('concluida', 'conferida') or v.treinamento
     or v.nao_realizado or v.data is null then
    delete from public.cronograma_servicos_feitos where os_id = p_os;
    delete from public.cronograma_servicos_conferir where os_id = p_os;
    return;
  end if;

  v_cat := privado.cronograma_categoria_os(p_os);
  if v_cat is null then return; end if;

  select count(*) > 0,
         coalesce(array_agg(p.ponto_id) filter (where p.ponto_id is not null and
           case p.tipo
             when 'ar_condicionado' then
               'sim' in (p.limpeza_serpentina, p.limpeza_gabinete, p.limpeza_dreno)
             when 'coifa' then p.nao_realizado is null
             else p.limpo
           end), '{}')
    into v_tem_item, v_feitos
    from public.os_pontos p
   where p.os_id = p_os
     and p.tipo in ('reservatorio', 'coifa', 'bebedouro', 'bebedouro_garrafao', 'ar_condicionado');

  select exists (select 1 from public.cronograma_servicos_conferir
                  where os_id = p_os and resolvido_em is not null)
    into v_resolvida;

  -- Serviço sem itens já respondido pelo escritório: só acompanha a data.
  if v_resolvida and not v_tem_item then
    update public.cronograma_servicos_feitos
       set data = v.data where os_id = p_os and data <> v.data;
    return;
  end if;

  delete from public.cronograma_servicos_feitos where os_id = p_os;
  if v_tem_item and v_feitos = '{}' then
    delete from public.cronograma_servicos_conferir where os_id = p_os and resolvido_em is null;
    return;
  end if;

  select coalesce(array_agg(l.id), '{}') into v_linhas
    from public.cronograma_servicos l
   where l.ativo and l.categoria = v_cat and l.cliente_id = v.cliente_id
     and (l.endereco_id is null or v.endereco_id is null or l.endereco_id = v.endereco_id);

  -- Inseticida na visita do monitoramento: só pergunta se a desinsetização está perto.
  if v.formulario_os = 'pragas' then
    select coalesce(array_agg(l.id), '{}') into v_linhas
      from public.cronograma_servicos l
     where l.id = any (v_linhas)
       and coalesce((select max(f.data) from public.cronograma_servicos_feitos f
                      where f.linha_id = l.id), '2000-01-01')
           + make_interval(months => l.periodicidade_meses) <= v.data + 45;
    if v_linhas = '{}' then
      delete from public.cronograma_servicos_conferir where os_id = p_os and resolvido_em is null;
      return;
    end if;
  end if;

  if v_linhas = '{}' and not v_resolvida then
    if coalesce(v.contrato, 'avulsa') <> 'contrato' then return; end if;
    -- Contrato novo entra sozinho; se ainda há linha sem cliente ligado, pode ser ela.
    if exists (select 1 from public.cronograma_servicos
                where ativo and categoria = v_cat and cliente_id is null) then
      insert into public.cronograma_servicos_conferir (os_id, categoria, pontos)
      values (p_os, v_cat, v_feitos)
      on conflict (os_id) do update set pontos = excluded.pontos, categoria = excluded.categoria;
      return;
    end if;
    v_linhas := array[privado.cronograma_criar_linha(p_os, v_cat)];
  end if;

  v_oper := privado.cronograma_operadores_os(p_os);

  -- Linha sem endereço num cliente com vários: pode ser de outra unidade, então pergunta.
  v_incerta := v.endereco_id is not null
    and exists (select 1 from public.cronograma_servicos
                 where id = any (v_linhas) and endereco_id is null)
    and (select count(*) from public.enderecos where cliente_id = v.cliente_id and ativo) > 1;

  if v_tem_item then
    if v_incerta then
      null;
    elsif cardinality(v_linhas) = 1 then
      -- Uma linha só no local: todos os itens dele são dela (os que faltaram aparecem).
      insert into public.cronograma_servicos_pontos (ponto_id, linha_id)
      select p.id, v_linhas[1] from public.pontos_controle p
       where p.modelo_id = v.modelo_id and p.ativo
         and p.tipo in ('reservatorio', 'coifa', 'bebedouro', 'bebedouro_garrafao', 'ar_condicionado')
      on conflict do nothing;
    elsif cardinality(v_linhas) > 1 and v_cat = 'reservatorio' then
      -- As caixas feitas são exatamente as de uma etapa…
      select case when count(*) = 1 then min(l.id::text)::uuid end into v_linha
        from public.cronograma_servicos l
       where l.id = any (v_linhas)
         and not exists (select 1 from public.cronograma_servicos_pontos x where x.linha_id = l.id)
         and l.capacidades = (
           select array_agg(p.capacidade_litros order by p.capacidade_litros)
             from public.pontos_controle p
            where p.id = any (v_feitos)
              and not exists (select 1 from public.cronograma_servicos_pontos x where x.ponto_id = p.id));
      if v_linha is not null then
        insert into public.cronograma_servicos_pontos (ponto_id, linha_id)
        select u, v_linha from unnest(v_feitos) u on conflict do nothing;
      end if;
      -- …ou aquele tamanho só existe numa etapa.
      insert into public.cronograma_servicos_pontos (ponto_id, linha_id)
      select p.id, min(l.id::text)::uuid
        from public.pontos_controle p
        join public.cronograma_servicos l
          on l.id = any (v_linhas) and p.capacidade_litros = any (l.capacidades)
       where p.id = any (v_feitos)
         and not exists (select 1 from public.cronograma_servicos s
                          where s.id = any (v_linhas) and s.capacidades is null)
       group by p.id having count(*) = 1
      on conflict do nothing;
    elsif cardinality(v_linhas) > 1 and v_cat = 'bebedouro' then
      -- O filtro (1019, 1012…) só existe numa linha do local.
      insert into public.cronograma_servicos_pontos (ponto_id, linha_id)
      select p.id, min(l.id::text)::uuid
        from public.pontos_controle p
        join public.cronograma_servicos l
          on l.id = any (v_linhas)
         and lower(trim(l.filtro)) = lower(trim(p.codigo_filtro))
       where p.id = any (v_feitos)
       group by p.id having count(*) = 1
      on conflict do nothing;
    end if;

    v_sobra := array(select u from unnest(v_feitos) u
                      where not exists (select 1 from public.cronograma_servicos_pontos x
                                         where x.ponto_id = u));

    -- O escritório já tinha digitado esta data numa das linhas (e cabem nela): é ela.
    if v_sobra <> '{}' and not v_resolvida and not v_incerta then
      select case when count(distinct l.id) = 1 then min(l.id::text)::uuid end into v_linha
        from public.cronograma_servicos l
        join public.cronograma_servicos_feitos f on f.linha_id = l.id
       where l.id = any (v_linhas) and f.os_id is null and f.data = v.data;
      if exists (select 1 from public.cronograma_servicos l
                  where l.id = v_linha
                    and l.quantidade = cardinality(v_sobra)
                    and not exists (select 1 from public.cronograma_servicos_pontos x
                                     where x.linha_id = l.id)) then
        insert into public.cronograma_servicos_pontos (ponto_id, linha_id)
        select u, v_linha from unnest(v_sobra) u;
        v_sobra := '{}';
      end if;
    end if;

    insert into public.cronograma_servicos_feitos
      (linha_id, data, os_id, pontos, operadores, hora_inicio, hora_termino)
    select x.linha_id, v.data, p_os, array_agg(x.ponto_id), v_oper, v.inicio, v.termino
      from public.cronograma_servicos_pontos x
     where x.ponto_id = any (v_feitos)
     group by x.linha_id;
  else
    -- Sucção: fossa ou gordura já dizem qual é a linha.
    if cardinality(v_linhas) > 1 and v.tipo ~* 'fossa|gordura' then
      select case when count(*) = 1 then array_agg(l.id) else v_linhas end into v_linhas
        from public.cronograma_servicos l
       where l.id = any (v_linhas)
         and coalesce(l.itens, '') || ' ' || l.nome
             ~* (case when v.tipo ~* 'fossa' then 'fossa' else 'gordura' end);
    end if;
    -- Já tinham digitado esta data numa das linhas: é ela.
    if cardinality(v_linhas) > 1 then
      select case when count(distinct f.linha_id) = 1
                  then array[min(f.linha_id::text)::uuid] else v_linhas end
        into v_linhas
        from public.cronograma_servicos_feitos f
       where f.linha_id = any (v_linhas) and f.os_id is null and f.data = v.data;
    end if;
    if cardinality(v_linhas) = 1 and v.formulario_os <> 'pragas' and not v_incerta then
      insert into public.cronograma_servicos_feitos
        (linha_id, data, os_id, operadores, hora_inicio, hora_termino)
      values (v_linhas[1], v.data, p_os, v_oper, v.inicio, v.termino);
      delete from public.cronograma_servicos_conferir where os_id = p_os and resolvido_em is null;
      return;
    end if;
    v_sobra := '{}';
  end if;

  if v_resolvida then return; end if;
  if v_tem_item and v_sobra = '{}' then
    delete from public.cronograma_servicos_conferir where os_id = p_os;
  else
    insert into public.cronograma_servicos_conferir (os_id, categoria, pontos)
    values (p_os, v_cat, v_sobra)
    on conflict (os_id) do update set pontos = excluded.pontos, categoria = excluded.categoria;
  end if;
end
$$;

-- Os gatilhos nunca impedem o técnico de concluir: erro aqui vira aviso no log.
create function privado.cronograma_apos_os()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'ordens_servico' then
    if (old.status in ('concluida', 'conferida')) is distinct from
       (new.status in ('concluida', 'conferida')) then
      begin
        perform privado.cronograma_aplicar_os(new.id);
      exception when others then
        raise warning 'cronograma de serviços, OS %: %', new.id, sqlerrm;
      end;
    end if;
  elsif exists (select 1 from public.ordens_servico
                 where id = new.os_id and status in ('concluida', 'conferida')) then
    begin
      perform privado.cronograma_aplicar_os(new.os_id);
    exception when others then
      raise warning 'cronograma de serviços, OS %: %', new.os_id, sqlerrm;
    end;
  end if;
  return null;
end
$$;

create trigger cronograma_servicos after update of status on public.ordens_servico
  for each row execute function privado.cronograma_apos_os();
create trigger cronograma_servicos after update of data, nao_realizado on public.os_execucao
  for each row when (old.data is distinct from new.data
                     or old.nao_realizado is distinct from new.nao_realizado)
  execute function privado.cronograma_apos_os();
create trigger cronograma_servicos
  after update of limpo, limpeza_serpentina, limpeza_gabinete, limpeza_dreno, nao_realizado
  on public.os_pontos
  for each row when (
    (old.limpo, old.limpeza_serpentina, old.limpeza_gabinete, old.limpeza_dreno, old.nao_realizado)
    is distinct from
    (new.limpo, new.limpeza_serpentina, new.limpeza_gabinete, new.limpeza_dreno, new.nao_realizado))
  execute function privado.cronograma_apos_os();

-- Ligou o cliente numa linha: as O.S dele que estavam esperando são vistas de novo.
create function privado.cronograma_linha_ligada()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare v_os uuid;
begin
  if new.cliente_id is not null then
    for v_os in
      select c.os_id from public.cronograma_servicos_conferir c
        join public.ordens_servico o on o.id = c.os_id
       where c.resolvido_em is null and c.categoria = new.categoria and o.cliente_id = new.cliente_id
    loop
      perform privado.cronograma_aplicar_os(v_os);
    end loop;
  end if;
  return null;
end
$$;
create trigger linha_ligada after insert or update of cliente_id, endereco_id, ativo
  on public.cronograma_servicos
  for each row execute function privado.cronograma_linha_ligada();

revoke execute on function privado.cronograma_categoria_os(uuid),
  privado.cronograma_operadores_os(uuid),
  privado.cronograma_criar_linha(uuid, text), privado.cronograma_aplicar_os(uuid),
  privado.cronograma_apos_os(), privado.cronograma_linha_ligada() from public, authenticated;

-- -----------------------------------------------------------------------------
-- Telas
-- -----------------------------------------------------------------------------

-- Todas as linhas, cada uma com os grupos de itens por data. Devolve um json só (são
-- mais de mil linhas, e a consulta comum corta em mil).
create function public.cronograma_servicos_lista()
returns jsonb
language sql stable
set search_path = ''
as $$
  with item as (
    -- Cada item ligado à linha, com a última vez que foi feito.
    select x.linha_id, p.id as ponto_id, p.numero, p.area, p.capacidade_litros,
           case when p.tipo = 'coifa' then coalesce(p.quantidade, 1) else 1 end as unidades,
           (select max(f.data) from public.cronograma_servicos_feitos f
             where f.linha_id = x.linha_id and (f.pontos is null or p.id = any (f.pontos))) as data
      from public.cronograma_servicos_pontos x
      join public.pontos_controle p on p.id = x.ponto_id
     where p.ativo and p.situacao_fixa is null
  ), total as (
    select linha_id, sum(unidades)::int as n from item group by linha_id
  ), grupo as (
    select linha_id, data, sum(unidades)::int as quantidade,
           jsonb_agg(jsonb_build_object('id', ponto_id, 'numero', numero, 'area', area,
                                        'litros', capacidade_litros) order by numero) as pontos
      from item group by linha_id, data
    union all
    -- Itens que a planilha conta e ainda não apareceram em O.S: valem pela data da linha.
    select l.id, (select max(f.data) from public.cronograma_servicos_feitos f
                   where f.linha_id = l.id and f.pontos is null),
           l.quantidade - coalesce(t.n, 0), '[]'::jsonb
      from public.cronograma_servicos l
      left join total t on t.linha_id = l.id
     where t.n is null or l.quantidade > t.n
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by r.nome), '[]'::jsonb)
    from (
      select l.id, l.categoria, l.nome, l.cliente_id, l.endereco_id, l.tipo, l.itens, l.quantidade,
             l.filtro, l.periodicidade_meses, l.observacoes, l.ativo,
             coalesce(nullif(c.nome_fantasia, ''), c.nome) as cliente,
             nullif(concat_ws(', ', nullif(e.apelido, ''), nullif(e.logradouro, ''),
                              nullif(e.numero, ''), nullif(e.cidade, '')), '') as endereco,
             (select jsonb_agg(jsonb_build_object('data', g.data, 'quantidade', g.quantidade,
                                                  'pontos', g.pontos) order by g.data nulls first)
                from grupo g where g.linha_id = l.id) as grupos,
             (select jsonb_build_object('operadores', f.operadores, 'inicio', f.hora_inicio,
                                        'termino', f.hora_termino, 'observacao', f.observacao,
                                        'os_id', f.os_id, 'os_numero', o.numero)
                from public.cronograma_servicos_feitos f
                left join public.ordens_servico o on o.id = f.os_id
               where f.linha_id = l.id order by f.data desc, f.criado_em desc limit 1) as ultimo,
             (select jsonb_build_object('id', o.id, 'numero', o.numero, 'data', o.data_agendada)
                from public.ordens_servico o
                join public.tipos_servico t on t.id = o.tipo_servico_id
               where o.cliente_id = l.cliente_id
                 and (l.endereco_id is null or o.endereco_id = l.endereco_id)
                 and o.status in ('agendada', 'em_execucao')
                 and not o.treinamento
                 and case l.categoria
                       when 'reservatorio' then t.formulario_os = 'reservatorio'
                       when 'coifa' then t.formulario_os = 'coifa' or t.nome ilike '%exaustor%'
                       when 'bebedouro' then t.formulario_os = 'bebedouro'
                       when 'ar_condicionado' then t.formulario_os = 'ar_condicionado'
                       when 'succao' then t.nome ~* 'fossa|gordura|suc[cç]|desentup|hidrojat'
                       when 'insetos' then t.formulario_os = 'pragas_simples' and t.nome !~* 'roedor'
                       else false
                     end
               order by o.data_agendada limit 1) as agendada
        from public.cronograma_servicos l
        left join public.clientes c on c.id = l.cliente_id
        left join public.enderecos e on e.id = l.endereco_id
    ) r
$$;

-- O escritório diz de qual linha é o que foi feito na O.S.
--   escolhas: [{"linha": uuid, "pontos": [uuid…]}]; vazio = não é do cronograma
--   nova:     cria a linha para o que não foi escolhido
create function public.cronograma_servicos_resolver(p_os uuid, escolhas jsonb, nova boolean default false)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_conf     public.cronograma_servicos_conferir;
  v_escolhas jsonb := coalesce(escolhas, '[]'::jsonb);
  v_linha    uuid;
  v_os       record;
begin
  if not privado.pode_gerir_os() then
    raise exception 'Só o escritório confere o cronograma.' using errcode = '42501';
  end if;
  select * into v_conf from public.cronograma_servicos_conferir
   where os_id = p_os and resolvido_em is null for update;
  if v_conf.os_id is null then
    raise exception 'Esta O.S já foi conferida. Atualize a página.';
  end if;
  select o.cliente_id, o.endereco_id, e.data,
         (e.hora_inicio  at time zone 'America/Sao_Paulo')::time as inicio,
         (e.hora_termino at time zone 'America/Sao_Paulo')::time as termino
    into v_os
    from public.ordens_servico o join public.os_execucao e on e.os_id = o.id where o.id = p_os;

  -- Primeiro: assim o gatilho da linha não tenta resolver esta O.S de novo.
  update public.cronograma_servicos_conferir
     set resolvido_em = now(), resolvido_por = auth.uid() where os_id = p_os;

  if nova then
    v_linha := privado.cronograma_criar_linha(p_os, v_conf.categoria);
    v_escolhas := v_escolhas || jsonb_build_array(jsonb_build_object(
      'linha', v_linha,
      'pontos', (select coalesce(jsonb_agg(u), '[]') from unnest(v_conf.pontos) u
                  where not exists (select 1 from jsonb_array_elements(v_escolhas) x
                                     where x -> 'pontos' ? u::text))));
  end if;

  -- A linha que ainda não tinha cliente (ou endereço) passa a ser a da O.S.
  update public.cronograma_servicos l
     set cliente_id = v_os.cliente_id, endereco_id = v_os.endereco_id
    from jsonb_array_elements(v_escolhas) x
   where l.id = (x ->> 'linha')::uuid
     and (l.cliente_id is null or (l.cliente_id = v_os.cliente_id and l.endereco_id is null));

  if v_conf.pontos <> '{}' then
    insert into public.cronograma_servicos_pontos (ponto_id, linha_id)
    select u::uuid, (x ->> 'linha')::uuid
      from jsonb_array_elements(v_escolhas) x, jsonb_array_elements_text(x -> 'pontos') u
     where u::uuid = any (v_conf.pontos)
    on conflict (ponto_id) do update set linha_id = excluded.linha_id;
    perform privado.cronograma_aplicar_os(p_os);
  else
    insert into public.cronograma_servicos_feitos
      (linha_id, data, os_id, operadores, hora_inicio, hora_termino)
    select distinct (x ->> 'linha')::uuid, v_os.data, p_os,
           privado.cronograma_operadores_os(p_os), v_os.inicio, v_os.termino
      from jsonb_array_elements(v_escolhas) x
    on conflict (linha_id, os_id) do nothing;
  end if;
end
$$;

revoke execute on function public.cronograma_servicos_lista(),
  public.cronograma_servicos_resolver(uuid, jsonb, boolean) from public, anon;
grant execute on function public.cronograma_servicos_lista(),
  public.cronograma_servicos_resolver(uuid, jsonb, boolean) to authenticated;
