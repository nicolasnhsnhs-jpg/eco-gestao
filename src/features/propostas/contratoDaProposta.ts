import { ehNoContrato } from './modelos'
import { valoresDoContrato, valorItem, type PropostaBase } from './pdf/dadosPdf'

/*
 * Proposta aprovada que vira contrato na ficha do cliente (aba Contratos):
 *   - proposta de contrato (tipo "contrato") → contrato novo, valor = parcela;
 *   - aditivo no contrato / contrato mensal → o valor por mês dos serviços soma
 *     no contrato ativo do cliente (sem contrato ativo, vira um novo).
 * Nesses casos a aprovação pede a data da 1ª visita, não a da execução.
 */

type Proposta = Pick<PropostaBase, 'tipo' | 'condicao_pagamento' | 'itens'> &
  Partial<Pick<PropostaBase, 'contrato_valor_anual' | 'contrato_parcelas'>>

export type TipoContratual = 'contrato' | 'aditivo'

/** Contrato novo, aditivo, ou nada (serviço avulso comum). */
export function tipoContratual(p: Pick<Proposta, 'tipo' | 'condicao_pagamento'>) {
  if (p.tipo === 'contrato') return 'contrato' as const
  if (ehNoContrato(p.condicao_pagamento)) return 'aditivo' as const
  return null
}

// O banco aceita até 200 caracteres na descrição do contrato.
const MAX_DESCRICAO = 200

/** O que vai para o contrato: valor por mês, quantos meses e a descrição. */
export function dadosDoContrato(p: Proposta) {
  const tipo = tipoContratual(p)
  if (!tipo) return null
  const descricao = juntarAte(p.itens.map((i) => i.descricao.trim()).filter(Boolean), MAX_DESCRICAO)
  if (tipo === 'contrato') {
    const { parcela, parcelas } = valoresDoContrato(p as PropostaBase)
    return { tipo, valorMensal: parcela, meses: parcelas, descricao }
  }
  // Aditivo: só o que é cobrado por mês entra na mensalidade.
  const mensais = p.itens.filter((i) => i.cobranca === 'mensal')
  const valorMensal = mensais.reduce((s, i) => s + Math.round(valorItem(i) * 100), 0) / 100
  return {
    tipo,
    valorMensal,
    meses: null,
    descricao:
      juntarAte(mensais.map((i) => i.descricao.trim()).filter(Boolean), MAX_DESCRICAO) || descricao,
  }
}

/** "A + B + C", parando antes de passar do limite. */
function juntarAte(partes: string[], max: number) {
  let texto = ''
  for (const parte of partes) {
    const proximo = texto ? `${texto} + ${parte}` : parte
    if (proximo.length > max) return texto || parte.slice(0, max)
    texto = proximo
  }
  return texto
}
