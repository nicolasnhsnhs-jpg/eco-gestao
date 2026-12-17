-- Localização do ponto (coifa, porta-isca, armadilha…) com até 300 caracteres.
-- Na Ortobom (SC, 17/12) a descrição da coifa passava dos 120 e o cadastro dava
-- "Algum campo está com um valor inválido".
alter table public.pontos_controle drop constraint pontos_controle_area_check;
alter table public.pontos_controle
  add constraint pontos_controle_area_check check (char_length(trim(area)) between 1 and 300);

alter table public.os_insetos drop constraint os_insetos_area_check;
alter table public.os_insetos
  add constraint os_insetos_area_check check (char_length(trim(area)) between 1 and 300);
