/*
 * Cálculo do ponto: horas trabalhadas, previstas, extras e faltas de cada dia.
 *
 * As batidas valem em pares (entrada → saída, volta do almoço → saída). Entram as
 * batidas originais menos as desconsideradas por um ajuste aprovado, mais as horas
 * incluídas por ajuste aprovado. A batida original nunca some: o espelho mostra as duas.
 */

export type Jornada = Record<string, number>

export type CadastroPonto = {
  /** Minutos por dia da semana ({"1": 520, ...}); vem do banco como JSON. */
  jornada: unknown
  entrada: string // "07:30" ou "07:30:00"
  saida_intervalo: string
  volta_intervalo: string
  saida: string
  intervalo_min: number
  limite_extra_min: number
  tolerancia_min: number
}

/** Minutos previstos num dia da semana (0 = domingo). */
export function jornadaDoDia(jornada: unknown, semana: number): number {
  const j = (jornada ?? {}) as Jornada
  return Number(j[String(semana)] ?? 0) || 0
}

export type BatidaDia = {
  /** Minutos desde a meia-noite. */
  minutos: number
  /** Batida original (true) ou incluída por ajuste (false). */
  original: boolean
  desconsiderada: boolean
  id: string
}

export type ResultadoDia = {
  data: string
  previsto: number
  trabalhado: number
  /** Extra a 50% (dia de trabalho) e a 100% (domingo e feriado). */
  extra50: number
  extra100: number
  /** Minutos que faltaram para completar a jornada. */
  falta: number
  atraso: number
  /** Número ímpar de batidas: falta bater uma. */
  incompleto: boolean
  intervaloCurto: boolean
  acimaDoLimite: boolean
  feriado: boolean
  batidas: BatidaDia[]
  /** Batidas válidas fora da janela de 5 min do horário previsto (pela posição no dia). */
  foraDoHorario: number
}

/** Janela para bater: 5 minutos antes ou depois de cada horário. */
export const JANELA_MIN = 5

/** Os quatro horários previstos do dia, em minutos. */
export function horariosPrevistos(c: CadastroPonto): number[] {
  return [c.entrada, c.saida_intervalo, c.volta_intervalo, c.saida].map(minutosDe)
}

/** Diferença (min) de uma batida para o horário previsto daquela posição; null se não houver. */
export function desvio(c: CadastroPonto, posicao: number, minutos: number): number | null {
  const previsto = horariosPrevistos(c)[posicao]
  return previsto === undefined ? null : minutos - previsto
}

/**
 * Aviso "Hora de bater o ponto": a próxima batida esperada, se já está a 5 minutos
 * (ou menos) do horário dela. Só em dia com jornada.
 */
export function avisoDeBatida(
  c: CadastroPonto,
  data: string,
  agoraMin: number,
  quantasHoje: number,
  feriado = false,
): { nome: string; hora: string; atrasado: boolean } | null {
  if (feriado || !jornadaDoDia(c.jornada, diaDaSemana(data))) return null
  const previstos = horariosPrevistos(c)
  if (quantasHoje >= previstos.length) return null
  const alvo = previstos[quantasHoje]
  if (agoraMin < alvo - JANELA_MIN) return null
  return {
    nome: proximaBatida(quantasHoje),
    hora: hhmm(alvo),
    atrasado: agoraMin > alvo + JANELA_MIN,
  }
}

/** "08:00" / "08:00:00" → 480 */
export function minutosDe(hora: string): number {
  const [h, m] = hora.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** 480 → "08:00"; negativos com sinal. */
export function hhmm(minutos: number): string {
  const sinal = minutos < 0 ? '-' : ''
  const abs = Math.abs(Math.round(minutos))
  return `${sinal}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
}

/** Dia da semana de "2026-12-01" (0 = domingo), sem passar pelo fuso. */
export function diaDaSemana(iso: string): number {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).getUTCDay()
}

/** Hora local (Brasília) de um momento, em minutos desde a meia-noite. */
export function minutosLocais(momento: string | Date): number {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'America/Sao_Paulo',
  }).formatToParts(new Date(momento))
  const h = Number(partes.find((p) => p.type === 'hour')?.value ?? 0)
  const m = Number(partes.find((p) => p.type === 'minute')?.value ?? 0)
  return h * 60 + m
}

export function calcularDia(
  data: string,
  batidas: BatidaDia[],
  cadastro: CadastroPonto,
  feriado: boolean,
): ResultadoDia {
  const ordenadas = [...batidas].sort((a, b) => a.minutos - b.minutos)
  const validas = ordenadas.filter((b) => !b.desconsiderada)
  const semana = diaDaSemana(data)
  const previsto = feriado ? 0 : jornadaDoDia(cadastro.jornada, semana)

  let trabalhado = 0
  for (let i = 0; i + 1 < validas.length; i += 2) {
    trabalhado += validas[i + 1].minutos - validas[i].minutos
  }
  const incompleto = validas.length % 2 === 1

  let intervaloCurto = false
  if (validas.length >= 4 && cadastro.intervalo_min > 0) {
    intervaloCurto = validas[2].minutos - validas[1].minutos < cadastro.intervalo_min
  }

  const tol = cadastro.tolerancia_min
  const diferenca = trabalhado - previsto
  let extra50 = 0
  let extra100 = 0
  let falta = 0
  if (previsto === 0) {
    // Domingo ou feriado: tudo é extra a 100%. Sábado sem jornada conta como 50%.
    if (semana === 0 || feriado) extra100 = trabalhado
    else extra50 = trabalhado
  } else if (diferenca > tol) {
    extra50 = diferenca
  } else if (diferenca < -tol && !incompleto) {
    falta = -diferenca
  }
  // Dia previsto sem nenhuma batida: falta o dia inteiro.
  if (previsto > 0 && validas.length === 0) falta = previsto

  let atraso = 0
  if (previsto > 0 && validas.length > 0) {
    const a = validas[0].minutos - minutosDe(cadastro.entrada)
    if (a > tol) atraso = a
  }

  return {
    data,
    previsto,
    trabalhado,
    extra50,
    extra100,
    falta,
    atraso,
    incompleto,
    intervaloCurto,
    acimaDoLimite: extra50 + extra100 > cadastro.limite_extra_min,
    feriado,
    batidas: ordenadas,
    foraDoHorario:
      previsto > 0
        ? validas.filter((b, i) => {
            const d = desvio(cadastro, i, b.minutos)
            return d !== null && Math.abs(d) > JANELA_MIN
          }).length
        : 0,
  }
}

export type TotaisMes = {
  previsto: number
  trabalhado: number
  extra50: number
  extra100: number
  falta: number
  atraso: number
  diasAcimaDoLimite: number
  diasIncompletos: number
  /** Trabalhado − previsto (positivo = horas a mais). */
  saldo: number
}

export function totalizar(dias: ResultadoDia[]): TotaisMes {
  const t: TotaisMes = {
    previsto: 0,
    trabalhado: 0,
    extra50: 0,
    extra100: 0,
    falta: 0,
    atraso: 0,
    diasAcimaDoLimite: 0,
    diasIncompletos: 0,
    saldo: 0,
  }
  for (const d of dias) {
    t.previsto += d.previsto
    t.trabalhado += d.trabalhado
    t.extra50 += d.extra50
    t.extra100 += d.extra100
    t.falta += d.falta
    t.atraso += d.atraso
    if (d.acimaDoLimite) t.diasAcimaDoLimite++
    if (d.incompleto) t.diasIncompletos++
  }
  t.saldo = t.trabalhado - t.previsto
  return t
}

/** Todos os dias de um mês ("2026-12") até `ate` (inclusive), em ISO. */
export function diasDoMes(mes: string, ate?: string): string[] {
  const [ano, m] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate()
  const dias: string[] = []
  for (let d = 1; d <= ultimo; d++) {
    const iso = `${mes}-${String(d).padStart(2, '0')}`
    if (ate && iso > ate) break
    dias.push(iso)
  }
  return dias
}

/** Tipo da batida pela posição no dia: entrada, saída almoço, volta, saída… */
export function nomeDaBatida(posicao: number): string {
  const nomes = ['Entrada', 'Saída intervalo', 'Volta intervalo', 'Saída']
  return nomes[posicao] ?? (posicao % 2 === 0 ? 'Entrada' : 'Saída')
}

/** O que mostrar no botão: a próxima batida esperada. */
export function proximaBatida(quantasHoje: number): string {
  if (quantasHoje === 0) return 'Entrada'
  if (quantasHoje === 1) return 'Saída para o intervalo'
  if (quantasHoje === 2) return 'Volta do intervalo'
  if (quantasHoje === 3) return 'Saída'
  return quantasHoje % 2 === 0 ? 'Entrada' : 'Saída'
}

// ---------------------------------------------------------------------------
// Montagem do mês de uma pessoa (batidas originais + ajustes aprovados)
// ---------------------------------------------------------------------------
export type MarcacaoBase = {
  id: string
  data: string
  momento: string
  face_confere: boolean | null
}
export type AjusteBase = {
  id: string
  data: string
  tipo: string
  hora: string | null
  marcacao_id: string | null
  status: string
}

export type DiaPonto = ResultadoDia & {
  /** Rosto de alguma batida não conferiu com o cadastrado. */
  rostoDuvidoso: boolean
  conferido: boolean
  /** Amarelo: fora do horário, rosto duvidoso, faltando batida ou acima do limite. */
  precisaConferir: boolean
  ajustado: boolean
}

export function montarDias(
  dias: string[],
  marcacoes: MarcacaoBase[],
  ajustes: AjusteBase[],
  cadastro: CadastroPonto,
  feriados: Map<string, string>,
  /** Dia → quando foi conferido. Batida depois disso volta a pedir conferência. */
  conferidos: Map<string, string>,
): DiaPonto[] {
  const aprovados = ajustes.filter((a) => a.status === 'aprovado')
  const desconsideradas = new Set(
    aprovados.filter((a) => a.tipo === 'desconsiderar').map((a) => a.marcacao_id),
  )
  return dias.map((data) => {
    const doDia = marcacoes.filter((m) => m.data === data)
    const batidas: BatidaDia[] = [
      ...doDia.map((m) => ({
        id: m.id,
        minutos: minutosLocais(m.momento),
        original: true,
        desconsiderada: desconsideradas.has(m.id),
      })),
      ...aprovados
        .filter((a) => a.tipo === 'incluir' && a.data === data && a.hora)
        .map((a) => ({
          id: a.id,
          minutos: minutosDe(a.hora!),
          original: false,
          desconsiderada: false,
        })),
    ]
    const r = calcularDia(data, batidas, cadastro, feriados.has(data))
    const rostoDuvidoso = doDia.some((m) => m.face_confere === false)
    const conferidoEm = conferidos.get(data)
    const ultima = doDia.reduce((u, m) => (m.momento > u ? m.momento : u), '')
    const conferido =
      !!conferidoEm && (!ultima || new Date(conferidoEm).getTime() >= new Date(ultima).getTime())
    const alerta =
      r.foraDoHorario > 0 || rostoDuvidoso || r.incompleto || r.acimaDoLimite || r.intervaloCurto
    return {
      ...r,
      rostoDuvidoso,
      conferido,
      precisaConferir: alerta && !conferido,
      ajustado: batidas.some((b) => !b.original || b.desconsiderada),
    }
  })
}

/** Aviso ao vivo da câmera do rosto: o que a pessoa tem que fazer. */
export type Orientacao = { texto: string; ok: boolean }

type Caixa = { x: number; y: number; largura: number; altura: number }

/**
 * Compara a posição do rosto com o círculo da câmera (no meio do quadro) e com a
 * posição anterior (para saber se a pessoa está parada).
 */
export function orientacaoDoRosto(atual: Caixa | null, anterior: Caixa | null): Orientacao {
  if (!atual)
    return { texto: 'Não estou vendo um rosto. Fique de frente para a câmera.', ok: false }
  if (atual.largura < 0.28) return { texto: 'Chegue mais perto.', ok: false }
  if (atual.largura > 0.7) return { texto: 'Afaste um pouco.', ok: false }
  const cx = atual.x + atual.largura / 2
  const cy = atual.y + atual.altura / 2
  if (Math.abs(cx - 0.5) > 0.15 || Math.abs(cy - 0.45) > 0.18) {
    return { texto: 'Coloque o rosto no meio do círculo.', ok: false }
  }
  if (anterior) {
    const mexeu =
      Math.abs(cx - (anterior.x + anterior.largura / 2)) > 0.04 ||
      Math.abs(cy - (anterior.y + anterior.altura / 2)) > 0.04 ||
      Math.abs(atual.largura - anterior.largura) > 0.05
    if (mexeu) return { texto: 'Fique parado…', ok: false }
  } else {
    return { texto: 'Fique parado…', ok: false }
  }
  return { texto: 'Pronto! Pode tocar no botão.', ok: true }
}
