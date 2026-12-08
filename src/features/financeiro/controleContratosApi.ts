import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

import { SUBSTITUIDA_PELO_SISTEMA } from './notas'
import {
  linhasDoControle,
  type AnotacaoContrato,
  type AnotacaoMes,
  type ContratoDoControle,
  type LinhaControle,
  type NotaDoControle,
  type RegraRetencao,
} from './controleContratos'

const CLIENTE = 'cliente:clientes(id, nome, nome_fantasia, cpf_cnpj)'

/** Em páginas de 1000 (limite do Supabase). */
async function todas<T>(
  pagina: (de: number, ate: number) => PromiseLike<{ data: unknown; error: unknown }>,
) {
  const lista: T[] = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await pagina(inicio, inicio + 999)
    if (error) throw error
    const parte = (data ?? []) as T[]
    lista.push(...parte)
    if (parte.length < 1000) break
  }
  return lista
}

/** As linhas do controle de contratos de um mês ("2026-12"). */
export function useControleContratos(mes: string) {
  return useQuery({
    queryKey: ['financeiro', 'controle-contratos', mes],
    enabled: /^\d{4}-\d{2}$/.test(mes),
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<LinhaControle[]> => {
      const competencia = `${mes}-01`
      const [ano, m] = mes.split('-').map(Number)
      const anterior = m === 1 ? `${ano - 1}-12-01` : `${ano}-${String(m - 1).padStart(2, '0')}-01`
      const notasDoMes = (comp: string) =>
        todas<NotaDoControle>((de, ate) =>
          supabase
            .from('notas_fiscais')
            .select(
              `id, numero, status, motivo_cancelamento, contrato_id, descricao, valor_servico, vencimento, forma_pagamento,
               boleto_nosso_numero, iss_retido, aliquota_iss, pis_cofins_retidos, tp_ret_piscofins,
               valor_pis, valor_cofins, valor_csll, valor_irrf, valor_inss, ${CLIENTE},
               lancamento:lancamentos(antecipacao:antecipacoes(instituicao, desfeita))`,
            )
            .eq('tipo', 'contrato')
            .eq('competencia', comp)
            // Rascunhos e emitidas; das canceladas, só as substituídas pelo sistema.
            .or(`status.in.(rascunho,emitida),${SUBSTITUIDA_PELO_SISTEMA}`)
            .order('id')
            .range(de, ate),
        )
      const [contratos, notas, anotacoes, doMes, anteriores, regras] = await Promise.all([
        todas<ContratoDoControle>((de, ate) =>
          supabase
            .from('contratos')
            .select(
              `id, descricao, valor_mensal, status, dia_vencimento, dia_util_cobranca, forma_pagamento, ${CLIENTE}`,
            )
            .order('id')
            .range(de, ate),
        ),
        notasDoMes(competencia),
        todas<AnotacaoContrato>((de, ate) =>
          supabase
            .from('controle_contratos')
            .select('contrato_id, observacoes, aditivos, servicos, nome_fantasia')
            .order('contrato_id')
            .range(de, ate),
        ),
        todas<AnotacaoMes>((de, ate) =>
          supabase
            .from('controle_contratos_mes')
            .select('contrato_id, anotacao, conferido')
            .eq('competencia', competencia)
            .order('contrato_id')
            .range(de, ate),
        ),
        notasDoMes(anterior),
        todas<RegraRetencao>((de, ate) =>
          supabase
            .from('retencoes_contrato')
            .select(
              'contrato_id, desde, iss_retido, aliquota_iss, aliquota_csll, aliquota_irrf, aliquota_inss',
            )
            .lte('desde', competencia)
            .order('contrato_id')
            .range(de, ate),
        ),
      ])
      return linhasDoControle(contratos, notas, anotacoes, doMes, {
        regras,
        anteriores,
        competencia,
      })
    },
  })
}

export type DadosAnotacao = {
  contratoId: string
  mes: string
  observacoes?: string
  aditivos?: string
  servicos?: string
  nomeFantasia?: string
  anotacao?: string
  conferido?: boolean
}

/** Grava as observações/aditivos do contrato e a anotação/"conferido" do mês. */
export function useAnotarControle() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: async (d: DadosAnotacao) => {
      if (
        d.observacoes !== undefined ||
        d.aditivos !== undefined ||
        d.servicos !== undefined ||
        d.nomeFantasia !== undefined
      ) {
        const { error } = await supabase.from('controle_contratos').upsert(
          {
            contrato_id: d.contratoId,
            ...(d.observacoes !== undefined && { observacoes: d.observacoes.trim() }),
            ...(d.aditivos !== undefined && { aditivos: d.aditivos.trim() }),
            ...(d.servicos !== undefined && { servicos: d.servicos.trim() }),
            ...(d.nomeFantasia !== undefined && { nome_fantasia: d.nomeFantasia.trim() }),
          },
          { onConflict: 'contrato_id' },
        )
        if (error) throw error
      }
      if (d.anotacao !== undefined || d.conferido !== undefined) {
        const { error } = await supabase.from('controle_contratos_mes').upsert(
          {
            contrato_id: d.contratoId,
            competencia: `${d.mes}-01`,
            ...(d.anotacao !== undefined && { anotacao: d.anotacao.trim() }),
            ...(d.conferido !== undefined && { conferido: d.conferido }),
          },
          { onConflict: 'contrato_id,competencia' },
        )
        if (error) throw error
      }
    },
    // "Conferido" muda na hora na tela; se der erro, volta como estava.
    onMutate: async (d) => {
      const chave = ['financeiro', 'controle-contratos', d.mes]
      await cliente.cancelQueries({ queryKey: chave })
      const antes = cliente.getQueryData<LinhaControle[]>(chave)
      cliente.setQueryData<LinhaControle[]>(chave, (linhas) =>
        linhas?.map((l) =>
          l.contratoId === d.contratoId
            ? {
                ...l,
                ...(d.observacoes !== undefined && { observacoes: d.observacoes.trim() }),
                ...(d.aditivos !== undefined && { aditivos: d.aditivos.trim() }),
                ...(d.anotacao !== undefined && { anotacao: d.anotacao.trim() }),
                ...(d.conferido !== undefined && { conferido: d.conferido }),
              }
            : l,
        ),
      )
      return { antes, chave }
    },
    onError: (_e, _d, ctx) => {
      if (ctx) cliente.setQueryData(ctx.chave, ctx.antes)
    },
    onSettled: (_r, _e, d) =>
      cliente.invalidateQueries({ queryKey: ['financeiro', 'controle-contratos', d.mes] }),
  })
}
