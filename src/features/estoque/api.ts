import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { comprimirSeForFoto } from '@/lib/arquivos'
import type { Database, Tables } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

/*
 * Sala de produtos. Leitura direta das tabelas (o banco filtra: o técnico vê só os
 * pedidos dele); toda escrita passa pelas funções estoque_* do banco.
 */

export type Pedido = Tables<'estoque_pedidos'>
export type ItemPedido = Tables<'estoque_pedido_itens'>
export type Movimento = Tables<'estoque_movimentos'>
export type Saldo = Database['public']['Functions']['estoque_saldos']['Returns'][number]
export type LinhaConferencia =
  Database['public']['Functions']['estoque_conferencia']['Returns'][number]
export type PedidoComItens = Pedido & { itens: ItemPedido[] }
export type Regras = { ativo: boolean; margem: number; prazo_pedido: string; reserva_ate: string }
export type QtdProduto = { produto_id: string; quantidade: number }

const CHAVE = ['estoque'] as const

// ---------------------------------------------------------------------------
// Ativo e regras
// ---------------------------------------------------------------------------
export function useEstoqueAtivo() {
  return useQuery({
    queryKey: [...CHAVE, 'ativo'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('estoque_ativo')
      if (error) throw error
      return !!data
    },
  })
}

export function useDefinirEstoqueAtivo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ativo: boolean) => {
      const { error } = await supabase.rpc('estoque_definir_ativo', { p_ativo: ativo })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useRegras() {
  return useQuery({
    queryKey: [...CHAVE, 'regras'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('estoque_regras')
      if (error) throw error
      return data as unknown as Regras
    },
  })
}

export function useDefinirRegras() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { margem: number; prazo: string; reserva: string }) => {
      const { error } = await supabase.rpc('estoque_definir_regras', {
        p_margem: v.margem,
        p_prazo: v.prazo,
        p_reserva: v.reserva,
      })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [...CHAVE, 'regras'] }),
  })
}

// ---------------------------------------------------------------------------
// Saldos e produtos
// ---------------------------------------------------------------------------
export function useSaldos(ligado = true) {
  return useQuery({
    queryKey: [...CHAVE, 'saldos'],
    enabled: ligado,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('estoque_saldos')
      if (error) throw error
      return data
    },
  })
}

export function useSalvarProdutoEstoque() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      id: string
      estoque_unidade?: string
      estoque_minimo?: number | null
      estoque_controla?: boolean
    }) => {
      const { id, ...campos } = v
      const { error } = await supabase.from('produtos_certificado').update(campos).eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [...CHAVE, 'saldos'] }),
  })
}

export function useEntrada() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      produto: string
      quantidade: number
      lote: string
      validade: string
      observacao: string
    }) => {
      const { error } = await supabase.rpc('estoque_entrada', {
        p_produto: v.produto,
        p_quantidade: v.quantidade,
        p_lote: v.lote || undefined,
        p_validade: v.validade || undefined,
        p_observacao: v.observacao || undefined,
      })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useContagem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      itens: { produto_id: string; contado: number }[]
      observacao: string
    }) => {
      const { data, error } = await supabase.rpc('estoque_contagem', {
        p_itens: v.itens,
        p_observacao: v.observacao || undefined,
      })
      if (error) throw error
      return data
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useMovimentos(produtoId: string | null, tipo: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'movimentos', produtoId, tipo],
    queryFn: async () => {
      let q = supabase
        .from('estoque_movimentos')
        .select('*')
        .order('criado_em', { ascending: false })
        .limit(300)
      if (produtoId) q = q.eq('produto_id', produtoId)
      if (tipo) q = q.eq('tipo', tipo)
      const { data, error } = await q
      if (error) throw error
      return data
    },
  })
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------
async function comItens(pedidos: Pedido[]): Promise<PedidoComItens[]> {
  if (!pedidos.length) return []
  const { data, error } = await supabase
    .from('estoque_pedido_itens')
    .select('*')
    .in(
      'pedido_id',
      pedidos.map((p) => p.id),
    )
  if (error) throw error
  return pedidos.map((p) => ({ ...p, itens: data.filter((i) => i.pedido_id === p.id) }))
}

/** Pedidos do técnico logado (os mais recentes primeiro). */
export function useMeusPedidos(perfilId: string, ligado = true) {
  return useQuery({
    queryKey: [...CHAVE, 'meus', perfilId],
    enabled: ligado,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('estoque_pedidos')
        .select('*')
        .eq('tecnico_id', perfilId)
        .order('data', { ascending: false })
        .limit(15)
      if (error) throw error
      return comItens(data)
    },
  })
}

/** Todos os pedidos de um período (Administrador). */
export function usePedidos(inicio: string, fim: string) {
  return useQuery({
    queryKey: [...CHAVE, 'pedidos', inicio, fim],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('estoque_pedidos')
        .select('*')
        .gte('data', inicio)
        .lte('data', fim)
        .order('data', { ascending: false })
        .order('criado_em', { ascending: false })
      if (error) throw error
      return comItens(data)
    },
  })
}

export function usePessoas() {
  return useQuery({
    queryKey: [...CHAVE, 'pessoas'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('perfis')
        .select('id, nome, papel, ativo')
        .order('nome')
      if (error) throw error
      return data
    },
  })
}

export function useSugestao(data: string, ligado: boolean) {
  return useQuery({
    queryKey: [...CHAVE, 'sugestao', data],
    enabled: ligado,
    queryFn: async () => {
      const { data: linhas, error } = await supabase.rpc('estoque_sugestao', { p_data: data })
      if (error) throw error
      return linhas
    },
  })
}

export function useFazerPedido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      data: string
      itens: QtdProduto[]
      observacao: string
      tecnico?: string
    }) => {
      const { data, error } = await supabase.rpc('estoque_fazer_pedido', {
        p_data: v.data,
        p_itens: v.itens,
        p_observacao: v.observacao || undefined,
        p_tecnico: v.tecnico,
      })
      if (error) throw error
      return data
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useCancelarPedido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('estoque_cancelar_pedido', { p_pedido: id })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function usePassarPedido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { pedido: string; tecnico: string }) => {
      const { error } = await supabase.rpc('estoque_passar_pedido', {
        p_pedido: v.pedido,
        p_tecnico: v.tecnico,
      })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export type Posicao = { latitude: number; longitude: number; precisao: number }

/** Localização na hora da retirada/devolução (sem permissão, segue sem). */
export function pegarPosicao(): Promise<Posicao | null> {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(null)
    navigator.geolocation.getCurrentPosition(
      (p) =>
        ok({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          precisao: Math.round(p.coords.accuracy),
        }),
      () => ok(null),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  })
}

/** Envia a foto para a pasta do técnico e devolve o caminho. */
async function enviarFoto(perfilId: string, pedidoId: string, tipo: string, foto: File) {
  const arquivo = await comprimirSeForFoto(foto)
  const extensao =
    arquivo.type === 'image/webp' ? 'webp' : arquivo.type === 'image/png' ? 'png' : 'jpg'
  const caminho = `${perfilId}/${pedidoId}/${tipo}-${Date.now()}.${extensao}`
  const { error } = await supabase.storage
    .from('estoque')
    .upload(caminho, arquivo, { contentType: arquivo.type || 'image/jpeg' })
  if (error) throw error
  return caminho
}

/** Retirada ou devolução: foto + localização + quantidades. */
export function useRetirarOuDevolver() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      tipo: 'retirada' | 'devolucao'
      perfilId: string
      pedidoId: string
      itens: QtdProduto[]
      foto: File
    }) => {
      const [caminho, posicao] = await Promise.all([
        enviarFoto(v.perfilId, v.pedidoId, v.tipo, v.foto),
        pegarPosicao(),
      ])
      const args = {
        p_pedido: v.pedidoId,
        p_itens: v.itens,
        p_foto: caminho,
        p_lat: posicao?.latitude,
        p_lng: posicao?.longitude,
        p_precisao: posicao?.precisao,
      }
      const { error } =
        v.tipo === 'retirada'
          ? await supabase.rpc('estoque_retirar', args)
          : await supabase.rpc('estoque_devolver', args)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useUrlFoto(caminho: string | null | undefined) {
  return useQuery({
    queryKey: [...CHAVE, 'foto', caminho],
    enabled: !!caminho,
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('estoque').createSignedUrl(caminho!, 3600)
      if (error) throw error
      return data.signedUrl
    },
  })
}

// ---------------------------------------------------------------------------
// Conferência
// ---------------------------------------------------------------------------
export function useConferencia(inicio: string, fim: string) {
  return useQuery({
    queryKey: [...CHAVE, 'conferencia', inicio, fim],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('estoque_conferencia', {
        p_inicio: inicio,
        p_fim: fim,
      })
      if (error) throw error
      return data
    },
  })
}
