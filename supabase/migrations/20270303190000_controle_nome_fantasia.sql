-- Controle de contratos: o nome fantasia de cada contrato como o financeiro usa na
-- planilha ("IBIS Aeroporto", "Naturovos Salvador - Solar (Uêvo)"). Vários contratos
-- do mesmo cliente (mesma razão social) ficam com nomes diferentes. Vazio = o nome
-- fantasia do cadastro do cliente (pedido de 03/12/2026).
alter table public.controle_contratos
  add column nome_fantasia text not null default '' check (char_length(nome_fantasia) <= 200);
