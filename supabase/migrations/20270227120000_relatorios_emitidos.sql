-- =============================================================================
-- Relatórios mensais emitidos (Administrativo > Relatórios).
--
-- Até aqui o relatório só existia na tela: gerava o PDF e sumia. Agora, ao ver ou
-- baixar o PDF, o relatório fica gravado com o texto conferido pelo ADM (o mesmo
-- objeto que monta o PDF), para aparecer em "Últimos relatórios emitidos", abrir
-- o PDF de novo ou reabrir para corrigir.
--
-- Quem acessa: os mesmos de quem emite certificado (admin e todo administrativo,
-- principal ou não; o ADM normal só não apaga).
-- =============================================================================

create table public.relatorios_emitidos (
  id             uuid primary key default gen_random_uuid(),
  cliente_id     uuid references public.clientes (id) on delete set null,
  -- Nome do cliente como saiu no relatório (fica mesmo se o cadastro mudar).
  cliente_nome   text not null default '',
  -- Mês de referência ("2026-11") e período das OS.
  mes            text not null check (mes ~ '^\d{4}-\d{2}$'),
  periodo_de     date,
  periodo_ate    date,
  titulo         text not null default '',
  os_ids         uuid[] not null default '{}',
  -- O relatório inteiro como foi conferido (visitas, gráfico, produtos, parecer…).
  dados          jsonb not null,
  criado_em      timestamptz not null default now(),
  criado_por     uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id)
);

comment on table public.relatorios_emitidos is
  'Relatórios técnicos mensais gerados em Administrativo > Relatórios, com o texto conferido.';

create index relatorios_emitidos_atualizado_idx on public.relatorios_emitidos (atualizado_em desc);
create index relatorios_emitidos_cliente_idx on public.relatorios_emitidos (cliente_id);
create index relatorios_emitidos_criado_por_idx on public.relatorios_emitidos (criado_por);
create index relatorios_emitidos_atualizado_por_idx on public.relatorios_emitidos (atualizado_por);

create trigger carimbar before insert or update on public.relatorios_emitidos
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.relatorios_emitidos
  for each row execute function privado.registrar_auditoria();

alter table public.relatorios_emitidos enable row level security;

create policy "quem emite certificado vê relatórios" on public.relatorios_emitidos
  for select to authenticated
  using (privado.pode_emitir_certificado());
create policy "quem emite certificado grava relatórios" on public.relatorios_emitidos
  for insert to authenticated
  with check (privado.pode_emitir_certificado());
create policy "quem emite certificado corrige relatórios" on public.relatorios_emitidos
  for update to authenticated
  using (privado.pode_emitir_certificado())
  with check (privado.pode_emitir_certificado());
create policy "quem emite certificado apaga relatórios" on public.relatorios_emitidos
  for delete to authenticated
  using (privado.pode_emitir_certificado());
-- O ADM normal emite, reabre e corrige; só não apaga (como no resto do sistema).
create policy "ADM normal não apaga" on public.relatorios_emitidos
  as restrictive for delete to authenticated using (not privado.adm_restrito());

revoke all on public.relatorios_emitidos from anon, authenticated;
grant select, insert, update, delete on public.relatorios_emitidos to authenticated;
grant all on public.relatorios_emitidos to service_role;
