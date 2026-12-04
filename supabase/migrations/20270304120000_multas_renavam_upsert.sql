-- Multas: "permission denied for table multas_veiculos" ao salvar o Renavam.
-- A tela grava com upsert (insert ... on conflict (veiculo_id) do update set veiculo_id, renavam, erro), e o
-- Postgres exige permissão de UPDATE em toda coluna do "set" — inclusive veiculo_id, que não estava liberada
-- (só renavam e erro). Libera o update de veiculo_id; quem pode mexer continua limitado pelas políticas
-- (admin e ADM principal, privado.ve_multas()).

grant update (veiculo_id, renavam, erro) on public.multas_veiculos to authenticated;
