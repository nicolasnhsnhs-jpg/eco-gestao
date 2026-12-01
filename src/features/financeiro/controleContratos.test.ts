import { describe, expect, it } from 'vitest'

import {
  boletoDaLinha,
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
})
