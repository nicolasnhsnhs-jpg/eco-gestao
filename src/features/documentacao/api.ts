import { FunctionsHttpError } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

/*
 * Documentação dos funcionários e da empresa (migration
 * 20270310120000_documentacao_funcionarios_empresa.sql). Arquivos no bucket privado
 * "documentacao"; validade, versão nova → antiga em Vencidos, e o envio ao cliente pela
 * função "documentacao".
 */

const BUCKET = 'documentacao'

export type Documento = {
  id: string
  tecnico_numero: number | null
  pasta: string
  tipo: string
  validade: string | null
  envia_cliente: boolean
  substituido_em: string | null
  substituido_por: string | null
  caminho: string
  nome_arquivo: string
  tamanho: number | null
  observacao: string
  criado_em: string
}

const CAMPOS =
  'id, tecnico_numero, pasta, tipo, validade, envia_cliente, substituido_em, substituido_por, caminho, nome_arquivo, tamanho, observacao, criado_em'

/** Todos os documentos que a pessoa pode ver (o pessoal só a gestão vê, pelo banco). */
export function useDocumentacao() {
  return useQuery({
    queryKey: ['documentacao', 'lista'],
    queryFn: async (): Promise<Documento[]> => {
      const { data, error } = await supabase
        .from('documentacao')
        .select(CAMPOS)
        .order('tipo')
        .order('validade', { ascending: false, nullsFirst: false })
      if (error) throw error
      return data
    },
  })
}

export type TecnicoDocumentacao = {
  numero: number
  nome: string
  ativo: boolean
  usuario_id: string | null
  /** Nome completo do cadastro de Operadores (se ligado ao usuário). */
  nome_completo: string | null
}

/** Técnicos da agenda (pastas dos funcionários), com o nome completo se houver. */
export function useTecnicosDocumentacao() {
  return useQuery({
    queryKey: ['documentacao', 'tecnicos'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<TecnicoDocumentacao[]> => {
      const [tecnicos, dados] = await Promise.all([
        supabase.rpc('documentacao_tecnicos'),
        supabase.from('funcionarios_documentos').select('perfil_id, nome_completo'),
      ])
      if (tecnicos.error) throw tecnicos.error
      const completo = new Map(
        (dados.data ?? []).map((d) => [d.perfil_id, d.nome_completo.trim() || null]),
      )
      return tecnicos.data.map((t) => ({
        ...t,
        nome_completo: t.usuario_id ? (completo.get(t.usuario_id) ?? null) : null,
      }))
    },
  })
}

/** Nome para mostrar: "02 · Wendel da Silva". */
export const nomeTecnico = (t: Pick<TecnicoDocumentacao, 'numero' | 'nome' | 'nome_completo'>) =>
  `${String(t.numero).padStart(2, '0')} · ${t.nome_completo || t.nome}`

export async function abrirDocumento(d: Pick<Documento, 'caminho'>) {
  const aba = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(d.caminho, 300)
  if (error || !data) {
    aba?.close()
    throw error ?? new Error('Não foi possível abrir o arquivo.')
  }
  if (aba) aba.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')

/** Caminho no bucket: funcionarios/02/<uuid>-NR-35.pdf ou empresa/<uuid>-CND.pdf */
function caminhoNovo(tecnico: number | null, arquivo: string) {
  const ext = (arquivo.match(/\.[a-z0-9]+$/i)?.[0] ?? '').toLowerCase()
  const base = semAcento(arquivo.replace(/\.[^.]+$/, ''))
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
  const pasta = tecnico === null ? 'empresa' : `funcionarios/${String(tecnico).padStart(2, '0')}`
  return `${pasta}/${crypto.randomUUID()}-${base || 'documento'}${ext}`
}

export type NovoDocumento = {
  arquivo: File
  tecnicoNumero: number | null
  pasta: string
  tipo: string
  validade: string | null
  enviaCliente: boolean
  observacao: string
}

/** Sobe o arquivo e grava; o mesmo tipo do mesmo dono vai sozinho para Vencidos. */
export function useSubirDocumento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (d: NovoDocumento) => {
      const caminho = caminhoNovo(d.tecnicoNumero, d.arquivo.name)
      const up = await supabase.storage
        .from(BUCKET)
        .upload(caminho, d.arquivo, { contentType: d.arquivo.type || undefined })
      if (up.error) throw up.error
      const { error } = await supabase.from('documentacao').insert({
        tecnico_numero: d.tecnicoNumero,
        pasta: d.pasta.trim(),
        tipo: d.tipo.trim(),
        validade: d.validade || null,
        envia_cliente: d.enviaCliente,
        caminho,
        nome_arquivo: d.arquivo.name,
        tamanho: d.arquivo.size,
        observacao: d.observacao.trim(),
      })
      if (error) {
        await supabase.storage.from(BUCKET).remove([caminho])
        throw error
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['documentacao'] }),
  })
}

export function useAlterarDocumento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (d: {
      id: string
      tipo: string
      validade: string | null
      envia_cliente: boolean
      observacao: string
      pasta: string
    }) => {
      const { id, ...resto } = d
      const { error } = await supabase
        .from('documentacao')
        .update({ ...resto, tipo: resto.tipo.trim(), observacao: resto.observacao.trim() })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['documentacao'] }),
  })
}

/** Manda para Vencidos à mão (ou tira de lá). */
export function useMarcarSubstituido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, vencido }: { id: string; vencido: boolean }) => {
      const { error } = await supabase
        .from('documentacao')
        .update(
          vencido
            ? { substituido_em: new Date().toISOString() }
            : { substituido_em: null, substituido_por: null },
        )
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['documentacao'] }),
  })
}

export function useApagarDocumento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (d: Pick<Documento, 'id' | 'caminho'>) => {
      const { error } = await supabase.from('documentacao').delete().eq('id', d.id)
      if (error) throw error
      await supabase.storage.from(BUCKET).remove([d.caminho])
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['documentacao'] }),
  })
}

export type PedidoEnvioDocumentacao = {
  ids: string[]
  para: string
  assunto: string
  mensagem: string
  remetente: 'sac' | 'eu'
  osId?: string | null
  clienteId?: string | null
  clienteNome?: string
}

export function useEnviarDocumentacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: PedidoEnvioDocumentacao) => {
      const { data, error } = await supabase.functions.invoke('documentacao', {
        body: { acao: 'enviar', ...p },
      })
      if (error) {
        const detalhe =
          error instanceof FunctionsHttpError
            ? ((await error.context.json().catch(() => null)) as { erro?: string } | null)
            : null
        throw new Error(detalhe?.erro ?? 'Não foi possível falar com o servidor de e-mail.')
      }
      return data as { para: string[]; remetente: string; anexos: number }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['emails'] }),
  })
}

/** Quem envia: o SAC da unidade está configurado? (só RS por ora) */
export function useRemetentesDocumentacao() {
  return useQuery({
    queryKey: ['documentacao', 'remetentes'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('documentacao', {
        body: { acao: 'remetentes' },
      })
      if (error) throw error
      return data as { sac: string | null; eu: string | null }
    },
  })
}
