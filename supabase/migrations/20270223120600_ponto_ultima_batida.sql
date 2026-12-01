-- Ponto: a última batida de hoje (hora e quantas), para o app avisar "Você já bateu o
-- ponto de Entrada às 07:28" quando a pessoa tenta bater de novo logo depois. Só a
-- última do dia: o funcionário continua sem ver o histórico.

create function public.ponto_ultima_hoje(p_perfil uuid default null)
returns table (momento timestamptz, quantas int)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(p_perfil, auth.uid());
begin
  if v_perfil <> auth.uid() and not (privado.e_aparelho_ponto() or privado.gere_ponto()) then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  return query
    select max(m.momento), count(*)::int
      from public.ponto_marcacoes m
     where m.perfil_id = v_perfil
       and m.data = (now() at time zone 'America/Sao_Paulo')::date;
end
$$;

revoke execute on function public.ponto_ultima_hoje(uuid) from public, anon;
grant execute on function public.ponto_ultima_hoje(uuid) to authenticated;
