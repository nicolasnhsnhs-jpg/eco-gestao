-- Prazo fixo de pagamento no cadastro do cliente: quando já se sabe que o cliente só
-- paga, por exemplo, em 60 dias por depósito ou em 28 dias no boleto. A proposta nova
-- do cliente já vem com esse prazo e essa forma (vale mais que o "fixar para os
-- próximos" das propostas anteriores).

alter table public.clientes
  add column prazos_pagamento_fixo smallint[] check (
    prazos_pagamento_fixo is null
    or (cardinality(prazos_pagamento_fixo) between 1 and 24
        and 0 <= all (prazos_pagamento_fixo) and 365 >= all (prazos_pagamento_fixo))
  ),
  add column condicao_pagamento_fixa text;

comment on column public.clientes.prazos_pagamento_fixo is
  'Prazo fixo de pagamento do cliente em dias ({60}, ou {30,60} parcelado). Null = sem prazo fixo.';
comment on column public.clientes.condicao_pagamento_fixa is
  'Forma do pagamento fixo (ex.: boleto bancário, depósito bancário), como sai na proposta.';
