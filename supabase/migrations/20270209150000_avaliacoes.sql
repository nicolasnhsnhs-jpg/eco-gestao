-- =============================================================================
-- O.S de Avaliação (pedido de 28/11/2026): o técnico vai ao cliente avaliar o
-- serviço antes da proposta (reservatório, bebedouro, coifa, pragas, limpeza de
-- teto/paredes ou pisos, sucção/desentupimento).
--
-- Separada das O.S de contrato e avulsa: não entra em certificado, faturamento
-- nem comissão. O escritório emite (cliente, data, técnicos e os modelos de
-- ficha); o técnico preenche as fichas no celular, tira fotos e conclui; o
-- escritório baixa o PDF e faz a proposta a partir dela.
--
--   public.avaliacoes          a O.S de avaliação; "solicitacao" (jsonb) é o que o
--                              escritório preenche (quem pediu, atendente…) e
--                              "respostas" (jsonb, só pela função) o que o técnico
--                              preenche: { "<modelo>": {...}, "_visita": {...} }
--   public.avaliacao_tecnicos  quem vai fazer
--
-- Número por ano: "AV Nº 001/2026". Fotos no Storage em
-- clientes/<cliente>/avaliacao/<id>/<técnico>-….jpg.
-- =============================================================================

create table public.avaliacoes (
  id                   uuid primary key default gen_random_uuid(),
  numero               integer not null,
  ano                  integer not null,
  cliente_id           uuid not null references public.clientes (id) on delete restrict,
  endereco_id          uuid references public.enderecos (id) on delete set null,
  -- Copiados na emissão (o técnico não enxerga o cadastro de clientes).
  cliente_nome         text not null,
  cliente_documento    text,
  local                text check (char_length(local) <= 300),
  endereco_texto       text check (char_length(endereco_texto) <= 500),
  data                 date not null,
  hora                 time,
  -- Fichas a preencher (ver avaliacaoModelos.ts).
  modelos              text[] not null check (
                         cardinality(modelos) between 1 and 8
                         and modelos <@ array['reservatorio', 'bebedouro', 'coifa', 'pragas_diversas',
                                              'insetos_roedores', 'teto_paredes', 'pisos_estacionamentos',
                                              'succao']::text[]),
  solicitacao          jsonb not null default '{}' check (jsonb_typeof(solicitacao) = 'object'),
  respostas            jsonb not null default '{}' check (jsonb_typeof(respostas) = 'object'
                                                          and pg_column_size(respostas) < 400000),
  observacoes          text check (char_length(observacoes) <= 4000),
  status               text not null default 'pendente'
                         check (status in ('pendente', 'concluida', 'cancelada')),
  concluida_em         timestamptz,
  concluida_por        uuid references public.perfis (id),
  proposta_id          uuid references public.propostas (id) on delete set null,
  cancelada_em         timestamptz,
  motivo_cancelamento  text,
  criado_em            timestamptz not null default now(),
  criado_por           uuid references public.perfis (id),
  atualizado_em        timestamptz not null default now(),
  atualizado_por       uuid references public.perfis (id),
  unique (ano, numero)
);

comment on table public.avaliacoes is 'O.S de avaliação: visita técnica antes da proposta, com as fichas de cada serviço.';

create index avaliacoes_cliente_idx on public.avaliacoes (cliente_id, data desc);
create index avaliacoes_endereco_idx on public.avaliacoes (endereco_id);
create index avaliacoes_status_idx on public.avaliacoes (status, data desc);
create index avaliacoes_proposta_idx on public.avaliacoes (proposta_id);
create index avaliacoes_criado_por_idx on public.avaliacoes (criado_por);
create index avaliacoes_atualizado_por_idx on public.avaliacoes (atualizado_por);
create index avaliacoes_concluida_por_idx on public.avaliacoes (concluida_por);

create table public.avaliacao_tecnicos (
  avaliacao_id  uuid not null references public.avaliacoes (id) on delete cascade,
  perfil_id     uuid not null references public.perfis (id),
  nome          text not null,
  ordem         integer not null default 0,
  primary key (avaliacao_id, perfil_id)
);

create index avaliacao_tecnicos_perfil_idx on public.avaliacao_tecnicos (perfil_id);

comment on table public.avaliacao_tecnicos is 'Técnicos que fazem a O.S de avaliação.';

create or replace function privado.antes_salvar_avaliacao()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.ano := extract(year from new.data)::integer;
    perform pg_advisory_xact_lock(hashtext('avaliacao_numero'), new.ano);
    select coalesce(max(a.numero), 0) + 1 into new.numero
      from public.avaliacoes a where a.ano = new.ano;
    new.status := 'pendente';
    new.concluida_em := null;
    new.concluida_por := null;
    new.respostas := '{}';
  end if;
  return new;
end
$$;

revoke execute on function privado.antes_salvar_avaliacao() from public;

create trigger antes_salvar before insert on public.avaliacoes
  for each row execute function privado.antes_salvar_avaliacao();
create trigger carimbar before insert or update on public.avaliacoes
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.avaliacoes
  for each row execute function privado.registrar_auditoria();
create trigger auditoria after insert or update or delete on public.avaliacao_tecnicos
  for each row execute function privado.registrar_auditoria();

create or replace function privado.avaliacao_e_minha(p_avaliacao uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.avaliacao_tecnicos t
     where t.avaliacao_id = p_avaliacao and t.perfil_id = (select auth.uid())
  )
$$;

revoke execute on function privado.avaliacao_e_minha(uuid) from public;
grant execute on function privado.avaliacao_e_minha(uuid) to authenticated;

create or replace function privado.pode_gerir_avaliacao(p_cliente uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select privado.pode_gerir_os() and privado.pode_ver_cliente(p_cliente)
$$;

grant execute on function privado.pode_gerir_avaliacao(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Permissões: o escritório vê e emite; o técnico vê só as dele.
-- -----------------------------------------------------------------------------
alter table public.avaliacoes enable row level security;
alter table public.avaliacao_tecnicos enable row level security;

create policy "ver avaliação" on public.avaliacoes for select to authenticated
  using (privado.pode_gerir_avaliacao(cliente_id) or privado.avaliacao_e_minha(id));
create policy "escritório emite avaliação" on public.avaliacoes for insert to authenticated
  with check (privado.pode_gerir_avaliacao(cliente_id));
create policy "escritório altera avaliação" on public.avaliacoes for update to authenticated
  using (privado.pode_gerir_avaliacao(cliente_id))
  with check (privado.pode_gerir_avaliacao(cliente_id));

revoke all on public.avaliacoes from anon, authenticated;
grant select on public.avaliacoes to authenticated;
grant insert (numero, ano, cliente_id, endereco_id, cliente_nome, cliente_documento, local,
              endereco_texto, data, hora, modelos, solicitacao, observacoes)
  on public.avaliacoes to authenticated;
grant update (local, endereco_texto, data, hora, modelos, solicitacao, observacoes, proposta_id)
  on public.avaliacoes to authenticated;
grant all on public.avaliacoes to service_role;

create policy "ver técnicos da avaliação" on public.avaliacao_tecnicos for select to authenticated
  using (
    perfil_id = (select auth.uid())
    or privado.avaliacao_e_minha(avaliacao_id)
    or exists (
      select 1 from public.avaliacoes a
       where a.id = avaliacao_id and privado.pode_gerir_avaliacao(a.cliente_id)
    )
  );

revoke all on public.avaliacao_tecnicos from anon, authenticated;
grant select on public.avaliacao_tecnicos to authenticated;
grant all on public.avaliacao_tecnicos to service_role;

-- Escritório escolhe quem vai.
create or replace function public.avaliacao_definir_tecnicos(avaliacao uuid, tecnicos uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_a  public.avaliacoes;
  v_id uuid;
  v_i  integer := 0;
begin
  select * into v_a from public.avaliacoes a where a.id = avaliacao_definir_tecnicos.avaliacao;
  if not found or not privado.pode_gerir_avaliacao(v_a.cliente_id) then
    raise exception 'Avaliação não encontrada.' using errcode = 'P0002';
  end if;
  if v_a.status = 'cancelada' then
    raise exception 'Avaliação cancelada.' using errcode = '23514';
  end if;
  if coalesce(array_length(tecnicos, 1), 0) = 0 then
    raise exception 'Escolha pelo menos um técnico.' using errcode = '23514';
  end if;

  delete from public.avaliacao_tecnicos t
   where t.avaliacao_id = v_a.id and not (t.perfil_id = any (tecnicos));

  foreach v_id in array tecnicos loop
    v_i := v_i + 1;
    insert into public.avaliacao_tecnicos (avaliacao_id, perfil_id, nome, ordem)
    select v_a.id, f.id, f.nome, v_i
      from public.perfis f
     where f.id = v_id and f.ativo
    on conflict (avaliacao_id, perfil_id) do update set ordem = excluded.ordem;
    if not found then
      raise exception 'Usuário inativo ou não encontrado.' using errcode = '23514';
    end if;
  end loop;
end
$$;

revoke execute on function public.avaliacao_definir_tecnicos(uuid, uuid[]) from public, anon;
grant execute on function public.avaliacao_definir_tecnicos(uuid, uuid[]) to authenticated;

-- O técnico (ou o escritório) grava as fichas; "concluir" fecha a avaliação.
-- Depois de concluída, só o escritório mexe.
create or replace function public.avaliacao_salvar(avaliacao uuid, respostas jsonb, concluir boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_a        public.avaliacoes;
  v_gestao   boolean;
begin
  select * into v_a from public.avaliacoes a where a.id = avaliacao_salvar.avaliacao;
  if not found then
    raise exception 'Avaliação não encontrada.' using errcode = 'P0002';
  end if;
  v_gestao := privado.pode_gerir_avaliacao(v_a.cliente_id);
  if not (v_gestao or privado.avaliacao_e_minha(v_a.id)) then
    raise exception 'Avaliação não encontrada.' using errcode = 'P0002';
  end if;
  if v_a.status = 'cancelada' then
    raise exception 'Esta avaliação foi cancelada.' using errcode = '23514';
  end if;
  if v_a.status = 'concluida' and not v_gestao then
    raise exception 'Esta avaliação já foi concluída. Peça ao escritório para reabrir.' using errcode = '23514';
  end if;
  if respostas is null or jsonb_typeof(respostas) <> 'object' then
    raise exception 'Respostas inválidas.' using errcode = '22023';
  end if;

  update public.avaliacoes a
     set respostas = avaliacao_salvar.respostas,
         status = case when concluir then 'concluida' else a.status end,
         concluida_em = case when concluir then coalesce(a.concluida_em, now()) else a.concluida_em end,
         concluida_por = case when concluir then coalesce(a.concluida_por, (select auth.uid()))
                              else a.concluida_por end
   where a.id = v_a.id;
end
$$;

revoke execute on function public.avaliacao_salvar(uuid, jsonb, boolean) from public, anon;
grant execute on function public.avaliacao_salvar(uuid, jsonb, boolean) to authenticated;

-- Escritório reabre para o técnico corrigir.
create or replace function public.avaliacao_reabrir(avaliacao uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_a public.avaliacoes;
begin
  select * into v_a from public.avaliacoes a where a.id = avaliacao_reabrir.avaliacao;
  if not found or not privado.pode_gerir_avaliacao(v_a.cliente_id) then
    raise exception 'Avaliação não encontrada.' using errcode = 'P0002';
  end if;
  if v_a.status <> 'concluida' then
    raise exception 'Só reabre avaliação concluída.' using errcode = '23514';
  end if;
  update public.avaliacoes a
     set status = 'pendente', concluida_em = null, concluida_por = null
   where a.id = v_a.id;
end
$$;

revoke execute on function public.avaliacao_reabrir(uuid) from public, anon;
grant execute on function public.avaliacao_reabrir(uuid) to authenticated;

create or replace function public.cancelar_avaliacao(avaliacao uuid, motivo text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_a public.avaliacoes;
begin
  select * into v_a from public.avaliacoes a where a.id = cancelar_avaliacao.avaliacao;
  if not found or not privado.pode_gerir_avaliacao(v_a.cliente_id) then
    raise exception 'Avaliação não encontrada.' using errcode = 'P0002';
  end if;
  if char_length(btrim(coalesce(motivo, ''))) < 3 then
    raise exception 'Informe o motivo.' using errcode = '23514';
  end if;
  update public.avaliacoes a
     set status = 'cancelada', cancelada_em = now(), motivo_cancelamento = btrim(motivo)
   where a.id = v_a.id;
end
$$;

revoke execute on function public.cancelar_avaliacao(uuid, text) from public, anon;
grant execute on function public.cancelar_avaliacao(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: fotos da avaliação (clientes/<cliente>/avaliacao/<id>/<técnico>-….jpg).
-- -----------------------------------------------------------------------------
create or replace function privado.avaliacao_do_caminho(caminho text)
returns uuid
language sql immutable
set search_path = ''
as $$
  select case
    when (storage.foldername(caminho))[1] = 'clientes'
     and (storage.foldername(caminho))[3] = 'avaliacao'
     and (storage.foldername(caminho))[4] ~ '^[0-9a-f-]{36}$'
    then (storage.foldername(caminho))[4]::uuid
  end
$$;

grant execute on function privado.avaliacao_do_caminho(text) to authenticated;

-- Quem pode mexer nas fotos: o técnico da avaliação ou o escritório, enquanto aberta.
create or replace function privado.pode_fotografar_avaliacao(p_avaliacao uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.avaliacoes a
     where a.id = p_avaliacao and a.status <> 'cancelada'
       and (privado.pode_gerir_avaliacao(a.cliente_id)
            or (a.status = 'pendente' and privado.avaliacao_e_minha(a.id)))
  )
$$;

revoke execute on function privado.pode_fotografar_avaliacao(uuid) from public;
grant execute on function privado.pode_fotografar_avaliacao(uuid) to authenticated;

create policy "enviar foto da avaliação" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'arquivos'
    and privado.pode_fotografar_avaliacao(privado.avaliacao_do_caminho(name))
    and storage.filename(name) like (select auth.uid())::text || '-%'
  );

create policy "ver fotos da avaliação" on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and privado.avaliacao_do_caminho(name) is not null
    and exists (select 1 from public.avaliacoes a where a.id = privado.avaliacao_do_caminho(name))
  );

create policy "apagar foto da avaliação" on storage.objects for delete to authenticated
  using (
    bucket_id = 'arquivos'
    and privado.pode_fotografar_avaliacao(privado.avaliacao_do_caminho(name))
    and (storage.filename(name) like (select auth.uid())::text || '-%'
         or exists (select 1 from public.avaliacoes a
                     where a.id = privado.avaliacao_do_caminho(name)
                       and privado.pode_gerir_avaliacao(a.cliente_id)))
  );
