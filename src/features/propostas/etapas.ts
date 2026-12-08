/*
 * Serviço em mais de uma etapa (ex.: limpeza de reservatório em 3 dias).
 * A 1ª etapa é a execução da proposta (execucao_data/hora); da 2ª em diante ficam
 * em proposta_etapas. Cada etapa vira uma O.S própria ("Etapa 2 de 3").
 */

export type EtapaExecucao = { etapa: number; data: string; hora: string | null }

type ComExecucao = {
  execucao_data: string | null
  execucao_hora: string | null
  etapas?: { etapa: number; data: string; hora: string | null }[] | null
}

/** Todas as etapas da proposta, na ordem (vazio = sem dia marcado). */
export function etapasDaProposta(p: ComExecucao): EtapaExecucao[] {
  if (!p.execucao_data) return []
  const demais = [...(p.etapas ?? [])]
    .sort((a, b) => a.etapa - b.etapa)
    .map((e, i) => ({ etapa: i + 2, data: e.data, hora: e.hora }))
  return [{ etapa: 1, data: p.execucao_data, hora: p.execucao_hora }, ...demais]
}

/** "Etapa 2 de 3" (vazio quando o serviço é de uma etapa só). */
export function textoEtapa(etapa: number | null | undefined, total: number | null | undefined) {
  return etapa && total && total > 1 ? `Etapa ${etapa} de ${total}` : ''
}

/**
 * Confere as etapas digitadas na janela: todas com dia, cada uma no mesmo dia ou
 * depois da anterior. Devolve a mensagem do problema, ou null.
 */
export function problemaNasEtapas(etapas: { data: string }[]): string | null {
  for (let i = 0; i < etapas.length; i++) {
    if (!etapas[i].data) return `Informe o dia da etapa ${i + 1}.`
    if (i > 0 && etapas[i].data < etapas[i - 1].data) {
      return `A etapa ${i + 1} está antes da etapa ${i}.`
    }
  }
  return null
}
