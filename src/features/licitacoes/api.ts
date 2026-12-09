import { FunctionsHttpError } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Tables } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

/*
 * Licitações do ramo (aba Licitações, só o Administrador).
 * A função "licitacoes" lê o PNCP e grava em public.licitacoes; a tela lista, marca a
 * situação (vou participar, participei, descartada) e edita as palavras do ramo.
 */

export type Licitacao = Tables<'licitacoes'>
export type BuscaLicitacoes = Tables<'licitacoes_busca'>
export type Palavra = Tables<'licitacoes_palavras'>

export type Situacao = 'nova' | 'participar' | 'participei' | 'descartada'

export const NOME_SITUACAO: Record<Situacao, string> = {
  nova: 'Nova',
  participar: 'Vou participar',
  participei: 'Participei',
  descartada: 'Não vou participar',
}

const CHAVE = ['licitacoes'] as const

/** Licitações guardadas (as encerradas há mais de 60 dias ficam de fora). */
export function useLicitacoes() {
  return useQuery({
    queryKey: [...CHAVE, 'lista'],
    queryFn: async () => {
      const desde = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
      const { data, error } = await supabase
        .from('licitacoes')
        .select('*')
        .or(`encerramento_proposta.is.null,encerramento_proposta.gte.${desde}`)
        .order('encerramento_proposta', { ascending: true, nullsFirst: false })
      if (error) throw error
      return data as Licitacao[]
    },
  })
}

/** Onde a busca no PNCP está. Enquanto anda, a tela atualiza sozinha. */
export function useBuscaLicitacoes() {
  return useQuery({
    queryKey: [...CHAVE, 'busca'],
    queryFn: async () => {
      const { data, error } = await supabase.from('licitacoes_busca').select('*').maybeSingle()
      if (error) throw error
      return data as BuscaLicitacoes | null
    },
    refetchInterval: (q) => (q.state.data?.proxima_pagina != null ? 15_000 : false),
  })
}

export function usePalavras() {
  return useQuery({
    queryKey: [...CHAVE, 'palavras'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('licitacoes_palavras')
        .select('*')
        .order('palavra')
      if (error) throw error
      return data as Palavra[]
    },
  })
}

export function useIncluirPalavra() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (palavra: string) => {
      const texto = palavra.trim()
      if (texto.length < 3) throw new Error('Escreva pelo menos 3 letras.')
      const { error } = await supabase.from('licitacoes_palavras').insert({ palavra: texto })
      if (error) {
        if (error.code === '23505') throw new Error('Essa palavra já está na lista.')
        throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'palavras'] }),
  })
}

export function useTirarPalavra() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('licitacoes_palavras').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'palavras'] }),
  })
}

export function useMarcarLicitacao() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (m: { id: string; situacao?: Situacao; observacao?: string }) => {
      const campos: { situacao?: Situacao; observacao?: string } = {}
      if (m.situacao) campos.situacao = m.situacao
      if (m.observacao !== undefined) campos.observacao = m.observacao.trim()
      const { error } = await supabase.from('licitacoes').update(campos).eq('id', m.id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'lista'] }),
  })
}

/** Botão "Buscar agora": a função começa uma volta e segue em segundo plano. */
export function useBuscarAgora() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('licitacoes', {
        body: { acao: 'buscar' },
      })
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const detalhe = (await error.context.json().catch(() => null)) as { erro?: string } | null
          throw new Error(detalhe?.erro ?? 'A busca de licitações falhou.')
        }
        throw new Error('Não foi possível falar com o servidor da busca de licitações.')
      }
      return data as { situacao: string; aviso?: string }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CHAVE }),
  })
}

// -----------------------------------------------------------------------------
// Regras da tela
// -----------------------------------------------------------------------------

export type Prazo =
  | { tipo: 'sem-data' }
  | { tipo: 'encerrada' }
  | { tipo: 'hoje' | 'urgente' | 'aberta'; dias: number }

/** Quanto falta para acabar o prazo da proposta (urgente = 3 dias ou menos). */
export function prazoDaProposta(encerramento: string | null, agora = new Date()): Prazo {
  if (!encerramento) return { tipo: 'sem-data' }
  const fim = new Date(encerramento)
  if (fim.getTime() <= agora.getTime()) return { tipo: 'encerrada' }
  const dia = (d: Date) => {
    // Dia no horário de Brasília.
    const b = new Date(d.getTime() - 3 * 60 * 60 * 1000)
    return Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate())
  }
  const dias = Math.round((dia(fim) - dia(agora)) / (24 * 60 * 60 * 1000))
  if (dias <= 0) return { tipo: 'hoje', dias: 0 }
  return { tipo: dias <= 3 ? 'urgente' : 'aberta', dias }
}

/** "[Portal de Compras Públicas] - Objeto..." → "Objeto..." (o portal sai no botão). */
export function objetoLimpo(objeto: string): string {
  return objeto.replace(/^\s*\[[^\]]{3,60}\]\s*[-–:]?\s*/, '').trim()
}

/** Nome do portal pelo endereço de origem (para o botão "Abrir no ..."). */
export function nomeDoPortal(link: string): string {
  const host = (() => {
    try {
      return new URL(link).hostname.toLowerCase()
    } catch {
      return ''
    }
  })()
  if (!host) return ''
  if (host.includes('portaldecompraspublicas')) return 'Portal de Compras Públicas'
  if (host.includes('pregaobanrisul') || host.includes('banrisul')) return 'Pregão Banrisul'
  if (host.includes('bll')) return 'BLL'
  if (host.includes('licitanet')) return 'Licitanet'
  if (host.includes('bnc.org')) return 'BNC'
  if (host.includes('licitardigital')) return 'Licitar Digital'
  if (host.includes('comprasnet') || host.includes('compras.gov') || host.includes('serpro'))
    return 'Compras.gov.br'
  if (host.includes('celic.rs.gov') || host.includes('compras.rs.gov')) return 'Compras RS'
  if (host.includes('sc.gov.br')) return 'Compras SC'
  return host.replace(/^www\./, '')
}

/** A licitação de que o Administrador ainda não tratou e ainda dá para participar. */
export const pendente = (l: Licitacao, agora = new Date()) =>
  l.situacao === 'nova' && prazoDaProposta(l.encerramento_proposta, agora).tipo !== 'encerrada'

// -----------------------------------------------------------------------------
// Página do pregão: resumo e documentos
// -----------------------------------------------------------------------------

export type DocumentoLicitacao = Tables<'licitacoes_documentos'>

const BUCKET = 'licitacoes'

export function useLicitacao(id: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE, 'uma', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('licitacoes').select('*').eq('id', id!).single()
      if (error) throw error
      return data as Licitacao
    },
  })
}

export function useSalvarResumo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, resumo }: { id: string; resumo: Record<string, string> }) => {
      const limpo: Record<string, string> = {}
      for (const [k, v] of Object.entries(resumo)) if (v.trim()) limpo[k] = v.trim()
      const { error } = await supabase.from('licitacoes').update({ resumo: limpo }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useDocumentosLicitacao(licitacaoId: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE, 'documentos', licitacaoId],
    enabled: !!licitacaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('licitacoes_documentos')
        .select('*')
        .eq('licitacao_id', licitacaoId!)
        .order('criado_em')
      if (error) throw error
      return data as DocumentoLicitacao[]
    },
  })
}

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')

/** Caminho no bucket: <licitação>/<uuid>-Edital-123.pdf */
function caminhoNovo(licitacaoId: string, arquivo: string) {
  const ext = (arquivo.match(/\.[a-z0-9]+$/i)?.[0] ?? '').toLowerCase()
  const base = semAcento(arquivo.replace(/\.[^.]+$/, ''))
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
  return `${licitacaoId}/${crypto.randomUUID()}-${base || 'documento'}${ext}`
}

export function useAnexarDocumentos() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ licitacaoId, arquivos }: { licitacaoId: string; arquivos: File[] }) => {
      for (const arquivo of arquivos) {
        if (arquivo.size > 50 * 1024 * 1024) throw new Error(`"${arquivo.name}" passa de 50 MB.`)
        const caminho = caminhoNovo(licitacaoId, arquivo.name)
        const up = await supabase.storage
          .from(BUCKET)
          .upload(caminho, arquivo, { contentType: arquivo.type || undefined })
        if (up.error) {
          if (/mime|type/i.test(up.error.message))
            throw new Error(
              `"${arquivo.name}": tipo de arquivo não aceito (use PDF, imagem, Word, Excel ou ZIP).`,
            )
          throw up.error
        }
        const { error } = await supabase.from('licitacoes_documentos').insert({
          licitacao_id: licitacaoId,
          caminho,
          nome_arquivo: arquivo.name,
          tamanho: arquivo.size,
        })
        if (error) {
          await supabase.storage.from(BUCKET).remove([caminho])
          throw error
        }
      }
    },
    onSettled: (_d, _e, v) =>
      queryClient.invalidateQueries({ queryKey: [...CHAVE, 'documentos', v.licitacaoId] }),
  })
}

export function useDescreverDocumento() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: { id: string; descricao: string; licitacaoId: string }) => {
      const { error } = await supabase
        .from('licitacoes_documentos')
        .update({ descricao: d.descricao.trim() })
        .eq('id', d.id)
      if (error) throw error
    },
    onSuccess: (_d, v) =>
      queryClient.invalidateQueries({ queryKey: [...CHAVE, 'documentos', v.licitacaoId] }),
  })
}

export function useTirarDocumento() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: DocumentoLicitacao) => {
      const { error } = await supabase.from('licitacoes_documentos').delete().eq('id', d.id)
      if (error) throw error
      await supabase.storage.from(BUCKET).remove([d.caminho])
    },
    onSuccess: (_d, v) =>
      queryClient.invalidateQueries({ queryKey: [...CHAVE, 'documentos', v.licitacao_id] }),
  })
}

export async function abrirDocumentoLicitacao(d: Pick<DocumentoLicitacao, 'caminho'>) {
  const aba = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(d.caminho, 300)
  if (error || !data) {
    aba?.close()
    throw error ?? new Error('Não foi possível abrir o arquivo.')
  }
  if (aba) aba.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}
