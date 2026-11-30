-- Multas: a primeira consulta de um veículo traz o histórico inteiro do Detran,
-- inclusive as já pagas. Multa paga não gera aviso; valor 0 (ainda sem valor) não
-- aparece na mensagem. O Detran-RS não informa o prazo de indicar o condutor: multa
-- com pontos que aparece até 60 dias depois da infração ganha prazo estimado de 30 dias
-- (a tela calcula igual, a partir de encontrada_em).

create or replace function privado.avisar_multa_nova()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_placa text;
  v_titulo text;
  v_mensagem text;
begin
  if coalesce(new.situacao, '') ~* '^\s*paga' then
    return new;
  end if;

  select coalesce(v.sigla || ' · ', '') || v.placa into v_placa
    from public.veiculos v where v.id = new.veiculo_id;
  v_titulo := 'Multa nova: ' || coalesce(v_placa, 'veículo');
  v_mensagem := concat_ws(' · ',
    nullif(new.descricao, ''),
    to_char(new.data_infracao, 'DD/MM/YYYY'),
    case when new.valor > 0
         then 'R$ ' || replace(to_char(new.valor, 'FM999999990.00'), '.', ',') end,
    case when new.limite_condutor is not null
         then 'indicar condutor até ' || to_char(new.limite_condutor, 'DD/MM/YYYY')
         when coalesce(new.pontuacao, 0) > 0
          and new.data_infracao >= (new.encontrada_em at time zone 'America/Sao_Paulo')::date - 60
         then 'indicar condutor até ~' || to_char(
                (new.encontrada_em at time zone 'America/Sao_Paulo')::date + 30, 'DD/MM/YYYY')
              || ' (estimado)' end);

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
