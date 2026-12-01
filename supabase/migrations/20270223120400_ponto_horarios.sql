-- Ponto: os quatro horários do dia de cada funcionário (para o aviso "Hora de bater o
-- ponto" no app e para o atraso). Horários padrão da empresa (segunda a sexta):
--   Administrativo  07:30–12:00 e 13:20–17:30  (8h40)
--   Operacional     07:30–12:00 e 13:30–17:40  (8h40)

alter table public.ponto_funcionarios
  add column saida_intervalo time not null default '12:00',
  add column volta_intervalo time not null default '13:30',
  add column saida           time not null default '17:40';

alter table public.ponto_funcionarios
  alter column entrada set default '07:30',
  alter column intervalo_min set default 90,
  alter column jornada set default '{"0":0,"1":520,"2":520,"3":520,"4":520,"5":520,"6":0}'::jsonb;
