import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

/**
 * Vencimentos dos serviços avulsos (aba Propostas > Vencimentos). Vêm do banco
 * já filtrados: o vendedor recebe os clientes dele; a gestão, todos.
 */
export function useVencimentosAvulsos() {
  return useQuery({
    queryKey: ['vencimentos-avulsos'],
    // Volta da proposta nova: busca de novo para mostrar a proposta ligada.
    refetchOnMount: 'always',
    queryFn: async () => {
      const { data, error } = await supabase.rpc('vencimentos_avulsos')
      if (error) throw error
      return data
    },
  })
}

export type VencimentoAvulso = NonNullable<ReturnType<typeof useVencimentosAvulsos>['data']>[number]

export async function ligarPropostaAoVencimento(vencimentoId: string, propostaId: string | null) {
  const { error } = await supabase.rpc('vencimento_ligar_proposta', {
    p_vencimento: vencimentoId,
    p_proposta: propostaId as string,
  })
  if (error) throw error
}

export function useNaoRenovar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: { id: string; naoRenovar: boolean; motivo?: string }) => {
      const { error } = await supabase.rpc('vencimento_nao_renovar', {
        p_vencimento: d.id,
        p_nao_renovar: d.naoRenovar,
        p_motivo: d.motivo ?? '',
      })
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['vencimentos-avulsos'] })
      void queryClient.invalidateQueries({ queryKey: ['avisos'] })
    },
  })
}

export function useDesligarProposta() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ligarPropostaAoVencimento(id, null),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['vencimentos-avulsos'] }),
  })
}

/** "Faltam 23 dias", "Vence hoje", "Venceu há 5 dias". */
export function textoDias(dias: number) {
  if (dias === 0) return 'Vence hoje'
  if (dias === 1) return 'Vence amanhã'
  if (dias > 1) return `Faltam ${dias} dias`
  if (dias === -1) return 'Venceu ontem'
  return `Venceu há ${-dias} dias`
}
