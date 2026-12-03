-- =============================================================================
-- PET e PT: quem preenche é o técnico (pedido de 03/12/2026).
--
-- Antes o ADM emitia a PT/PET já com o checklist marcado e o técnico só assinava.
-- Agora o ADM só lança (cliente, local, datas, trabalho, quem assina) e o técnico,
-- no celular, preenche tudo do modelo ("dados": tipo de serviço, riscos, ações,
-- EPIs, procedimentos, equipamentos, vigia…) antes de assinar; na PET também as
-- medições de gás, como já era.
--
--   * "dados" nasce vazio e o escritório não altera mais (sem grant de update).
--   * public.permissao_preencher(permissao, dados): só quem está na permissão;
--     enquanto ninguém assinou. Grava preenchido_por/preenchido_em dentro de "dados".
--   * assinar_permissao exige "dados" preenchido (as antigas, já com alguém
--     assinado, continuam podendo ser assinadas).
-- =============================================================================

-- Na emissão, "dados" sempre vazio (quem preenche é o técnico).
create or replace function privado.antes_salvar_permissao()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.ano := extract(year from new.data)::integer;
    perform pg_advisory_xact_lock(hashtext('permissao_numero_' || new.tipo), new.ano);
    select coalesce(max(a.numero), 0) + 1 into new.numero
      from public.permissoes_trabalho a where a.tipo = new.tipo and a.ano = new.ano;
    new.status := 'pendente';
    new.concluida_em := null;
    new.medicoes := '{}';
    new.dados := '{}';
  end if;
  return new;
end
$$;

revoke update on public.permissoes_trabalho from authenticated;
grant update (local, endereco_texto, descricao, data, hora_inicio, data_termino, hora_termino,
              observacoes) on public.permissoes_trabalho to authenticated;

-- O técnico preenche o modelo. Confere o mínimo para não sair em branco.
create or replace function public.permissao_preencher(permissao uuid, dados jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p    public.permissoes_trabalho;
  v_nome text;
  v_falta text[];
begin
  select * into v_p from public.permissoes_trabalho a where a.id = permissao_preencher.permissao;
  if not found or not privado.permissao_e_minha(v_p.id) then
    raise exception 'Esta permissão não é sua.' using errcode = '42501';
  end if;
  if v_p.status = 'cancelada' then
    raise exception 'Esta permissão foi cancelada.' using errcode = '23514';
  end if;
  if jsonb_typeof(permissao_preencher.dados) <> 'object' or pg_column_size(permissao_preencher.dados) > 20000 then
    raise exception 'Preenchimento inválido.' using errcode = '22023';
  end if;
  if exists (select 1 from public.permissao_participantes p
              where p.permissao_id = v_p.id and p.assinada_em is not null) then
    raise exception 'Já foi assinada: não dá mais para mudar o preenchimento.' using errcode = '23514';
  end if;

  if v_p.tipo = 'pet' then
    select array_agg(k) into v_falta
      from unnest(array['isolamento', 'bloqueios', 'purga', 'ventilacao', 'iluminacao',
                        'comunicacao', 'resgate', 'mov_vertical', 'treinamento']) k
     where coalesce(permissao_preencher.dados -> 'procedimentos' ->> k, '') not in ('s', 'n', 'na');
    if v_falta is not null then
      raise exception 'Responda todos os procedimentos antes da entrada.' using errcode = '23514';
    end if;
    select array_agg(k) into v_falta
      from unnest(array['monitor_gases', 'lanternas', 'roupa', 'extintores', 'capacetes',
                        'respiratorio', 'cinto_trabalhadores', 'cinto_resgate', 'escada',
                        'mov_vertical_equip', 'comunicacao_eletronica']) k
     where coalesce(permissao_preencher.dados -> 'itens' ->> k, '') not in ('s', 'n', 'na');
    if v_falta is not null then
      raise exception 'Responda todos os equipamentos de segurança (item 13).' using errcode = '23514';
    end if;
  else
    -- "strict $.x[0]": existe só se x for lista com pelo menos um item.
    if not coalesce(permissao_preencher.dados @? 'strict $.tipos_servico[0]', false) then
      raise exception 'Marque o tipo de serviço.' using errcode = '23514';
    end if;
    if not coalesce(permissao_preencher.dados @? 'strict $.epis[0]', false) then
      raise exception 'Marque os EPIs obrigatórios.' using errcode = '23514';
    end if;
  end if;

  select nome into v_nome from public.perfis where id = (select auth.uid());
  update public.permissoes_trabalho a
     set dados = (permissao_preencher.dados - 'preenchido_por' - 'preenchido_em')
                 || jsonb_build_object('preenchido_por', v_nome, 'preenchido_em', now())
   where a.id = v_p.id;
end
$$;

revoke execute on function public.permissao_preencher(uuid, jsonb) from public, anon;
grant execute on function public.permissao_preencher(uuid, jsonb) to authenticated;

-- Assinar: só depois de preenchida (as antigas em que alguém já assinou seguem).
create or replace function public.assinar_permissao(permissao uuid, caminho text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p public.permissoes_trabalho;
begin
  select * into v_p from public.permissoes_trabalho a where a.id = assinar_permissao.permissao;
  if not found or not privado.permissao_e_minha(v_p.id) then
    raise exception 'Esta permissão não é sua.' using errcode = '42501';
  end if;
  if v_p.status = 'cancelada' then
    raise exception 'Esta permissão foi cancelada.' using errcode = '23514';
  end if;
  if not (v_p.dados ? 'preenchido_em')
     and not exists (select 1 from public.permissao_participantes p
                      where p.permissao_id = v_p.id and p.assinada_em is not null) then
    raise exception 'Preencha a permissão antes de assinar.' using errcode = '23514';
  end if;
  if caminho is null
     or caminho not like 'clientes/' || v_p.cliente_id || '/permissao/' || v_p.id || '/' || (select auth.uid()) || '-%' then
    raise exception 'Assinatura inválida.' using errcode = '22023';
  end if;
  update public.permissao_participantes p
     set assinatura_caminho = caminho, assinada_em = now()
   where p.permissao_id = v_p.id and p.perfil_id = (select auth.uid()) and p.assinada_em is null;
  if not found then
    raise exception 'Você já assinou esta permissão.' using errcode = '23514';
  end if;
  perform privado.conferir_permissao(v_p.id);
end
$$;

revoke execute on function public.assinar_permissao(uuid, text) from public, anon;
grant execute on function public.assinar_permissao(uuid, text) to authenticated;
