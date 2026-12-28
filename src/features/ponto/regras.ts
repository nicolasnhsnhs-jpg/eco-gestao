/*
 * Cálculo do ponto: horas trabalhadas, previstas, extras e faltas de cada dia.
 *
 * Almoço: não precisa ser batido. Com só entrada e saída no dia, o sistema desconta
 * o intervalo previsto (12:00–13:20) como feito. Se a pessoa bate o almoço, vale o
 * que bateu: voltou mais cedo ou saiu mais tarde para o almoço, vira extra. Bateu só a
 * saída ou só a volta: desconta a duração prevista. Quem não almoçou (seguiu viagem)
 * anota a "extra do almoço", que soma às horas do dia.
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

/**
 * Escala do técnico no dia, vinda da agenda (minutos desde a meia-noite do dia; o
 * fim passa de 1440 quando a escala vira a noite).
 */
export type EscalaDia = { inicio: number; fim: number }

/**
 * O horário que vale no dia: com escala na agenda, a entrada e a saída são as da
 * escala (ex.: 06:00); sem escala, as do cadastro. O almoço é sempre o do cadastro.
 */
export function horarioDoDia(
  c: CadastroPonto,
  escala?: EscalaDia | null,
  /** Dia do ponto: sem escala, a saída sai da jornada desse dia (sexta mais cedo). */
  data?: string,
): CadastroPonto {
  if (escala) return { ...c, entrada: hhmm(escala.inicio), saida: hhmm(escala.fim) }
  if (!data) return c
  return { ...c, saida: saidaDoCadastro(c, diaDaSemana(data)) }
}

type HorarioCadastro = Pick<
  CadastroPonto,
  'jornada' | 'entrada' | 'saida_intervalo' | 'volta_intervalo' | 'saida'
>

/**
 * Saída prevista pelo cadastro num dia da semana: a volta do almoço mais o que falta
 * da jornada desse dia. Ex.: 07:30–12:00 / 13:30, jornada de 8h na sexta → 17:00
 * (seg–qui 8h30 → 17:30). Dia sem jornada: a saída do cadastro. Mesma conta do banco
 * (privado.ponto_saida_cadastro).
 */
export function saidaDoCadastro(c: HorarioCadastro, semana: number): string {
  const jornada = jornadaDoDia(c.jornada, semana)
  if (!jornada) return c.saida.slice(0, 5)
  const manha = minutosDe(c.saida_intervalo) - minutosDe(c.entrada)
  return hhmm(minutosDe(c.volta_intervalo) + jornada - manha)
}

/** "07:30–12:00 · 13:30–17:30 (sex até 17:00)": o horário escrito, com a sexta à parte. */
export function textoHorario(c: HorarioCadastro, separador = ' · '): string {
  const base = `${c.entrada.slice(0, 5)}–${c.saida_intervalo.slice(0, 5)}${separador}${c.volta_intervalo.slice(0, 5)}–${c.saida.slice(0, 5)}`
  const sexta = saidaDoCadastro(c, 5)
  return jornadaDoDia(c.jornada, 5) && sexta !== c.saida.slice(0, 5)
    ? `${base} (sex até ${sexta})`
    : base
}

/**
 * Em que dia do ponto a pessoa está agora: o de hoje, ou o de ontem quando o banco
 * diz que a batida em aberto é de ontem (turno da noite ou volta à noite depois da
 * saída). agoraMin fica contado da meia-noite desse dia (passa de 1440).
 */
export function diaDoPontoAgora(
  agoraMin: number,
  ehOntem: boolean,
  escalaHoje: EscalaDia | null,
  escalaOntem: EscalaDia | null,
): { ontem: boolean; agoraMin: number; escala: EscalaDia | null } {
  if (ehOntem) return { ontem: true, agoraMin: agoraMin + 1440, escala: escalaOntem }
  return { ontem: false, agoraMin, escala: escalaHoje }
}

/**
 * O almoço foi batido? Sim quando a primeira pausa entre batidas começa mais de 1 hora
 * antes da saída prevista (mesma regra do banco para bater fora da empresa). Pausa
 * depois disso é a saída do dia, e o que vem depois é uma volta à noite (extra).
 */
export function almocoBatido(minutos: number[], c: CadastroPonto): boolean {
  return minutos.length >= 3 && minutos[1] < minutosDe(c.saida) - 60
}

/**
 * Bateu só uma das duas do almoço (a saída ou a volta) e depois a saída do dia: três
 * batidas, a do meio perto do almoço e a última já na hora de ir embora. O intervalo é
 * calculado pela duração prevista (01:20), sem inventar a batida que faltou.
 */
export function faltaUmaDoAlmoco(minutos: number[], c: CadastroPonto): boolean {
  if (minutos.length !== 3 || !almocoBatido(minutos, c)) return false
  const [entrada, meio, saida] = minutos
  const ini = minutosDe(c.saida_intervalo)
  const fim = minutosDe(c.volta_intervalo)
  return (
    entrada < ini &&
    meio >= ini - 60 &&
    meio <= fim + 60 &&
    meio - entrada >= 60 &&
    saida >= minutosDe(c.saida) - 60
  )
}

/** Minutos de um momento contados da meia-noite do dia do ponto (passa de 1440 à noite). */
export function minutosDoDia(momento: string, data: string): number {
  return minutosLocais(momento) + 1440 * diasEntre(data, dataLocal(momento))
}

/** Antes disto (4h da manhã) ninguém entra: a batida é a saída do dia anterior. */
export const MADRUGADA_ATE_MIN = 240

/**
 * Minutos de uma hora incluída por ajuste no dia do ponto: antes das 4h é a madrugada
 * seguinte (00:32 → 1472), salvo dia com escala que começa antes das 4h. Mesma regra do
 * banco (privado.ponto_batidas_dia).
 */
export function minutosDoAjuste(hora: string, escala: EscalaDia | null = null): number {
  const m = minutosDe(hora)
  if (m >= MADRUGADA_ATE_MIN || (escala && escala.inicio < MADRUGADA_ATE_MIN)) return m
  return m + 1440
}

/** A hora digitada (HH:MM) cai na madrugada seguinte? */
export function ehMadrugada(hora: string, escala: EscalaDia | null = null): boolean {
  return /^\d{2}:\d{2}/.test(hora) && minutosDoAjuste(hora, escala) >= 1440
}

/** 1450 → "00:10 (+1)": batida depois da meia-noite, no turno da noite. */
export function horaDaBatida(minutos: number): string {
  return minutos >= 1440 ? `${hhmm(minutos - 1440)} (+1)` : hhmm(minutos)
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
  /** Entrada ou saída do dia fora da janela de 5 min do horário previsto. */
  foraDoHorario: number
  /** Minutos de almoço descontados sem batida (só entrada e saída no dia). */
  almocoPresumido: number
  /** Extra do almoço que conta: a anotação, até o almoço descontado sem batida. */
  extraAlmoco: number
  /** Minutos que a pessoa anotou (pode ser mais do que conta). */
  extraAlmocoAnotado: number
  /** Anotação que não bate com as batidas do dia (ex.: bateu o almoço e anotou). */
  conflitoAlmoco: string | null
  /** Bater o almoço é obrigatório: dia com almoço descontado sem batida e sem anotação. */
  semBatidaAlmoco: boolean
  /** Bateu só a saída ou só a volta do almoço: descontada a duração prevista. */
  faltaUmaAlmoco: boolean
  /** Almoço batido mais longo que o previsto (min além da tolerância): atraso na volta. */
  atrasoAlmoco: number
  /** Minutos batidos antes da entrada prevista (chegou cedo). */
  antecipada: number
  /** Antecipada aprovada pelo administrador: conta como trabalhada. Sem isso, não conta. */
  antecipadaAprovada: boolean
  /** Escala da agenda no dia (null = horário do cadastro). */
  escala: EscalaDia | null
}

/** Janela para bater: 5 minutos antes ou depois de cada horário. */
export const JANELA_MIN = 5

/**
 * Qual horário previsto cada batida válida do dia ocupa (0 entrada, 1 saída almoço,
 * 2 volta almoço, 3 saída; 4 em diante, entrada e saída extras). Sem almoço batido, a
 * 2ª batida é a saída do dia e as seguintes são a volta à noite (extras).
 * `c` é o horário do dia (já com a escala).
 */
export function posicoesDoDia(minutos: number[], c: CadastroPonto): number[] {
  if (faltaUmaDoAlmoco(minutos, c)) {
    // A do meio é a saída ou a volta do almoço, a que estiver mais perto; a última é a saída.
    const ate = (hora: string) => Math.abs(minutos[1] - minutosDe(hora))
    return [0, ate(c.saida_intervalo) <= ate(c.volta_intervalo) ? 1 : 2, 3]
  }
  if (almocoBatido(minutos, c)) return minutos.map((_, i) => i)
  return minutos.map((_, i) => (i === 0 ? 0 : i + 2))
}

/** Só a entrada e a saída do dia são conferidas contra o horário; o almoço é livre. */
export function conferePosicao(posicao: number): boolean {
  return posicao === 0 || posicao === 3
}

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
  /** Escala da agenda no dia: o aviso sai no horário dela, mesmo em sábado/domingo. */
  escala: EscalaDia | null = null,
  /** Hora da última batida do dia (min, contada do dia do ponto). */
  ultimaMin: number | null = null,
): { nome: string; hora: string; atrasado: boolean } | null {
  if (!escala && (feriado || !jornadaDoDia(c.jornada, diaDaSemana(data)))) return null
  const previstos = horariosPrevistos(horarioDoDia(c, escala, data))
  if (quantasHoje >= previstos.length) return null
  // A saída do dia já foi batida (2ª batida perto ou depois da saída prevista): o que
  // vier depois é volta à noite, sem aviso.
  if (quantasHoje >= 2 && ultimaMin !== null && ultimaMin >= previstos[3] - 60) return null
  // Depois da entrada: aviso da saída para o almoço (12:00), para quem entrou antes dele,
  // até 1 h antes da saída do dia; daí em diante, o da saída do dia.
  let alvo = previstos[quantasHoje]
  if (quantasHoje === 1) {
    const entrouAntes = ultimaMin === null || ultimaMin < previstos[1]
    alvo = entrouAntes && agoraMin < previstos[3] - 60 ? previstos[1] : previstos[3]
  }
  if (agoraMin < alvo - JANELA_MIN) return null
  return {
    nome:
      quantasHoje === 1
        ? alvo === previstos[1]
          ? 'Saída para o almoço'
          : 'Saída'
        : proximaBatida(quantasHoje, agoraMin, c.volta_intervalo, ultimaMin, previstos[3]),
    hora: hhmm(alvo % 1440),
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

/** Data local (Brasília) de um momento: "2026-12-01". */
export function dataLocal(momento: string | Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(momento),
  )
}

/** Dias de `de` até `ate` ("2026-12-01" → "2026-12-02" = 1). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000)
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

/** A partir deste dia, bater a saída e a volta do almoço é obrigatório. */
export const ALMOCO_OBRIGATORIO_DESDE = '2026-12-18'

/**
 * A partir deste dia, bater antes da entrada prevista (escala ou cadastro) não conta:
 * chegou cedo para o café (CLT art. 4º, § 2º). A batida fica como foi; o administrador
 * aprova como extra se trabalhou de verdade.
 */
export const ANTECIPADA_NAO_CONTA_DESDE = '2026-12-18'

export function calcularDia(
  data: string,
  batidas: BatidaDia[],
  cadastro: CadastroPonto,
  feriado: boolean,
  /** Extra do almoço anotada pela pessoa (minutos). */
  anotadoAlmoco = 0,
  /** Escala da agenda: muda a entrada e a saída esperadas (não muda a jornada). */
  escala: EscalaDia | null = null,
  /** O administrador aprovou a chegada antecipada como extra. */
  antecipadaAprovada = false,
): ResultadoDia {
  cadastro = horarioDoDia(cadastro, escala, data)
  const ordenadas = [...batidas].sort((a, b) => a.minutos - b.minutos)
  const validas = ordenadas.filter((b) => !b.desconsiderada)
  const semana = diaDaSemana(data)
  const previsto = feriado ? 0 : jornadaDoDia(cadastro.jornada, semana)

  const minutos = validas.map((b) => b.minutos)
  const faltaUmaAlmoco = faltaUmaDoAlmoco(minutos, cadastro)

  let trabalhado = 0
  if (faltaUmaAlmoco) {
    // Da entrada à saída do dia; o almoço previsto sai logo abaixo.
    trabalhado = minutos[2] - minutos[0]
  } else {
    for (let i = 0; i + 1 < validas.length; i += 2) {
      trabalhado += validas[i + 1].minutos - validas[i].minutos
    }
  }
  const incompleto = validas.length % 2 === 1 && !faltaUmaAlmoco

  // Chegou antes da entrada prevista: o tempo até a entrada não conta (salvo aprovação).
  let antecipada = 0
  if (previsto > 0 && validas.length > 0 && data >= ANTECIPADA_NAO_CONTA_DESDE) {
    const ate = validas.length >= 2 ? validas[1].minutos : minutosDe(cadastro.entrada)
    antecipada = Math.max(0, Math.min(minutosDe(cadastro.entrada), ate) - validas[0].minutos)
    if (!antecipadaAprovada) trabalhado -= validas.length >= 2 ? antecipada : 0
  }

  // Bater o almoço é obrigatório. Sem as batidas, o almoço previsto é descontado assim
  // mesmo (a parte que cai no período) e o dia fica para conferir. Quem entrou depois do
  // meio-dia (escala da tarde) já almoçou antes. Vale também com a volta à noite.
  const batido = almocoBatido(minutos, cadastro)
  let almocoPresumido = 0
  if (faltaUmaAlmoco) {
    almocoPresumido = minutosDe(cadastro.volta_intervalo) - minutosDe(cadastro.saida_intervalo)
    trabalhado -= almocoPresumido
  } else if (
    !batido &&
    validas.length >= 2 &&
    validas[0].minutos < minutosDe(cadastro.saida_intervalo)
  ) {
    const ini = Math.max(validas[0].minutos, minutosDe(cadastro.saida_intervalo))
    const fim = Math.min(validas[1].minutos, minutosDe(cadastro.volta_intervalo))
    almocoPresumido = Math.max(0, fim - ini)
    trabalhado -= almocoPresumido
  }
  // A anotação "não almocei" só devolve o almoço descontado sem batida. Almoço batido
  // (ex.: voltou 12:45) já dá a extra pelas batidas: anotar também seria contar duas vezes.
  const extraAlmoco = batido ? 0 : Math.min(anotadoAlmoco, almocoPresumido)
  let conflitoAlmoco: string | null = null
  if (anotadoAlmoco > 0 && faltaUmaAlmoco) {
    conflitoAlmoco = `Bateu uma vez no almoço (${hhmm(validas[1].minutos)}) e anotou +${hhmm(anotadoAlmoco)}: não conta`
  } else if (anotadoAlmoco > 0 && batido) {
    conflitoAlmoco = `Bateu o almoço (${hhmm(validas[1].minutos)}–${hhmm(validas[2].minutos)}) e anotou +${hhmm(anotadoAlmoco)}: vale só o das batidas`
  } else if (anotadoAlmoco > extraAlmoco && validas.length >= 2 && !incompleto) {
    conflitoAlmoco = `Anotou +${hhmm(anotadoAlmoco)}, mas o almoço descontado foi ${hhmm(almocoPresumido)}: conta ${hhmm(extraAlmoco)}`
  } else if (anotadoAlmoco > 0 && validas.length === 0) {
    conflitoAlmoco = `Anotou +${hhmm(anotadoAlmoco)} num dia sem batidas: não conta`
  }
  trabalhado += extraAlmoco
  const semBatidaAlmoco =
    faltaUmaAlmoco ||
    (data >= ALMOCO_OBRIGATORIO_DESDE && !batido && almocoPresumido > 0 && anotadoAlmoco === 0)

  // Atraso na volta do almoço: almoço batido mais longo que o previsto.
  let atrasoAlmoco = 0
  if (batido && validas.length >= 3 && !faltaUmaAlmoco) {
    const previstoAlmoco = minutosDe(cadastro.volta_intervalo) - minutosDe(cadastro.saida_intervalo)
    const a = validas[2].minutos - validas[1].minutos - previstoAlmoco
    if (a > cadastro.tolerancia_min) atrasoAlmoco = a
  }

  // Almoço batido com menos de 1 hora (mínimo da CLT): marca para conferir. Acima
  // disso, voltar mais cedo é só extra.
  let intervaloCurto = false
  const minimo = Math.min(cadastro.intervalo_min, 60)
  if (batido && validas.length >= 4 && minimo > 0) {
    intervaloCurto = validas[2].minutos - validas[1].minutos < minimo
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
      previsto > 0 || escala
        ? foraDoHorario(cadastro, validas, antecipada > 0 && !antecipadaAprovada)
        : 0,
    almocoPresumido,
    extraAlmoco,
    extraAlmocoAnotado: anotadoAlmoco,
    conflitoAlmoco,
    semBatidaAlmoco,
    faltaUmaAlmoco,
    atrasoAlmoco,
    antecipada,
    antecipadaAprovada: antecipada > 0 && antecipadaAprovada,
    escala,
  }
}

function foraDoHorario(
  cadastro: CadastroPonto,
  validas: BatidaDia[],
  /** Entrada cedo que não conta: não precisa conferir. */
  ignorarEntradaCedo = false,
): number {
  const pos = posicoesDoDia(
    validas.map((b) => b.minutos),
    cadastro,
  )
  return validas.filter((b, i) => {
    if (!conferePosicao(pos[i])) return false
    const d = desvio(cadastro, pos[i], b.minutos)
    if (ignorarEntradaCedo && pos[i] === 0 && d !== null && d < 0) return false
    return d !== null && Math.abs(d) > JANELA_MIN
  }).length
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
  /** Extras do almoço anotadas (já dentro de trabalhado e das extras). */
  extraAlmoco: number
  /** Atrasos na volta do almoço (já dentro das faltas). */
  atrasoAlmoco: number
  diasSemBatidaAlmoco: number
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
    extraAlmoco: 0,
    atrasoAlmoco: 0,
    diasSemBatidaAlmoco: 0,
    saldo: 0,
  }
  for (const d of dias) {
    t.previsto += d.previsto
    t.trabalhado += d.trabalhado
    t.extra50 += d.extra50
    t.extra100 += d.extra100
    t.falta += d.falta
    t.atraso += d.atraso
    t.extraAlmoco += d.extraAlmoco
    t.atrasoAlmoco += d.atrasoAlmoco
    if (d.semBatidaAlmoco) t.diasSemBatidaAlmoco++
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
  const nomes = ['Entrada', 'Saída almoço', 'Volta almoço', 'Saída']
  return nomes[posicao] ?? (posicao % 2 === 0 ? 'Entrada' : 'Saída')
}

/**
 * O que mostrar no botão: a próxima batida esperada. A 2ª batida é a saída para o
 * almoço só antes da volta prevista (13:20); depois disso é a saída do dia.
 */
export function proximaBatida(
  quantasHoje: number,
  agoraMin?: number,
  voltaIntervalo: string = '13:20',
  /** Hora da 2ª batida e a saída prevista: 2ª depois de saída − 1 h = saída do dia. */
  ultimaMin: number | null = null,
  saidaMin: number | null = null,
): string {
  if (quantasHoje === 0) return 'Entrada'
  if (quantasHoje === 1) {
    if (agoraMin === undefined) return 'Saída'
    return agoraMin < minutosDe(voltaIntervalo) ? 'Saída para o almoço' : 'Saída'
  }
  if (quantasHoje === 2) {
    if (ultimaMin !== null && saidaMin !== null && ultimaMin >= saidaMin - 60) return 'Entrada'
    // Só saiu para o almoço e já passou da meia-noite: é a saída do dia.
    if (agoraMin !== undefined && agoraMin >= 1440) return 'Saída'
    return 'Volta do almoço'
  }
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

export type ExtraAlmocoBase = {
  id: string
  data: string
  minutos: number
  motivo: string
  status: string
}

export type DiaPonto = ResultadoDia & {
  /** Anotação de extra do almoço valendo neste dia. */
  anotacaoAlmoco: ExtraAlmocoBase | null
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
  extrasAlmoco: ExtraAlmocoBase[] = [],
  /** Escala da agenda de cada dia (data → escala). */
  escalas: Map<string, EscalaDia> = new Map(),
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
        // Turno da noite: batida depois da meia-noite conta no dia em que começou.
        minutos: minutosLocais(m.momento) + 1440 * diasEntre(data, dataLocal(m.momento)),
        original: true,
        desconsiderada: desconsideradas.has(m.id),
      })),
      ...aprovados
        .filter((a) => a.tipo === 'incluir' && a.data === data && a.hora)
        .map((a) => ({
          id: a.id,
          minutos: minutosDoAjuste(a.hora!, escalas.get(data) ?? null),
          original: false,
          desconsiderada: false,
        })),
    ]
    const anotacao = extrasAlmoco.find((e) => e.data === data && e.status === 'lancada') ?? null
    const r = calcularDia(
      data,
      batidas,
      cadastro,
      feriados.has(data),
      anotacao?.minutos ?? 0,
      escalas.get(data) ?? null,
      aprovados.some((a) => a.tipo === 'antecipada' && a.data === data),
    )
    const rostoDuvidoso = doDia.some((m) => m.face_confere === false)
    const conferidoEm = conferidos.get(data)
    const ultima = doDia.reduce((u, m) => (m.momento > u ? m.momento : u), '')
    const conferido =
      !!conferidoEm && (!ultima || new Date(conferidoEm).getTime() >= new Date(ultima).getTime())
    const alerta =
      r.foraDoHorario > 0 ||
      rostoDuvidoso ||
      r.incompleto ||
      r.acimaDoLimite ||
      r.intervaloCurto ||
      // Sem nenhuma batida do almoço e sem anotação: vale o intervalo previsto, sem conferir
      // (decidido em 28/12/2026). Bateu só uma: confere.
      r.faltaUmaAlmoco ||
      r.atrasoAlmoco > 0 ||
      !!r.conflitoAlmoco
    return {
      ...r,
      anotacaoAlmoco: anotacao,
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
