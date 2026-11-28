-- =============================================================================
-- OS de monitoramento de poço (cloração de água subterrânea): valor novo no enum.
-- Fica numa migration só dele porque o Postgres não deixa usar um valor novo de
-- enum na mesma transação em que ele foi criado.
-- =============================================================================
alter type public.formulario_os add value if not exists 'poco';
