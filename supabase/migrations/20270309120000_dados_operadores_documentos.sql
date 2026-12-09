-- =============================================================================
-- Dados dos operadores para os documentos (pedido de 09/12/2026): nome completo e
-- CPF (e RG, opcional) de cada operador, preenchidos uma vez na aba Documentos >
-- Operadores. A APR, a PET, a PT e a comunicação de serviço puxam de lá.
--
--   public.funcionarios_documentos  nome completo, CPF e RG por usuário
--   apr_participantes.cpf / permissao_participantes.cpf  cópia na hora de escolher
--     os técnicos; o nome do participante passa a ser o nome completo.
--
-- Mudou o cadastro → os documentos ainda não assinados por aquela pessoa são
-- atualizados; o que já foi assinado fica como estava, exceto o CPF que estava em
-- branco (é a mesma pessoa, só faltava o número).
--
-- O CPF do ponto (ponto_funcionarios) entra como ponto de partida.
-- =============================================================================

create table public.funcionarios_documentos (
  perfil_id      uuid primary key references public.perfis (id) on delete cascade,
  nome_completo  text not null default '' check (char_length(nome_completo) <= 120),
  cpf            text check (cpf ~ '^\d{11}$'),
  rg             text check (char_length(rg) <= 30),
  criado_em      timestamptz not null default now(),
  criado_por     uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id)
);

comment on table public.funcionarios_documentos is
  'Nome completo, CPF e RG de cada usuário, usados na APR, PET, PT e comunicação de serviço.';

create trigger carimbar before insert or update on public.funcionarios_documentos
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.funcionarios_documentos
  for each row execute function privado.registrar_auditoria();

alter table public.funcionarios_documentos enable row level security;

create policy "documentos: vê dados do operador" on public.funcionarios_documentos
  for select to authenticated
  using (privado.pode_gerir_os() or perfil_id = (select auth.uid()));
create policy "documentos: cadastra dados do operador" on public.funcionarios_documentos
  for insert to authenticated with check (privado.pode_gerir_os());
create policy "documentos: altera dados do operador" on public.funcionarios_documentos
  for update to authenticated
  using (privado.pode_gerir_os()) with check (privado.pode_gerir_os());

revoke all on public.funcionarios_documentos from anon, authenticated;
grant select, insert on public.funcionarios_documentos to authenticated;
grant update (nome_completo, cpf, rg) on public.funcionarios_documentos to authenticated;
grant all on public.funcionarios_documentos to service_role;

-- Ponto de partida: o CPF que já está no ponto.
insert into public.funcionarios_documentos (perfil_id, cpf)
select f.perfil_id, f.cpf from public.ponto_funcionarios f where f.cpf is not null
on conflict (perfil_id) do nothing;

-- -----------------------------------------------------------------------------
-- CPF de quem assina
-- -----------------------------------------------------------------------------
alter table public.apr_participantes add column cpf text;
alter table public.permissao_participantes add column cpf text;

-- Nome que vai no documento: o completo, se houver; senão o do usuário.
create or replace function privado.nome_documento(p_perfil uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(d.nome_completo), ''), f.nome)
    from public.perfis f
    left join public.funcionarios_documentos d on d.perfil_id = f.id
   where f.id = p_perfil
$$;

revoke execute on function privado.nome_documento(uuid) from public;

create or replace function privado.cpf_documento(p_perfil uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select case when d.cpf is null then null
              else substr(d.cpf, 1, 3) || '.' || substr(d.cpf, 4, 3) || '.'
                   || substr(d.cpf, 7, 3) || '-' || substr(d.cpf, 10, 2) end
    from public.funcionarios_documentos d
   where d.perfil_id = p_perfil
$$;

revoke execute on function privado.cpf_documento(uuid) from public;

create or replace function public.apr_definir_tecnicos(apr uuid, tecnicos uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_apr public.aprs;
  v_id  uuid;
  v_i   integer := 0;
begin
  select * into v_apr from public.aprs a where a.id = apr_definir_tecnicos.apr;
  if not found or not (privado.pode_gerir_os() and privado.pode_ver_cliente(v_apr.cliente_id)) then
    raise exception 'APR não encontrada.' using errcode = 'P0002';
  end if;
  if v_apr.status = 'cancelada' then
    raise exception 'APR cancelada.' using errcode = '23514';
  end if;
  if coalesce(array_length(tecnicos, 1), 0) = 0 then
    raise exception 'Escolha pelo menos um técnico.' using errcode = '23514';
  end if;

  -- Sai quem não está mais na lista (a não ser que já tenha assinado).
  delete from public.apr_participantes p
   where p.apr_id = v_apr.id and not (p.perfil_id = any (tecnicos)) and p.assinada_em is null;

  foreach v_id in array tecnicos loop
    v_i := v_i + 1;
    insert into public.apr_participantes (apr_id, perfil_id, nome, cpf, funcao, ordem)
    select v_apr.id, f.id, privado.nome_documento(f.id), privado.cpf_documento(f.id),
           case when f.papel = 'operador' then 'Operador Técnico' else 'Supervisor' end, v_i
      from public.perfis f
     where f.id = v_id and f.ativo
    on conflict (apr_id, perfil_id) do update
      set ordem = excluded.ordem,
          nome = case when apr_participantes.assinada_em is null then excluded.nome
                      else apr_participantes.nome end,
          cpf = case when apr_participantes.assinada_em is null then excluded.cpf
                     else coalesce(apr_participantes.cpf, excluded.cpf) end;
    if not found then
      raise exception 'Usuário inativo ou não encontrado.' using errcode = '23514';
    end if;
  end loop;

  perform privado.conferir_apr(v_apr.id);
end
$$;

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
    insert into public.permissao_participantes (permissao_id, perfil_id, nome, cpf, funcao, ordem)
    select v_p.id, f.id, privado.nome_documento(f.id), privado.cpf_documento(f.id),
           case when f.papel = 'operador' then 'Operador Técnico' else 'Supervisor' end, v_i
      from public.perfis f
     where f.id = v_id and f.ativo
    on conflict (permissao_id, perfil_id) do update
      set ordem = excluded.ordem,
          nome = case when permissao_participantes.assinada_em is null then excluded.nome
                      else permissao_participantes.nome end,
          cpf = case when permissao_participantes.assinada_em is null then excluded.cpf
                     else coalesce(permissao_participantes.cpf, excluded.cpf) end;
    if not found then
      raise exception 'Usuário inativo ou não encontrado.' using errcode = '23514';
    end if;
  end loop;

  perform privado.conferir_permissao(v_p.id);
end
$$;

-- -----------------------------------------------------------------------------
-- Mudou o cadastro → atualiza os documentos em aberto daquela pessoa.
-- -----------------------------------------------------------------------------
create or replace function privado.propagar_dados_operador()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nome text := privado.nome_documento(new.perfil_id);
  v_cpf  text := privado.cpf_documento(new.perfil_id);
begin
  update public.apr_participantes p
     set nome = case when p.assinada_em is null then v_nome else p.nome end,
         cpf  = case when p.assinada_em is null then v_cpf else coalesce(p.cpf, v_cpf) end
    from public.aprs a
   where a.id = p.apr_id and a.status <> 'cancelada' and p.perfil_id = new.perfil_id
     and (p.nome is distinct from v_nome or p.cpf is distinct from v_cpf);

  update public.permissao_participantes p
     set nome = case when p.assinada_em is null then v_nome else p.nome end,
         cpf  = case when p.assinada_em is null then v_cpf else coalesce(p.cpf, v_cpf) end
    from public.permissoes_trabalho a
   where a.id = p.permissao_id and a.status <> 'cancelada' and p.perfil_id = new.perfil_id
     and (p.nome is distinct from v_nome or p.cpf is distinct from v_cpf);
  return null;
end
$$;

revoke execute on function privado.propagar_dados_operador() from public;

create trigger propagar after insert or update on public.funcionarios_documentos
  for each row execute function privado.propagar_dados_operador();

-- Documentos que já existem: CPF que veio do ponto.
update public.apr_participantes p
   set cpf = privado.cpf_documento(p.perfil_id)
 where p.cpf is null and privado.cpf_documento(p.perfil_id) is not null;
update public.permissao_participantes p
   set cpf = privado.cpf_documento(p.perfil_id)
 where p.cpf is null and privado.cpf_documento(p.perfil_id) is not null;
