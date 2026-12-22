import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Json, TablesInsert } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import type { Linha } from './regras'

const CHAVE = ['cronograma-servicos'] as const

function useMutacao<V>(fn: (v: V) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useLinhas() {
  return useQuery({
    queryKey: [...CHAVE, 'linhas'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('cronograma_servicos_lista')
      if (error) throw error
      return data as unknown as Linha[]
    },
  })
}

/** As O.S em que o sistema não soube qual é a linha. */
export function useConferir() {
  return useQuery({
    queryKey: [...CHAVE, 'conferir'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cronograma_servicos_conferir')
        .select(
          `os_id, categoria, pontos,
           os:ordens_servico(numero, cliente_id, endereco_id,
             cliente:clientes(nome, nome_fantasia), endereco:enderecos(apelido, logradouro, numero, cidade),
             tipo:tipos_servico(nome), execucao:os_execucao(data))`,
        )
        .is('resolvido_em', null)
        .order('criado_em')
      if (error) throw error
      const ids = data.flatMap((c) => c.pontos)
      const nomes = new Map<string, string>()
      if (ids.length) {
        const { data: pontos, error: e2 } = await supabase
          .from('pontos_controle')
          .select('id, numero, area, capacidade_litros, codigo_filtro')
          .in('id', ids)
        if (e2) throw e2
        for (const p of pontos)
          nomes.set(
            p.id,
            [
              `${p.numero}. ${p.area}`,
              p.capacidade_litros && `${(p.capacidade_litros / 1000).toLocaleString('pt-BR')} m³`,
              p.codigo_filtro && `filtro ${p.codigo_filtro}`,
            ]
              .filter(Boolean)
              .join(' · '),
          )
      }
      return data.map((c) => ({
        ...c,
        pontos: c.pontos.map((id) => ({ id, nome: nomes.get(id) ?? 'Item' })),
      }))
    },
  })
}
export type OsConferir = NonNullable<ReturnType<typeof useConferir>['data']>[number]

export function useResolver() {
  return useMutacao(
    async (v: {
      osId: string
      escolhas: { linha: string; pontos: string[] }[]
      nova?: boolean
    }) => {
      const { error } = await supabase.rpc('cronograma_servicos_resolver', {
        p_os: v.osId,
        escolhas: v.escolhas as unknown as Json,
        nova: v.nova ?? false,
      })
      if (error) throw error
    },
  )
}

type DadosLinha = Omit<TablesInsert<'cronograma_servicos'>, 'id'>

/** Salva a linha; `ligarTambem`: outras linhas do mesmo cliente, para ligar de uma vez. */
export function useSalvarLinha() {
  return useMutacao(async (v: { id?: string; dados: DadosLinha; ligarTambem?: string[] }) => {
    const { error } = v.id
      ? await supabase.from('cronograma_servicos').update(v.dados).eq('id', v.id)
      : await supabase.from('cronograma_servicos').insert(v.dados)
    if (error) throw error
    if (v.ligarTambem?.length) {
      const { error: e2 } = await supabase
        .from('cronograma_servicos')
        .update({ cliente_id: v.dados.cliente_id, endereco_id: v.dados.endereco_id })
        .in('id', v.ligarTambem)
        .is('cliente_id', null)
      if (e2) throw e2
    }
  })
}

export function useFeitos(linhaId: string) {
  return useQuery({
    queryKey: [...CHAVE, 'feitos', linhaId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cronograma_servicos_feitos')
        .select('id, data, pontos, operadores, observacao, os_id, os:ordens_servico(numero)')
        .eq('linha_id', linhaId)
        .order('data', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useRegistrarFeito() {
  return useMutacao(async (dados: TablesInsert<'cronograma_servicos_feitos'>) => {
    const { error } = await supabase.from('cronograma_servicos_feitos').insert(dados)
    if (error) throw error
  })
}

export function useApagarFeito() {
  return useMutacao(async (id: string) => {
    const { error } = await supabase.from('cronograma_servicos_feitos').delete().eq('id', id)
    if (error) throw error
  })
}
