import { describe, expect, it } from 'vitest'

import {
  camposPedidoCompra,
  cobrancasDoTipo,
  esquemaProposta,
  itemNovo,
  ITEM_VAZIO,
  situacaoPedidoCompra,
  totalDosItens,
  type FormProposta,
} from './esquema'

describe('totalDosItens', () => {
  it('soma quantidade × valor sem erro de centavos', () => {
    expect(
      totalDosItens([
        { quantidade: '2', valor_unitario: '450,50' },
        { quantidade: '1', valor_unitario: '300,00' },
      ]),
    ).toBe(1201)
    expect(totalDosItens([{ quantidade: '3', valor_unitario: '0,10' }])).toBe(0.3)
  })

  it('aceita quantidade com vírgula', () => {
    expect(totalDosItens([{ quantidade: '1,5', valor_unitario: '100,00' }])).toBe(150)
  })

  it('soma as taxas adicionais uma vez, sem multiplicar pela quantidade', () => {
    expect(
      totalDosItens([
        {
          quantidade: '2',
          valor_unitario: '500,00',
          taxas_adicionais: [
            { descricao: 'Adicional para trabalho ao domingo', valor: '150,00' },
            { descricao: 'Adicional noturno', valor: '80,50' },
          ],
        },
      ]),
    ).toBe(1230.5)
  })
})

describe('esquemaProposta', () => {
  const base = {
    cliente_id: 'c1',
    cliente_nome: 'Cliente',
    endereco_id: '',
    tipo: 'avulsa',
    contrato_valor_anual: '',
    contrato_parcelas: '12',
    contrato_modelo: 'tradicional',
    vendedor_id: 'v1',
    data_envio: '2026-10-28',
    validade: '2026-11-12',
    contato_nome: '',
    contato_telefone: '',
    contato_email: '',
    observacao_destaque: '',
    introducao: '',
    prazo_pagamento_dias: '15',
    condicao_pagamento: '',
    cartao_parcelas: '',
    cartao_juros: false,
    pagamento_fixo: false,
    acrescimo_fora_horario: '480,00',
    texto_atendimento: '',
    custos_detalhados: true,
    pedido_compra_situacao: 'nao',
    pedido_compra: '',
    observacoes: '',
    itens: [{ ...ITEM_VAZIO, descricao: 'Limpeza de coifa', valor_unitario: '500,00' }],
  }

  it('pedido de compra: exige a resposta e, com pedido, o número ou "Aguardando"', () => {
    const ok = (d: Partial<FormProposta>) => esquemaProposta.safeParse({ ...base, ...d }).success
    expect(ok({ pedido_compra_situacao: '' })).toBe(false)
    expect(ok({ pedido_compra_situacao: 'sim', pedido_compra: ' ' })).toBe(false)
    expect(ok({ pedido_compra_situacao: 'sim', pedido_compra: 'PC 4512' })).toBe(true)
    expect(ok({ pedido_compra_situacao: 'aguardando' })).toBe(true)
    expect(camposPedidoCompra('sim', ' PC 4512 ')).toEqual({
      tem_pedido_compra: true,
      aguardando_pedido_compra: false,
      pedido_compra: 'PC 4512',
    })
    expect(camposPedidoCompra('aguardando', 'x')).toEqual({
      tem_pedido_compra: true,
      aguardando_pedido_compra: true,
      pedido_compra: null,
    })
    expect(situacaoPedidoCompra({ tem_pedido_compra: true, aguardando_pedido_compra: true })).toBe(
      'aguardando',
    )
    expect(situacaoPedidoCompra({ tem_pedido_compra: null, aguardando_pedido_compra: false })).toBe(
      '',
    )
  })

  it('aceita uma proposta completa', () => {
    expect(esquemaProposta.safeParse(base).success).toBe(true)
  })

  it('exige pelo menos um item e validade depois do envio', () => {
    expect(esquemaProposta.safeParse({ ...base, itens: [] }).success).toBe(false)
    expect(esquemaProposta.safeParse({ ...base, validade: '2026-10-01' }).success).toBe(false)
  })

  it('aceita prazo parcelado com barra e recusa fora de ordem', () => {
    expect(esquemaProposta.safeParse({ ...base, prazo_pagamento_dias: '21/42' }).success).toBe(true)
    expect(esquemaProposta.safeParse({ ...base, prazo_pagamento_dias: '42/21' }).success).toBe(
      false,
    )
  })

  it('recusa periodicidade fora de 1 a 60 meses', () => {
    const item = { ...base.itens[0], periodicidade_meses: '0' }
    expect(esquemaProposta.safeParse({ ...base, itens: [item] }).success).toBe(false)
  })
})

describe('contrato pago por mês', () => {
  it('serviço novo do contrato já vem "Por mês"', () => {
    expect(itemNovo('contrato').cobranca).toBe('mensal')
    expect(itemNovo('avulsa').cobranca).toBe('unica')
  })

  it('trocar avulso ↔ contrato muda o padrão e deixa "Por visita"', () => {
    const itens = [{ cobranca: 'unica' as const }, { cobranca: 'por_visita' as const }]
    const contrato = cobrancasDoTipo(itens, 'contrato')
    expect(contrato.map((i) => i.cobranca)).toEqual(['mensal', 'por_visita'])
    expect(cobrancasDoTipo(contrato, 'avulsa').map((i) => i.cobranca)).toEqual([
      'unica',
      'por_visita',
    ])
  })
})
