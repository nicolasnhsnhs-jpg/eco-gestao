-- =============================================================================
-- Legenda da foto da OS (pedido de 28/11/2026): em cada foto de antes/depois o
-- técnico pode tocar em "observação" e escolher o reservatório ou a coifa da OS
-- (ou escrever). A legenda fica em arquivos.descricao, aparece na foto e no PDF.
--
-- O operador não passava na regra de alterar arquivos (é do escritório). Aqui ele
-- pode mudar a descrição das fotos que ele mesmo mandou, nas OS dele, enquanto a OS
-- aceita troca de fotos (aberta, ou concluída e ainda não conferida).
-- =============================================================================

create policy "operador descreve as próprias fotos da OS" on public.arquivos for update
  to authenticated
  using (
    os_id is not null and privado.os_e_minha(os_id)
    and enviado_por = (select auth.uid())
    and privado.os_aceita_fotos(os_id)
    and categoria in ('foto_os', 'foto_antes', 'foto_depois')
  )
  with check (
    os_id is not null and privado.os_e_minha(os_id)
    and enviado_por = (select auth.uid())
    and privado.os_aceita_fotos(os_id)
    and categoria in ('foto_os', 'foto_antes', 'foto_depois')
    and char_length(coalesce(descricao, '')) <= 200
  );
