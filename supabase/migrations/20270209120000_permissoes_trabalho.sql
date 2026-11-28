-- =============================================================================
-- PET e PT (pedido de 28/11/2026), em Documentos, no mesmo jeito da APR.
--
--   PET: Permissão de Entrada e Trabalho em espaço confinado (NR-33).
--   PT:  Permissão para Trabalho (quente, frio, confinado, altura).
--
-- O escritório emite (cliente, local, datas, checklist, equipe). Na PET, o técnico
-- preenche no celular as medições de gás (teste inicial e após ventilação) e assina;
-- na PT, só assina. Todos assinaram → concluída; o escritório baixa o PDF.
--
--   public.permissoes_trabalho     a permissão (tipo 'pet' | 'pt'); o conteúdo de cada
--                                  modelo fica em "dados" (jsonb) e as medições da PET
--                                  em "medicoes" (jsonb, só pela função)
--   public.permissao_participantes quem assina
--
-- Número por tipo e ano: "PET Nº 001/2026", "PT Nº 001/2026".
-- Assinatura: PNG no Storage em clientes/<cliente>/permissao/<id>/<técnico>-….png.
-- =============================================================================

create table public.permissoes_trabalho (
  id                   uuid primary key default gen_random_uuid(),
  tipo                 text not null check (tipo in ('pet', 'pt')),
  numero               integer not null,
  ano                  integer not null,
  cliente_id           uuid not null references public.clientes (id) on delete restrict,
  endereco_id          uuid references public.enderecos (id) on delete set null,
  -- Copiados na emissão (o técnico não enxerga o cadastro de clientes).
  cliente_nome         text not null,
  cliente_documento    text,
  local                text check (char_length(local) <= 300),
  endereco_texto       text check (char_length(endereco_texto) <= 500),
  descricao            text check (char_length(descricao) <= 2000),
  data                 date not null,
  hora_inicio          time,
  data_termino         date,
  hora_termino         time,
  -- Conteúdo do modelo (checklists, vigia, solicitante…). Ver permissaoModelos.ts.
  dados                jsonb not null default '{}' check (jsonb_typeof(dados) = 'object'),
  -- PET: {"inicial": {...}, "apos": {...}} — preenchido pelo técnico.
  medicoes             jsonb not null default '{}' check (jsonb_typeof(medicoes) = 'object'),
  observacoes          text check (char_length(observacoes) <= 4000),
  status               text not null default 'pendente'
                         check (status in ('pendente', 'concluida', 'cancelada')),
  concluida_em         timestamptz,
  cancelada_em         timestamptz,
  motivo_cancelamento  text,
  criado_em            timestamptz not null default now(),
  criado_por           uuid references public.perfis (id),
  atualizado_em        timestamptz not null default now(),
  atualizado_por       uuid references public.perfis (id),
  unique (tipo, ano, numero)
);

comment on table public.permissoes_trabalho is 'PET (espaço confinado) e PT (permissão para trabalho) emitidas pelo escritório e assinadas pelos técnicos.';

create index permissoes_trabalho_cliente_idx on public.permissoes_trabalho (cliente_id, data desc);
create index permissoes_trabalho_endereco_idx on public.permissoes_trabalho (endereco_id);
create index permissoes_trabalho_status_idx on public.permissoes_trabalho (status, data desc);
create index permissoes_trabalho_criado_por_idx on public.permissoes_trabalho (criado_por);
create index permissoes_trabalho_atualizado_por_idx on public.permissoes_trabalho (atualizado_por);

create table public.permissao_participantes (
  permissao_id        uuid not null references public.permissoes_trabalho (id) on delete cascade,
  perfil_id           uuid not null references public.perfis (id),
  nome                text not null,
  funcao              text not null default 'Operador Técnico',
  ordem               integer not null default 0,
  assinatura_caminho  text,
  assinada_em         timestamptz,
  primary key (permissao_id, perfil_id),
  check ((assinatura_caminho is null) = (assinada_em is null))
);

create index permissao_participantes_perfil_idx on public.permissao_participantes (perfil_id, assinada_em);

comment on table public.permissao_participantes is 'Técnicos autorizados que assinam a PET/PT.';

-- Número: próximo do tipo no ano da data.
create or replace function privado.antes_salvar_permissao()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.ano := extract(year from new.data)::integer;
    perform pg_advisory_xact_lock(hashtext('permissao_numero_' || new.tipo), new.ano);
    select coalesce(max(a.numero), 0) + 1 into new.numero
      from public.permissoes_trabalho a where a.tipo = new.tipo and a.ano = new.ano;
    new.status := 'pendente';
    new.concluida_em := null;
    new.medicoes := '{}';
  end if;
  return new;
end
$$;

revoke execute on function privado.antes_salvar_permissao() from public;

create trigger antes_salvar before insert on public.permissoes_trabalho
  for each row execute function privado.antes_salvar_permissao();
create trigger carimbar before insert or update on public.permissoes_trabalho
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.permissoes_trabalho
  for each row execute function privado.registrar_auditoria();
create trigger auditoria after insert or update or delete on public.permissao_participantes
  for each row execute function privado.registrar_auditoria();

create or replace function privado.permissao_e_minha(p_permissao uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.permissao_participantes p
     where p.permissao_id = p_permissao and p.perfil_id = (select auth.uid())
  )
$$;

revoke execute on function privado.permissao_e_minha(uuid) from public;
grant execute on function privado.permissao_e_minha(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Permissões: o escritório vê e emite; o técnico vê só as que estão no nome dele.
-- -----------------------------------------------------------------------------
alter table public.permissoes_trabalho enable row level security;
alter table public.permissao_participantes enable row level security;

create policy "ver permissão de trabalho" on public.permissoes_trabalho for select to authenticated
  using (
    (privado.pode_gerir_os() and privado.pode_ver_cliente(cliente_id))
    or privado.permissao_e_minha(id)
  );
create policy "escritório emite permissão de trabalho" on public.permissoes_trabalho for insert to authenticated
  with check (privado.pode_gerir_os() and privado.pode_ver_cliente(cliente_id));
create policy "escritório altera permissão de trabalho" on public.permissoes_trabalho for update to authenticated
  using (privado.pode_gerir_os() and privado.pode_ver_cliente(cliente_id))
  with check (privado.pode_gerir_os() and privado.pode_ver_cliente(cliente_id));

revoke all on public.permissoes_trabalho from anon, authenticated;
grant select on public.permissoes_trabalho to authenticated;
grant insert (tipo, numero, ano, cliente_id, endereco_id, cliente_nome, cliente_documento, local,
              endereco_texto, descricao, data, hora_inicio, data_termino, hora_termino, dados,
              observacoes) on public.permissoes_trabalho to authenticated;
grant update (local, endereco_texto, descricao, data, hora_inicio, data_termino, hora_termino,
              dados, observacoes) on public.permissoes_trabalho to authenticated;
grant all on public.permissoes_trabalho to service_role;

create policy "ver quem assina a permissão" on public.permissao_participantes for select to authenticated
  using (
    perfil_id = (select auth.uid())
    or exists (
      select 1 from public.permissoes_trabalho a
       where a.id = permissao_id and privado.pode_gerir_os() and privado.pode_ver_cliente(a.cliente_id)
    )
    or privado.permissao_e_minha(permissao_id)
  );

revoke all on public.permissao_participantes from anon, authenticated;
grant select on public.permissao_participantes to authenticated;
grant all on public.permissao_participantes to service_role;

-- Todos assinaram → concluída (volta a pendente se entrar alguém novo).
create or replace function privado.conferir_permissao(p_permissao uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_falta boolean;
begin
  select exists (select 1 from public.permissao_participantes
                  where permissao_id = p_permissao and assinada_em is null)
    into v_falta;
  update public.permissoes_trabalho a
     set status = case when v_falta then 'pendente' else 'concluida' end,
         concluida_em = case when v_falta then null else coalesce(a.concluida_em, now()) end
   where a.id = p_permissao and a.status <> 'cancelada'
     and a.status is distinct from case when v_falta then 'pendente' else 'concluida' end;
end
$$;

revoke execute on function privado.conferir_permissao(uuid) from public;

-- Escritório escolhe quem assina (quem já assinou fica).
create or replace function public.permissao_definir_tecnicos(permissao uuid, tecnicos uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p  public.permissoes_trabalho;
  v_id uuid;
  v_i  integer := 0;
begin
  select * into v_p from public.permissoes_trabalho a where a.id = permissao_definir_tecnicos.permissao;
  if not found or not (privado.pode_gerir_os() and privado.pode_ver_cliente(v_p.cliente_id)) then
    raise exception 'Permissão não encontrada.' using errcode = 'P0002';
  end if;
  if v_p.status = 'cancelada' then
    raise exception 'Permissão cancelada.' using errcode = '23514';
  end if;
  if coalesce(array_length(tecnicos, 1), 0) = 0 then
    raise exception 'Escolha pelo menos um técnico.' using errcode = '23514';
  end if;

  delete from public.permissao_participantes p
   where p.permissao_id = v_p.id and not (p.perfil_id = any (tecnicos)) and p.assinada_em is null;

  foreach v_id in array tecnicos loop
    v_i := v_i + 1;
    insert into public.permissao_participantes (permissao_id, perfil_id, nome, funcao, ordem)
    select v_p.id, f.id, f.nome,
           case when f.papel = 'operador' then 'Operador Técnico' else 'Supervisor' end, v_i
      from public.perfis f
     where f.id = v_id and f.ativo
    on conflict (permissao_id, perfil_id) do update set ordem = excluded.ordem;
    if not found then
      raise exception 'Usuário inativo ou não encontrado.' using errcode = '23514';
    end if;
  end loop;

  perform privado.conferir_permissao(v_p.id);
end
$$;

revoke execute on function public.permissao_definir_tecnicos(uuid, uuid[]) from public, anon;
grant execute on function public.permissao_definir_tecnicos(uuid, uuid[]) to authenticated;

-- PET: o técnico grava as medições de gás. "qual" = 'inicial' | 'apos'.
-- O nome de quem mediu (supervisor dos testes) é o do técnico logado.
create or replace function public.permissao_registrar_medicao(permissao uuid, qual text, valores jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p    public.permissoes_trabalho;
  v_nome text;
  v_lim  jsonb;
begin
  select * into v_p from public.permissoes_trabalho a where a.id = permissao_registrar_medicao.permissao;
  if not found or not (privado.permissao_e_minha(v_p.id)
                       or (privado.pode_gerir_os() and privado.pode_ver_cliente(v_p.cliente_id))) then
    raise exception 'Permissão não encontrada.' using errcode = 'P0002';
  end if;
  if v_p.tipo <> 'pet' then
    raise exception 'Só a PET tem medições.' using errcode = '23514';
  end if;
  if v_p.status = 'cancelada' then
    raise exception 'Esta permissão foi cancelada.' using errcode = '23514';
  end if;
  if qual not in ('inicial', 'apos') or jsonb_typeof(valores) <> 'object' then
    raise exception 'Medição inválida.' using errcode = '22023';
  end if;
  select nome into v_nome from public.perfis where id = (select auth.uid());
  -- Só os campos conhecidos, como texto curto.
  select coalesce(jsonb_object_agg(k, left(btrim(valores ->> k), 40)), '{}')
    into v_lim
    from unnest(array['hora', 'oxigenio', 'inflamaveis', 'toxicos', 'poeiras']) k
   where nullif(btrim(valores ->> k), '') is not null;
  update public.permissoes_trabalho a
     set medicoes = a.medicoes || jsonb_build_object(
           qual, v_lim || jsonb_build_object('supervisor', v_nome, 'registrado_em', now()))
   where a.id = v_p.id;
end
$$;

revoke execute on function public.permissao_registrar_medicao(uuid, text, jsonb) from public, anon;
grant execute on function public.permissao_registrar_medicao(uuid, text, jsonb) to authenticated;

-- O técnico assina: a imagem já foi para o Storage; aqui grava.
create or replace function public.assinar_permissao(permissao uuid, caminho text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p public.permissoes_trabalho;
begin
  select * into v_p from public.permissoes_trabalho a where a.id = assinar_permissao.permissao;
  if not found or not privado.permissao_e_minha(v_p.id) then
    raise exception 'Esta permissão não é sua.' using errcode = '42501';
  end if;
  if v_p.status = 'cancelada' then
    raise exception 'Esta permissão foi cancelada.' using errcode = '23514';
  end if;
  if caminho is null
     or caminho not like 'clientes/' || v_p.cliente_id || '/permissao/' || v_p.id || '/' || (select auth.uid()) || '-%' then
    raise exception 'Assinatura inválida.' using errcode = '22023';
  end if;
  update public.permissao_participantes p
     set assinatura_caminho = caminho, assinada_em = now()
   where p.permissao_id = v_p.id and p.perfil_id = (select auth.uid()) and p.assinada_em is null;
  if not found then
    raise exception 'Você já assinou esta permissão.' using errcode = '23514';
  end if;
  perform privado.conferir_permissao(v_p.id);
end
$$;

revoke execute on function public.assinar_permissao(uuid, text) from public, anon;
grant execute on function public.assinar_permissao(uuid, text) to authenticated;

create or replace function public.cancelar_permissao(permissao uuid, motivo text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p public.permissoes_trabalho;
begin
  select * into v_p from public.permissoes_trabalho a where a.id = cancelar_permissao.permissao;
  if not found or not (privado.pode_gerir_os() and privado.pode_ver_cliente(v_p.cliente_id)) then
    raise exception 'Permissão não encontrada.' using errcode = 'P0002';
  end if;
  if char_length(btrim(coalesce(motivo, ''))) < 3 then
    raise exception 'Informe o motivo.' using errcode = '23514';
  end if;
  update public.permissoes_trabalho a
     set status = 'cancelada', cancelada_em = now(), motivo_cancelamento = btrim(motivo)
   where a.id = v_p.id;
end
$$;

revoke execute on function public.cancelar_permissao(uuid, text) from public, anon;
grant execute on function public.cancelar_permissao(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: assinatura (clientes/<cliente>/permissao/<id>/).
-- -----------------------------------------------------------------------------
create or replace function privado.permissao_do_caminho(caminho text)
returns uuid
language sql immutable
set search_path = ''
as $$
  select case
    when (storage.foldername(caminho))[1] = 'clientes'
     and (storage.foldername(caminho))[3] = 'permissao'
     and (storage.foldername(caminho))[4] ~ '^[0-9a-f-]{36}$'
    then (storage.foldername(caminho))[4]::uuid
  end
$$;

grant execute on function privado.permissao_do_caminho(text) to authenticated;

create policy "técnico envia assinatura da permissão" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'arquivos'
    and privado.permissao_e_minha(privado.permissao_do_caminho(name))
    and storage.filename(name) like (select auth.uid())::text || '-%'
  );

create policy "ver assinaturas da permissão" on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and privado.permissao_do_caminho(name) is not null
    and exists (select 1 from public.permissoes_trabalho a where a.id = privado.permissao_do_caminho(name))
  );
