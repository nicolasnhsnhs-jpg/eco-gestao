import type { PontoOs } from '../os/pragasApi'
import { OCORRENCIAS, type ChecklistPragas, type Ocorrencia } from '../os/tipos/pragas'

import type { OsParaRelatorio, RelatorioMensal, VisitaRelatorio } from './montarRelatorio'

/*
 * Relatório "modelo completo" (o da Neovia): além do texto de cada visita, a
 * planilha de ocorrências de cada visita e cinco gráficos:
 *
 *   1. Pontos externos por visita: instalados, consumidos, degradados, substituídos.
 *   2. Pontos internos por visita: o mesmo, mais os capturados.
 *   3. Anual: consumos e capturas de cada visita, desde o início do histórico.
 *   4. Volume total de pragas do mês (soma das planilhas de ocorrências).
 *   5. Histórico mensal: o volume de pragas de cada mês (sem formigas, como o
 *      relatório da Neovia: a aplicação contra formigas é rotina na área externa).
 *
 * Tudo vem pré-preenchido das O.S e pode ser corrigido na tela (as O.S de papel
 * entram digitadas). O histórico (3 e 5) vem do último relatório completo emitido
 * para o cliente, então cada mês continua o anterior.
 */

/** Uma visita nos gráficos dos pontos (externos ou internos). Data em ISO. */
export type LinhaDispositivos = {
  data: string
  instalados: number
  consumidos: number
  capturados: number
  degradados: number
  substituidos: number
}

export type BarraAnual = { data: string; consumidos: number; capturados: number }
export type ContagemPraga = { praga: string; n: number }
/** Um mês do histórico: "2026-11", a praga e o total (vivos + mortos). */
export type MesHistorico = { mes: string; praga: string; n: number }

/** Linha da planilha de ocorrências de uma visita (vazio = "-"). */
export type OcorrenciaVisita = {
  praga: string
  vivos: number | null
  mortos: number | null
  comentario: string
}

export type RelatorioCompleto = {
  /** Mês do relatório ("2026-11"): o que é deste mês é recalculado, o anterior é histórico. */
  mes: string
  externos: LinhaDispositivos[]
  internos: LinhaDispositivos[]
  anual: BarraAnual[]
  pragasMes: ContagemPraga[]
  historicoMensal: MesHistorico[]
}

/** Fora do histórico mensal (como no relatório da Neovia); continuam no volume do mês. */
const FORA_DO_HISTORICO = new Set(['Formigas'])

/** As pragas da planilha, na ordem da O.S. */
export const PRAGAS_PLANILHA = Object.values(OCORRENCIAS) as string[]

/** Porta-isca marcado como retirado no nome do local ("Tendas (RETIRADO)") não conta. */
const retirado = (p: Pick<PontoOs, 'area' | 'observacao_fixa'>) =>
  /retirad/i.test(p.area) || /^\s*retirad/i.test(p.observacao_fixa ?? '')

const conta = (pontos: PontoOs[], codigos: string[]) =>
  pontos.filter((p) => p.situacao && codigos.includes(p.situacao)).length

/** Externos = PIE e isca exposta; internos = PII. Sem os retirados. */
export function dispositivosDaOs(
  os: Pick<OsParaRelatorio, 'data' | 'pontos'>,
  lado: 'externos' | 'internos',
): LinhaDispositivos | null {
  const iscas = os.pontos.filter((p) => p.tipo === 'porta_isca')
  if (iscas.length === 0) return null
  const doLado = iscas.filter(
    (p) =>
      !retirado(p) && (lado === 'internos' ? p.forma_iscagem === 'PII' : p.forma_iscagem !== 'PII'),
  )
  if (doLado.length === 0) return null
  return {
    data: os.data,
    instalados: doLado.length,
    consumidos: conta(doLado, ['MC', 'CT']),
    capturados: conta(doLado, ['CAP', 'SC']),
    degradados: conta(doLado, ['DT']),
    substituidos: conta(doLado, ['CT', 'DT', 'SC', 'T']),
  }
}

/** Planilha de ocorrências da O.S (as 12 pragas, na ordem), ou null se a O.S não tem. */
export function ocorrenciasDaOs(os: OsParaRelatorio): OcorrenciaVisita[] | null {
  if (os.formulario !== 'pragas' || !os.pontos.some((p) => p.tipo === 'porta_isca')) return null
  const anotadas = ((os.checklist ?? {}) as ChecklistPragas).ocorrencias ?? {}
  return (Object.entries(OCORRENCIAS) as [keyof typeof OCORRENCIAS, string][]).map(
    ([chave, nome]) => {
      const o: Ocorrencia = anotadas[chave] ?? {}
      return {
        praga: nome,
        vivos: o.vivos || null,
        mortos: o.mortos || null,
        comentario: o.comentario?.trim() ?? '',
      }
    },
  )
}

export const planilhaVazia = (): OcorrenciaVisita[] =>
  PRAGAS_PLANILHA.map((praga) => ({ praga, vivos: null, mortos: null, comentario: '' }))

/** Soma vivos + mortos de cada praga em todas as visitas do mês. */
export function pragasDoMes(visitas: Pick<VisitaRelatorio, 'ocorrencias'>[]): ContagemPraga[] {
  const totais = new Map<string, number>()
  for (const v of visitas)
    for (const o of v.ocorrencias ?? []) {
      const n = (o.vivos ?? 0) + (o.mortos ?? 0)
      if (n > 0) totais.set(o.praga, (totais.get(o.praga) ?? 0) + n)
    }
  return [...totais].map(([praga, n]) => ({ praga, n }))
}

/**
 * Refaz o que é deste mês a partir das tabelas: o volume de pragas (das planilhas
 * das visitas), as barras do mês no gráfico anual (externos + internos) e o mês no
 * histórico. O que é de meses anteriores fica como está.
 */
export function recalcularCompleto(r: RelatorioMensal): RelatorioMensal {
  const c = r.completo
  if (!c) return r
  const doMes = (data: string) => data.slice(0, 7) === c.mes
  const pragasMes = pragasDoMes(r.visitas)

  const porData = new Map<string, BarraAnual>()
  for (const l of [...c.externos, ...c.internos]) {
    if (!l.data) continue
    const atual = porData.get(l.data) ?? { data: l.data, consumidos: 0, capturados: 0 }
    atual.consumidos += l.consumidos
    atual.capturados += l.capturados
    porData.set(l.data, atual)
  }
  const anual = [...c.anual.filter((b) => !doMes(b.data)), ...porData.values()].sort((a, b) =>
    a.data.localeCompare(b.data),
  )
  const historicoMensal = [
    ...c.historicoMensal.filter((h) => h.mes !== c.mes),
    ...pragasMes
      .filter((p) => !FORA_DO_HISTORICO.has(p.praga))
      .map((p) => ({ mes: c.mes, praga: p.praga, n: p.n })),
  ].sort((a, b) => a.mes.localeCompare(b.mes))
  return { ...r, completo: { ...c, pragasMes, anual, historicoMensal } }
}

/**
 * Monta a parte completa a partir das O.S do mês e do relatório completo anterior
 * do cliente (de onde vem o histórico).
 */
export function montarCompleto(
  r: RelatorioMensal,
  lista: OsParaRelatorio[],
  mes: string,
  anterior: RelatorioCompleto | null,
): RelatorioMensal {
  const ordenadas = [...lista].sort((a, b) => a.data.localeCompare(b.data))
  const linhas = (lado: 'externos' | 'internos') =>
    ordenadas.map((os) => dispositivosDaOs(os, lado)).filter((l): l is LinhaDispositivos => !!l)
  const porId = new Map(lista.map((os) => [os.id, os]))
  const visitas = r.visitas.map((v) => {
    const os = porId.get(v.osId)
    return { ...v, ocorrencias: os ? ocorrenciasDaOs(os) : (v.ocorrencias ?? null) }
  })
  const antes = (data: string) => data.slice(0, 7) < mes
  return recalcularCompleto({
    ...r,
    visitas,
    completo: {
      mes,
      externos: linhas('externos'),
      internos: linhas('internos'),
      anual: (anterior?.anual ?? []).filter((b) => antes(b.data)),
      pragasMes: [],
      historicoMensal: (anterior?.historicoMensal ?? []).filter((h) => h.mes < mes),
    },
  })
}

/** "2026-11-03" → "03/11/26" (rótulo curto dos gráficos). */
export const dataCurta = (iso: string) => {
  const [a, m, d] = iso.split('-')
  return d && m && a ? `${d}/${m}/${a.slice(2)}` : iso
}

/** "2026-11" → "11/26". */
export const mesCurto = (mes: string) => {
  const [a, m] = mes.split('-')
  return m && a ? `${m}/${a.slice(2)}` : mes
}
