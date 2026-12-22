-- O.S de cada nota fiscal: quando o cliente pergunta "de qual ordem de serviço é esta nota?",
-- o financeiro vê o número na própria nota. O sistema liga sozinho e o financeiro pode acertar.
create table public.notas_fiscais_os (
  nota_id    uuid not null references public.notas_fiscais (id) on delete cascade,
  os_id      uuid not null references public.ordens_servico (id) on delete cascade,
  criado_em  timestamptz not null default now(),
  primary key (nota_id, os_id)
);
create index notas_fiscais_os_os_id_idx on public.notas_fiscais_os (os_id);

alter table public.notas_fiscais_os enable row level security;
create policy "financeiro vê a OS da nota" on public.notas_fiscais_os for select to authenticated
  using ((select privado.tem_acesso_total()));
create policy "financeiro liga a OS à nota" on public.notas_fiscais_os for insert to authenticated
  with check ((select privado.tem_acesso_total()));
create policy "financeiro tira a OS da nota" on public.notas_fiscais_os for delete to authenticated
  using ((select privado.tem_acesso_total()));
revoke all on public.notas_fiscais_os from anon, authenticated;
grant select, insert, delete on public.notas_fiscais_os to authenticated;
grant all on public.notas_fiscais_os to service_role;

-- Números de O.S escritos num texto ("Serviço realizado em 10/12 (OS-2026-0777)").
create function privado.numeros_os_no_texto(p_texto text)
returns text[]
language sql immutable
set search_path = ''
as $$
  select coalesce(array_agg(distinct upper(m[1])), '{}')
    from regexp_matches(coalesce(p_texto, ''), '(OS-\d{4}-\d+)', 'gi') m
$$;

/*
 * As O.S de uma nota:
 *  1. a faturada na mesma conta a receber (Emitir nota a partir da O.S);
 *  2. a citada na descrição da nota;
 *  3. a faturada na própria O.S com o número desta nota (mesmo cliente);
 *  4. as da proposta enviada direto ao financeiro, se não foram faturadas em outra conta.
 */
create function privado.ligar_os_da_nota(p_nota uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.notas_fiscais_os (nota_id, os_id)
  select n.id, o.id
    from public.notas_fiscais n
    join public.ordens_servico o on not o.treinamento and o.status <> 'cancelada' and o.id in (
      select c.os_id from public.os_conferencia c where c.lancamento_id = n.lancamento_id
      union
      select x.id from public.ordens_servico x
       where x.numero = any (privado.numeros_os_no_texto(n.descricao))
      union
      select c.os_id from public.os_conferencia c
        join public.ordens_servico x on x.id = c.os_id
       where c.numero_nf = n.numero and x.cliente_id = n.cliente_id
      union
      select x.id from public.proposta_financeiro f
        join public.ordens_servico x on x.proposta_id = f.proposta_id
        left join public.os_conferencia c on c.os_id = x.id
       where f.lancamento_id = n.lancamento_id and n.tipo = 'avulsa' and f.situacao <> 'taxa'
         and (c.lancamento_id is null or c.lancamento_id = n.lancamento_id)
    )
   where n.id = p_nota
  on conflict do nothing
$$;
revoke execute on function privado.numeros_os_no_texto(text), privado.ligar_os_da_nota(uuid) from public;

create function privado.nota_liga_os()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- A nota que substitui ou corrige outra é das mesmas O.S.
    insert into public.notas_fiscais_os (nota_id, os_id)
    select new.id, a.os_id from public.notas_fiscais_os a where a.nota_id = new.substitui_nota_id
    on conflict do nothing;
  elsif new.descricao is distinct from old.descricao then
    -- Número que saiu da descrição (copiada de outra nota, por exemplo) deixa de valer.
    delete from public.notas_fiscais_os l
     using public.ordens_servico o
     where l.nota_id = new.id and o.id = l.os_id
       and o.numero = any (privado.numeros_os_no_texto(old.descricao))
       and not o.numero = any (privado.numeros_os_no_texto(new.descricao));
  end if;
  perform privado.ligar_os_da_nota(new.id);
  return null;
end
$$;
create trigger nota_liga_os_nova after insert on public.notas_fiscais
  for each row execute function privado.nota_liga_os();
create trigger nota_liga_os after update of descricao, numero, lancamento_id, cliente_id on public.notas_fiscais
  for each row when (
    (old.descricao, old.numero, old.lancamento_id, old.cliente_id)
    is distinct from (new.descricao, new.numero, new.lancamento_id, new.cliente_id))
  execute function privado.nota_liga_os();

-- A O.S faturada (ou com o número da nota digitado) depois de a nota existir.
create function privado.conferencia_liga_nota()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform privado.ligar_os_da_nota(n.id)
     from public.notas_fiscais n
    where n.lancamento_id = new.lancamento_id
       or (n.numero = new.numero_nf
           and n.cliente_id = (select cliente_id from public.ordens_servico where id = new.os_id));
  return null;
end
$$;
create trigger conferencia_liga_nota after update of lancamento_id, numero_nf on public.os_conferencia
  for each row when (
    (new.lancamento_id is not null or new.numero_nf is not null)
    and (old.lancamento_id, old.numero_nf) is distinct from (new.lancamento_id, new.numero_nf))
  execute function privado.conferencia_liga_nota();

-- Proposta faturada antes de realizar: a O.S nasce depois da nota.
create function privado.os_liga_nota()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform privado.ligar_os_da_nota(n.id)
     from public.proposta_financeiro f
     join public.notas_fiscais n on n.lancamento_id = f.lancamento_id
    where f.proposta_id = new.proposta_id;
  return null;
end
$$;
create trigger os_liga_nota after insert or update of proposta_id on public.ordens_servico
  for each row when (new.proposta_id is not null)
  execute function privado.os_liga_nota();

revoke execute on function privado.nota_liga_os(), privado.conferencia_liga_nota(), privado.os_liga_nota()
  from public;

-- As notas que já existem.
select privado.ligar_os_da_nota(id) from public.notas_fiscais;
