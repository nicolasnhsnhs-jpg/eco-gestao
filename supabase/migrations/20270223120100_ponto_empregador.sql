-- Ponto: o empregador de cada funcionário. O pessoal do escritório pode estar em outro
-- CNPJ; o comprovante da batida e o espelho saem com a empresa certa. Vazio = a empresa
-- desta unidade (a do sistema).

alter table public.ponto_funcionarios
  add column empregador_nome text not null default '',
  add column empregador_cnpj text check (empregador_cnpj is null or empregador_cnpj ~ '^\d{14}$');

comment on column public.ponto_funcionarios.empregador_cnpj is
  'CNPJ do empregador (só números). Vazio = a empresa da unidade.';
