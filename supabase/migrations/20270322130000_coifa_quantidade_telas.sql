-- =============================================================================
-- Coifa: o técnico informa na OS quantas telas a coifa tem ("Tem telas?" Sim e a
-- quantidade). A quantidade volta para o cadastro da coifa (pontos_controle) e
-- para as OS ainda agendadas dela: a próxima execução já vem com o número e o
-- técnico só confere. Antes a maioria das coifas ficava com 0 telas.
-- =============================================================================

grant update (quantidade_telas) on public.os_pontos to authenticated;

create or replace function privado.fixar_quantidade_telas()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.tipo <> 'coifa' or new.ponto_id is null
     or new.quantidade_telas is not distinct from old.quantidade_telas
     or new.quantidade_telas is null then
    return null;
  end if;
  update public.pontos_controle
     set quantidade_telas = new.quantidade_telas
   where id = new.ponto_id and quantidade_telas is distinct from new.quantidade_telas;
  update public.os_pontos p
     set quantidade_telas = new.quantidade_telas
    from public.ordens_servico o
   where p.ponto_id = new.ponto_id and p.id <> new.id and o.id = p.os_id
     and o.status = 'agendada'
     and p.quantidade_telas is distinct from new.quantidade_telas;
  return null;
end
$$;

revoke execute on function privado.fixar_quantidade_telas() from public;

create trigger fixar_quantidade_telas
  after update of quantidade_telas on public.os_pontos
  for each row execute function privado.fixar_quantidade_telas();
