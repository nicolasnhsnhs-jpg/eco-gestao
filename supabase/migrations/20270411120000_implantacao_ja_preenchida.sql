-- =============================================================================
-- OS de implantação mais rápida (pedido de 28/12/2026).
--
-- O ponto que o técnico acabou de instalar entra na OS já respondido, em vez de
-- começar como numa visita de rotina:
--   - porta-isca: IN (isca nova), que é o que o relatório mensal lê como implantação
--     (a placa de cola continua M: ela não tem o código "nova");
--   - armadilha luminosa: funcionando, lâmpada não trocada, higiene satisfatória
--     (as capturas já começam em 0);
--   - feromônio e moscas: higiene satisfatória e, no feromônio, quantidade 0.
-- O refil entra M (mantido), e não T: refil trocado conta como captura de insetos
-- no PDF e no relatório, e aqui não houve.
--
-- Só vale para o ponto novo: o que já passou por outra OS concluída entra como
-- sempre, porque naquele o técnico está fazendo inspeção.
-- =============================================================================

create or replace function privado.inserir_pontos_os(p_os uuid, p_so_novos boolean)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  insert into public.os_pontos
    (os_id, ponto_id, tipo, numero, area, forma_iscagem, tipo_isca, modelo_armadilha,
     material, quantidade, quantidade_telas, codigo_filtro, btu, marca, numero_serie, capacidade_litros,
     com_chuva, ultima_troca_lampada, ultima_limpeza, situacao, situacao_armadilha, refil,
     lampadas_trocadas, higiene, capturas, observacao_fixa, incluido_na_execucao)
  select p_os, p.id, p.tipo, p.numero, p.area, p.forma_iscagem, p.tipo_isca, p.modelo_armadilha,
         p.material, p.quantidade, p.quantidade_telas, p.codigo_filtro, p.btu, p.marca,
         p.numero_serie, p.capacidade_litros, p.com_chuva,
         p.ultima_troca_lampada,
         privado.ultima_limpeza_ponto(p.id, p_os),
         case
           when p.tipo <> 'porta_isca' then null
           when p.tipo_isca = 'CO' then 'M'
           when n.novo then 'IN'
           else 'MS'
         end,
         case when n.novo and p.tipo = 'armadilha_luminosa' then 'F' end,
         case when n.novo and p.tipo in ('armadilha_luminosa', 'feromonio', 'armadilha_moscas') then 'M' end,
         case when n.novo and p.tipo = 'armadilha_luminosa' then false end,
         case when n.novo and p.tipo in ('armadilha_luminosa', 'feromonio', 'armadilha_moscas') then 'S' end,
         case when n.novo and p.tipo = 'feromonio' then '{"qtd": 0}'::jsonb else '{}'::jsonb end,
         p.observacao_fixa,
         p_so_novos
    from public.pontos_controle p
    join public.ordens_servico s on s.id = p_os and s.modelo_id = p.modelo_id
   cross join lateral (
     select s.implantacao and not exists (
       select 1
         from public.os_pontos ant
         join public.ordens_servico o on o.id = ant.os_id
        where ant.ponto_id = p.id and ant.os_id <> p_os
          and o.status in ('concluida', 'conferida')
     ) as novo
   ) n
   where p.ativo
     and not (p.id = any (s.pontos_fora_visita))
     and (not p_so_novos or not exists (
       select 1 from public.os_pontos o where o.os_id = p_os and o.ponto_id = p.id
     ))
  -- Mesmo tipo, área e número de um ponto que já está na OS: fica o que já está.
  on conflict do nothing;
  get diagnostics v_total = row_count;
  return v_total;
end
$$;

revoke execute on function privado.inserir_pontos_os(uuid, boolean) from public;

-- A OS é gerada e só depois marcada como implantação: os pontos que o escritório já
-- tinha cadastrado são copiados de novo (só antes de começar).
create or replace function privado.implantacao_mudou()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.status in ('rascunho', 'agendada') then
    perform privado.copiar_pontos_os(new.id);
  end if;
  return null;
end
$$;

revoke execute on function privado.implantacao_mudou() from public;

create trigger implantacao_mudou
  after update of implantacao on public.ordens_servico
  for each row
  when (old.implantacao is distinct from new.implantacao)
  execute function privado.implantacao_mudou();

-- As implantações agendadas que ainda não começaram já ganham o preenchimento.
select privado.copiar_pontos_os(id)
  from public.ordens_servico
 where implantacao and status in ('rascunho', 'agendada');
