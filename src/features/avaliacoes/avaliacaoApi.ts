import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { comprimirSeForFoto } from '@/lib/arquivos'
import type { Json } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import type { ChaveModelo, Respostas, Solicitacao } from './avaliacaoModelos'

/*
 * O.S de Avaliação (migration 20270209150000_avaliacoes.sql). O escritório emite;
 * o técnico preenche as fichas no celular e conclui.
 */

const CAMPOS = `*, tecnicos:avaliacao_tecnicos(perfil_id, nome, ordem)`

export type FiltroAvaliacoes = { status?: 'pendente' | 'concluida' | 'cancelada' }

export function useAvaliacoes(filtro: FiltroAvaliacoes = {}) {
  return useQuery({
    queryKey: ['avaliacoes', 'lista', filtro],
    queryFn: async () => {
      let consulta = supabase
        .from('avaliacoes')
        .select(CAMPOS)
        .order('data', { ascending: false })
        .order('numero', { ascending: false })
        .limit(200)
      if (filtro.status) consulta = consulta.eq('status', filtro.status)
      const { data, error } = await consulta
      if (error) throw error
      return data
    },
  })
}

export function useAvaliacao(id: string | undefined) {
  return useQuery({
    queryKey: ['avaliacoes', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('avaliacoes')
        .select(CAMPOS)
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type Avaliacao = NonNullable<ReturnType<typeof useAvaliacao>['data']>

export const tecnicosDaAvaliacao = (a: Pick<Avaliacao, 'tecnicos'>) =>
  [...a.tecnicos].sort((x, y) => x.ordem - y.ordem)

/** Avaliações abertas do técnico (tela inicial do celular). */
export function useMinhasAvaliacoes(perfilId: string | undefined) {
  return useQuery({
    queryKey: ['avaliacoes', 'minhas', perfilId],
    enabled: !!perfilId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('avaliacao_tecnicos')
        .select(
          'avaliacao:avaliacoes!inner(id, numero, ano, cliente_nome, local, endereco_texto, data, hora, modelos, status)',
        )
        .eq('perfil_id', perfilId!)
        .eq('avaliacao.status', 'pendente')
      if (error) throw error
      return data
        .flatMap((l) => (l.avaliacao ? [l.avaliacao] : []))
        .sort((a, b) => a.data.localeCompare(b.data))
    },
  })
}

export type DadosAvaliacao = {
  clienteId: string
  enderecoId: string | null
  clienteNome: string
  clienteDocumento: string | null
  local: string
  enderecoTexto: string
  data: string
  hora: string
  modelos: ChaveModelo[]
  solicitacao: Solicitacao
  observacoes: string
  tecnicos: string[]
}

type Editaveis = Omit<
  DadosAvaliacao,
  'clienteId' | 'enderecoId' | 'clienteNome' | 'clienteDocumento'
>

const comuns = (d: Editaveis) => ({
  local: d.local.trim() || null,
  endereco_texto: d.enderecoTexto.trim() || null,
  data: d.data,
  hora: d.hora || null,
  modelos: d.modelos,
  solicitacao: d.solicitacao as unknown as Json,
  observacoes: d.observacoes.trim() || null,
})

export function useEmitirAvaliacao() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: DadosAvaliacao) => {
      const { data, error } = await supabase
        .from('avaliacoes')
        .insert({
          // Número e ano: o banco põe.
          numero: 0,
          ano: 0,
          cliente_id: d.clienteId,
          endereco_id: d.enderecoId,
          cliente_nome: d.clienteNome,
          cliente_documento: d.clienteDocumento,
          ...comuns(d),
        })
        .select('id, numero, ano')
        .single()
      if (error) throw error
      const r = await supabase.rpc('avaliacao_definir_tecnicos', {
        avaliacao: data.id,
        tecnicos: d.tecnicos,
      })
      if (r.error) {
        await supabase.rpc('cancelar_avaliacao', {
          avaliacao: data.id,
          motivo: 'Erro ao escolher os técnicos',
        })
        throw r.error
      }
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['avaliacoes'] }),
  })
}

export function useAtualizarAvaliacao(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: Editaveis) => {
      const { error } = await supabase.from('avaliacoes').update(comuns(d)).eq('id', id)
      if (error) throw error
      const r = await supabase.rpc('avaliacao_definir_tecnicos', {
        avaliacao: id,
        tecnicos: d.tecnicos,
      })
      if (r.error) throw r.error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['avaliacoes'] }),
  })
}

/** Técnico (ou escritório) grava as fichas; "concluir" fecha a avaliação. */
export function useSalvarRespostas(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ respostas, concluir }: { respostas: Respostas; concluir: boolean }) => {
      const { error } = await supabase.rpc('avaliacao_salvar', {
        avaliacao: id,
        respostas: respostas as unknown as Json,
        concluir,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['avaliacoes'] }),
  })
}

export function useReabrirAvaliacao(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('avaliacao_reabrir', { avaliacao: id })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['avaliacoes'] }),
  })
}

export function useCancelarAvaliacao(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (motivo: string) => {
      const { error } = await supabase.rpc('cancelar_avaliacao', { avaliacao: id, motivo })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['avaliacoes'] }),
  })
}

/** Liga a proposta feita a partir da avaliação. */
export async function ligarProposta(avaliacaoId: string, propostaId: string) {
  const { error } = await supabase
    .from('avaliacoes')
    .update({ proposta_id: propostaId })
    .eq('id', avaliacaoId)
  if (error) throw error
}

// -----------------------------------------------------------------------------
// Fotos (Storage: clientes/<cliente>/avaliacao/<id>/<técnico>-….jpg)
// -----------------------------------------------------------------------------

const pastaFotos = (a: { id: string; cliente_id: string }) =>
  `clientes/${a.cliente_id}/avaliacao/${a.id}`

export type FotoAvaliacao = { caminho: string; url: string; nome: string }

export function useFotosAvaliacao(a: { id: string; cliente_id: string } | undefined) {
  return useQuery({
    queryKey: ['avaliacoes', a?.id, 'fotos'],
    enabled: !!a,
    queryFn: async (): Promise<FotoAvaliacao[]> => {
      const pasta = pastaFotos(a!)
      const { data, error } = await supabase.storage
        .from('arquivos')
        .list(pasta, { limit: 200, sortBy: { column: 'name', order: 'asc' } })
      if (error) throw error
      const caminhos = data.filter((f) => f.id).map((f) => `${pasta}/${f.name}`)
      if (caminhos.length === 0) return []
      const urls = await supabase.storage.from('arquivos').createSignedUrls(caminhos, 3600)
      if (urls.error) throw urls.error
      return urls.data.flatMap((u, i) =>
        u.signedUrl
          ? [{ caminho: caminhos[i], url: u.signedUrl, nome: caminhos[i].split('/').pop()! }]
          : [],
      )
    },
  })
}

export function useEnviarFotosAvaliacao(a: { id: string; cliente_id: string }, perfilId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (arquivos: File[]) => {
      for (const [i, original] of arquivos.entries()) {
        const foto = await comprimirSeForFoto(original)
        const ext = (foto.type || original.type).includes('png') ? 'png' : 'jpg'
        const caminho = `${pastaFotos(a)}/${perfilId}-${Date.now()}-${i}.${ext}`
        const { error } = await supabase.storage
          .from('arquivos')
          .upload(caminho, foto, { contentType: foto.type || original.type || 'image/jpeg' })
        if (error) throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['avaliacoes', a.id, 'fotos'] }),
  })
}

export function useApagarFotoAvaliacao(avaliacaoId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (caminho: string) => {
      const { error } = await supabase.storage.from('arquivos').remove([caminho])
      if (error) throw error
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['avaliacoes', avaliacaoId, 'fotos'] }),
  })
}
