-- =============================================================================
-- Proposta de contrato / aditivo aprovada vira contrato na ficha do cliente.
-- Transação desfeita no final (rollback): nada fica no banco.
-- =============================================================================

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'vend.a@teste.local', '{"nome":"Vendedor A"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'vend.b@teste.local', '{"nome":"Vendedor B"}');
update public.perfis set papel = 'vendedor'
 where id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2');

create function pg_temp.como(usuario text) returns void language sql as $$
  select set_config('request.jwt.claims',
                    json_build_object('sub', usuario, 'role', 'authenticated')::text, true);
$$;

insert into public.clientes (id, tipo_pessoa, nome, vendedor_responsavel_id) values
  ('00000000-0000-0000-0000-00000000c0a1', 'PJ', 'Cliente do A [teste]', '00000000-0000-0000-0000-0000000000b1');

insert into public.propostas (id, cliente_id, vendedor_id, tipo, status, valor_total, condicao_pagamento) values
  ('00000000-0000-0000-0000-0000000cc001', '00000000-0000-0000-0000-00000000c0a1',
   '00000000-0000-0000-0000-0000000000b1', 'contrato', 'aprovada', 6000, 'boleto bancário'),
  ('00000000-0000-0000-0000-0000000cc002', '00000000-0000-0000-0000-00000000c0a1',
   '00000000-0000-0000-0000-0000000000b1', 'avulsa', 'aprovada', 300, 'aditivo no contrato'),
  ('00000000-0000-0000-0000-0000000cc003', '00000000-0000-0000-0000-00000000c0a1',
   '00000000-0000-0000-0000-0000000000b1', 'avulsa', 'enviada', 300, 'aditivo no contrato');

set local role authenticated;

do $$
declare
  r jsonb;
  k public.contratos;
begin
  -- Vendedor de outro cliente não mexe.
  perform pg_temp.como('00000000-0000-0000-0000-0000000000b2');
  begin
    perform public.contrato_da_proposta('00000000-0000-0000-0000-0000000cc001', 500, '2027-02-15', 12, false, 'X');
    raise exception 'FALHOU: vendedor B criou contrato de cliente do A';
  exception when insufficient_privilege then null;
  end;

  perform pg_temp.como('00000000-0000-0000-0000-0000000000b1');

  -- Proposta não aprovada: recusa.
  begin
    perform public.contrato_da_proposta('00000000-0000-0000-0000-0000000cc003', 100, null, null, true, 'X');
    raise exception 'FALHOU: criou contrato de proposta não aprovada';
  exception when check_violation then null;
  end;

  -- Contrato novo: início no mês da 1ª visita, 12 meses.
  r := public.contrato_da_proposta('00000000-0000-0000-0000-0000000cc001', 500, '2027-02-15', 12, false, 'Controle de pragas');
  if r->>'acao' <> 'criado' then raise exception 'FALHOU: esperado criado, veio %', r; end if;
  select * into k from public.contratos where id = (r->>'contrato_id')::uuid;
  if k.valor_mensal <> 500 or k.data_inicio <> '2027-02-01' or k.data_fim <> '2028-01-31'
     or k.proposta_id <> '00000000-0000-0000-0000-0000000cc001' or k.forma_pagamento <> 'boleto' then
    raise exception 'FALHOU: contrato criado errado: %', row_to_json(k);
  end if;

  -- De novo: não repete.
  r := public.contrato_da_proposta('00000000-0000-0000-0000-0000000cc001', 500, '2027-02-15', 12, false, 'X');
  if r->>'acao' <> 'ja_existia' then raise exception 'FALHOU: repetiu o contrato: %', r; end if;

  -- Aditivo soma no contrato ativo.
  r := public.contrato_da_proposta('00000000-0000-0000-0000-0000000cc002', 120.5, null, null, true, 'Bebedouros');
  if r->>'acao' <> 'somado' or (r->>'contrato_id')::uuid <> k.id then
    raise exception 'FALHOU: aditivo não somou: %', r;
  end if;
  select * into k from public.contratos where id = k.id;
  if k.valor_mensal <> 620.5 or k.observacoes not like '%R$ 120,50 Aditivo (proposta%' then
    raise exception 'FALHOU: aditivo somado errado: %', row_to_json(k);
  end if;

  -- Aditivo de novo: não soma duas vezes.
  r := public.contrato_da_proposta('00000000-0000-0000-0000-0000000cc002', 120.5, null, null, true, 'Bebedouros');
  if r->>'acao' <> 'ja_somado' then raise exception 'FALHOU: somou de novo: %', r; end if;
  select * into k from public.contratos where id = k.id;
  if k.valor_mensal <> 620.5 then raise exception 'FALHOU: valor mudou: %', k.valor_mensal; end if;
end $$;

reset role;

do $$
begin
  if not exists (select 1 from public.controle_contratos c
                  join public.contratos k on k.id = c.contrato_id
                 where k.proposta_id = '00000000-0000-0000-0000-0000000cc001'
                   and c.aditivos like 'R$ 120,50 Aditivo%') then
    raise exception 'FALHOU: aditivo não foi para o controle de contratos';
  end if;
end $$;

select 'Todos os testes de contrato da proposta passaram.' as resultado;

rollback;
