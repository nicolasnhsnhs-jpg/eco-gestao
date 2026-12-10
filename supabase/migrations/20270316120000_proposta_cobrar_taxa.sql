-- =============================================================================
-- "Cobrar taxa" no Enviar ao financeiro da proposta (pedido de 10/12/2026).
--
-- Além de "Serviço realizado" e "Faturar antes de realizar", o escritório pode
-- mandar ao financeiro só uma taxa (ex.: deslocamento, quando a equipe foi e não
-- conseguiu fazer o serviço). A nota sai com o valor da taxa, não o da proposta.
-- Depois de faturada a taxa, a proposta pode ser enviada de novo (o serviço em si):
-- a taxa fica registrada na conta a receber e na nota.
-- =============================================================================

alter table public.proposta_financeiro
  add column taxa_tipo      text check (taxa_tipo in ('deslocamento', 'outra')),
  add column taxa_descricao text check (char_length(taxa_descricao) <= 200),
  add column taxa_valor     numeric(12, 2) check (taxa_valor > 0);

alter table public.proposta_financeiro
  drop constraint proposta_financeiro_situacao_check;
alter table public.proposta_financeiro
  add constraint proposta_financeiro_situacao_check
    check (situacao in ('realizado', 'faturar_antes', 'taxa'));
alter table public.proposta_financeiro
  add constraint proposta_financeiro_taxa
    check (situacao <> 'taxa'
           or (taxa_tipo is not null and taxa_valor is not null and data_servico is not null
               and (taxa_tipo <> 'outra' or nullif(btrim(taxa_descricao), '') is not null)));

drop function public.enviar_proposta_financeiro(uuid, text, date, text);

create function public.enviar_proposta_financeiro(
  p_proposta uuid, p_situacao text, p_data date default null, p_observacoes text default null,
  p_taxa_tipo text default null, p_taxa_descricao text default null, p_taxa_valor numeric default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_status public.status_proposta;
  v_atual  public.proposta_financeiro;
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
  if p_situacao not in ('realizado', 'faturar_antes', 'taxa') then
    raise exception 'Escolha: serviço realizado, faturar antes ou cobrar taxa.' using errcode = '23514';
  end if;
  if p_situacao = 'realizado' and p_data is null then
    raise exception 'Informe a data em que o serviço foi realizado.' using errcode = '23514';
  end if;
  if p_situacao = 'taxa' then
    if p_taxa_tipo not in ('deslocamento', 'outra') or p_taxa_tipo is null then
      raise exception 'Escolha o tipo da taxa.' using errcode = '23514';
    end if;
    if p_taxa_tipo = 'outra' and nullif(btrim(p_taxa_descricao), '') is null then
      raise exception 'Escreva qual é a taxa.' using errcode = '23514';
    end if;
    if p_taxa_valor is null or p_taxa_valor <= 0 then
      raise exception 'Informe o valor da taxa.' using errcode = '23514';
    end if;
    if p_data is null then
      raise exception 'Informe a data da visita.' using errcode = '23514';
    end if;
  end if;

  select * into v_atual from public.proposta_financeiro where proposta_id = p_proposta;
  -- Faturada: só a taxa libera um novo envio (o serviço vem depois da taxa).
  if v_atual.faturada_em is not null and v_atual.situacao <> 'taxa' then
    raise exception 'O financeiro já faturou esta proposta.' using errcode = '23505';
  end if;

  insert into public.proposta_financeiro
    (proposta_id, situacao, data_servico, observacoes, enviada_em, enviada_por,
     taxa_tipo, taxa_descricao, taxa_valor)
  values
    (p_proposta, p_situacao, case when p_situacao in ('realizado', 'taxa') then p_data end,
     nullif(btrim(p_observacoes), ''), now(), (select auth.uid()),
     case when p_situacao = 'taxa' then p_taxa_tipo end,
     case when p_situacao = 'taxa' and p_taxa_tipo = 'outra' then btrim(p_taxa_descricao) end,
     case when p_situacao = 'taxa' then p_taxa_valor end)
  on conflict (proposta_id) do update
    set situacao = excluded.situacao, data_servico = excluded.data_servico,
        observacoes = excluded.observacoes, enviada_em = excluded.enviada_em,
        enviada_por = excluded.enviada_por, taxa_tipo = excluded.taxa_tipo,
        taxa_descricao = excluded.taxa_descricao, taxa_valor = excluded.taxa_valor,
        faturada_em = null, valor_faturado = null, lancamento_id = null;
end
$$;

-- A conta a receber da taxa diz que é taxa.
create or replace function public.faturar_proposta(
  p_proposta uuid, p_valor numeric, p_vencimento date, p_numero_nf text default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_prop       public.propostas;
  v_envio      public.proposta_financeiro;
  v_lancamento uuid;
begin
  if not privado.tem_acesso_total() then
    raise exception 'Somente o Financeiro ou o Administrador fatura a proposta.' using errcode = '42501';
  end if;
  select * into v_envio from public.proposta_financeiro where proposta_id = p_proposta;
  select p.* into v_prop from public.propostas p where p.id = v_envio.proposta_id;
  if v_prop.id is null then
    raise exception 'Esta proposta não foi enviada ao financeiro.' using errcode = '23514';
  end if;
  if v_envio.faturada_em is not null then
    raise exception 'Esta proposta já foi faturada.' using errcode = '23505';
  end if;

  insert into public.lancamentos
    (tipo, descricao, cliente_id, categoria_id, competencia, vencimento, valor, numero_nota_fiscal)
  values
    ('entrada',
     case when v_envio.situacao = 'taxa'
          then coalesce('Taxa: ' || v_envio.taxa_descricao, 'Taxa de deslocamento')
               || ' · proposta nº ' || v_prop.numero
          else 'Proposta nº ' || v_prop.numero end,
     v_prop.cliente_id,
     (select id from public.categorias_financeiras where tipo = 'receita' and nome = 'Serviços prestados'),
     p_vencimento, p_vencimento, p_valor, nullif(btrim(p_numero_nf), ''))
  returning id into v_lancamento;

  update public.proposta_financeiro
     set faturada_em = privado.hoje(), valor_faturado = p_valor, lancamento_id = v_lancamento
   where proposta_id = p_proposta;
  return v_lancamento;
end
$$;

revoke execute on function
  public.enviar_proposta_financeiro(uuid, text, date, text, text, text, numeric)
  from public, anon;
grant execute on function
  public.enviar_proposta_financeiro(uuid, text, date, text, text, text, numeric)
  to authenticated;
