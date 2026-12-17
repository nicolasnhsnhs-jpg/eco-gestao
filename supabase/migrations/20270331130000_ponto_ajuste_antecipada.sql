-- Ponto: a partir de 18/12, bater antes da entrada prevista não conta (chegou cedo
-- para o café — CLT art. 4º, § 2º). A batida fica como foi; se trabalhou de verdade,
-- o administrador aprova a chegada antecipada como extra com este ajuste.
alter table public.ponto_ajustes drop constraint ponto_ajustes_tipo_check;
alter table public.ponto_ajustes
  add constraint ponto_ajustes_tipo_check
  check (tipo in ('incluir', 'desconsiderar', 'antecipada'));

alter table public.ponto_ajustes drop constraint ponto_ajustes_campos;
alter table public.ponto_ajustes
  add constraint ponto_ajustes_campos check (
    (tipo = 'incluir' and hora is not null and marcacao_id is null)
    or (tipo = 'desconsiderar' and marcacao_id is not null)
    or (tipo = 'antecipada' and hora is null and marcacao_id is null)
  );
