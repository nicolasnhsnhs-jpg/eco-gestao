import { somarDias } from '@/lib/datas'
import { paraCentavos } from '@/lib/dinheiro'

import { valorDaProposta, type ItemProposta } from './notaDaOs'

/*
 * Projeção do faturamento do mês (Financeiro > Faturamento): quanto o mês deve
 * fechar se as notas avulsas continuarem saindo no mesmo ritmo, e quanto ainda
 * está agendado e não foi faturado.
 *
 * As notas de contrato saem quase todas no dia 01: não entram no "ritmo" (senão a
 * projeção dobraria o contrato). Contam pelo que já saiu mais os rascunhos de
 * contrato do mês que ainda faltam emitir.
 */

/** Dias de segunda a sexta entre as duas datas (com elas). Feriados não descontados. */
export function diasUteis(de: string, ate: string): number {
  let total = 0
  for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) {
    const semana = new Date(`${dia}T12:00:00`).getDay()
    if (semana !== 0 && semana !== 6) total++
  }
  return total
}

export type ProjecaoMes = {
  /** Dias úteis do mês já passados (com hoje) e do mês inteiro. */
  diasPassados: number
  diasDoMes: number
  /** Avulsas projetadas para o mês inteiro, no ritmo de hoje. */
  avulsasProjetadas: number
  /** Contrato já emitido + rascunhos de contrato do mês ainda não emitidos. */
  contrato: number
  /** Total que o mês deve fechar no ritmo atual. */
  total: number
}

/**
 * Projeção pelo ritmo: avulsas emitidas ÷ dias úteis passados × dias úteis do mês,
 * mais o contrato (emitido + rascunhos a emitir), que não acompanha o ritmo.
 */
export function projetarMes(d: {
  inicio: string
  fim: string
  hoje: string
  avulsasEmitidas: number
  contratoEmitido: number
  contratoAEmitir: number
}): ProjecaoMes {
  const diasDoMes = diasUteis(d.inicio, d.fim)
  const ate = d.hoje < d.fim ? d.hoje : d.fim
  const diasPassados = ate < d.inicio ? 0 : diasUteis(d.inicio, ate)
  const avulsasProjetadas =
    diasPassados > 0
      ? Math.round((paraCentavos(d.avulsasEmitidas) * diasDoMes) / diasPassados) / 100
      : d.avulsasEmitidas
  const contrato = (paraCentavos(d.contratoEmitido) + paraCentavos(d.contratoAEmitir)) / 100
  return {
    diasPassados,
    diasDoMes,
    avulsasProjetadas,
    contrato,
    total: (paraCentavos(avulsasProjetadas) + paraCentavos(contrato)) / 100,
  }
}

/** O.S avulsa do mês que ainda não foi faturada, como a consulta traz. */
export type OsNaoFaturada = {
  id: string
  numero: string
  data_agendada: string
  status: string
  etapas_total: number | null
  tipo_servico_id: string | null
  proposta: { id: string; valor_total: number; itens: ItemProposta[] } | null
  adicional: number | null
}

/**
 * Valor provável da O.S: o da proposta (itens do mesmo serviço) dividido pelas
 * etapas, quando o serviço é em etapas (o valor da proposta é do serviço inteiro),
 * mais o adicional anotado na conferência. Sem proposta: só o adicional, ou null.
 */
export function valorProvavel(os: OsNaoFaturada): number | null {
  const p = os.proposta
  const proposta = p
    ? valorDaProposta({
        tipo_servico_id: os.tipo_servico_id,
        proposta: {
          ...p,
          numero: null,
          prazo_pagamento_dias: null,
          prazos_pagamento: null,
          condicao_pagamento: null,
        },
      })
    : null
  const adicional = paraCentavos(os.adicional ?? 0)
  if (proposta == null) return adicional > 0 ? adicional / 100 : null
  const etapas = os.etapas_total && os.etapas_total > 1 ? os.etapas_total : 1
  return (Math.round(paraCentavos(proposta) / etapas) + adicional) / 100
}

export type ResumoNaoFaturadas = {
  /** Já realizadas (concluída/conferida), esperando a nota. */
  realizadas: { quantidade: number; valor: number }
  /** Ainda vão acontecer (agendada/em execução). */
  aRealizar: { quantidade: number; valor: number }
  /** O.S sem proposta ligada: o valor não é conhecido. */
  semValor: number
  total: number
}

export function resumirNaoFaturadas(lista: OsNaoFaturada[]): ResumoNaoFaturadas {
  const realizadas = { quantidade: 0, centavos: 0 }
  const aRealizar = { quantidade: 0, centavos: 0 }
  let semValor = 0
  for (const os of lista) {
    const grupo = os.status === 'concluida' || os.status === 'conferida' ? realizadas : aRealizar
    grupo.quantidade++
    const valor = valorProvavel(os)
    if (valor == null) semValor++
    else grupo.centavos += paraCentavos(valor)
  }
  return {
    realizadas: { quantidade: realizadas.quantidade, valor: realizadas.centavos / 100 },
    aRealizar: { quantidade: aRealizar.quantidade, valor: aRealizar.centavos / 100 },
    semValor,
    total: (realizadas.centavos + aRealizar.centavos) / 100,
  }
}
