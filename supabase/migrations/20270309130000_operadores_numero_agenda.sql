-- Documentos > Operadores (pedido de 09/12/2026): além do nome completo e do CPF, o
-- número do operador na agenda (9 · Lantierre). É a mesma ligação técnico da agenda ↔
-- usuário que as multas já usam (agenda_tecnicos.usuario_id), escolhida em qualquer das
-- duas telas, para a agenda do dia, as presenças e o ponto baterem pela mesma pessoa.

-- Técnicos da agenda para a aba (o escritório pode não ter a aba Agenda).
create function public.documentos_tecnicos_agenda()
returns table (numero int, nome text, ativo boolean, usuario_id uuid)
language sql stable security definer
set search_path = ''
as $$
  select t.numero, t.nome, t.ativo, t.usuario_id
    from public.agenda_tecnicos t
   where privado.pode_gerir_os()
   order by t.numero
$$;

revoke execute on function public.documentos_tecnicos_agenda() from public, anon;
grant execute on function public.documentos_tecnicos_agenda() to authenticated;

-- Liga o usuário ao número da agenda (p_numero nulo = tira a ligação).
create function public.documentos_ligar_tecnico(p_usuario uuid, p_numero int)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.pode_gerir_os() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_numero is not null and not exists (select 1 from public.agenda_tecnicos where numero = p_numero) then
    raise exception 'Número % não está na agenda.', p_numero using errcode = 'P0002';
  end if;
  -- Um usuário é de um técnico só, e um técnico de um usuário só.
  update public.agenda_tecnicos set usuario_id = null
   where usuario_id = p_usuario and numero is distinct from p_numero;
  if p_numero is not null then
    update public.agenda_tecnicos set usuario_id = p_usuario where numero = p_numero;
  end if;
end
$$;

revoke execute on function public.documentos_ligar_tecnico(uuid, int) from public, anon;
grant execute on function public.documentos_ligar_tecnico(uuid, int) to authenticated;
