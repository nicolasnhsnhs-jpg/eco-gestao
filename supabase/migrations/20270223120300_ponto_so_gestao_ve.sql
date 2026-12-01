-- Ponto: o funcionário não vê os próprios horários no app. Na hora da batida ele só
-- recebe a confirmação ("Ponto registrado às 08:02"); no fim do mês recebe o espelho
-- para assinar. Quem vê e ajusta: Administrador, Financeiro e ADM principal.
-- (As batidas continuam imutáveis e todo ajuste fica registrado.)

create or replace function privado.gere_ponto()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.tem_acesso_total()
      or exists (select 1 from public.perfis p
                  where p.id = (select auth.uid()) and p.ativo
                    and p.papel = 'administrativo' and p.adm_principal)
$$;

drop policy "ponto: vê as próprias batidas" on public.ponto_marcacoes;
create policy "ponto: gestão vê as batidas" on public.ponto_marcacoes for select to authenticated
  using (privado.gere_ponto());

drop policy "ponto: vê os próprios ajustes" on public.ponto_ajustes;
create policy "ponto: gestão vê os ajustes" on public.ponto_ajustes for select to authenticated
  using (privado.gere_ponto());

drop policy "ponto: vê selfie" on storage.objects;
create policy "ponto: gestão vê selfie" on storage.objects for select to authenticated
  using (bucket_id = 'ponto' and privado.gere_ponto());

-- Quantas batidas a pessoa já tem hoje (só o número: o botão diz "Entrada", "Saída"...).
create function public.ponto_quantas_hoje(p_perfil uuid default null)
returns int
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(p_perfil, auth.uid());
begin
  if v_perfil <> auth.uid() and not (privado.e_aparelho_ponto() or privado.gere_ponto()) then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  return (select count(*)::int from public.ponto_marcacoes
           where perfil_id = v_perfil
             and data = (now() at time zone 'America/Sao_Paulo')::date);
end
$$;

revoke execute on function public.ponto_quantas_hoje(uuid) from public, anon;
grant execute on function public.ponto_quantas_hoje(uuid) to authenticated;
