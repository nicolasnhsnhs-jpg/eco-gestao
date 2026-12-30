import type { CamposExecucao } from '../api'
import { faltaResponder } from '../ocorrencias'
import type { ChecklistAgua } from '../tipos/agua'
import { aparelhoIncompleto, type ChecklistAr } from '../tipos/arCondicionado'
import type { ChecklistBebedouro } from '../tipos/bebedouro'
import { medicaoDe, medicaoIncompleta } from '../tipos/poco'
import type { ChecklistCoifa } from '../tipos/coifa'
import { ESPECIES, type ChecklistPragas } from '../tipos/pragas'
import { codigoValido, quantidadeValida, residuoDoChecklist } from '../tipos/residuo'
import type { ChecklistTelas } from '../tipos/telas'

/*
 * O que falta para concluir a OS — a MESMA regra de privado.pendencias_os no banco
 * (migrations 20270210120100, 20270412120000 e 20270414120000). O celular usa esta cópia para concluir
 * sem internet; quando o sinal volta, o banco confere de novo e é quem garante.
 * Se mudar uma, mude a outra (os testes de pendencias.test.ts e de os*.sql ajudam).
 */

type Ponto = {
  observacao?: string | null
  tipo: string
  numero: number
  area: string
  situacao_armadilha?: string | null
  capturas?: unknown
  sujidade?: string | null
  quantidade_telas?: number | null
  nao_realizado?: string | null
  limpo?: boolean | null
  coletado?: boolean | null
  hora_coleta?: string | null
  limpeza_serpentina?: string | null
  limpeza_gabinete?: string | null
  limpeza_dreno?: string | null
  foto_etiqueta?: boolean | null
  fotos_limpeza?: boolean | null
  medicao_poco?: unknown
}

/** Todas as espécies da ficha com número (0 quando a armadilha não pegou nada). */
export function capturasCompletas(capturas: unknown) {
  const c = (capturas ?? {}) as Record<string, unknown>
  return Object.keys(ESPECIES).every((codigo) => typeof c[codigo] === 'number')
}

const vazio = (texto: unknown) => typeof texto !== 'string' || texto.trim() === ''

const ORDEM_HORARIOS = [
  ['hora_chegada', 'a chegada', 'da chegada'],
  ['hora_inicio', 'o início', 'do início'],
  ['hora_termino', 'o término', 'do término'],
  ['hora_saida', 'a saída', 'da saída'],
] as const

const hhmm = (valor: string) =>
  new Date(valor).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })

/**
 * A mesma regra de os_execucao.horarios_em_ordem: chegada ≤ início ≤ término ≤
 * saída. Devolve o primeiro problema, em português, ou null.
 */
export function horariosForaDeOrdem(e: CamposExecucao): string | null {
  const preenchidos = ORDEM_HORARIOS.filter(([campo]) => !!e[campo])
  for (let i = 1; i < preenchidos.length; i++) {
    const [campoAntes, , nomeAntes] = preenchidos[i - 1]
    const [campo, nome] = preenchidos[i]
    const antes = e[campoAntes]!
    const depois = e[campo]!
    if (new Date(depois).getTime() < new Date(antes).getTime()) {
      return `${nome} (${hhmm(depois)}) está antes ${nomeAntes} (${hhmm(antes)})`
    }
  }
  return null
}

const UM_DIA = 24 * 60 * 60 * 1000
/** Até quantas horas depois do horário anterior ainda é "passou da meia-noite". */
const VIRADA_MAXIMA = 12 * 60 * 60 * 1000

/**
 * Serviço que vira a noite (início 21:15, término 00:10): o operador digita só a hora
 * e ela cai no dia da O.S, ficando "antes" do horário anterior. Quando um dia a mais
 * deixa o horário até 12 h depois do anterior, ele passou da meia-noite: devolve os
 * horários com o dia seguinte (ou null se não há o que ajustar). Um engano comum
 * (início 07:50 com chegada 08:00) não vira, porque daria quase um dia inteiro.
 */
export function horariosComVirada(
  e: CamposExecucao,
): Partial<Pick<CamposExecucao, (typeof ORDEM_HORARIOS)[number][0]>> | null {
  const ajuste: Record<string, string> = {}
  let anterior: number | null = null
  for (const [campo] of ORDEM_HORARIOS) {
    const valor = e[campo]
    if (!valor) continue
    let t = new Date(valor).getTime()
    if (anterior !== null && t < anterior && t + UM_DIA - anterior <= VIRADA_MAXIMA) {
      t += UM_DIA
      ajuste[campo] = new Date(t).toISOString()
    }
    anterior = t
  }
  return Object.keys(ajuste).length > 0 ? ajuste : null
}

/** Fotos de antes e depois da OS (as que já subiram e as que estão no celular). */
export type FotosDaOs = { exigidas: boolean; antes: number; depois: number }

export function pendenciasLocais(
  formulario:
    | 'generico'
    | 'pragas'
    | 'coifa'
    | 'bebedouro'
    | 'telas'
    | 'agua'
    | 'ar_condicionado'
    | string
    | undefined,
  e: CamposExecucao,
  pontos: Ponto[],
  fotos?: FotosDaOs,
  /** Ids das ocorrências do escritório na OS (o técnico responde: sanado ou reforço). */
  ocorrencias?: readonly string[] | null,
  /** Subtipo do controle de pragas (escopo da OS): "insetos_roedores" exige o monitoramento. */
  subtipoPragas?: string | null,
  /** Tipo de serviço de sucção: pede a quantidade sugada e o código do resíduo. */
  registraResiduo?: boolean,
  /** OS de implantação (pragas): só os pontos instalados são obrigatórios. */
  implantacao?: boolean,
): string[] {
  const falta: string[] = []
  if (formulario === 'pragas' && implantacao) {
    if (pontos.length === 0) falta.push('pontos instalados')
    if (faltaResponder(ocorrencias ?? [], e.ocorrencias_resultado)) {
      falta.push('confirmação da ocorrência')
    }
    return falta
  }
  if (!e.data) falta.push('data')
  if (!e.hora_chegada) falta.push('horário de chegada')
  if (!e.hora_inicio) falta.push('horário de início')
  if (!e.hora_termino) falta.push('horário de término')
  if (!e.hora_saida) falta.push('horário de saída')
  if ((formulario === 'generico' || formulario === 'pragas_simples') && vazio(e.resultado)) {
    falta.push('resultado do serviço')
  }
  if (vazio(e.operador_nome)) falta.push('nome do operador')
  if (!e.assinatura_operador_id) falta.push('visto do operador')
  // Quem acompanhou: nome, setor e assinatura. Sem acompanhamento, só a assinatura de
  // quem recebeu na saída, a não ser que não haja ninguém para assinar.
  if (e.sem_acompanhamento) {
    if (!e.ninguem_para_assinar && !e.assinatura_cliente_id)
      falta.push('assinatura de quem recebeu')
  } else {
    if (vazio(e.responsavel_nome)) falta.push('nome de quem acompanhou')
    if (vazio(e.responsavel_setor)) falta.push('setor de quem acompanhou')
    if (!e.assinatura_cliente_id) falta.push('assinatura de quem acompanhou')
  }
  if (faltaResponder(ocorrencias ?? [], e.ocorrencias_resultado)) {
    falta.push('confirmação da ocorrência')
  }

  if (formulario === 'pragas') {
    const c = (e.checklist ?? {}) as ChecklistPragas
    if (!c.nivel_infestacao || !['B', 'M', 'A'].includes(c.nivel_infestacao)) {
      falta.push('nível de infestação de roedores')
    }
    if (subtipoPragas === 'insetos_roedores' && typeof c.monitoramento_insetos !== 'boolean') {
      falta.push('monitoramento de insetos (realizado ou não)')
    }
    const semSituacao = pontos
      .filter((p) => p.tipo === 'armadilha_luminosa' && !p.situacao_armadilha)
      .map((p) => p.numero)
      .sort((a, b) => a - b)
    if (semSituacao.length) falta.push(`situação das armadilhas ${semSituacao.join(', ')}`)
    const semCapturas = pontos
      .filter(
        (p) =>
          p.tipo === 'armadilha_luminosa' &&
          p.situacao_armadilha !== 'NL' &&
          !capturasCompletas(p.capturas),
      )
      .map((p) => p.numero)
      .sort((a, b) => a - b)
    if (semCapturas.length) falta.push(`capturas das armadilhas ${semCapturas.join(', ')}`)
    // Não está no local: só a observação (ex.: "retirada pelo cliente").
    const foraSemObs = pontos
      .filter(
        (p) =>
          p.tipo === 'armadilha_luminosa' &&
          p.situacao_armadilha === 'NL' &&
          !(p.observacao ?? '').trim(),
      )
      .map((p) => p.numero)
      .sort((a, b) => a - b)
    if (foraSemObs.length)
      falta.push(`observação das armadilhas fora do local ${foraSemObs.join(', ')}`)
  }

  if (formulario === 'coifa') {
    const c = (e.checklist ?? {}) as ChecklistCoifa
    const l = c.liberacao ?? {}
    const perguntas = [
      'area_isolada',
      'producao_livre',
      'pintada',
      'risco_pintura',
      'equipamentos_desligados',
      'motor_desligado',
      'gas_fechado',
    ] as const
    if (perguntas.some((p) => typeof l[p]?.sim !== 'boolean')) falta.push('liberação para trabalho')
    if (!l.condicoes || !['LE', 'LR', 'LI'].includes(l.condicoes))
      falta.push('condições do ambiente')
    if (!l.escoamento || !['eficiente', 'regular', 'ineficiente'].includes(l.escoamento)) {
      falta.push('escoamento do piso')
    }
    const semSujidade = pontos
      .filter((p) => p.tipo === 'coifa' && !p.sujidade && !p.nao_realizado)
      .sort((a, b) => a.numero - b.numero)
      .map((p) => p.area)
    if (semSujidade.length) falta.push(`sujidade de: ${semSujidade.join(', ')}`)
    // Telas: "Sim" sem o número fica nulo ("Não" grava 0).
    const semTelas = pontos
      .filter((p) => p.tipo === 'coifa' && p.quantidade_telas == null && !p.nao_realizado)
      .sort((a, b) => a.numero - b.numero)
      .map((p) => p.area)
    if (semTelas.length) falta.push(`quantidade de telas de: ${semTelas.join(', ')}`)
    if (c.telas_retiradas?.sim && !c.telas_retiradas.quantidade) {
      falta.push('quantidade de telas retiradas')
    }
    if (typeof c.produto_ml !== 'number') falta.push('quantidade de produto')
    const finais = ['limpeza_eficiente', 'equipamentos_religados', 'ambiente_liberado'] as const
    if (finais.some((p) => typeof c.conferencia?.[p]?.sim !== 'boolean')) {
      falta.push('conferência final com o cliente')
    }
  }

  if (formulario === 'bebedouro') {
    const c = (e.checklist ?? {}) as ChecklistBebedouro
    if (!c.trabalho || !['preventivo', 'corretivo'].includes(c.trabalho)) {
      falta.push('preventivo ou corretivo')
    }
    const semResposta = pontos
      .filter((p) => (p.tipo === 'bebedouro' || p.tipo === 'bebedouro_garrafao') && p.limpo == null)
      .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.numero - b.numero)
      .map((p) => p.area)
    if (semResposta.length) falta.push(`limpeza de: ${semResposta.join(', ')}`)
    const finais = ['todos_limpos', 'danificados'] as const
    if (finais.some((p) => typeof c.conferencia?.[p]?.sim !== 'boolean')) {
      falta.push('conferência com o cliente')
    }
  }

  if (formulario === 'telas') {
    const c = (e.checklist ?? {}) as ChecklistTelas
    if (typeof c.autorizado?.sim !== 'boolean') falta.push('liberação para instalação de telas')
    if (typeof c.instaladas?.sim !== 'boolean') falta.push('conferência com o cliente')
  }

  if (formulario === 'reservatorio') {
    const sem = pontos
      .filter((p) => p.tipo === 'reservatorio' && p.limpo == null)
      .sort((a, b) => a.numero - b.numero)
      .map((p) => p.area)
    if (sem.length) falta.push(`reservatórios: ${sem.join(', ')}`)
  }

  if (formulario === 'agua') {
    const c = (e.checklist ?? {}) as ChecklistAgua
    if (c.procedimento !== true) falta.push('confirmação do procedimento de coleta')
    if (!pontos.some((p) => p.tipo === 'ponto_coleta' && p.coletado)) {
      falta.push('ponto de coleta (onde foi coletado)')
    }
    const semColeta = pontos
      .filter(
        (p) => p.tipo === 'ponto_coleta' && (p.coletado == null || (p.coletado && !p.hora_coleta)),
      )
      .sort((a, b) => a.numero - b.numero)
      .map((p) => p.area)
    if (semColeta.length) falta.push(`coleta de: ${semColeta.join(', ')}`)
    if (typeof c.refrigeradas?.sim !== 'boolean') falta.push('conservação das amostras')
  }

  if (formulario === 'poco') {
    const pocos = pontos.filter((p) => p.tipo === 'ponto_coleta')
    const sem = pocos
      .filter((p) => !p.nao_realizado && medicaoIncompleta(medicaoDe(p.medicao_poco as never)))
      .sort((a, b) => a.numero - b.numero)
      .map((p) => p.area)
    if (sem.length) falta.push(`medição de: ${sem.join(', ')}`)
    if (pocos.length === 0) falta.push('poço para medir')
  }

  if (formulario === 'ar_condicionado') {
    const c = (e.checklist ?? {}) as ChecklistAr
    const incompletos = pontos
      .filter((p) => p.tipo === 'ar_condicionado' && aparelhoIncompleto(p))
      .map((p) => p.numero)
      .sort((a, b) => a - b)
      .map((n) => String(n).padStart(2, '0'))
    if (incompletos.length) falta.push(`ar-condicionado: ${incompletos.join(', ')}`)
    if (typeof c.produto_ml !== 'number') falta.push('quantidade de produto')
  }

  if (registraResiduo) {
    const r = residuoDoChecklist(e.checklist)
    if (!quantidadeValida(r)) falta.push('quantidade sugada')
    if (!codigoValido(r)) falta.push('tipo de resíduo sugado')
  }

  // Serviços de limpeza: pelo menos uma foto de antes e uma de depois.
  if (fotos?.exigidas) {
    if (fotos.antes === 0) falta.push('foto antes do serviço')
    if (fotos.depois === 0) falta.push('foto após o serviço')
  }
  return falta
}

/**
 * Em que etapa da tela do operador se preenche cada pendência de pendenciasLocais
 * (o título da etapa, como aparece na tela). Serve para levar o operador até lá.
 */
export function etapaDaPendencia(pendencia: string): string | null {
  if (pendencia === 'horário de término' || pendencia === 'horário de saída') {
    return 'Término e saída'
  }
  if (pendencia === 'data' || pendencia.startsWith('horário de')) return 'Chegada e horários'
  if (
    pendencia === 'resultado do serviço' ||
    pendencia === 'quantidade sugada' ||
    pendencia === 'tipo de resíduo sugado'
  ) {
    return 'Serviço realizado'
  }
  if (pendencia === 'nome do operador' || pendencia === 'visto do operador') return 'Operador'
  if (pendencia.includes('quem acompanhou') || pendencia.includes('quem recebeu')) {
    return 'Quem acompanhou (cliente)'
  }
  if (pendencia === 'confirmação da ocorrência') return 'Ocorrência'
  if (pendencia === 'pontos instalados') return 'Pontos instalados'
  if (pendencia === 'nível de infestação de roedores') return 'Porta-iscas'
  if (
    pendencia.startsWith('situação das armadilhas') ||
    pendencia.startsWith('capturas das armadilhas') ||
    pendencia.startsWith('observação das armadilhas')
  ) {
    return 'Armadilhas luminosas'
  }
  if (
    pendencia === 'liberação para trabalho' ||
    pendencia === 'condições do ambiente' ||
    pendencia === 'escoamento do piso'
  ) {
    return 'Liberação para trabalho'
  }
  if (pendencia === 'liberação para instalação de telas') {
    return 'Liberação para instalação de telas'
  }
  if (pendencia.startsWith('sujidade de') || pendencia.startsWith('quantidade de telas de:')) {
    return 'Coifas'
  }
  if (pendencia === 'quantidade de telas retiradas') return 'Telas e fotos depois'
  if (pendencia === 'quantidade de produto') return 'Produto utilizado'
  if (
    pendencia === 'conferência final com o cliente' ||
    pendencia === 'conferência com o cliente'
  ) {
    return 'Conferência com o cliente'
  }
  if (pendencia === 'preventivo ou corretivo') return 'Trabalho a ser realizado'
  if (pendencia.startsWith('limpeza de:')) return 'Bebedouros'
  if (pendencia === 'confirmação do procedimento de coleta') return 'Procedimento de coleta'
  if (pendencia.startsWith('coleta de:') || pendencia.startsWith('ponto de coleta')) {
    return 'Pontos de coleta'
  }
  if (pendencia === 'conservação das amostras') return 'Amostras'
  if (pendencia.startsWith('reservatórios:')) return 'Reservatórios'
  if (pendencia.startsWith('medição de:') || pendencia === 'poço para medir') {
    return 'Controle da cloração'
  }
  if (pendencia.startsWith('ar-condicionado:')) return 'Aparelhos de ar-condicionado'
  // A foto de antes fica na chegada (para não esquecer); a de depois, no fim.
  if (pendencia === 'foto antes do serviço') return 'Chegada e horários'
  if (pendencia === 'foto após o serviço') return 'Relatório fotográfico'
  return null
}
