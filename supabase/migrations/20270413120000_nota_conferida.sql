-- =============================================================================
-- Rascunho de nota conferido (pedido de 29/12/2026).
--
-- O financeiro confere os rascunhos do dia 1 antes da virada e marca um por um como
-- conferido; no dia 1 é só emitir. Só guarda quem conferiu e quando: não muda a nota
-- nem impede a emissão das que não foram marcadas.
-- =============================================================================

alter table public.notas_fiscais
  add column conferida_em  timestamptz,
  add column conferida_por uuid references public.perfis (id);

comment on column public.notas_fiscais.conferida_em is
  'Quando o financeiro marcou o rascunho como conferido (vazio = falta conferir).';
comment on column public.notas_fiscais.conferida_por is
  'Quem marcou como conferido (preenchido pelo banco).';

create function privado.carimbar_conferencia_nota()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.conferida_por := case when new.conferida_em is null then null else auth.uid() end;
  return new;
end
$$;

revoke execute on function privado.carimbar_conferencia_nota() from public, authenticated;

create trigger carimbar_conferencia before update of conferida_em on public.notas_fiscais
  for each row when (old.conferida_em is distinct from new.conferida_em)
  execute function privado.carimbar_conferencia_nota();
