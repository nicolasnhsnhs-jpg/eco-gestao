-- Enviar documentação: os serviços agendados (de hoje em diante) do cliente, para anexar
-- o envio a um deles (data e técnicos da O.S). Também abre uma O.S pelo id (?os= vindo
-- da tela da O.S). Quem manda a documentação (SAC, vendedor) pode não ver as O.S: aqui vê
-- só o necessário, e só de cliente que pode ver.
create function public.documentacao_servicos_agendados(p_cliente uuid, p_os uuid default null)
returns table (
  id uuid, numero text, data_agendada date, hora_agendada time, servico text, local text,
  cliente_id uuid, cliente_nome text, operadores uuid[]
)
language sql stable security definer
set search_path = ''
as $$
  select s.id, s.numero, s.data_agendada, s.hora_agendada, t.nome,
         nullif(concat_ws(' - ', e.apelido, e.logradouro), ''),
         s.cliente_id,
         coalesce(nullif(c.nome_fantasia, ''), c.nome),
         coalesce((select array_agg(o.operador_id) from public.os_operadores o where o.os_id = s.id), '{}')
    from public.ordens_servico s
    join public.clientes c on c.id = s.cliente_id
    join public.tipos_servico t on t.id = s.tipo_servico_id
    left join public.enderecos e on e.id = s.endereco_id
   where privado.ve_documentacao(true)
     and privado.pode_ver_cliente(s.cliente_id)
     and not s.treinamento
     and (
       (p_os is not null and s.id = p_os)
       or (p_os is null and s.cliente_id = p_cliente
           and s.status in ('agendada', 'em_execucao')
           and s.data_agendada >= privado.hoje())
     )
   order by s.data_agendada, s.hora_agendada nulls last
   limit 50
$$;

revoke execute on function public.documentacao_servicos_agendados(uuid, uuid) from public, anon;
grant execute on function public.documentacao_servicos_agendados(uuid, uuid) to authenticated;
