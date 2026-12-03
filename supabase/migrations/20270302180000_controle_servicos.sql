-- Controle de contratos: as siglas dos serviços como o financeiro escreve na planilha
-- ("CI CR LR LB", "CI Veíc.", "CR Semanal"). Vazio = as siglas tiradas da descrição
-- do contrato, como antes (pedido de 03/12/2026: igual à planilha).
alter table public.controle_contratos
  add column servicos text not null default '' check (char_length(servicos) <= 100);
