-- Ponto: dia "Conferido". Batidas fora da janela de 5 minutos do horário (ou rosto que
-- não confere) deixam o dia amarelo com "Conferir"; o administrativo confere (a hora está
-- certa) ou ajusta (ajuste registrado). O amarelo some quando o dia é conferido.

create table public.ponto_conferencias (
  perfil_id     uuid not null references public.perfis (id) on delete cascade,
  data          date not null,
  observacao    text not null default '',
  conferido_por uuid references public.perfis (id),
  conferido_em  timestamptz not null default now(),
  primary key (perfil_id, data)
);

create function privado.antes_salvar_conferencia_ponto()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.conferido_por := auth.uid();
  new.conferido_em := now();
  return new;
end
$$;

create trigger antes_salvar before insert or update on public.ponto_conferencias
  for each row execute function privado.antes_salvar_conferencia_ponto();

alter table public.ponto_conferencias enable row level security;
revoke all on public.ponto_conferencias from anon, authenticated;
grant select, insert, update, delete on public.ponto_conferencias to authenticated;
grant all on public.ponto_conferencias to service_role;

create policy "ponto: gestão vê conferências" on public.ponto_conferencias for select to authenticated
  using (privado.gere_ponto());
create policy "ponto: gestão confere" on public.ponto_conferencias for insert to authenticated
  with check (privado.gere_ponto());
create policy "ponto: gestão altera conferência" on public.ponto_conferencias for update to authenticated
  using (privado.gere_ponto()) with check (privado.gere_ponto());
create policy "ponto: gestão desfaz conferência" on public.ponto_conferencias for delete to authenticated
  using (privado.gere_ponto());
