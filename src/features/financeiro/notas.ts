import { formatarData, somarMeses } from '@/lib/datas'
import { juntarEmails } from '@/lib/emails'

/* Contas das notas fiscais, sem acesso ao banco (testadas em notas.test.ts). */

const MESES = [
  'JANEIRO',
  'FEVEREIRO',
  'MARÇO',
  'ABRIL',
  'MAIO',
  'JUNHO',
  'JULHO',
  'AGOSTO',
  'SETEMBRO',
  'OUTUBRO',
  'NOVEMBRO',
  'DEZEMBRO',
]

/**
 * A nota do mês seguinte, como o financeiro faz à mão: mesma descrição, com o
 * vencimento e o mês de referência um mês para a frente.
 * "BOLETO COM VENCIMENTO EM 10/12/2026" → "… 10/01/2027";
 * "MÊS REFERÊNCIA NOVEMBRO/2026" → "… DEZEMBRO/2026".
 * `vencimentoNovo` (o da mensalidade, que segue a regra do contrato) tem prioridade.
 */
export function proximaNota(
  ultima: { competencia: string; vencimento: string | null; descricao: string },
  vencimentoNovo?: string | null,
): { competencia: string; vencimento: string | null; descricao: string } {
  const competencia = somarMeses(ultima.competencia, 1)
  const vencimento = vencimentoNovo || (ultima.vencimento ? somarMeses(ultima.vencimento, 1) : null)
  let descricao = ultima.descricao
  if (ultima.vencimento && vencimento)
    descricao = descricao.replaceAll(formatarData(ultima.vencimento), formatarData(vencimento))
  const mesAntigo = `${MESES[Number(ultima.competencia.slice(5, 7)) - 1]}/${ultima.competencia.slice(0, 4)}`
  const mesNovo = `${MESES[Number(competencia.slice(5, 7)) - 1]}/${competencia.slice(0, 4)}`
  descricao = descricao.replace(new RegExp(mesAntigo, 'gi'), mesNovo)
  return { competencia, vencimento, descricao }
}

/**
 * Vencimento da mensalidade de um mês pela regra do contrato (como
 * privado.vencimento_contrato). Cobrança por dia útil depende dos feriados: null.
 */
export function vencimentoDoContrato(
  competencia: string,
  k: { dia_vencimento: number | null; vence_mes_seguinte: boolean },
): string | null {
  if (k.dia_vencimento == null) return null
  const mes = somarMeses(`${competencia.slice(0, 7)}-01`, k.vence_mes_seguinte ? 1 : 0)
  const ultimoDia = new Date(
    Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0),
  ).getUTCDate()
  return `${mes.slice(0, 8)}${String(Math.min(k.dia_vencimento, ultimoDia)).padStart(2, '0')}`
}

/**
 * A primeira nota de um contrato (sem nota anterior para copiar): valor e descrição do
 * contrato e, no boleto, "BOLETO COM VENCIMENTO EM dd/mm/aaaa" no fim, como nas outras.
 */
export function notaDoContrato(
  k: { descricao: string; valor_mensal: number; forma_pagamento: string | null },
  vencimento: string | null,
): { valor: number; descricao: string; forma_pagamento: string } {
  const forma = k.forma_pagamento ?? 'boleto'
  const descricao =
    forma === 'boleto' && vencimento
      ? `${k.descricao.trim()} - BOLETO COM VENCIMENTO EM ${formatarData(vencimento)}`
      : k.descricao.trim()
  return { valor: Number(k.valor_mensal), descricao, forma_pagamento: forma }
}

/**
 * Tipos de retenção de PIS/COFINS/CSLL do Sistema Nacional (tpRetPisCofins): quais das
 * três o tomador retém, na ordem [PIS, COFINS, CSLL]. 0 e 2 = nenhuma retida.
 */
export const RETENCOES_PISCOFINS: Record<
  number,
  { rotulo: string; retidos: [boolean, boolean, boolean] }
> = {
  0: { rotulo: 'PIS/COFINS/CSLL não retidos', retidos: [false, false, false] },
  1: { rotulo: 'PIS/COFINS retidos', retidos: [true, true, false] },
  2: { rotulo: 'PIS/COFINS não retidos', retidos: [false, false, false] },
  3: { rotulo: 'PIS/COFINS/CSLL retidos', retidos: [true, true, true] },
  4: { rotulo: 'PIS/COFINS retidos, CSLL não retido', retidos: [true, true, false] },
  5: { rotulo: 'PIS retido, COFINS/CSLL não retidos', retidos: [true, false, false] },
  6: { rotulo: 'COFINS retido, PIS/CSLL não retidos', retidos: [false, true, false] },
  7: { rotulo: 'PIS não retido, COFINS/CSLL retidos', retidos: [false, true, true] },
  8: { rotulo: 'PIS/COFINS não retidos, CSLL retido', retidos: [false, false, true] },
  9: { rotulo: 'COFINS não retido, PIS/CSLL retidos', retidos: [true, false, true] },
}

/** O tipo de retenção da nota; nas antigas (sem tipo), o que a emissão já usava. */
export function tipoRetencaoPisCofins(n: {
  tp_ret_piscofins: number | null
  pis_cofins_retidos: boolean
  valor_csll: number | null
}): number {
  if (n.tp_ret_piscofins != null) return n.tp_ret_piscofins
  if (!n.pis_cofins_retidos) return 0
  return Number(n.valor_csll ?? 0) > 0 ? 3 : 1
}

/**
 * Tipo de retenção e CSLL de uma nota do Sistema Nacional. No leiaute antigo (tipos 1 e 2)
 * o vRetCSLL é só a CSLL; no novo (3 a 9) é a soma das contribuições que o tipo retém,
 * então a CSLL é o que sobra tirando PIS e COFINS.
 */
export function retencaoDaNotaDoAdn(n: {
  tp_ret_piscofins: number | null
  valor_pis: number | null
  valor_cofins: number | null
  valor_ret_csll: number | null
}): { tipo: number; csll: number } {
  const tipo = n.tp_ret_piscofins ?? 0
  const ret = Number(n.valor_ret_csll ?? 0)
  if (tipo === 1 || tipo === 2) {
    if (ret <= 0) return { tipo, csll: 0 }
    return { tipo: tipo === 1 ? 3 : 8, csll: ret }
  }
  const [pis, cofins, csll] = RETENCOES_PISCOFINS[tipo]?.retidos ?? []
  if (!csll) return { tipo, csll: 0 }
  const resto =
    ret - (pis ? Number(n.valor_pis ?? 0) : 0) - (cofins ? Number(n.valor_cofins ?? 0) : 0)
  return { tipo, csll: Math.max(0, Math.round(resto * 100) / 100) }
}

/** Retido = algum dos três sai do valor (tipos 0 e 2 não retêm nada). */
export const retemPisCofins = (tipo: number) =>
  RETENCOES_PISCOFINS[tipo]?.retidos.some(Boolean) ?? false

/** Valor de uma retenção por alíquota: base × alíquota, nos centavos (como a Sefin). */
export function valorPorAliquota(base: number, aliquota: number | null): number | null {
  return aliquota != null && base > 0 ? Math.round(base * aliquota) / 100 : null
}

export type DadosRetencao = {
  iss_retido: boolean
  aliquota_iss: number | null
  valor_servico: number
  pis_cofins_retidos: boolean
  tp_ret_piscofins: number | null
  valor_pis: number | null
  valor_cofins: number | null
  valor_csll: number | null
  valor_irrf: number | null
  valor_inss: number | null
}

export type Retencoes = {
  iss: number
  pis: number
  cofins: number
  csll: number
  irrf: number
  inss: number
}

/**
 * Quanto sai do valor em cada tributo (0 = não retido), na conta do Sistema Nacional:
 * CP + IRRF + os PIS/COFINS/CSLL que o tipo de retenção diz retidos + ISS retido.
 */
export function retencoes(n: DadosRetencao): Retencoes {
  const [pis, cofins, csll] = RETENCOES_PISCOFINS[tipoRetencaoPisCofins(n)]?.retidos ?? []
  return {
    iss: n.iss_retido ? (valorPorAliquota(Number(n.valor_servico), n.aliquota_iss) ?? 0) : 0,
    pis: pis ? Number(n.valor_pis ?? 0) : 0,
    cofins: cofins ? Number(n.valor_cofins ?? 0) : 0,
    csll: csll ? Number(n.valor_csll ?? 0) : 0,
    irrf: Number(n.valor_irrf ?? 0),
    inss: Number(n.valor_inss ?? 0),
  }
}

/** Soma das retenções, nos centavos. */
export function somaRetencoes(r: Retencoes): number {
  const total = r.iss + r.pis + r.cofins + r.csll + r.irrf + r.inss
  return Math.round(total * 100) / 100
}

/** Total retido pelo tomador (o que sai do valor do serviço). */
export function totalRetido(n: DadosRetencao): number {
  return somaRetencoes(retencoes(n))
}

/** "Nota e boleto enviados" / "Nota enviada (sem boleto)"; servidor antigo (sem a info): "Nota enviada". */
export function oQueFoiEnviado(comBoleto: boolean | undefined, boletos?: number): string {
  if (comBoleto === undefined) return 'Nota enviada'
  if (!comBoleto) return 'Nota enviada (sem boleto)'
  return boletos && boletos > 1 ? `Nota e ${boletos} boletos enviados` : 'Nota e boleto enviados'
}

/** O texto do resultado da emissão, também usado na emissão em lote. */
export function textoEmissao(r: {
  numero: string
  envio:
    | { enviada: true; para: string[]; comBoleto?: boolean; boletos?: number }
    | { enviada: false; motivo: string }
    | null
}): string {
  if (!r.envio)
    return `NF ${r.numero} emitida. Anexe o boleto e clique em Enviar para mandar ao cliente.`
  return r.envio.enviada
    ? `NF ${r.numero} emitida e enviada${r.envio.comBoleto === undefined ? '' : r.envio.comBoleto ? ((r.envio.boletos ?? 1) > 1 ? ` com os ${r.envio.boletos} boletos` : ' com o boleto') : ' (sem boleto)'} para ${juntarEmails(r.envio.para)}.`
    : `NF ${r.numero} emitida. ${r.envio.motivo} Ficou o aviso de envio pendente.`
}

/** CST do PIS/COFINS com alíquota (tributável); vazio = o padrão da empresa (01). */
const CST_TRIBUTAVEL = ['', '01', '02']

/**
 * Valores de PIS, COFINS e CSLL a partir do valor do serviço. O fisco confere a conta
 * (valor = base × alíquota, E0694), então ela é sempre esta. A CSLL só existe quando o
 * tipo de retenção a retém (3, 7, 8 e 9).
 */
export function calcularPisCofins(d: {
  valor: number
  aliquotaPis: number | null
  aliquotaCofins: number | null
  tipoRetencao: number
  cst: string
  aliquotaCsll: number | null
}): { pis: number | null; cofins: number | null; csll: number | null } {
  const tributavel = CST_TRIBUTAVEL.includes(d.cst)
  const conta = (aliquota: number | null) =>
    tributavel && aliquota != null && d.valor > 0 ? Math.round(d.valor * aliquota) / 100 : null
  return {
    pis: conta(d.aliquotaPis),
    cofins: conta(d.aliquotaCofins),
    csll: RETENCOES_PISCOFINS[d.tipoRetencao]?.retidos[2]
      ? valorPorAliquota(d.valor, d.aliquotaCsll)
      : null,
  }
}

/**
 * Nota emitida que ainda pode ganhar boleto pelo sistema (a caixa de marcar do boleto em
 * lote): sem boleto anexado nem registrado no banco.
 */
export function aceitaBoletoEmLote(n: {
  status: string
  arquivo_boleto_id: string | null
  boleto_cobranca_id: string | null
}): boolean {
  return n.status === 'emitida' && !n.arquivo_boleto_id && !n.boleto_cobranca_id
}

/**
 * Nota emitida que dá para antecipar pela tela das notas. Devolve a conta a receber (é ela
 * que o banco antecipa) ou null. O valor é o líquido da nota (o do boleto: valor menos as
 * retenções), como o banco conta em antecipar_recebiveis. A avulsa ainda sem conta ligada
 * também entra, com id null: ao antecipar, o sistema acha a conta do cliente ou cria uma no
 * Sicredi (função contas_das_notas).
 */
export function contaParaAntecipar<
  L extends { id: string; status: string; valor: number | string | null },
>(
  n: {
    status: string
    tipo?: string
    valor_servico?: number | string
    lancamento: L | null
  } & Partial<Omit<DadosRetencao, 'valor_servico'>>,
): { id: string | null; valor: number | string | null } | null {
  const l = n.lancamento
  if (n.status !== 'emitida') return null
  const retido =
    n.iss_retido === undefined || n.valor_servico == null
      ? 0
      : totalRetido({
          iss_retido: n.iss_retido,
          aliquota_iss: n.aliquota_iss ?? null,
          valor_servico: Number(n.valor_servico),
          pis_cofins_retidos: n.pis_cofins_retidos ?? false,
          tp_ret_piscofins: n.tp_ret_piscofins ?? null,
          valor_pis: n.valor_pis ?? null,
          valor_cofins: n.valor_cofins ?? null,
          valor_csll: n.valor_csll ?? null,
          valor_irrf: n.valor_irrf ?? null,
          valor_inss: n.valor_inss ?? null,
        })
  const liquido = (valor: number | string | null) =>
    retido > 0 ? Math.max(0, Math.round((Number(valor ?? 0) - retido) * 100) / 100) : valor
  if (!l)
    return n.tipo === 'avulsa' && n.valor_servico != null
      ? { id: null, valor: liquido(n.valor_servico) }
      : null
  if (l.status !== 'pendente' && l.status !== 'agendado') return null
  return retido > 0 ? { id: l.id, valor: liquido(l.valor) } : l
}

/**
 * Nota substituída pelo sistema (a Sefin cancela a antiga por substituição e aqui ela
 * fica cancelada com o motivo "Substituída pela NF 123: …"): o número da nota nova, ou
 * '' quando o motivo não traz o número. null = não é substituída. Ela continua nas
 * listas e planilhas, marcada, mas fora dos totais (o valor vale na nota nova).
 */
export function substituidaPela(n: {
  status: string
  motivo_cancelamento?: string | null
}): string | null {
  if (n.status !== 'cancelada' || !n.motivo_cancelamento) return null
  const m = /^Substitu[íi]da pela NF\s*([^\s:]*)/i.exec(n.motivo_cancelamento.trim())
  return m ? m[1] : null
}

/** "Substituída pela NF 123" (ou só "Substituída"). */
export function textoSubstituida(numeroNova: string): string {
  return numeroNova ? `Substituída pela NF ${numeroNova}` : 'Substituída'
}

/** Condição do Supabase (dentro de .or) para a nota substituída pelo sistema. */
export const SUBSTITUIDA_PELO_SISTEMA =
  'and(status.eq.cancelada,motivo_cancelamento.ilike.Substitu*da*pela*NF*)'

/** Filtro do Supabase (.or) para as emitidas mais as substituídas pelo sistema. */
export const FILTRO_EMITIDAS_E_SUBSTITUIDAS = `status.eq.emitida,${SUBSTITUIDA_PELO_SISTEMA}`

/** As O.S da nota (sem as canceladas), pelo número. */
export function osDaNota<T extends { numero: string; status: string }>(n: {
  ordens: { os: T | null }[]
}): T[] {
  return n.ordens
    .flatMap((l) => (l.os && l.os.status !== 'cancelada' ? [l.os] : []))
    .sort((a, b) => a.numero.localeCompare(b.numero))
}

/**
 * Busca por O.S: "OS-2026-0777", "o.s 777", "2026-0777" ou "0777" → o fim do número da O.S.
 * Número solto sem zero na frente ("4838") é o da nota: nulo.
 */
export function numeroDeOs(busca: string): string | null {
  const m = busca.trim().match(/^(o\.?\s?s\.?[\s-]*(?:n?[º°]\s*)?)?((?:\d{4}-)?)(\d{1,6})$/i)
  if (!m || !(m[1] || m[2] || m[3].startsWith('0'))) return null
  return `-${m[2]}${m[3].padStart(4, '0')}`
}

type RascunhoDaLista = { tipo: string; competencia: string }

/**
 * Mês dos rascunhos de contrato que saem no dia 1 (aba própria na lista): o mais novo
 * entre o mês atual e os seguintes. Null quando não há nenhum. Os de contrato de meses
 * anteriores que sobraram ficam com os outros rascunhos.
 */
export function mesDaVirada(rascunhos: RascunhoDaLista[], hoje: string): string | null {
  const meses = rascunhos
    .filter((n) => n.tipo === 'contrato' && n.competencia.slice(0, 7) >= hoje.slice(0, 7))
    .map((n) => `${n.competencia.slice(0, 7)}-01`)
    .sort()
  return meses.at(-1) ?? null
}

/** O rascunho é dos de contrato do dia 1 daquele mês? */
export function naVirada(n: RascunhoDaLista, virada: string): boolean {
  return n.tipo === 'contrato' && n.competencia.slice(0, 7) === virada.slice(0, 7)
}
