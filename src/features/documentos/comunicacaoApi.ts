import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Json } from '@/lib/database.types'
import { formatarCpf } from '@/lib/documentos'
import { supabase } from '@/lib/supabase'

import {
  lerConteudo,
  type ConteudoComunicacao,
  type TecnicoComunicacao,
} from './comunicacaoModelos'

/*
 * Comunicação de serviço (migration 20270206120000_comunicacoes_servico.sql).
 * O escritório emite e baixa o PDF; não tem assinatura nem envio automático.
 */

export function useComunicacoes() {
  return useQuery({
    queryKey: ['comunicacoes', 'lista'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('comunicacoes_servico')
        .select('*')
        .order('data', { ascending: false })
        .order('criado_em', { ascending: false })
        .limit(300)
      if (error) throw error
      return data
    },
  })
}

export function useComunicacao(id: string | undefined) {
  return useQuery({
    queryKey: ['comunicacoes', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('comunicacoes_servico')
        .select('*')
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type Comunicacao = NonNullable<ReturnType<typeof useComunicacao>['data']>

export type DadosComunicacao = {
  modelo: string
  titulo: string
  clienteId: string
  enderecoId: string | null
  clienteNome: string
  data: string
  conteudo: ConteudoComunicacao
}

export function useSalvarComunicacao(id: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: DadosComunicacao) => {
      const campos = {
        modelo: d.modelo,
        titulo: d.titulo.trim(),
        endereco_id: d.enderecoId,
        cliente_nome: d.clienteNome.trim(),
        data: d.data,
        conteudo: d.conteudo as unknown as Json,
      }
      if (id) {
        const { error } = await supabase.from('comunicacoes_servico').update(campos).eq('id', id)
        if (error) throw error
        return id
      }
      const { data, error } = await supabase
        .from('comunicacoes_servico')
        .insert({ ...campos, cliente_id: d.clienteId })
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['comunicacoes'] }),
  })
}

export function useApagarComunicacao() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('comunicacoes_servico').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['comunicacoes'] }),
  })
}

const chaveNome = (nome: string) =>
  nome.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Técnico para escolher; `apelido` é o nome curto do usuário, quando o cadastro tem o completo. */
export type TecnicoConhecido = TecnicoComunicacao & { apelido?: string }

/**
 * Técnicos para escolher: primeiro o cadastro de Documentos > Operadores (nome completo,
 * CPF e RG), depois os que já foram em outras comunicações (RG e CPF da última vez) e
 * os da agenda.
 */
export function useTecnicosConhecidos() {
  return useQuery({
    queryKey: ['comunicacoes', 'tecnicos'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [cadastro, pessoas, agenda, anteriores] = await Promise.all([
        supabase.from('funcionarios_documentos').select('perfil_id, nome_completo, cpf, rg'),
        supabase.from('perfis').select('id, nome').eq('ativo', true),
        supabase.from('agenda_tecnicos').select('nome').eq('ativo', true).order('nome'),
        supabase
          .from('comunicacoes_servico')
          .select('conteudo')
          .order('criado_em', { ascending: false })
          .limit(200),
      ])
      if (cadastro.error) throw cadastro.error
      if (pessoas.error) throw pessoas.error
      if (agenda.error) throw agenda.error
      if (anteriores.error) throw anteriores.error
      const lista: TecnicoConhecido[] = []
      const usados = new Set<string>()
      const incluir = (t: TecnicoConhecido) => {
        const k = chaveNome(t.nome)
        if (!k || usados.has(k)) return
        usados.add(k)
        if (t.apelido) usados.add(chaveNome(t.apelido))
        lista.push(t)
      }
      const nomes = new Map(pessoas.data.map((p) => [p.id, p.nome]))
      for (const d of cadastro.data) {
        const curto = nomes.get(d.perfil_id)
        if (!curto) continue
        const completo = d.nome_completo.trim() || curto
        incluir({
          nome: completo,
          apelido: chaveNome(curto) !== chaveNome(completo) ? curto : undefined,
          rg: d.rg ?? '',
          cpf: d.cpf ? formatarCpf(d.cpf) : '',
        })
      }
      for (const c of anteriores.data) for (const t of lerConteudo(c.conteudo).tecnicos) incluir(t)
      for (const t of agenda.data) incluir({ nome: t.nome.trim(), rg: '', cpf: '' })
      return lista.sort((a, b) => a.nome.localeCompare(b.nome))
    },
  })
}

/**
 * O técnico conhecido com esse nome (sem diferenciar acento e maiúsculas). Vale também
 * o nome curto do usuário ("Wendel" acha o cadastro "Wendel da Silva").
 */
export function tecnicoPeloNome(
  lista: readonly TecnicoConhecido[] | undefined,
  nome: string,
): TecnicoConhecido | undefined {
  const k = chaveNome(nome)
  if (!k || !lista) return undefined
  return (
    lista.find((t) => chaveNome(t.nome) === k) ??
    lista.find((t) => t.apelido && chaveNome(t.apelido) === k)
  )
}

/** Veículos da frota para sugerir ("ONIX · Placa JCI9E13"). */
export function useVeiculosComunicacao() {
  return useQuery({
    queryKey: ['comunicacoes', 'veiculos'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('veiculos')
        .select('descricao, placa')
        .eq('ativo', true)
        .order('descricao')
      if (error) throw error
      return data.map((v) =>
        [v.descricao.trim(), v.placa && `Placa ${v.placa}`].filter(Boolean).join(' · '),
      )
    },
  })
}
