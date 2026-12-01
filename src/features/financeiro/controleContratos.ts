import { retencoes } from './notas'
import { siglasDoServico } from './planilhaFaturamento'

/*
 * Controle de contratos (Financeiro > Planilha > Controle de contratos): a planilha
 * "CONTROLE DE CONTRATOS" que o financeiro imprime todo mês para bater à mão. Uma linha
 * por nota de contrato do mês (e uma para cada contrato ativo que ainda está sem nota),
 * em ordem alfabética pela razão social, como as notas são emitidas no dia 1º.
 * Contas sem acesso ao banco (testadas em controleContratos.test.ts).
 */

export type ContratoDoControle = {
  id: string
  descricao: string
  valor_mensal: number
  status: string
  dia_vencimento: number | null
  dia_util_cobranca: number | null
  forma_pagamento: string | null
  cliente: {
    id: string
    nome: string
    nome_fantasia: string | null
    cpf_cnpj: string | null
  } | null
}

export type NotaDoControle = {
  id: string
  numero: string | null
  status: 'rascunho' | 'emitida' | 'cancelada'
  contrato_id: string | null
  descricao: string
  valor_servico: number
  vencimento: string | null
  forma_pagamento: string | null
  boleto_nosso_numero: string | null
  iss_retido: boolean
  aliquota_iss: number | null
  pis_cofins_retidos: boolean
  tp_ret_piscofins: number | null
  valor_pis: number | null
  valor_cofins: number | null
  valor_csll: number | null
  valor_irrf: number | null
  valor_inss: number | null
  cliente: {
    id: string
    nome: string
    nome_fantasia: string | null
    cpf_cnpj: string | null
  } | null
  lancamento: { antecipacao: { instituicao: string; desfeita: boolean } | null } | null
}

export type AnotacaoContrato = { contrato_id: string; observacoes: string; aditivos: string }
export type AnotacaoMes = { contrato_id: string; anotacao: string; conferido: boolean }

export type LinhaControle = {
  /** Chave da linha (a nota, ou o contrato quando ainda não tem nota). */
  chave: string
  contratoId: string | null
  notaId: string | null
  cnpj: string
  cliente: string
  nomeFantasia: string | null
  /** "(INSS 11% · 4,65%)": as retenções, como o financeiro anota ao lado do nome. */
  impostos: string
  boleto: string
  nfe: string
  /** Sem nota emitida no mês (rascunho ou nenhuma). */
  pendente: boolean
  servicos: string
  vencimento: string
  bruto: number
  liquido: number | null
  observacoes: string
  aditivos: string
  anotacao: string
  conferido: boolean
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** "88332432000140" → "88.332.432/0001-40" (CPF: "123.456.789-00"). */
export function formatarDocumento(doc: string | null | undefined): string {
  const d = (doc ?? '').replace(/\D/g, '')
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
  return doc ?? ''
}

const pct = (valor: number, bruto: number) => {
  const p = Math.round((valor / bruto) * 10000) / 100
  return `${p.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
}

/**
 * As retenções da nota como o financeiro escreve ao lado do nome: "INSS 11%", os
 * federais juntos (PIS/COFINS/CSLL + IR: "4,65%", "5,65%") e "ISS 2%". Sem retenção: "".
 */
export function impostosDaNota(n: NotaDoControle): string {
  const bruto = Number(n.valor_servico)
  if (!(bruto > 0)) return ''
  const r = retencoes(n)
  const federais = r.pis + r.cofins + r.csll + r.irrf
  const partes = [
    r.inss > 0 ? `INSS ${pct(r.inss, bruto)}` : '',
    federais > 0 ? pct(federais, bruto) : '',
    r.iss > 0 ? `ISS ${pct(r.iss, bruto)}` : '',
  ].filter(Boolean)
  return partes.length ? `(${partes.join(' · ')})` : ''
}

/** Líquido da nota: o valor menos o que o tomador retém. */
export function liquidoDaNota(n: NotaDoControle): number {
  const r = retencoes(n)
  const total = r.inss + r.iss + r.pis + r.cofins + r.csll + r.irrf
  return Math.round((Number(n.valor_servico) - total) * 100) / 100
}

/** Coluna "N° Boleto": o nosso número, ou como se cobra quando não é boleto. */
export function boletoDaLinha(
  forma: string | null,
  nossoNumero: string | null,
  antecipadaEm: string | null,
): string {
  if (antecipadaEm) return antecipadaEm.toUpperCase()
  if (nossoNumero) return nossoNumero
  if (forma === 'transferencia') return 'Depósito'
  if (forma === 'pix') return 'Pix'
  if (forma && forma !== 'boleto') return forma === 'cartao' ? 'Cartão' : 'Outro'
  return ''
}

/** Coluna "Vcto": o dia do vencimento da nota, ou a regra do contrato ("5º útil"). */
export function vencimentoDaLinha(
  vencimentoNota: string | null,
  k: Pick<ContratoDoControle, 'dia_vencimento' | 'dia_util_cobranca'> | null,
): string {
  if (vencimentoNota) return String(Number(vencimentoNota.slice(8, 10)))
  if (k?.dia_vencimento) return String(k.dia_vencimento)
  if (k?.dia_util_cobranca) return `${k.dia_util_cobranca}º útil`
  return ''
}

/**
 * As linhas do controle de um mês: cada nota de contrato da competência (emitida ou
 * rascunho; cancelada fica de fora) e cada contrato ativo sem nota, em ordem
 * alfabética pela razão social (e pelo número da nota quando o cliente se repete).
 */
export function linhasDoControle(
  contratos: readonly ContratoDoControle[],
  notas: readonly NotaDoControle[],
  anotacoes: readonly AnotacaoContrato[],
  doMes: readonly AnotacaoMes[],
): LinhaControle[] {
  const porContrato = new Map(contratos.map((k) => [k.id, k]))
  const anotacao = new Map(anotacoes.map((a) => [a.contrato_id, a]))
  const mes = new Map(doMes.map((a) => [a.contrato_id, a]))
  const validas = notas.filter((n) => n.status !== 'cancelada')
  const comNota = new Set(validas.map((n) => n.contrato_id).filter(Boolean))

  const extras = (contratoId: string | null) => ({
    observacoes: (contratoId && anotacao.get(contratoId)?.observacoes) || '',
    aditivos: (contratoId && anotacao.get(contratoId)?.aditivos) || '',
    anotacao: (contratoId && mes.get(contratoId)?.anotacao) || '',
    conferido: !!(contratoId && mes.get(contratoId)?.conferido),
  })
  const fantasia = (c: { nome: string; nome_fantasia: string | null } | null) =>
    c?.nome_fantasia && semAcento(c.nome_fantasia).trim() !== semAcento(c.nome).trim()
      ? c.nome_fantasia
      : null

  const linhas: LinhaControle[] = validas.map((n) => {
    const k = n.contrato_id ? (porContrato.get(n.contrato_id) ?? null) : null
    const cliente = n.cliente ?? k?.cliente ?? null
    const antecipacao =
      n.lancamento?.antecipacao && !n.lancamento.antecipacao.desfeita
        ? n.lancamento.antecipacao.instituicao
        : null
    return {
      chave: n.id,
      contratoId: n.contrato_id,
      notaId: n.id,
      cnpj: formatarDocumento(cliente?.cpf_cnpj),
      cliente: cliente?.nome ?? '',
      nomeFantasia: fantasia(cliente),
      impostos: impostosDaNota(n),
      boleto: boletoDaLinha(n.forma_pagamento, n.boleto_nosso_numero, antecipacao),
      nfe: n.status === 'emitida' ? (n.numero ?? '') : 'Rascunho',
      pendente: n.status !== 'emitida',
      servicos: siglasDoServico(n.descricao),
      vencimento: vencimentoDaLinha(n.vencimento, k),
      bruto: Number(n.valor_servico),
      liquido: liquidoDaNota(n),
      ...extras(n.contrato_id),
    }
  })

  for (const k of contratos) {
    if (k.status !== 'ativo' || comNota.has(k.id)) continue
    linhas.push({
      chave: k.id,
      contratoId: k.id,
      notaId: null,
      cnpj: formatarDocumento(k.cliente?.cpf_cnpj),
      cliente: k.cliente?.nome ?? '',
      nomeFantasia: fantasia(k.cliente),
      impostos: '',
      boleto: boletoDaLinha(k.forma_pagamento, null, null),
      nfe: '',
      pendente: true,
      servicos: siglasDoServico(k.descricao),
      vencimento: vencimentoDaLinha(null, k),
      bruto: Number(k.valor_mensal),
      liquido: null,
      ...extras(k.id),
    })
  }

  return linhas.sort(
    (a, b) =>
      semAcento(a.cliente).localeCompare(semAcento(b.cliente), 'pt-BR') ||
      // Do mesmo cliente: as notas pela numeração, e o contrato ainda sem nota por último.
      Number(!a.notaId) - Number(!b.notaId) ||
      a.nfe.localeCompare(b.nfe, 'pt-BR', { numeric: true }),
  )
}

export type TotaisControle = {
  linhas: number
  emitidas: number
  pendentes: number
  conferidas: number
  bruto: number
  liquido: number
}

export function totaisDoControle(linhas: readonly LinhaControle[]): TotaisControle {
  const centavos = (v: number) => Math.round(v * 100) / 100
  return {
    linhas: linhas.length,
    emitidas: linhas.filter((l) => !l.pendente).length,
    pendentes: linhas.filter((l) => l.pendente).length,
    conferidas: linhas.filter((l) => l.conferido).length,
    bruto: centavos(linhas.reduce((s, l) => s + l.bruto, 0)),
    liquido: centavos(linhas.reduce((s, l) => s + (l.liquido ?? 0), 0)),
  }
}

/** O texto da coluna Observações (no PDF): aditivos, observações e a anotação do mês. */
export function textoObservacoes(l: Pick<LinhaControle, 'aditivos' | 'observacoes' | 'anotacao'>) {
  return [l.aditivos, l.observacoes, l.anotacao]
    .map((t) => t.trim())
    .filter(Boolean)
    .join(' / ')
}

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

/** "2026-12" → "DEZEMBRO/2026" */
export function nomeDoMes(mes: string): string {
  return `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`
}
