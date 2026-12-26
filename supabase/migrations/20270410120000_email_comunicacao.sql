-- =============================================================================
-- Comunicação de serviço por e-mail (pedido de 26/12/2026).
--
-- Documentos > Comunicação de serviço ganhou "Enviar por e-mail" (função
-- "comunicacoes", saindo do e-mail de quem está logado, com cópia oculta para ele e
-- para o ADM). O envio fica na aba "E-mails enviados" com o tipo novo "comunicacao".
-- =============================================================================

alter table public.emails_enviados drop constraint if exists emails_enviados_tipo_check;
alter table public.emails_enviados add constraint emails_enviados_tipo_check
  check (tipo in ('nota', 'proposta', 'certificado', 'os', 'cronograma', 'documentacao', 'comunicacao'));
