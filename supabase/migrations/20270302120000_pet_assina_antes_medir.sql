-- =============================================================================
-- PET: assinatura antes das medições (pedido de 03/12/2026).
--
-- No local: os técnicos preenchem a PET, assinam (assinatura pré-medições) e só
-- depois sobem no reservatório para medir os gases. Por isso:
--   * assinar não exige mais a medição (só o preenchimento, como já era);
--   * a PET não se conclui sozinha quando todos assinam: fica aberta para as
--     medições e o técnico encerra no fim (public.encerrar_permissao), com a
--     medição inicial lançada e todos assinados;
--   * depois de encerrada, as medições não mudam mais.
-- A PT continua como era: todos assinaram → concluída.
-- =============================================================================

create or replace function privado.conferir_permissao(p_permissao uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_falta boolean;
  v_tipo  text;
begin
  select exists (select 1 from public.permissao_participantes
                  where permissao_id = p_permissao and assinada_em is null)
    into v_falta;
  select a.tipo into v_tipo from public.permissoes_trabalho a where a.id = p_permissao;
  -- PET: só reabre (entrou alguém que falta assinar); quem conclui é encerrar_permissao.
  if v_tipo = 'pet' and not v_falta then
    return;
  end if;
  update public.permissoes_trabalho a
     set status = case when v_falta then 'pendente' else 'concluida' end,
         concluida_em = case when v_falta then null else coalesce(a.concluida_em, now()) end
   where a.id = p_permissao and a.status <> 'cancelada'
     and a.status is distinct from case when v_falta then 'pendente' else 'concluida' end;
end
$$;

revoke execute on function privado.conferir_permissao(uuid) from public;

-- O técnico encerra a PET depois das medições.
create or replace function public.encerrar_permissao(permissao uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p public.permissoes_trabalho;
begin
  select * into v_p from public.permissoes_trabalho a where a.id = encerrar_permissao.permissao;
  if not found or not privado.permissao_e_minha(v_p.id) then
    raise exception 'Esta permissão não é sua.' using errcode = '42501';
  end if;
  if v_p.tipo <> 'pet' then
    raise exception 'Só a PET é encerrada à mão.' using errcode = '23514';
  end if;
  if v_p.status = 'cancelada' then
    raise exception 'Esta permissão foi cancelada.' using errcode = '23514';
  end if;
  if v_p.status = 'concluida' then
    return;
  end if;
  if exists (select 1 from public.permissao_participantes p
              where p.permissao_id = v_p.id and p.assinada_em is null) then
    raise exception 'Ainda falta gente assinar.' using errcode = '23514';
  end if;
  if coalesce(v_p.medicoes -> 'inicial' ->> 'hora', '') = ''
     or coalesce(v_p.medicoes -> 'inicial' ->> 'oxigenio', '') = ''
     or coalesce(v_p.medicoes -> 'inicial' ->> 'inflamaveis', '') = '' then
    raise exception 'Lance o teste inicial da atmosfera antes de encerrar.' using errcode = '23514';
  end if;
  update public.permissoes_trabalho a
     set status = 'concluida', concluida_em = now()
   where a.id = v_p.id;
end
$$;

revoke execute on function public.encerrar_permissao(uuid) from public, anon;
grant execute on function public.encerrar_permissao(uuid) to authenticated;

-- Medições: não mudam depois de encerrada.
create or replace function public.permissao_registrar_medicao(permissao uuid, qual text, valores jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p    public.permissoes_trabalho;
  v_nome text;
  v_lim  jsonb;
begin
  select * into v_p from public.permissoes_trabalho a where a.id = permissao_registrar_medicao.permissao;
  if not found or not (privado.permissao_e_minha(v_p.id)
                       or (privado.pode_gerir_os() and privado.pode_ver_cliente(v_p.cliente_id))) then
    raise exception 'Permissão não encontrada.' using errcode = 'P0002';
  end if;
  if v_p.tipo <> 'pet' then
    raise exception 'Só a PET tem medições.' using errcode = '23514';
  end if;
  if v_p.status = 'cancelada' then
    raise exception 'Esta permissão foi cancelada.' using errcode = '23514';
  end if;
  if v_p.status = 'concluida' then
    raise exception 'Esta PET já foi encerrada.' using errcode = '23514';
  end if;
  if qual not in ('inicial', 'apos') or jsonb_typeof(valores) <> 'object' then
    raise exception 'Medição inválida.' using errcode = '22023';
  end if;
  select nome into v_nome from public.perfis where id = (select auth.uid());
  select coalesce(jsonb_object_agg(k, left(btrim(valores ->> k), 40)), '{}')
    into v_lim
    from unnest(array['hora', 'oxigenio', 'inflamaveis', 'toxicos', 'poeiras']) k
   where nullif(btrim(valores ->> k), '') is not null;
  update public.permissoes_trabalho a
     set medicoes = a.medicoes || jsonb_build_object(
           qual, v_lim || jsonb_build_object('supervisor', v_nome, 'registrado_em', now()))
   where a.id = v_p.id;
end
$$;

revoke execute on function public.permissao_registrar_medicao(uuid, text, jsonb) from public, anon;
grant execute on function public.permissao_registrar_medicao(uuid, text, jsonb) to authenticated;
