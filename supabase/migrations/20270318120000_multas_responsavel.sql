-- Multas (pedido de 11/12/2026): quem tomou a multa pode não ser quem foi indicado no
-- Detran (ex.: o técnico passa a CNH de um amigo, que assume os pontos). "responsavel" é
-- quem estava dirigindo e de quem a empresa desconta; "condutor" continua sendo quem foi
-- indicado. Vazio = o mesmo do condutor indicado (multas anotadas antes disso).

alter table public.multas add column responsavel text not null default '';
alter table public.multas
  add constraint multas_responsavel_tamanho check (char_length(responsavel) <= 120);

grant update (responsavel) on public.multas to authenticated;
