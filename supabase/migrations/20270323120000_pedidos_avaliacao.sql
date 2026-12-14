-- =============================================================================
-- Pedido de avaliação (pedido de 14/12/2026): o vendedor lança em Propostas >
-- Pedidos de avaliação o cliente (cadastra se ainda não for cliente), o serviço a
-- avaliar e uma descrição das peculiaridades / do que precisa ser avaliado.
-- O escritório, ao emitir as O.S do dia seguinte, vê os pedidos pendentes e cria
-- a O.S de avaliação a partir do pedido (o formulário já vem preenchido). Aí o
-- pedido fica "atendido" e aponta para a O.S de avaliação.
-- =============================================================================

create table public.pedidos_avaliacao (
  id                 uuid primary key default gen_random_uuid(),
  cliente_id         uuid not null references public.clientes (id) on delete restrict,
  endereco_id        uuid references public.enderecos (id) on delete set null,
  -- Mesmas fichas da O.S de avaliação (ver avaliacaoModelos.ts).
  modelos            text[] not null check (
                       cardinality(modelos) between 1 and 8
                       and modelos <@ array['reservatorio', 'bebedouro', 'coifa', 'pragas_diversas',
                                            'insetos_roedores', 'teto_paredes', 'pisos_estacionamentos',
                                            'succao']::text[]),
  descricao          text not null check (char_length(trim(descricao)) between 1 and 4000),
  contato_nome       text check (char_length(contato_nome) <= 200),
  contato_telefone   text check (char_length(contato_telefone) <= 100),
  data_sugerida      date,
  tipo_proposta      text check (tipo_proposta in ('avulso', 'contrato')),
  status             text not null default 'pendente'
                       check (status in ('pendente', 'atendido', 'cancelado')),
  -- Preenchidos quando o escritório cria a O.S de avaliação. Nome e data ficam
  -- copiados porque o vendedor não enxerga as O.S de avaliação.
  avaliacao_id       uuid references public.avaliacoes (id) on delete set null,
  avaliacao_nome     text,
  avaliacao_data     date,
  atendido_em        timestamptz,
  atendido_por       uuid references public.perfis (id),
  motivo_cancelamento text check (char_length(motivo_cancelamento) <= 500),
  solicitado_por     uuid not null default auth.uid() references public.perfis (id),
  criado_em          timestamptz not null default now(),
  criado_por         uuid references public.perfis (id),
  atualizado_em      timestamptz not null default now(),
  atualizado_por     uuid references public.perfis (id)
);

comment on table public.pedidos_avaliacao is 'Pedido do vendedor para o escritório emitir uma O.S de avaliação.';

create index pedidos_avaliacao_status_idx on public.pedidos_avaliacao (status, criado_em desc);
create index pedidos_avaliacao_cliente_idx on public.pedidos_avaliacao (cliente_id);
create index pedidos_avaliacao_endereco_idx on public.pedidos_avaliacao (endereco_id);
create index pedidos_avaliacao_avaliacao_idx on public.pedidos_avaliacao (avaliacao_id);
create index pedidos_avaliacao_solicitado_idx on public.pedidos_avaliacao (solicitado_por, criado_em desc);
create index pedidos_avaliacao_atendido_por_idx on public.pedidos_avaliacao (atendido_por);
create index pedidos_avaliacao_criado_por_idx on public.pedidos_avaliacao (criado_por);
create index pedidos_avaliacao_atualizado_por_idx on public.pedidos_avaliacao (atualizado_por);

-- Quem pede é quem está logado; um pedido novo sempre começa pendente.
create or replace function privado.antes_salvar_pedido_avaliacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.solicitado_por := (select auth.uid());
    new.status := 'pendente';
    new.avaliacao_id := null;
    new.avaliacao_nome := null;
    new.avaliacao_data := null;
    new.atendido_em := null;
    new.atendido_por := null;
  else
    new.solicitado_por := old.solicitado_por;
    new.cliente_id := old.cliente_id;
    if new.status = 'atendido' and old.status is distinct from 'atendido' then
      new.atendido_em := now();
      new.atendido_por := (select auth.uid());
    end if;
  end if;
  return new;
end
$$;

revoke execute on function privado.antes_salvar_pedido_avaliacao() from public;

create trigger antes_salvar before insert or update on public.pedidos_avaliacao
  for each row execute function privado.antes_salvar_pedido_avaliacao();
create trigger carimbar before insert or update on public.pedidos_avaliacao
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.pedidos_avaliacao
  for each row execute function privado.registrar_auditoria();

-- -----------------------------------------------------------------------------
-- Permissões: o vendedor lança e acompanha os dele (pode corrigir ou cancelar
-- enquanto está pendente); o escritório vê todos e atende.
-- -----------------------------------------------------------------------------
alter table public.pedidos_avaliacao enable row level security;

create policy "ver pedido de avaliação" on public.pedidos_avaliacao for select to authenticated
  using (privado.pode_gerir_os() or solicitado_por = (select auth.uid()));

create policy "lançar pedido de avaliação" on public.pedidos_avaliacao for insert to authenticated
  with check (
    (privado.pode_gerir_os() or privado.meu_papel() = 'vendedor')
    and privado.pode_ver_cliente(cliente_id)
  );

create policy "alterar pedido de avaliação" on public.pedidos_avaliacao for update to authenticated
  using (
    privado.pode_gerir_os()
    or (solicitado_por = (select auth.uid()) and status = 'pendente')
  )
  with check (
    privado.pode_gerir_os()
    or (solicitado_por = (select auth.uid()) and status in ('pendente', 'cancelado')
        and avaliacao_id is null)
  );

revoke all on public.pedidos_avaliacao from anon, authenticated;
grant select, insert, update on public.pedidos_avaliacao to authenticated;
