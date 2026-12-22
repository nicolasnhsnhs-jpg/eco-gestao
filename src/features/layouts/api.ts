import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { nomeSeguro } from '@/lib/arquivos'
import type { Tables } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

export type Layout = Tables<'layouts'>

const BUCKET = 'layouts'
/** Mesmo limite do bucket (layouts em PDF de várias páginas passam de 20 MB). */
export const TAMANHO_MAXIMO_LAYOUT = 50 * 1024 * 1024

/**
 * Layouts que valem para a O.S: do cliente dela e do endereço dela (ou sem
 * endereço, que vale para o cliente todo). O mais recente primeiro.
 */
export function useLayouts(clienteId: string, enderecoId: string | null) {
  return useQuery({
    queryKey: ['layouts', clienteId, enderecoId ?? 'todos'],
    queryFn: async () => {
      let consulta = supabase
        .from('layouts')
        .select('*')
        .eq('cliente_id', clienteId)
        .order('referencia', { ascending: false, nullsFirst: false })
        .order('criado_em', { ascending: false })
      consulta = enderecoId
        ? consulta.or(`endereco_id.is.null,endereco_id.eq.${enderecoId}`)
        : consulta
      const { data, error } = await consulta
      if (error) throw error
      return data
    },
  })
}

export async function baixarLayout(layout: Layout) {
  const { data, error } = await supabase.storage.from(BUCKET).download(layout.caminho_storage)
  if (error) throw error
  return data
}

export function tipoDoLayout(layout: Pick<Layout, 'nome_original' | 'tipo_mime'>) {
  const nome = layout.nome_original.toLowerCase()
  const mime = layout.tipo_mime ?? ''
  if (mime === 'application/pdf' || nome.endsWith('.pdf')) return 'pdf'
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/.test(nome)) return 'imagem'
  return 'outro'
}

export function useEnviarLayout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      clienteId,
      enderecoId,
      referencia,
      arquivo,
    }: {
      clienteId: string
      enderecoId: string | null
      referencia: string | null
      arquivo: File
    }) => {
      if (arquivo.size > TAMANHO_MAXIMO_LAYOUT) {
        throw new Error(`“${arquivo.name}” passa de 50 MB.`)
      }
      const id = crypto.randomUUID()
      const caminho = `${clienteId}/${id}-${nomeSeguro(arquivo.name)}`
      const envio = await supabase.storage
        .from(BUCKET)
        .upload(caminho, arquivo, { contentType: arquivo.type || undefined })
      if (envio.error) throw envio.error
      const { error } = await supabase.from('layouts').insert({
        cliente_id: clienteId,
        endereco_id: enderecoId,
        caminho_storage: caminho,
        nome_original: arquivo.name,
        tipo_mime: arquivo.type || null,
        tamanho_bytes: arquivo.size,
        referencia,
      })
      if (error) {
        await supabase.storage.from(BUCKET).remove([caminho])
        throw error
      }
    },
    onSuccess: (_d, v) => queryClient.invalidateQueries({ queryKey: ['layouts', v.clienteId] }),
  })
}

export function useApagarLayout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (layout: Layout) => {
      const { error } = await supabase.from('layouts').delete().eq('id', layout.id)
      if (error) throw error
      await supabase.storage.from(BUCKET).remove([layout.caminho_storage])
    },
    onSuccess: (_d, l) => queryClient.invalidateQueries({ queryKey: ['layouts', l.cliente_id] }),
  })
}
