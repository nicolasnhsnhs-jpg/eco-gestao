-- =============================================================================
-- OS de implantação: o ponto novo entra respondido (IN, funcionando, higiene S…);
-- o que já passou por OS concluída entra como visita de rotina.
-- Transação desfeita no final (rollback).  Rodar:  npm run test:db
-- =============================================================================

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000008c1', 'impl.recepcao@teste.local', '{"nome":"Recepção Implantação"}'),
  ('00000000-0000-0000-0000-0000000008e1', 'impl.op@teste.local',       '{"nome":"Operador Implantação"}');
update public.perfis set papel = 'recepcao' where id = '00000000-0000-0000-0000-0000000008c1';
update public.perfis set papel = 'operador' where id = '00000000-0000-0000-0000-0000000008e1';

create function pg_temp.como(usuario text) returns void language sql as $$
  select set_config('request.jwt.claims',
                    json_build_object('sub', usuario, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.conferir(o_que text, obtido bigint, esperado bigint)
returns void language plpgsql as $$
begin
  if obtido is distinct from esperado then
    raise exception 'FALHOU: % deveria ser %, mas é %', o_que, esperado, obtido;
  end if;
end
$$;

insert into public.clientes (id, tipo_pessoa, nome) values
  ('00000000-0000-0000-0000-000000008c01', 'PJ', 'Fábrica [teste implantação]');

select pg_temp.como('00000000-0000-0000-0000-0000000008c1');
set local role authenticated;
insert into public.os_modelos (id, cliente_id, tipo_servico_id, descricao, operadores_padrao)
select '00000000-0000-0000-0000-000000008d01', '00000000-0000-0000-0000-000000008c01', t.id,
       'Implantação', array['00000000-0000-0000-0000-0000000008e1'::uuid]
  from public.tipos_servico t where t.nome = 'Controle de pragas';
-- O escritório adiantou um ponto antes de agendar
insert into public.pontos_controle (modelo_id, tipo, numero, area, forma_iscagem, tipo_isca) values
  ('00000000-0000-0000-0000-000000008d01', 'porta_isca', 1, 'Área externa', 'PIE', 'IP');

create temp table ids (nome text primary key, id uuid) on commit drop;
grant all on ids to authenticated;
insert into ids values
  ('os1', public.gerar_os_do_modelo('00000000-0000-0000-0000-000000008d01', '2026-12-28'));
select pg_temp.conferir('antes de marcar implantação começa MS',
  (select count(*) from public.os_pontos where os_id = (select id from ids where nome = 'os1') and situacao = 'MS'), 1);
update public.ordens_servico set implantacao = true where id = (select id from ids where nome = 'os1');
select pg_temp.conferir('marcou implantação: o ponto adiantado vira IN',
  (select count(*) from public.os_pontos where os_id = (select id from ids where nome = 'os1') and situacao = 'IN'), 1);
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000008e1');
set local role authenticated;
select public.iniciar_os((select id from ids where nome = 'os1'));
-- O técnico muda o 1 e cadastra outros: o que ele anotou fica
update public.os_pontos set situacao = 'SA' where os_id = (select id from ids where nome = 'os1') and numero = 1;
select public.implantacao_adicionar_pontos((select id from ids where nome = 'os1'), '[
  {"tipo":"porta_isca","numero":2,"area":"Depósito","forma_iscagem":"PII","tipo_isca":"IP"},
  {"tipo":"porta_isca","numero":3,"area":"Depósito","forma_iscagem":"PII","tipo_isca":"CO"},
  {"tipo":"armadilha_luminosa","numero":1,"area":"Cozinha","modelo_armadilha":"P"},
  {"tipo":"feromonio","numero":1,"area":"Depósito"},
  {"tipo":"armadilha_moscas","numero":1,"area":"Área externa"}]');
select pg_temp.conferir('o que o técnico anotou fica',
  (select count(*) from public.os_pontos where os_id = (select id from ids where nome = 'os1') and situacao = 'SA'), 1);
select pg_temp.conferir('isca nova IN e placa M',
  (select count(*) from public.os_pontos where os_id = (select id from ids where nome = 'os1')
     and ((numero = 2 and situacao = 'IN') or (numero = 3 and situacao = 'M'))), 2);
select pg_temp.conferir('armadilha luminosa já respondida',
  (select count(*) from public.os_pontos where os_id = (select id from ids where nome = 'os1')
     and tipo = 'armadilha_luminosa' and situacao_armadilha = 'F' and refil = 'M'
     and lampadas_trocadas = false and higiene = 'S'
     and capturas = '{"M":0,"MQ":0,"MA":0,"B":0}'), 1);
select pg_temp.conferir('feromônio e moscas já respondidos',
  (select count(*) from public.os_pontos where os_id = (select id from ids where nome = 'os1')
     and tipo in ('feromonio', 'armadilha_moscas') and refil = 'M' and higiene = 'S'), 2);
-- Só com os pontos (sem horário, nível, assinatura): conclui, com a data agendada
select public.concluir_os((select id from ids where nome = 'os1'));
reset role;
select pg_temp.conferir('implantação concluída só com os pontos',
  (select count(*) from public.ordens_servico s join public.os_execucao e on e.os_id = s.id
    where s.id = (select id from ids where nome = 'os1') and s.status = 'concluida'
      and e.data = '2026-12-28' and e.hora_chegada is null), 1);

-- Ponto que já passou por OS concluída não é "novo" em outra implantação
select pg_temp.como('00000000-0000-0000-0000-0000000008c1');
set local role authenticated;
insert into ids values
  ('os2', public.gerar_os_do_modelo('00000000-0000-0000-0000-000000008d01', '2027-01-28'));
update public.ordens_servico set implantacao = true where id = (select id from ids where nome = 'os2');
select pg_temp.conferir('pontos antigos entram como rotina',
  (select count(*) from public.os_pontos where os_id = (select id from ids where nome = 'os2')
     and (situacao = 'IN' or situacao_armadilha is not null)), 0);
reset role;
delete from public.os_pontos where os_id = (select id from ids where nome = 'os2');
select pg_temp.conferir('implantação sem ponto nenhum não conclui',
  (select count(*) from unnest(privado.pendencias_os((select id from ids where nome = 'os2'))) p
    where p = 'pontos instalados'), 1);
update public.ordens_servico set implantacao = false where id = (select id from ids where nome = 'os2');
select pg_temp.conferir('o monitoramento continua pedindo nível e horários',
  (select count(*) from unnest(privado.pendencias_os((select id from ids where nome = 'os2'))) p
    where p in ('nível de infestação de roedores', 'horário de chegada')), 2);

select 'Implantação: pontos novos já respondidos e só eles obrigatórios.' as resultado;

rollback;
