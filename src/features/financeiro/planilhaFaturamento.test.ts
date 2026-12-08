import { describe, expect, it } from 'vitest'

import {
  cidadeDaNota,
  cobrancaDaNota,
  linhaDaPlanilha,
  ordenarPlanilha,
  planilhaParaExcel,
  siglasDoServico,
  textoSituacao,
  totaisDaPlanilha,
  type NotaParaPlanilha,
} from './planilhaFaturamento'

describe('siglasDoServico', () => {
  it.each([
    [
      'CONTRATO DE PRESTAÇÃO DE SERVIÇO DE CONTROLE DE PRAGAS URBANAS - BOLETO COM VENCIMENTO EM 01/12/2026',
      'CI CR',
    ],
    [
      'CONTRATO DE PRESTAÇÃO DE SERVIÇO DE CONTROLE DE PRAGAS URBANAS E LIMPEZA DE RESERVATÓRIOS DE ÁGUA - ',
      'CI CR LR',
    ],
    [
      'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONTROLE DE PRAGAS URBANAS E POTABILIDADE DE ÁGUA',
      'CI CR LR',
    ],
    [
      'CONTRATO DE PRESTAÇÃO DE SERVIÇO DE CONTROLE DE PRAGAS URBANAS, HIGIENIZAÇÃO DE RESERVATÓRIOS, ANÁLISE DE ÁGUA, HIGIENIZAÇÃO DE BEBEDOUROS, LIMPEZA DE COIFA INDUSTRIAL E SUCÇÃO DE RESÍDUOS',
      'CI CR LR LC SÇ LB ANA',
    ],
    ['CONTRATO DE PRESTAÇÃO DE SERVIÇO DE LIMPEZA DE RESERVATÓRIO DE ÁGUA', 'LR'],
    ['CONTRATO DE PRESTAÇÃO DE SERVIÇO DE CONTROLE DE ROEDORES', 'CR'],
    [
      'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONTROLE DE PRAGAS E LIMPEZA DE CAIXAS D`ÁGUA',
      'CI CR LR',
    ],
    ['LIMPEZA E HIGIENIZAÇÃO DE COIFA DE COZINHA INDUSTRIAL', 'LC'],
    ['MONITORAMENTO DE ARMADILHA LUMINOSA', 'AL'],
    ['HIGIENIZAÇÃO DE AR-CONDICIONADO', 'AR'],
    ['SERVIÇO DE LIMPEZA SUCÇÃO E HIDROJATEAMENTO DE RESÍDUOS', 'SÇ HJ'],
    ['VENDA DE LÂMPADA PARA ARMADILHA', 'LÂMPADA'],
    ['TAXA DE DESLOCAMENTO', 'TAXA'],
  ])('%s → %s', (descricao, esperado) => {
    expect(siglasDoServico(descricao)).toBe(esperado)
  })

  it('sem sigla conhecida usa o começo do texto', () => {
    expect(siglasDoServico('PRESTAÇÃO DE SERVIÇO DE JARDINAGEM - BOLETO')).toBe('JARDINAGEM')
  })
})

describe('cidadeDaNota', () => {
  const enderecos = [
    {
      id: 'a',
      cliente_id: 'c',
      cidade: 'Canoas',
      codigo_ibge: '4304606',
      principal: true,
      ativo: true,
    },
    {
      id: 'b',
      cliente_id: 'c',
      cidade: 'Novo Hamburgo',
      codigo_ibge: '4313409',
      principal: false,
      ativo: true,
    },
  ]
  it('o endereço do município da prestação', () => {
    expect(
      cidadeDaNota({ municipio_prestacao: '4313409', endereco_contrato_id: 'a' }, enderecos),
    ).toBe('NOVO HAMBURGO')
  })
  it('senão o do contrato, senão o principal', () => {
    expect(cidadeDaNota({ municipio_prestacao: null, endereco_contrato_id: 'b' }, enderecos)).toBe(
      'NOVO HAMBURGO',
    )
    expect(cidadeDaNota({ municipio_prestacao: null, endereco_contrato_id: null }, enderecos)).toBe(
      'CANOAS',
    )
    expect(cidadeDaNota({ municipio_prestacao: null, endereco_contrato_id: null }, [])).toBe('')
  })
})

describe('cobrancaDaNota', () => {
  const base = { boleto_banco: null, banco_conta: null, antecipada_em: null }
  it('boleto: banco do boleto ou da conta', () => {
    expect(cobrancaDaNota({ ...base, forma_pagamento: 'boleto', boleto_banco: 'asaas' })).toBe(
      'Asaas',
    )
    expect(cobrancaDaNota({ ...base, forma_pagamento: 'boleto', banco_conta: 'Sicredi' })).toBe(
      'Sicredi',
    )
  })
  it('depósito na conta e antecipação', () => {
    expect(
      cobrancaDaNota({ ...base, forma_pagamento: 'transferencia', banco_conta: 'Sicredi' }),
    ).toBe('Dep.Sicredi')
    expect(cobrancaDaNota({ ...base, forma_pagamento: 'boleto', antecipada_em: 'Finance' })).toBe(
      'Finance',
    )
  })
})

function nota(p: Partial<NotaParaPlanilha>): NotaParaPlanilha {
  return {
    id: 'n',
    numero: '4094',
    data_emissao: '2026-11-01',
    tipo: 'contrato',
    descricao: 'CONTROLE DE PRAGAS URBANAS',
    valor_servico: 530,
    vencimento: '2026-12-01',
    municipio_prestacao: null,
    forma_pagamento: 'boleto',
    boleto_banco: null,
    iss_retido: false,
    aliquota_iss: null,
    pis_cofins_retidos: true,
    tp_ret_piscofins: 3,
    valor_pis: 3.45,
    valor_cofins: 15.9,
    valor_csll: 5.3,
    valor_irrf: null,
    valor_inss: null,
    cliente: { id: 'c', nome: 'AÇÃO SOCIAL SANTA ISABEL', nome_fantasia: 'Lar de Idosos' },
    contrato: null,
    lancamento: {
      status: 'realizado',
      vencimento: '2026-12-01',
      data_pagamento: '2026-11-03',
      conta: { nome: 'Sicredi', banco: 'Sicredi' },
      antecipacao: null,
    },
    ...p,
  }
}

describe('linhaDaPlanilha', () => {
  it('retenções, líquido e pagamento como na planilha', () => {
    const l = linhaDaPlanilha(nota({}), [], '2026-12-01')
    expect(l).toMatchObject({
      numero: '4094',
      servico: 'CI CR',
      bruto: 530,
      pcc: 24.65,
      pPcc: 4.65,
      liquido: 505.35,
      tipo: 'Contrato',
      cobranca: 'Sicredi',
      pagamento: '2026-11-03',
      situacao: 'Pago',
      nomeFantasia: 'Lar de Idosos',
    })
  })

  it('ISS retido e nota vencida sem pagamento', () => {
    const l = linhaDaPlanilha(
      nota({
        tipo: 'avulsa',
        valor_servico: 2480,
        iss_retido: true,
        aliquota_iss: 4,
        pis_cofins_retidos: false,
        tp_ret_piscofins: 0,
        lancamento: {
          status: 'pendente',
          vencimento: '2026-11-24',
          data_pagamento: null,
          conta: null,
          antecipacao: null,
        },
      }),
      [],
      '2026-12-01',
    )
    expect(l).toMatchObject({
      iss: 99.2,
      pIss: 4,
      pcc: 0,
      liquido: 2380.8,
      tipo: 'Avulso',
      situacao: 'Vencida',
      pagamento: null,
    })
  })
})

describe('ordem e totais', () => {
  it('ordena pela numeração (como número) e soma o quadro', () => {
    const linhas = ordenarPlanilha([
      linhaDaPlanilha(nota({ id: 'b', numero: '100' }), [], '2026-11-15'),
      linhaDaPlanilha(
        nota({
          id: 'a',
          numero: '99',
          tipo: 'avulsa',
          lancamento: null,
          vencimento: '2026-12-10',
        }),
        [],
        '2026-11-15',
      ),
    ])
    expect(linhas.map((l) => l.numero)).toEqual(['99', '100'])
    const t = totaisDaPlanilha(linhas)
    expect(t).toMatchObject({
      notas: 2,
      bruto: 1060,
      contrato: 530,
      avulso: 530,
      recebido: 505.35,
      emAberto: 505.35,
      impostos: 49.3,
      qtdVencido: 0,
    })
  })
})

describe('nota substituída pelo sistema', () => {
  it('aparece marcada "Substituída pela NF", mas fora dos totais', () => {
    const linhas = ordenarPlanilha([
      linhaDaPlanilha(
        nota({
          id: 'velha',
          numero: '4436',
          status: 'cancelada',
          motivo_cancelamento: 'Substituída pela NF 4440: valor errado na descrição',
        }),
        [],
        '2026-11-15',
      ),
      linhaDaPlanilha(nota({ id: 'nova', numero: '4440', status: 'emitida' }), [], '2026-11-15'),
    ])
    expect(linhas.map((l) => [l.numero, textoSituacao(l)])).toEqual([
      ['4436', 'Substituída pela NF 4440'],
      ['4440', 'Pago'],
    ])
    expect(linhas[0]).toMatchObject({ situacao: 'Substituída', pagamento: null, bruto: 530 })
    expect(totaisDaPlanilha(linhas)).toMatchObject({ notas: 1, bruto: 530, recebido: 505.35 })
    const excel = planilhaParaExcel(linhas, 'NOVEMBRO 2026')
    expect(excel.linhas[2].at(-1)).toBe('Substituída pela NF 4440')
  })

  it('cancelada comum não é substituída', () => {
    const l = linhaDaPlanilha(
      nota({ status: 'cancelada', motivo_cancelamento: 'Cliente desistiu' }),
      [],
      '2026-11-15',
    )
    expect(l.substituidaPor).toBeNull()
  })
})
