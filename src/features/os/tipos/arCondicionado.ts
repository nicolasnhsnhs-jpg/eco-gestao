/*
 * Limpeza e higienização de aparelhos de ar-condicionado (modelo PMOC).
 * As regras para concluir ficam no banco (privado.pendencias_os) e usam os mesmos
 * nomes de campo.
 */

/** Resposta das limpezas: sim, não ou não se aplica. */
export const SIM_NAO_NA = { sim: 'Sim', nao: 'Não', na: 'Não se aplica' } as const
export type SimNaoNa = keyof typeof SIM_NAO_NA

/** As três limpezas de cada aparelho, como na ficha (campo em os_pontos). */
export const LIMPEZAS = [
  { campo: 'limpeza_serpentina', texto: 'Limpeza química da serpentina', curto: 'Serpentina' },
  {
    campo: 'limpeza_gabinete',
    texto: 'Limpeza do gabinete, aletas e veneziana',
    curto: 'Gabinete/aletas',
  },
  { campo: 'limpeza_dreno', texto: 'Limpeza do dreno e bandeja', curto: 'Dreno/bandeja' },
] as const

/** As duas fotos de cada aparelho (sim/não). */
export const FOTOS_APARELHO = [
  { campo: 'foto_etiqueta', texto: 'Foto da etiqueta do equipamento', curto: 'Foto etiqueta' },
  { campo: 'fotos_limpeza', texto: 'Fotos antes e depois da limpeza', curto: 'Fotos antes/depois' },
] as const

export const PRODUTO_PADRAO_AR =
  'Cloreto de benzalcônio · Notificação ANVISA nº 25351.559099/2017-59 · Lote 439, fab. 08/2026, validade 18 meses'

export const AVISO_FOTOS_AR =
  'É obrigatório o envio das fotos do processo de limpeza (antes e depois) e da imagem nítida da etiqueta de identificação do ar-condicionado.'

/** Quantas etapas o ar-condicionado ocupa na tela do operador. */
export const ETAPAS_AR = 2

/** Campos "planos" da execução (guardados em os_execucao.checklist). */
export type ChecklistAr = { produto_ml?: number }

/** Escopo (guardado no escopo da OS e do modelo). */
export type EscopoAr = { produto?: string }

/**
 * Item da OS que não foi feito nesta visita (ar-condicionado, coifa): as perguntas
 * dele deixam de ser pedidas. O motivo vai na observação do item.
 */
export const NAO_REALIZADO = {
  nao_realizado: 'Não realizado',
  outra_visita: 'Fica para outra visita',
  // Vêm do cadastro (O.S salva): item fora de uso que continua listado.
  sem_acesso: 'Sem acesso',
  desativado: 'Desativado',
} as const
export type NaoRealizado = keyof typeof NAO_REALIZADO

/** Os que o técnico marca na hora (os outros vêm marcados do cadastro). */
export const NAO_REALIZADO_NA_VISITA = ['nao_realizado', 'outra_visita'] as const

/** Situação fixa do item no cadastro (pontos_controle.situacao_fixa). */
export const SITUACAO_FIXA = { sem_acesso: 'Sem acesso', desativado: 'Desativado' } as const
export type SituacaoFixa = keyof typeof SITUACAO_FIXA

/** Aparelho sem alguma das limpezas ou das fotos respondidas (e não marcado como não feito). */
export function aparelhoIncompleto(p: {
  nao_realizado?: string | null
  limpeza_serpentina?: string | null
  limpeza_gabinete?: string | null
  limpeza_dreno?: string | null
  foto_etiqueta?: boolean | null
  fotos_limpeza?: boolean | null
}) {
  if (p.nao_realizado) return false
  return (
    p.limpeza_serpentina == null ||
    p.limpeza_gabinete == null ||
    p.limpeza_dreno == null ||
    p.foto_etiqueta == null ||
    p.fotos_limpeza == null
  )
}

/** "18.000 BTU" */
export const formatarBtu = (btu: number | null | undefined) =>
  btu ? `${btu.toLocaleString('pt-BR')} BTU` : ''
