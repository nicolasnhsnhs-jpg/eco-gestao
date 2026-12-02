-- =============================================================================
-- Ponto: chave para começar a valer. Sobe DESATIVADO; a gestão ativa na tela
-- "Controle de ponto" quando o ponto passar a valer (ex.: na segunda-feira).
-- Desativado: ninguém bate (o banco recusa), o menu "Ponto" e o aviso "Hora de
-- bater o ponto" não aparecem para os funcionários; a gestão já pode cadastrar
-- funcionários, horários e o local da empresa.
-- =============================================================================

insert into public.configuracoes (chave, valor, descricao)
values ('ponto_ativo', 'nao', 'Controle de ponto valendo (sim/nao). Ativado pela gestão do ponto.')
on conflict (chave) do nothing;

-- Qualquer usuário logado sabe se o ponto está valendo (as configurações só a gestão vê).
create function public.ponto_ativo()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(privado.config('ponto_ativo'), 'nao') = 'sim'
$$;

revoke execute on function public.ponto_ativo() from public, anon;
grant execute on function public.ponto_ativo() to authenticated;

-- Ativar / desativar: só a gestão do ponto. Fica na auditoria das configurações.
create function public.ponto_definir_ativo(p_ativo boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.gere_ponto() then
    raise exception 'Só a gestão do ponto pode ativar ou desativar o ponto.' using errcode = '42501';
  end if;
  update public.configuracoes
     set valor = case when p_ativo then 'sim' else 'nao' end,
         atualizado_em = now(),
         atualizado_por = auth.uid()
   where chave = 'ponto_ativo';
  return p_ativo;
end
$$;

revoke execute on function public.ponto_definir_ativo(boolean) from public, anon;
grant execute on function public.ponto_definir_ativo(boolean) to authenticated;

-- Com o ponto desativado nenhuma batida entra (as batidas não podem ser apagadas depois).
create function privado.ponto_so_ativo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.ponto_ativo() then
    raise exception 'O controle de ponto ainda não está valendo. A gestão ativa em Controle de ponto.'
      using errcode = 'P0001';
  end if;
  return new;
end
$$;

create trigger so_com_ponto_ativo before insert on public.ponto_marcacoes
  for each row execute function privado.ponto_so_ativo();
