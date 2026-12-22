-- Envio de certificado e de O.S ao cliente: o "Para" vem com o último e-mail usado NAQUELE
-- endereço (pedido do ADM, 22/12/2026). Antes vinha o último do cliente, e quem tem dezenas
-- de endereços com contatos diferentes recebia a sugestão do endereço errado.
--
-- O endereço vem do certificado ou da primeira O.S do e-mail (a que dá o local ao e-mail).
-- Cliente com um endereço só: vale qualquer envio dele. Endereço sem envio: null (a tela usa
-- o e-mail do cadastro). Roda com a permissão de quem chama.
create function public.ultimo_envio_documentos(p_cliente_id uuid, p_endereco_id uuid default null)
returns text
language sql stable security invoker
set search_path = ''
as $$
  with envios as (
    select c.enviado_para as para, c.enviado_em, c.endereco_id
      from public.certificados c
     where c.cliente_id = p_cliente_id and c.enviado_em is not null
    union all
    select e.para, e.enviado_em, o.endereco_id
      from public.emails_enviados e
      join public.ordens_servico o on o.id = e.os_ids[1]
     where e.cliente_id = p_cliente_id and e.setor = 'administrativo' and e.tipo = 'os'
  )
  select trim(v.para)
    from envios v
   where nullif(trim(v.para), '') is not null
     and (v.endereco_id is not distinct from p_endereco_id
          or (select count(*) from public.enderecos d
               where d.cliente_id = p_cliente_id and d.ativo) <= 1)
   order by v.enviado_em desc
   limit 1
$$;

revoke execute on function public.ultimo_envio_documentos(uuid, uuid) from public, anon;
grant execute on function public.ultimo_envio_documentos(uuid, uuid) to authenticated;
