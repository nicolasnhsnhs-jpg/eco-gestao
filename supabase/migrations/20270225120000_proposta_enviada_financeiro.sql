-- =============================================================================
-- Proposta enviada ao financeiro (pedido de 03/12/2026).
--
-- Às vezes o serviço de uma proposta foi feito numa OS que saiu de outra proposta
-- (o ADM emitiu uma OS só para todos os serviços do cliente). As outras propostas
-- ficavam sem OS e não chegavam ao financeiro. Agora o escritório envia a proposta
-- direto: "Serviço realizado" (com a data) ou "Faturar antes de realizar".
-- Ela entra em Financeiro > A faturar junto com as OS e sai ao emitir a nota
-- (faturar_proposta) ou ao marcar como já faturada.
-- A comissão continua pelo mês do agendamento: o faturamento não mexe nela.
-- =============================================================================

create table public.proposta_financeiro (
  proposta_id    uuid primary key references public.propostas (id) on delete cascade,
  situacao       text not null check (situacao in ('realizado', 'faturar_antes')),
  data_servico   date,
  observacoes    text check (char_length(observacoes) <= 2000),
  enviada_em     timestamptz not null default now(),
  enviada_por    uuid references public.perfis (id),
  faturada_em    date,
  valor_faturado numeric(12, 2) check (valor_faturado >= 0),
  lancamento_id  uuid references public.lancamentos (id) on delete set null,
  constraint proposta_financeiro_data_realizado
    check (situacao <> 'realizado' or data_servico is not null)
);

comment on table public.proposta_financeiro is
  'Proposta enviada direto ao financeiro (sem OS própria): serviço realizado ou faturar antes.';

create index proposta_financeiro_a_faturar_idx on public.proposta_financeiro (enviada_em)
  where faturada_em is null;

alter table public.proposta_financeiro enable row level security;

-- Quem vê a proposta vê se ela foi ao financeiro. Gravar, só pelas funções abaixo.
create policy "ver envio ao financeiro" on public.proposta_financeiro for select to authenticated
  using (privado.pode_ver_proposta(proposta_id));

revoke all on public.proposta_financeiro from anon, authenticated;
grant select on public.proposta_financeiro to authenticated;
grant all on public.proposta_financeiro to service_role;

-- Enviar (ou corrigir o envio): o escritório, com a proposta aprovada.
create function public.enviar_proposta_financeiro(
  p_proposta uuid, p_situacao text, p_data date default null, p_observacoes text default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_status public.status_proposta;
begin
  if not privado.pode_gerir_os() then
    raise exception 'Somente o escritório envia a proposta ao financeiro.' using errcode = '42501';
  end if;
  select status into v_status from public.propostas where id = p_proposta;
  if v_status is null then
    raise exception 'Proposta não encontrada.' using errcode = '23514';
  end if;
  if v_status <> 'aprovada' then
    raise exception 'Só dá para enviar ao financeiro uma proposta aprovada.' using errcode = '23514';
  end if;
  if p_situacao not in ('realizado', 'faturar_antes') then
    raise exception 'Escolha se o serviço foi realizado ou se é para faturar antes.' using errcode = '23514';
  end if;
  if p_situacao = 'realizado' and p_data is null then
    raise exception 'Informe a data em que o serviço foi realizado.' using errcode = '23514';
  end if;
  if exists (select 1 from public.proposta_financeiro
              where proposta_id = p_proposta and faturada_em is not null) then
    raise exception 'O financeiro já faturou esta proposta.' using errcode = '23505';
  end if;

  insert into public.proposta_financeiro
    (proposta_id, situacao, data_servico, observacoes, enviada_em, enviada_por)
  values
    (p_proposta, p_situacao, case when p_situacao = 'realizado' then p_data end,
     nullif(btrim(p_observacoes), ''), now(), (select auth.uid()))
  on conflict (proposta_id) do update
    set situacao = excluded.situacao, data_servico = excluded.data_servico,
        observacoes = excluded.observacoes, enviada_em = excluded.enviada_em,
        enviada_por = excluded.enviada_por;
end
$$;

-- Enviou por engano: tira do financeiro enquanto não foi faturada.
create function public.retirar_proposta_financeiro(p_proposta uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.pode_gerir_os() then
    raise exception 'Somente o escritório tira a proposta do financeiro.' using errcode = '42501';
  end if;
  if exists (select 1 from public.proposta_financeiro
              where proposta_id = p_proposta and faturada_em is not null) then
    raise exception 'O financeiro já faturou esta proposta.' using errcode = '23505';
  end if;
  delete from public.proposta_financeiro where proposta_id = p_proposta;
end
$$;

-- Nota emitida pela proposta: cria a conta a receber, como o faturar_os.
create function public.faturar_proposta(
  p_proposta uuid, p_valor numeric, p_vencimento date, p_numero_nf text default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_prop       public.propostas;
  v_lancamento uuid;
begin
  if not privado.tem_acesso_total() then
    raise exception 'Somente o Financeiro ou o Administrador fatura a proposta.' using errcode = '42501';
  end if;
  select p.* into v_prop
    from public.propostas p
    join public.proposta_financeiro f on f.proposta_id = p.id
   where p.id = p_proposta;
  if v_prop.id is null then
    raise exception 'Esta proposta não foi enviada ao financeiro.' using errcode = '23514';
  end if;
  if exists (select 1 from public.proposta_financeiro
              where proposta_id = p_proposta and faturada_em is not null) then
    raise exception 'Esta proposta já foi faturada.' using errcode = '23505';
  end if;

  insert into public.lancamentos
    (tipo, descricao, cliente_id, categoria_id, competencia, vencimento, valor, numero_nota_fiscal)
  values
    ('entrada', 'Proposta nº ' || v_prop.numero, v_prop.cliente_id,
     (select id from public.categorias_financeiras where tipo = 'receita' and nome = 'Serviços prestados'),
     p_vencimento, p_vencimento, p_valor, nullif(btrim(p_numero_nf), ''))
  returning id into v_lancamento;

  update public.proposta_financeiro
     set faturada_em = privado.hoje(), valor_faturado = p_valor, lancamento_id = v_lancamento
   where proposta_id = p_proposta;
  return v_lancamento;
end
$$;

-- Tira da lista "A faturar" sem criar lançamento (ex.: entrou em outra nota).
create function public.marcar_proposta_faturada(p_proposta uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.tem_acesso_total() then
    raise exception 'Somente o Financeiro ou o Administrador marca como faturada.' using errcode = '42501';
  end if;
  update public.proposta_financeiro
     set faturada_em = privado.hoje()
   where proposta_id = p_proposta and faturada_em is null;
end
$$;

revoke execute on function
  public.enviar_proposta_financeiro(uuid, text, date, text),
  public.retirar_proposta_financeiro(uuid),
  public.faturar_proposta(uuid, numeric, date, text),
  public.marcar_proposta_faturada(uuid)
  from public, anon;
grant execute on function
  public.enviar_proposta_financeiro(uuid, text, date, text),
  public.retirar_proposta_financeiro(uuid),
  public.faturar_proposta(uuid, numeric, date, text),
  public.marcar_proposta_faturada(uuid)
  to authenticated;
