-- Documentação: técnicos da agenda para as pastas e o envio. Quem manda a documentação
-- (SAC, vendedores) pode não ter a aba Agenda; aqui vê só número, nome e o usuário ligado.
create function public.documentacao_tecnicos()
returns table (numero int, nome text, ativo boolean, usuario_id uuid)
language sql stable security definer
set search_path = ''
as $$
  select t.numero, t.nome, t.ativo, t.usuario_id
    from public.agenda_tecnicos t
   where privado.ve_documentacao(true)
   order by t.numero
$$;

revoke execute on function public.documentacao_tecnicos() from public, anon;
grant execute on function public.documentacao_tecnicos() to authenticated;
