import type { Celula, PlanilhaXlsx } from '@/lib/xlsx'

import { retencoes, substituidaPela, textoSubstituida } from './notas'

/*
 * Planilha de faturamento (Financeiro > Planilha): as notas emitidas no molde da
 * planilha que o financeiro usava no Excel, uma linha por nota, com o serviço em
 * siglas, as retenções, o líquido, contrato/avulso, onde se cobra, vencimento,
 * pagamento e situação, e o quadro de totais no fim. Contas sem acesso ao banco
 * (testadas em planilhaFaturamento.test.ts).
 */

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()

/**
 * As siglas da planilha, na ordem em que o financeiro escreve, e o que no texto da
 * nota indica cada uma (o texto já sem acento e em maiúsculas).
 */
const SIGLAS: [string, RegExp][] = [
  ['CI', /PRAGAS|DESINSET|INSETOS|ACAROS|DEDETIZ/],
  ['CR', /PRAGAS|DESRAT|ROEDORES|RATOS/],
  ['LR', /RESERVATORIO|CAIXAS? D.AGUA|POTABILIDADE|CLORACAO/],
  ['LC', /COIFA/],
  ['SÇ', /SUCCAO|FOSSA/],
  ['CG', /CAIXAS? DE GORDURA/],
  ['LB', /BEBEDOURO/],
  ['AL', /ARMADILHAS? LUMINOSA/],
  ['AR', /AR[- ]?CONDICIONADO|CLIMATIZA/],
  ['ANA', /ANALISE/],
  ['HJ', /HIDROJAT/],
  ['DESENT.', /DESENTUP/],
  ['POÇO', /\bPOCOS?\b/],
  ['TELAS', /\bTELAS?\b/],
  ['PS', /PLACAS? SOLAR/],
  ['GAIOLA', /GAIOLA/],
  ['LÂMPADA', /LAMPADA/],
  ['REATOR', /\bREATOR/],
  ['TAXA', /TAXA DE (VISITA|DESLOCAMENTO|ATENDIMENTO)|\bDESLOCAMENTO\b/],
]

/**
 * "CONTRATO … DE CONTROLE DE PRAGAS URBANAS E LIMPEZA DE RESERVATÓRIOS …" → "CI CR LR".
 * Sem nenhuma sigla conhecida, o começo do texto (para não ficar em branco).
 */
export function siglasDoServico(descricao: string): string {
  const texto = semAcento(descricao)
  const siglas = SIGLAS.filter(([, regra]) => regra.test(texto)).map(([sigla]) => sigla)
  if (/\bADITIVO\b/.test(texto) && siglas.length === 0) return 'ADITIVO'
  if (siglas.length) return siglas.join(' ')
  const inicio = descricao
    .replace(/^\s*(CONTRATO\s+)?(DE\s+)?PRESTA[ÇC][ÃA]O\s+DE\s+SERVI[ÇC]OS?\s+(DE\s+|EM\s+)?/i, '')
    .split(/\s+-\s+|,/)[0]
    .trim()
  return inicio.length > 22 ? `${inicio.slice(0, 21).trimEnd()}…` : inicio.toUpperCase()
}

export type EnderecoCidade = {
  id: string
  cliente_id: string
  cidade: string
  codigo_ibge: string | null
  principal: boolean
  ativo: boolean
}

/**
 * A cidade da nota: o endereço do cliente no município onde o serviço foi prestado;
 * senão o endereço do contrato; senão o principal; senão qualquer um.
 */
export function cidadeDaNota(
  n: { municipio_prestacao: string | null; endereco_contrato_id: string | null },
  enderecos: readonly EnderecoCidade[],
): string {
  const achado =
    (n.municipio_prestacao && enderecos.find((e) => e.codigo_ibge === n.municipio_prestacao)) ||
    (n.endereco_contrato_id && enderecos.find((e) => e.id === n.endereco_contrato_id)) ||
    enderecos.find((e) => e.principal && e.ativo) ||
    enderecos.find((e) => e.ativo) ||
    enderecos[0]
  return achado ? achado.cidade.trim().toUpperCase() : ''
}

const NOME_FORMA: Record<string, string> = {
  pix: 'Pix',
  transferencia: 'Depósito',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
  debito_automatico: 'Débito aut.',
  outro: 'Outro',
}

const NOME_BANCO_BOLETO: Record<string, string> = { sicredi: 'Sicredi', asaas: 'Asaas', c6: 'C6' }

/**
 * Onde se cobra, como na planilha: "Sicredi" (boleto), "Asaas", "Dep.Sicredi"
 * (depósito na conta), ou a financeira quando o valor foi antecipado.
 */
export function cobrancaDaNota(n: {
  forma_pagamento: string | null
  boleto_banco: string | null
  banco_conta: string | null
  antecipada_em: string | null
}): string {
  if (n.antecipada_em) return n.antecipada_em
  const banco = n.banco_conta?.trim() || null
  if (n.forma_pagamento === 'boleto' || !n.forma_pagamento) {
    if (n.boleto_banco) return NOME_BANCO_BOLETO[n.boleto_banco] ?? n.boleto_banco
    return banco ?? 'Boleto'
  }
  if (n.forma_pagamento === 'transferencia') return banco ? `Dep.${banco}` : 'Depósito'
  if (n.forma_pagamento === 'pix') return banco ? `Pix ${banco}` : 'Pix'
  return NOME_FORMA[n.forma_pagamento] ?? n.forma_pagamento
}

export type Situacao = 'Pago' | 'Em aberto' | 'Vencida' | 'Substituída'

export function situacaoDaNota(
  l: { status: string | null; vencimento: string | null },
  hoje: string,
): Situacao {
  if (l.status === 'realizado') return 'Pago'
  if (l.vencimento && l.vencimento < hoje) return 'Vencida'
  return 'Em aberto'
}

export type NotaParaPlanilha = {
  id: string
  numero: string | null
  /** Emitida, ou cancelada por substituição (aparece marcada, fora dos totais). */
  status?: string
  motivo_cancelamento?: string | null
  data_emissao: string
  tipo: 'contrato' | 'avulsa'
  descricao: string
  valor_servico: number
  vencimento: string | null
  municipio_prestacao: string | null
  forma_pagamento: string | null
  boleto_banco: string | null
  iss_retido: boolean
  aliquota_iss: number | null
  pis_cofins_retidos: boolean
  tp_ret_piscofins: number | null
  valor_pis: number | null
  valor_cofins: number | null
  valor_csll: number | null
  valor_irrf: number | null
  valor_inss: number | null
  cliente: { id: string; nome: string; nome_fantasia: string | null } | null
  contrato: { endereco_id: string | null } | null
  lancamento: {
    status: string
    vencimento: string
    data_pagamento: string | null
    conta: { nome: string; banco: string | null } | null
    antecipacao: { instituicao: string; desfeita: boolean } | null
  } | null
}

export type LinhaPlanilha = {
  id: string
  numero: string
  cliente: string
  nomeFantasia: string | null
  servico: string
  emissao: string
  bruto: number
  cidade: string
  inss: number
  pInss: number | null
  iss: number
  pIss: number | null
  pcc: number
  pPcc: number | null
  ir: number
  pIr: number | null
  liquido: number
  tipo: 'Contrato' | 'Avulso'
  cobranca: string
  vencimento: string | null
  pagamento: string | null
  situacao: Situacao
  /** Substituída pelo sistema: o número da nota nova ('' sem número); null nas outras. */
  substituidaPor: string | null
}

const centavos = (v: number) => Math.round(v * 100) / 100
/** % sobre o bruto (4,65 para PCC), só quando há retenção. */
const percentual = (valor: number, bruto: number) =>
  valor > 0 && bruto > 0 ? Math.round((valor / bruto) * 10000) / 100 : null

export function linhaDaPlanilha(
  n: NotaParaPlanilha,
  enderecos: readonly EnderecoCidade[],
  hoje: string,
): LinhaPlanilha {
  const bruto = Number(n.valor_servico)
  const r = retencoes(n)
  const pcc = centavos(r.pis + r.cofins + r.csll)
  const l = n.lancamento
  const substituidaPor = n.status ? substituidaPela({ ...n, status: n.status }) : null
  const vencimento = l?.vencimento ?? n.vencimento
  const situacao: Situacao =
    substituidaPor !== null
      ? 'Substituída'
      : situacaoDaNota({ status: l?.status ?? null, vencimento }, hoje)
  const antecipacao = l?.antecipacao && !l.antecipacao.desfeita ? l.antecipacao : null
  return {
    id: n.id,
    numero: n.numero ?? '',
    cliente: n.cliente?.nome ?? '',
    nomeFantasia:
      n.cliente?.nome_fantasia &&
      semAcento(n.cliente.nome_fantasia).trim() !== semAcento(n.cliente.nome).trim()
        ? n.cliente.nome_fantasia
        : null,
    servico: siglasDoServico(n.descricao),
    emissao: n.data_emissao,
    bruto,
    cidade: cidadeDaNota(
      {
        municipio_prestacao: n.municipio_prestacao,
        endereco_contrato_id: n.contrato?.endereco_id ?? null,
      },
      enderecos,
    ),
    inss: r.inss,
    pInss: percentual(r.inss, bruto),
    iss: r.iss,
    pIss: percentual(r.iss, bruto),
    pcc,
    pPcc: percentual(pcc, bruto),
    ir: r.irrf,
    pIr: percentual(r.irrf, bruto),
    liquido: centavos(bruto - r.inss - r.iss - pcc - r.irrf),
    tipo: n.tipo === 'contrato' ? 'Contrato' : 'Avulso',
    cobranca: cobrancaDaNota({
      forma_pagamento: n.forma_pagamento,
      boleto_banco: n.boleto_banco,
      banco_conta: l?.conta ? l.conta.banco || l.conta.nome : null,
      antecipada_em: antecipacao?.instituicao ?? null,
    }),
    vencimento,
    pagamento: situacao === 'Pago' ? (l?.data_pagamento ?? null) : null,
    situacao,
    substituidaPor,
  }
}

/** Na ordem da numeração (as notas do dia 1º saem de A a Z pela razão social). */
export function ordenarPlanilha(linhas: LinhaPlanilha[]): LinhaPlanilha[] {
  return [...linhas].sort(
    (a, b) =>
      a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }) ||
      a.emissao.localeCompare(b.emissao) ||
      a.cliente.localeCompare(b.cliente, 'pt-BR'),
  )
}

export type TotaisPlanilha = {
  notas: number
  bruto: number
  inss: number
  iss: number
  pcc: number
  ir: number
  liquido: number
  contrato: number
  qtdContrato: number
  avulso: number
  qtdAvulso: number
  recebido: number
  qtdRecebido: number
  emAberto: number
  qtdEmAberto: number
  vencido: number
  qtdVencido: number
  impostos: number
}

/** O texto da coluna Situação: "Substituída pela NF 123" na substituída. */
export function textoSituacao(l: Pick<LinhaPlanilha, 'situacao' | 'substituidaPor'>): string {
  return l.substituidaPor !== null ? textoSubstituida(l.substituidaPor) : l.situacao
}

/**
 * A linha de soma e o quadro do fim da planilha (Faturado, Recebidos, Em aberto, Impostos).
 * A nota substituída aparece na planilha mas não soma: o valor dela está na nota nova.
 */
export function totaisDaPlanilha(todas: readonly LinhaPlanilha[]): TotaisPlanilha {
  const linhas = todas.filter((l) => l.substituidaPor === null)
  const soma = (
    f: (l: LinhaPlanilha) => number,
    filtro: (l: LinhaPlanilha) => boolean = () => true,
  ) => centavos(linhas.filter(filtro).reduce((s, l) => s + f(l), 0))
  const conta = (filtro: (l: LinhaPlanilha) => boolean) => linhas.filter(filtro).length
  const pago = (l: LinhaPlanilha) => l.situacao === 'Pago'
  const aberto = (l: LinhaPlanilha) => l.situacao !== 'Pago'
  const vencida = (l: LinhaPlanilha) => l.situacao === 'Vencida'
  const deContrato = (l: LinhaPlanilha) => l.tipo === 'Contrato'
  const avulsa = (l: LinhaPlanilha) => l.tipo === 'Avulso'
  return {
    notas: linhas.length,
    bruto: soma((l) => l.bruto),
    inss: soma((l) => l.inss),
    iss: soma((l) => l.iss),
    pcc: soma((l) => l.pcc),
    ir: soma((l) => l.ir),
    liquido: soma((l) => l.liquido),
    contrato: soma((l) => l.bruto, deContrato),
    qtdContrato: conta(deContrato),
    avulso: soma((l) => l.bruto, avulsa),
    qtdAvulso: conta(avulsa),
    recebido: soma((l) => l.liquido, pago),
    qtdRecebido: conta(pago),
    emAberto: soma((l) => l.liquido, aberto),
    qtdEmAberto: conta(aberto),
    vencido: soma((l) => l.liquido, vencida),
    qtdVencido: conta(vencida),
    impostos: soma((l) => l.inss + l.iss + l.pcc + l.ir),
  }
}

/** 4.65 → "4,65%" */
export function formatarPercentual(p: number | null): string {
  if (p == null) return ''
  return `${p.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
}

/** Valores sem "R$", como na planilha: 1234.5 → "1.234,50"; 0 → "-". */
export function formatarValorPlanilha(v: number): string {
  if (!v) return '-'
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Os títulos das colunas A a T da planilha do Excel do financeiro. */
export const COLUNAS_EXCEL = [
  'Nº NFE',
  'Nome do Cliente',
  'Serviço',
  'Data Emissão',
  'Valor Bruto NFE',
  'Cidade',
  'Valor INSS',
  '% INSS',
  'Valor ISSQN',
  '% ISSQN',
  'R$ Pis, Cofins, CSLL',
  '% Pis, Cofins, CSLL',
  'IR Valor',
  '% IR',
  'Valor Líquido NFE',
  '*Contrato Avulso',
  'Cobrança BANCO',
  'VCTO',
  'PAGAMENTO',
  'Situação',
]

const LARGURAS_EXCEL = [9, 40, 16, 11, 12, 18, 10, 8, 10, 8, 12, 10, 10, 7, 13, 11, 13, 11, 11, 11]

/**
 * A planilha para colar no Excel antigo: as mesmas colunas A a T, na mesma ordem, com
 * número como número, data como data e % como % (0,0465 = 4,65%), as retenções sem
 * valor em 0 e o % em branco, como o financeiro preenche. Linha 1 é o título, linha 2
 * os títulos das colunas e as notas a partir da linha 3, igual à planilha deles.
 * "Vencida" sai como "Em aberto" (a planilha só usa "Pago" e "Em aberto").
 */
export function planilhaParaExcel(linhas: readonly LinhaPlanilha[], titulo: string): PlanilhaXlsx {
  const reais = (valor: number): Celula => ({ tipo: 'reais', valor })
  const pct = (p: number | null): Celula =>
    p == null ? null : { tipo: 'pct', valor: Math.round(p * 100) / 10000 }
  const data = (d: string | null): Celula => (d ? { tipo: 'data', valor: d } : null)
  return {
    aba: titulo,
    larguras: LARGURAS_EXCEL,
    linhas: [
      [{ tipo: 'titulo', valor: `NOTAS FISCAIS - ${titulo}` }],
      COLUNAS_EXCEL.map((valor) => ({ tipo: 'cabecalho', valor })),
      ...linhas.map((l): Celula[] => [
        /^\d+$/.test(l.numero) ? Number(l.numero) : l.numero,
        l.cliente,
        l.servico,
        data(l.emissao),
        reais(l.bruto),
        l.cidade,
        reais(l.inss),
        pct(l.pInss),
        reais(l.iss),
        pct(l.pIss),
        reais(l.pcc),
        pct(l.pPcc),
        reais(l.ir),
        pct(l.pIr),
        reais(l.liquido),
        l.tipo,
        l.cobranca,
        data(l.vencimento),
        data(l.pagamento),
        l.substituidaPor !== null ? textoSituacao(l) : l.situacao === 'Pago' ? 'Pago' : 'Em aberto',
      ]),
    ],
  }
}
