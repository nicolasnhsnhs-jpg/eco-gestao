-- =============================================================================
-- Comissão: o mês da venda é o mês do agendamento do serviço (pedido de 27/11/2026).
--
-- Antes a comissão de um serviço ia para a competência do lançamento, e o
-- "Faturar OS" grava a competência igual ao vencimento: a OS-2026-0268 (agendada
-- para 24/11, vencimento 10/01/2027) caiu na comissão de jan/2027.
--
-- Regra fixa: o faturamento (vencimento, competência do lançamento, nota) NÃO
-- mexe no mês da comissão. Para venda de serviço, o mês é o da data agendada da OS
-- (sem OS, a data do serviço). Contratos continuam pela competência da mensalidade.
-- Se a OS for remarcada, a comissão em aberto acompanha.
-- =============================================================================

create or replace function privado.mes_da_venda_servico(p_servico uuid)
returns date
language sql stable security definer
set search_path = ''
as $$
  select date_trunc('month', coalesce(
           (select o.data_agendada from public.ordens_servico o
             where o.servico_id = p_servico order by o.criado_em desc limit 1),
           (select s.data_execucao from public.servicos s where s.id = p_servico)
         ))::date
$$;

revoke execute on function privado.mes_da_venda_servico(uuid) from public, authenticated;

create or replace function privado.calcular_comissao()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_vendedor    uuid;
  v_percentual  numeric;
  v_papel       public.papel;
  v_proprio     numeric;
  v_competencia date;
begin
  if new.tipo <> 'entrada' then
    return null;
  end if;

  if new.servico_id is not null then
    select vendedor_id into v_vendedor from public.servicos where id = new.servico_id;
    v_competencia := privado.mes_da_venda_servico(new.servico_id);
  elsif new.contrato_id is not null then
    select vendedor_id into v_vendedor from public.contratos where id = new.contrato_id;
  end if;
  v_competencia := coalesce(v_competencia, new.competencia);

  if v_vendedor is not null then
    select papel, comissao_percentual into v_papel, v_proprio from public.perfis where id = v_vendedor;
    v_percentual := case
      when v_proprio is not null then v_proprio
      when v_papel = 'vendedor' then coalesce(privado.config('comissao_percentual_padrao')::numeric, 0)
    end;
  end if;

  if v_percentual is null or v_percentual = 0 or new.status = 'cancelado' then
    update public.comissoes
       set status = 'cancelada', atualizado_em = now()
     where lancamento_origem_id = new.id and status = 'prevista' and fechamento_id is null;
    return null;
  end if;

  insert into public.comissoes
    (vendedor_id, lancamento_origem_id, cliente_id, competencia, base, percentual, valor, descricao)
  values
    (v_vendedor, new.id, new.cliente_id, v_competencia, new.valor, v_percentual,
     round(new.valor * v_percentual / 100, 2), new.descricao)
  on conflict (lancamento_origem_id) do update
    set vendedor_id = excluded.vendedor_id,
        competencia = excluded.competencia,
        base = excluded.base,
        percentual = excluded.percentual,
        valor = excluded.valor,
        descricao = excluded.descricao,
        status = 'prevista',
        atualizado_em = now()
    where public.comissoes.fechamento_id is null and public.comissoes.status <> 'paga';

  return null;
end
$$;

revoke execute on function privado.calcular_comissao() from public, authenticated;

-- OS remarcada (ou ligada a outro serviço): a comissão em aberto vai para o novo mês.
create or replace function privado.comissao_acompanha_agendamento()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.servico_id is null then
    return null;
  end if;
  update public.comissoes c
     set competencia = privado.mes_da_venda_servico(new.servico_id), atualizado_em = now()
    from public.lancamentos l
   where l.id = c.lancamento_origem_id
     and l.servico_id = new.servico_id
     and c.fechamento_id is null and c.status = 'prevista'
     and c.competencia is distinct from privado.mes_da_venda_servico(new.servico_id);
  return null;
end
$$;

revoke execute on function privado.comissao_acompanha_agendamento() from public, authenticated;

create trigger comissao_acompanha_agendamento
  after insert or update of data_agendada, servico_id on public.ordens_servico
  for each row execute function privado.comissao_acompanha_agendamento();

-- Acerta as comissões em aberto que ficaram no mês do vencimento.
update public.comissoes c
   set competencia = privado.mes_da_venda_servico(l.servico_id), atualizado_em = now()
  from public.lancamentos l
 where l.id = c.lancamento_origem_id
   and l.servico_id is not null
   and c.fechamento_id is null and c.status = 'prevista'
   and privado.mes_da_venda_servico(l.servico_id) is not null
   and c.competencia <> privado.mes_da_venda_servico(l.servico_id);
