-- Ponto: a gestão (ver batidas, selfies e rostos, ajustar, conferir, cadastrar rosto
-- de outra pessoa, celular fixo) passa a ser só do Administrador. Financeiro e ADM
-- principal deixam de ter acesso (decisão de 10/12/2026).
create or replace function privado.gere_ponto()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(privado.meu_papel() = 'admin', false)
$$;
