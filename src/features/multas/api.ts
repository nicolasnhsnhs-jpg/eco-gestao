import { FunctionsHttpError } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Tables } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

/*
 * Multas dos veículos (aba Multas, só o RS por enquanto; Administrador e ADM principal).
 * A função "multas" consulta o Detran-RS pela Infosimples e grava em public.multas;
 * a tela lê, anota a indicação do condutor e cadastra o Renavam de cada veículo.
 */

export type Multa = Tables<'multas'> & {
  veiculo: { placa: string; sigla: string | null; descricao: string } | null
}

export type VeiculoMultas = {
  id: string
  placa: string
  sigla: string | null
  descricao: string
  ativo: boolean
  renavam: string | null
  consultado_em: string | null
  erro: string | null
}

export type ResultadoConsulta = {
  veiculoId: string
  placa: string
  ok: boolean
  mensagem: string
  encontradas: number
  novas: number
}

const CHAVE = ['multas'] as const

/** Todas as multas, das mais recentes para as mais antigas. */
export function useMultas() {
  return useQuery({
    queryKey: [...CHAVE, 'lista'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('multas')
        .select('*, veiculo:veiculos(placa, sigla, descricao)')
        .order('data_infracao', { ascending: false, nullsFirst: false })
        .order('hora', { ascending: false })
      if (error) throw error
      return data as Multa[]
    },
  })
}

/** Veículos da empresa com o Renavam (quem não tem não entra na consulta). */
export function useVeiculosMultas() {
  return useQuery({
    queryKey: [...CHAVE, 'veiculos'],
    queryFn: async () => {
      const [veiculos, renavams] = await Promise.all([
        supabase
          .from('veiculos')
          .select('id, placa, sigla, descricao, ativo')
          .order('ativo', { ascending: false })
          .order('sigla', { nullsFirst: false })
          .order('placa'),
        supabase.from('multas_veiculos').select('veiculo_id, renavam, consultado_em, erro'),
      ])
      if (veiculos.error) throw veiculos.error
      if (renavams.error) throw renavams.error
      const porVeiculo = new Map(renavams.data.map((r) => [r.veiculo_id, r]))
      return veiculos.data.map((v): VeiculoMultas => {
        const r = porVeiculo.get(v.id)
        return {
          ...v,
          renavam: r?.renavam ?? null,
          consultado_em: r?.consultado_em ?? null,
          erro: r?.erro ?? null,
        }
      })
    },
  })
}

/** "123.456.789-01" → "12345678901"; vazio → null. Válido: 9 a 11 números. */
export function limparRenavam(texto: string): string | null {
  const s = texto.replace(/\D/g, '')
  return s ? s : null
}

export const renavamValido = (s: string | null) => s === null || /^\d{9,11}$/.test(s)

export function useSalvarRenavam() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ veiculoId, renavam }: { veiculoId: string; renavam: string | null }) => {
      if (!renavamValido(renavam)) throw new Error('O Renavam tem de 9 a 11 números.')
      const { error } = renavam
        ? await supabase
            .from('multas_veiculos')
            .upsert({ veiculo_id: veiculoId, renavam, erro: null }, { onConflict: 'veiculo_id' })
        : await supabase.from('multas_veiculos').delete().eq('veiculo_id', veiculoId)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'veiculos'] }),
  })
}

/** Anotações de quem cuida da multa (a indicação em si é no gov.br ou no papel). */
export function useAnotarMulta() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (m: {
      id: string
      condutor: string
      indicado_em: string | null
      observacao: string
    }) => {
      const { error } = await supabase
        .from('multas')
        .update({
          condutor: m.condutor.trim(),
          indicado_em: m.indicado_em || null,
          observacao: m.observacao.trim(),
          vista_em: new Date().toISOString(),
        })
        .eq('id', m.id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'lista'] }),
  })
}

/** Tira o destaque de "nova" das multas que ainda não foram vistas. */
export function useMarcarVistas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (!ids.length) return
      const { error } = await supabase
        .from('multas')
        .update({ vista_em: new Date().toISOString() })
        .in('id', ids)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'lista'] }),
  })
}

/** "Consultar agora": um veículo ou todos os que têm Renavam. */
export function useConsultarMultas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (veiculoId?: string) => {
      const { data, error } = await supabase.functions.invoke('multas', {
        body: { acao: 'consultar', veiculoId },
      })
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const detalhe = (await error.context.json().catch(() => null)) as {
            erro?: string
          } | null
          throw new Error(detalhe?.erro ?? 'A consulta de multas falhou.')
        }
        throw new Error('Não foi possível falar com o servidor da consulta de multas.')
      }
      return data as { resultados: ResultadoConsulta[]; pulados: number; aviso?: string }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CHAVE }),
  })
}

// -----------------------------------------------------------------------------
// Regras da tela
// -----------------------------------------------------------------------------

/** Dias até uma data "AAAA-MM-DD", contando de hoje (negativo = já passou). */
export function diasAte(iso: string, hoje = new Date()): number {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  const alvo = Date.UTC(a, m - 1, d)
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((alvo - base) / 86_400_000)
}

export type SituacaoPrazo =
  | { tipo: 'indicado' }
  | { tipo: 'sem-prazo' }
  | { tipo: 'vencido'; dias: number }
  | { tipo: 'urgente' | 'no-prazo'; dias: number }

/** Situação do prazo de indicar o condutor. "Urgente" = 7 dias ou menos. */
export function situacaoDoPrazo(
  m: Pick<Multa, 'indicado_em' | 'limite_condutor'>,
  hoje = new Date(),
): SituacaoPrazo {
  if (m.indicado_em) return { tipo: 'indicado' }
  if (!m.limite_condutor) return { tipo: 'sem-prazo' }
  const dias = diasAte(m.limite_condutor, hoje)
  if (dias < 0) return { tipo: 'vencido', dias: -dias }
  return { tipo: dias <= 7 ? 'urgente' : 'no-prazo', dias }
}
