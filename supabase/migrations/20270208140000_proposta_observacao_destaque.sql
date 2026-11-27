-- Proposta: observação em negrito no começo, logo abaixo dos dados do cliente e
-- antes da apresentação (pedido de 27/11/2026). Em branco, não aparece.
alter table public.propostas
  add column observacao_destaque text check (char_length(observacao_destaque) <= 1000);

comment on column public.propostas.observacao_destaque is
  'Observação que sai em negrito no PDF, antes do texto de apresentação.';

-- A view lê p.* na hora de criar: recria para trazer a coluna nova.
drop view public.v_propostas;
create view public.v_propostas
with (security_invoker = true)
as
select
  p.*,
  case
    when p.status = 'enviada' and p.validade < privado.hoje() then 'expirada'
    else p.status::text
  end as situacao,
  case when p.status = 'enviada' then privado.hoje() - p.data_envio end as dias_sem_resposta
from public.propostas p;

revoke all on public.v_propostas from anon;
grant select on public.v_propostas to authenticated;
