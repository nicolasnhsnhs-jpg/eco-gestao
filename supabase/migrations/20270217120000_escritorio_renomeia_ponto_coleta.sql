-- =============================================================================
-- Análise de água: o escritório renomeia o ponto de coleta, mesmo com a OS concluída
-- (pedido de 01/12/2026, OS-2026-0366 Toniolo: "Torneira cozinha 1" e "2").
--
-- coleta_renomear_ponto só aceitava OS agendada ou em execução (é a função do
-- técnico) e dizia "os pontos agora são revisados pelo escritório" — mas o escritório
-- não tinha onde renomear. Agora quem gere OS renomeia em qualquer status: muda na
-- O.S salva (próximas coletas) e na OS aberta na tela (certificado/relatório dela).
-- O técnico continua só com OS aberta e dele.
-- =============================================================================

create or replace function public.coleta_renomear_ponto(os uuid, ponto uuid, area text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_modelo uuid;
  v_nome   text := privado.nome_do_ponto_coleta(area);
  v_os     public.ordens_servico%rowtype;
  v_form   public.formulario_os;
begin
  if privado.pode_gerir_os() then
    select * into v_os from public.ordens_servico where id = os;
    if not found then
      raise exception 'OS não encontrada.' using errcode = 'P0002';
    end if;
    select formulario_os into v_form from public.tipos_servico where id = v_os.tipo_servico_id;
    if v_form is distinct from 'agua' then
      raise exception 'Esta OS não é de análise de água.' using errcode = '42501';
    end if;
    v_modelo := v_os.modelo_id;
  else
    v_modelo := privado.modelo_da_coleta(os);
  end if;

  if not exists (
    select 1 from public.pontos_controle
     where id = ponto and modelo_id = v_modelo and tipo = 'ponto_coleta'
  ) and not exists (
    select 1 from public.os_pontos where os_id = os and ponto_id = ponto and tipo = 'ponto_coleta'
  ) then
    raise exception 'Este ponto não é desta OS.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.os_pontos p
     where p.os_id = os and p.tipo = 'ponto_coleta' and p.ponto_id <> ponto
       and lower(btrim(p.area)) = lower(v_nome)
  ) then
    raise exception 'Já tem um ponto com esse nome nesta coleta.' using errcode = '23505';
  end if;
  update public.pontos_controle set area = v_nome where id = ponto;
  update public.os_pontos set area = v_nome where os_id = os and ponto_id = ponto;
end
$$;
