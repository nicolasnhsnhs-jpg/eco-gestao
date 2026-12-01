-- =============================================================================
-- Controle de contratos (Financeiro > Planilha > Controle de contratos).
--
-- A planilha "CONTROLE DE CONTRATOS" que o financeiro imprime todo mês para bater à
-- mão: um contrato por linha, com a nota do mês, o boleto, o vencimento, os valores e
-- as observações. Os valores vêm dos contratos e das notas; aqui ficam só as
-- anotações que o financeiro escreve:
--
--   controle_contratos      o que vale para todos os meses (observações como
--                           "Pedido: 4504003597", "Mandar NF pelo WhatsApp", e os
--                           aditivos, como "R$ 780,00 Aditivo")
--   controle_contratos_mes  o que vale só naquele mês (anotação e "conferido")
--
-- Quem vê e mexe: só Admin e Financeiro, como o resto do financeiro.
-- =============================================================================

create table public.controle_contratos (
  contrato_id     uuid primary key references public.contratos (id) on delete cascade,
  observacoes     text not null default '' check (char_length(observacoes) <= 1000),
  aditivos        text not null default '' check (char_length(aditivos) <= 1000),
  criado_em       timestamptz not null default now(),
  criado_por      uuid references public.perfis (id),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid references public.perfis (id)
);

comment on table public.controle_contratos is
  'Observações e aditivos do contrato no controle de contratos do financeiro (valem para todos os meses).';

create table public.controle_contratos_mes (
  contrato_id     uuid not null references public.contratos (id) on delete cascade,
  -- Mês de referência (sempre o dia 1), o mesmo da competência da nota.
  competencia     date not null check (extract(day from competencia) = 1),
  anotacao        text not null default '' check (char_length(anotacao) <= 1000),
  conferido       boolean not null default false,
  criado_em       timestamptz not null default now(),
  criado_por      uuid references public.perfis (id),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid references public.perfis (id),
  primary key (contrato_id, competencia)
);

comment on table public.controle_contratos_mes is
  'Anotação e "conferido" de um contrato num mês, no controle de contratos do financeiro.';

-- A tela lê um mês inteiro de uma vez.
create index controle_contratos_mes_competencia_idx on public.controle_contratos_mes (competencia);

create trigger carimbar before insert or update on public.controle_contratos
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.controle_contratos
  for each row execute function privado.registrar_auditoria();
create trigger carimbar before insert or update on public.controle_contratos_mes
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.controle_contratos_mes
  for each row execute function privado.registrar_auditoria();

alter table public.controle_contratos enable row level security;
alter table public.controle_contratos_mes enable row level security;

create policy "financeiro vê controle" on public.controle_contratos for select to authenticated
  using ((select privado.tem_acesso_total()));
create policy "financeiro anota controle" on public.controle_contratos for insert to authenticated
  with check ((select privado.tem_acesso_total()));
create policy "financeiro altera controle" on public.controle_contratos for update to authenticated
  using ((select privado.tem_acesso_total()))
  with check ((select privado.tem_acesso_total()));

create policy "financeiro vê controle do mês" on public.controle_contratos_mes for select to authenticated
  using ((select privado.tem_acesso_total()));
create policy "financeiro anota controle do mês" on public.controle_contratos_mes for insert to authenticated
  with check ((select privado.tem_acesso_total()));
create policy "financeiro altera controle do mês" on public.controle_contratos_mes for update to authenticated
  using ((select privado.tem_acesso_total()))
  with check ((select privado.tem_acesso_total()));

revoke all on public.controle_contratos, public.controle_contratos_mes from anon;
revoke delete on public.controle_contratos, public.controle_contratos_mes from authenticated;
grant select, insert, update on public.controle_contratos, public.controle_contratos_mes to authenticated;
