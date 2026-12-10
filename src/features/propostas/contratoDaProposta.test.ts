import { describe, expect, it } from 'vitest'

import { dadosDoContrato, tipoContratual } from './contratoDaProposta'

const item = (descricao: string, valor: number, cobranca: string) => ({
  modelo: null,
  titulo: null,
  escopo: null,
  metodologia: null,
  recursos: null,
  descricao,
  quantidade: 1,
  valor_unitario: valor,
  periodicidade_meses: null,
  frequencia: null,
  cobranca,
})

describe('tipoContratual', () => {
  it('proposta de contrato, aditivo, contrato mensal e avulsa', () => {
    expect(tipoContratual({ tipo: 'contrato', condicao_pagamento: 'boleto' })).toBe('contrato')
    expect(tipoContratual({ tipo: 'avulsa', condicao_pagamento: 'aditivo no contrato' })).toBe(
      'aditivo',
    )
    expect(tipoContratual({ tipo: 'avulsa', condicao_pagamento: 'contrato mensal' })).toBe(
      'aditivo',
    )
    expect(tipoContratual({ tipo: 'avulsa', condicao_pagamento: 'boleto bancário' })).toBeNull()
  })
})

describe('dadosDoContrato', () => {
  it('contrato: valor da parcela e nº de parcelas', () => {
    const d = dadosDoContrato({
      tipo: 'contrato',
      condicao_pagamento: 'boleto bancário',
      contrato_valor_anual: 6000,
      contrato_parcelas: 12,
      itens: [
        item('Controle de pragas', 300, 'mensal'),
        item('Limpeza de reservatórios', 600, 'unica'),
      ],
    })
    expect(d).toEqual({
      tipo: 'contrato',
      valorMensal: 500,
      meses: 12,
      descricao: 'Controle de pragas + Limpeza de reservatórios',
    })
  })

  it('aditivo: só os serviços cobrados por mês', () => {
    const d = dadosDoContrato({
      tipo: 'avulsa',
      condicao_pagamento: 'aditivo no contrato',
      itens: [item('Bebedouros', 120.5, 'mensal'), item('Desentupimento', 900, 'unica')],
    })
    expect(d).toEqual({ tipo: 'aditivo', valorMensal: 120.5, meses: null, descricao: 'Bebedouros' })
  })

  it('descrição não passa de 200 caracteres', () => {
    const longo = 'x'.repeat(150)
    const d = dadosDoContrato({
      tipo: 'contrato',
      condicao_pagamento: null,
      itens: [item(longo, 10, 'mensal'), item(longo, 10, 'mensal')],
    })
    expect(d?.descricao).toBe(longo)
  })

  it('serviço avulso comum não vira contrato', () => {
    expect(
      dadosDoContrato({
        tipo: 'avulsa',
        condicao_pagamento: 'PIX',
        itens: [item('A', 1, 'unica')],
      }),
    ).toBeNull()
  })
})
