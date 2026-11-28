/*
 * Monitoramento de poço: controle da cloração de água subterrânea.
 * Cada poço é um ponto de controle "ponto_coleta"; a medição da visita fica em
 * os_pontos.medicao_poco. As regras para concluir ficam no banco
 * (privado.pendencias_os) e usam os mesmos nomes de campo.
 */

import type { Json } from '@/lib/database.types'

export type BombaDosadora = 'funcionando' | 'desligada' | 'avariada'

export const BOMBA: Record<BombaDosadora, string> = {
  funcionando: 'Funcionando',
  desligada: 'Desligada',
  avariada: 'Avariada',
}

/** Medição de um poço numa visita (os_pontos.medicao_poco). */
export type MedicaoPoco = {
  consumo_humano?: boolean
  processos?: boolean
  /** % de injeção de hipoclorito. */
  injecao_pct?: number
  /** Concentração de cloro livre, em mg/L. */
  cloro_livre?: number
  bomba?: BombaDosadora
  vazamentos?: boolean
  reposicao?: boolean
  /** Litros de hipoclorito repostos. */
  quantidade_reposta?: number
}

/** Portaria 2914/11 MS: cloro livre de 0,2 a 5,0 mg/L, recomendável até 2,5 mg/L. */
export const CLORO_MINIMO = 0.2
export const CLORO_MAXIMO = 5
export const CLORO_RECOMENDADO = 2.5
export const REFERENCIA_CLORO =
  'Cloro livre (Portaria 2914/11 MS): de 0,2 até 5,0 mg/L — recomendável até 2,5 mg/L.'

/** Quantas etapas o poço ocupa na tela do operador (para numerar as seguintes). */
export const ETAPAS_POCO = 2

export const medicaoDe = (valor: Json | null | undefined): MedicaoPoco =>
  valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as MedicaoPoco) : {}

/** O que falta medir no poço (mesma regra do banco). */
export function medicaoIncompleta(m: MedicaoPoco): boolean {
  return (
    typeof m.injecao_pct !== 'number' ||
    typeof m.cloro_livre !== 'number' ||
    !m.bomba ||
    !(m.bomba in BOMBA) ||
    typeof m.vazamentos !== 'boolean' ||
    typeof m.reposicao !== 'boolean' ||
    (m.reposicao && typeof m.quantidade_reposta !== 'number')
  )
}

/** Aviso quando o cloro está fora da faixa (não impede de concluir). */
export function avisoCloro(cloro: number | undefined): string | null {
  if (typeof cloro !== 'number') return null
  if (cloro < CLORO_MINIMO) return 'Abaixo do mínimo (0,2 mg/L).'
  if (cloro > CLORO_MAXIMO) return 'Acima do máximo (5,0 mg/L).'
  if (cloro > CLORO_RECOMENDADO) return 'Acima do recomendável (2,5 mg/L).'
  return null
}

const numero = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const simNao = (b: boolean | undefined) => (b == null ? '—' : b ? 'Sim' : 'Não')

/** Linhas da medição para o PDF, na ordem da folha de papel. */
export function linhasMedicao(m: MedicaoPoco): [string, string][] {
  return [
    ['Consumo humano', simNao(m.consumo_humano)],
    ['Utilização em processos', simNao(m.processos)],
    ['% de injeção de hipoclorito', m.injecao_pct == null ? '—' : `${numero(m.injecao_pct)}%`],
    [
      'Concentração de cloro livre',
      m.cloro_livre == null
        ? '—'
        : [`${numero(m.cloro_livre)} mg/L`, avisoCloro(m.cloro_livre)].filter(Boolean).join(' · '),
    ],
    ['Bomba dosadora', m.bomba ? BOMBA[m.bomba] : '—'],
    ['Vazamentos aparentes', simNao(m.vazamentos)],
    [
      'Reposição de hipoclorito',
      m.reposicao == null
        ? '—'
        : m.reposicao
          ? `Sim${m.quantidade_reposta == null ? '' : ` · ${numero(m.quantidade_reposta)} L`}`
          : 'Não',
    ],
  ]
}
