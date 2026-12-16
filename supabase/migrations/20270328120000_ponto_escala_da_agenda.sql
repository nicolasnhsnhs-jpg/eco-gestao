-- =============================================================================
-- Ponto segue a escala operacional da agenda do dia.
--
-- A agenda tem as escalas do dia ({"inicio": "06:30h", "fim": "16h", "tecnicos":
-- [4, 13]}) e cada nº de técnico está ligado ao usuário (agenda_tecnicos.usuario_id).
-- Com isso o ponto sabe o horário de cada técnico naquele dia:
--   * o aviso "Hora de bater o ponto" sai no horário da escala (ex.: 05:55);
--   * a entrada e a saída são conferidas contra a escala, e o previsto do dia é o da
--     escala (menos o almoço, quando a escala passa por ele);
--   * a saída que exige a empresa é a da escala;
--   * turno que passa da meia-noite (ex.: 22h às 06h): as batidas depois da
--     meia-noite ficam no dia em que a escala começou.
-- Quem está na falta ou na folga do dia não tem escala.
-- =============================================================================

-- "07h", "06:30h", "07:30", "7h30" → minutos desde a meia-noite (null se não entender).
create or replace function privado.minutos_da_escala(p text)
returns int
language sql immutable
set search_path = ''
as $$
  select case
    when m is null or m[1]::int > 24 or coalesce(m[2], '0')::int > 59 then null
    else m[1]::int * 60 + coalesce(m[2], '0')::int
  end
  from (select regexp_match(lower(btrim(coalesce(p, ''))), '^(\d{1,2})\s*(?:[:h]\s*(\d{2}))?\s*h?$') as m) x
$$;

/*
 * A escala do técnico no dia, em minutos desde a meia-noite desse dia. fim passa de
 * 1440 quando a escala vira a noite. Em mais de uma escala no mesmo dia, vale do
 * começo da primeira ao fim da última. Sem escala (ou na falta/folga): nenhuma linha.
 */
create or replace function privado.ponto_escala(p_perfil uuid, p_data date)
returns table (inicio_min int, fim_min int)
language sql stable security definer
set search_path = ''
as $$
  with e as (
    select privado.minutos_da_escala(x->>'inicio') as ini,
           privado.minutos_da_escala(x->>'fim') as fim
      from public.agenda_dias d
      join public.agenda_tecnicos t on t.usuario_id = p_perfil
      cross join lateral jsonb_array_elements(d.escalas) x
     where d.data = p_data
       and jsonb_typeof(x->'tecnicos') = 'array'
       and x->'tecnicos' @> to_jsonb(t.numero)
       and not (t.numero = any (d.faltas || d.folgas || d.folgas_horas || d.folgas_simples))
  ), v as (
    select ini, case when fim <= ini then fim + 1440 else fim end as fim
      from e where ini is not null and fim is not null
  )
  select min(ini), max(fim) from v having count(*) > 0
$$;

/*
 * Em que dia do ponto cai uma batida: o de hoje, ou o de ontem quando a escala de
 * ontem vira a noite, ontem ficou com batida em aberto (número ímpar) e ainda não
 * passou de 4 h do fim dessa escala.
 */
create or replace function privado.ponto_dia_da_batida(p_perfil uuid, p_momento timestamptz)
returns date
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_local  timestamp := p_momento at time zone 'America/Sao_Paulo';
  v_hoje   date := v_local::date;
  v_ontem  date := v_local::date - 1;
  v_fim    int;
  v_qtd    int;
begin
  select e.fim_min into v_fim from privado.ponto_escala(p_perfil, v_ontem) e;
  if v_fim is null or v_fim <= 1440 then
    return v_hoje;
  end if;
  select count(*) into v_qtd from public.ponto_marcacoes
   where perfil_id = p_perfil and data = v_ontem;
  if v_qtd % 2 = 1
     and extract(epoch from v_local - v_ontem::timestamp) / 60 <= v_fim + 240 then
    return v_ontem;
  end if;
  return v_hoje;
end
$$;

/*
 * Escalas do período para o ponto (o funcionário não acessa a agenda): a gestão vê
 * as de todos; o celular fixo, de quem pedir; os demais, só a própria.
 */
create or replace function public.ponto_escalas(p_inicio date, p_fim date, p_perfil uuid default null)
returns table (perfil_id uuid, data date, inicio_min int, fim_min int)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if p_fim - p_inicio > 62 then
    raise exception 'Período grande demais.' using errcode = '22023';
  end if;
  if not (privado.gere_ponto() or privado.e_aparelho_ponto())
     and p_perfil is distinct from auth.uid() then
    p_perfil := auth.uid();
  end if;
  return query
    select f.perfil_id, d::date, e.inicio_min, e.fim_min
      from public.ponto_funcionarios f
      cross join generate_series(p_inicio, p_fim, interval '1 day') d
      cross join lateral privado.ponto_escala(f.perfil_id, d::date) e
     where p_perfil is null or f.perfil_id = p_perfil;
end
$$;

revoke execute on function public.ponto_escalas(date, date, uuid) from public, anon;
grant execute on function public.ponto_escalas(date, date, uuid) to authenticated;

-- Quantas batidas e a última "de hoje" contam o dia do ponto (turno da noite incluso).
create or replace function public.ponto_quantas_hoje(p_perfil uuid default null)
returns int
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(p_perfil, auth.uid());
begin
  if v_perfil <> auth.uid() and not (privado.e_aparelho_ponto() or privado.gere_ponto()) then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  return (select count(*)::int from public.ponto_marcacoes
           where perfil_id = v_perfil
             and data = privado.ponto_dia_da_batida(v_perfil, now()));
end
$$;

create or replace function public.ponto_ultima_hoje(p_perfil uuid default null)
returns table (momento timestamptz, quantas int)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(p_perfil, auth.uid());
begin
  if v_perfil <> auth.uid() and not (privado.e_aparelho_ponto() or privado.gere_ponto()) then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  return query
    select max(m.momento), count(*)::int
      from public.ponto_marcacoes m
     where m.perfil_id = v_perfil
       and m.data = privado.ponto_dia_da_batida(v_perfil, now());
end
$$;

create or replace function public.ponto_bater(
  p_latitude   double precision,
  p_longitude  double precision,
  p_precisao   int,
  p_selfie     text,
  p_descritor  real[] default null,
  p_perfil     uuid default null
)
returns public.ponto_marcacoes
language plpgsql security definer
set search_path = ''
as $$
declare
  v_eu        uuid := auth.uid();
  v_perfil    uuid := coalesce(p_perfil, auth.uid());
  v_aparelho  boolean := privado.e_aparelho_ponto();
  v_agora     timestamptz := now();
  v_data      date := privado.ponto_dia_da_batida(coalesce(p_perfil, auth.uid()), now());
  v_ip        text := privado.ip_da_requisicao();
  v_local     public.ponto_locais;
  v_dist      double precision;
  v_motivo    text;
  v_rosto     public.ponto_rostos;
  v_face_d    real;
  v_ultimo    public.ponto_marcacoes;
  v_anterior  text;
  v_nsr       bigint;
  v_cpf       text;
  v_hoje      int;
  v_saida_min int;
  v_agora_min int;
  r           public.ponto_marcacoes;
begin
  if privado.meu_papel() is null then
    raise exception 'Entre no sistema para bater o ponto.' using errcode = '42501';
  end if;
  if v_perfil <> v_eu and not v_aparelho then
    raise exception 'Só o celular da empresa bate o ponto de outra pessoa.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ponto_funcionarios f
                   join public.perfis p on p.id = f.perfil_id
                  where f.perfil_id = v_perfil and f.ativo and p.ativo) then
    raise exception 'Esta pessoa não está cadastrada no ponto. Fale com o administrador.'
      using errcode = 'P0002';
  end if;
  if coalesce(btrim(p_selfie), '') = '' or split_part(p_selfie, '/', 1) <> v_perfil::text then
    raise exception 'Tire a selfie para bater o ponto.' using errcode = '22023';
  end if;

  -- Batida repetida sem querer (dois toques): menos de 1 minuto da anterior.
  select * into v_ultimo from public.ponto_marcacoes
   where perfil_id = v_perfil order by momento desc limit 1;
  if found and v_agora - v_ultimo.momento < interval '1 minute' then
    raise exception 'Ponto já batido às %. Espere um minuto para bater de novo.',
      to_char(v_ultimo.momento at time zone 'America/Sao_Paulo', 'HH24:MI') using errcode = '23505';
  end if;

  -- Onde está: o local mais perto.
  if p_latitude is not null and p_longitude is not null then
    select l.* into v_local
      from public.ponto_locais l
     where l.ativo
     order by privado.distancia_m(p_latitude, p_longitude, l.latitude, l.longitude)
     limit 1;
    if v_local.id is not null then
      v_dist := privado.distancia_m(p_latitude, p_longitude, v_local.latitude, v_local.longitude);
      -- Dentro do raio, contando um pouco da imprecisão do GPS (até 50 m).
      if v_dist <= v_local.raio_m + least(coalesce(p_precisao, 0), 50)
         and coalesce(p_precisao, 0) <= 200 then
        v_motivo := 'local';
      end if;
    end if;
  end if;

  if v_motivo is null and v_ip is not null then
    select * into v_local from public.ponto_locais l where l.ativo and v_ip = any (l.ips) limit 1;
    if found then
      v_motivo := 'ip';
    end if;
  end if;

  -- Saída e volta do almoço (2ª e 3ª batida do dia): em qualquer lugar, porque os
  -- operadores normalmente estão na rua. Só até 1 h antes da saída prevista (a da
  -- escala da agenda do dia; sem escala, a do cadastro): depois disso a 2ª batida é a
  -- saída do dia (dia sem almoço) e volta a exigir a empresa.
  if v_motivo is null then
    select count(*) into v_hoje from public.ponto_marcacoes
     where perfil_id = v_perfil and data = v_data;
    select e.fim_min into v_saida_min from privado.ponto_escala(v_perfil, v_data) e;
    if v_saida_min is null then
      select (extract(epoch from saida) / 60)::int into v_saida_min
        from public.ponto_funcionarios where perfil_id = v_perfil;
    end if;
    -- Minutos desde a meia-noite do dia do ponto (passa de 1440 no turno da noite).
    v_agora_min := (extract(epoch from (v_agora at time zone 'America/Sao_Paulo') - v_data::timestamp) / 60)::int;
    if v_hoje in (1, 2) and v_agora_min < v_saida_min - 60 then
      v_motivo := 'intervalo';
    end if;
  end if;

  if v_motivo is null and privado.em_viagem_no_dia(v_perfil, v_data) then
    v_motivo := 'viagem';
  end if;

  if v_motivo is null and exists (select 1 from public.ponto_liberacoes
                                   where perfil_id = v_perfil and v_data between inicio and fim) then
    v_motivo := 'liberacao';
  end if;

  if v_motivo is null then
    if p_latitude is null then
      raise exception 'Não foi possível pegar a sua localização. Ligue o GPS e permita a localização para o app.'
        using errcode = '42501';
    elsif v_dist is null then
      raise exception 'Nenhum local da empresa cadastrado para o ponto. Fale com o administrador.'
        using errcode = '42501';
    elsif coalesce(p_precisao, 0) > 200 then
      raise exception 'O GPS está impreciso (% m). Vá para perto de uma janela ou ligue o Wi-Fi e tente de novo.',
        p_precisao using errcode = '42501';
    else
      raise exception 'Você está a % m da empresa. O ponto só pode ser batido dentro da empresa (raio de % m).',
        round(v_dist), v_local.raio_m using errcode = '42501';
    end if;
  end if;

  -- Rosto: compara com o cadastrado (se houver). Não bloqueia: marca para conferir.
  select * into v_rosto from public.ponto_rostos where perfil_id = v_perfil;
  if found and p_descritor is not null and array_length(p_descritor, 1) = 128 then
    v_face_d := privado.distancia_rosto(v_rosto.descritor, p_descritor);
  end if;

  -- NSR e código encadeado: uma batida de cada vez.
  perform pg_advisory_xact_lock(hashtext('ponto_nsr'));
  select hash into v_anterior from public.ponto_marcacoes order by nsr desc limit 1;
  v_anterior := coalesce(v_anterior, repeat('0', 64));
  v_nsr := nextval('public.ponto_nsr_seq');
  select cpf into v_cpf from public.ponto_funcionarios where perfil_id = v_perfil;

  insert into public.ponto_marcacoes (
    nsr, perfil_id, momento, data, origem, registrado_por, latitude, longitude, precisao_m,
    local_id, distancia_m, liberado_por, ip, selfie_path, face_distancia, face_confere,
    hash_anterior, hash)
  values (
    v_nsr, v_perfil, v_agora, v_data,
    case when v_aparelho then 'aparelho_empresa' else 'celular' end,
    v_eu, p_latitude, p_longitude, p_precisao,
    case when v_motivo in ('local', 'ip') then v_local.id end,
    case when v_dist is not null then round(v_dist)::int end,
    v_motivo, v_ip, p_selfie, v_face_d,
    case when v_face_d is null then null else v_face_d <= 0.5 end,
    v_anterior,
    encode(sha256(convert_to(concat_ws('|', v_anterior, v_nsr, coalesce(v_cpf, v_perfil::text),
      to_char(v_agora at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')), 'UTF8')), 'hex'))
  returning * into r;

  return r;
end
$$;

revoke execute on all functions in schema privado from public;
grant execute on all functions in schema privado to authenticated;
