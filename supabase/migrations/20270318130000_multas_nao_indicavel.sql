-- Multas (pedido de 11/12/2026): multa que não pode ser indicada para outra pessoa (ex.:
-- a que suspende a CNH, que ninguém assume). O técnico responsável paga a multa original
-- + a multa por não identificar o condutor (NIC), que é o dobro (CTB 257 § 8º): 3 vezes. A data marca quando
-- o administrador decidiu; a multa sai da lista "Ainda não indicadas", como as indicadas.

alter table public.multas add column nao_indicavel_em date;

grant update (nao_indicavel_em) on public.multas to authenticated;
