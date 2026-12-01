-- Multas: botão "Avisar motorista". Quem cuida das multas (Administrador / ADM principal)
-- escolhe o usuário do sistema que provavelmente dirigia e ele recebe na aba Avisos do
-- app: "Você tomou uma multa: confirme com o administrador", com os dados da multa.
-- A multa guarda para quem e quando foi avisado. Avisar de novo (outra pessoa ou a
-- mesma) reabre o aviso.

alter table public.multas
  add column avisado_para uuid references public.perfis (id) on delete set null,
  add column avisado_em   timestamptz;

comment on column public.multas.avisado_para is
  'Usuário avisado pelo botão "Avisar motorista" (aviso na aba Avisos do app dele).';

create function public.multas_avisar_motorista(p_multa uuid, p_usuario uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  m        public.multas;
  v_placa  text;
  v_nome   text;
  v_valor  text;
  v_msg    text;
begin
  if not privado.ve_multas() then
    raise exception 'Só o Administrador e o ADM principal avisam sobre multas.' using errcode = '42501';
  end if;

  select * into m from public.multas where id = p_multa;
  if not found then
    raise exception 'Multa não encontrada.' using errcode = 'P0002';
  end if;

  select p.nome into v_nome from public.perfis p where p.id = p_usuario and p.ativo;
  if v_nome is null then
    raise exception 'Usuário não encontrado ou inativo.' using errcode = 'P0002';
  end if;

  select coalesce(v.sigla || ' · ', '') || v.placa into v_placa
    from public.veiculos v where v.id = m.veiculo_id;

  if coalesce(m.valor, 0) > 0 then
    v_valor := 'R$ ' || replace(replace(replace(
      to_char(m.valor, 'FM999,999,990.00'), ',', 'X'), '.', ','), 'X', '.');
  end if;

  v_msg := concat_ws(E'\n',
    coalesce(v_placa, 'Veículo') || ' · ' || coalesce(to_char(m.data_infracao, 'DD/MM/YYYY'), '')
      || case when m.hora <> '' then ' às ' || m.hora else '' end,
    nullif(m.descricao, ''),
    case when m.local <> '' then 'Local: ' || m.local end,
    nullif(concat_ws(' · ', v_valor,
      case when coalesce(m.pontuacao, 0) > 0 then m.pontuacao || ' pontos na CNH' end), ''),
    'Pelo registro do escritório, você estava com este veículo. Fale com o administrador para confirmar quem dirigia.'
  );

  insert into public.avisos (destinatario_id, tipo, titulo, mensagem, chave_unica)
  values (p_usuario, 'multa_motorista', 'Você tomou uma multa: confirme com o administrador',
          v_msg, 'multa_motorista:' || p_multa || ':' || p_usuario)
  on conflict (chave_unica) do update
     set titulo = excluded.titulo,
         mensagem = excluded.mensagem,
         lido_em = null,
         resolvido_em = null,
         criado_em = now();

  update public.multas
     set avisado_para = p_usuario,
         avisado_em = now()
   where id = p_multa;
end
$$;

revoke execute on function public.multas_avisar_motorista(uuid, uuid) from public, anon;
grant execute on function public.multas_avisar_motorista(uuid, uuid) to authenticated;
