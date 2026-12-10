-- =============================================================================
-- Proposta de contrato aprovada vira contrato na ficha do cliente.
--
-- Ao aprovar (com a data da 1ª visita), a tela chama contrato_da_proposta():
--   * proposta de contrato (tipo 'contrato')      → contrato novo, com o valor da
--     parcela, início no mês da 1ª visita e fim pelo nº de parcelas;
--   * aditivo / contrato mensal (proposta avulsa) → o valor mensal soma no
--     contrato ativo do cliente (o do mesmo endereço, se houver) e fica anotado
--     nas observações do contrato e nos aditivos do controle de contratos; sem
--     contrato ativo, vira um contrato novo.
-- Chamar de novo para a mesma proposta não repete nada.
-- =============================================================================

-- Aditivos já somados (um por proposta): é o que impede somar duas vezes.
create table public.contratos_aditivos (
  proposta_id   uuid primary key references public.propostas (id) on delete cascade,
  contrato_id   uuid not null references public.contratos (id) on delete cascade,
  valor_mensal  numeric(12, 2) not null check (valor_mensal > 0),
  criado_em     timestamptz not null default now(),
  criado_por    uuid references public.perfis (id) default auth.uid()
);

comment on table public.contratos_aditivos is
  'Propostas de aditivo aprovadas e o contrato em que o valor mensal foi somado.';

create index contratos_aditivos_contrato_idx on public.contratos_aditivos (contrato_id);

alter table public.contratos_aditivos enable row level security;
create policy "ver aditivos" on public.contratos_aditivos for select to authenticated
  using (exists (
    select 1 from public.contratos k
     where k.id = contrato_id and privado.pode_ver_servico_linha(k.cliente_id)
  ));
revoke all on public.contratos_aditivos from anon, authenticated;
grant select on public.contratos_aditivos to authenticated;
grant all on public.contratos_aditivos to service_role;

create function public.contrato_da_proposta(
  p_proposta     uuid,
  p_valor_mensal numeric,
  p_inicio       date,
  p_meses        integer,
  p_aditivo      boolean,
  p_descricao    text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p      public.propostas;
  v_k      uuid;
  v_linha  text;
  v_forma  public.forma_pagamento;
  v_cond   text;
  v_inicio date := date_trunc('month', coalesce(p_inicio, privado.hoje()))::date;
begin
  select * into v_p from public.propostas where id = p_proposta;
  if not found or not privado.pode_ver_proposta_linha(v_p.vendedor_id, v_p.cliente_id) then
    raise exception 'Proposta não encontrada.' using errcode = '42501';
  end if;
  if v_p.status <> 'aprovada' then
    raise exception 'A proposta ainda não está aprovada.' using errcode = '23514';
  end if;

  -- Já feito antes (aprovou, voltou para "aguardando" e aprovou de novo).
  select id into v_k from public.contratos where proposta_id = p_proposta
   order by criado_em limit 1;
  if found then
    return jsonb_build_object('acao', 'ja_existia', 'contrato_id', v_k);
  end if;
  select contrato_id into v_k from public.contratos_aditivos where proposta_id = p_proposta;
  if found then
    return jsonb_build_object('acao', 'ja_somado', 'contrato_id', v_k);
  end if;

  if coalesce(p_valor_mensal, 0) <= 0 then
    return jsonb_build_object('acao', 'sem_valor');
  end if;
  p_valor_mensal := round(p_valor_mensal, 2);

  if p_aditivo then
    select k.id into v_k
      from public.contratos k
     where k.cliente_id = v_p.cliente_id
       and k.status = 'ativo'
       and (k.data_fim is null or k.data_fim >= privado.hoje())
     order by (v_p.endereco_id is not null and k.endereco_id = v_p.endereco_id) desc,
              k.data_inicio desc
     limit 1;

    if found then
      v_linha := format('%s Aditivo (proposta %s, aprovada em %s)',
        'R$ ' || replace(replace(replace(to_char(p_valor_mensal, 'FM999G999G990D00'),
          ',', '#'), '.', ','), '#', '.'),
        v_p.numero, to_char(privado.hoje(), 'DD/MM/YYYY'));

      update public.contratos
         set valor_mensal = valor_mensal + p_valor_mensal,
             observacoes  = concat_ws(E'\n', nullif(trim(observacoes), ''), v_linha)
       where id = v_k;

      insert into public.contratos_aditivos (proposta_id, contrato_id, valor_mensal)
      values (p_proposta, v_k, p_valor_mensal);

      insert into public.controle_contratos as c (contrato_id, aditivos)
      values (v_k, v_linha)
      on conflict (contrato_id) do update
        set aditivos = left(concat_ws(E'\n', nullif(trim(c.aditivos), ''), excluded.aditivos), 1000);

      return jsonb_build_object('acao', 'somado', 'contrato_id', v_k);
    end if;
  end if;

  v_cond := lower(coalesce(v_p.condicao_pagamento, ''));
  v_forma := case
    when v_cond like '%boleto%' then 'boleto'
    when v_cond ~ '\mpix\M' then 'pix'
    when v_cond ~ 'cart[aã]o' then 'cartao'
    when v_cond like '%transfer%' or v_cond like '%dep_sito%' then 'transferencia'
    else 'boleto'
  end;

  insert into public.contratos
    (cliente_id, endereco_id, vendedor_id, proposta_id, descricao, valor_mensal,
     data_inicio, data_fim, forma_pagamento, observacoes)
  values (
    v_p.cliente_id,
    v_p.endereco_id,
    v_p.vendedor_id,
    p_proposta,
    left(coalesce(nullif(trim(p_descricao), ''), 'Contrato da proposta ' || v_p.numero), 200),
    p_valor_mensal,
    v_inicio,
    case when p_meses > 0 then (v_inicio + make_interval(months => p_meses) - interval '1 day')::date end,
    v_forma,
    format('Criado ao aprovar a proposta %s.', v_p.numero)
  )
  returning id into v_k;

  return jsonb_build_object('acao', 'criado', 'contrato_id', v_k);
end
$$;

comment on function public.contrato_da_proposta(uuid, numeric, date, integer, boolean, text) is
  'Proposta de contrato/aditivo aprovada: cria o contrato do cliente ou soma o aditivo no contrato ativo.';

revoke execute on function public.contrato_da_proposta(uuid, numeric, date, integer, boolean, text)
  from public, anon;
grant execute on function public.contrato_da_proposta(uuid, numeric, date, integer, boolean, text)
  to authenticated;
