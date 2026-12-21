-- =============================================================================
-- Ponto: almoço em qualquer lugar só para OPERADOR, e sem depender da escala.
-- Pedido de 21/12/2026: no domingo 20/12 (RS) o Luciano Mattos trabalhou até 18:22,
-- mas a escala da agenda do dia era 07:00–11:00; a regra antiga só liberava o almoço
-- até 1 h antes da saída prevista (10:00) e o app disse que ele estava longe.
--   * Operador: 2ª e 3ª batida do dia em qualquer lugar, a qualquer hora.
--   * Quem não é operador: o almoço também exige estar na empresa (ou viagem na
--     agenda / liberação do dia), igual à entrada e à saída.
-- Entrada e saída do dia continuam iguais para todos.
-- =============================================================================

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

  -- Saída e volta do almoço (2ª e 3ª batida do dia):
  --  * Operador: em qualquer lugar, sempre (está na rua no almoço). Não depende mais
  --    do horário da escala — no domingo 20/12 (RS) a escala da agenda dizia
  --    07:00–11:00, o serviço foi até 18:22 e o almoço foi barrado por "longe".
  --  * Demais (escritório, ADM, vendedor...): o almoço também exige a empresa
  --    (ou viagem na agenda / liberação), como a entrada e a saída.
  if v_motivo is null then
    select count(*) into v_hoje from public.ponto_marcacoes
     where perfil_id = v_perfil and data = v_data;
    if v_hoje in (1, 2)
       and exists (select 1 from public.perfis p
                    where p.id = v_perfil and p.papel = 'operador') then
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

