-- =============================================================================
-- Tipos de serviço próprios para "Limpeza de exaustores" (antes era feita como
-- limpeza de coifa) e "Hidrojateamento" (antes era feito como desentupimento).
--
-- Os dois usam a O.S genérica: o escritório descreve o serviço, o técnico conta o
-- que foi feito e manda as fotos de antes e depois. A coifa continua com o
-- formulário próprio (uma linha por coifa cadastrada no cliente).
--
-- Exaustores: semestral, com certificado, como a coifa.
-- Hidrojateamento: já existia no catálogo (20261103120100), sem repetição; aqui só
-- garante que está ativo e que pede fotos de antes e depois.
-- =============================================================================

insert into public.tipos_servico (nome, periodicidade_meses_padrao, tipo_vencimento, fotos_antes_depois, formulario_os)
select 'Limpeza de exaustores', 6, 'certificado', true, 'generico'
 where not exists (select 1 from public.tipos_servico where nome = 'Limpeza de exaustores');

insert into public.tipos_servico (nome, periodicidade_meses_padrao, tipo_vencimento, fotos_antes_depois, formulario_os)
select 'Hidrojateamento', null, null, true, 'generico'
 where not exists (select 1 from public.tipos_servico where nome = 'Hidrojateamento');

update public.tipos_servico
   set ativo = true, fotos_antes_depois = true
 where nome = 'Hidrojateamento';
