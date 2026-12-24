-- =============================================================================
-- Usuário de atestado.
--
-- Na aba Usuários o administrador marca "Atestado". A pessoa continua entrando,
-- mas vê só o aviso "Você está de atestado" e não acessa nada até o administrador
-- tirar a marcação. O bloqueio é do banco, não só da tela:
--   * meu_papel() fica vazio (como usuário desativado): todas as regras por papel
--     e as funções do sistema negam;
--   * uma regra restritiva em todas as tabelas: nada aparece nem muda, nem as
--     linhas "do próprio usuário" (ponto, avisos...). Do perfis, só a própria linha,
--     para a tela saber que é atestado.
-- Tabela criada depois desta migração não ganha a regra restritiva sozinha, mas
-- continua barrada pelo meu_papel().
-- =============================================================================

alter table public.perfis add column atestado boolean not null default false;
comment on column public.perfis.atestado is 'De atestado: entra no sistema, mas só vê o aviso; nada mais é liberado.';

grant update (atestado) on public.perfis to authenticated;

create or replace function privado.meu_papel()
returns public.papel
language sql stable security definer
set search_path = ''
as $$
  select papel from public.perfis where id = (select auth.uid()) and ativo and not atestado
$$;

create function privado.estou_de_atestado()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select atestado from public.perfis where id = (select auth.uid())), false)
$$;

-- A própria linha do perfil: a tela precisa saber se está desativado ou de atestado.
create policy "cada um vê o próprio perfil" on public.perfis for select to authenticated
  using (id = (select auth.uid()));

-- Ninguém se coloca nem se tira do atestado.
create or replace function privado.antes_salvar_perfil()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Ninguém altera o próprio papel nem se desativa: evita ficar sem administrador.
  if new.id = auth.uid() and (new.papel <> old.papel or new.ativo <> old.ativo
                              or new.atestado <> old.atestado) then
    raise exception 'Você não pode alterar o seu próprio perfil de acesso, se desativar nem se colocar de atestado.'
      using errcode = '42501';
  end if;
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end
$$;

-- Regra restritiva em todas as tabelas com RLS do schema public.
do $$
declare
  t record;
begin
  for t in
    select c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
  loop
    if t.relname = 'perfis' then
      execute 'create policy "atestado: só a própria linha" on public.perfis as restrictive for all to authenticated '
           || 'using (not (select privado.estou_de_atestado()) or id = (select auth.uid())) '
           || 'with check (not (select privado.estou_de_atestado()))';
    else
      execute format(
        'create policy "atestado: sem acesso" on public.%I as restrictive for all to authenticated '
        || 'using (not (select privado.estou_de_atestado())) with check (not (select privado.estou_de_atestado()))',
        t.relname);
    end if;
  end loop;
end
$$;

revoke execute on function privado.estou_de_atestado() from public;
grant execute on function privado.estou_de_atestado() to authenticated;
