import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

import type { ChaveModelo } from './avaliacaoModelos'

/*
 * Pedido de avaliação (migration 20270323120000_pedidos_avaliacao.sql): o vendedor
 * lança em Propostas; o escritório cria a O.S de avaliação a partir dele.
 */

const CAMPOS = `*,
  cliente:clientes(id, nome, nome_fantasia),
  endereco:enderecos(id, apelido, logradouro, numero, cidade, uf),
  solicitante:perfis!pedidos_avaliacao_solicitado_por_fkey(nome)`

export type SituacaoPedido = 'pendente' | 'atendido' | 'cancelado'

export function usePedidosAvaliacao(filtro: { status?: SituacaoPedido } = {}) {
  return useQuery({
    queryKey: ['pedidos-avaliacao', 'lista', filtro],
    queryFn: async () => {
      let consulta = supabase
        .from('pedidos_avaliacao')
        .select(CAMPOS)
        .order('criado_em', { ascending: false })
        .limit(300)
      if (filtro.status) consulta = consulta.eq('status', filtro.status)
      const { data, error } = await consulta
      if (error) throw error
      return data
    },
  })
}

export function usePedidoAvaliacao(id: string | null | undefined) {
  return useQuery({
    queryKey: ['pedidos-avaliacao', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pedidos_avaliacao')
        .select(CAMPOS)
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type PedidoAvaliacao = NonNullable<ReturnType<typeof usePedidoAvaliacao>['data']>

export const nomeClienteDoPedido = (p: Pick<PedidoAvaliacao, 'cliente'>) =>
  p.cliente?.nome_fantasia || p.cliente?.nome || 'Cliente'

export const unidadeDoPedido = (p: Pick<PedidoAvaliacao, 'endereco'>) =>
  p.endereco
    ? p.endereco.apelido ||
      `${p.endereco.logradouro}, ${p.endereco.numero ?? 's/n'} · ${p.endereco.cidade}/${p.endereco.uf}`
    : null

export type DadosPedido = {
  clienteId: string
  enderecoId: string | null
  modelos: ChaveModelo[]
  descricao: string
  contatoNome: string
  contatoTelefone: string
  dataSugerida: string
  tipoProposta: '' | 'avulso' | 'contrato'
}

const paraBanco = (d: DadosPedido) => ({
  cliente_id: d.clienteId,
  endereco_id: d.enderecoId,
  modelos: d.modelos,
  descricao: d.descricao.trim(),
  contato_nome: d.contatoNome.trim() || null,
  contato_telefone: d.contatoTelefone.trim() || null,
  data_sugerida: d.dataSugerida || null,
  tipo_proposta: d.tipoProposta || null,
})

export function useSalvarPedidoAvaliacao(id?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: DadosPedido) => {
      if (id) {
        const { cliente_id: _, ...resto } = paraBanco(d)
        const { error } = await supabase.from('pedidos_avaliacao').update(resto).eq('id', id)
        if (error) throw error
        return id
      }
      const { data, error } = await supabase
        .from('pedidos_avaliacao')
        .insert(paraBanco(d))
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pedidos-avaliacao'] }),
  })
}

export function useCancelarPedidoAvaliacao() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) => {
      const { error } = await supabase
        .from('pedidos_avaliacao')
        .update({ status: 'cancelado', motivo_cancelamento: motivo.trim() || null })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pedidos-avaliacao'] }),
  })
}

/** Escritório: o pedido virou a O.S de avaliação. */
export async function marcarPedidoAtendido(
  pedidoId: string,
  avaliacao: { id: string; nome: string; data: string },
) {
  const { error } = await supabase
    .from('pedidos_avaliacao')
    .update({
      status: 'atendido',
      avaliacao_id: avaliacao.id,
      avaliacao_nome: avaliacao.nome,
      avaliacao_data: avaliacao.data,
    })
    .eq('id', pedidoId)
  if (error) throw error
}
