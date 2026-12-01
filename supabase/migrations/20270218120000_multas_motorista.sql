-- Multas: motorista suposto, escrito por quem cuida das multas quando a agenda do dia
-- não tem ninguém com o veículo (ou o motorista foi outro). Vai no PDF e no texto que
-- são mandados ao motorista. Vazio = vale o da agenda (tecnicos_provaveis).

alter table public.multas
  add column motorista text not null default ''
    check (char_length(motorista) <= 120);

comment on column public.multas.motorista is
  'Motorista suposto informado à mão (vazio = o da agenda do dia, em tecnicos_provaveis).';

grant update (motorista) on public.multas to authenticated;
