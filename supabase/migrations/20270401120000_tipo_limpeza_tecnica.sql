-- =============================================================================
-- Tipo de serviço "Limpeza técnica" (pedido de 18/12/2026: limpeza técnica das
-- centrais de óleo, em espaço confinado). Não se encaixava em nenhum tipo.
--
-- O.S genérica: o escritório descreve o serviço, o técnico conta o que foi feito
-- e manda as fotos de antes e depois. Sem repetição e sem certificado com
-- validade (serviço avulso; pode ser em etapas pela proposta).
-- =============================================================================

insert into public.tipos_servico (nome, periodicidade_meses_padrao, tipo_vencimento, fotos_antes_depois, formulario_os)
select 'Limpeza técnica', null, null, true, 'generico'
 where not exists (select 1 from public.tipos_servico where nome = 'Limpeza técnica');

update public.tipos_servico
   set ativo = true, fotos_antes_depois = true
 where nome = 'Limpeza técnica';
