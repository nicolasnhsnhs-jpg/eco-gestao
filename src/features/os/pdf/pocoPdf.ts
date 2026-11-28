import type { PontoOs } from '../pragasApi'
import { REFERENCIA_CLORO, linhasMedicao, medicaoDe } from '../tipos/poco'
import type { EscritorPdf } from './pragasPdf'

/** Medições do monitoramento de poço no PDF da OS, na ordem da folha de papel. */
export function escreverPoco(w: EscritorPdf, pontos: PontoOs[]) {
  const lista = pontos.filter((p) => p.tipo === 'ponto_coleta').sort((a, b) => a.numero - b.numero)
  w.secao('Controle e monitoramento de cloração para águas subterrâneas')
  for (const p of lista) {
    w.secao(`${String(p.numero).padStart(2, '0')} · ${p.area}`)
    for (const [rotulo, valor] of linhasMedicao(medicaoDe(p.medicao_poco))) w.campo(rotulo, valor)
    if (p.observacao?.trim()) w.campo('Observação', p.observacao.trim())
  }
  w.campo('Referência', REFERENCIA_CLORO)
}
