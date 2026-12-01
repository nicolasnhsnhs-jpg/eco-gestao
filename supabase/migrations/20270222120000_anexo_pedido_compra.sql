-- =============================================================================
-- Anexo do pedido de compra na proposta
--
-- Quando o vendedor informa o número do pedido de compra, pode anexar o próprio
-- pedido (PDF ou foto). O arquivo fica em public.arquivos ligado à proposta, com
-- a categoria 'pedido_compra', e aparece para o financeiro junto do número
-- (A faturar e na nota da OS). As permissões são as dos arquivos da proposta.
-- =============================================================================

alter type public.categoria_arquivo add value if not exists 'pedido_compra';
