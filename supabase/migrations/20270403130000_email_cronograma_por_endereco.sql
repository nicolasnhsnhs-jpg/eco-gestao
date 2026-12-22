-- Cronograma: e-mail do aviso por endereço (pedido do SAC, 22/12/2026). O mesmo cliente
-- (CNPJ) tem vários endereços, cada um com o seu contato; o e-mail ficava só no cliente e
-- mudar num endereço mudava em todos. Agora fica no endereço. Vazio = o do cliente
-- (clientes.email_cronograma) e, sem ele, o e-mail principal do cadastro, como antes.
alter table public.enderecos
  add column email_cronograma text check (email_cronograma is null or length(email_cronograma) <= 500);

comment on column public.enderecos.email_cronograma is
  'E-mails do aviso do cronograma deste endereço (separados por "; "); vazio = os do cliente.';
comment on column public.clientes.email_cronograma is
  'E-mails do aviso do cronograma dos endereços sem e-mail próprio (separados por "; "); vazio = e-mail principal do cliente.';
