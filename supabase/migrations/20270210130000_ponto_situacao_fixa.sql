-- =============================================================================
-- Caixa d'água "sem acesso" ou "desativada" (pedido de 28/11/2026, Perto: caixa
-- AFGD sem acesso desde 2021).
--
-- O reservatório continua cadastrado na O.S salva e aparece em toda OS, mas já
-- marcado como "Sem acesso" ou "Desativado", com a observação fixa (ex.: "sem
-- acesso desde 2021"). O técnico não precisa limpar (grava não limpo, fica fora do
-- certificado); se um dia conseguir acesso, toca em "Desfazer" e limpa.
--
--   pontos_controle.situacao_fixa   'sem_acesso' | 'desativado' (null = em uso)
--   pontos_controle.observacao_fixa (já existia) o texto que vai junto
--   os_pontos.nao_realizado         ganha os valores 'sem_acesso' e 'desativado'
--
-- Quem copia o cadastro para a OS não muda: um gatilho no insert de os_pontos
-- aplica a situação; mudar a situação no cadastro atualiza as OS ainda abertas.
-- =============================================================================

alter table public.pontos_controle
  add column situacao_fixa text check (situacao_fixa in ('sem_acesso', 'desativado'));

comment on column public.pontos_controle.situacao_fixa is
  'Item fora de uso que continua listado: sem_acesso ou desativado (texto em observacao_fixa).';

grant update (situacao_fixa) on public.pontos_controle to authenticated;

alter table public.os_pontos drop constraint os_pontos_nao_realizado_check;
alter table public.os_pontos add constraint os_pontos_nao_realizado_check check (
  nao_realizado in ('nao_realizado', 'outra_visita', 'sem_acesso', 'desativado')
);

-- Cópia para a OS: o item já entra marcado.
create or replace function privado.aplicar_situacao_fixa()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_situacao text;
  v_obs      text;
begin
  if new.ponto_id is null or new.nao_realizado is not null then
    return new;
  end if;
  select c.situacao_fixa, c.observacao_fixa into v_situacao, v_obs
    from public.pontos_controle c where c.id = new.ponto_id;
  if v_situacao is not null then
    new.nao_realizado := v_situacao;
    new.limpo := false;
    new.observacao := coalesce(nullif(btrim(new.observacao), ''), v_obs);
  end if;
  return new;
end
$$;

revoke execute on function privado.aplicar_situacao_fixa() from public;

create trigger aplicar_situacao_fixa before insert on public.os_pontos
  for each row execute function privado.aplicar_situacao_fixa();

-- Mudou no cadastro: vale também para as OS que ainda não foram concluídas, desde
-- que o técnico não tenha respondido o item.
create or replace function privado.propagar_situacao_fixa()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.situacao_fixa is not distinct from old.situacao_fixa
     and new.observacao_fixa is not distinct from old.observacao_fixa then
    return new;
  end if;
  update public.os_pontos p
     set nao_realizado = new.situacao_fixa,
         limpo = case when new.situacao_fixa is null then null else false end,
         observacao = case
           when new.situacao_fixa is null then
             case when p.observacao is not distinct from old.observacao_fixa then null else p.observacao end
           when nullif(btrim(p.observacao), '') is null
             or p.observacao is not distinct from old.observacao_fixa then new.observacao_fixa
           else p.observacao end
    from public.ordens_servico s
   where p.ponto_id = new.id
     and s.id = p.os_id
     and s.status in ('rascunho', 'agendada', 'em_execucao')
     and (p.nao_realizado in ('sem_acesso', 'desativado')
          or (p.nao_realizado is null and p.limpo is null));
  return new;
end
$$;

revoke execute on function privado.propagar_situacao_fixa() from public;

create trigger propagar_situacao_fixa after update of situacao_fixa, observacao_fixa
  on public.pontos_controle
  for each row execute function privado.propagar_situacao_fixa();
