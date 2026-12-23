-- Ponto: batida antes das 4h fecha o dia anterior sem saída. Desfeito no final.
begin;
create temp table quem on commit drop as
  select p.id from public.perfis p
   where not exists (select 1 from public.agenda_tecnicos t where t.usuario_id = p.id) limit 1;
delete from public.ponto_ajustes where perfil_id = (select id from quem);
alter table public.ponto_ajustes disable trigger user;
insert into public.ponto_funcionarios (perfil_id) select id from quem on conflict (perfil_id) do nothing;
update public.ponto_funcionarios set entrada = '07:46', saida_intervalo = '12:00', volta_intervalo = '13:20',
       saida = '17:30', jornada = '{"0":0,"1":504,"2":504,"3":504,"4":504,"5":504,"6":0}'
 where perfil_id = (select id from quem);

-- Batidas do dia 21/03/2028 (terça) por ajuste aprovado e o dia em que cai a batida de 22/03.
create function pg_temp.dia(p_horas text[], p_momento text) returns text language plpgsql as $$
declare v_p uuid := (select id from quem);
begin
  delete from public.ponto_ajustes where perfil_id = v_p;
  insert into public.ponto_ajustes (perfil_id, data, tipo, hora, motivo, status)
  select v_p, '2028-03-21', 'incluir', h::time, 'teste', 'aprovado' from unnest(p_horas) h;
  return right(privado.ponto_dia_da_batida(v_p, ('2028-03-22 ' || p_momento)::timestamp at time zone 'America/Sao_Paulo')::text, 2);
end $$;

do $$ begin
  assert pg_temp.dia('{07:40,12:04,13:19}', '00:32') = '21', 'volta do almoço e saída 00:32';
  assert pg_temp.dia('{07:40}', '00:32') = '21', 'só a entrada';
  assert pg_temp.dia('{07:40,12:04}', '00:32') = '21', 'entrada e saída do almoço';
  assert pg_temp.dia('{07:40,12:04,13:19}', '03:59') = '21', 'até as 4h';
  assert pg_temp.dia('{07:40,12:04,13:19}', '04:00') = '22', 'das 4h em diante é entrada';
  assert pg_temp.dia('{07:40,12:04,13:19}', '07:40') = '22', 'esqueceu a saída, entrou de manhã';
  assert pg_temp.dia('{07:40,12:04,13:19,17:30}', '00:32') = '22', 'dia fechado';
  assert pg_temp.dia('{07:40,17:30}', '00:32') = '22', 'dia fechado sem almoço';
  assert pg_temp.dia('{07:40,12:04,13:19,17:30,22:00}', '00:30') = '21', 'volta à noite';
  assert pg_temp.dia('{}', '00:32') = '22', 'sem batida ontem';
  assert pg_temp.dia('{07:40,12:04,13:19,00:32}', '01:00') = '22', 'saída de madrugada por ajuste fecha o dia';
  assert (select ultima = '2028-03-22 00:32'::timestamp at time zone 'America/Sao_Paulo'
            from privado.ponto_batidas_dia((select id from quem), '2028-03-21')), 'ajuste 00:32 = dia seguinte';
end $$;
select 'ponto_madrugada: ok' as resultado;
rollback;
