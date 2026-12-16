-- =============================================================================
-- Ponto: extra do almoço anotada × almoço batido (conflito).
--
-- A anotação "não almocei" só devolve o almoço que o sistema descontou por não ter
-- batida. Se a pessoa bateu o almoço naquele dia, a extra já sai das batidas (ex.:
-- voltou 12:45) e a anotação não é aceita. Também não passa do tempo do almoço do
-- cadastro. O cálculo no app confere de novo (para o caso de bater depois de anotar).
-- =============================================================================

create or replace function privado.antes_salvar_extra_almoco()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qtd      int;
  v_segunda  timestamptz;
  v_terceira timestamptz;
  v_saida    int;
  v_almoco   int;
begin
  if tg_op = 'INSERT' then
    new.criado_por := auth.uid();
    new.criado_em := now();
    new.status := 'lancada';
    new.resposta := '';
    new.decidido_por := null;
    new.decidido_em := null;
    if new.data > (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'Não dá para anotar extra de um dia que ainda não chegou.' using errcode = '22023';
    end if;

    select (extract(epoch from volta_intervalo - saida_intervalo) / 60)::int,
           (extract(epoch from saida) / 60)::int
      into v_almoco, v_saida
      from public.ponto_funcionarios where perfil_id = new.perfil_id;
    if v_almoco > 0 and new.minutos > v_almoco then
      raise exception 'A extra do almoço vai até % (o tempo do almoço).',
        to_char(make_interval(mins => v_almoco), 'HH24:MI') using errcode = '22023';
    end if;

    -- Almoço batido no dia: a 2ª batida mais de 1 h antes da saída prevista.
    -- Saída prevista: a da escala da agenda; sem escala, a do cadastro.
    v_saida := coalesce(
      (select e.fim_min from privado.ponto_escala(new.perfil_id, new.data) e), v_saida);
    select count(*), (array_agg(m.momento order by m.momento))[2],
           (array_agg(m.momento order by m.momento))[3]
      into v_qtd, v_segunda, v_terceira
      from public.ponto_marcacoes m
     where m.perfil_id = new.perfil_id and m.data = new.data;
    if v_qtd >= 3 and v_saida is not null
       and extract(epoch from (v_segunda at time zone 'America/Sao_Paulo') - new.data::timestamp) / 60
           < v_saida - 60 then
      raise exception 'Você bateu o almoço nesse dia (% às %). A extra já é calculada pelas batidas: não precisa anotar.',
        to_char(v_segunda at time zone 'America/Sao_Paulo', 'HH24:MI'),
        to_char(v_terceira at time zone 'America/Sao_Paulo', 'HH24:MI')
        using errcode = '22023';
    end if;
  else
    -- Só a decisão muda; a anotação fica como foi feita.
    new.perfil_id := old.perfil_id;
    new.data := old.data;
    new.minutos := old.minutos;
    new.motivo := old.motivo;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    if new.status is distinct from old.status then
      new.decidido_por := auth.uid();
      new.decidido_em := now();
    end if;
  end if;
  return new;
end
$$;

revoke execute on all functions in schema privado from public;
grant execute on all functions in schema privado to authenticated;
