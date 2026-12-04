-- Multas: marca quando a multa entrou num PDF emitido (o que vai para os operadores),
-- para saber quais multas novas ainda não foram mandadas. A tela grava ao gerar o PDF
-- com as multas escolhidas; as políticas de update continuam só admin e ADM principal.

alter table public.multas add column pdf_emitido_em timestamptz;

grant update (pdf_emitido_em) on public.multas to authenticated;
