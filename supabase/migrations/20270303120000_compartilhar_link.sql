-- =============================================================================
-- Compartilhar O.S, PET e PT por link (pedido de 03/12/2026).
--
-- Botão "Compartilhar" no cabeçalho: gera um link /c/<código> que abre sem login,
-- só para ver (para o cliente acompanhar). Mostra o mesmo que o operador vê e vai
-- atualizando conforme o celular do operador envia (se ele estiver sem internet,
-- fica "em execução" e completa quando o sinal voltar).
--
--   public.compartilhamentos              código ↔ O.S ou permissão; um link ativo por
--                                         documento (gerar de novo devolve o mesmo)
--   public.compartilhar(tipo, alvo)       operador da O.S / técnico da permissão /
--                                         escritório gera (ou pega) o link
--   public.desativar_compartilhamento     escritório desliga o link
--   public.ver_compartilhado(codigo)      leitura pública (anon): devolve o retrato
-- =============================================================================

create table public.compartilhamentos (
  codigo         text primary key,
  tipo           text not null check (tipo in ('os', 'permissao')),
  alvo_id        uuid not null,
  criado_por     uuid references public.perfis (id),
  criado_em      timestamptz not null default now(),
  desativado_em  timestamptz,
  desativado_por uuid references public.perfis (id)
);

comment on table public.compartilhamentos is 'Links públicos (só leitura) de O.S, PET e PT para o cliente acompanhar.';

create unique index compartilhamentos_ativo_idx on public.compartilhamentos (tipo, alvo_id)
  where desativado_em is null;
create index compartilhamentos_criado_por_idx on public.compartilhamentos (criado_por);
create index compartilhamentos_desativado_por_idx on public.compartilhamentos (desativado_por);

alter table public.compartilhamentos enable row level security;
-- Ninguém lê a tabela direto: só pelas funções.
revoke all on public.compartilhamentos from anon, authenticated;
grant all on public.compartilhamentos to service_role;

create trigger auditoria after insert or update or delete on public.compartilhamentos
  for each row execute function privado.registrar_auditoria();

-- Quem pode gerar/ver o link de um documento.
create or replace function privado.pode_compartilhar(p_tipo text, p_alvo uuid)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_cliente uuid;
begin
  if p_tipo = 'os' then
    select s.cliente_id into v_cliente from public.ordens_servico s where s.id = p_alvo;
    if not found then return false; end if;
    return privado.os_e_minha(p_alvo)
        or (privado.pode_gerir_os() and privado.pode_ver_cliente(v_cliente));
  elsif p_tipo = 'permissao' then
    select a.cliente_id into v_cliente from public.permissoes_trabalho a where a.id = p_alvo;
    if not found then return false; end if;
    return privado.permissao_e_minha(p_alvo)
        or (privado.pode_gerir_os() and privado.pode_ver_cliente(v_cliente));
  end if;
  return false;
end
$$;

revoke execute on function privado.pode_compartilhar(text, uuid) from public;

create or replace function public.compartilhar(tipo text, alvo uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_codigo text;
begin
  if not privado.pode_compartilhar(compartilhar.tipo, compartilhar.alvo) then
    raise exception 'Documento não encontrado.' using errcode = 'P0002';
  end if;
  select c.codigo into v_codigo from public.compartilhamentos c
   where c.tipo = compartilhar.tipo and c.alvo_id = compartilhar.alvo and c.desativado_em is null;
  if found then
    return v_codigo;
  end if;
  -- 2 UUIDs aleatórios = 244 bits: impossível de adivinhar.
  v_codigo := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.compartilhamentos (codigo, tipo, alvo_id, criado_por)
  values (v_codigo, compartilhar.tipo, compartilhar.alvo, (select auth.uid()))
  on conflict do nothing;
  if not found then
    -- Outro aparelho gerou ao mesmo tempo: usa o dele.
    select c.codigo into v_codigo from public.compartilhamentos c
     where c.tipo = compartilhar.tipo and c.alvo_id = compartilhar.alvo and c.desativado_em is null;
  end if;
  return v_codigo;
end
$$;

revoke execute on function public.compartilhar(text, uuid) from public, anon;
grant execute on function public.compartilhar(text, uuid) to authenticated;

create or replace function public.desativar_compartilhamento(tipo text, alvo uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not (privado.pode_gerir_os() and privado.pode_compartilhar(desativar_compartilhamento.tipo,
                                                                desativar_compartilhamento.alvo)) then
    raise exception 'Só o escritório desativa o link.' using errcode = '42501';
  end if;
  update public.compartilhamentos c
     set desativado_em = now(), desativado_por = (select auth.uid())
   where c.tipo = desativar_compartilhamento.tipo and c.alvo_id = desativar_compartilhamento.alvo
     and c.desativado_em is null;
end
$$;

revoke execute on function public.desativar_compartilhamento(text, uuid) from public, anon;
grant execute on function public.desativar_compartilhamento(text, uuid) to authenticated;

-- Leitura pública. Só o necessário para acompanhar (sem contatos, sem ids internos).
create or replace function public.ver_compartilhado(codigo text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_c   public.compartilhamentos;
  v_ret jsonb;
begin
  if codigo is null or char_length(codigo) <> 64 then
    return null;
  end if;
  select * into v_c from public.compartilhamentos c
   where c.codigo = ver_compartilhado.codigo and c.desativado_em is null;
  if not found then
    return null;
  end if;

  if v_c.tipo = 'permissao' then
    select jsonb_build_object(
             'tipo', 'permissao',
             'permissao', to_jsonb(a) - array['cliente_id', 'endereco_id', 'criado_por',
                                              'atualizado_por', 'motivo_cancelamento'],
             'participantes', coalesce((
               select jsonb_agg(jsonb_build_object('nome', p.nome, 'funcao', p.funcao,
                                                   'ordem', p.ordem, 'assinada_em', p.assinada_em)
                                order by p.ordem)
                 from public.permissao_participantes p where p.permissao_id = a.id), '[]'),
             'atualizado_em', a.atualizado_em)
      into v_ret
      from public.permissoes_trabalho a where a.id = v_c.alvo_id;
    return v_ret;
  end if;

  select jsonb_build_object(
           'tipo', 'os',
           'os', jsonb_build_object(
             'numero', s.numero, 'status', s.status, 'data_agendada', s.data_agendada,
             'hora_agendada', s.hora_agendada, 'concluida_em', s.concluida_em,
             'descricao', s.descricao, 'treinamento', s.treinamento,
             'servico', t.nome, 'formulario', t.formulario_os,
             'cliente', jsonb_build_object(
               'nome', coalesce(nullif(s.ficha_cliente ->> 'nome_fantasia', ''), s.ficha_cliente ->> 'nome'),
               'razao_social', s.ficha_cliente ->> 'razao_social',
               'unidade', s.ficha_cliente -> 'unidade')),
           'operadores', coalesce((
             select jsonb_agg(f.nome order by f.nome)
               from public.os_operadores o join public.perfis f on f.id = o.operador_id
              where o.os_id = s.id), '[]'),
           'execucao', (
             select jsonb_build_object(
                      'data', e.data, 'hora_chegada', e.hora_chegada, 'hora_inicio', e.hora_inicio,
                      'hora_termino', e.hora_termino, 'hora_saida', e.hora_saida,
                      'resultado', e.resultado, 'observacoes', e.observacoes,
                      'nao_realizado', e.nao_realizado, 'motivo_nao_realizado', e.motivo_nao_realizado,
                      'responsavel_nome', e.responsavel_nome, 'responsavel_setor', e.responsavel_setor,
                      'checklist', e.checklist, 'atualizado_em', e.atualizado_em)
               from public.os_execucao e where e.os_id = s.id),
           'pontos', coalesce((
             select jsonb_agg(
                      (to_jsonb(p) - array['id', 'os_id', 'ponto_id', 'criado_por', 'atualizado_por',
                                           'criado_em'])
                      || jsonb_build_object('conferido', p.atualizado_em > p.criado_em + interval '2 seconds')
                      order by p.numero)
               from public.os_pontos p where p.os_id = s.id and p.incluido_na_execucao), '[]'),
           'produtos', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'principio_ativo', x.principio_ativo, 'nome_comercial', x.nome_comercial,
                      'forma', x.forma, 'gramas', x.gramas, 'ml', x.ml, 'unidades', x.unidades)
                      order by x.criado_em)
               from public.os_produtos x where x.os_id = s.id), '[]'),
           'insetos', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'praga', i.praga, 'area', i.area, 'procedimento', i.procedimento,
                      'principio_ativo', i.principio_ativo, 'quantidade', i.quantidade)
                      order by i.criado_em)
               from public.os_insetos i where i.os_id = s.id), '[]'),
           'atualizado_em', greatest(
             s.atualizado_em,
             (select e.atualizado_em from public.os_execucao e where e.os_id = s.id),
             (select max(p.atualizado_em) from public.os_pontos p where p.os_id = s.id),
             (select max(x.atualizado_em) from public.os_produtos x where x.os_id = s.id)))
    into v_ret
    from public.ordens_servico s
    join public.tipos_servico t on t.id = s.tipo_servico_id
   where s.id = v_c.alvo_id and s.status <> 'cancelada';
  return v_ret;
end
$$;

revoke execute on function public.ver_compartilhado(text) from public;
grant execute on function public.ver_compartilhado(text) to anon, authenticated;
