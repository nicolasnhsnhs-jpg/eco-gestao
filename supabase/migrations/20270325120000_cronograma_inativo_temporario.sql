-- Cronograma: cliente inativado temporariamente (ex.: não está pagando e o atendimento
-- foi bloqueado). Fica na rota, mas não recebe o aviso dos dias até alguém reativar.
-- Passa para o mês seguinte junto com a rota (só sai ao tocar em "Reativar").
alter table public.cronograma_itens
  add column inativo_em  timestamptz,
  add column inativo_por uuid references public.perfis (id) on delete set null,
  add column inativo_obs text check (inativo_obs is null or char_length(inativo_obs) <= 300);

comment on column public.cronograma_itens.inativo_em is
  'Inativado temporariamente (ex.: inadimplente): enquanto preenchido, a unidade não recebe o aviso do cronograma.';

grant insert (inativo_em, inativo_por, inativo_obs) on public.cronograma_itens to authenticated;
grant update (inativo_em, inativo_por, inativo_obs) on public.cronograma_itens to authenticated;
