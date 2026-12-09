import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Json } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import type { DadosPet, DadosPt, Medicao, TipoPermissao } from './permissaoModelos'

/*
 * PET e PT (migrations 20270209120000_permissoes_trabalho.sql e
 * 20270301120000_permissao_tecnico_preenche.sql). O escritório só lança (cliente, local,
 * datas, trabalho, quem assina); o técnico preenche o modelo no celular ("dados", pela
 * função permissao_preencher), na PET também as medições de gás, e assina em Pendências.
 */

const CAMPOS = `*, participantes:permissao_participantes(perfil_id, nome, cpf, funcao, ordem, assinatura_caminho, assinada_em)`

export type FiltroPermissoes = {
  tipo?: TipoPermissao
  status?: 'pendente' | 'concluida' | 'cancelada'
}

export function usePermissoes(filtro: FiltroPermissoes = {}) {
  return useQuery({
    queryKey: ['permissoes', 'lista', filtro],
    queryFn: async () => {
      let consulta = supabase
        .from('permissoes_trabalho')
        .select(CAMPOS)
        .order('data', { ascending: false })
        .order('numero', { ascending: false })
        .limit(200)
      if (filtro.tipo) consulta = consulta.eq('tipo', filtro.tipo)
      if (filtro.status) consulta = consulta.eq('status', filtro.status)
      const { data, error } = await consulta
      if (error) throw error
      return data
    },
  })
}

export function usePermissao(id: string | undefined) {
  return useQuery({
    queryKey: ['permissoes', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('permissoes_trabalho')
        .select(CAMPOS)
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type Permissao = NonNullable<ReturnType<typeof usePermissao>['data']>

export const participantesDaPermissao = (a: Pick<Permissao, 'participantes'>) =>
  [...a.participantes].sort((x, y) => x.ordem - y.ordem)

/**
 * Pendências do celular: PET/PT que o técnico ainda precisa assinar e, na PET, as que
 * ele já assinou mas seguem abertas (medições de gás e encerrar).
 */
export function useMinhasPermissoesPendentes(perfilId: string | undefined) {
  return useQuery({
    queryKey: ['permissoes', 'pendentes', perfilId],
    enabled: !!perfilId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('permissao_participantes')
        .select(
          'assinada_em, permissao:permissoes_trabalho!inner(id, tipo, numero, ano, cliente_nome, local, data, status)',
        )
        .eq('perfil_id', perfilId!)
        .eq('permissao.status', 'pendente')
      if (error) throw error
      return data
        .flatMap((l) =>
          l.permissao && (!l.assinada_em || l.permissao.tipo === 'pet')
            ? [{ ...l.permissao, assinei: !!l.assinada_em }]
            : [],
        )
        .sort((a, b) => a.data.localeCompare(b.data))
    },
  })
}

export type DadosPermissao = {
  tipo: TipoPermissao
  clienteId: string
  enderecoId: string | null
  clienteNome: string
  clienteDocumento: string | null
  local: string
  enderecoTexto: string
  descricao: string
  data: string
  horaInicio: string
  dataTermino: string
  horaTermino: string
  observacoes: string
  tecnicos: string[]
}

const comuns = (
  d: Omit<DadosPermissao, 'tipo' | 'clienteId' | 'enderecoId' | 'clienteNome' | 'clienteDocumento'>,
) => ({
  local: d.local.trim() || null,
  endereco_texto: d.enderecoTexto.trim() || null,
  descricao: d.descricao.trim() || null,
  data: d.data,
  hora_inicio: d.horaInicio || null,
  data_termino: d.dataTermino || null,
  hora_termino: d.horaTermino || null,
  observacoes: d.observacoes.trim() || null,
})

export function useEmitirPermissao() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: DadosPermissao) => {
      const { data, error } = await supabase
        .from('permissoes_trabalho')
        .insert({
          // Número e ano: o banco põe (sequência do tipo no ano).
          numero: 0,
          ano: 0,
          tipo: d.tipo,
          cliente_id: d.clienteId,
          endereco_id: d.enderecoId,
          cliente_nome: d.clienteNome,
          cliente_documento: d.clienteDocumento,
          // Vazio: quem preenche é o técnico (o banco também força).
          dados: {},
          ...comuns(d),
        })
        .select('id')
        .single()
      if (error) throw error
      const r = await supabase.rpc('permissao_definir_tecnicos', {
        permissao: data.id,
        tecnicos: d.tecnicos,
      })
      if (r.error) {
        await supabase.rpc('cancelar_permissao', {
          permissao: data.id,
          motivo: 'Erro ao escolher os técnicos',
        })
        throw r.error
      }
      return data.id
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['permissoes'] }),
  })
}

export function useAtualizarPermissao(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (
      d: Omit<
        DadosPermissao,
        'tipo' | 'clienteId' | 'enderecoId' | 'clienteNome' | 'clienteDocumento'
      >,
    ) => {
      const { error } = await supabase.from('permissoes_trabalho').update(comuns(d)).eq('id', id)
      if (error) throw error
      const r = await supabase.rpc('permissao_definir_tecnicos', {
        permissao: id,
        tecnicos: d.tecnicos,
      })
      if (r.error) throw r.error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['permissoes'] }),
  })
}

export function useCancelarPermissao(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (motivo: string) => {
      const { error } = await supabase.rpc('cancelar_permissao', { permissao: id, motivo })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['permissoes'] }),
  })
}

/** O técnico preenche o modelo da PET/PT (enquanto ninguém assinou). */
export function usePreencherPermissao(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (dados: DadosPet | DadosPt) => {
      const { error } = await supabase.rpc('permissao_preencher', {
        permissao: id,
        dados: dados as unknown as Json,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['permissoes'] }),
  })
}

/** PET: depois das medições, o técnico encerra (todos assinados + teste inicial). */
export function useEncerrarPermissao(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('encerrar_permissao', { permissao: id })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['permissoes'] }),
  })
}

/** PET: o técnico grava o teste de gases (inicial ou após a ventilação). */
export function useRegistrarMedicao(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ qual, valores }: { qual: 'inicial' | 'apos'; valores: Medicao }) => {
      const { error } = await supabase.rpc('permissao_registrar_medicao', {
        permissao: id,
        qual,
        valores: valores as unknown as Json,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['permissoes'] }),
  })
}

export function useAssinarPermissao(p: { id: string; cliente_id: string }, perfilId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (imagem: Blob) => {
      const caminho = `clientes/${p.cliente_id}/permissao/${p.id}/${perfilId}-${Date.now()}.png`
      const envio = await supabase.storage
        .from('arquivos')
        .upload(caminho, imagem, { contentType: 'image/png' })
      if (envio.error) throw envio.error
      const { error } = await supabase.rpc('assinar_permissao', { permissao: p.id, caminho })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['permissoes'] }),
  })
}
