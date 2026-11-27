-- =============================================================================
-- Comissões: vendas avulsas "a conferir" (pedido de 27/11/2026).
--
-- A OS de uma proposta avulsa foi cancelada (serviço não realizado, cliente
-- cancelou...): a venda aparece nas comissões do vendedor no mês do agendamento
-- com um "Conferir" amarelo e o motivo, para o financeiro decidir. Não gera nem
-- tira comissão sozinha.
--
-- O vendedor vê só as dele; Admin e Financeiro veem todas.
-- =============================================================================

create or replace function public.vendas_a_conferir()
returns table (
  os_id            uuid,
  os_numero        text,
  data_agendada    date,
  competencia      date,
  vendedor_id      uuid,
  vendedor_nome    text,
  cliente_nome     text,
  tipo_servico     text,
  proposta_numero  text,
  valor_proposta   numeric,
  motivo           text
)
language sql stable security definer
set search_path = ''
as $$
  select o.id, o.numero, o.data_agendada,
         date_trunc('month', o.data_agendada)::date,
         p.vendedor_id, v.nome,
         coalesce(nullif(c.nome_fantasia, ''), c.nome),
         t.nome, p.numero, p.valor_total,
         'Ordem de serviço não concluída (cancelada): '
           || coalesce(nullif(btrim(o.motivo_cancelamento), ''), 'sem motivo informado')
    from public.ordens_servico o
    join public.propostas p on p.id = o.proposta_id
    join public.perfis v on v.id = p.vendedor_id
    join public.clientes c on c.id = o.cliente_id
    left join public.tipos_servico t on t.id = o.tipo_servico_id
   where o.status = 'cancelada'
     and p.tipo = 'avulsa'
     and (privado.tem_acesso_total() or p.vendedor_id = (select auth.uid()))
   order by o.data_agendada desc
$$;

revoke execute on function public.vendas_a_conferir() from public, anon;
grant execute on function public.vendas_a_conferir() to authenticated;
