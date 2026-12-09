-- =============================================================================
-- Licitações do ramo (pedido de 09/12/2026, no lugar do Disklicit).
--
-- A Edge Function "licitacoes" lê no PNCP (Portal Nacional de Contratações
-- Públicas, API pública de consulta) as contratações da UF da unidade com proposta
-- aberta e guarda as que têm no objeto alguma palavra de public.licitacoes_palavras.
-- Pela Lei 14.133 todo órgão publica no PNCP; o Portal de Compras Públicas, o
-- Pregão Banrisul, a BLL, o Compras.gov etc. mandam para lá sozinhos.
--
-- A API do PNCP é lenta (10 a 30 s por página de 50) e barra quem pede rápido
-- (HTTP 429). Por isso a busca anda uma página por vez: uma volta por dia, que
-- começa às 6h (Brasília) e fica pronta por volta das 7h; o pg_cron chama a função
-- a cada 5 minutos enquanto ela anda. Onde parou fica em public.licitacoes_busca.
--
-- Quem vê e mexe: SÓ o Administrador (papel admin). Nem o ADM principal, nem o
-- financeiro. Por isso o aviso vai para cada admin pelo id (o aviso com
-- papel_destino 'admin' também aparece para o financeiro).
--
-- A chamada automática usa o endereço da função "drive" (Vault drive_funcao_url)
-- trocando o nome, ou o segredo licitacoes_funcao_url se existir. A senha da
-- chamada (licitacoes_segredo) é criada aqui.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Palavras do ramo (editáveis na tela). A comparação é sem acento, sem
-- maiúsculas e sem apóstrofo ("caixa d'água" encontra "CAIXAS D'AGUA").
-- -----------------------------------------------------------------------------

create table public.licitacoes_palavras (
  id         uuid primary key default gen_random_uuid(),
  palavra    text not null check (char_length(btrim(palavra)) between 3 and 80),
  criado_em  timestamptz not null default now(),
  criado_por uuid references public.perfis (id) default auth.uid()
);

create unique index licitacoes_palavras_unica on public.licitacoes_palavras (privado.sem_acento(btrim(palavra)));

comment on table public.licitacoes_palavras is
  'Palavras que fazem uma licitação do PNCP entrar na aba Licitações (trecho do objeto).';

alter table public.licitacoes_palavras enable row level security;
revoke all on public.licitacoes_palavras from anon, authenticated;
grant select, insert, delete on public.licitacoes_palavras to authenticated;
grant all on public.licitacoes_palavras to service_role;

create policy "licitações: só o admin vê as palavras" on public.licitacoes_palavras
  for select to authenticated using (privado.e_admin());
create policy "licitações: só o admin inclui palavras" on public.licitacoes_palavras
  for insert to authenticated with check (privado.e_admin());
create policy "licitações: só o admin tira palavras" on public.licitacoes_palavras
  for delete to authenticated using (privado.e_admin());

-- Os serviços dos modelos de proposta (src/features/propostas/modelos.ts).
insert into public.licitacoes_palavras (palavra, criado_por) values
  ('dedetiza', null),
  ('desinsetiza', null),
  ('desratiza', null),
  ('descupiniza', null),
  ('controle de pragas', null),
  ('pragas urbanas', null),
  ('controle de vetores', null),
  ('controle de roedores', null),
  ('controle de insetos', null),
  ('armadilha luminosa', null),
  ('marimbondo', null),
  ('enxame', null),
  ('sanitizacao', null),
  ('caixa d''água', null),
  ('caixas d''água', null),
  ('limpeza de reservatório', null),
  ('higienização de reservatório', null),
  ('desinfecção de reservatório', null),
  ('potabilidade', null),
  ('análise de água', null),
  ('análises de água', null),
  ('coleta de água', null),
  ('limpeza de bebedouro', null),
  ('higienização de bebedouro', null),
  ('limpeza de ar condicionado', null),
  ('higienização de ar condicionado', null),
  ('limpeza de aparelhos de ar', null),
  ('coifa', null),
  ('limpeza de exaustor', null),
  ('limpeza de dutos', null),
  ('limpeza de forro', null),
  ('limpeza de ralo', null),
  ('fossa', null),
  ('sumidouro', null),
  ('caixa de gordura', null),
  ('caixas de gordura', null),
  ('limpa fossa', null),
  ('sucção', null),
  ('desentupimento', null),
  ('desobstrução', null),
  ('hidrojateamento', null),
  ('hidrojato', null),
  ('limpeza de tanque', null);

-- -----------------------------------------------------------------------------
-- Licitações encontradas
-- -----------------------------------------------------------------------------

create table public.licitacoes (
  id                   uuid primary key default gen_random_uuid(),
  -- Identificador do PNCP (ex.: 87612826000190-1-000123/2026).
  numero_controle_pncp text not null unique,
  orgao                text not null default '',
  orgao_cnpj           text not null default '',
  unidade              text not null default '',
  municipio            text not null default '',
  uf                   text not null default '',
  modalidade           text not null default '',
  numero               text not null default '',
  processo             text not null default '',
  objeto               text not null default '',
  informacao           text not null default '',
  valor_estimado       numeric(16, 2),
  registro_precos      boolean not null default false,
  situacao_pncp        text not null default '',
  publicada_em         timestamptz,
  abertura_proposta    timestamptz,
  encerramento_proposta timestamptz,
  -- Portal onde se participa (Portal de Compras Públicas, Banrisul, BLL...).
  link_origem          text not null default '',
  -- Página no PNCP (edital e anexos).
  link_pncp            text not null default '',
  -- Palavras que fizeram a licitação entrar.
  palavras             text[] not null default '{}',
  -- O que o Administrador decidiu.
  situacao             text not null default 'nova'
                       check (situacao in ('nova', 'participar', 'participei', 'descartada')),
  observacao           text not null default '' check (char_length(observacao) <= 1000),
  -- Resumo do pregão escrito pelo Administrador (ou colado da IA dele), por assunto:
  -- {"objeto": "...", "valores": "...", "pagamento": "..."} (ver src/features/licitacoes/resumo.ts).
  resumo               jsonb not null default '{}'::jsonb
                       check (jsonb_typeof(resumo) = 'object' and pg_column_size(resumo) <= 200000),
  resumo_em            timestamptz,
  situacao_em          timestamptz,
  situacao_por         uuid references public.perfis (id),
  encontrada_em        timestamptz not null default now(),
  atualizada_em        timestamptz not null default now(),
  dados                jsonb not null default '{}'::jsonb
);

comment on table public.licitacoes is
  'Licitações do ramo achadas no PNCP pela função "licitacoes". Só o Administrador vê.';

create index licitacoes_encerramento_idx on public.licitacoes (encerramento_proposta desc);
create index licitacoes_encontrada_idx on public.licitacoes (encontrada_em desc);

create function privado.antes_situacao_licitacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.situacao is distinct from old.situacao then
    new.situacao_em := now();
    new.situacao_por := auth.uid();
  end if;
  if new.resumo is distinct from old.resumo then
    new.resumo_em := now();
  end if;
  return new;
end
$$;

create trigger antes_situacao before update on public.licitacoes
  for each row execute function privado.antes_situacao_licitacao();

alter table public.licitacoes enable row level security;
revoke all on public.licitacoes from anon, authenticated;
grant select on public.licitacoes to authenticated;
grant update (situacao, observacao, resumo) on public.licitacoes to authenticated;
grant all on public.licitacoes to service_role;

create policy "licitações: só o admin vê" on public.licitacoes
  for select to authenticated using (privado.e_admin());
create policy "licitações: só o admin marca" on public.licitacoes
  for update to authenticated using (privado.e_admin()) with check (privado.e_admin());

-- -----------------------------------------------------------------------------
-- Documentos do pregão (anexados pelo Administrador para rever no dia da disputa:
-- edital, termo de referência, planilha, certidões...). Bucket privado
-- "licitacoes", caminho <licitacao_id>/<uuid>-<nome>.
-- -----------------------------------------------------------------------------

create table public.licitacoes_documentos (
  id           uuid primary key default gen_random_uuid(),
  licitacao_id uuid not null references public.licitacoes (id) on delete cascade,
  caminho      text not null unique,
  nome_arquivo text not null,
  tamanho      bigint,
  descricao    text not null default '' check (char_length(descricao) <= 200),
  criado_em    timestamptz not null default now(),
  criado_por   uuid references public.perfis (id) default auth.uid()
);

create index licitacoes_documentos_licitacao_idx on public.licitacoes_documentos (licitacao_id);

alter table public.licitacoes_documentos enable row level security;
revoke all on public.licitacoes_documentos from anon, authenticated;
grant select, insert, delete on public.licitacoes_documentos to authenticated;
grant update (descricao) on public.licitacoes_documentos to authenticated;
grant all on public.licitacoes_documentos to service_role;

create policy "licitações: só o admin vê os documentos" on public.licitacoes_documentos
  for select to authenticated using (privado.e_admin());
create policy "licitações: só o admin anexa" on public.licitacoes_documentos
  for insert to authenticated with check (privado.e_admin());
create policy "licitações: só o admin altera a descrição" on public.licitacoes_documentos
  for update to authenticated using (privado.e_admin()) with check (privado.e_admin());
create policy "licitações: só o admin tira documentos" on public.licitacoes_documentos
  for delete to authenticated using (privado.e_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('licitacoes', 'licitacoes', false, 50 * 1024 * 1024,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
              'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.ms-excel',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'application/vnd.oasis.opendocument.text',
              'application/vnd.oasis.opendocument.spreadsheet',
              'application/zip', 'application/x-zip-compressed', 'text/plain'])
on conflict (id) do nothing;

create policy "licitações: admin baixa arquivo" on storage.objects for select to authenticated
  using (bucket_id = 'licitacoes' and privado.e_admin());
create policy "licitações: admin envia arquivo" on storage.objects for insert to authenticated
  with check (bucket_id = 'licitacoes' and privado.e_admin());
create policy "licitações: admin apaga arquivo" on storage.objects for delete to authenticated
  using (bucket_id = 'licitacoes' and privado.e_admin());

-- -----------------------------------------------------------------------------
-- Onde a busca parou (uma linha só)
-- -----------------------------------------------------------------------------

create table public.licitacoes_busca (
  id                 int primary key default 1 check (id = 1),
  -- Volta em andamento: próxima página a ler (null = parada, esperando a próxima volta).
  proxima_pagina     int,
  total_paginas      int,
  lidas              int not null default 0,
  ciclo_iniciado_em  timestamptz,
  ciclo_concluido_em timestamptz,
  -- Trava para duas chamadas não lerem a mesma página ao mesmo tempo.
  rodando_desde      timestamptz,
  ultimo_erro        text,
  erro_em            timestamptz,
  atualizado_em      timestamptz not null default now()
);

insert into public.licitacoes_busca (id) values (1);

alter table public.licitacoes_busca enable row level security;
revoke all on public.licitacoes_busca from anon, authenticated;
grant select on public.licitacoes_busca to authenticated;
grant all on public.licitacoes_busca to service_role;

create policy "licitações: só o admin vê a busca" on public.licitacoes_busca
  for select to authenticated using (privado.e_admin());

-- -----------------------------------------------------------------------------
-- Aviso: um por volta, para cada Administrador ativo
-- -----------------------------------------------------------------------------

create function public.licitacoes_avisar(p_novas int, p_chave text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if coalesce(p_novas, 0) <= 0 then
    return;
  end if;
  insert into public.avisos (destinatario_id, tipo, titulo, mensagem, link, chave_unica)
  select p.id, 'licitacao',
         case when p_novas = 1 then '1 licitação nova do ramo'
              else p_novas || ' licitações novas do ramo' end,
         'Achadas no PNCP. Veja o prazo da proposta e entre no portal para participar.',
         '/licitacoes',
         'licitacoes:' || p_chave || ':' || p.id
    from public.perfis p
   where p.ativo and p.papel = 'admin'
  on conflict (chave_unica) do nothing;
end
$$;

revoke execute on function public.licitacoes_avisar(int, text) from public, anon, authenticated;
grant execute on function public.licitacoes_avisar(int, text) to service_role;

-- -----------------------------------------------------------------------------
-- Senha da chamada automática
-- -----------------------------------------------------------------------------

select vault.create_secret(
  replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  'licitacoes_segredo'
)
where not exists (select 1 from vault.secrets where name = 'licitacoes_segredo');

create function public.licitacoes_segredo_confere(p_segredo text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_segredo and coalesce(p_segredo, '') <> ''
       from vault.decrypted_secrets where name = 'licitacoes_segredo'),
    false)
$$;

revoke execute on function public.licitacoes_segredo_confere(text) from public, anon, authenticated;
grant execute on function public.licitacoes_segredo_confere(text) to service_role;

-- -----------------------------------------------------------------------------
-- Passo automático: a cada 5 minutos, só chama a função quando há o que fazer
-- -----------------------------------------------------------------------------

create function privado.licitacoes_passo_automatico()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_busca public.licitacoes_busca;
  v_url text;
  v_segredo text;
begin
  select * into v_busca from public.licitacoes_busca where id = 1;
  if v_busca.rodando_desde is not null and v_busca.rodando_desde > now() - interval '4 minutes' then
    return;
  end if;
  -- Sem volta andando: só começa outra se a de hoje (a partir das 6h de Brasília)
  -- ainda não começou.
  if v_busca.proxima_pagina is null
     and v_busca.ciclo_iniciado_em is not null
     and v_busca.ciclo_iniciado_em >= ((now() at time zone 'America/Sao_Paulo')::date + time '06:00')
                                      at time zone 'America/Sao_Paulo' then
    return;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'licitacoes_funcao_url';
  if coalesce(v_url, '') = '' then
    select replace(decrypted_secret, '/functions/v1/drive', '/functions/v1/licitacoes') into v_url
      from vault.decrypted_secrets where name = 'drive_funcao_url';
  end if;
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name = 'licitacoes_segredo';
  if coalesce(v_url, '') not like '%/functions/v1/licitacoes' or coalesce(v_segredo, '') = '' then
    return;
  end if;

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-licitacoes-segredo', v_segredo),
    body := jsonb_build_object('acao', 'automatica'),
    timeout_milliseconds := 10000
  );
end
$$;

revoke execute on function privado.licitacoes_passo_automatico() from public, anon, authenticated;

-- Das 6h às 11h55 de Brasília (9h às 14h55 UTC), a cada 5 minutos: a volta do dia
-- começa às 6h e termina por volta das 7h (aviso pronto para quem chega). Se o PNCP
-- estiver fora do ar, continua tentando até o fim da manhã.
select cron.schedule('licitacoes-passo', '*/5 9-14 * * *',
  $$select privado.licitacoes_passo_automatico()$$);
