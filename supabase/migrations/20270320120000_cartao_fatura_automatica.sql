-- =============================================================================
-- Cartão de crédito: contas fixas no cartão e fatura paga sozinha.
--
-- - A conta fixa pode ser "no cartão": aí ela vence junto com a fatura (o dia do
--   vencimento passa a ser o do cartão) e cada lançamento do mês já entra na fatura.
-- - O cartão pode ter "fatura paga no vencimento": no dia, todas as compras em aberto
--   da fatura são confirmadas como pagas, saindo da conta do cartão. Sem clicar nada.
-- - Mudou o dia do vencimento do cartão: as contas fixas dele acompanham.
-- =============================================================================

alter table public.cartoes_credito
  add column pagamento_automatico boolean not null default false;

alter table public.lancamentos_recorrentes
  add column cartao_credito_id uuid references public.cartoes_credito (id);

-- -----------------------------------------------------------------------------
-- Conta fixa no cartão: forma "cartão", dia e conta do cartão.
-- -----------------------------------------------------------------------------
create or replace function privado.antes_salvar_recorrente()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_tipo_categoria public.tipo_categoria;
  v_cartao         public.cartoes_credito;
begin
  if tg_op = 'UPDATE' and new.tipo <> old.tipo then
    raise exception 'Uma conta fixa não muda de “a receber” para “a pagar”. Encerre e cadastre outra.'
      using errcode = '23514';
  end if;

  select tipo into v_tipo_categoria from public.categorias_financeiras where id = new.categoria_id;
  if (new.tipo = 'entrada') <> (v_tipo_categoria = 'receita') then
    raise exception 'A categoria escolhida não combina com o tipo do lançamento (entrada/saída).'
      using errcode = '23514';
  end if;

  if new.tipo = 'entrada' then new.fornecedor_id := null; else new.cliente_id := null; end if;

  if new.cartao_credito_id is not null and (new.tipo = 'entrada' or new.forma_pagamento is distinct from 'cartao') then
    new.cartao_credito_id := null;
  end if;
  if new.cartao_credito_id is not null then
    select * into v_cartao from public.cartoes_credito where id = new.cartao_credito_id;
    new.dia_vencimento := v_cartao.dia_vencimento;
    new.conta_bancaria_id := coalesce(v_cartao.conta_bancaria_id, new.conta_bancaria_id);
  end if;
  return new;
end
$$;

create or replace function privado.gerar_lancamentos_recorrentes(p_mes date, p_recorrente uuid default null)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_inicio date := date_trunc('month', p_mes)::date;
  v_total  int;
begin
  insert into public.lancamentos
    (tipo, descricao, cliente_id, fornecedor_id, categoria_id, conta_bancaria_id, forma_pagamento,
     cartao_credito_id, competencia, vencimento, valor, status, observacoes, recorrente_id)
  select
    r.tipo,
    r.descricao || ' – ' || to_char(v_inicio, 'MM/YYYY'),
    r.cliente_id,
    r.fornecedor_id,
    r.categoria_id,
    r.conta_bancaria_id,
    r.forma_pagamento,
    r.cartao_credito_id,
    v_inicio,
    privado.vencimento_recorrente(v_inicio, r.dia_vencimento),
    r.valor,
    'pendente',
    r.observacoes,
    r.id
  from public.lancamentos_recorrentes r
  where r.ativo
    and (p_recorrente is null or r.id = p_recorrente)
    and date_trunc('month', r.data_inicio) <= v_inicio
  on conflict (recorrente_id, competencia) where recorrente_id is not null do nothing;

  get diagnostics v_total = row_count;
  return v_total;
end
$$;

revoke execute on function privado.gerar_lancamentos_recorrentes(date, uuid) from public, authenticated;

create or replace function privado.depois_salvar_recorrente()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_hoje      date := privado.hoje();
  v_mes_atual date := date_trunc('month', privado.hoje())::date;
  v_mes       date;
begin
  if tg_op = 'UPDATE' then
    if not new.ativo then
      update public.lancamentos l
         set status = 'cancelado',
             observacoes = concat_ws(' ', l.observacoes, '(cancelado: conta fixa encerrada)')
       where l.recorrente_id = new.id
         and l.status in ('pendente', 'agendado')
         and l.competencia > v_mes_atual;
    else
      update public.lancamentos l
         set descricao = case when new.descricao is distinct from old.descricao
                              then new.descricao || ' – ' || to_char(l.competencia, 'MM/YYYY')
                              else l.descricao end,
             valor = case when new.valor is distinct from old.valor
                          then new.valor else l.valor end,
             vencimento = case when new.dia_vencimento is distinct from old.dia_vencimento
                               then privado.vencimento_recorrente(l.competencia, new.dia_vencimento)
                               else l.vencimento end,
             categoria_id = case when new.categoria_id is distinct from old.categoria_id
                                 then new.categoria_id else l.categoria_id end,
             conta_bancaria_id = case when new.conta_bancaria_id is distinct from old.conta_bancaria_id
                                      then new.conta_bancaria_id else l.conta_bancaria_id end,
             forma_pagamento = case when new.forma_pagamento is distinct from old.forma_pagamento
                                    then new.forma_pagamento else l.forma_pagamento end,
             cartao_credito_id = case when new.cartao_credito_id is distinct from old.cartao_credito_id
                                      then new.cartao_credito_id else l.cartao_credito_id end,
             cliente_id = case when new.cliente_id is distinct from old.cliente_id
                               then new.cliente_id else l.cliente_id end,
             fornecedor_id = case when new.fornecedor_id is distinct from old.fornecedor_id
                                  then new.fornecedor_id else l.fornecedor_id end
       where l.recorrente_id = new.id
         and l.status in ('pendente', 'agendado')
         and l.vencimento >= v_hoje;
    end if;
  end if;

  if new.ativo then
    v_mes := greatest(date_trunc('month', new.data_inicio)::date,
                      (v_mes_atual - interval '12 months')::date);
    while v_mes <= (v_mes_atual + interval '1 month')::date loop
      perform privado.gerar_lancamentos_recorrentes(v_mes, new.id);
      v_mes := (v_mes + interval '1 month')::date;
    end loop;
  end if;
  return null;
end
$$;

revoke execute on function privado.antes_salvar_recorrente() from public, authenticated;
revoke execute on function privado.depois_salvar_recorrente() from public, authenticated;

-- -----------------------------------------------------------------------------
-- Mudou o dia do vencimento (ou a conta) do cartão: as contas fixas dele acompanham.
-- -----------------------------------------------------------------------------
create function privado.depois_salvar_cartao()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.dia_vencimento is distinct from old.dia_vencimento
     or new.conta_bancaria_id is distinct from old.conta_bancaria_id then
    -- O gatilho "antes_salvar" da conta fixa copia o dia e a conta do cartão.
    update public.lancamentos_recorrentes
       set dia_vencimento = new.dia_vencimento
     where cartao_credito_id = new.id;
  end if;
  return null;
end
$$;

revoke execute on function privado.depois_salvar_cartao() from public, authenticated;

create trigger depois_salvar after update on public.cartoes_credito
  for each row execute function privado.depois_salvar_cartao();

-- -----------------------------------------------------------------------------
-- Fatura paga sozinha: no vencimento, confirma as compras em aberto dos cartões
-- marcados, com a data do vencimento e a conta do cartão.
-- -----------------------------------------------------------------------------
create function privado.pagar_faturas_automaticas()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_total int;
begin
  update public.lancamentos l
     set status = 'realizado',
         data_pagamento = l.vencimento,
         conta_bancaria_id = c.conta_bancaria_id
    from public.cartoes_credito c
   where c.id = l.cartao_credito_id
     and c.ativo
     and c.pagamento_automatico
     and c.conta_bancaria_id is not null
     and l.status in ('pendente', 'agendado')
     and l.vencimento <= privado.hoje();
  get diagnostics v_total = row_count;
  return v_total;
end
$$;

revoke execute on function privado.pagar_faturas_automaticas() from public, authenticated;

-- Todo dia às 5h55 (depois de gerar as contas fixas do mês).
select cron.schedule(
  'pagar-faturas-automaticas',
  '55 8 * * *',
  $$select privado.pagar_faturas_automaticas()$$
);
