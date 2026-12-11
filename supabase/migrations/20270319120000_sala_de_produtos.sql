-- =============================================================================
-- Sala de produtos (estoque). O técnico pede o material pelo próprio celular,
-- retira na sala com foto, devolve o que sobrou (frasco graduado) e o sistema
-- confere o gasto com o que ele lançou nas O.S.
--
-- Sobe DESATIVADO (chave estoque_ativo = 'nao'): só o Administrador vê a aba
-- Estoque e pode testar. Os técnicos só veem o "Pedido de material" depois que
-- o Administrador ativar.
--
-- O estoque é contado na unidade de controle do produto (mL, g ou un). Um galão
-- de 5 L entra como 5.000 mL; o frasco de 200 mL é só o jeito de levar.
--
-- Toda mudança de estoque é um movimento (entrada, retirada, devolução, contagem).
-- Na sala = soma dos movimentos. Reservado = pedidos ainda não retirados e no
-- prazo. Disponível = na sala − reservado.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Chaves de configuração
-- -----------------------------------------------------------------------------
insert into public.configuracoes (chave, valor, descricao) values
  ('estoque_ativo', 'nao', 'Sala de produtos valendo para os técnicos (sim/nao). Ativado pelo Administrador.'),
  ('estoque_margem', '10', 'Diferença (%) entre o gasto e o lançado nas O.S que gera alerta.'),
  ('estoque_prazo_pedido', '20:00', 'Hora limite, na véspera, para pedir o material (depois fica "fora do prazo").'),
  ('estoque_reserva_ate', '12:00', 'Hora do dia do pedido em que a reserva não retirada volta ao estoque.')
on conflict (chave) do nothing;

-- -----------------------------------------------------------------------------
-- Produto: unidade de controle e mínimo (no mesmo catálogo dos certificados)
-- -----------------------------------------------------------------------------
alter table public.produtos_certificado
  add column estoque_unidade text not null default 'un'
    check (estoque_unidade in ('ml', 'g', 'un')),
  add column estoque_minimo numeric(12, 2) check (estoque_minimo >= 0),
  add column estoque_controla boolean not null default true;

comment on column public.produtos_certificado.estoque_unidade is
  'Unidade em que o estoque é contado: ml, g ou un (unidade).';
comment on column public.produtos_certificado.estoque_minimo is
  'Abaixo deste disponível aparece "comprar". Vazio = sem aviso.';
comment on column public.produtos_certificado.estoque_controla is
  'O produto entra na sala de produtos (pedido, retirada, devolução).';

-- Unidade tirada da quantidade padrão: "100ml" → ml, "50g" / "20g/bl" → g, resto → un.
update public.produtos_certificado
   set estoque_unidade = case
         when quantidade_padrao ~* '\d\s*(ml|l)' then 'ml'
         when quantidade_padrao ~* '\d\s*(g|kg)' then 'g'
         else 'un'
       end;

-- -----------------------------------------------------------------------------
-- Pedidos de material
-- -----------------------------------------------------------------------------
create table public.estoque_pedidos (
  id              uuid primary key default gen_random_uuid(),
  tecnico_id      uuid not null references public.perfis (id),
  -- Dia em que o material vai ser usado (retirado).
  data            date not null,
  status          text not null default 'pedido'
                    check (status in ('pedido', 'retirado', 'devolvido', 'cancelado')),
  fora_do_prazo   boolean not null default false,
  observacao      text check (observacao is null or char_length(observacao) <= 500),
  retirado_em     timestamptz,
  retirada_foto   text,
  retirada_lat    double precision,
  retirada_lng    double precision,
  retirada_precisao integer,
  devolvido_em    timestamptz,
  devolucao_foto  text,
  devolucao_lat   double precision,
  devolucao_lng   double precision,
  devolucao_precisao integer,
  cancelado_em    timestamptz,
  cancelado_por   uuid references public.perfis (id),
  criado_em       timestamptz not null default now(),
  criado_por      uuid references public.perfis (id),
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid references public.perfis (id)
);

comment on table public.estoque_pedidos is 'Pedido de material da sala de produtos (um por técnico e dia).';

-- Um pedido aberto por técnico e dia (cancelados não contam).
create unique index estoque_pedidos_um_por_dia on public.estoque_pedidos (tecnico_id, data)
  where status <> 'cancelado';
create index estoque_pedidos_data_idx on public.estoque_pedidos (data desc, status);

create table public.estoque_pedido_itens (
  id          uuid primary key default gen_random_uuid(),
  pedido_id   uuid not null references public.estoque_pedidos (id) on delete cascade,
  produto_id  uuid not null references public.produtos_certificado (id),
  -- O que o técnico pediu e quanto conseguiu reservar (o resto "faltou").
  pedido      numeric(12, 2) not null check (pedido > 0),
  reservado   numeric(12, 2) not null default 0 check (reservado >= 0),
  retirado    numeric(12, 2) check (retirado >= 0),
  devolvido   numeric(12, 2) check (devolvido >= 0),
  unique (pedido_id, produto_id)
);

create index estoque_pedido_itens_produto_idx on public.estoque_pedido_itens (produto_id);

-- -----------------------------------------------------------------------------
-- Movimentos (o estoque na sala é a soma deles)
-- -----------------------------------------------------------------------------
create table public.estoque_movimentos (
  id          uuid primary key default gen_random_uuid(),
  produto_id  uuid not null references public.produtos_certificado (id),
  tipo        text not null check (tipo in ('entrada', 'retirada', 'devolucao', 'contagem')),
  -- Com sinal: entrada e devolução positivas, retirada negativa, contagem a diferença.
  quantidade  numeric(12, 2) not null,
  -- Na contagem: quanto o sistema tinha e quanto foi contado.
  saldo_antes numeric(12, 2),
  contado     numeric(12, 2),
  pedido_id   uuid references public.estoque_pedidos (id) on delete set null,
  lote        text check (lote is null or char_length(lote) <= 60),
  validade    date,
  observacao  text check (observacao is null or char_length(observacao) <= 500),
  criado_em   timestamptz not null default now(),
  criado_por  uuid references public.perfis (id) default auth.uid()
);

comment on table public.estoque_movimentos is 'Entradas, retiradas, devoluções e contagens da sala de produtos.';

create index estoque_movimentos_produto_idx on public.estoque_movimentos (produto_id, criado_em desc);
create index estoque_movimentos_pedido_idx on public.estoque_movimentos (pedido_id);

-- Carimbo e auditoria (o pedido muda de status; os itens e movimentos só pelas funções).
create trigger carimbar before insert or update on public.estoque_pedidos
  for each row execute function privado.carimbar();
create trigger auditoria after insert or update or delete on public.estoque_pedidos
  for each row execute function privado.registrar_auditoria();

-- -----------------------------------------------------------------------------
-- Permissões: leitura direta; toda escrita passa pelas funções abaixo.
-- -----------------------------------------------------------------------------
alter table public.estoque_pedidos enable row level security;
alter table public.estoque_pedido_itens enable row level security;
alter table public.estoque_movimentos enable row level security;

create policy "estoque: admin vê pedidos, técnico os dele" on public.estoque_pedidos
  for select to authenticated
  using (privado.e_admin() or tecnico_id = (select auth.uid()));

create policy "estoque: itens do pedido visível" on public.estoque_pedido_itens
  for select to authenticated
  using (exists (
    select 1 from public.estoque_pedidos p
     where p.id = pedido_id
       and (privado.e_admin() or p.tecnico_id = (select auth.uid()))
  ));

create policy "estoque: admin vê movimentos" on public.estoque_movimentos
  for select to authenticated
  using (privado.e_admin());

revoke all on public.estoque_pedidos, public.estoque_pedido_itens, public.estoque_movimentos
  from anon, authenticated;
grant select on public.estoque_pedidos, public.estoque_pedido_itens, public.estoque_movimentos
  to authenticated;
grant all on public.estoque_pedidos, public.estoque_pedido_itens, public.estoque_movimentos
  to service_role;

-- O Administrador ajusta unidade, mínimo e se o produto entra na sala.
grant update (estoque_unidade, estoque_minimo, estoque_controla)
  on public.produtos_certificado to authenticated;

-- -----------------------------------------------------------------------------
-- Fotos da retirada e da devolução (pasta do técnico; o Administrador vê todas)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('estoque', 'estoque', false, 5 * 1024 * 1024, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create policy "estoque: envia foto" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'estoque'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "estoque: vê foto" on storage.objects for select to authenticated
  using (
    bucket_id = 'estoque'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or privado.e_admin())
  );

-- =============================================================================
-- Funções
-- =============================================================================

-- Ativo ou não: qualquer usuário logado pode saber.
create function public.estoque_ativo()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(privado.config('estoque_ativo'), 'nao') = 'sim'
$$;

create function public.estoque_definir_ativo(p_ativo boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.e_admin() then
    raise exception 'Só o Administrador ativa a sala de produtos.' using errcode = '42501';
  end if;
  update public.configuracoes
     set valor = case when p_ativo then 'sim' else 'nao' end
   where chave = 'estoque_ativo';
  return p_ativo;
end
$$;

-- Regras (margem, prazo do pedido, hora em que a reserva vence).
create function public.estoque_regras()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ativo', coalesce(privado.config('estoque_ativo'), 'nao') = 'sim',
    'margem', coalesce(privado.config('estoque_margem'), '10')::numeric,
    'prazo_pedido', coalesce(privado.config('estoque_prazo_pedido'), '20:00'),
    'reserva_ate', coalesce(privado.config('estoque_reserva_ate'), '12:00')
  )
$$;

create function public.estoque_definir_regras(p_margem numeric, p_prazo text, p_reserva text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.e_admin() then
    raise exception 'Só o Administrador muda as regras da sala de produtos.' using errcode = '42501';
  end if;
  if p_margem is null or p_margem < 0 or p_margem > 100 then
    raise exception 'A margem precisa estar entre 0 e 100%%.' using errcode = '23514';
  end if;
  if p_prazo !~ '^([01]\d|2[0-3]):[0-5]\d$' or p_reserva !~ '^([01]\d|2[0-3]):[0-5]\d$' then
    raise exception 'Use a hora no formato 20:00.' using errcode = '23514';
  end if;
  update public.configuracoes set valor = rtrim(to_char(p_margem, 'FM990.##'), '.') where chave = 'estoque_margem';
  update public.configuracoes set valor = p_prazo where chave = 'estoque_prazo_pedido';
  update public.configuracoes set valor = p_reserva where chave = 'estoque_reserva_ate';
end
$$;

-- Agora no horário de Brasília.
create function privado.agora_local()
returns timestamp
language sql stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')
$$;

-- A reserva deste pedido ainda vale? (pedido não retirado, até a hora do dia dele)
create function privado.reserva_valendo(p_data date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.agora_local()
         < p_data + coalesce(privado.config('estoque_reserva_ate'), '12:00')::time
$$;

-- Quem pode usar a sala: com ela ativa, qualquer usuário ativo; antes disso só o Administrador.
create function privado.pode_usar_estoque()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select privado.meu_papel() is not null
     and (privado.e_admin() or coalesce(privado.config('estoque_ativo'), 'nao') = 'sim')
$$;

-- Saldo por produto: na sala, reservado e disponível. Os técnicos usam para pedir.
create function public.estoque_saldos()
returns table (
  produto_id uuid,
  nome_comercial text,
  principio_ativo text,
  uso text,
  unidade text,
  minimo numeric,
  controla boolean,
  ativo boolean,
  na_sala numeric,
  reservado numeric,
  disponivel numeric
)
language sql stable security definer
set search_path = ''
as $$
  with sala as (
    select m.produto_id, sum(m.quantidade) q from public.estoque_movimentos m group by 1
  ), res as (
    select i.produto_id, sum(i.reservado) q
      from public.estoque_pedido_itens i
      join public.estoque_pedidos p on p.id = i.pedido_id
     where p.status = 'pedido' and privado.reserva_valendo(p.data)
     group by 1
  )
  select p.id, p.nome_comercial, p.principio_ativo, p.uso, p.estoque_unidade, p.estoque_minimo,
         p.estoque_controla, p.ativo,
         coalesce(s.q, 0), coalesce(r.q, 0), coalesce(s.q, 0) - coalesce(r.q, 0)
    from public.produtos_certificado p
    left join sala s on s.produto_id = p.id
    left join res r on r.produto_id = p.id
   where privado.pode_usar_estoque()
     and (privado.e_admin() or (p.ativo and p.estoque_controla))
   order by coalesce(p.nome_comercial, p.principio_ativo)
$$;

-- Disponível de um produto, sem contar um pedido (o que está sendo alterado).
create function privado.disponivel(p_produto uuid, p_sem_pedido uuid)
returns numeric
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select sum(quantidade) from public.estoque_movimentos where produto_id = p_produto), 0)
       - coalesce((
           select sum(i.reservado)
             from public.estoque_pedido_itens i
             join public.estoque_pedidos p on p.id = i.pedido_id
            where i.produto_id = p_produto
              and p.status = 'pedido'
              and p.id is distinct from p_sem_pedido
              and privado.reserva_valendo(p.data)
         ), 0)
$$;

-- Aviso para o Administrador (não repete com a mesma chave).
create function privado.avisar_admin_estoque(p_chave text, p_titulo text, p_mensagem text, p_link text)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.avisos (papel_destino, tipo, titulo, mensagem, link, chave_unica)
  values ('admin', 'estoque', p_titulo, p_mensagem, p_link, p_chave)
  on conflict (chave_unica) do nothing
$$;

-- -----------------------------------------------------------------------------
-- Pedido: cria ou troca os itens do pedido do técnico para o dia.
-- p_itens = [{"produto_id": "...", "quantidade": 200}, ...]
-- Reserva o que houver disponível; o resto fica como "faltou" e avisa o Administrador.
-- O Administrador pode pedir por outro técnico (p_tecnico).
-- -----------------------------------------------------------------------------
create function public.estoque_fazer_pedido(
  p_data date,
  p_itens jsonb,
  p_observacao text default null,
  p_tecnico uuid default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_tecnico uuid := coalesce(p_tecnico, auth.uid());
  v_pedido public.estoque_pedidos;
  v_item jsonb;
  v_produto uuid;
  v_qtd numeric;
  v_disp numeric;
  v_faltas text[] := '{}';
  v_nome text;
  v_prazo timestamp;
begin
  if not privado.pode_usar_estoque() then
    raise exception 'A sala de produtos ainda não está valendo.' using errcode = '42501';
  end if;
  if v_tecnico <> auth.uid() and not privado.e_admin() then
    raise exception 'Só o Administrador faz pedido para outro técnico.' using errcode = '42501';
  end if;
  if p_data < (privado.agora_local())::date then
    raise exception 'Não dá para pedir material para um dia que já passou.' using errcode = '23514';
  end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Coloque pelo menos um produto no pedido.' using errcode = '23514';
  end if;

  select * into v_pedido from public.estoque_pedidos
   where tecnico_id = v_tecnico and data = p_data and status <> 'cancelado'
   for update;

  if found and v_pedido.status <> 'pedido' then
    raise exception 'Este pedido já foi retirado; não dá mais para mudar.' using errcode = '23514';
  end if;

  v_prazo := (p_data - 1) + coalesce(privado.config('estoque_prazo_pedido'), '20:00')::time;

  if not found then
    insert into public.estoque_pedidos (tecnico_id, data, observacao, fora_do_prazo)
    values (v_tecnico, p_data, nullif(trim(p_observacao), ''), privado.agora_local() > v_prazo)
    returning * into v_pedido;
  else
    update public.estoque_pedidos
       set observacao = nullif(trim(p_observacao), ''),
           fora_do_prazo = fora_do_prazo or privado.agora_local() > v_prazo
     where id = v_pedido.id;
    delete from public.estoque_pedido_itens where pedido_id = v_pedido.id;
  end if;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_produto := (v_item ->> 'produto_id')::uuid;
    v_qtd := round((v_item ->> 'quantidade')::numeric, 2);
    if v_qtd is null or v_qtd <= 0 then continue; end if;
    if not exists (select 1 from public.produtos_certificado
                    where id = v_produto and ativo and estoque_controla) then
      raise exception 'Produto fora da sala de produtos.' using errcode = '23514';
    end if;
    -- Trava o produto para dois pedidos ao mesmo tempo não reservarem o mesmo frasco.
    perform 1 from public.produtos_certificado where id = v_produto for update;
    v_disp := greatest(privado.disponivel(v_produto, v_pedido.id), 0);
    insert into public.estoque_pedido_itens (pedido_id, produto_id, pedido, reservado)
    values (v_pedido.id, v_produto, v_qtd, least(v_qtd, v_disp))
    on conflict (pedido_id, produto_id) do update
      set pedido = public.estoque_pedido_itens.pedido + excluded.pedido,
          reservado = least(public.estoque_pedido_itens.pedido + excluded.pedido, v_disp);
    if v_disp < v_qtd then
      select coalesce(nome_comercial, principio_ativo) into v_nome
        from public.produtos_certificado where id = v_produto;
      v_faltas := v_faltas || v_nome;
    end if;
  end loop;

  if not exists (select 1 from public.estoque_pedido_itens where pedido_id = v_pedido.id) then
    raise exception 'Coloque pelo menos um produto no pedido.' using errcode = '23514';
  end if;

  if cardinality(v_faltas) > 0 then
    select nome into v_nome from public.perfis where id = v_tecnico;
    perform privado.avisar_admin_estoque(
      'estoque-falta-' || v_pedido.id || '-' || extract(epoch from now())::bigint,
      'Faltou produto no pedido de ' || coalesce(v_nome, 'técnico'),
      'Para ' || to_char(p_data, 'DD/MM') || ': ' || array_to_string(v_faltas, ', '),
      '/estoque/pedidos');
  end if;

  return v_pedido.id;
end
$$;

-- Cancelar: o técnico (o dele, antes de retirar) ou o Administrador.
create function public.estoque_cancelar_pedido(p_pedido uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.estoque_pedidos;
begin
  select * into v from public.estoque_pedidos where id = p_pedido for update;
  if not found or (v.tecnico_id <> auth.uid() and not privado.e_admin()) then
    raise exception 'Pedido não encontrado.' using errcode = '42501';
  end if;
  if v.status <> 'pedido' then
    raise exception 'Só dá para cancelar pedido que ainda não foi retirado.' using errcode = '23514';
  end if;
  update public.estoque_pedidos
     set status = 'cancelado', cancelado_em = now(), cancelado_por = auth.uid()
   where id = p_pedido;
end
$$;

-- Passar o pedido (e a reserva) para outro técnico: só o Administrador.
create function public.estoque_passar_pedido(p_pedido uuid, p_tecnico uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.e_admin() then
    raise exception 'Só o Administrador passa um pedido para outro técnico.' using errcode = '42501';
  end if;
  if exists (select 1 from public.estoque_pedidos o, public.estoque_pedidos p
              where p.id = p_pedido and o.tecnico_id = p_tecnico and o.data = p.data
                and o.status <> 'cancelado' and o.id <> p.id) then
    raise exception 'Esse técnico já tem um pedido para o mesmo dia.' using errcode = '23514';
  end if;
  update public.estoque_pedidos set tecnico_id = p_tecnico
   where id = p_pedido and status = 'pedido';
  if not found then
    raise exception 'Só dá para passar pedido que ainda não foi retirado.' using errcode = '23514';
  end if;
end
$$;

-- -----------------------------------------------------------------------------
-- Retirada: o técnico confirma o que pegou (pode ser diferente do pedido),
-- com a foto e a localização. Sai do estoque da sala.
-- p_itens = [{"produto_id": "...", "quantidade": 200}, ...]
-- -----------------------------------------------------------------------------
create function public.estoque_retirar(
  p_pedido uuid,
  p_itens jsonb,
  p_foto text,
  p_lat double precision default null,
  p_lng double precision default null,
  p_precisao integer default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.estoque_pedidos;
  v_item jsonb;
  v_produto uuid;
  v_qtd numeric;
begin
  if not privado.pode_usar_estoque() then
    raise exception 'A sala de produtos ainda não está valendo.' using errcode = '42501';
  end if;
  select * into v from public.estoque_pedidos where id = p_pedido for update;
  if not found or v.tecnico_id <> auth.uid() then
    raise exception 'Este pedido não é seu.' using errcode = '42501';
  end if;
  if v.status <> 'pedido' then
    raise exception 'Este pedido já foi retirado.' using errcode = '23514';
  end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> auth.uid()::text then
    raise exception 'Tire a foto do material na mesa antes de confirmar.' using errcode = '23514';
  end if;

  update public.estoque_pedido_itens set retirado = 0 where pedido_id = p_pedido;

  for v_item in select * from jsonb_array_elements(coalesce(p_itens, '[]')) loop
    v_produto := (v_item ->> 'produto_id')::uuid;
    v_qtd := round((v_item ->> 'quantidade')::numeric, 2);
    if v_qtd is null or v_qtd <= 0 then continue; end if;
    if not exists (select 1 from public.produtos_certificado where id = v_produto and estoque_controla) then
      raise exception 'Produto fora da sala de produtos.' using errcode = '23514';
    end if;
    insert into public.estoque_pedido_itens (pedido_id, produto_id, pedido, reservado, retirado)
    values (p_pedido, v_produto, v_qtd, 0, v_qtd)
    on conflict (pedido_id, produto_id) do update set retirado = excluded.retirado;
    insert into public.estoque_movimentos (produto_id, tipo, quantidade, pedido_id)
    values (v_produto, 'retirada', -v_qtd, p_pedido);
  end loop;

  if not exists (select 1 from public.estoque_pedido_itens where pedido_id = p_pedido and retirado > 0) then
    raise exception 'Coloque a quantidade de pelo menos um produto retirado.' using errcode = '23514';
  end if;

  update public.estoque_pedidos
     set status = 'retirado', retirado_em = now(), retirada_foto = p_foto,
         retirada_lat = p_lat, retirada_lng = p_lng, retirada_precisao = p_precisao
   where id = p_pedido;
end
$$;

-- -----------------------------------------------------------------------------
-- Devolução: o que sobrou (leitura do frasco graduado), com foto. Volta ao estoque.
-- Pode ser zero (gastou tudo), mas a foto é obrigatória.
-- -----------------------------------------------------------------------------
create function public.estoque_devolver(
  p_pedido uuid,
  p_itens jsonb,
  p_foto text,
  p_lat double precision default null,
  p_lng double precision default null,
  p_precisao integer default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.estoque_pedidos;
  v_item jsonb;
  v_produto uuid;
  v_qtd numeric;
  v_retirado numeric;
begin
  if not privado.pode_usar_estoque() then
    raise exception 'A sala de produtos ainda não está valendo.' using errcode = '42501';
  end if;
  select * into v from public.estoque_pedidos where id = p_pedido for update;
  if not found or v.tecnico_id <> auth.uid() then
    raise exception 'Este pedido não é seu.' using errcode = '42501';
  end if;
  if v.status <> 'retirado' then
    raise exception 'A devolução é feita depois da retirada, uma vez só.' using errcode = '23514';
  end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> auth.uid()::text then
    raise exception 'Tire a foto dos frascos mostrando o que sobrou.' using errcode = '23514';
  end if;

  update public.estoque_pedido_itens set devolvido = 0 where pedido_id = p_pedido and retirado > 0;

  for v_item in select * from jsonb_array_elements(coalesce(p_itens, '[]')) loop
    v_produto := (v_item ->> 'produto_id')::uuid;
    v_qtd := round((v_item ->> 'quantidade')::numeric, 2);
    if v_qtd is null or v_qtd <= 0 then continue; end if;
    select retirado into v_retirado from public.estoque_pedido_itens
     where pedido_id = p_pedido and produto_id = v_produto;
    if v_retirado is null or v_qtd > v_retirado then
      raise exception 'A devolução não pode ser maior do que o retirado.' using errcode = '23514';
    end if;
    update public.estoque_pedido_itens set devolvido = v_qtd
     where pedido_id = p_pedido and produto_id = v_produto;
    insert into public.estoque_movimentos (produto_id, tipo, quantidade, pedido_id)
    values (v_produto, 'devolucao', v_qtd, p_pedido);
  end loop;

  update public.estoque_pedidos
     set status = 'devolvido', devolvido_em = now(), devolucao_foto = p_foto,
         devolucao_lat = p_lat, devolucao_lng = p_lng, devolucao_precisao = p_precisao
   where id = p_pedido;
end
$$;

-- -----------------------------------------------------------------------------
-- Administrador: entrada de compra e contagem da sala
-- -----------------------------------------------------------------------------
create function public.estoque_entrada(
  p_produto uuid,
  p_quantidade numeric,
  p_lote text default null,
  p_validade date default null,
  p_observacao text default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not privado.e_admin() then
    raise exception 'Só o Administrador lança entrada no estoque.' using errcode = '42501';
  end if;
  if p_quantidade is null or p_quantidade <= 0 then
    raise exception 'A quantidade da entrada precisa ser maior que zero.' using errcode = '23514';
  end if;
  insert into public.estoque_movimentos (produto_id, tipo, quantidade, lote, validade, observacao)
  values (p_produto, 'entrada', round(p_quantidade, 2), nullif(trim(p_lote), ''), p_validade,
          nullif(trim(p_observacao), ''));
end
$$;

-- p_itens = [{"produto_id": "...", "contado": 4800}, ...]; só os produtos contados.
create function public.estoque_contagem(p_itens jsonb, p_observacao text default null)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_produto uuid;
  v_contado numeric;
  v_saldo numeric;
  v_n integer := 0;
begin
  if not privado.e_admin() then
    raise exception 'Só o Administrador lança a contagem.' using errcode = '42501';
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_itens, '[]')) loop
    v_produto := (v_item ->> 'produto_id')::uuid;
    v_contado := round((v_item ->> 'contado')::numeric, 2);
    if v_contado is null or v_contado < 0 then continue; end if;
    perform 1 from public.produtos_certificado where id = v_produto for update;
    select coalesce(sum(quantidade), 0) into v_saldo
      from public.estoque_movimentos where produto_id = v_produto;
    insert into public.estoque_movimentos
      (produto_id, tipo, quantidade, saldo_antes, contado, observacao)
    values (v_produto, 'contagem', v_contado - v_saldo, v_saldo, v_contado,
            nullif(trim(p_observacao), ''));
    v_n := v_n + 1;
  end loop;
  return v_n;
end
$$;

-- -----------------------------------------------------------------------------
-- Sugestão do pedido: para cada O.S do técnico no dia, o que foi lançado na última
-- O.S concluída do mesmo cliente, local e tipo de serviço. Soma por produto.
-- -----------------------------------------------------------------------------
create function public.estoque_sugestao(p_data date)
returns table (produto_id uuid, quantidade numeric, os integer)
language sql stable security definer
set search_path = ''
as $$
  with minhas as (
    select s.id, s.cliente_id, s.endereco_id, s.tipo_servico_id
      from public.ordens_servico s
      join public.os_operadores o on o.os_id = s.id and o.operador_id = auth.uid()
     where s.data_agendada = p_data
       and s.status in ('agendada', 'em_execucao')
  ), anterior as (
    select m.id as os_id,
           (select a.id from public.ordens_servico a
             where a.cliente_id = m.cliente_id
               and a.endereco_id is not distinct from m.endereco_id
               and a.tipo_servico_id = m.tipo_servico_id
               and a.status in ('concluida', 'conferida')
               and a.data_agendada < p_data
               and exists (select 1 from public.os_produtos x where x.os_id = a.id)
             order by a.data_agendada desc
             limit 1) as anterior_id
      from minhas m
  )
  select x.produto_id,
         sum(case pc.estoque_unidade
               when 'ml' then x.ml
               when 'g' then x.gramas
               else x.unidades
             end) as quantidade,
         count(distinct a.os_id)::integer as os
    from anterior a
    join public.os_produtos x on x.os_id = a.anterior_id
    join public.produtos_certificado pc on pc.id = x.produto_id
   where privado.pode_usar_estoque()
     and pc.ativo and pc.estoque_controla
   group by x.produto_id
  having sum(case pc.estoque_unidade
               when 'ml' then x.ml
               when 'g' then x.gramas
               else x.unidades
             end) > 0
$$;

-- -----------------------------------------------------------------------------
-- Conferência (só o Administrador): por técnico, dia e produto, o que retirou,
-- devolveu, gastou e lançou nas O.S do dia. O.S com mais de um técnico divide
-- o lançado igualmente entre eles.
-- -----------------------------------------------------------------------------
create function public.estoque_conferencia(p_inicio date, p_fim date)
returns table (
  pedido_id uuid,
  data date,
  tecnico_id uuid,
  tecnico text,
  status text,
  produto_id uuid,
  produto text,
  unidade text,
  retirado numeric,
  devolvido numeric,
  gasto numeric,
  lancado numeric,
  diferenca numeric,
  diferenca_pct numeric,
  os_compartilhada boolean
)
language sql stable security definer
set search_path = ''
as $$
  with ped as (
    select p.id, p.data, p.tecnico_id, p.status, i.produto_id,
           coalesce(i.retirado, 0) retirado, coalesce(i.devolvido, 0) devolvido
      from public.estoque_pedidos p
      join public.estoque_pedido_itens i on i.pedido_id = p.id
     where p.data between p_inicio and p_fim
       and p.status in ('retirado', 'devolvido')
       and coalesce(i.retirado, 0) > 0
  ), os_do_dia as (
    select s.id os_id, s.data_agendada, o.operador_id,
           (select count(*) from public.os_operadores o2 where o2.os_id = s.id) n_operadores
      from public.ordens_servico s
      join public.os_operadores o on o.os_id = s.id
     where s.data_agendada between p_inicio and p_fim
       and s.status <> 'cancelada'
  ), lanc as (
    select d.operador_id, d.data_agendada, x.produto_id,
           sum(case pc.estoque_unidade
                 when 'ml' then x.ml
                 when 'g' then x.gramas
                 else x.unidades
               end / d.n_operadores) q,
           bool_or(d.n_operadores > 1) compartilhada
      from os_do_dia d
      join public.os_produtos x on x.os_id = d.os_id
      join public.produtos_certificado pc on pc.id = x.produto_id
     group by 1, 2, 3
  )
  select ped.id, ped.data, ped.tecnico_id, pf.nome, ped.status, ped.produto_id,
         coalesce(pc.nome_comercial, pc.principio_ativo), pc.estoque_unidade,
         ped.retirado,
         case when ped.status = 'devolvido' then ped.devolvido end,
         case when ped.status = 'devolvido' then ped.retirado - ped.devolvido end,
         round(coalesce(l.q, 0), 2),
         case when ped.status = 'devolvido'
              then round(ped.retirado - ped.devolvido - coalesce(l.q, 0), 2) end,
         case when ped.status = 'devolvido' and ped.retirado - ped.devolvido > 0
              then round(100 * (ped.retirado - ped.devolvido - coalesce(l.q, 0))
                         / (ped.retirado - ped.devolvido), 1) end,
         coalesce(l.compartilhada, false)
    from ped
    join public.perfis pf on pf.id = ped.tecnico_id
    join public.produtos_certificado pc on pc.id = ped.produto_id
    left join lanc l on l.operador_id = ped.tecnico_id and l.data_agendada = ped.data
                     and l.produto_id = ped.produto_id
   where privado.e_admin()
   order by ped.data desc, pf.nome, 7
$$;

-- -----------------------------------------------------------------------------
-- Quem pode chamar o quê
-- -----------------------------------------------------------------------------
revoke execute on function
  public.estoque_ativo(), public.estoque_definir_ativo(boolean), public.estoque_regras(),
  public.estoque_definir_regras(numeric, text, text), public.estoque_saldos(),
  public.estoque_fazer_pedido(date, jsonb, text, uuid), public.estoque_cancelar_pedido(uuid),
  public.estoque_passar_pedido(uuid, uuid),
  public.estoque_retirar(uuid, jsonb, text, double precision, double precision, integer),
  public.estoque_devolver(uuid, jsonb, text, double precision, double precision, integer),
  public.estoque_entrada(uuid, numeric, text, date, text), public.estoque_contagem(jsonb, text),
  public.estoque_sugestao(date), public.estoque_conferencia(date, date)
  from public, anon;

grant execute on function
  public.estoque_ativo(), public.estoque_definir_ativo(boolean), public.estoque_regras(),
  public.estoque_definir_regras(numeric, text, text), public.estoque_saldos(),
  public.estoque_fazer_pedido(date, jsonb, text, uuid), public.estoque_cancelar_pedido(uuid),
  public.estoque_passar_pedido(uuid, uuid),
  public.estoque_retirar(uuid, jsonb, text, double precision, double precision, integer),
  public.estoque_devolver(uuid, jsonb, text, double precision, double precision, integer),
  public.estoque_entrada(uuid, numeric, text, date, text), public.estoque_contagem(jsonb, text),
  public.estoque_sugestao(date), public.estoque_conferencia(date, date)
  to authenticated;

revoke execute on function
  privado.agora_local(), privado.reserva_valendo(date), privado.pode_usar_estoque(),
  privado.disponivel(uuid, uuid), privado.avisar_admin_estoque(text, text, text, text)
  from public, anon;
grant execute on function
  privado.agora_local(), privado.reserva_valendo(date), privado.pode_usar_estoque(),
  privado.disponivel(uuid, uuid)
  to authenticated;
