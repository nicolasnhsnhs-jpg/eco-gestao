-- =============================================================================
-- Layouts dos clientes (mapa dos porta-iscas, armadilhas etc.).
-- Cada layout é de um cliente e, quando o cliente tem mais de um endereço
-- (ex.: Naturovos), de um endereço. Sem endereço = vale para o cliente todo.
-- Na O.S, o botão "Consultar layout" mostra os layouts do cliente da O.S que são
-- do endereço dela (ou sem endereço), o mais recente primeiro.
-- Os arquivos ficam no bucket privado "layouts": layouts/<cliente_id>/<id>-<nome>.
-- =============================================================================

create table public.layouts (
  id              uuid primary key default gen_random_uuid(),
  cliente_id      uuid not null references public.clientes (id) on delete cascade,
  endereco_id     uuid references public.enderecos (id) on delete set null,
  caminho_storage text not null unique,
  nome_original   text not null,
  tipo_mime       text,
  tamanho_bytes   bigint check (tamanho_bytes >= 0),
  -- Mês/data do layout (ex.: "Dez26" no nome do arquivo); ordena do mais novo.
  referencia      date,
  descricao       text,
  enviado_por     uuid default auth.uid() references public.perfis (id),
  criado_em       timestamptz not null default now(),

  constraint caminho_do_cliente check (caminho_storage like cliente_id || '/%')
);

create index layouts_cliente_idx on public.layouts (cliente_id, referencia desc nulls last);
create index layouts_endereco_idx on public.layouts (endereco_id);

create trigger auditoria after insert or update or delete on public.layouts
  for each row execute function privado.registrar_auditoria();

-- O endereço tem de ser do mesmo cliente.
create function privado.antes_salvar_layout()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.endereco_id is not null and not exists (
    select 1 from public.enderecos e where e.id = new.endereco_id and e.cliente_id = new.cliente_id
  ) then
    raise exception 'O endereço não é deste cliente.' using errcode = '23514';
  end if;
  return new;
end
$$;

create trigger antes_salvar before insert or update on public.layouts
  for each row execute function privado.antes_salvar_layout();

-- -----------------------------------------------------------------------------
-- Permissões: o escritório vê e cuida de todos; o vendedor vê os da carteira;
-- o operador vê os dos clientes das O.S dele.
-- -----------------------------------------------------------------------------

create function privado.pode_ver_layouts(cliente uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.pode_gerir_os()
      or (coalesce(privado.meu_papel() = 'vendedor', false) and privado.pode_ver_cliente(cliente))
      or exists (
        select 1
          from public.ordens_servico s
          join public.os_operadores o on o.os_id = s.id
         where s.cliente_id = cliente
           and s.status <> 'rascunho'
           and o.operador_id = (select auth.uid())
      )
$$;

grant execute on function privado.pode_ver_layouts(uuid) to authenticated;

create function privado.pode_cuidar_layouts()
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(privado.meu_papel() in ('admin', 'administrativo', 'financeiro'), false)
$$;

grant execute on function privado.pode_cuidar_layouts() to authenticated;

alter table public.layouts enable row level security;

create policy "ver layouts" on public.layouts for select to authenticated
  using (privado.pode_ver_layouts(cliente_id));
create policy "incluir layouts" on public.layouts for insert to authenticated
  with check (privado.pode_cuidar_layouts());
create policy "alterar layouts" on public.layouts for update to authenticated
  using (privado.pode_cuidar_layouts()) with check (privado.pode_cuidar_layouts());
create policy "apagar layouts" on public.layouts for delete to authenticated
  using (privado.pode_cuidar_layouts());

grant select, insert, update, delete on public.layouts to authenticated;

-- -----------------------------------------------------------------------------
-- Storage
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('layouts', 'layouts', false, 50 * 1024 * 1024)
on conflict (id) do nothing;

create policy "layouts: baixar" on storage.objects for select to authenticated
  using (
    bucket_id = 'layouts'
    and exists (select 1 from public.layouts l where l.caminho_storage = name)
  );
create policy "layouts: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'layouts' and privado.pode_cuidar_layouts());
create policy "layouts: apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'layouts' and privado.pode_cuidar_layouts());
