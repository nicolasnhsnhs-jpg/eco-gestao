-- Técnico da agenda (número + nome curto, ex.: 9 · Lantierre) ligado ao usuário do app
-- dele. Serve para o "Avisar motorista" das multas chegar na pessoa certa: escolhendo o
-- técnico, o aviso já vai para o usuário ligado. A ligação é escolhida uma vez (na tela de
-- multas) e fica guardada.

alter table public.agenda_tecnicos
  add column usuario_id uuid unique references public.perfis (id) on delete set null;

comment on column public.agenda_tecnicos.usuario_id is
  'Usuário do app deste técnico (avisos de multa). Escolhido na tela de multas.';

-- Multa: o usuário do motorista suposto (quando escolhido pelo técnico ou pela lista).
alter table public.multas
  add column motorista_usuario uuid references public.perfis (id) on delete set null;

grant update (motorista_usuario) on public.multas to authenticated;

-- Quem cuida das multas (Administrador / ADM principal) liga técnico e usuário, mesmo
-- sem acesso de gestão à agenda.
create function public.multas_ligar_tecnico(p_numero int, p_usuario uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.ve_multas() then
    raise exception 'Só o Administrador e o ADM principal fazem isso.' using errcode = '42501';
  end if;
  -- Um usuário é de um técnico só: tira de quem estava com ele.
  update public.agenda_tecnicos set usuario_id = null
   where usuario_id = p_usuario and numero <> p_numero;
  update public.agenda_tecnicos set usuario_id = p_usuario where numero = p_numero;
end
$$;

revoke execute on function public.multas_ligar_tecnico(int, uuid) from public, anon;
grant execute on function public.multas_ligar_tecnico(int, uuid) to authenticated;

-- Técnicos para a tela de multas (quem cuida das multas pode não ter a aba Agenda).
create function public.multas_tecnicos()
returns table (numero int, nome text, ativo boolean, usuario_id uuid)
language sql stable security definer
set search_path = ''
as $$
  select t.numero, t.nome, t.ativo, t.usuario_id
    from public.agenda_tecnicos t
   where privado.ve_multas()
   order by t.numero
$$;

revoke execute on function public.multas_tecnicos() from public, anon;
grant execute on function public.multas_tecnicos() to authenticated;

-- Já liga quem não tem dúvida: um único usuário ativo com o mesmo primeiro nome.
with sem_acento as (
  select p.id,
         translate(lower(split_part(btrim(p.nome), ' ', 1)), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc') as primeiro
    from public.perfis p
   where p.ativo
),
unicos as (
  select t.numero, min(s.id::text)::uuid as usuario
    from public.agenda_tecnicos t
    join sem_acento s
      on s.primeiro = translate(lower(split_part(btrim(t.nome), ' ', 1)), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc')
   where t.usuario_id is null
   group by t.numero
  having count(*) = 1
)
update public.agenda_tecnicos t
   set usuario_id = u.usuario
  from unicos u
 where t.numero = u.numero
   and not exists (select 1 from public.agenda_tecnicos o where o.usuario_id = u.usuario);
