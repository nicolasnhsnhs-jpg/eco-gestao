-- =============================================================================
-- Testes do controle de contratos: Admin e Financeiro anotam e veem; os outros
-- perfis não veem nem anotam; ninguém apaga pela tela; o mês é sempre o dia 1.
-- Tudo é desfeito no final (rollback).  Rodar: npm run test:db
-- =============================================================================

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000cc0a1', 'admin.cc@teste.local', '{"nome":"Admin CC"}'),
  ('00000000-0000-0000-0000-0000000cc0f1', 'fin.cc@teste.local',   '{"nome":"Fin CC"}'),
  ('00000000-0000-0000-0000-0000000cc0d1', 'adm.cc@teste.local',   '{"nome":"ADM CC"}'),
  ('00000000-0000-0000-0000-0000000cc0b1', 'vend.cc@teste.local',  '{"nome":"Vend CC"}');

update public.perfis set papel = 'admin'          where id = '00000000-0000-0000-0000-0000000cc0a1';
update public.perfis set papel = 'financeiro'     where id = '00000000-0000-0000-0000-0000000cc0f1';
update public.perfis set papel = 'administrativo' where id = '00000000-0000-0000-0000-0000000cc0d1';
update public.perfis set papel = 'vendedor'       where id = '00000000-0000-0000-0000-0000000cc0b1';

create function pg_temp.como(usuario text) returns void language sql as $$
  select set_config('request.jwt.claims',
                    json_build_object('sub', usuario, 'role', 'authenticated')::text, true);
$$;

insert into public.clientes (id, tipo_pessoa, nome, vendedor_responsavel_id) values
  ('00000000-0000-0000-0000-0000000cc0c1', 'PJ', 'Cliente Controle [teste]', '00000000-0000-0000-0000-0000000cc0b1');
insert into public.contratos (id, cliente_id, descricao, valor_mensal, data_inicio, categoria_id)
select '00000000-0000-0000-0000-0000000cc0e1', '00000000-0000-0000-0000-0000000cc0c1',
       'Controle de pragas [teste]', 500, '2026-01-01', id
  from public.categorias_financeiras where tipo = 'receita' order by nome limit 1;

-- Financeiro anota o contrato e o mês.
select pg_temp.como('00000000-0000-0000-0000-0000000cc0f1');
set local role authenticated;
insert into public.controle_contratos (contrato_id, observacoes, aditivos)
values ('00000000-0000-0000-0000-0000000cc0e1', 'Pedido: 4504003597', 'R$ 780,00 Aditivo');
insert into public.controle_contratos_mes (contrato_id, competencia, anotacao, conferido)
values ('00000000-0000-0000-0000-0000000cc0e1', '2026-12-01', 'Boleto conferido', true);
update public.controle_contratos set observacoes = 'Pedido: 4504003598'
 where contrato_id = '00000000-0000-0000-0000-0000000cc0e1';
do $$ begin
  assert (select observacoes from public.controle_contratos
           where contrato_id = '00000000-0000-0000-0000-0000000cc0e1') = 'Pedido: 4504003598',
    'Financeiro deveria alterar as observações';
  assert (select criado_por from public.controle_contratos_mes
           where contrato_id = '00000000-0000-0000-0000-0000000cc0e1')
         = '00000000-0000-0000-0000-0000000cc0f1', 'Deveria carimbar quem anotou';
  begin
    insert into public.controle_contratos_mes (contrato_id, competencia)
    values ('00000000-0000-0000-0000-0000000cc0e1', '2026-12-15');
    assert false, 'O mês deveria ser sempre o dia 1';
  exception when check_violation then null;
  end;
  begin
    delete from public.controle_contratos where contrato_id = '00000000-0000-0000-0000-0000000cc0e1';
    assert false, 'Ninguém deveria apagar anotação pela tela';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Admin vê.
select pg_temp.como('00000000-0000-0000-0000-0000000cc0a1');
set local role authenticated;
do $$ begin
  assert (select count(*) from public.controle_contratos_mes
           where contrato_id = '00000000-0000-0000-0000-0000000cc0e1') = 1, 'Admin deveria ver o controle';
end $$;
reset role;

-- ADM e vendedor não veem nem anotam.
select pg_temp.como('00000000-0000-0000-0000-0000000cc0d1');
set local role authenticated;
do $$ begin
  assert (select count(*) from public.controle_contratos) = 0, 'ADM não deveria ver o controle';
  assert (select count(*) from public.controle_contratos_mes) = 0, 'ADM não deveria ver o controle do mês';
  begin
    insert into public.controle_contratos_mes (contrato_id, competencia)
    values ('00000000-0000-0000-0000-0000000cc0e1', '2027-01-01');
    assert false, 'ADM não deveria anotar';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000cc0b1');
set local role authenticated;
do $$ begin
  assert (select count(*) from public.controle_contratos) = 0, 'Vendedor não deveria ver o controle';
  update public.controle_contratos set aditivos = 'x'
   where contrato_id = '00000000-0000-0000-0000-0000000cc0e1';
end $$;
reset role;
do $$ begin
  assert (select aditivos from public.controle_contratos
           where contrato_id = '00000000-0000-0000-0000-0000000cc0e1') = 'R$ 780,00 Aditivo',
    'Vendedor não deveria alterar os aditivos';
end $$;

rollback;
