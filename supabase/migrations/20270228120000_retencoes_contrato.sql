-- =============================================================================
-- Retenções do contrato a partir de um mês (pedido de 03/12/2026: reforma tributária).
--
-- A partir da competência de janeiro/2027 PIS e COFINS deixam de ser retidos: quem
-- retinha 4,65% passa a reter só a CSLL de 1%; o IR de 1% fica só acima de R$ 1.000
-- (condomínio não); INSS e ISS continuam. CBS e IBS não são retidos.
-- Como alguns clientes têm exceções, a regra de cada contrato veio da planilha
-- "CONTROLE DE CONTRATOS" do financeiro (aba JAN27), carregada à parte em cada unidade.
--
-- O rascunho do mês copia a nota anterior; quando o contrato tem regra aqui e a nota
-- anterior é de antes do "desde", as retenções saem da regra. Depois disso a nota
-- de janeiro já está certa e os meses seguintes voltam a copiar dela (o que o
-- financeiro corrigir na nota continua valendo).
-- =============================================================================

create table public.retencoes_contrato (
  contrato_id     uuid primary key references public.contratos (id) on delete cascade,
  -- Competência a partir da qual vale (sempre o dia 1).
  desde           date not null check (extract(day from desde) = 1),
  iss_retido      boolean not null default false,
  aliquota_iss    numeric(5, 2) check (aliquota_iss between 0 and 100),
  aliquota_csll   numeric(5, 2) not null default 0 check (aliquota_csll between 0 and 100),
  aliquota_irrf   numeric(5, 2) not null default 0 check (aliquota_irrf between 0 and 100),
  aliquota_inss   numeric(5, 2) not null default 0 check (aliquota_inss between 0 and 100),
  observacao      text not null default '' check (char_length(observacao) <= 500),
  criado_em       timestamptz not null default now(),
  criado_por      uuid references public.perfis (id),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid references public.perfis (id)
);

comment on table public.retencoes_contrato is
  'Retenções da nota do contrato a partir de um mês (reforma tributária 2027); o rascunho usa no lugar das da nota anterior.';

create trigger carimbar before insert or update on public.retencoes_contrato
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.retencoes_contrato
  for each row execute function privado.registrar_auditoria();

alter table public.retencoes_contrato enable row level security;

create policy "financeiro vê retenções do contrato" on public.retencoes_contrato for select to authenticated
  using ((select privado.tem_acesso_total()));
create policy "financeiro cadastra retenções do contrato" on public.retencoes_contrato for insert to authenticated
  with check ((select privado.tem_acesso_total()));
create policy "financeiro altera retenções do contrato" on public.retencoes_contrato for update to authenticated
  using ((select privado.tem_acesso_total()))
  with check ((select privado.tem_acesso_total()));
create policy "financeiro apaga retenções do contrato" on public.retencoes_contrato for delete to authenticated
  using ((select privado.tem_acesso_total()));

revoke all on public.retencoes_contrato from anon;
grant select, insert, update, delete on public.retencoes_contrato to authenticated;

-- O rascunho do mês: igual ao de antes, mas com as retenções da regra do contrato
-- quando a nota copiada é de antes do "desde".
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

-- Para rascunhos que já existiam quando a regra foi carregada: refaz as retenções
-- dos rascunhos do mês pela regra do contrato. Uso manual (não roda sozinho, para
-- não desfazer o que o financeiro corrigiu no rascunho).
create function privado.aplicar_retencoes_rascunhos(p_mes date)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_mes   date := date_trunc('month', p_mes)::date;
  v_total int;
begin
  update public.notas_fiscais n
     set iss_retido = r.iss_retido,
         aliquota_iss = r.aliquota_iss,
         pis_cofins_retidos = r.aliquota_csll > 0,
         tp_ret_piscofins = case when r.aliquota_csll > 0 then 8 else 2 end,
         aliquota_irrf = nullif(r.aliquota_irrf, 0),
         valor_irrf = nullif(round(n.valor_servico * r.aliquota_irrf / 100, 2), 0),
         aliquota_csll = nullif(r.aliquota_csll, 0),
         valor_csll = nullif(round(n.valor_servico * r.aliquota_csll / 100, 2), 0),
         aliquota_inss = nullif(r.aliquota_inss, 0),
         valor_inss = nullif(round(n.valor_servico * r.aliquota_inss / 100, 2), 0)
    from public.retencoes_contrato r
   where r.contrato_id = n.contrato_id
     and n.status = 'rascunho'
     and n.competencia = v_mes
     and r.desde <= v_mes;
  get diagnostics v_total = row_count;
  return v_total;
end
$$;

revoke execute on function privado.aplicar_retencoes_rascunhos(date) from public, authenticated;
