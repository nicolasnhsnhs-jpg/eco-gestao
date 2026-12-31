import type { Celula, PlanilhaXlsx } from '@/lib/xlsx'

import { retencoes, substituidaPela, textoSubstituida, type DadosRetencao } from './notas'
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
  /** Na cancelada: "Substituída pela NF 123: …" quando o sistema substituiu a nota. */
  motivo_cancelamento?: string | null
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

/** Retenções do contrato a partir de um mês (tabela retencoes_contrato, reforma de 2027). */
export type RegraRetencao = {
  contrato_id: string
  desde: string
  iss_retido: boolean
  aliquota_iss: number | null
  aliquota_csll: number
  aliquota_irrf: number
  aliquota_inss: number
}

/**
 * Para o contrato que ainda não tem nota no mês: a regra de retenção dele e a nota do
 * mês anterior, para mostrar o líquido previsto (como o financeiro preenche a planilha
 * do mês seguinte antes de emitir).
 */
export type Previsao = {
  regras: readonly RegraRetencao[]
  /** Notas emitidas do mês anterior. */
  anteriores: readonly NotaDoControle[]
  /** Competência do mês ("2027-01-01"). */
  competencia: string
}

export type AnotacaoContrato = {
  contrato_id: string
  observacoes: string
  aditivos: string
  /** Siglas escritas pelo financeiro; vazio = tiradas da descrição. */
  servicos?: string
  /** Nome fantasia como na planilha do financeiro; vazio = o do cadastro do cliente. */
  nome_fantasia?: string
}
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
  /** Sem nota ainda: o líquido é o previsto pela regra/nota anterior. */
  previsto: boolean
  servicos: string
  vencimento: string
  bruto: number
  liquido: number | null
  observacoes: string
  aditivos: string
  anotacao: string
  conferido: boolean
  /** Nota substituída pelo sistema: o número da nova ('' sem número). Aparece, mas não soma. */
  substituidaPor?: string | null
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
export function impostosDaNota(n: DadosRetencao): string {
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
export function liquidoDaNota(n: DadosRetencao): number {
  const r = retencoes(n)
  const total = r.inss + r.iss + r.pis + r.cofins + r.csll + r.irrf
  return Math.round((Number(n.valor_servico) - total) * 100) / 100
}

const porAliquota = (base: number, aliquota: number | null | undefined) =>
  aliquota ? Math.round(base * Number(aliquota)) / 100 : null

/**
 * A nota que o contrato teria no mês, para prever retenções e líquido: pela regra de
 * retenção (quando começa a valer depois da nota anterior) ou pela nota do mês
 * anterior, refeita com o valor do contrato. Sem nenhuma das duas: null.
 */
export function notaPrevista(
  k: ContratoDoControle,
  previsao: Previsao | undefined,
): NotaDoControle | null {
  if (!previsao) return null
  const bruto = Number(k.valor_mensal)
  const anterior = previsao.anteriores.find((n) => n.contrato_id === k.id && n.status === 'emitida')
  const regra = previsao.regras.find(
    (r) => r.contrato_id === k.id && r.desde <= previsao.competencia,
  )
  const base = {
    id: k.id,
    numero: null,
    status: 'rascunho' as const,
    contrato_id: k.id,
    descricao: k.descricao,
    valor_servico: bruto,
    vencimento: null,
    forma_pagamento: k.forma_pagamento,
    boleto_nosso_numero: null,
    cliente: k.cliente,
    lancamento: null,
  }
  // A regra vale quando a nota anterior é de antes dela (o mês da virada).
  const anteriorEDeAntes = !anterior || previsao.competencia <= (regra?.desde ?? '')
  if (regra && anteriorEDeAntes) {
    const csll = Number(regra.aliquota_csll)
    return {
      ...base,
      iss_retido: regra.iss_retido,
      aliquota_iss: regra.aliquota_iss,
      pis_cofins_retidos: csll > 0,
      tp_ret_piscofins: csll > 0 ? 8 : 2,
      valor_pis: null,
      valor_cofins: null,
      valor_csll: porAliquota(bruto, csll),
      valor_irrf: porAliquota(bruto, regra.aliquota_irrf),
      valor_inss: porAliquota(bruto, regra.aliquota_inss),
    }
  }
  if (!anterior) return null
  const antes = Number(anterior.valor_servico)
  const escala = (x: number | null) =>
    x == null || !(antes > 0) ? x : Math.round((Number(x) * bruto * 100) / antes) / 100
  return {
    ...base,
    iss_retido: anterior.iss_retido,
    aliquota_iss: anterior.aliquota_iss,
    pis_cofins_retidos: anterior.pis_cofins_retidos,
    tp_ret_piscofins: anterior.tp_ret_piscofins,
    valor_pis: escala(anterior.valor_pis),
    valor_cofins: escala(anterior.valor_cofins),
    valor_csll: escala(anterior.valor_csll),
    valor_irrf: escala(anterior.valor_irrf),
    valor_inss: escala(anterior.valor_inss),
  }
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
  previsao?: Previsao,
): LinhaControle[] {
  const porContrato = new Map(contratos.map((k) => [k.id, k]))
  const anotacao = new Map(anotacoes.map((a) => [a.contrato_id, a]))
  const mes = new Map(doMes.map((a) => [a.contrato_id, a]))
  const validas = notas.filter((n) => n.status !== 'cancelada')
  // As substituídas pelo sistema também vão para a planilha (marcadas, fora dos totais).
  const substituidas = notas.filter((n) => substituidaPela(n) !== null)
  const comNota = new Set(validas.map((n) => n.contrato_id).filter(Boolean))

  const servicosDe = (contratoId: string | null, descricao: string) =>
    (contratoId && anotacao.get(contratoId)?.servicos?.trim()) || siglasDoServico(descricao)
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

  // O nome que o financeiro usa (anotado no controle) vale mais que o do cadastro.
  const fantasiaDe = (
    contratoId: string | null,
    c: { nome: string; nome_fantasia: string | null } | null,
  ) => (contratoId && anotacao.get(contratoId)?.nome_fantasia?.trim()) || fantasia(c)

  const linhas: LinhaControle[] = [...validas, ...substituidas].map((n) => {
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
      nomeFantasia: fantasiaDe(n.contrato_id, cliente),
      impostos: impostosDaNota(n),
      boleto: boletoDaLinha(n.forma_pagamento, n.boleto_nosso_numero, antecipacao),
      nfe: n.status === 'rascunho' ? 'Rascunho' : (n.numero ?? ''),
      pendente: n.status === 'rascunho',
      substituidaPor: substituidaPela(n),
      previsto: false,
      servicos: servicosDe(n.contrato_id, n.descricao),
      vencimento: vencimentoDaLinha(n.vencimento, k),
      bruto: Number(n.valor_servico),
      liquido: liquidoDaNota(n),
      ...extras(n.contrato_id),
    }
  })

  for (const k of contratos) {
    if (k.status !== 'ativo' || comNota.has(k.id)) continue
    const prevista = notaPrevista(k, previsao)
    linhas.push({
      chave: k.id,
      contratoId: k.id,
      notaId: null,
      cnpj: formatarDocumento(k.cliente?.cpf_cnpj),
      cliente: k.cliente?.nome ?? '',
      nomeFantasia: fantasiaDe(k.id, k.cliente),
      impostos: prevista ? impostosDaNota(prevista) : '',
      boleto: boletoDaLinha(k.forma_pagamento, null, null),
      nfe: '',
      pendente: true,
      previsto: !!prevista,
      servicos: servicosDe(k.id, k.descricao),
      vencimento: vencimentoDaLinha(null, k),
      bruto: Number(k.valor_mensal),
      liquido: prevista ? liquidoDaNota(prevista) : null,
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

export function totaisDoControle(todas: readonly LinhaControle[]): TotaisControle {
  // A substituída aparece na planilha, mas o valor dela está na nota nova.
  const linhas = todas.filter((l) => l.substituidaPor == null)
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

/**
 * O texto da coluna Observações (no PDF): "Substituída pela NF 123" na nota substituída,
 * aditivos, observações e a anotação do mês.
 */
export function textoObservacoes(
  l: Pick<LinhaControle, 'aditivos' | 'observacoes' | 'anotacao'> &
    Partial<Pick<LinhaControle, 'substituidaPor'>>,
) {
  return [
    l.substituidaPor != null ? textoSubstituida(l.substituidaPor).toUpperCase() : '',
    l.aditivos,
    l.observacoes,
    l.anotacao,
  ]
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

/**
 * O Excel do controle, nas colunas da planilha do financeiro: N°, CNPJ, Cliente (com as
 * retenções ao lado), N° Boleto, N° Nfe, Serviços, Vcto, Valor Bruto, Líquido Nfe e
 * "MÊS REFERÊNCIA" com as observações.
 */
export function controleParaExcel(mes: string, linhas: readonly LinhaControle[]): PlanilhaXlsx {
  const reais = (valor: number | null): Celula => (valor == null ? null : { tipo: 'reais', valor })
  const numero = (s: string): Celula => (/^\d+$/.test(s) ? Number(s) : s)
  const t = totaisDoControle(linhas)
  return {
    aba: nomeDoMes(mes).replace('/', '-'),
    larguras: [6, 20, 50, 14, 10, 16, 8, 14, 14, 60],
    linhas: [
      [
        'N°',
        'CNPJ',
        'Cliente',
        'N° Boleto',
        'N° Nfe',
        'Serviços',
        'Vcto',
        'Valor Bruto',
        'Líquido Nfe',
        `MÊS REFERÊNCIA: ${nomeDoMes(mes)}`,
      ].map((valor): Celula => ({ tipo: 'cabecalho', valor })),
      ...linhas.map((l, i): Celula[] => [
        i + 1,
        l.cnpj,
        [l.cliente, l.impostos].filter(Boolean).join(' '),
        numero(l.boleto),
        l.nfe === 'Rascunho' ? '' : numero(l.nfe),
        l.servicos,
        numero(l.vencimento),
        reais(l.bruto),
        reais(l.liquido),
        textoObservacoes(l),
      ]),
      [
        '',
        '',
        `${t.linhas} contrato(s)`,
        '',
        '',
        '',
        'Total',
        reais(t.bruto),
        reais(t.liquido),
        '',
      ],
    ],
  }
}

export type NomeExibido = 'fantasia' | 'razao'
export type OrdemControle = 'az' | 'za' | 'vencimento' | 'valor' | 'nfe'

export const ORDENS_CONTROLE: { valor: OrdemControle; rotulo: string }[] = [
  { valor: 'az', rotulo: 'Nome de A a Z' },
  { valor: 'za', rotulo: 'Nome de Z a A' },
  { valor: 'vencimento', rotulo: 'Dia do vencimento' },
  { valor: 'valor', rotulo: 'Maior valor bruto' },
  { valor: 'nfe', rotulo: 'Número da nota' },
]

/**
 * As linhas como o financeiro escolheu ver: com o nome fantasia (ou a razão social) em
 * "cliente" e o outro nome embaixo, na ordem escolhida. Sem nome fantasia, fica a razão.
 */
export function organizarControle(
  linhas: readonly LinhaControle[],
  nome: NomeExibido,
  ordem: OrdemControle,
): LinhaControle[] {
  const comNome = linhas.map((l) =>
    nome === 'fantasia' && l.nomeFantasia
      ? { ...l, cliente: l.nomeFantasia, nomeFantasia: l.cliente }
      : l,
  )
  const porNome = (a: LinhaControle, b: LinhaControle) =>
    semAcento(a.cliente).localeCompare(semAcento(b.cliente), 'pt-BR', { numeric: true })
  const dia = (l: LinhaControle) => parseInt(l.vencimento, 10) || 99
  const nota = (l: LinhaControle) => (/^\d+$/.test(l.nfe) ? Number(l.nfe) : Infinity)
  const comparar: Record<OrdemControle, (a: LinhaControle, b: LinhaControle) => number> = {
    az: porNome,
    za: (a, b) => porNome(b, a),
    vencimento: (a, b) => dia(a) - dia(b) || porNome(a, b),
    valor: (a, b) => b.bruto - a.bruto || porNome(a, b),
    nfe: (a, b) => nota(a) - nota(b) || porNome(a, b),
  }
  return comNome.sort(comparar[ordem])
}
