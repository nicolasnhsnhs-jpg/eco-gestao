-- =============================================================================
-- Testes do pedido de avaliação: o vendedor lança e vê só os dele; não marca
-- como atendido; o escritório vê todos e atende.
-- Roda numa transação desfeita no final (rollback): nada fica no banco.
-- =============================================================================

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@teste.local',    '{"nome":"Admin Teste"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'vend.a@teste.local',   '{"nome":"Vendedor A"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'vend.b@teste.local',   '{"nome":"Vendedor B"}');

update public.perfis set papel = 'admin'    where id = '00000000-0000-0000-0000-0000000000a1';
update public.perfis set papel = 'vendedor' where id in ('00000000-0000-0000-0000-0000000000b1',
                                                         '00000000-0000-0000-0000-0000000000b2');

create function pg_temp.como(usuario text) returns void language sql as $$
  select set_config('request.jwt.claims',
                    json_build_object('sub', usuario, 'role', 'authenticated')::text, true);
$$;

insert into public.clientes (id, tipo_pessoa, nome, vendedor_responsavel_id) values
  ('00000000-0000-0000-0000-00000000c0a1', 'PF', 'Cliente do A [teste]', '00000000-0000-0000-0000-0000000000b1');

-- Vendedor A lança o pedido.
select pg_temp.como('00000000-0000-0000-0000-0000000000b1');
set local role authenticated;

insert into public.pedidos_avaliacao (id, cliente_id, modelos, descricao, status)
values ('00000000-0000-0000-0000-0000000ad001', '00000000-0000-0000-0000-00000000c0a1',
        array['coifa'], 'Coifa de 4 m, telhado alto', 'atendido');

do $$ declare p record; begin
  select * into p from public.pedidos_avaliacao where id = '00000000-0000-0000-0000-0000000ad001';
  assert p.status = 'pendente', 'Pedido novo deveria começar pendente, veio ' || p.status;
  assert p.solicitado_por = '00000000-0000-0000-0000-0000000000b1', 'Quem pede é o vendedor logado';
end $$;

-- O vendedor não marca como atendido.
do $$ begin
  update public.pedidos_avaliacao set status = 'atendido'
   where id = '00000000-0000-0000-0000-0000000ad001';
  raise exception 'O vendedor não deveria marcar o pedido como atendido';
exception when insufficient_privilege then null;
end $$;

-- Mas corrige a descrição enquanto está pendente.
update public.pedidos_avaliacao set descricao = 'Coifa de 5 m'
 where id = '00000000-0000-0000-0000-0000000ad001';
do $$ begin
  assert (select descricao from public.pedidos_avaliacao
           where id = '00000000-0000-0000-0000-0000000ad001') = 'Coifa de 5 m',
    'O vendedor deveria corrigir o próprio pedido pendente';
end $$;

-- Vendedor B não vê o pedido do A.
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
do $$ begin
  assert not exists (select 1 from public.pedidos_avaliacao
                      where id = '00000000-0000-0000-0000-0000000ad001'),
    'Vendedor B não deveria ver o pedido do vendedor A';
end $$;

-- O escritório vê e atende.
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
update public.pedidos_avaliacao set status = 'atendido', avaliacao_nome = 'AV Nº 001/2026'
 where id = '00000000-0000-0000-0000-0000000ad001';
do $$ declare p record; begin
  select * into p from public.pedidos_avaliacao where id = '00000000-0000-0000-0000-0000000ad001';
  assert p.status = 'atendido', 'O escritório deveria marcar como atendido';
  assert p.atendido_por = '00000000-0000-0000-0000-0000000000a1', 'Deveria guardar quem atendeu';
end $$;

-- Atendido, o vendedor não mexe mais.
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000b1');
set local role authenticated;
update public.pedidos_avaliacao set descricao = 'mudou'
 where id = '00000000-0000-0000-0000-0000000ad001';
do $$ begin
  assert (select descricao from public.pedidos_avaliacao
           where id = '00000000-0000-0000-0000-0000000ad001') = 'Coifa de 5 m',
    'O vendedor não deveria alterar pedido já atendido';
end $$;

select 'pedidos_avaliacao: ok' as resultado;
rollback;
