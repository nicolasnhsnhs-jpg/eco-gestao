-- O.S de cada nota fiscal: liga sozinha e o financeiro acerta. Desfeito no final.
begin;
insert into public.clientes (id, tipo_pessoa, nome) values
  ('00000000-0000-0000-0000-0000000f0a01', 'PJ', 'Cliente os da nota [teste]');
insert into public.ordens_servico (id, cliente_id, tipo_servico_id, data_agendada)
select ('00000000-0000-0000-0000-0000000f0c0' || g)::uuid, '00000000-0000-0000-0000-0000000f0a01',
       (select id from public.tipos_servico limit 1), current_date
  from generate_series(1, 4) g;
insert into public.lancamentos (id, tipo, descricao, cliente_id, categoria_id, competencia, vencimento, valor)
select '00000000-0000-0000-0000-0000000f0d01', 'entrada', 'teste', '00000000-0000-0000-0000-0000000f0a01',
       (select id from public.categorias_financeiras where tipo = 'receita' limit 1), current_date, current_date, 10;
insert into public.os_conferencia (os_id)
select id from public.ordens_servico where cliente_id = '00000000-0000-0000-0000-0000000f0a01'
on conflict do nothing;

create function pg_temp.os_da(p_nota text) returns text language sql as $$
  select coalesce(string_agg(right(os_id::text, 1), ',' order by os_id), '')
    from public.notas_fiscais_os where nota_id = p_nota::uuid
$$;
create function pg_temp.numero(p int) returns text language sql as $$
  select numero from public.ordens_servico where id = ('00000000-0000-0000-0000-0000000f0c0' || p)::uuid
$$;

-- Pela descrição; trocar o número na descrição troca a O.S.
insert into public.notas_fiscais (id, tipo, status, cliente_id, data_emissao, competencia, valor_servico, descricao)
values ('00000000-0000-0000-0000-0000000f0e01', 'avulsa', 'rascunho', '00000000-0000-0000-0000-0000000f0a01',
        current_date, date_trunc('month', current_date), 10, 'Serviço (' || pg_temp.numero(1) || ').');
do $$ declare n text := '00000000-0000-0000-0000-0000000f0e01'; begin
  assert pg_temp.os_da(n) = '1', 'descrição: ' || pg_temp.os_da(n);
  update public.notas_fiscais set descricao = 'Serviço (' || pg_temp.numero(2) || ').' where id = n::uuid;
  assert pg_temp.os_da(n) = '2', 'descrição trocada: ' || pg_temp.os_da(n);
  -- Pela conta a receber, na ordem em que o sistema grava: fatura a O.S e depois liga a nota.
  update public.notas_fiscais set descricao = 'Sem número' where id = n::uuid;
  assert pg_temp.os_da(n) = '', 'sem número na descrição';
  update public.os_conferencia set lancamento_id = '00000000-0000-0000-0000-0000000f0d01'
   where os_id = '00000000-0000-0000-0000-0000000f0c03';
  assert pg_temp.os_da(n) = '', 'a nota ainda não tem conta';
  update public.notas_fiscais set lancamento_id = '00000000-0000-0000-0000-0000000f0d01' where id = n::uuid;
  assert pg_temp.os_da(n) = '3', 'conta a receber: ' || pg_temp.os_da(n);
  -- Pelo número da nota digitado na O.S.
  update public.notas_fiscais set numero = 'T9991' where id = n::uuid;
  update public.os_conferencia set numero_nf = 'T9991' where os_id = '00000000-0000-0000-0000-0000000f0c04';
  assert pg_temp.os_da(n) = '3,4', 'número da nota: ' || pg_temp.os_da(n);
  -- Tirada à mão não volta quando a nota é salva sem mudar nada disso.
  delete from public.notas_fiscais_os where os_id = '00000000-0000-0000-0000-0000000f0c04';
  update public.notas_fiscais set observacoes = 'x', descricao = descricao, numero = numero where id = n::uuid;
  assert pg_temp.os_da(n) = '3', 'tirada à mão voltou';
end $$;
-- A nota que substitui herda as O.S.
insert into public.notas_fiscais (id, tipo, status, cliente_id, data_emissao, competencia, valor_servico, descricao, substitui_nota_id)
values ('00000000-0000-0000-0000-0000000f0e02', 'avulsa', 'rascunho', '00000000-0000-0000-0000-0000000f0a01',
        current_date, date_trunc('month', current_date), 10, 'Nova', '00000000-0000-0000-0000-0000000f0e01');
do $$ begin
  assert pg_temp.os_da('00000000-0000-0000-0000-0000000f0e02') = '3', 'substituta';
end $$;
-- Quem não é do financeiro não vê.
do $$ declare v_id uuid; v int; begin
  select id into v_id from public.perfis where papel = 'operador' and ativo limit 1;
  if v_id is null then return; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into v from public.notas_fiscais_os;
  reset role;
  assert v = 0, 'operador viu a O.S da nota';
end $$;
select 'os_da_nota: ok' as resultado;
rollback;
