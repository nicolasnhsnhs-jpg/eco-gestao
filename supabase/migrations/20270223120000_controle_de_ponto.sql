-- =============================================================================
-- Controle de ponto (no padrão da Portaria MTP 671/2021, ainda sem registro no INPI).
--
--   ponto_locais        endereço(s) da empresa: centro (GPS), raio e IPs da internet
--   ponto_funcionarios  quem bate ponto: CPF, jornada de cada dia, limite de hora extra
--   ponto_rostos        o rosto cadastrado (descritor de 128 números) + termo da LGPD
--   ponto_aparelhos     contas do celular fixo da empresa (batem para qualquer um)
--   ponto_liberacoes    dias em que a pessoa pode bater fora da empresa (além da viagem)
--   ponto_marcacoes     as batidas. NUNCA são alteradas nem apagadas: cada uma tem NSR
--                       (número sequencial) e um código (hash) encadeado com a anterior
--   ponto_ajustes       correções (incluir uma batida esquecida, desconsiderar uma
--                       batida): ficam à parte, com motivo e quem fez. A batida original
--                       continua lá e aparece no espelho
--
-- Quem vê tudo e ajusta: Administrador e Financeiro. Os outros veem só os próprios.
-- A batida só entra pela função ponto_bater, que confere o lugar (raio do GPS, IP da
-- empresa, viagem na agenda ou liberação) e grava a hora do servidor, nunca a do celular.
-- =============================================================================

create function privado.gere_ponto()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.tem_acesso_total()
$$;

-- -----------------------------------------------------------------------------
-- Locais
-- -----------------------------------------------------------------------------
create table public.ponto_locais (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null check (char_length(btrim(nome)) between 2 and 80),
  latitude       double precision not null check (latitude between -90 and 90),
  longitude      double precision not null check (longitude between -180 and 180),
  raio_m         int not null default 150 check (raio_m between 30 and 2000),
  -- IPs da internet da empresa: batida que vem deles vale mesmo sem GPS bom.
  ips            text[] not null default '{}',
  ativo          boolean not null default true,
  criado_em      timestamptz not null default now(),
  criado_por     uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id)
);

-- -----------------------------------------------------------------------------
-- Funcionários (quem bate ponto) e a jornada
-- -----------------------------------------------------------------------------
create table public.ponto_funcionarios (
  perfil_id        uuid primary key references public.perfis (id) on delete cascade,
  cpf              text check (cpf ~ '^\d{11}$'),
  -- Minutos de trabalho previstos em cada dia da semana (0 = domingo ... 6 = sábado).
  -- Padrão 44 h: 8h48 de segunda a sexta.
  jornada          jsonb not null default '{"0":0,"1":528,"2":528,"3":528,"4":528,"5":528,"6":0}'::jsonb,
  -- Hora de entrada prevista (para o atraso) e intervalo mínimo de almoço.
  entrada          time not null default '08:00',
  intervalo_min    int not null default 60 check (intervalo_min between 0 and 240),
  -- Limite de hora extra por dia (a CLT permite até 2 h): passou, fica em vermelho.
  limite_extra_min int not null default 120 check (limite_extra_min between 0 and 600),
  -- Tolerância (atrasos e extras até isso não contam; CLT art. 58 §1º: 5 min por batida, 10 no dia).
  tolerancia_min   int not null default 10 check (tolerancia_min between 0 and 30),
  ativo            boolean not null default true,
  admissao         date,
  criado_em        timestamptz not null default now(),
  criado_por       uuid references public.perfis (id),
  atualizado_em    timestamptz not null default now(),
  atualizado_por   uuid references public.perfis (id),
  constraint ponto_funcionarios_jornada check (jsonb_typeof(jornada) = 'object')
);

create table public.ponto_rostos (
  perfil_id        uuid primary key references public.perfis (id) on delete cascade,
  descritor        real[] not null check (array_length(descritor, 1) = 128),
  foto_path        text,
  termo_aceito_em  timestamptz not null,
  cadastrado_em    timestamptz not null default now(),
  cadastrado_por   uuid references public.perfis (id)
);

create table public.ponto_aparelhos (
  perfil_id   uuid primary key references public.perfis (id) on delete cascade,
  nome        text not null default 'Celular da empresa',
  criado_em   timestamptz not null default now(),
  criado_por  uuid references public.perfis (id)
);

create table public.ponto_liberacoes (
  id          uuid primary key default gen_random_uuid(),
  perfil_id   uuid not null references public.perfis (id) on delete cascade,
  inicio      date not null,
  fim         date not null,
  motivo      text not null check (char_length(btrim(motivo)) between 2 and 200),
  criado_em   timestamptz not null default now(),
  criado_por  uuid references public.perfis (id),
  constraint ponto_liberacoes_periodo check (fim >= inicio and fim - inicio <= 62)
);
create index ponto_liberacoes_perfil_idx on public.ponto_liberacoes (perfil_id, inicio, fim);

-- -----------------------------------------------------------------------------
-- Marcações (as batidas)
-- -----------------------------------------------------------------------------
create sequence public.ponto_nsr_seq;

create table public.ponto_marcacoes (
  id              uuid primary key default gen_random_uuid(),
  nsr             bigint not null unique,
  perfil_id       uuid not null references public.perfis (id),
  momento         timestamptz not null default now(),
  data            date not null,
  origem          text not null check (origem in ('celular', 'aparelho_empresa')),
  registrado_por  uuid references public.perfis (id),
  latitude        double precision,
  longitude       double precision,
  precisao_m      int,
  local_id        uuid references public.ponto_locais (id),
  distancia_m     int,
  -- Por que a batida foi aceita: no raio do GPS, na internet da empresa, em viagem
  -- (agenda do dia) ou por uma liberação do administrador.
  liberado_por    text not null check (liberado_por in ('local', 'ip', 'viagem', 'liberacao')),
  ip              text,
  selfie_path     text,
  face_distancia  real,
  face_confere    boolean,
  hash_anterior   text not null,
  hash            text not null unique,
  criado_em       timestamptz not null default now()
);
create index ponto_marcacoes_perfil_data_idx on public.ponto_marcacoes (perfil_id, data, momento);
create index ponto_marcacoes_data_idx on public.ponto_marcacoes (data);

-- Ninguém altera nem apaga uma batida (nem pelo painel do Supabase sem desligar isto).
create function privado.ponto_marcacao_imutavel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Batidas de ponto não podem ser alteradas nem apagadas. Use um ajuste.'
    using errcode = '42501';
end
$$;

create trigger imutavel before update or delete on public.ponto_marcacoes
  for each row execute function privado.ponto_marcacao_imutavel();

-- -----------------------------------------------------------------------------
-- Ajustes (tratamento das marcações)
-- -----------------------------------------------------------------------------
create table public.ponto_ajustes (
  id             uuid primary key default gen_random_uuid(),
  perfil_id      uuid not null references public.perfis (id) on delete cascade,
  data           date not null,
  -- incluir: batida que faltou (hora); desconsiderar: uma batida que não vale (marcacao_id).
  tipo           text not null check (tipo in ('incluir', 'desconsiderar')),
  hora           time,
  marcacao_id    uuid references public.ponto_marcacoes (id),
  motivo         text not null check (char_length(btrim(motivo)) between 3 and 300),
  status         text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  resposta       text not null default '',
  solicitado_por uuid references public.perfis (id),
  solicitado_em  timestamptz not null default now(),
  decidido_por   uuid references public.perfis (id),
  decidido_em    timestamptz,
  constraint ponto_ajustes_campos check (
    (tipo = 'incluir' and hora is not null and marcacao_id is null)
    or (tipo = 'desconsiderar' and marcacao_id is not null)
  )
);
create index ponto_ajustes_perfil_data_idx on public.ponto_ajustes (perfil_id, data);
create index ponto_ajustes_pendentes_idx on public.ponto_ajustes (status) where status = 'pendente';

-- Quem pede é sempre quem está logado; o administrador/financeiro já cria aprovado.
create function privado.antes_salvar_ajuste_ponto()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  dono uuid;
begin
  if tg_op = 'INSERT' then
    new.solicitado_por := auth.uid();
    new.solicitado_em := now();
    if new.tipo = 'desconsiderar' then
      select perfil_id into dono from public.ponto_marcacoes where id = new.marcacao_id;
      if dono is distinct from new.perfil_id then
        raise exception 'A batida não é desta pessoa.' using errcode = '22023';
      end if;
    end if;
    if privado.gere_ponto() then
      if new.status <> 'pendente' then
        new.decidido_por := auth.uid();
        new.decidido_em := now();
      end if;
    else
      new.status := 'pendente';
      new.resposta := '';
      new.decidido_por := null;
      new.decidido_em := null;
    end if;
  else
    -- Só a decisão muda; o pedido fica como foi feito.
    new.perfil_id := old.perfil_id;
    new.data := old.data;
    new.tipo := old.tipo;
    new.hora := old.hora;
    new.marcacao_id := old.marcacao_id;
    new.motivo := old.motivo;
    new.solicitado_por := old.solicitado_por;
    new.solicitado_em := old.solicitado_em;
    if new.status is distinct from old.status then
      new.decidido_por := auth.uid();
      new.decidido_em := now();
    end if;
  end if;
  return new;
end
$$;

create trigger antes_salvar before insert or update on public.ponto_ajustes
  for each row execute function privado.antes_salvar_ajuste_ponto();

create trigger carimbar before insert or update on public.ponto_locais
  for each row execute function privado.carimbar();
create trigger carimbar before insert or update on public.ponto_funcionarios
  for each row execute function privado.carimbar();

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------
alter table public.ponto_locais enable row level security;
alter table public.ponto_funcionarios enable row level security;
alter table public.ponto_rostos enable row level security;
alter table public.ponto_aparelhos enable row level security;
alter table public.ponto_liberacoes enable row level security;
alter table public.ponto_marcacoes enable row level security;
alter table public.ponto_ajustes enable row level security;

revoke all on public.ponto_locais, public.ponto_funcionarios, public.ponto_rostos,
  public.ponto_aparelhos, public.ponto_liberacoes, public.ponto_marcacoes, public.ponto_ajustes
  from anon, authenticated;
grant all on public.ponto_locais, public.ponto_funcionarios, public.ponto_rostos,
  public.ponto_aparelhos, public.ponto_liberacoes, public.ponto_marcacoes, public.ponto_ajustes
  to service_role;
revoke all on sequence public.ponto_nsr_seq from anon, authenticated;

grant select, insert, update, delete on public.ponto_locais to authenticated;
grant select, insert, update, delete on public.ponto_funcionarios to authenticated;
grant select, insert, delete on public.ponto_aparelhos to authenticated;
grant select, insert, delete on public.ponto_liberacoes to authenticated;
grant select on public.ponto_marcacoes to authenticated;
grant select, insert, update on public.ponto_ajustes to authenticated;
-- ponto_rostos: só pelas funções (o descritor não sai do banco).

create policy "ponto: todos veem os locais" on public.ponto_locais for select to authenticated
  using (privado.meu_papel() is not null);
create policy "ponto: gestão cria locais" on public.ponto_locais for insert to authenticated
  with check (privado.gere_ponto());
create policy "ponto: gestão altera locais" on public.ponto_locais for update to authenticated
  using (privado.gere_ponto()) with check (privado.gere_ponto());
create policy "ponto: gestão apaga locais" on public.ponto_locais for delete to authenticated
  using (privado.gere_ponto());

create policy "ponto: vê o próprio cadastro" on public.ponto_funcionarios for select to authenticated
  using (perfil_id = (select auth.uid()) or privado.gere_ponto());
create policy "ponto: gestão cadastra" on public.ponto_funcionarios for insert to authenticated
  with check (privado.gere_ponto());
create policy "ponto: gestão altera cadastro" on public.ponto_funcionarios for update to authenticated
  using (privado.gere_ponto()) with check (privado.gere_ponto());
create policy "ponto: gestão tira cadastro" on public.ponto_funcionarios for delete to authenticated
  using (privado.gere_ponto());

create policy "ponto: vê aparelhos" on public.ponto_aparelhos for select to authenticated
  using (perfil_id = (select auth.uid()) or privado.gere_ponto());
create policy "ponto: gestão põe aparelho" on public.ponto_aparelhos for insert to authenticated
  with check (privado.gere_ponto());
create policy "ponto: gestão tira aparelho" on public.ponto_aparelhos for delete to authenticated
  using (privado.gere_ponto());

create policy "ponto: vê as próprias liberações" on public.ponto_liberacoes for select to authenticated
  using (perfil_id = (select auth.uid()) or privado.gere_ponto());
create policy "ponto: gestão libera" on public.ponto_liberacoes for insert to authenticated
  with check (privado.gere_ponto());
create policy "ponto: gestão tira liberação" on public.ponto_liberacoes for delete to authenticated
  using (privado.gere_ponto());

create policy "ponto: vê as próprias batidas" on public.ponto_marcacoes for select to authenticated
  using (perfil_id = (select auth.uid()) or privado.gere_ponto());

create policy "ponto: vê os próprios ajustes" on public.ponto_ajustes for select to authenticated
  using (perfil_id = (select auth.uid()) or privado.gere_ponto());
create policy "ponto: pede ajuste" on public.ponto_ajustes for insert to authenticated
  with check (perfil_id = (select auth.uid()) or privado.gere_ponto());
create policy "ponto: gestão decide ajuste" on public.ponto_ajustes for update to authenticated
  using (privado.gere_ponto()) with check (privado.gere_ponto());

-- -----------------------------------------------------------------------------
-- Fotos (selfies das batidas e foto do cadastro do rosto): bucket privado.
--   <perfil_id>/<arquivo>.jpg
-- Envia: a própria pessoa (na pasta dela) ou o celular da empresa. Vê: a pessoa e a gestão.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ponto', 'ponto', false, 1024 * 1024, array['image/jpeg'])
on conflict (id) do nothing;

create function privado.e_aparelho_ponto()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.ponto_aparelhos where perfil_id = (select auth.uid()))
     and privado.meu_papel() is not null
$$;

create policy "ponto: envia selfie" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ponto'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or privado.e_aparelho_ponto()
      or privado.gere_ponto()
    )
  );

create policy "ponto: vê selfie" on storage.objects for select to authenticated
  using (
    bucket_id = 'ponto'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or privado.gere_ponto())
  );

-- -----------------------------------------------------------------------------
-- Funções
-- -----------------------------------------------------------------------------

-- Distância em metros entre dois pontos (fórmula de haversine).
create function privado.distancia_m(lat1 double precision, lon1 double precision,
                                    lat2 double precision, lon2 double precision)
returns double precision
language sql immutable parallel safe
set search_path = ''
as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)
  ))
$$;

-- Distância entre dois rostos (descritores de 128 números). Até 0,5 é a mesma pessoa.
create function privado.distancia_rosto(a real[], b real[])
returns real
language sql immutable parallel safe
set search_path = ''
as $$
  select sqrt(sum(power(x - y, 2)))::real
    from unnest(a, b) as t(x, y)
$$;

-- IP de quem chamou (o Supabase passa o cabeçalho da requisição).
create function privado.ip_da_requisicao()
returns text
language sql stable
set search_path = ''
as $$
  select nullif(btrim(split_part(coalesce(
    current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), '')
$$;

-- A pessoa está em viagem hoje pela agenda do dia (linha de viagem com o técnico dela).
create function privado.em_viagem_no_dia(p_perfil uuid, p_data date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.agenda_itens i
      join public.agenda_tecnicos t on t.numero = any (i.tecnicos)
     where t.usuario_id = p_perfil
       and i.data = p_data
       and (i.viagem is not null or btrim(i.periodo) <> '')
  )
$$;

/*
 * Bate o ponto. Chamada pelo app depois de tirar a selfie e mandá-la ao bucket.
 *   p_perfil      quem bate (vazio = quem está logado; o celular da empresa passa a pessoa)
 *   p_descritor   rosto da selfie (128 números), comparado com o cadastrado
 * Devolve a batida gravada (para o comprovante).
 */
create function public.ponto_bater(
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
  v_data      date := (now() at time zone 'America/Sao_Paulo')::date;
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

revoke execute on function public.ponto_bater(double precision, double precision, int, text, real[], uuid)
  from public, anon;
grant execute on function public.ponto_bater(double precision, double precision, int, text, real[], uuid)
  to authenticated;

/*
 * Celular da empresa: quem é a pessoa da selfie. Compara com todos os rostos
 * cadastrados e devolve o mais parecido (só se for parecido de verdade).
 */
create function public.ponto_identificar(p_descritor real[])
returns table (perfil_id uuid, nome text, distancia real)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not (privado.e_aparelho_ponto() or privado.gere_ponto()) then
    raise exception 'Só o celular da empresa identifica pelo rosto.' using errcode = '42501';
  end if;
  return query
    select r.perfil_id, p.nome, privado.distancia_rosto(r.descritor, p_descritor) as d
      from public.ponto_rostos r
      join public.perfis p on p.id = r.perfil_id and p.ativo
      join public.ponto_funcionarios f on f.perfil_id = r.perfil_id and f.ativo
     order by d
     limit 3;
end
$$;

revoke execute on function public.ponto_identificar(real[]) from public, anon;
grant execute on function public.ponto_identificar(real[]) to authenticated;

-- Pessoas que batem ponto (para o celular da empresa escolher quando o rosto não bate).
create function public.ponto_pessoas()
returns table (perfil_id uuid, nome text, tem_rosto boolean)
language sql stable security definer
set search_path = ''
as $$
  select f.perfil_id, p.nome, exists (select 1 from public.ponto_rostos r where r.perfil_id = f.perfil_id)
    from public.ponto_funcionarios f
    join public.perfis p on p.id = f.perfil_id and p.ativo
   where f.ativo and (privado.e_aparelho_ponto() or privado.gere_ponto())
   order by p.nome
$$;

revoke execute on function public.ponto_pessoas() from public, anon;
grant execute on function public.ponto_pessoas() to authenticated;

/*
 * Cadastra o rosto. A própria pessoa cadastra uma vez (aceitando o termo); trocar
 * depois, só a gestão (Administrador / Financeiro).
 */
create function public.ponto_cadastrar_rosto(p_perfil uuid, p_descritor real[], p_foto text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if array_length(p_descritor, 1) is distinct from 128 then
    raise exception 'Rosto não reconhecido na foto. Tente de novo, de frente e com boa luz.'
      using errcode = '22023';
  end if;
  if not privado.gere_ponto() then
    if p_perfil <> auth.uid() then
      raise exception 'Só a gestão cadastra o rosto de outra pessoa.' using errcode = '42501';
    end if;
    if exists (select 1 from public.ponto_rostos where perfil_id = p_perfil) then
      raise exception 'Seu rosto já está cadastrado. Para trocar, fale com o administrador.'
        using errcode = '42501';
    end if;
  end if;
  insert into public.ponto_rostos (perfil_id, descritor, foto_path, termo_aceito_em, cadastrado_por)
  values (p_perfil, p_descritor, p_foto, now(), auth.uid())
  on conflict (perfil_id) do update
     set descritor = excluded.descritor,
         foto_path = excluded.foto_path,
         termo_aceito_em = excluded.termo_aceito_em,
         cadastrado_em = now(),
         cadastrado_por = excluded.cadastrado_por;
end
$$;

revoke execute on function public.ponto_cadastrar_rosto(uuid, real[], text) from public, anon;
grant execute on function public.ponto_cadastrar_rosto(uuid, real[], text) to authenticated;

-- Situação do rosto (sem o descritor): quem tem, quando cadastrou, a foto.
create function public.ponto_rostos_situacao()
returns table (perfil_id uuid, cadastrado_em timestamptz, termo_aceito_em timestamptz, foto_path text)
language sql stable security definer
set search_path = ''
as $$
  select r.perfil_id, r.cadastrado_em, r.termo_aceito_em, r.foto_path
    from public.ponto_rostos r
   where r.perfil_id = (select auth.uid()) or privado.gere_ponto()
$$;

revoke execute on function public.ponto_rostos_situacao() from public, anon;
grant execute on function public.ponto_rostos_situacao() to authenticated;

-- A gestão apaga o rosto (para a pessoa cadastrar de novo).
create function public.ponto_apagar_rosto(p_perfil uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.gere_ponto() then
    raise exception 'Só a gestão apaga o rosto cadastrado.' using errcode = '42501';
  end if;
  delete from public.ponto_rostos where perfil_id = p_perfil;
end
$$;

revoke execute on function public.ponto_apagar_rosto(uuid) from public, anon;
grant execute on function public.ponto_apagar_rosto(uuid) to authenticated;

-- Hoje a pessoa logada pode bater fora da empresa (viagem na agenda ou liberação)?
create function public.ponto_em_viagem_hoje()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.em_viagem_no_dia((select auth.uid()), (now() at time zone 'America/Sao_Paulo')::date)
      or exists (select 1 from public.ponto_liberacoes
                  where perfil_id = (select auth.uid())
                    and (now() at time zone 'America/Sao_Paulo')::date between inicio and fim)
$$;

revoke execute on function public.ponto_em_viagem_hoje() from public, anon;
grant execute on function public.ponto_em_viagem_hoje() to authenticated;

revoke execute on all functions in schema privado from public;
grant execute on all functions in schema privado to authenticated;

-- Tempo real: o quadro "quem já bateu hoje" da gestão.
alter publication supabase_realtime add table public.ponto_marcacoes;
