-- Ponto: um horário só para todos (o do administrativo), no lugar de Operacional/Administrativo:
--   07:30–12:00 e 13:20–17:30 (8h40), segunda a sexta.

alter table public.ponto_funcionarios
  alter column volta_intervalo set default '13:20',
  alter column saida set default '17:30',
  alter column intervalo_min set default 80;

-- Quem já está no ponto passa para o horário único.
update public.ponto_funcionarios
   set entrada = '07:30', saida_intervalo = '12:00', volta_intervalo = '13:20',
       saida = '17:30', intervalo_min = 80
 where (entrada, saida_intervalo, volta_intervalo, saida, intervalo_min)
       is distinct from ('07:30'::time, '12:00'::time, '13:20'::time, '17:30'::time, 80);

create or replace function public.ponto_aparelho_cadastrar(
  p_perfil    uuid,
  p_modelo    text,
  p_descritor real[],
  p_foto      text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_func public.ponto_funcionarios;
begin
  if not privado.e_aparelho_ponto() then
    raise exception 'Só o celular fixo do ponto usa esta tela.' using errcode = '42501';
  end if;
  if array_length(p_descritor, 1) is distinct from 128 then
    raise exception 'Rosto não reconhecido na foto. Tente de novo, de frente e com boa luz.'
      using errcode = '22023';
  end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> p_perfil::text then
    raise exception 'Foto inválida.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.perfis where id = p_perfil and ativo)
     or exists (select 1 from public.ponto_aparelhos where perfil_id = p_perfil) then
    raise exception 'Pessoa não encontrada no sistema.' using errcode = '42501';
  end if;
  if exists (select 1 from public.ponto_rostos where perfil_id = p_perfil) then
    raise exception 'Esta pessoa já tem o rosto cadastrado. Para trocar, fale com o administrador.'
      using errcode = '42501';
  end if;

  select * into v_func from public.ponto_funcionarios where perfil_id = p_perfil;
  if v_func.perfil_id is null then
    -- Horário único da empresa desde 14/12/2026 (p_modelo fica só por compatibilidade).
    insert into public.ponto_funcionarios
      (perfil_id, entrada, saida_intervalo, volta_intervalo, saida, intervalo_min, criado_por)
    values (p_perfil, '07:30', '12:00', '13:20', '17:30', 80, auth.uid());
  elsif not v_func.ativo then
    raise exception 'A gestão marcou esta pessoa como "não bate ponto".' using errcode = '42501';
  end if;

  insert into public.ponto_rostos (perfil_id, descritor, foto_path, termo_aceito_em, cadastrado_por)
  values (p_perfil, p_descritor, p_foto, now(), auth.uid());
end
$$;
