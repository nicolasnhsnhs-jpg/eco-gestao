-- =============================================================================
-- Cronograma dos serviços de contrato.
--
--  1. 10 caixas em duas visitas: cada metade com a sua data; a O.S reaberta desfaz.
--  2. Etapas do mesmo local: reconhece pela capacidade das caixas.
--  3. Coifas em duas linhas: pergunta uma vez; na próxima O.S já sabe.
--  4. Contrato sem linha entra sozinho; avulso, não.
--  5. Vendedor não vê; O.S não se digita à mão.
--
-- Rodar:  npm run test:db   (transação desfeita no final)
-- =============================================================================

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000d7001', 'rec@cserv.local',  '{"nome":"Recepção [cserv]"}'),
  ('00000000-0000-0000-0000-0000000d7002', 'vend@cserv.local', '{"nome":"Vendedor [cserv]"}');
update public.perfis set papel = 'recepcao' where id = '00000000-0000-0000-0000-0000000d7001';
update public.perfis set papel = 'vendedor' where id = '00000000-0000-0000-0000-0000000d7002';

-- Linhas sem cliente que já existirem no banco não interferem no teste.
update public.cronograma_servicos set ativo = false where cliente_id is null;

insert into public.clientes (id, tipo_pessoa, nome) values
  ('00000000-0000-0000-0000-0000000d7101', 'PJ', 'Dez Caixas [cserv]'),
  ('00000000-0000-0000-0000-0000000d7102', 'PJ', 'Etapas [cserv]'),
  ('00000000-0000-0000-0000-0000000d7103', 'PJ', 'Coifas [cserv]'),
  ('00000000-0000-0000-0000-0000000d7104', 'PJ', 'Novo [cserv]');

create function pg_temp.tipo(f text) returns uuid language sql as
  $$ select id from public.tipos_servico where formulario_os::text = f order by nome limit 1 $$;

insert into public.os_modelos (id, cliente_id, tipo_servico_id, categoria) values
  ('00000000-0000-0000-0000-0000000d7201', '00000000-0000-0000-0000-0000000d7101', pg_temp.tipo('reservatorio'), 'contrato'),
  ('00000000-0000-0000-0000-0000000d7202', '00000000-0000-0000-0000-0000000d7102', pg_temp.tipo('reservatorio'), 'contrato'),
  ('00000000-0000-0000-0000-0000000d7203', '00000000-0000-0000-0000-0000000d7103', pg_temp.tipo('coifa'), 'contrato'),
  ('00000000-0000-0000-0000-0000000d7204', '00000000-0000-0000-0000-0000000d7104', pg_temp.tipo('reservatorio'), 'contrato'),
  ('00000000-0000-0000-0000-0000000d7205', '00000000-0000-0000-0000-0000000d7104', pg_temp.tipo('reservatorio'), 'avulsa');
insert into public.pontos_controle (modelo_id, tipo, numero, area, capacidade_litros)
select '00000000-0000-0000-0000-0000000d7201'::uuid, 'reservatorio'::public.tipo_ponto, g, 'Bloco ' || g, 5000 from generate_series(1, 10) g
union all select '00000000-0000-0000-0000-0000000d7202'::uuid, 'reservatorio'::public.tipo_ponto, g, 'Torre ' || g, case when g <= 2 then 20000 else 35000 end from generate_series(1, 3) g
union all select '00000000-0000-0000-0000-0000000d7204'::uuid, 'reservatorio'::public.tipo_ponto, 1, 'Cobertura', 1000
union all select '00000000-0000-0000-0000-0000000d7205'::uuid, 'reservatorio'::public.tipo_ponto, 1, 'Cobertura', 1000;
insert into public.pontos_controle (modelo_id, tipo, numero, area, material, quantidade, quantidade_telas)
select '00000000-0000-0000-0000-0000000d7203'::uuid, 'coifa'::public.tipo_ponto, g, 'Cozinha ' || g, 'inox', 1, 2 from generate_series(1, 2) g;

insert into public.cronograma_servicos (id, categoria, nome, cliente_id, quantidade, capacidades) values
  ('00000000-0000-0000-0000-0000000d7301', 'reservatorio', 'Dez Caixas', '00000000-0000-0000-0000-0000000d7101', 10, null),
  ('00000000-0000-0000-0000-0000000d7302', 'reservatorio', 'Etapas - 1ª', '00000000-0000-0000-0000-0000000d7102', 2, '{20000,20000}'),
  ('00000000-0000-0000-0000-0000000d7303', 'reservatorio', 'Etapas - 2ª', '00000000-0000-0000-0000-0000000d7102', 1, '{35000}'),
  ('00000000-0000-0000-0000-0000000d7304', 'coifa', 'Coifa padaria', '00000000-0000-0000-0000-0000000d7103', 1, null),
  ('00000000-0000-0000-0000-0000000d7305', 'coifa', 'Coifa cozinha', '00000000-0000-0000-0000-0000000d7103', 1, null);
insert into public.cronograma_servicos_feitos (linha_id, data)
select id, '2026-06-01' from public.cronograma_servicos where nome in ('Dez Caixas', 'Etapas - 1ª', 'Etapas - 2ª', 'Coifa padaria', 'Coifa cozinha')
   and cliente_id in ('00000000-0000-0000-0000-0000000d7101', '00000000-0000-0000-0000-0000000d7102', '00000000-0000-0000-0000-0000000d7103');

-- Cria, executa e conclui uma O.S do modelo, fazendo só os itens de números dados.
create function pg_temp.fazer(p_os uuid, p_modelo uuid, p_dia date, p_itens int[]) returns void
language plpgsql as $$
begin
  insert into public.ordens_servico (id, numero, modelo_id, cliente_id, tipo_servico_id, data_agendada)
  select p_os, '', id, cliente_id, tipo_servico_id, p_dia from public.os_modelos where id = p_modelo;
  update public.os_execucao set data = p_dia where os_id = p_os;
  update public.os_pontos
     set limpo = case when tipo = 'reservatorio' then numero = any (p_itens) end,
         nao_realizado = case when numero = any (p_itens) then null else 'outra_visita' end
   where os_id = p_os;
  update public.ordens_servico set status = 'concluida' where id = p_os;
end $$;
-- "data:quantidade" de cada grupo da linha.
create function pg_temp.grupos(p_linha uuid) returns text language sql as $$
  select string_agg((g ->> 'data') || ':' || (g ->> 'quantidade'), ' ' order by g ->> 'data')
    from jsonb_array_elements(public.cronograma_servicos_lista()) l, jsonb_array_elements(l -> 'grupos') g
   where l ->> 'id' = p_linha::text
$$;
create function pg_temp.confere(obtido text, esperado text, oque text) returns void language plpgsql as $$
begin
  if obtido is distinct from esperado then
    raise exception '%: esperado %, veio %', oque, esperado, obtido;
  end if;
end $$;

-- 1. Dez caixas em duas visitas.
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7301'), '2026-06-01:10', 'antes');
select pg_temp.fazer('00000000-0000-0000-0000-0000000d7401', '00000000-0000-0000-0000-0000000d7201', '2026-12-10', '{1,2,3,4,5}');
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7301'), '2026-06-01:5 2026-12-10:5', 'metade feita');
select pg_temp.fazer('00000000-0000-0000-0000-0000000d7402', '00000000-0000-0000-0000-0000000d7201', '2026-12-15', '{6,7,8,9,10}');
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7301'), '2026-12-10:5 2026-12-15:5', 'as duas metades');
update public.os_execucao set data = '2026-12-16' where os_id = '00000000-0000-0000-0000-0000000d7402';
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7301'), '2026-12-10:5 2026-12-16:5', 'data corrigida');
update public.os_pontos set limpo = false where os_id = '00000000-0000-0000-0000-0000000d7402' and numero = 10;
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7301'), '2026-06-01:1 2026-12-10:5 2026-12-16:4', 'item corrigido');
update public.ordens_servico set status = 'em_execucao' where id = '00000000-0000-0000-0000-0000000d7402';
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7301'), '2026-06-01:5 2026-12-10:5', 'reaberta');

-- 2. Etapas pela capacidade.
select pg_temp.fazer('00000000-0000-0000-0000-0000000d7403', '00000000-0000-0000-0000-0000000d7202', '2026-12-11', '{3}');
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7303'), '2026-12-11:1', '2ª etapa');
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7302'), '2026-06-01:2', '1ª etapa não mexe');
select pg_temp.confere((select count(*)::text from public.cronograma_servicos_conferir where os_id = '00000000-0000-0000-0000-0000000d7403'), '0', 'sem pergunta');

-- 3. Coifas: pergunta uma vez.
select pg_temp.fazer('00000000-0000-0000-0000-0000000d7404', '00000000-0000-0000-0000-0000000d7203', '2026-12-12', '{1}');
select pg_temp.confere((select cardinality(pontos)::text from public.cronograma_servicos_conferir where os_id = '00000000-0000-0000-0000-0000000d7404'), '1', 'pergunta');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000d7001","role":"authenticated"}', true);
set local role authenticated;
select public.cronograma_servicos_resolver('00000000-0000-0000-0000-0000000d7404',
  (select jsonb_build_array(jsonb_build_object('linha', '00000000-0000-0000-0000-0000000d7304', 'pontos', to_jsonb(pontos)))
     from public.cronograma_servicos_conferir where os_id = '00000000-0000-0000-0000-0000000d7404'));
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7304'), '2026-12-12:1', 'respondida');
reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.fazer('00000000-0000-0000-0000-0000000d7405', '00000000-0000-0000-0000-0000000d7203', '2027-06-12', '{1}');
select pg_temp.confere(pg_temp.grupos('00000000-0000-0000-0000-0000000d7304'), '2027-06-12:1', 'aprendeu');
select pg_temp.confere((select count(*)::text from public.cronograma_servicos_conferir where os_id = '00000000-0000-0000-0000-0000000d7405'), '0', 'não pergunta de novo');

-- 4. Contrato novo entra; avulso não.
select pg_temp.fazer('00000000-0000-0000-0000-0000000d7407', '00000000-0000-0000-0000-0000000d7205', '2026-12-12', '{1}');
select pg_temp.confere((select count(*)::text from public.cronograma_servicos where cliente_id = '00000000-0000-0000-0000-0000000d7104'), '0', 'avulso');
select pg_temp.fazer('00000000-0000-0000-0000-0000000d7406', '00000000-0000-0000-0000-0000000d7204', '2026-12-13', '{1}');
select pg_temp.confere((select pg_temp.grupos(id) from public.cronograma_servicos where cliente_id = '00000000-0000-0000-0000-0000000d7104'), '2026-12-13:1', 'contrato novo');

-- 5. Permissões.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000d7001","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin
    insert into public.cronograma_servicos_feitos (linha_id, data, os_id) values
      ('00000000-0000-0000-0000-0000000d7305', '2026-12-12', '00000000-0000-0000-0000-0000000d7404');
    raise exception 'feito de O.S não se digita';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000d7002","role":"authenticated"}', true);
select pg_temp.confere(public.cronograma_servicos_lista()::text, '[]', 'vendedor não vê');
do $$ begin
  begin
    perform public.cronograma_servicos_resolver('00000000-0000-0000-0000-0000000d7404', '[]');
    raise exception 'vendedor não confere';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

rollback;
select 'cronograma_servicos: ok' as resultado;
