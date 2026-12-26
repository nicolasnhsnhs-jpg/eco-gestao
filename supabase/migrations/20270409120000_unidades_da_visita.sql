-- =============================================================================
-- Unidades desta visita (26/12/2026).
--
-- Na limpeza de coifa, reservatório e bebedouro nem sempre todas as unidades do
-- local são limpas na mesma visita (ex.: metade dos reservatórios hoje, o resto
-- semana que vem). O escritório escolhe, ao emitir a O.S, quais entram nesta
-- visita; as outras não vão para a O.S, então o técnico não precisa preencher
-- nem marcar "não realizado" nelas, e o PDF/certificado sai só com as limpas.
--
-- As que ficam de fora são guardadas na própria O.S (pontos_fora_visita) para que
-- a recópia do modelo (atualizar_pontos_os, antes de começar) e os pontos novos
-- em execução não as tragam de volta. A próxima O.S do local nasce com todas.
-- O insert é o de 20270216120000_ultima_limpeza_os_abertas.sql + o filtro novo.
-- =============================================================================

alter table public.ordens_servico
  add column if not exists pontos_fora_visita uuid[] not null default '{}';

comment on column public.ordens_servico.pontos_fora_visita is
  'Unidades do modelo (pontos_controle) que o escritório deixou fora desta visita.';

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
     com_chuva, ultima_troca_lampada, ultima_limpeza, situacao, observacao_fixa,
     incluido_na_execucao)
  select p_os, p.id, p.tipo, p.numero, p.area, p.forma_iscagem, p.tipo_isca, p.modelo_armadilha,
         p.material, p.quantidade, p.quantidade_telas, p.codigo_filtro, p.btu, p.marca,
         p.numero_serie, p.capacidade_litros, p.com_chuva,
         p.ultima_troca_lampada,
         privado.ultima_limpeza_ponto(p.id, p_os),
         case
           when p.tipo <> 'porta_isca' then null
           when p.tipo_isca = 'CO' then 'M'
           else 'MS'
         end,
         p.observacao_fixa,
         p_so_novos
    from public.pontos_controle p
    join public.ordens_servico s on s.id = p_os and s.modelo_id = p.modelo_id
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

-- O escritório escolhe as unidades desta visita: grava as que ficam de fora e
-- recopia os pontos da O.S (só antes de começar; depois o técnico já tem a O.S).
create or replace function public.escolher_unidades_visita(os uuid, fora uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_status public.status_os;
  v_modelo uuid;
begin
  if not privado.pode_gerir_os() then
    raise exception 'Somente o escritório escolhe as unidades da visita.' using errcode = '42501';
  end if;
  select status, modelo_id into v_status, v_modelo from public.ordens_servico where id = os;
  if v_status is null then
    raise exception 'OS não encontrada.' using errcode = 'P0002';
  end if;
  if v_status not in ('rascunho', 'agendada') then
    raise exception 'A execução já começou: as unidades desta visita não mudam mais. O técnico marca "não realizado" no que não for limpo.'
      using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.pontos_controle p
     where p.modelo_id = v_modelo and p.ativo
       and not (p.id = any (coalesce(fora, '{}')))
  ) then
    raise exception 'Escolha pelo menos uma unidade para esta visita.' using errcode = '23514';
  end if;
  update public.ordens_servico
     set pontos_fora_visita = coalesce(fora, '{}')
   where id = os;
  perform privado.copiar_pontos_os(os);
end
$$;

revoke execute on function public.escolher_unidades_visita(uuid, uuid[]) from public, anon;
grant execute on function public.escolher_unidades_visita(uuid, uuid[]) to authenticated;
