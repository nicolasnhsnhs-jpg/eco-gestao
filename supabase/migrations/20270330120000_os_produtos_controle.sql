-- Produtos utilizados separados por controle (pedido Naturovos 17/12): o técnico
-- anota os do controle de roedores e, à parte, os do controle de insetos
-- (biológicos, adesivos das armadilhas luminosas…). Vazio = anotado antes da
-- separação: continua saindo junto com os de roedores, como antes.
alter table public.os_produtos
  add column if not exists controle text
  check (controle is null or controle in ('roedores', 'insetos'));

comment on column public.os_produtos.controle is
  'roedores ou insetos: em qual parte da OS o produto foi usado (null = antigo, sai em roedores).';
