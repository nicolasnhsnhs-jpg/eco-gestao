import { useQuery } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

import type { OsNaoFaturada } from './projecaoFaturamento'

/** Rascunhos de nota de contrato do mês (competência) que ainda faltam emitir. */
export function useContratoAEmitir(inicio: string, fim: string) {
  return useQuery({
    queryKey: ['financeiro', 'notas', 'contrato-a-emitir', inicio, fim],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notas_fiscais')
        .select('valor_servico')
        .eq('status', 'rascunho')
        .eq('tipo', 'contrato')
        .gte('competencia', inicio)
        .lte('competencia', fim)
      if (error) throw error
      return {
        quantidade: data.length,
        valor: data.reduce((s, n) => s + Number(n.valor_servico), 0),
      }
    },
  })
}

/**
 * O.S avulsas agendadas no mês que ainda não foram faturadas: fora as de contrato
 * (entram na nota mensal), canceladas, rascunhos, treinamento, as já faturadas pela
 * O.S e as cuja proposta já foi faturada direto (Enviar ao financeiro).
 */
export function useOsNaoFaturadasDoMes(inicio: string, fim: string) {
  return useQuery({
    queryKey: ['os', 'nao-faturadas-mes', inicio, fim],
    queryFn: async () => {
      const linhas = []
      for (let de = 0; ; de += 1000) {
        const { data, error } = await supabase
          .from('ordens_servico')
          .select(
            `id, numero, data_agendada, status, etapas_total, tipo_servico_id,
             modelo:os_modelos(categoria),
             proposta:propostas(id, tipo, valor_total,
               itens:proposta_itens(id, ordem, descricao, quantidade, valor_unitario, tipo_servico_id)),
             conferencia:os_conferencia(taxa_faturada, adicional_valor)`,
          )
          .gte('data_agendada', inicio)
          .lte('data_agendada', fim)
          .eq('treinamento', false)
          .not('status', 'in', '(cancelada,rascunho)')
          .order('data_agendada')
          .order('id')
          .range(de, de + 999)
        if (error) throw error
        linhas.push(...data)
        if (data.length < 1000) break
      }

      const avulsas = linhas
        .map((o) => ({
          ...o,
          conferencia: Array.isArray(o.conferencia) ? (o.conferencia[0] ?? null) : o.conferencia,
        }))
        .filter(
          (o) =>
            o.modelo?.categoria !== 'contrato' &&
            o.proposta?.tipo !== 'contrato' &&
            !o.conferencia?.taxa_faturada,
        )

      // Proposta faturada direto pelo financeiro: a O.S já está na nota.
      const propostaIds = [
        ...new Set(avulsas.map((o) => o.proposta?.id).filter(Boolean)),
      ] as string[]
      const faturadas = new Set<string>()
      for (let i = 0; i < propostaIds.length; i += 200) {
        const { data, error } = await supabase
          .from('proposta_financeiro')
          .select('proposta_id')
          .in('proposta_id', propostaIds.slice(i, i + 200))
          .not('faturada_em', 'is', null)
          // Taxa faturada (ex.: deslocamento) não fatura o serviço: a OS segue na projeção.
          .neq('situacao', 'taxa')
        if (error) throw error
        for (const p of data) faturadas.add(p.proposta_id)
      }

      return avulsas
        .filter((o) => !o.proposta || !faturadas.has(o.proposta.id))
        .map((o): OsNaoFaturada => ({
          id: o.id,
          numero: o.numero,
          data_agendada: o.data_agendada,
          status: o.status,
          etapas_total: o.etapas_total,
          tipo_servico_id: o.tipo_servico_id,
          proposta: o.proposta
            ? {
                id: o.proposta.id,
                valor_total: Number(o.proposta.valor_total),
                itens: o.proposta.itens,
              }
            : null,
          adicional:
            o.conferencia?.adicional_valor != null ? Number(o.conferencia.adicional_valor) : null,
        }))
    },
  })
}
