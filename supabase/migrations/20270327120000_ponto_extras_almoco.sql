-- Ponto: almoço não precisa ser batido (o sistema considera 12:00–13:20 feito quando a
-- pessoa só bate entrada e saída). Quem não almoçou para seguir viagem anota aqui a
-- extra do almoço com o motivo; a anotação entra direto no cálculo de extras e a
-- gestão pode recusar (fica guardada, com quem recusou e quando).

create table public.ponto_extras_almoco (
  id           uuid primary key default gen_random_uuid(),
  perfil_id    uuid not null references public.perfis (id) on delete cascade,
  data         date not null,
  minutos      int not null check (minutos between 1 and 240),
  motivo       text not null check (char_length(btrim(motivo)) between 3 and 300),
  status       text not null default 'lancada' check (status in ('lancada', 'recusada')),
  resposta     text not null default '',
  criado_por   uuid references public.perfis (id),
  criado_em    timestamptz not null default now(),
  decidido_por uuid references public.perfis (id),
  decidido_em  timestamptz
);
create index ponto_extras_almoco_perfil_data_idx on public.ponto_extras_almoco (perfil_id, data);
-- Uma anotação valendo por dia (a recusada não conta).
create unique index ponto_extras_almoco_um_por_dia
  on public.ponto_extras_almoco (perfil_id, data) where status = 'lancada';

create function privado.antes_salvar_extra_almoco()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := auth.uid();
    new.criado_em := now();
    new.status := 'lancada';
    new.resposta := '';
    new.decidido_por := null;
    new.decidido_em := null;
    if new.data > (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'Não dá para anotar extra de um dia que ainda não chegou.' using errcode = '22023';
    end if;
  else
    -- Só a decisão muda; a anotação fica como foi feita.
    new.perfil_id := old.perfil_id;
    new.data := old.data;
    new.minutos := old.minutos;
    new.motivo := old.motivo;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    if new.status is distinct from old.status then
      new.decidido_por := auth.uid();
      new.decidido_em := now();
    end if;
  end if;
  return new;
end
$$;

create trigger antes_salvar before insert or update on public.ponto_extras_almoco
  for each row execute function privado.antes_salvar_extra_almoco();

alter table public.ponto_extras_almoco enable row level security;
revoke all on public.ponto_extras_almoco from anon, authenticated;
grant all on public.ponto_extras_almoco to service_role;
grant select, insert, update on public.ponto_extras_almoco to authenticated;

create policy "ponto: vê as próprias extras do almoço" on public.ponto_extras_almoco
  for select to authenticated
  using (perfil_id = (select auth.uid()) or privado.gere_ponto());
create policy "ponto: anota extra do almoço" on public.ponto_extras_almoco
  for insert to authenticated
  with check (
    (perfil_id = (select auth.uid())
      and exists (select 1 from public.ponto_funcionarios f
                   where f.perfil_id = (select auth.uid()) and f.ativo))
    or privado.gere_ponto()
  );
create policy "ponto: gestão recusa extra do almoço" on public.ponto_extras_almoco
  for update to authenticated
  using (privado.gere_ponto()) with check (privado.gere_ponto());
