-- =============================================================================
-- Coifa (pedido de 30/12/2026):
--   1. respondeu "Sim" para telas, tem que dizer quantas: as telas retiradas para
--      higienização na empresa e as telas de cada coifa entram nas pendências da OS
--      (antes o PDF saía "Sim, ? para higienização na empresa");
--   2. os_corrigir_ponto também corrige o material e as telas da coifa, para o botão
--      "Editar" do escritório valer na OS já começada ou concluída.
--
-- A regra 1 também está em src/features/os/offline/pendencias.ts.
-- =============================================================================

do $$
declare
  v_def  text;
  v_onde text;
begin
  v_def := pg_get_functiondef('privado.pendencias_os(uuid)'::regprocedure);
  v_onde := '      falta := array_append(falta, ''sujidade de: '' || v_faltando);' || E'\n' || '    end if;';
  if position(v_onde in v_def) = 0 then
    raise exception 'Pendência da sujidade não encontrada em privado.pendencias_os';
  end if;
  execute replace(v_def, v_onde, v_onde || E'\n' ||
    '    -- Telas: "Sim" sem o número fica nulo ("Não" grava 0).' || E'\n' ||
    '    select string_agg(area, '', '' order by numero) into v_faltando' || E'\n' ||
    '      from public.os_pontos where os_id = p_os and tipo = ''coifa''' || E'\n' ||
    '       and quantidade_telas is null and nao_realizado is null;' || E'\n' ||
    '    if v_faltando is not null then' || E'\n' ||
    '      falta := array_append(falta, ''quantidade de telas de: '' || v_faltando);' || E'\n' ||
    '    end if;' || E'\n' ||
    '    if (e.checklist -> ''telas_retiradas'' ->> ''sim'') = ''true''' || E'\n' ||
    '       and coalesce(e.checklist -> ''telas_retiradas'' ->> ''quantidade'', '''') !~ ''^0*[1-9][0-9]*$'' then' || E'\n' ||
    '      falta := array_append(falta, ''quantidade de telas retiradas'');' || E'\n' ||
    '    end if;');
end
$$;

drop function public.os_corrigir_ponto(uuid, uuid, text, integer, integer, text);

-- Igual à de 20270209140000_reservatorio_material.sql, com o material e as telas da coifa.
create function public.os_corrigir_ponto(
  os                uuid,
  ponto             uuid,
  area              text,
  quantidade        integer,
  capacidade_litros integer,
  material          text default null,
  quantidade_telas  integer default null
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
  if quantidade_telas is not null and quantidade_telas < 0 then
    raise exception 'Quantidade de telas inválida.' using errcode = '23514';
  end if;

  update public.os_pontos p
     set area = btrim(os_corrigir_ponto.area),
         quantidade = coalesce(os_corrigir_ponto.quantidade, p.quantidade),
         capacidade_litros = os_corrigir_ponto.capacidade_litros,
         material = case p.tipo
                      when 'reservatorio' then os_corrigir_ponto.material
                      -- Coifa da entrega de telas não tem material: fica como está.
                      when 'coifa' then coalesce(os_corrigir_ponto.material, p.material)
                      else p.material
                    end,
         quantidade_telas = case when p.tipo = 'coifa'
                                 then coalesce(os_corrigir_ponto.quantidade_telas, p.quantidade_telas)
                                 else p.quantidade_telas end
   where p.os_id = os_corrigir_ponto.os and p.ponto_id = os_corrigir_ponto.ponto;
end
$$;

revoke execute on function public.os_corrigir_ponto(uuid, uuid, text, integer, integer, text, integer)
  from public, anon;
grant execute on function public.os_corrigir_ponto(uuid, uuid, text, integer, integer, text, integer)
  to authenticated;
