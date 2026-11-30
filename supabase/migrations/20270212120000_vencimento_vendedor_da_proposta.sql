-- =============================================================================
-- Vencimentos: o vendedor é o da proposta que gerou o serviço.
--
-- 1. O vencimento (aba Propostas > Vencimentos e o aviso de 30 dias) vai para o
--    vendedor da proposta de onde saiu a O.S (ou o serviço). Só sem proposta é
--    que vale o vendedor do cadastro do cliente.
-- 2. Cliente sem vendedor que recebe uma proposta avulsa passa a ser do vendedor
--    dessa proposta (só se ainda não tiver vendedor; quem já tem não muda).
--    Os clientes de hoje sem vendedor recebem o da primeira proposta avulsa.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Base com o vendedor que vale.
-- -----------------------------------------------------------------------------
drop function privado.vencimentos_base();

create function privado.vencimentos_base()
returns table (
  id                  uuid,
  cliente_id          uuid,
  endereco_id         uuid,
  tipo_servico_id     uuid,
  data_ultimo_servico date,
  vence_em            date,
  antecedencia_dias   smallint,
  categoria           text,
  certificado_id      uuid,
  certificado_numero  text,
  os_id               uuid,
  os_numero           text,
  ativo               boolean,
  motivo_inativo      text,
  proposta_id         uuid,
  vendedor_id         uuid
)
language sql stable security definer
set search_path = ''
as $$
  select
    v.id, v.cliente_id, v.endereco_id, v.tipo_servico_id, v.data_ultimo_servico,
    coalesce(ce.validade, v.proxima_data) as vence_em,
    v.antecedencia_aviso_dias,
    coalesce(
      m.categoria::text,
      pos.tipo,
      pr.tipo,
      case when exists (
        select 1 from public.contratos ct where ct.cliente_id = v.cliente_id and ct.status = 'ativo'
      ) then 'contrato' else 'avulsa' end
    ) as categoria,
    ce.id, ce.numero, o.id, o.numero,
    v.ativo, v.motivo_inativo, v.proposta_id,
    -- Vendedor da proposta que gerou a O.S/serviço; sem proposta, o do cliente.
    coalesce(pos.vendedor_id, pr.vendedor_id, c.vendedor_responsavel_id, s.vendedor_id)
  from public.vencimentos_servico v
  join public.clientes c on c.id = v.cliente_id
  left join public.servicos s on s.id = v.ultimo_servico_id
  left join public.propostas pr on pr.id = s.proposta_id
  left join lateral (
    select os.id, os.numero, os.modelo_id, os.proposta_id
      from public.ordens_servico os
     where os.servico_id = v.ultimo_servico_id
     order by os.concluida_em desc nulls last
     limit 1
  ) o on true
  left join public.propostas pos on pos.id = o.proposta_id
  left join public.os_modelos m on m.id = o.modelo_id
  left join lateral (
    select ct.id, ct.numero, ct.validade
      from public.certificados ct
     where ct.cancelado_em is null
       and ct.validade is not null
       and ct.tipo_validade = 'avulso'
       and (ct.servico_id = v.ultimo_servico_id or (o.id is not null and ct.os_id = o.id))
     order by ct.validade desc
     limit 1
  ) ce on true
  where v.data_ultimo_servico is not null
$$;

revoke execute on function privado.vencimentos_base() from public, anon, authenticated;

create or replace function public.vencimentos_avulsos()
returns table (
  id                  uuid,
  cliente_id          uuid,
  cliente_nome        text,
  endereco_id         uuid,
  unidade             text,
  tipo_servico_id     uuid,
  servico             text,
  data_ultimo_servico date,
  vence_em            date,
  dias                integer,
  certificado_id      uuid,
  certificado_numero  text,
  os_numero           text,
  vendedor_id         uuid,
  vendedor_nome       text,
  ativo               boolean,
  motivo_inativo      text,
  proposta_id         uuid,
  proposta_numero     text,
  proposta_situacao   text
)
language sql stable security definer
set search_path = ''
as $$
  select
    b.id, b.cliente_id, coalesce(c.nome_fantasia, c.nome), b.endereco_id, e.apelido,
    b.tipo_servico_id, t.nome, b.data_ultimo_servico, b.vence_em,
    b.vence_em - privado.hoje(),
    b.certificado_id, b.certificado_numero, b.os_numero,
    b.vendedor_id, pf.nome,
    b.ativo, b.motivo_inativo,
    b.proposta_id, p.numero,
    case
      when p.id is null then null
      when p.status = 'enviada' and p.validade < privado.hoje() then 'expirada'
      else p.status::text
    end
  from privado.vencimentos_base() b
  join public.clientes c on c.id = b.cliente_id
  join public.tipos_servico t on t.id = b.tipo_servico_id
  left join public.enderecos e on e.id = b.endereco_id
  left join public.perfis pf on pf.id = b.vendedor_id
  left join public.propostas p on p.id = b.proposta_id
  where b.categoria = 'avulsa'
    and c.ativo
    and b.vence_em is not null
    and b.vence_em >= privado.hoje() - 365
    and (
      privado.tem_acesso_gestao()
      or (privado.meu_papel() = 'vendedor' and b.vendedor_id = (select auth.uid()))
    )
  order by b.vence_em, 3
$$;

-- Quem pode mexer: a gestão ou o vendedor do vencimento.
create or replace function privado.pode_mexer_vencimento(p_vencimento uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.tem_acesso_gestao()
      or (privado.meu_papel() = 'vendedor'
          and exists (
            select 1 from privado.vencimentos_base() b
             where b.id = p_vencimento and b.vendedor_id = (select auth.uid())
          ))
$$;

revoke execute on function privado.pode_mexer_vencimento(uuid) from public, anon, authenticated;

-- Avisos: mesmo de antes, só que para o vendedor do vencimento.
create or replace function privado.gerar_avisos_servicos()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_hoje  date := privado.hoje();
  v_total integer := 0;
  v_n     integer;
begin
  -- 1. Vencimentos avulsos (um aviso por ciclo: a chave inclui a data do vencimento).
  insert into public.avisos
    (destinatario_id, papel_destino, tipo, titulo, mensagem, link, vencimento_id, chave_unica)
  select
    b.vendedor_id,
    case when b.vendedor_id is null then 'admin'::public.papel end,
    'servico_vencendo',
    case when b.vence_em < v_hoje
      then 'Serviço avulso vencido: mandar nova proposta'
      else 'Serviço avulso vencendo: mandar nova proposta'
    end,
    concat_ws(' · ',
      coalesce(c.nome_fantasia, c.nome),
      e.apelido,
      t.nome,
      case when b.vence_em < v_hoje then 'venceu em ' else 'vence em ' end
        || to_char(b.vence_em, 'DD/MM/YYYY')
    ),
    '/propostas/vencimentos',
    b.id,
    'vencimento:' || b.id || ':' || b.vence_em
  from privado.vencimentos_base() b
  join public.clientes c on c.id = b.cliente_id
  join public.tipos_servico t on t.id = b.tipo_servico_id
  left join public.enderecos e on e.id = b.endereco_id
  where b.ativo
    and c.ativo
    and b.categoria = 'avulsa'
    and b.proposta_id is null
    and b.vence_em is not null
    and b.vence_em - b.antecedencia_dias <= v_hoje
    and b.vence_em >= v_hoje - 60
    and not exists (
      select 1 from public.servicos s
       where s.cliente_id = b.cliente_id
         and s.endereco_id is not distinct from b.endereco_id
         and s.tipo_servico_id = b.tipo_servico_id
         and s.status = 'agendado'
         and s.data_execucao > b.data_ultimo_servico
         and s.data_execucao >= v_hoje - 15
    )
  on conflict (chave_unica) do nothing;
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- 2. Serviços concluídos que ainda não viraram conta a receber.
  insert into public.avisos (papel_destino, tipo, titulo, mensagem, link, servico_id, chave_unica)
  select
    'financeiro',
    'servico_a_faturar',
    'Serviço concluído: lançar conta a receber',
    concat_ws(' · ', t.nome, coalesce(c.nome_fantasia, c.nome),
      'R$ ' || replace(replace(replace(to_char(s.valor, 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.'),
      'feito em ' || to_char(s.data_execucao, 'DD/MM/YYYY')),
    '/servicos/' || s.id,
    s.id,
    'faturar:' || s.id
  from public.servicos s
  join public.clientes c on c.id = s.cliente_id
  join public.tipos_servico t on t.id = s.tipo_servico_id
  where s.status = 'realizado'
    and coalesce(s.valor, 0) > 0
    and not exists (
      select 1 from public.lancamentos l where l.servico_id = s.id and l.status <> 'cancelado'
    )
  on conflict (chave_unica) do nothing;
  get diagnostics v_n = row_count;

  return v_total + v_n;
end
$$;

-- Avisos já abertos que foram para o vendedor errado (ou para o admin por falta
-- de vendedor): passam para o vendedor do vencimento.
update public.avisos a
   set destinatario_id = b.vendedor_id, papel_destino = null
  from privado.vencimentos_base() b
 where a.vencimento_id = b.id
   and a.tipo = 'servico_vencendo'
   and a.resolvido_em is null
   and b.vendedor_id is not null
   and a.destinatario_id is distinct from b.vendedor_id;

-- -----------------------------------------------------------------------------
-- Cliente sem vendedor fica com o vendedor da proposta avulsa.
-- -----------------------------------------------------------------------------

-- O gatilho do cliente só deixa o admin (ou quem atribui vendedor) definir o
-- vendedor; aqui ele também aceita quando vem da proposta (marca app.vendedor_pela_proposta).
create or replace function privado.antes_salvar_cliente()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- Vendedor responsável precisa ser um usuário ativo que não seja da recepção nem do ADM.
  if new.vendedor_responsavel_id is not null
     and (tg_op = 'INSERT' or new.vendedor_responsavel_id is distinct from old.vendedor_responsavel_id)
     and not exists (
       select 1 from public.perfis p
       where p.id = new.vendedor_responsavel_id and p.ativo
         and p.papel not in ('recepcao', 'administrativo')
     ) then
    raise exception 'O vendedor responsável precisa ser um usuário ativo da equipe comercial.'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    -- Troca de vendedor: só o admin. Exceção: definir o primeiro vendedor de um
    -- cliente que ainda não tem (recepção, ADM, financeiro, quem tem a permissão
    -- "atribuir vendedor" e a proposta avulsa de um vendedor).
    if new.vendedor_responsavel_id is distinct from old.vendedor_responsavel_id then
      if not (
        privado.e_admin()
        or (old.vendedor_responsavel_id is null
            and (privado.tem_acesso_gestao()
                 or privado.meu_papel() = 'recepcao'
                 or privado.pode_atribuir_vendedor()
                 or current_setting('app.vendedor_pela_proposta', true) = 'sim'))
      ) then
        raise exception 'Somente o administrador pode trocar o vendedor responsável.'
          using errcode = '42501';
      end if;

      insert into public.transferencias_cliente
        (cliente_id, vendedor_anterior_id, vendedor_novo_id, motivo, feito_por)
      values (
        new.id, old.vendedor_responsavel_id, new.vendedor_responsavel_id,
        nullif(current_setting('app.motivo_transferencia', true), ''), auth.uid()
      );
    end if;

    if new.anonimizado_em is distinct from old.anonimizado_em
       and current_setting('app.anonimizando', true) is distinct from 'sim' then
      raise exception 'Use a função de anonimização.' using errcode = '42501';
    end if;
  end if;

  new.busca_texto := privado.sem_acento(
    concat_ws(' ', new.nome, new.nome_fantasia, new.cpf_cnpj, new.telefone, new.whatsapp,
              array_to_string(new.telefones_extras, ' '))
  );
  return new;
end
$$;

revoke execute on function privado.antes_salvar_cliente() from public, authenticated;

create function privado.cliente_recebe_vendedor_da_proposta()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.tipo = 'avulsa'
     and new.vendedor_id is not null
     and exists (
       select 1 from public.clientes c
        where c.id = new.cliente_id and c.vendedor_responsavel_id is null
     )
     and exists (
       select 1 from public.perfis p
        where p.id = new.vendedor_id and p.ativo
          and p.papel not in ('recepcao', 'administrativo', 'operador')
     ) then
    perform set_config('app.vendedor_pela_proposta', 'sim', true);
    perform set_config('app.motivo_transferencia', 'Proposta avulsa ' || new.numero, true);
    update public.clientes
       set vendedor_responsavel_id = new.vendedor_id
     where id = new.cliente_id and vendedor_responsavel_id is null;
    perform set_config('app.vendedor_pela_proposta', '', true);
    perform set_config('app.motivo_transferencia', '', true);
  end if;
  return null;
end
$$;

revoke execute on function privado.cliente_recebe_vendedor_da_proposta() from public, anon, authenticated;

create trigger cliente_recebe_vendedor after insert or update of vendedor_id, tipo, cliente_id
  on public.propostas
  for each row execute function privado.cliente_recebe_vendedor_da_proposta();

-- Clientes de hoje sem vendedor: o vendedor da primeira proposta avulsa.
do $$
declare
  r record;
begin
  perform set_config('app.vendedor_pela_proposta', 'sim', true);
  for r in
    select distinct on (p.cliente_id) p.cliente_id, p.vendedor_id, p.numero
      from public.propostas p
      join public.clientes c on c.id = p.cliente_id
      join public.perfis pf on pf.id = p.vendedor_id
     where c.vendedor_responsavel_id is null
       and p.tipo = 'avulsa'
       and pf.ativo
       and pf.papel not in ('recepcao', 'administrativo', 'operador')
     order by p.cliente_id, p.criado_em
  loop
    perform set_config('app.motivo_transferencia', 'Proposta avulsa ' || r.numero, true);
    update public.clientes
       set vendedor_responsavel_id = r.vendedor_id
     where id = r.cliente_id and vendedor_responsavel_id is null;
  end loop;
  perform set_config('app.vendedor_pela_proposta', '', true);
  perform set_config('app.motivo_transferencia', '', true);
end
$$;
