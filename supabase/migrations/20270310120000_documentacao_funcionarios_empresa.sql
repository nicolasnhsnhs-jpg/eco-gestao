-- =============================================================================
-- Documentação dos funcionários e da empresa (pedido de 09/12/2026, RS primeiro).
--
--   public.documentacao  um arquivo por linha: de um técnico da agenda (pasta do
--                        funcionário, pelo número da agenda) ou da empresa (sem técnico)
--
-- Validade: cada documento tem a data até quando vale (nula = sem validade /
-- indeterminada). Vai para "Vencidos" quando a validade passa OU quando entra uma versão
-- nova do mesmo documento (mesmo técnico + mesmo tipo): a antiga fica marcada
-- substituido_em/substituido_por e nunca mais é enviada.
--
-- Envio ao cliente: só o que tem envia_cliente (segurança: ASO, NRs, ficha de EPI,
-- OT, vedação...). Documento pessoal (CTPS, contrato, comprovante de residência, RG...)
-- fica com envia_cliente = false: só a gestão (admin, financeiro, ADM) vê, e a função de
-- envio recusa.
--
-- Avisos: 30 dias antes de vencer ("vencendo: renovar") e no vencimento ("vencido"),
-- para o ADM e o admin; somem quando entra a versão nova.
--
-- Arquivos no bucket privado "documentacao" (funcionarios/<nº>/..., empresa/...).
-- =============================================================================

create table public.documentacao (
  id              uuid primary key default gen_random_uuid(),
  -- Técnico da agenda dono do documento; nulo = documento da empresa.
  tecnico_numero  int references public.agenda_tecnicos (numero) on update cascade,
  -- Pasta da empresa (Alvarás e licenças, LO FEPAM, Caminhão...); vazio no funcionário.
  pasta           text not null default '' check (char_length(pasta) <= 80),
  -- O que é: "NR 35", "ASO", "CND FEDERAL"... Mesmo técnico + mesmo tipo = mesmo documento.
  tipo            text not null check (char_length(btrim(tipo)) between 1 and 120),
  validade        date,
  envia_cliente   boolean not null default true,
  substituido_em  timestamptz,
  substituido_por uuid references public.documentacao (id) on delete set null,
  caminho         text not null unique,
  nome_arquivo    text not null check (char_length(nome_arquivo) between 1 and 255),
  tamanho         int,
  observacao      text not null default '' check (char_length(observacao) <= 500),
  criado_em       timestamptz not null default now(),
  criado_por      uuid references public.perfis (id),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid references public.perfis (id)
);

comment on table public.documentacao is
  'Documentos dos funcionários (pelo nº da agenda) e da empresa, com validade; vencidos/substituídos não são enviados.';

create index documentacao_tecnico_idx on public.documentacao (tecnico_numero, tipo);
create index documentacao_vigentes_idx on public.documentacao (validade) where substituido_em is null;

create trigger carimbar before insert or update on public.documentacao
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.documentacao
  for each row execute function privado.registrar_auditoria();

-- Chave do "mesmo documento": técnico (ou empresa) + tipo, sem diferenciar maiúsculas,
-- acentos e espaços repetidos.
create or replace function privado.chave_documentacao(p_tipo text)
returns text
language sql immutable
set search_path = ''
as $$
  select regexp_replace(
           translate(lower(btrim(p_tipo)), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc'),
           '\s+', ' ', 'g')
$$;

-- Versão nova → a antiga (mesmo técnico/empresa e tipo, validade menor ou igual) vai
-- para Vencidos.
create or replace function privado.substituir_documentacao()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.substituido_em is not null then
    return null;
  end if;
  update public.documentacao d
     set substituido_em = now(), substituido_por = new.id
   where d.id <> new.id
     and d.substituido_em is null
     and d.tecnico_numero is not distinct from new.tecnico_numero
     and privado.chave_documentacao(d.tipo) = privado.chave_documentacao(new.tipo)
     and (d.validade is null or new.validade is null or d.validade <= new.validade);
  -- Os avisos da versão antiga já não valem.
  update public.avisos a set resolvido_em = now()
    from public.documentacao d
   where a.documentacao_id = d.id and a.resolvido_em is null and d.substituido_por = new.id;
  return null;
end
$$;

revoke execute on function privado.substituir_documentacao() from public;

-- -----------------------------------------------------------------------------
-- Quem vê e quem mexe
-- -----------------------------------------------------------------------------
-- Vê tudo (inclusive pessoal): admin, financeiro e ADM. Vê o que vai ao cliente:
-- também a recepção (SAC) e os vendedores, que mandam a documentação.
create or replace function privado.ve_documentacao(p_envia_cliente boolean)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.tem_acesso_gestao()
      or (p_envia_cliente and coalesce(privado.meu_papel() in ('recepcao', 'vendedor'), false))
$$;

revoke execute on function privado.ve_documentacao(boolean) from public;
grant execute on function privado.ve_documentacao(boolean) to authenticated;

alter table public.documentacao enable row level security;

create policy "documentação: vê" on public.documentacao for select to authenticated
  using (privado.ve_documentacao(envia_cliente));
create policy "documentação: cadastra" on public.documentacao for insert to authenticated
  with check (privado.tem_acesso_gestao());
create policy "documentação: altera" on public.documentacao for update to authenticated
  using (privado.tem_acesso_gestao()) with check (privado.tem_acesso_gestao());
create policy "documentação: apaga" on public.documentacao for delete to authenticated
  using (privado.tem_acesso_gestao());

revoke all on public.documentacao from anon, authenticated;
grant select, insert, delete on public.documentacao to authenticated;
grant update (pasta, tipo, validade, envia_cliente, substituido_em, substituido_por, observacao)
  on public.documentacao to authenticated;
grant all on public.documentacao to service_role;

create trigger substituir after insert on public.documentacao
  for each row execute function privado.substituir_documentacao();

-- -----------------------------------------------------------------------------
-- Arquivos (bucket privado)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentacao', 'documentacao', false, 20 * 1024 * 1024,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "documentação: baixa arquivo" on storage.objects for select to authenticated
  using (
    bucket_id = 'documentacao'
    and exists (select 1 from public.documentacao d
                 where d.caminho = name and privado.ve_documentacao(d.envia_cliente))
  );
create policy "documentação: envia arquivo" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentacao' and privado.tem_acesso_gestao());
create policy "documentação: apaga arquivo" on storage.objects for delete to authenticated
  using (bucket_id = 'documentacao' and privado.tem_acesso_gestao());

-- -----------------------------------------------------------------------------
-- Avisos de validade
-- -----------------------------------------------------------------------------
alter table public.avisos
  add column documentacao_id uuid references public.documentacao (id) on delete cascade;

create index avisos_documentacao_idx on public.avisos (documentacao_id) where documentacao_id is not null;

create or replace function privado.gerar_avisos_documentacao()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_hoje  date := privado.hoje();
  v_total integer;
begin
  insert into public.avisos (papel_destino, tipo, titulo, mensagem, link, documentacao_id, chave_unica)
  select
    'administrativo',
    'documentacao_vencendo',
    case when d.validade < v_hoje then 'Documento vencido: renovar'
         else 'Documento vencendo: renovar' end,
    concat_ws(' · ',
      coalesce(t.numero || ' ' || t.nome, 'Empresa'),
      d.tipo,
      case when d.validade < v_hoje then 'venceu em ' else 'vale até ' end
        || to_char(d.validade, 'DD/MM/YYYY')),
    case when d.tecnico_numero is null then '/documentos/empresa'
         else '/documentos/funcionarios?tecnico=' || d.tecnico_numero end,
    d.id,
    'documentacao:' || d.id || case when d.validade < v_hoje then ':vencido' else ':vencendo' end
  from public.documentacao d
  left join public.agenda_tecnicos t on t.numero = d.tecnico_numero
  where d.substituido_em is null
    and d.validade is not null
    and d.validade - 30 <= v_hoje
    and (t.numero is null or t.ativo)
  on conflict (chave_unica) do nothing;
  get diagnostics v_total = row_count;

  -- Venceu: o aviso de "vencendo" dá lugar ao de "vencido".
  update public.avisos a set resolvido_em = now()
    from public.documentacao d
   where a.documentacao_id = d.id and a.resolvido_em is null
     and a.chave_unica like '%:vencendo' and d.validade < v_hoje;
  return v_total;
end
$$;

revoke execute on function privado.gerar_avisos_documentacao() from public;
grant execute on function privado.gerar_avisos_documentacao() to authenticated;

create or replace function public.atualizar_avisos()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_total integer := 0;
begin
  if privado.meu_papel() is null then
    return 0;
  end if;
  if privado.tem_acesso_total() then
    v_total := privado.gerar_avisos_financeiro() + privado.gerar_avisos_comissoes();
  end if;
  if privado.meu_papel() in ('admin', 'administrativo') then
    v_total := v_total + privado.gerar_avisos_certificados() + privado.gerar_avisos_documentacao();
  end if;
  return v_total + privado.gerar_avisos_propostas() + privado.gerar_avisos_servicos();
end
$$;

-- -----------------------------------------------------------------------------
-- E-mails enviados: novo tipo "documentação"
-- -----------------------------------------------------------------------------
alter table public.emails_enviados drop constraint if exists emails_enviados_tipo_check;
alter table public.emails_enviados add constraint emails_enviados_tipo_check
  check (tipo in ('nota', 'proposta', 'certificado', 'os', 'cronograma', 'documentacao'));
