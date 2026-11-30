-- =============================================================================
-- Vencimentos dos serviços AVULSOS para o vendedor (aba Propostas > Vencimentos).
--
-- Cada O.S concluída já registra o serviço e atualiza "vencimentos_servico"
-- (cliente + unidade + tipo de serviço, com a próxima data pela periodicidade).
-- Agora:
--   - a data que vale é a validade do certificado avulso daquele serviço, quando
--     foi emitido (senão, a data do serviço + a periodicidade do tipo);
--   - só os serviços avulsos interessam ao vendedor: os de contrato quem renova
--     é o ADM (já tem o aviso do certificado de contrato);
--   - o vendedor liga a proposta de renovação ao vencimento ("Fazer proposta"),
--     ou marca "Não renovar" com o motivo; os dois tiram o aviso;
--   - o aviso vai 30 dias antes (antecedência do tipo de serviço) para o
--     vendedor do cliente e leva para a aba Vencimentos.
-- =============================================================================

alter table public.vencimentos_servico
  add column proposta_id      uuid references public.propostas (id) on delete set null,
  add column motivo_inativo   text check (char_length(motivo_inativo) <= 300),
  add column inativado_em     timestamptz,
  add column inativado_por    uuid references public.perfis (id);

-- Serviço novo realizado no local: começa um ciclo novo (sem proposta, ativo).
create function privado.vencimento_novo_ciclo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.data_ultimo_servico is distinct from old.data_ultimo_servico then
    new.proposta_id := null;
    new.motivo_inativo := null;
    new.inativado_em := null;
    new.inativado_por := null;
  end if;
  return new;
end
$$;

create trigger novo_ciclo before update on public.vencimentos_servico
  for each row execute function privado.vencimento_novo_ciclo();

-- -----------------------------------------------------------------------------
-- Base: vencimentos com a categoria (contrato/avulsa) e a data que vale.
-- -----------------------------------------------------------------------------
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
  proposta_id         uuid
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
      pr.tipo,
      case when exists (
        select 1 from public.contratos ct where ct.cliente_id = v.cliente_id and ct.status = 'ativo'
      ) then 'contrato' else 'avulsa' end
    ) as categoria,
    ce.id, ce.numero, o.id, o.numero,
    v.ativo, v.motivo_inativo, v.proposta_id
  from public.vencimentos_servico v
  left join public.servicos s on s.id = v.ultimo_servico_id
  left join public.propostas pr on pr.id = s.proposta_id
  left join lateral (
    select os.id, os.numero, os.modelo_id
      from public.ordens_servico os
     where os.servico_id = v.ultimo_servico_id
     order by os.concluida_em desc nulls last
     limit 1
  ) o on true
  left join public.os_modelos m on m.id = o.modelo_id
  left join lateral (
    select c.id, c.numero, c.validade
      from public.certificados c
     where c.cancelado_em is null
       and c.validade is not null
       and c.tipo_validade = 'avulso'
       and (c.servico_id = v.ultimo_servico_id or (o.id is not null and c.os_id = o.id))
     order by c.validade desc
     limit 1
  ) ce on true
  where v.data_ultimo_servico is not null
$$;

revoke execute on function privado.vencimentos_base() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Lista da aba: o vendedor vê os clientes da carteira dele; a gestão vê todos.
-- -----------------------------------------------------------------------------
create function public.vencimentos_avulsos()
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
    c.vendedor_responsavel_id, pf.nome,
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
  left join public.perfis pf on pf.id = c.vendedor_responsavel_id
  left join public.propostas p on p.id = b.proposta_id
  where b.categoria = 'avulsa'
    and c.ativo
    and b.vence_em is not null
    -- Vencidos há mais de um ano já não são renovação.
    and b.vence_em >= privado.hoje() - 365
    and (
      privado.tem_acesso_gestao()
      or (privado.meu_papel() = 'vendedor' and c.vendedor_responsavel_id = (select auth.uid()))
    )
  order by b.vence_em, 3
$$;

revoke execute on function public.vencimentos_avulsos() from public, anon;
grant execute on function public.vencimentos_avulsos() to authenticated;

-- Quem pode mexer no vencimento: a gestão ou o vendedor do cliente.
create function privado.pode_mexer_vencimento(p_vencimento uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.vencimentos_servico v
      join public.clientes c on c.id = v.cliente_id
     where v.id = p_vencimento
       and (privado.tem_acesso_gestao()
            or (privado.meu_papel() = 'vendedor'
                and c.vendedor_responsavel_id = (select auth.uid())))
  )
$$;

revoke execute on function privado.pode_mexer_vencimento(uuid) from public, anon, authenticated;

-- Proposta de renovação feita a partir do vencimento (ou desligar: proposta null).
create function public.vencimento_ligar_proposta(p_vencimento uuid, p_proposta uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.pode_mexer_vencimento(p_vencimento) then
    raise exception 'Você não pode mexer neste vencimento.' using errcode = '42501';
  end if;
  if p_proposta is not null and not exists (
    select 1 from public.propostas p
      join public.vencimentos_servico v on v.cliente_id = p.cliente_id
     where p.id = p_proposta and v.id = p_vencimento
  ) then
    raise exception 'A proposta precisa ser do mesmo cliente do vencimento.';
  end if;
  update public.vencimentos_servico set proposta_id = p_proposta where id = p_vencimento;
  if p_proposta is not null then
    update public.avisos set resolvido_em = now()
     where vencimento_id = p_vencimento and resolvido_em is null;
  end if;
end
$$;

revoke execute on function public.vencimento_ligar_proposta(uuid, uuid) from public, anon;
grant execute on function public.vencimento_ligar_proposta(uuid, uuid) to authenticated;

-- "Não renovar" (com motivo) ou desfazer (p_nao_renovar = false).
create function public.vencimento_nao_renovar(p_vencimento uuid, p_nao_renovar boolean, p_motivo text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.pode_mexer_vencimento(p_vencimento) then
    raise exception 'Você não pode mexer neste vencimento.' using errcode = '42501';
  end if;
  if p_nao_renovar then
    if char_length(trim(coalesce(p_motivo, ''))) < 3 then
      raise exception 'Escreva o motivo (ex.: cliente não quer mais, fechou, trocou de empresa).';
    end if;
    update public.vencimentos_servico
       set ativo = false, motivo_inativo = trim(p_motivo),
           inativado_em = now(), inativado_por = auth.uid()
     where id = p_vencimento;
  else
    update public.vencimentos_servico
       set ativo = true, motivo_inativo = null, inativado_em = null, inativado_por = null
     where id = p_vencimento;
  end if;
end
$$;

revoke execute on function public.vencimento_nao_renovar(uuid, boolean, text) from public, anon;
grant execute on function public.vencimento_nao_renovar(uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Avisos: só avulsos, pela data que vale, sem proposta ligada, para a aba nova.
-- (A parte 2, serviços a faturar, fica igual.)
-- -----------------------------------------------------------------------------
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
    c.vendedor_responsavel_id,
    case when c.vendedor_responsavel_id is null then 'admin'::public.papel end,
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
    -- Já tem o próximo serviço agendado? Então não precisa avisar. (Um agendado
    -- que passou há mais de 15 dias e nunca foi feito não segura mais o aviso.)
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

-- Avisos de vencimento abertos de serviços de contrato: quem renova é o ADM.
update public.avisos a set resolvido_em = now()
  from privado.vencimentos_base() b
 where a.vencimento_id = b.id
   and a.tipo = 'servico_vencendo'
   and a.resolvido_em is null
   and b.categoria <> 'avulsa';
