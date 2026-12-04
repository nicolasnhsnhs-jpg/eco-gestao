-- =============================================================================
-- Compartilhar O.S (pedido de 04/12/2026): o link mostra a O.S completa, com o que o
-- técnico já preencheu e o que ainda falta (a mesma lista do "concluir",
-- privado.pendencias_os), quem já assinou e as fotos (antes, depois e da O.S) assim
-- que sobem do celular.
--
-- Fotos: o bucket "arquivos" é privado. Quem abre o link (sem login) só consegue
-- baixar as fotos de uma O.S com link ativo; o caminho só é conhecido pelo próprio
-- link. Desativou o link → as fotos deixam de abrir.
--
-- Corrige também: os pontos só apareciam se tivessem entrado durante a execução
-- (filtro em incluido_na_execucao); agora vêm todos os pontos da O.S.
-- =============================================================================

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
                      'operador_nome', e.operador_nome,
                      'sem_acompanhamento', e.sem_acompanhamento,
                      'ninguem_para_assinar', e.ninguem_para_assinar,
                      'assinou_operador', e.assinatura_operador_id is not null,
                      'assinou_cliente', e.assinatura_cliente_id is not null,
                      'checklist', e.checklist, 'atualizado_em', e.atualizado_em)
               from public.os_execucao e where e.os_id = s.id),
           'pontos', coalesce((
             select jsonb_agg(
                      (to_jsonb(p) - array['id', 'os_id', 'ponto_id', 'criado_por', 'atualizado_por',
                                           'criado_em'])
                      || jsonb_build_object('conferido', p.atualizado_em > p.criado_em + interval '2 seconds')
                      order by p.numero)
               from public.os_pontos p where p.os_id = s.id), '[]'),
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
           -- O que ainda falta o técnico preencher (a mesma regra do concluir).
           'pendencias', case when s.status in ('agendada', 'em_execucao')
                              then to_jsonb(privado.pendencias_os(s.id)) else '[]'::jsonb end,
           'fotos', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'caminho', a.caminho_storage, 'categoria', a.categoria,
                      'descricao', a.descricao, 'criado_em', a.criado_em)
                      order by a.criado_em)
               from public.arquivos a
              where a.os_id = s.id and a.categoria in ('foto_antes', 'foto_depois', 'foto_os')), '[]'),
           'atualizado_em', greatest(
             s.atualizado_em,
             (select e.atualizado_em from public.os_execucao e where e.os_id = s.id),
             (select max(p.atualizado_em) from public.os_pontos p where p.os_id = s.id),
             (select max(x.atualizado_em) from public.os_produtos x where x.os_id = s.id),
             (select max(a.criado_em) from public.arquivos a where a.os_id = s.id)))
    into v_ret
    from public.ordens_servico s
    join public.tipos_servico t on t.id = s.tipo_servico_id
   where s.id = v_c.alvo_id and s.status <> 'cancelada';
  return v_ret;
end
$$;

revoke execute on function public.ver_compartilhado(text) from public;
grant execute on function public.ver_compartilhado(text) to anon, authenticated;

-- A foto é de uma O.S com link ativo (para a política do storage, também sem login).
create or replace function public.foto_compartilhada(caminho text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.arquivos a
      join public.compartilhamentos c
        on c.tipo = 'os' and c.alvo_id = a.os_id and c.desativado_em is null
      join public.ordens_servico s on s.id = a.os_id and s.status <> 'cancelada'
     where a.caminho_storage = foto_compartilhada.caminho
       and a.categoria in ('foto_antes', 'foto_depois', 'foto_os'));
$$;

revoke execute on function public.foto_compartilhada(text) from public;
grant execute on function public.foto_compartilhada(text) to anon, authenticated;

drop policy if exists "fotos da O.S compartilhada por link" on storage.objects;
create policy "fotos da O.S compartilhada por link" on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'arquivos' and public.foto_compartilhada(name));
