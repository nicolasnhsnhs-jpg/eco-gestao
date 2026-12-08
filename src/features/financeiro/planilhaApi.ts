import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { hojeISO } from '@/lib/datas'
import { supabase } from '@/lib/supabase'

import { FILTRO_EMITIDAS_E_SUBSTITUIDAS } from './notas'
import {
  linhaDaPlanilha,
  ordenarPlanilha,
  type EnderecoCidade,
  type LinhaPlanilha,
  type NotaParaPlanilha,
} from './planilhaFaturamento'

const CAMPOS = `
  id, numero, status, motivo_cancelamento, data_emissao, tipo, descricao, valor_servico, vencimento, municipio_prestacao,
  forma_pagamento, boleto_banco, iss_retido, aliquota_iss, pis_cofins_retidos, tp_ret_piscofins,
  valor_pis, valor_cofins, valor_csll, valor_irrf, valor_inss,
  cliente:clientes(id, nome, nome_fantasia),
  contrato:contratos(endereco_id),
  lancamento:lancamentos(
    status, vencimento, data_pagamento,
    conta:contas_bancarias(nome, banco),
    antecipacao:antecipacoes(instituicao, desfeita)
  )
`

export type FiltroPlanilha = {
  de: string
  ate: string
  tipo: 'todos' | 'contrato' | 'avulsa'
}

/**
 * As notas emitidas de `de` até `ate` (inclusive) no molde da planilha, na ordem da
 * numeração. Rascunhos e canceladas ficam de fora, como no Faturamento; a substituída pelo
 * sistema aparece marcada (vai para a planilha do financeiro), mas não soma.
 */
export function usePlanilhaFaturamento(f: FiltroPlanilha) {
  return useQuery({
    queryKey: ['financeiro', 'notas', 'planilha', f],
    enabled: !!f.de && !!f.ate && f.de <= f.ate,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<LinhaPlanilha[]> => {
      const notas: NotaParaPlanilha[] = []
      // Em páginas de 1000 (limite do Supabase), para um ano inteiro não ficar cortado.
      for (let inicio = 0; ; inicio += 1000) {
        let consulta = supabase
          .from('notas_fiscais')
          .select(CAMPOS)
          .or(FILTRO_EMITIDAS_E_SUBSTITUIDAS)
          .gte('data_emissao', f.de)
          .lte('data_emissao', f.ate)
          .order('data_emissao')
          .order('id')
          .range(inicio, inicio + 999)
        if (f.tipo !== 'todos') consulta = consulta.eq('tipo', f.tipo)
        const { data, error } = await consulta
        if (error) throw error
        notas.push(...(data as unknown as NotaParaPlanilha[]))
        if (data.length < 1000) break
      }

      // Endereços dos clientes, para a cidade (em lotes, a lista de ids vai no endereço).
      const ids = [...new Set(notas.map((n) => n.cliente?.id).filter((id): id is string => !!id))]
      const enderecos: EnderecoCidade[] = []
      for (let i = 0; i < ids.length; i += 150) {
        const { data, error } = await supabase
          .from('enderecos')
          .select('id, cliente_id, cidade, codigo_ibge, principal, ativo')
          .in('cliente_id', ids.slice(i, i + 150))
        if (error) throw error
        enderecos.push(...data)
      }
      const porCliente = new Map<string, EnderecoCidade[]>()
      for (const e of enderecos) {
        const lista = porCliente.get(e.cliente_id) ?? []
        lista.push(e)
        porCliente.set(e.cliente_id, lista)
      }

      const hoje = hojeISO()
      return ordenarPlanilha(
        notas.map((n) => linhaDaPlanilha(n, porCliente.get(n.cliente?.id ?? '') ?? [], hoje)),
      )
    },
  })
}
