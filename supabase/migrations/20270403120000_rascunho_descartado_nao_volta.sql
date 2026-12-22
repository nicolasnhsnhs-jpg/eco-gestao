-- =============================================================================
-- Rascunho de nota descartado não volta (pedido do financeiro, 22/12/2026).
--
-- O gerador roda todo dia e montava de novo o rascunho de todo contrato sem nota no
-- mês, inclusive o que o financeiro tinha acabado de descartar. Agora o descarte fica
-- guardado por contrato e mês: naquele mês o sistema não monta outro (dá para lançar a
-- nota à mão). No mês seguinte o contrato volta a ter rascunho normalmente.
-- =============================================================================

create table privado.rascunhos_descartados (
  contrato_id    uuid not null references public.contratos (id) on delete cascade,
  competencia    date not null,
  descartado_em  timestamptz not null default now(),
  descartado_por uuid,
  primary key (contrato_id, competencia)
);

alter table privado.rascunhos_descartados enable row level security;
revoke all on privado.rascunhos_descartados from public, anon, authenticated;

comment on table privado.rascunhos_descartados is
  'Contrato e mês em que o financeiro descartou o rascunho da nota: o gerador diário não monta outro.';

create function privado.lembrar_rascunho_descartado()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into privado.rascunhos_descartados (contrato_id, competencia, descartado_por)
  values (old.contrato_id, date_trunc('month', old.competencia)::date, auth.uid())
  on conflict (contrato_id, competencia) do nothing;
  return null;
end
$$;

revoke execute on function privado.lembrar_rascunho_descartado() from public, authenticated;

-- Só o descarte feito por uma pessoa no sistema (manutenção direto no banco não conta).
create trigger lembrar_descarte after delete on public.notas_fiscais
  for each row
  when (old.status = 'rascunho' and old.contrato_id is not null and auth.uid() is not null)
  execute function privado.lembrar_rascunho_descartado();

-- O gerador: igual ao de 20270228120000, pulando o que foi descartado.
create or replace function privado.gerar_rascunhos_notas(p_mes date)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_mes   date := date_trunc('month', p_mes)::date;
  v_total int;
begin
  insert into public.notas_fiscais
    (tipo, status, cliente_id, contrato_id, lancamento_id, data_emissao, competencia, vencimento,
     forma_pagamento, descricao, codigo_tributacao, codigo_nbs, valor_servico, iss_retido,
     aliquota_iss, pis_cofins_retidos, aliquota_pis, aliquota_cofins, valor_pis, valor_cofins,
     aliquota_irrf, valor_irrf, aliquota_csll, valor_csll, aliquota_inss, valor_inss, municipio_prestacao, cst_piscofins, tp_ret_piscofins,
     trib_issqn, tp_imunidade, observacoes)
  select
    'contrato', 'rascunho', u.cliente_id, k.id, l.id, v_mes, v_mes, l.vencimento,
    u.forma_pagamento,
    privado.descricao_proximo_mes(u.descricao, u.competencia, v_mes, u.vencimento, l.vencimento),
    u.codigo_tributacao, u.codigo_nbs, l.valor,
    case when r.contrato_id is null then u.iss_retido else r.iss_retido end,
    case when r.contrato_id is null then u.aliquota_iss else r.aliquota_iss end,
    case when r.contrato_id is null then u.pis_cofins_retidos else r.aliquota_csll > 0 end,
    u.aliquota_pis, u.aliquota_cofins,
    -- Base × alíquota (quando há); sem alíquota, na proporção do valor.
    coalesce(round(l.valor * u.aliquota_pis / 100, 2), round(u.valor_pis * l.valor / u.valor_servico, 2)),
    coalesce(round(l.valor * u.aliquota_cofins / 100, 2), round(u.valor_cofins * l.valor / u.valor_servico, 2)),
    case when r.contrato_id is null then u.aliquota_irrf else nullif(r.aliquota_irrf, 0) end,
    case when r.contrato_id is null
         then coalesce(round(l.valor * u.aliquota_irrf / 100, 2), round(u.valor_irrf * l.valor / u.valor_servico, 2))
         else nullif(round(l.valor * r.aliquota_irrf / 100, 2), 0) end,
    case when r.contrato_id is null then u.aliquota_csll else nullif(r.aliquota_csll, 0) end,
    case when r.contrato_id is null
         then coalesce(round(l.valor * u.aliquota_csll / 100, 2), round(u.valor_csll * l.valor / u.valor_servico, 2))
         else nullif(round(l.valor * r.aliquota_csll / 100, 2), 0) end,
    case when r.contrato_id is null then u.aliquota_inss else nullif(r.aliquota_inss, 0) end,
    case when r.contrato_id is null
         then coalesce(round(l.valor * u.aliquota_inss / 100, 2), round(u.valor_inss * l.valor / u.valor_servico, 2))
         else nullif(round(l.valor * r.aliquota_inss / 100, 2), 0) end,
    u.municipio_prestacao, u.cst_piscofins,
    -- Regra: 8 = só a CSLL retida; 2 = PIS/COFINS não retidos.
    case when r.contrato_id is null then u.tp_ret_piscofins
         when r.aliquota_csll > 0 then 8 else 2 end,
    u.trib_issqn, u.tp_imunidade,
    'Montada pelo sistema a partir da NF ' || coalesce(u.numero, '(sem número)') || '.'
    || case when r.contrato_id is null then ''
            else ' Retenções pela regra do contrato desde ' || to_char(r.desde, 'MM/YYYY') || '.' end
  from public.contratos k
  join public.lancamentos l
    on l.contrato_id = k.id and l.competencia = v_mes and l.status <> 'cancelado'
  join lateral (
    select n.* from public.notas_fiscais n
     where n.contrato_id = k.id and n.status = 'emitida' and n.competencia < v_mes
     order by n.competencia desc, n.data_emissao desc
     limit 1
  ) u on true
  left join public.retencoes_contrato r
    on r.contrato_id = k.id and r.desde <= v_mes and u.competencia < r.desde
  where k.status = 'ativo'
    and not exists (
      select 1 from public.notas_fiscais n
       where n.contrato_id = k.id and n.competencia = v_mes and n.status <> 'cancelada'
    )
    -- O financeiro descartou o rascunho deste mês: não monta de novo.
    and not exists (
      select 1 from privado.rascunhos_descartados d
       where d.contrato_id = k.id and d.competencia = v_mes
    );

  get diagnostics v_total = row_count;

  if v_total > 0 then
    insert into public.avisos (papel_destino, tipo, titulo, mensagem, link, chave_unica)
    select 'financeiro', 'notas_para_emitir',
           'Notas de contrato de ' || to_char(v_mes, 'MM/YYYY') || ' para conferir',
           count(*) || ' nota(s) prontas em rascunho. Confira e emita.',
           '/financeiro/notas?status=rascunho&mes=' || to_char(v_mes, 'YYYY-MM'),
           'rascunhos:' || to_char(v_mes, 'YYYY-MM')
      from public.notas_fiscais
     where status = 'rascunho' and competencia = v_mes
    on conflict (chave_unica) do nothing;
  end if;
  return v_total;
end
$$;
