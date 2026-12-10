-- Ponto: o celular fixo da empresa cadastra o ponto e o rosto sozinho, sem o login do
-- Administrador (o aparelho fica no RS e o Administrador mora em SC).
--
-- Limites, para não virar porta dos fundos:
--   * só a conta do celular fixo (ponto_aparelhos) usa estas funções;
--   * só aparece e só cadastra quem já tem cadastro ativo no sistema;
--   * só quem AINDA NÃO tem rosto: trocar rosto continua só na Gestão do ponto;
--   * quem a gestão marcou como "não bate ponto" fica de fora;
--   * o horário só é escolhido entre os dois padrões da empresa, e só ao entrar no
--     ponto (quem já está no ponto mantém o horário que a gestão deu).

-- Pendentes: pessoas ativas do sistema sem rosto cadastrado.
create function public.ponto_aparelho_pendentes()
returns table (perfil_id uuid, nome text, papel text, no_ponto boolean)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not privado.e_aparelho_ponto() then
    raise exception 'Só o celular fixo do ponto usa esta tela.' using errcode = '42501';
  end if;
  return query
    select p.id, p.nome, p.papel::text, (f.perfil_id is not null)
      from public.perfis p
      left join public.ponto_funcionarios f on f.perfil_id = p.id
     where p.ativo
       and not exists (select 1 from public.ponto_aparelhos a where a.perfil_id = p.id)
       and not exists (select 1 from public.ponto_rostos r where r.perfil_id = p.id)
       and (f.perfil_id is null or f.ativo)
     order by p.nome;
end
$$;
revoke execute on function public.ponto_aparelho_pendentes() from public, anon;
grant execute on function public.ponto_aparelho_pendentes() to authenticated;

-- Cadastra: coloca no ponto (se ainda não estiver) com o horário padrão escolhido e
-- grava o rosto com o aceite do termo da LGPD.
create function public.ponto_aparelho_cadastrar(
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
    if p_modelo = 'administrativo' then
      insert into public.ponto_funcionarios
        (perfil_id, entrada, saida_intervalo, volta_intervalo, saida, intervalo_min, criado_por)
      values (p_perfil, '07:30', '12:00', '13:20', '17:30', 80, auth.uid());
    elsif p_modelo = 'operacional' then
      insert into public.ponto_funcionarios
        (perfil_id, entrada, saida_intervalo, volta_intervalo, saida, intervalo_min, criado_por)
      values (p_perfil, '07:30', '12:00', '13:30', '17:40', 90, auth.uid());
    else
      raise exception 'Escolha o horário: Administrativo ou Operacional.' using errcode = '22023';
    end if;
  elsif not v_func.ativo then
    raise exception 'A gestão marcou esta pessoa como "não bate ponto".' using errcode = '42501';
  end if;

  insert into public.ponto_rostos (perfil_id, descritor, foto_path, termo_aceito_em, cadastrado_por)
  values (p_perfil, p_descritor, p_foto, now(), auth.uid());
end
$$;
revoke execute on function public.ponto_aparelho_cadastrar(uuid, text, real[], text) from public, anon;
grant execute on function public.ponto_aparelho_cadastrar(uuid, text, real[], text) to authenticated;
