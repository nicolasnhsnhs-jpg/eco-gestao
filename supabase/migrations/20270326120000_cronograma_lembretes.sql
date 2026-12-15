-- =============================================================================
-- Cronograma: lembretes internos (só para o escritório).
--
-- Ex.: "Walk Office – avisar a visita um dia antes (WhatsApp da Cristiane)",
-- "Springer – enviar os dados dos técnicos por e-mail", "Controlar portal Randon".
-- Valem para todos os meses (não são copiados mês a mês) e NUNCA vão para o cliente:
-- ficam numa tabela à parte, que a função "cronograma" (o e-mail do aviso) não lê.
--
--   rota_id e cliente_id vazios  lembrete geral (no topo da aba)
--   só rota_id                   lembrete da rota (no topo da rota)
--   rota_id + cliente_id         lembrete do cliente naquela rota (na linha dele)
--   só cliente_id                lembrete do cliente em qualquer rota
-- =============================================================================

create table public.cronograma_lembretes (
  id             uuid primary key default gen_random_uuid(),
  rota_id        uuid references public.os_rotas (id) on delete cascade,
  cliente_id     uuid references public.clientes (id) on delete cascade,
  texto          text not null check (char_length(btrim(texto)) between 1 and 2000),
  ordem          integer not null default 0,
  criado_em      timestamptz not null default now(),
  criado_por     uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id)
);

create index cronograma_lembretes_rota_idx on public.cronograma_lembretes (rota_id);
create index cronograma_lembretes_cliente_idx on public.cronograma_lembretes (cliente_id);

create trigger carimbar before insert or update on public.cronograma_lembretes
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.cronograma_lembretes
  for each row execute function privado.registrar_auditoria();

alter table public.cronograma_lembretes enable row level security;

create policy "escritório vê lembretes do cronograma" on public.cronograma_lembretes
  for select to authenticated using (privado.pode_gerir_os());
create policy "escritório cria lembretes do cronograma" on public.cronograma_lembretes
  for insert to authenticated with check (privado.pode_gerir_os());
create policy "escritório altera lembretes do cronograma" on public.cronograma_lembretes
  for update to authenticated using (privado.pode_gerir_os()) with check (privado.pode_gerir_os());
create policy "escritório apaga lembretes do cronograma" on public.cronograma_lembretes
  for delete to authenticated using (privado.pode_gerir_os());

revoke all on public.cronograma_lembretes from anon, authenticated;
grant select, insert, update, delete on public.cronograma_lembretes to authenticated;
grant all on public.cronograma_lembretes to service_role;

comment on table public.cronograma_lembretes is
  'Lembretes internos do cronograma (ex.: avisar o cliente um dia antes, enviar dados do técnico, portal). Nunca vão no e-mail ao cliente.';
