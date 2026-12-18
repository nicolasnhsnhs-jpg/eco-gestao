-- =============================================================================
-- Nome do cliente sempre em MAIÚSCULAS (pedido de 18/12/2026): nas listas
-- apareciam "Viemar", "Lév" e "TRI HOTEL GUAIBA" misturados.
--
-- O gatilho "a_maiusculas" roda antes do "antes_salvar" (os gatilhos rodam em
-- ordem alfabética), então a busca já é montada com o nome em maiúsculas.
-- Documentos já emitidos (APR, PT, relatórios...) guardam a cópia do nome da
-- época e não são mexidos.
-- =============================================================================

create or replace function privado.cliente_nome_maiusculo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nome := upper(btrim(new.nome));
  new.nome_fantasia := nullif(upper(btrim(new.nome_fantasia)), '');
  return new;
end
$$;

revoke execute on function privado.cliente_nome_maiusculo() from public, authenticated;

drop trigger if exists a_maiusculas on public.clientes;
create trigger a_maiusculas before insert or update of nome, nome_fantasia on public.clientes
  for each row execute function privado.cliente_nome_maiusculo();

-- Os que já existem: sem mexer em "atualizado em" nem encher a auditoria.
alter table public.clientes disable trigger carimbar;
alter table public.clientes disable trigger auditoria;

update public.clientes
   set nome = nome, nome_fantasia = nome_fantasia
 where nome is distinct from upper(btrim(nome))
    or nome_fantasia is distinct from nullif(upper(btrim(nome_fantasia)), '');

alter table public.clientes enable trigger carimbar;
alter table public.clientes enable trigger auditoria;
