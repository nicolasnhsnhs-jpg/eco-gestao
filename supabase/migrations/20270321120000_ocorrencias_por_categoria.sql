-- =============================================================================
-- Ocorrências: O.S de contrato e O.S avulsa não se misturam (pedido de 11/12/2026,
-- Fibraplac).
--
-- Antes a ocorrência aberta valia para o "local" (cliente + endereço + serviço) e
-- ia para qualquer OS nova dali. Uma OS avulsa emitida da proposta puxava as
-- ocorrências das OS do contrato. Agora a ocorrência guarda a categoria da OS (ou
-- da O.S salva) onde nasceu e só vai para OS da mesma categoria.
--
-- A categoria da OS é a da O.S salva dela (ordens_servico.modelo_id → os_modelos);
-- OS sem O.S salva conta como contrato.
-- O resto das funções é igual ao de 20270119120000 e 20270204120000.
-- =============================================================================

alter table public.ocorrencias
  add column categoria public.categoria_os not null default 'contrato';

comment on column public.ocorrencias.categoria is
  'Contrato ou avulsa: só aparece nas OS (e na O.S salva) da mesma categoria.';

drop index if exists public.ocorrencias_local_idx;
create index ocorrencias_local_idx
  on public.ocorrencias (cliente_id, tipo_servico_id, endereco_id, categoria)
  where sanada_em is null;

create or replace function privado.categoria_da_os(p_os uuid)
returns public.categoria_os
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select m.categoria
       from public.ordens_servico s
       join public.os_modelos m on m.id = s.modelo_id
      where s.id = p_os),
    'contrato'::public.categoria_os)
$$;

revoke execute on function privado.categoria_da_os(uuid) from public;

-- -----------------------------------------------------------------------------
-- As que já existem: a categoria da OS de origem; senão a da primeira OS em que
-- apareceu; senão a única O.S salva do local; senão contrato.
-- -----------------------------------------------------------------------------
update public.ocorrencias o
   set categoria = coalesce(
     (select m.categoria
        from public.ordens_servico s
        join public.os_modelos m on m.id = s.modelo_id
       where s.id = o.os_origem_id),
     (select m.categoria
        from public.os_ocorrencias l
        join public.ordens_servico s on s.id = l.os_id
        join public.os_modelos m on m.id = s.modelo_id
       where l.ocorrencia_id = o.id
       order by l.incluida_em, s.data_agendada
       limit 1),
     (select min(m.categoria::text)::public.categoria_os
        from public.os_modelos m
       where m.cliente_id = o.cliente_id
         and m.tipo_servico_id = o.tipo_servico_id
         and m.endereco_id is not distinct from o.endereco_id
      having count(distinct m.categoria) = 1),
     'contrato');

-- Tira as que foram parar numa OS da outra categoria ainda não começada (e sem
-- resposta do técnico).
delete from public.os_ocorrencias l
 using public.ocorrencias o, public.ordens_servico s
 where o.id = l.ocorrencia_id
   and s.id = l.os_id
   and s.status in ('rascunho', 'agendada')
   and o.categoria <> privado.categoria_da_os(s.id)
   and not privado.ocorrencia_respondida(l.os_id, l.ocorrencia_id);

-- -----------------------------------------------------------------------------
-- OS nova: só as abertas do mesmo local E da mesma categoria.
-- -----------------------------------------------------------------------------
create or replace function privado.ocorrencias_na_os_nova()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.os_ocorrencias (os_id, ocorrencia_id)
  select new.id, o.id
    from public.ocorrencias o
   where o.sanada_em is null
     and o.cliente_id = new.cliente_id
     and o.tipo_servico_id = new.tipo_servico_id
     and o.endereco_id is not distinct from new.endereco_id
     and o.categoria = privado.categoria_da_os(new.id)
  on conflict do nothing;
  return null;
end
$$;

-- -----------------------------------------------------------------------------
-- Reforço: volta só nas próximas OS da mesma categoria.
-- -----------------------------------------------------------------------------
create or replace function privado.aplicar_resultado_ocorrencias()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_os    public.ordens_servico;
  v_id    text;
  v_resp  text;
  v_oc    uuid;
  v_cat   public.categoria_os;
begin
  select * into v_os from public.ordens_servico where id = new.os_id;
  if v_os.treinamento then return null; end if;

  for v_id, v_resp in
    select key, value #>> '{}' from jsonb_each(new.ocorrencias_resultado)
  loop
    -- Só as que estão nesta OS (e ids válidos).
    select l.ocorrencia_id into v_oc
      from public.os_ocorrencias l
     where l.os_id = new.os_id and l.ocorrencia_id::text = v_id;
    continue when v_oc is null;
    -- Só o que mudou.
    continue when (old.ocorrencias_resultado ->> v_id) is not distinct from v_resp;

    if v_resp = 'sanado' then
      update public.ocorrencias
         set sanada_em = now(), sanada_na_os_id = new.os_id
       where id = v_oc;
      delete from public.os_ocorrencias l
       using public.ordens_servico s
       where l.ocorrencia_id = v_oc and s.id = l.os_id and s.id <> new.os_id
         and s.status in ('rascunho', 'agendada')
         and not privado.ocorrencia_respondida(l.os_id, v_oc);
    elsif v_resp = 'reforco' then
      update public.ocorrencias
         set sanada_em = null, sanada_na_os_id = null
       where id = v_oc and sanada_em is not null;
      select categoria into v_cat from public.ocorrencias where id = v_oc;
      insert into public.os_ocorrencias (os_id, ocorrencia_id)
      select s.id, v_oc
        from public.ordens_servico s
       where s.id <> new.os_id
         and s.status in ('rascunho', 'agendada')
         and not s.treinamento
         and s.cliente_id = v_os.cliente_id
         and s.tipo_servico_id = v_os.tipo_servico_id
         and s.endereco_id is not distinct from v_os.endereco_id
         and s.data_agendada >= v_os.data_agendada
         and privado.categoria_da_os(s.id) = v_cat
      on conflict do nothing;
    end if;
  end loop;
  return null;
end
$$;

-- -----------------------------------------------------------------------------
-- Escritório grava a lista da OS: a ocorrência nova leva a categoria da OS.
-- -----------------------------------------------------------------------------
create or replace function privado.salvar_ocorrencias_os(p_os uuid, p_itens jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_os     public.ordens_servico;
  v_item   jsonb;
  v_texto  text;
  v_id     uuid;
  v_manter uuid[] := '{}';
  v_foto   text;
begin
  if not privado.pode_gerir_os() then
    raise exception 'Somente o escritório muda as ocorrências.' using errcode = '42501';
  end if;
  select * into v_os from public.ordens_servico where id = p_os;
  if v_os.id is null then
    raise exception 'OS não encontrada.' using errcode = '23514';
  end if;
  if jsonb_typeof(coalesce(p_itens, '[]')) <> 'array' then
    raise exception 'Lista de ocorrências inválida.' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_itens, '[]')) loop
    v_texto := nullif(trim(v_item ->> 'texto'), '');
    continue when v_texto is null;
    v_id := nullif(v_item ->> 'id', '')::uuid;
    v_foto := privado.foto_da_ocorrencia(v_item, v_os.cliente_id);
    if v_id is not null and exists (
      select 1 from public.os_ocorrencias where os_id = p_os and ocorrencia_id = v_id
    ) then
      update public.ocorrencias set texto = v_texto where id = v_id and texto <> v_texto;
      if v_item ? 'foto' then
        update public.ocorrencias set foto_caminho = v_foto
         where id = v_id and foto_caminho is distinct from v_foto;
      end if;
    else
      insert into public.ocorrencias
        (cliente_id, endereco_id, tipo_servico_id, texto, os_origem_id, foto_caminho, categoria)
      values (v_os.cliente_id, v_os.endereco_id, v_os.tipo_servico_id, v_texto, p_os, v_foto,
              privado.categoria_da_os(p_os))
      returning id into v_id;
      insert into public.os_ocorrencias (os_id, ocorrencia_id) values (p_os, v_id);
    end if;
    v_manter := array_append(v_manter, v_id);
  end loop;

  -- As que saíram da lista.
  for v_id in
    select ocorrencia_id from public.os_ocorrencias
     where os_id = p_os and not (ocorrencia_id = any (v_manter))
  loop
    delete from public.os_ocorrencias where os_id = p_os and ocorrencia_id = v_id;
    if exists (
      select 1 from public.ocorrencias o
       where o.id = v_id and o.os_origem_id = p_os
         and not exists (select 1 from public.os_ocorrencias l where l.ocorrencia_id = o.id)
    ) then
      delete from public.ocorrencias where id = v_id;
    else
      update public.ocorrencias
         set sanada_em = coalesce(sanada_em, now()), sanada_na_os_id = coalesce(sanada_na_os_id, p_os)
       where id = v_id;
      -- Também some das OS que ainda não começaram.
      delete from public.os_ocorrencias l
       using public.ordens_servico s
       where l.ocorrencia_id = v_id and s.id = l.os_id and s.status in ('rascunho', 'agendada')
         and not privado.ocorrencia_respondida(l.os_id, v_id);
    end if;
    -- Tira a resposta do técnico a ela, se houver.
    update public.os_execucao
       set ocorrencias_resultado = ocorrencias_resultado - v_id::text
     where os_id = p_os and ocorrencias_resultado ? v_id::text;
  end loop;
end
$$;

-- -----------------------------------------------------------------------------
-- O.S salva: só as ocorrências da categoria dela, e só entram nas OS dela.
-- -----------------------------------------------------------------------------
create or replace function privado.salvar_ocorrencias_local(p_modelo uuid, p_itens jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_mod    public.os_modelos;
  v_item   jsonb;
  v_texto  text;
  v_id     uuid;
  v_manter uuid[] := '{}';
  v_foto   text;
begin
  if not privado.pode_gerir_os() then
    raise exception 'Somente o escritório muda as ocorrências.' using errcode = '42501';
  end if;
  select * into v_mod from public.os_modelos where id = p_modelo;
  if v_mod.id is null or not privado.pode_ver_cliente(v_mod.cliente_id) then
    raise exception 'O.S salva não encontrada.' using errcode = '23514';
  end if;
  if jsonb_typeof(coalesce(p_itens, '[]')) <> 'array' then
    raise exception 'Lista de ocorrências inválida.' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_itens, '[]')) loop
    v_texto := nullif(trim(v_item ->> 'texto'), '');
    continue when v_texto is null;
    v_id := nullif(v_item ->> 'id', '')::uuid;
    v_foto := privado.foto_da_ocorrencia(v_item, v_mod.cliente_id);
    if v_id is not null and exists (
      select 1 from public.ocorrencias o
       where o.id = v_id and o.sanada_em is null
         and o.cliente_id = v_mod.cliente_id
         and o.tipo_servico_id = v_mod.tipo_servico_id
         and o.endereco_id is not distinct from v_mod.endereco_id
         and o.categoria = v_mod.categoria
    ) then
      update public.ocorrencias set texto = v_texto where id = v_id and texto <> v_texto;
      if v_item ? 'foto' then
        update public.ocorrencias set foto_caminho = v_foto
         where id = v_id and foto_caminho is distinct from v_foto;
      end if;
    else
      insert into public.ocorrencias
        (cliente_id, endereco_id, tipo_servico_id, texto, foto_caminho, categoria)
      values (v_mod.cliente_id, v_mod.endereco_id, v_mod.tipo_servico_id, v_texto, v_foto,
              v_mod.categoria)
      returning id into v_id;
      -- As OS do local (desta categoria) já agendadas e não começadas também recebem.
      insert into public.os_ocorrencias (os_id, ocorrencia_id)
      select s.id, v_id
        from public.ordens_servico s
       where s.cliente_id = v_mod.cliente_id
         and s.tipo_servico_id = v_mod.tipo_servico_id
         and s.endereco_id is not distinct from v_mod.endereco_id
         and s.status in ('rascunho', 'agendada')
         and privado.categoria_da_os(s.id) = v_mod.categoria
      on conflict do nothing;
    end if;
    v_manter := array_append(v_manter, v_id);
  end loop;

  -- As abertas do local (desta categoria) que saíram da lista.
  for v_id in
    select o.id from public.ocorrencias o
     where o.sanada_em is null
       and o.cliente_id = v_mod.cliente_id
       and o.tipo_servico_id = v_mod.tipo_servico_id
       and o.endereco_id is not distinct from v_mod.endereco_id
       and o.categoria = v_mod.categoria
       and not (o.id = any (v_manter))
  loop
    -- Só nas OS ainda não começadas e sem resposta: some delas.
    delete from public.os_ocorrencias l
     using public.ordens_servico s
     where l.ocorrencia_id = v_id and s.id = l.os_id and s.status in ('rascunho', 'agendada')
       and not privado.ocorrencia_respondida(l.os_id, v_id);
    if not exists (select 1 from public.os_ocorrencias l where l.ocorrencia_id = v_id) then
      delete from public.ocorrencias where id = v_id;
    else
      update public.ocorrencias set sanada_em = now() where id = v_id;
    end if;
  end loop;
end
$$;
