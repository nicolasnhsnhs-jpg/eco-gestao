-- O vendedor passa a ter a aba Documentos inteira: emite e acompanha APR, PET/PT e
-- comunicação de serviço dos clientes que ele vê (os dele), e consulta os operadores.
--
-- Fica como antes:
--   - documentos pessoais dos funcionários (CTPS, contrato, RG...): só a gestão vê;
--   - subir/editar/apagar documentação de funcionário e da empresa: só a gestão;
--   - cadastro dos operadores (CPF, RG, número na agenda): o vendedor só consulta.
--
-- Como: uma regra nova, privado.pode_gerir_documentos() = escritório das O.S + vendedor,
-- trocada no lugar de privado.pode_gerir_os() nas regras e funções de APR, PET/PT e
-- comunicação. O resto do sistema (O.S, ocorrências, pontos...) não muda.

create or replace function privado.pode_gerir_documentos()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select privado.pode_gerir_os() or privado.meu_papel() = 'vendedor'
$$;

grant execute on function privado.pode_gerir_documentos() to authenticated;

-- Regras das tabelas de documentos: recria cada uma trocando a função.
do $$
declare
  p record;
  usando text;
  checando text;
begin
  for p in
    select *
      from pg_policies
     where schemaname = 'public'
       and tablename in ('aprs', 'apr_participantes', 'permissoes_trabalho',
                         'permissao_participantes', 'comunicacoes_servico')
       and (coalesce(qual, '') || coalesce(with_check, '')) like '%pode_gerir_os()%'
  loop
    usando := replace(p.qual, 'privado.pode_gerir_os()', 'privado.pode_gerir_documentos()');
    checando := replace(p.with_check, 'privado.pode_gerir_os()', 'privado.pode_gerir_documentos()');
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    execute format(
      'create policy %I on public.%I as %s for %s to %s %s %s',
      p.policyname, p.tablename, p.permissive, p.cmd, array_to_string(p.roles, ', '),
      case when usando is not null then format('using (%s)', usando) else '' end,
      case when checando is not null then format('with check (%s)', checando) else '' end
    );
  end loop;
end
$$;

-- Funções da emissão (técnicos da APR/PET, cancelar, medições, lista da agenda).
do $$
declare
  f regprocedure;
  def text;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('apr_definir_tecnicos', 'cancelar_apr', 'permissao_definir_tecnicos',
                         'cancelar_permissao', 'permissao_registrar_medicao',
                         'documentos_tecnicos_agenda')
  loop
    def := pg_get_functiondef(f);
    if def like '%privado.pode_gerir_os()%' then
      execute replace(def, 'privado.pode_gerir_os()', 'privado.pode_gerir_documentos()');
    end if;
  end loop;
end
$$;

-- Compartilhar PET/PT por link: o vendedor também (a O.S continua como antes).
create or replace function privado.pode_compartilhar(p_tipo text, p_alvo uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_cliente uuid;
begin
  if p_tipo = 'os' then
    select s.cliente_id into v_cliente from public.ordens_servico s where s.id = p_alvo;
    if not found then return false; end if;
    return privado.os_e_minha(p_alvo)
        or (privado.pode_gerir_os() and privado.pode_ver_cliente(v_cliente));
  elsif p_tipo = 'permissao' then
    select a.cliente_id into v_cliente from public.permissoes_trabalho a where a.id = p_alvo;
    if not found then return false; end if;
    return privado.permissao_e_minha(p_alvo)
        or (privado.pode_gerir_documentos() and privado.pode_ver_cliente(v_cliente));
  end if;
  return false;
end
$function$;

-- Operadores: o vendedor consulta (nome completo e CPF saem na APR/PET), não altera.
drop policy if exists "ver dados do operador" on public.funcionarios_documentos;
do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies
     where schemaname = 'public' and tablename = 'funcionarios_documentos' and cmd = 'SELECT'
  loop
    execute format('drop policy %I on public.funcionarios_documentos', p.policyname);
  end loop;
end
$$;
create policy "ver dados do operador" on public.funcionarios_documentos
  for select to authenticated
  using (privado.pode_gerir_documentos() or perfil_id = (select auth.uid()));
