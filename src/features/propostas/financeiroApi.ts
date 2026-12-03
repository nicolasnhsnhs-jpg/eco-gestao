import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

/*
 * Proposta enviada direto ao financeiro (sem OS própria): o serviço foi feito numa OS
 * de outra proposta, ou é para faturar antes de realizar. Entra em Financeiro >
 * A faturar junto com as OS. Migração 20270225120000.
 */

export type SituacaoEnvio = 'realizado' | 'faturar_antes'

export const NOME_SITUACAO_ENVIO: Record<SituacaoEnvio, string> = {
  realizado: 'Serviço realizado',
  faturar_antes: 'Faturar antes de realizar',
}

/** O envio desta proposta ao financeiro (null = não foi enviada). */
export function useEnvioFinanceiro(propostaId: string | undefined) {
  return useQuery({
    queryKey: ['propostas', 'financeiro', propostaId],
    enabled: !!propostaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proposta_financeiro')
        .select('*, quem:perfis!proposta_financeiro_enviada_por_fkey(nome)')
        .eq('proposta_id', propostaId!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

function invalidar(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['propostas'] })
  void queryClient.invalidateQueries({ queryKey: ['os', 'a-faturar'] })
}

export function useEnviarPropostaFinanceiro(propostaId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: {
      situacao: SituacaoEnvio
      data: string | null
      observacoes: string
    }) => {
      const { error } = await supabase.rpc('enviar_proposta_financeiro', {
        p_proposta: propostaId,
        p_situacao: d.situacao,
        p_data: d.data ?? undefined,
        p_observacoes: d.observacoes,
      })
      if (error) throw error
    },
    onSuccess: () => invalidar(queryClient),
  })
}

export function useRetirarPropostaFinanceiro(propostaId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('retirar_proposta_financeiro', {
        p_proposta: propostaId,
      })
      if (error) throw error
    },
    onSuccess: () => invalidar(queryClient),
  })
}

const CAMPOS_PROPOSTA = `id, numero, valor_total, cliente_id, prazo_pagamento_dias, prazos_pagamento,
  condicao_pagamento, cartao_parcelas, cartao_juros, observacoes, tem_pedido_compra, pedido_compra,
  aguardando_pedido_compra,
  cliente:clientes(nome, nome_fantasia, cpf_cnpj),
  vendedor:perfis!propostas_vendedor_id_fkey(nome),
  itens:proposta_itens(id, ordem, descricao, quantidade, valor_unitario, tipo_servico_id)`

/** Financeiro > A faturar: propostas enviadas e ainda não faturadas (mais antigas primeiro). */
export function usePropostasAFaturar() {
  return useQuery({
    queryKey: ['os', 'a-faturar', 'propostas'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proposta_financeiro')
        .select(
          `*, quem:perfis!proposta_financeiro_enviada_por_fkey(nome),
           proposta:propostas!inner(${CAMPOS_PROPOSTA})`,
        )
        .is('faturada_em', null)
        .order('enviada_em', { ascending: true })
      if (error) throw error
      return data
    },
  })
}

export type PropostaAFaturar = NonNullable<ReturnType<typeof usePropostasAFaturar>['data']>[number]

/** Tudo o que a nota da proposta precisa (Nota nova ?proposta=…). */
export function usePropostaParaNota(propostaId: string | null) {
  return useQuery({
    queryKey: ['propostas', 'financeiro', propostaId, 'para-nota'],
    enabled: !!propostaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proposta_financeiro')
        .select(`*, proposta:propostas!inner(${CAMPOS_PROPOSTA})`)
        .eq('proposta_id', propostaId!)
        .single()
      if (error) throw error
      return data
    },
  })
}

export type PropostaParaNota = NonNullable<ReturnType<typeof usePropostaParaNota>['data']>

/** Cria a conta a receber da proposta (só Admin e Financeiro). */
export function useFaturarProposta(propostaId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: { valor: number; vencimento: string; numeroNf: string }) => {
      const { data, error } = await supabase.rpc('faturar_proposta', {
        p_proposta: propostaId,
        p_valor: d.valor,
        p_vencimento: d.vencimento,
        p_numero_nf: d.numeroNf || undefined,
      })
      if (error) throw error
      return data
    },
    onSuccess: () => {
      invalidar(queryClient)
      void queryClient.invalidateQueries({ queryKey: ['lancamentos'] })
    },
  })
}

/** Tira da lista "A faturar" sem criar lançamento (ex.: entrou em outra nota). */
export function useMarcarPropostaFaturada() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (propostaId: string) => {
      const { error } = await supabase.rpc('marcar_proposta_faturada', { p_proposta: propostaId })
      if (error) throw error
    },
    onSuccess: () => invalidar(queryClient),
  })
}
