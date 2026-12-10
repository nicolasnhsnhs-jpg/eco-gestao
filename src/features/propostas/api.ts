import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Database, Json, Tables, TablesInsert, TablesUpdate } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import { etapasDaProposta } from './etapas'

/*
 * Propostas: o banco decide quem vê o quê (Admin/Financeiro: todas;
 * vendedor: as dele e as dos clientes dele; recepção: nenhuma).
 */

export type StatusProposta = Database['public']['Enums']['status_proposta']
/** Status + "expirada", calculada pelo banco (enviada e depois da validade). */
export type SituacaoProposta = StatusProposta | 'expirada'
export type ItemProposta = Tables<'proposta_itens'>

export const NOME_SITUACAO_PROPOSTA: Record<SituacaoProposta, string> = {
  enviada: 'Enviada',
  expirada: 'Expirada',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
}

export const COR_SITUACAO_PROPOSTA = {
  enviada: 'cinza',
  expirada: 'alerta',
  aprovada: 'verde',
  recusada: 'perigo',
} as const satisfies Record<SituacaoProposta, string>

/** Horário de execução: "08:30:00" → "08:30" */
export const horaCurta = (hora: string | null | undefined) => (hora ? hora.slice(0, 5) : '')

const RELACOES = `
  cliente:clientes(id, nome, nome_fantasia, vendedor_responsavel_id),
  vendedor:perfis!propostas_vendedor_id_fkey(id, nome),
  endereco:enderecos(id, apelido, logradouro, numero, cidade, uf)
`

/** Da 2ª etapa em diante (a 1ª é execucao_data/hora): veja etapas.ts. */
const ETAPAS = 'etapas:proposta_etapas(etapa, data, hora)'

export function usePropostas(filtro: { clienteId?: string } = {}) {
  return useQuery({
    queryKey: ['propostas', 'lista', filtro],
    queryFn: async () => {
      let consulta = supabase
        .from('v_propostas')
        .select(`*, ${RELACOES}, ${ETAPAS}`)
        .order('data_envio', { ascending: false })
        .order('numero', { ascending: false })
        .limit(300)
      if (filtro.clienteId) consulta = consulta.eq('cliente_id', filtro.clienteId)
      const { data, error } = await consulta
      if (error) throw error
      return data
    },
  })
}

export type PropostaResumo = NonNullable<ReturnType<typeof usePropostas>['data']>[number]

/** A proposta inteira, com os itens (a mesma consulta da tela da proposta). */
export async function buscarProposta(id: string) {
  const { data, error } = await supabase
    .from('v_propostas')
    .select(`*, ${RELACOES}, itens:proposta_itens(*, tipo:tipos_servico(id, nome)), ${ETAPAS}`)
    .eq('id', id)
    .order('ordem', { referencedTable: 'proposta_itens' })
    .maybeSingle()
  if (error) throw error
  return data
}

export function useProposta(id: string | undefined) {
  return useQuery({
    queryKey: ['propostas', 'uma', id],
    enabled: !!id,
    queryFn: () => buscarProposta(id!),
  })
}

export type PropostaCompleta = NonNullable<ReturnType<typeof useProposta>['data']>

const CAMPOS_PAGAMENTO =
  'prazo_pagamento_dias, prazos_pagamento, condicao_pagamento, cartao_parcelas, cartao_juros'

/**
 * O que a proposta nova do cliente puxa das anteriores (sem mexer no cadastro):
 *  - fixo: o pagamento da proposta mais recente marcada "fixo para os próximos";
 *  - contato: o "A/C" da proposta mais recente.
 * `excluir` tira a própria proposta quando ela está sendo editada.
 */
export function useAnterioresDoCliente(clienteId: string | undefined, excluir?: string) {
  return useQuery({
    queryKey: ['propostas', 'anteriores-do-cliente', clienteId, excluir],
    enabled: !!clienteId,
    queryFn: async () => {
      let fixo = supabase
        .from('propostas')
        .select(CAMPOS_PAGAMENTO)
        .eq('cliente_id', clienteId!)
        .eq('pagamento_fixo', true)
        .order('criado_em', { ascending: false })
        .limit(1)
      let contato = supabase
        .from('propostas')
        .select('contato_nome, contato_telefone, contato_email')
        .eq('cliente_id', clienteId!)
        .order('criado_em', { ascending: false })
        .limit(1)
      if (excluir) {
        fixo = fixo.neq('id', excluir)
        contato = contato.neq('id', excluir)
      }
      const [f, c] = await Promise.all([fixo.maybeSingle(), contato.maybeSingle()])
      if (f.error) throw f.error
      if (c.error) throw c.error
      return { fixo: f.data, contato: c.data }
    },
  })
}

export type PagamentoFixo = NonNullable<
  NonNullable<ReturnType<typeof useAnterioresDoCliente>['data']>['fixo']
>

function useAtualizarPropostas() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['propostas'] })
    void queryClient.invalidateQueries({ queryKey: ['avisos'] })
  }
}

type ItemNovo = Omit<TablesInsert<'proposta_itens'>, 'proposta_id' | 'id'>

/**
 * Salva a proposta e substitui os itens. A troca dos itens é feita por uma função
 * do banco, de uma vez só (tudo ou nada); o banco recalcula o total.
 */
export function useSalvarProposta() {
  const atualizar = useAtualizarPropostas()
  return useMutation({
    mutationFn: async ({
      id,
      dados,
      itens,
    }: {
      id?: string
      dados: TablesInsert<'propostas'>
      itens: ItemNovo[]
    }) => {
      let propostaId = id
      if (id) {
        const { error } = await supabase.from('propostas').update(dados).eq('id', id)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('propostas').insert(dados).select('id').single()
        if (error) throw error
        propostaId = data.id
      }
      const { error: erroItens } = await supabase.rpc('salvar_itens_proposta', {
        proposta: propostaId!,
        itens: itens as unknown as Json,
      })
      if (erroItens) throw erroItens
      return propostaId!
    },
    onSuccess: atualizar,
  })
}

export function useResponderProposta(id: string) {
  const atualizar = useAtualizarPropostas()
  return useMutation({
    mutationFn: async ({
      etapas,
      ...dados
    }: Pick<
      TablesUpdate<'propostas'>,
      'status' | 'motivo_recusa' | 'execucao_data' | 'execucao_hora'
    > & {
      /** Da 2ª etapa em diante; vazio = uma etapa só. Ausente = não mexe nas etapas. */
      etapas?: { data: string; hora: string | null }[]
    }) => {
      const { error } = await supabase.from('propostas').update(dados).eq('id', id)
      if (error) throw error
      if (etapas) {
        const r = await supabase.rpc('salvar_etapas_proposta', {
          proposta: id,
          etapas: etapas as unknown as Json,
        })
        if (r.error) throw r.error
      }
    },
    onSuccess: atualizar,
  })
}

/**
 * Aprovadas com execução marcada entre dois dias (inclusive), uma linha por etapa
 * que cai no período, na ordem do dia e do horário: é onde o ADM vê o que precisa
 * virar ordem de serviço.
 */
export function usePropostasAgendadas(de: string, ate: string) {
  return useQuery({
    queryKey: ['propostas', 'agendadas', de, ate],
    queryFn: async () => {
      const campos = `*, ${RELACOES}, itens:proposta_itens(id, descricao, ordem), ${ETAPAS}`
      // Propostas com a 1ª etapa no período e as que têm outra etapa nele.
      const [primeira, outras] = await Promise.all([
        supabase
          .from('v_propostas')
          .select(campos)
          .eq('status', 'aprovada')
          .gte('execucao_data', de)
          .lte('execucao_data', ate)
          .order('ordem', { referencedTable: 'proposta_itens' }),
        supabase.from('proposta_etapas').select('proposta_id').gte('data', de).lte('data', ate),
      ])
      if (primeira.error) throw primeira.error
      if (outras.error) throw outras.error
      const propostas = primeira.data
      const faltam = [...new Set(outras.data.map((e) => e.proposta_id))].filter(
        (id) => !propostas.some((p) => p.id === id),
      )
      if (faltam.length) {
        const r = await supabase
          .from('v_propostas')
          .select(campos)
          .eq('status', 'aprovada')
          .in('id', faltam)
          .order('ordem', { referencedTable: 'proposta_itens' })
        if (r.error) throw r.error
        propostas.push(...r.data)
      }
      return propostas
        .flatMap((p) => {
          const etapas = etapasDaProposta(p)
          return etapas
            .filter((e) => e.data >= de && e.data <= ate)
            .map((e) => ({
              ...p,
              etapa: e.etapa,
              etapas_total: etapas.length,
              dia: e.data,
              hora: e.hora,
            }))
        })
        .sort((a, b) =>
          `${a.dia} ${a.hora ?? '99'} ${a.numero}`.localeCompare(
            `${b.dia} ${b.hora ?? '99'} ${b.numero}`,
          ),
        )
    },
  })
}

export type PropostaAgendada = NonNullable<ReturnType<typeof usePropostasAgendadas>['data']>[number]

/**
 * As OS (não canceladas) já emitidas a partir destas propostas, para a lista de
 * agendadas mostrar "OS já emitida" e o ADM não emitir duas vezes.
 */
export function useOsDasPropostas(propostaIds: string[]) {
  return useQuery({
    queryKey: ['os', 'das-propostas', [...propostaIds].sort()],
    enabled: propostaIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ordens_servico')
        .select('id, numero, proposta_id, data_agendada, status, etapa')
        .in('proposta_id', propostaIds)
        .neq('status', 'cancelada')
        .order('data_agendada', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/**
 * Vendas do mês: propostas aprovadas com a data da aprovação dentro do mês
 * ("2026-11"). Sem vendedor, traz de todos (o banco já limita o que cada um vê).
 */
export function useVendasDoMes(mes: string, vendedorId?: string) {
  return useQuery({
    queryKey: ['propostas', 'vendas', mes, vendedorId ?? 'todos'],
    queryFn: async () => {
      const inicio = `${mes}-01`
      const [ano, m] = mes.split('-').map(Number)
      const fim = new Date(Date.UTC(ano, m, 1)).toISOString().slice(0, 10)
      // A venda conta no mês em que o serviço está agendado (aprovada em novembro
      // para executar em dezembro conta em dezembro). Sem agendamento, ainda não conta.
      let consulta = supabase
        .from('v_propostas')
        .select(`*, ${RELACOES}`)
        .eq('status', 'aprovada')
        .gte('execucao_data', inicio)
        .lt('execucao_data', fim)
        .order('execucao_data', { ascending: true })
        .order('execucao_hora', { ascending: true, nullsFirst: false })
        .order('numero', { ascending: true })
      if (vendedorId) consulta = consulta.eq('vendedor_id', vendedorId)
      const { data, error } = await consulta
      if (error) throw error
      return data
    },
  })
}

/** Aprovadas que ainda não têm dia agendado: não entram em mês nenhum até agendar. */
export function useVendasSemAgendamento(vendedorId?: string) {
  return useQuery({
    queryKey: ['propostas', 'vendas', 'sem-agendamento', vendedorId ?? 'todos'],
    queryFn: async () => {
      let consulta = supabase
        .from('v_propostas')
        .select(`*, ${RELACOES}`)
        .eq('status', 'aprovada')
        .is('execucao_data', null)
        .order('data_resposta', { ascending: false })
        .limit(200)
      if (vendedorId) consulta = consulta.eq('vendedor_id', vendedorId)
      const { data, error } = await consulta
      if (error) throw error
      return data
    },
  })
}

/**
 * Proposta de contrato ou aditivo aprovada: cria o contrato na ficha do cliente
 * (ou soma o aditivo no contrato ativo). Não repete se já foi feito.
 */
export function useCriarContratoDaProposta(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (dados: {
      valorMensal: number
      inicio: string | null
      meses: number | null
      aditivo: boolean
      descricao: string
    }) => {
      const { data, error } = await supabase.rpc('contrato_da_proposta', {
        p_proposta: id,
        p_valor_mensal: dados.valorMensal,
        p_inicio: dados.inicio as string,
        p_meses: dados.meses as number,
        p_aditivo: dados.aditivo,
        p_descricao: dados.descricao,
      })
      if (error) throw error
      return data as { acao: string; contrato_id?: string }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contratos'] })
      void queryClient.invalidateQueries({ queryKey: ['financeiro'] })
      void queryClient.invalidateQueries({ queryKey: ['propostas', 'contrato', id] })
    },
  })
}

/** Contrato que saiu da proposta (criado por ela ou em que o aditivo foi somado). */
export function useContratoDaProposta(id: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['propostas', 'contrato', id],
    enabled: habilitado,
    queryFn: async () => {
      const [criado, aditivo] = await Promise.all([
        supabase
          .from('contratos')
          .select('id, descricao')
          .eq('proposta_id', id)
          .order('criado_em')
          .limit(1)
          .maybeSingle(),
        supabase
          .from('contratos_aditivos')
          .select('valor_mensal, contrato:contratos(id, descricao)')
          .eq('proposta_id', id)
          .maybeSingle(),
      ])
      if (criado.error) throw criado.error
      if (aditivo.error) throw aditivo.error
      if (criado.data) return { tipo: 'criado' as const, contrato: criado.data }
      if (aditivo.data?.contrato) {
        return {
          tipo: 'aditivo' as const,
          contrato: aditivo.data.contrato,
          valorMensal: Number(aditivo.data.valor_mensal),
        }
      }
      return null
    },
  })
}
