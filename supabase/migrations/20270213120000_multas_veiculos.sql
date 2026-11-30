-- =============================================================================
-- Multas dos veículos (pedido de 30/11/2026; por ora só no RS).
--
-- O veículo (tabela veiculos, a mesma da agenda e da OS) ganha o Renavam em
-- public.multas_veiculos. Com placa + Renavam, a Edge Function "multas" consulta o Detran-RS pela Infosimples (segredo
-- INFOSIMPLES_TOKEN) e grava cada infração em public.multas:
--   - todo dia útil de manhã (pg_cron), e pelo botão "Consultar agora";
--   - multa nova vira aviso para o Administrador e o ADM principal;
--   - o técnico provável sai da agenda do dia (veículo da linha x técnicos);
--   - a multa que some da consulta (paga/baixada) fica marcada, não é apagada.
--
-- Quem vê e mexe: só o Administrador e o ADM principal. Quem grava as multas é a
-- função (chave secreta); a tela só anota condutor indicado, data e observação.
--
-- Para ligar a consulta automática num projeto, grave no Vault (SQL Editor):
--   select vault.create_secret('https://<projeto>.supabase.co/functions/v1/multas', 'multas_funcao_url');
--   select vault.create_secret('<senha qualquer, longa>', 'multas_segredo');
-- Sem esses dois, nada é chamado sozinho (o botão continua funcionando).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Quem pode: Administrador ou ADM principal
-- -----------------------------------------------------------------------------

create function privado.ve_multas()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.e_admin() or privado.e_adm_principal()
$$;

revoke execute on function privado.ve_multas() from public;
grant execute on function privado.ve_multas() to authenticated;

-- -----------------------------------------------------------------------------
-- Renavam e situação da consulta de cada veículo (tabela à parte: o operador lê
-- public.veiculos, mas não precisa ver o Renavam)
-- -----------------------------------------------------------------------------

create table public.multas_veiculos (
  veiculo_id     uuid primary key references public.veiculos (id) on delete cascade,
  renavam        text not null check (renavam ~ '^[0-9]{9,11}$'),
  consultado_em  timestamptz,
  -- Erro da última consulta (ex.: "Renavam não confere"); null quando deu certo.
  erro           text,
  criado_em      timestamptz not null default now(),
  criado_por     uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id)
);

comment on table public.multas_veiculos is
  'Renavam dos veículos que entram na consulta de multas, e a última consulta.';

create trigger carimbar before insert or update on public.multas_veiculos
  for each row execute function privado.carimbar();

alter table public.multas_veiculos enable row level security;
revoke all on public.multas_veiculos from anon, authenticated;
grant select, insert, delete on public.multas_veiculos to authenticated;
grant update (renavam, erro) on public.multas_veiculos to authenticated;
grant all on public.multas_veiculos to service_role;

create policy "multas: admin e ADM principal veem o Renavam" on public.multas_veiculos
  for select to authenticated using (privado.ve_multas());
create policy "multas: admin e ADM principal cadastram o Renavam" on public.multas_veiculos
  for insert to authenticated with check (privado.ve_multas());
create policy "multas: admin e ADM principal alteram o Renavam" on public.multas_veiculos
  for update to authenticated using (privado.ve_multas()) with check (privado.ve_multas());
create policy "multas: admin e ADM principal tiram o veículo da consulta" on public.multas_veiculos
  for delete to authenticated using (privado.ve_multas());

-- -----------------------------------------------------------------------------
-- Multas
-- -----------------------------------------------------------------------------

create table public.multas (
  id                  uuid primary key default gen_random_uuid(),
  veiculo_id          uuid not null references public.veiculos (id) on delete cascade,
  -- Identifica a mesma infração entre uma consulta e outra (série + data + hora + código).
  chave               text not null,
  serie               text not null default '',
  codigo_infracao     text not null default '',
  codigo_orgao        text not null default '',
  uf                  text not null default '',
  descricao           text not null default '',
  data_infracao       date,
  hora                text not null default '',
  local               text not null default '',
  pontuacao           int,
  valor               numeric(12, 2),
  situacao            text not null default '',
  -- Prazo para indicar o condutor, quando o Detran informa.
  limite_condutor     date,
  -- Quem estava na linha da agenda daquele dia com este veículo (sugestão).
  tecnicos_provaveis  text not null default '',
  -- Anotações de quem cuida (a indicação é feita no gov.br ou no papel).
  condutor            text not null default '',
  indicado_em         date,
  observacao          text not null default '',
  vista_em            timestamptz,
  encontrada_em       timestamptz not null default now(),
  atualizada_em       timestamptz not null default now(),
  -- Saiu da consulta do Detran (paga ou baixada). Volta a null se reaparecer.
  saiu_em             timestamptz,
  dados               jsonb not null default '{}'::jsonb,
  constraint multas_chave_unica unique (veiculo_id, chave),
  constraint multas_condutor_tamanho check (char_length(condutor) <= 120),
  constraint multas_observacao_tamanho check (char_length(observacao) <= 1000)
);

comment on table public.multas is
  'Multas dos veículos, gravadas pela função "multas" (consulta ao Detran pela Infosimples).';

create index multas_veiculo_idx on public.multas (veiculo_id);
create index multas_data_idx on public.multas (data_infracao desc);

alter table public.multas enable row level security;
revoke all on public.multas from anon, authenticated;
grant select on public.multas to authenticated;
grant update (condutor, indicado_em, observacao, vista_em) on public.multas to authenticated;
grant all on public.multas to service_role;

create policy "multas: admin e ADM principal veem" on public.multas for select to authenticated
  using (privado.ve_multas());
create policy "multas: admin e ADM principal anotam" on public.multas for update to authenticated
  using (privado.ve_multas()) with check (privado.ve_multas());

-- Cada consulta feita (para conferir o gasto e os erros).
create table public.multas_consultas (
  id           uuid primary key default gen_random_uuid(),
  veiculo_id   uuid references public.veiculos (id) on delete set null,
  placa        text not null,
  feita_em     timestamptz not null default now(),
  automatica   boolean not null default false,
  feita_por    uuid references public.perfis (id),
  codigo       int,
  mensagem     text not null default '',
  encontradas  int not null default 0,
  novas        int not null default 0,
  preco        numeric(10, 2)
);

create index multas_consultas_feita_idx on public.multas_consultas (feita_em desc);

alter table public.multas_consultas enable row level security;
revoke all on public.multas_consultas from anon, authenticated;
grant select on public.multas_consultas to authenticated;
grant all on public.multas_consultas to service_role;

create policy "multas: admin e ADM principal veem as consultas" on public.multas_consultas
  for select to authenticated using (privado.ve_multas());

-- -----------------------------------------------------------------------------
-- Técnico provável: as linhas da agenda daquele dia com o veículo (pela sigla)
-- -----------------------------------------------------------------------------

create function privado.tecnicos_do_veiculo_no_dia(p_veiculo uuid, p_data date)
returns text
language sql stable security definer
set search_path = ''
as $$
  select coalesce(string_agg(distinct t.nome, ', ' order by t.nome), '')
    from public.veiculos v
    join public.agenda_veiculos av
      on av.codigo = v.sigla or privado.placa_normalizada(av.placa) = v.placa
    join public.agenda_itens it on it.data = p_data and upper(btrim(it.veiculo)) = av.codigo
    join public.agenda_tecnicos t on t.numero = any (it.tecnicos)
   where v.id = p_veiculo
$$;

revoke execute on function privado.tecnicos_do_veiculo_no_dia(uuid, date) from public, anon, authenticated;

create function privado.antes_salvar_multa()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.data_infracao is not null
     and (tg_op = 'INSERT' or new.data_infracao is distinct from old.data_infracao
          or new.tecnicos_provaveis = '') then
    new.tecnicos_provaveis := privado.tecnicos_do_veiculo_no_dia(new.veiculo_id, new.data_infracao);
  end if;
  return new;
end
$$;

create trigger antes_salvar before insert or update on public.multas
  for each row execute function privado.antes_salvar_multa();

-- -----------------------------------------------------------------------------
-- Aviso de multa nova: Administrador (perfil) e cada ADM principal
-- -----------------------------------------------------------------------------

create function privado.avisar_multa_nova()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_placa text;
  v_titulo text;
  v_mensagem text;
begin
  select coalesce(v.sigla || ' · ', '') || v.placa into v_placa
    from public.veiculos v where v.id = new.veiculo_id;
  v_titulo := 'Multa nova: ' || coalesce(v_placa, 'veículo');
  v_mensagem := concat_ws(' · ',
    nullif(new.descricao, ''),
    to_char(new.data_infracao, 'DD/MM/YYYY'),
    case when new.valor is not null
         then 'R$ ' || replace(to_char(new.valor, 'FM999999990.00'), '.', ',') end,
    case when new.limite_condutor is not null
         then 'indicar condutor até ' || to_char(new.limite_condutor, 'DD/MM/YYYY') end);

  insert into public.avisos (papel_destino, tipo, titulo, mensagem, link, chave_unica)
  values ('admin', 'multa', v_titulo, v_mensagem, '/multas', 'multa:' || new.id)
  on conflict (chave_unica) do nothing;

  insert into public.avisos (destinatario_id, tipo, titulo, mensagem, link, chave_unica)
  select p.id, 'multa', v_titulo, v_mensagem, '/multas', 'multa:' || new.id || ':' || p.id
    from public.perfis p
   where p.ativo and p.papel = 'administrativo' and p.adm_principal
  on conflict (chave_unica) do nothing;
  return new;
end
$$;

create trigger avisar_multa_nova after insert on public.multas
  for each row execute function privado.avisar_multa_nova();

-- -----------------------------------------------------------------------------
-- A função confere a senha da chamada automática (só com a chave secreta)
-- -----------------------------------------------------------------------------

create function public.multas_segredo_confere(p_segredo text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_segredo and coalesce(p_segredo, '') <> ''
       from vault.decrypted_secrets where name = 'multas_segredo'),
    false)
$$;

revoke execute on function public.multas_segredo_confere(text) from public, anon, authenticated;
grant execute on function public.multas_segredo_confere(text) to service_role;

-- -----------------------------------------------------------------------------
-- Consulta automática: dias úteis, 7h15 (horário de Brasília = 10h15 UTC)
-- -----------------------------------------------------------------------------

create function privado.multas_consulta_automatica()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_url text;
  v_segredo text;
begin
  if not exists (select 1 from public.multas_veiculos mv join public.veiculos v on v.id = mv.veiculo_id where v.ativo) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'multas_funcao_url';
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name = 'multas_segredo';
  if coalesce(v_url, '') = '' or coalesce(v_segredo, '') = '' then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-multas-segredo', v_segredo),
    body := jsonb_build_object('acao', 'automatica'),
    timeout_milliseconds := 10000
  );
end
$$;

revoke execute on function privado.multas_consulta_automatica() from public, anon, authenticated;

select cron.schedule('multas-consulta-automatica', '15 10 * * 1-5',
  $$select privado.multas_consulta_automatica()$$);
