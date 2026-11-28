-- =============================================================================
-- Material do reservatório (pedido de 28/11/2026): fibra, concreto, polietileno…
--
-- Usa a mesma coluna pontos_controle.material da coifa (galvanizado, inox,
-- alumínio), que já é copiada para os_pontos a cada OS. Opcional no reservatório.
-- os_corrigir_ponto ganha o material, para corrigir também a OS já começada.
-- =============================================================================

alter table public.pontos_controle drop constraint pontos_controle_material_check;
alter table public.pontos_controle add constraint pontos_controle_material_check check (
  material in (
    -- coifa
    'galvanizado', 'inox', 'aluminio',
    -- reservatório
    'fibra', 'concreto', 'polietileno', 'metalico', 'alvenaria', 'fibrocimento', 'outro'
  )
);

alter table public.pontos_controle drop constraint campos_do_tipo;
alter table public.pontos_controle add constraint campos_do_tipo check (
  (tipo = 'porta_isca' and forma_iscagem is not null and tipo_isca is not null
     and modelo_armadilha is null and material is null)
  or (tipo = 'armadilha_luminosa' and modelo_armadilha is not null
     and forma_iscagem is null and tipo_isca is null and material is null)
  or (tipo = 'coifa'
     and forma_iscagem is null and tipo_isca is null and modelo_armadilha is null
     and (material is null or material in ('galvanizado', 'inox', 'aluminio')))
  or (tipo = 'reservatorio'
     and forma_iscagem is null and tipo_isca is null and modelo_armadilha is null
     and (material is null or material in ('fibra', 'concreto', 'polietileno', 'metalico',
                                           'alvenaria', 'fibrocimento', 'outro')))
  or (tipo in ('bebedouro', 'bebedouro_garrafao', 'ponto_coleta', 'ar_condicionado',
               'feromonio', 'armadilha_moscas')
     and forma_iscagem is null and tipo_isca is null and modelo_armadilha is null
     and material is null)
);

drop function public.os_corrigir_ponto(uuid, uuid, text, integer, integer);

-- Igual à de 20270203120000_os_corrigir_ponto.sql, com o material (reservatório).
create function public.os_corrigir_ponto(
  os                uuid,
  ponto             uuid,
  area              text,
  quantidade        integer,
  capacidade_litros integer,
  material          text default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_status public.status_os;
begin
  if not privado.pode_gerir_os() then
    raise exception 'Só o escritório corrige o cadastro da OS.' using errcode = '42501';
  end if;
  select s.status into v_status from public.ordens_servico s where s.id = os;
  if not found then
    raise exception 'OS não encontrada.' using errcode = 'P0002';
  end if;
  if v_status = 'cancelada' then
    raise exception 'OS cancelada não é corrigida.' using errcode = '23514';
  end if;
  if nullif(btrim(area), '') is null then
    raise exception 'Informe a localização.' using errcode = '23514';
  end if;
  if quantidade is not null and quantidade < 1 then
    raise exception 'Quantidade inválida.' using errcode = '23514';
  end if;
  if capacidade_litros is not null and capacidade_litros < 1 then
    raise exception 'Capacidade inválida.' using errcode = '23514';
  end if;

  update public.os_pontos p
     set area = btrim(os_corrigir_ponto.area),
         quantidade = coalesce(os_corrigir_ponto.quantidade, p.quantidade),
         capacidade_litros = os_corrigir_ponto.capacidade_litros,
         material = case when p.tipo = 'reservatorio' then os_corrigir_ponto.material
                         else p.material end
   where p.os_id = os_corrigir_ponto.os and p.ponto_id = os_corrigir_ponto.ponto;
end
$$;

revoke execute on function public.os_corrigir_ponto(uuid, uuid, text, integer, integer, text)
  from public, anon;
grant execute on function public.os_corrigir_ponto(uuid, uuid, text, integer, integer, text)
  to authenticated;
