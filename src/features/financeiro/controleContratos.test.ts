import { describe, expect, it } from 'vitest'

import {
  boletoDaLinha,
  controleParaExcel,
  organizarControle,
  formatarDocumento,
  impostosDaNota,
  linhasDoControle,
  nomeDoMes,
  textoObservacoes,
  totaisDoControle,
  vencimentoDaLinha,
  type ContratoDoControle,
  type NotaDoControle,
} from './controleContratos'

const cliente = (id: string, nome: string, cpf_cnpj = '88332432000140') => ({
  id,
  nome,
  nome_fantasia: null,
  cpf_cnpj,
})

function contrato(p: Partial<ContratoDoControle>): ContratoDoControle {
  return {
    id: 'k1',
    descricao: 'Controle de pragas',
    valor_mensal: 530,
    status: 'ativo',
    dia_vencimento: 1,
    dia_util_cobranca: null,
    forma_pagamento: 'boleto',
    cliente: cliente('c1', 'AÇÃO SOCIAL SANTA ISABEL'),
    ...p,
  }
}

function nota(p: Partial<NotaDoControle>): NotaDoControle {
  return {
    id: 'n1',
    numero: '4094',
    status: 'emitida',
    contrato_id: 'k1',
    descricao:
      'CONTRATO DE PRESTAÇÃO DE SERVIÇO DE CONTROLE DE PRAGAS URBANAS E LIMPEZA DE RESERVATÓRIOS',
    valor_servico: 530,
    vencimento: '2027-01-01',
    forma_pagamento: 'transferencia',
    boleto_nosso_numero: null,
    iss_retido: false,
    aliquota_iss: null,
    pis_cofins_retidos: true,
    tp_ret_piscofins: 3,
    valor_pis: 3.45,
    valor_cofins: 15.9,
    valor_csll: 5.3,
    valor_irrf: null,
    valor_inss: null,
    cliente: cliente('c1', 'AÇÃO SOCIAL SANTA ISABEL'),
    lancamento: null,
    ...p,
  }
}

describe('colunas', () => {
  it('CNPJ formatado', () => {
    expect(formatarDocumento('88332432000140')).toBe('88.332.432/0001-40')
    expect(formatarDocumento('12345678900')).toBe('123.456.789-00')
    expect(formatarDocumento(null)).toBe('')
  })

  it('impostos como o financeiro anota ao lado do nome', () => {
    expect(impostosDaNota(nota({}))).toBe('(4,65%)')
    expect(impostosDaNota(nota({ valor_irrf: 5.3 }))).toBe('(5,65%)')
    expect(
      impostosDaNota(nota({ valor_inss: 58.3, pis_cofins_retidos: false, tp_ret_piscofins: 0 })),
    ).toBe('(INSS 11%)')
    expect(impostosDaNota(nota({ pis_cofins_retidos: false, tp_ret_piscofins: 0 }))).toBe('')
  })

  it('boleto: nosso número, depósito ou a financeira da antecipação', () => {
    expect(boletoDaLinha('boleto', '123456', null)).toBe('123456')
    expect(boletoDaLinha('boleto', null, null)).toBe('')
    expect(boletoDaLinha('transferencia', null, null)).toBe('Depósito')
    expect(boletoDaLinha('boleto', '1', 'Finance')).toBe('FINANCE')
  })

  it('vencimento: o dia da nota ou a regra do contrato', () => {
    expect(vencimentoDaLinha('2027-01-07', null)).toBe('7')
    expect(vencimentoDaLinha(null, { dia_vencimento: 10, dia_util_cobranca: null })).toBe('10')
    expect(vencimentoDaLinha(null, { dia_vencimento: null, dia_util_cobranca: 5 })).toBe('5º útil')
  })

  it('nome do mês e observações juntas', () => {
    expect(nomeDoMes('2026-12')).toBe('DEZEMBRO/2026')
    expect(
      textoObservacoes({ aditivos: 'R$ 780,00 Aditivo', observacoes: ' ', anotacao: 'ok' }),
    ).toBe('R$ 780,00 Aditivo / ok')
  })
})

describe('linhasDoControle', () => {
  const contratos = [
    contrato({}),
    contrato({ id: 'k2', cliente: cliente('c2', '3 SB COMÉRCIO'), valor_mensal: 3719.81 }),
    contrato({ id: 'k3', cliente: cliente('c3', 'Agrale S.A.'), valor_mensal: 1615 }),
    contrato({ id: 'k4', cliente: cliente('c4', 'Encerrado Ltda'), status: 'encerrado' }),
  ]
  const notas = [
    nota({}),
    nota({
      id: 'n2',
      numero: '4093',
      contrato_id: 'k2',
      cliente: cliente('c2', '3 SB COMÉRCIO'),
      valor_servico: 3719.81,
      pis_cofins_retidos: false,
      tp_ret_piscofins: 0,
    }),
    nota({
      id: 'n9',
      status: 'cancelada',
      contrato_id: 'k3',
      cliente: cliente('c3', 'Agrale S.A.'),
    }),
  ]

  it('uma linha por nota e por contrato ativo sem nota, de A a Z', () => {
    const linhas = linhasDoControle(
      contratos,
      notas,
      [{ contrato_id: 'k1', observacoes: 'Pedido: 123', aditivos: '' }],
      [{ contrato_id: 'k1', anotacao: 'ok', conferido: true }],
    )
    expect(linhas.map((l) => [l.cliente, l.nfe, l.pendente])).toEqual([
      ['3 SB COMÉRCIO', '4093', false],
      ['AÇÃO SOCIAL SANTA ISABEL', '4094', false],
      ['Agrale S.A.', '', true],
    ])
    expect(linhas[1]).toMatchObject({
      cnpj: '88.332.432/0001-40',
      impostos: '(4,65%)',
      boleto: 'Depósito',
      servicos: 'CI CR LR',
      vencimento: '1',
      bruto: 530,
      liquido: 505.35,
      observacoes: 'Pedido: 123',
      anotacao: 'ok',
      conferido: true,
    })
    expect(linhas[2]).toMatchObject({ bruto: 1615, liquido: null, servicos: 'CI CR' })
    expect(totaisDoControle(linhas)).toEqual({
      linhas: 3,
      emitidas: 2,
      pendentes: 1,
      conferidas: 1,
      bruto: 5864.81,
      liquido: 4225.16,
    })
  })

  it('do mesmo cliente, a nota vem antes do contrato ainda sem nota', () => {
    const linhas = linhasDoControle(
      [contrato({ id: 'k0' }), contrato({})],
      [nota({ id: 'n1', contrato_id: 'k1' })],
      [],
      [],
    )
    expect(linhas.map((l) => l.nfe)).toEqual(['4094', ''])
  })

  it('rascunho aparece como pendente', () => {
    const [l] = linhasDoControle(
      [contrato({})],
      [nota({ status: 'rascunho', numero: null })],
      [],
      [],
    )
    expect(l).toMatchObject({ nfe: 'Rascunho', pendente: true })
  })
  it('substituída pelo sistema aparece com o número e o aviso, fora dos totais', () => {
    const linhas = linhasDoControle(
      [contrato({})],
      [
        nota({
          id: 'velha',
          numero: '4436',
          status: 'cancelada',
          motivo_cancelamento: 'Substituída pela NF 4440: valor errado',
        }),
        nota({ id: 'nova', numero: '4440' }),
      ],
      [],
      [],
    )
    expect(linhas.map((l) => [l.nfe, l.substituidaPor ?? null, l.pendente])).toEqual([
      ['4436', '4440', false],
      ['4440', null, false],
    ])
    expect(textoObservacoes(linhas[0])).toBe('SUBSTITUÍDA PELA NF 4440')
    expect(totaisDoControle(linhas)).toMatchObject({ linhas: 1, emitidas: 1, bruto: 530 })
  })
})

describe('líquido previsto do contrato ainda sem nota', () => {
  const regra = {
    contrato_id: 'k1',
    desde: '2027-01-01',
    iss_retido: false,
    aliquota_iss: null,
    aliquota_csll: 1,
    aliquota_irrf: 0,
    aliquota_inss: 0,
  }
  const dezembro = nota({})

  it('janeiro/2027: a regra da planilha (4,65% vira 1% de CSLL)', () => {
    const [l] = linhasDoControle([contrato({})], [], [], [], {
      regras: [regra],
      anteriores: [dezembro],
      competencia: '2027-01-01',
    })
    expect(l.liquido).toBe(524.7)
    expect(l.impostos).toBe('(1%)')
    expect(l.previsto).toBe(true)
    expect(l.nfe).toBe('')
  })

  it('fevereiro: copia a nota de janeiro com o valor do contrato', () => {
    const janeiro = nota({
      tp_ret_piscofins: 8,
      valor_pis: 3.45,
      valor_cofins: 15.9,
      valor_csll: 5.3,
    })
    const [l] = linhasDoControle([contrato({ valor_mensal: 600 })], [], [], [], {
      regras: [regra],
      anteriores: [janeiro],
      competencia: '2027-02-01',
    })
    expect(l.liquido).toBe(594)
  })

  it('INSS, ISS e IR pela regra', () => {
    const [l] = linhasDoControle([contrato({ valor_mensal: 760 })], [], [], [], {
      regras: [{ ...regra, aliquota_inss: 11, iss_retido: true, aliquota_iss: 5 }],
      anteriores: [],
      competencia: '2027-01-01',
    })
    expect(l.liquido).toBe(630.8)
  })

  it('sem regra nem nota anterior: sem líquido', () => {
    const [l] = linhasDoControle([contrato({})], [], [], [], {
      regras: [],
      anteriores: [],
      competencia: '2027-01-01',
    })
    expect(l.liquido).toBeNull()
    expect(l.previsto).toBe(false)
  })

  it('Excel com as colunas da planilha e o total', () => {
    const linhas = linhasDoControle([contrato({})], [], [], [], {
      regras: [regra],
      anteriores: [],
      competencia: '2027-01-01',
    })
    const x = controleParaExcel('2027-01', linhas)
    expect(x.linhas[0].map((c) => (c as { valor: string }).valor)).toEqual([
      'N°',
      'CNPJ',
      'Cliente',
      'N° Boleto',
      'N° Nfe',
      'Serviços',
      'Vcto',
      'Valor Bruto',
      'Líquido Nfe',
      'MÊS REFERÊNCIA: JANEIRO/2027',
    ])
    expect(x.linhas[1][2]).toBe('AÇÃO SOCIAL SANTA ISABEL (1%)')
    expect(x.linhas[1][8]).toEqual({ tipo: 'reais', valor: 524.7 })
  })
})

describe('nome fantasia e ordem do controle', () => {
  const contratos = [
    contrato({ id: 'a', valor_mensal: 500, cliente: cliente('atrio', 'ATRIO HOTEIS S.A.') }),
    contrato({ id: 'b', valor_mensal: 900, cliente: cliente('atrio', 'ATRIO HOTEIS S.A.') }),
    contrato({
      id: 'c',
      valor_mensal: 300,
      dia_vencimento: 10,
      cliente: cliente('z', 'ZETA LTDA'),
    }),
  ]
  const anotacoes = [
    { contrato_id: 'a', observacoes: '', aditivos: '', nome_fantasia: 'IBIS Styles' },
    { contrato_id: 'b', observacoes: '', aditivos: '', nome_fantasia: 'IBIS Aeroporto' },
  ]
  const linhas = linhasDoControle(contratos, [], anotacoes, [])

  it('o nome da planilha vale para cada contrato do mesmo cliente', () => {
    expect(linhas.map((l) => l.nomeFantasia)).toEqual(['IBIS Styles', 'IBIS Aeroporto', null])
  })

  it('pelo nome fantasia, de A a Z; sem nome fantasia fica a razão social', () => {
    const o = organizarControle(linhas, 'fantasia', 'az')
    expect(o.map((l) => l.cliente)).toEqual(['IBIS Aeroporto', 'IBIS Styles', 'ZETA LTDA'])
    expect(o[0].nomeFantasia).toBe('ATRIO HOTEIS S.A.')
  })

  it('pela razão social, de Z a A, por vencimento e por valor', () => {
    expect(organizarControle(linhas, 'razao', 'za')[0].cliente).toBe('ZETA LTDA')
    expect(organizarControle(linhas, 'fantasia', 'vencimento').at(-1)!.cliente).toBe('ZETA LTDA')
    expect(organizarControle(linhas, 'fantasia', 'valor')[0].cliente).toBe('IBIS Aeroporto')
  })
})
