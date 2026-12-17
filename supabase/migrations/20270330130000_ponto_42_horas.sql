-- =============================================================================
-- Ponto: 42 horas por semana (decidido 17/12/2026, valendo desde 16/12).
--   Segunda a sexta 07:46–12:00 e 13:20–17:30 (8h24 = 42h00 por semana).
-- Antes: 07:30–12:00 e 13:20–17:30 (8h40 = 43h20; a conta 42 ÷ 5 = 8,4 foi lida
-- como 8h40, mas 8,4 h = 8h24).
--
-- O cadastro tem uma saída só; a jornada já é por dia da semana. A saída prevista
-- de cada dia passa a sair da jornada: volta do almoço + (jornada − manhã). Assim dá
-- para ter a sexta com saída própria sem coluna nova (a gestão marca no cadastro).
-- Dia sem jornada: a saída do cadastro.
-- =============================================================================

create or replace function privado.ponto_saida_cadastro(p_perfil uuid, p_data date)
returns int
language sql stable security definer
set search_path = ''
as $$
  select case
           when coalesce((f.jornada ->> extract(dow from p_data)::text)::int, 0) > 0 then
             (extract(epoch from f.volta_intervalo) / 60)::int
             + (f.jornada ->> extract(dow from p_data)::text)::int
             - (extract(epoch from f.saida_intervalo - f.entrada) / 60)::int
           else (extract(epoch from f.saida) / 60)::int
         end
    from public.ponto_funcionarios f
   where f.perfil_id = p_perfil
$$;

alter table public.ponto_funcionarios
  alter column entrada set default '07:46',
  alter column volta_intervalo set default '13:20',
  alter column saida set default '17:30',
  alter column intervalo_min set default 80,
  alter column jornada set default '{"0":0,"1":504,"2":504,"3":504,"4":504,"5":504,"6":0}'::jsonb;

-- Quem está no horário único (o de 14/12) passa para o novo. Quem a gestão mudou
-- à mão fica como está. (No dev, versões anteriores desta migração puseram 13:30 /
-- sexta 17:00 e depois 07:45: voltam também.)
update public.ponto_funcionarios
   set entrada = '07:46', saida_intervalo = '12:00', volta_intervalo = '13:20',
       saida = '17:30', intervalo_min = 80,
       jornada = '{"0":0,"1":504,"2":504,"3":504,"4":504,"5":504,"6":0}'::jsonb
 where entrada in ('07:30', '07:45') and saida_intervalo = '12:00' and saida = '17:30'
   and volta_intervalo in ('13:20', '13:30');

-- Saída prevista do cadastro (sem escala na agenda) pelo dia da semana.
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
      v_saida_min := privado.ponto_saida_cadastro(v_perfil, v_data);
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

create or replace function privado.ponto_dia_da_batida(p_perfil uuid, p_momento timestamptz)
returns date
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_local   timestamp := p_momento at time zone 'America/Sao_Paulo';
  v_hoje    date := v_local::date;
  v_ontem   date := v_local::date - 1;
  v_agora   int := (extract(epoch from v_local - v_ontem::timestamp) / 60)::int;
  v_fim     int;
  v_qtd     int;
  v_ultima  timestamptz;
  v_ult_min int;
  v_ini_hj  int;
begin
  select count(*), max(momento) into v_qtd, v_ultima
    from public.ponto_marcacoes
   where perfil_id = p_perfil and data = v_ontem;
  if v_qtd % 2 = 0 then
    return v_hoje;
  end if;

  -- Turno da noite pela escala (ex.: 22h às 06h).
  select e.fim_min into v_fim from privado.ponto_escala(p_perfil, v_ontem) e;
  if v_fim is not null and v_fim > 1440 and v_agora <= v_fim + 240 then
    return v_ontem;
  end if;

  -- Volta à noite: entrada extra depois da saída do dia, ainda em aberto.
  if v_fim is null then
    v_fim := privado.ponto_saida_cadastro(p_perfil, v_ontem);
  end if;
  select e.inicio_min into v_ini_hj from privado.ponto_escala(p_perfil, v_hoje) e;
  if v_ini_hj is null then
    select (extract(epoch from entrada) / 60)::int into v_ini_hj
      from public.ponto_funcionarios where perfil_id = p_perfil;
  end if;
  v_ult_min := (extract(epoch from (v_ultima at time zone 'America/Sao_Paulo') - v_ontem::timestamp) / 60)::int;
  if v_fim is not null
     and v_ult_min >= v_fim - 60
     and p_momento - v_ultima <= interval '8 hours'
     and v_agora - 1440 < coalesce(v_ini_hj, 360) - 60 then
    return v_ontem;
  end if;

  return v_hoje;
end
$$;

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
      (select e.fim_min from privado.ponto_escala(new.perfil_id, new.data) e),
      privado.ponto_saida_cadastro(new.perfil_id, new.data));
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

create or replace function public.ponto_aparelho_cadastrar(
  p_perfil    uuid,
  p_modelo    text,
  p_descritor real[],
  p_foto      text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_func public.ponto_funcionarios;
begin
  if not privado.e_aparelho_ponto() then
    raise exception 'Só o celular fixo do ponto usa esta tela.' using errcode = '42501';
  end if;
  if array_length(p_descritor, 1) is distinct from 128 then
    raise exception 'Rosto não reconhecido na foto. Tente de novo, de frente e com boa luz.'
      using errcode = '22023';
  end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> p_perfil::text then
    raise exception 'Foto inválida.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.perfis where id = p_perfil and ativo)
     or exists (select 1 from public.ponto_aparelhos where perfil_id = p_perfil) then
    raise exception 'Pessoa não encontrada no sistema.' using errcode = '42501';
  end if;
  if exists (select 1 from public.ponto_rostos where perfil_id = p_perfil) then
    raise exception 'Esta pessoa já tem o rosto cadastrado. Para trocar, fale com o administrador.'
      using errcode = '42501';
  end if;

  select * into v_func from public.ponto_funcionarios where perfil_id = p_perfil;
  if v_func.perfil_id is null then
    -- Horário único da empresa (desde 17/12/2026: 07:46–12:00 / 13:20–17:30, jornada
    -- padrão da coluna). p_modelo fica só por compatibilidade.
    insert into public.ponto_funcionarios
      (perfil_id, entrada, saida_intervalo, volta_intervalo, saida, intervalo_min, criado_por)
    values (p_perfil, '07:46', '12:00', '13:20', '17:30', 80, auth.uid());
  elsif not v_func.ativo then
    raise exception 'A gestão marcou esta pessoa como "não bate ponto".' using errcode = '42501';
  end if;

  insert into public.ponto_rostos (perfil_id, descritor, foto_path, termo_aceito_em, cadastrado_por)
  values (p_perfil, p_descritor, p_foto, now(), auth.uid());
end
$$;

revoke execute on all functions in schema privado from public;
grant execute on all functions in schema privado to authenticated;
