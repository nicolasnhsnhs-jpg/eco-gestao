-- "Para" do envio de certificado/O.S: o último e-mail é por endereço. Desfeito no final.
begin;
insert into public.clientes (id, tipo_pessoa, nome) values
  ('00000000-0000-0000-0000-0000000e0a01', 'PJ', 'Cliente varios enderecos [teste]');
insert into public.enderecos (id, cliente_id, logradouro, cidade, uf) values
  ('00000000-0000-0000-0000-0000000e0b01', '00000000-0000-0000-0000-0000000e0a01', 'Rua 1', 'Esteio', 'RS'),
  ('00000000-0000-0000-0000-0000000e0b02', '00000000-0000-0000-0000-0000000e0a01', 'Rua 2', 'Esteio', 'RS'),
  ('00000000-0000-0000-0000-0000000e0b03', '00000000-0000-0000-0000-0000000e0a01', 'Rua 3', 'Esteio', 'RS');
insert into public.ordens_servico (id, cliente_id, endereco_id, tipo_servico_id, data_agendada)
select v.id::uuid, '00000000-0000-0000-0000-0000000e0a01', v.e::uuid,
       (select id from public.tipos_servico limit 1), current_date
  from (values ('00000000-0000-0000-0000-0000000e0c01', '00000000-0000-0000-0000-0000000e0b01'),
               ('00000000-0000-0000-0000-0000000e0c02', '00000000-0000-0000-0000-0000000e0b02')) v(id, e);
insert into public.emails_enviados (setor, tipo, cliente_id, para, assunto, os_ids, enviado_em) values
  ('administrativo', 'os', '00000000-0000-0000-0000-0000000e0a01', 'um@x.com', 'a',
   '{00000000-0000-0000-0000-0000000e0c01}', now() - interval '2 days'),
  ('administrativo', 'os', '00000000-0000-0000-0000-0000000e0a01', 'dois@x.com', 'b',
   '{00000000-0000-0000-0000-0000000e0c02}', now() - interval '1 day');
do $$ declare c uuid := '00000000-0000-0000-0000-0000000e0a01'; begin
  assert public.ultimo_envio_documentos(c, '00000000-0000-0000-0000-0000000e0b01') = 'um@x.com', 'endereço 1';
  assert public.ultimo_envio_documentos(c, '00000000-0000-0000-0000-0000000e0b02') = 'dois@x.com', 'endereço 2';
  assert public.ultimo_envio_documentos(c, '00000000-0000-0000-0000-0000000e0b03') is null,
    'endereço sem envio não pega o e-mail de outro';
end $$;
-- O certificado enviado depois passa na frente, só no endereço dele.
insert into public.certificados (numero, titulo, servico_descrito, data_execucao, cliente_id, endereco_id, tipo_servico_id,
                                 enviado_em, enviado_para)
values ('', 'TESTE', 'TESTE', current_date, '00000000-0000-0000-0000-0000000e0a01', '00000000-0000-0000-0000-0000000e0b01',
        (select id from public.tipos_servico limit 1), now(), 'novo@x.com');
do $$ declare c uuid := '00000000-0000-0000-0000-0000000e0a01'; begin
  assert public.ultimo_envio_documentos(c, '00000000-0000-0000-0000-0000000e0b01') = 'novo@x.com', 'certificado';
  assert public.ultimo_envio_documentos(c, '00000000-0000-0000-0000-0000000e0b02') = 'dois@x.com', 'outro não muda';
end $$;
-- Com um endereço só, vale qualquer envio do cliente.
update public.enderecos set ativo = false where id in
  ('00000000-0000-0000-0000-0000000e0b01', '00000000-0000-0000-0000-0000000e0b02');
do $$ begin
  assert public.ultimo_envio_documentos('00000000-0000-0000-0000-0000000e0a01',
    '00000000-0000-0000-0000-0000000e0b03') = 'novo@x.com', 'um endereço só';
end $$;
select 'ultimo_envio_documentos: ok' as resultado;
rollback;
