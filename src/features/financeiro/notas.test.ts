import { describe, expect, it } from 'vitest'

import { filtrarCodigos, formatarCodigoNfse } from './codigosNfse'

import {
  aceitaBoletoEmLote,
  calcularPisCofins,
  contaParaAntecipar,
  retencaoDaNotaDoAdn,
  mesDaVirada,
  naVirada,
  notaDoContrato,
  numeroDeOs,
  proximaNota,
  retencoes,
  somaRetencoes,
  totalRetido,
  valorPorAliquota,
  vencimentoDoContrato,
} from './notas'

describe('proximaNota', () => {
  it('avança o mês, o vencimento e a data na descrição', () => {
    expect(
      proximaNota({
        competencia: '2026-11-01',
        vencimento: '2026-12-10',
        descricao:
          'CONTROLE DE PRAGAS - MÊS REFERÊNCIA NOVEMBRO/2026 - BOLETO COM VENCIMENTO EM 10/12/2026',
      }),
    ).toEqual({
      competencia: '2026-12-01',
      vencimento: '2027-01-10',
      descricao:
        'CONTROLE DE PRAGAS - MÊS REFERÊNCIA DEZEMBRO/2026 - BOLETO COM VENCIMENTO EM 10/01/2027',
    })
  })

  it('usa o vencimento da mensalidade quando informado', () => {
    const r = proximaNota(
      {
        competencia: '2026-11-01',
        vencimento: '2026-11-30',
        descricao: 'BOLETO COM VENCIMENTO EM 30/11/2026',
      },
      '2026-12-31',
    )
    expect(r.vencimento).toBe('2026-12-31')
    expect(r.descricao).toBe('BOLETO COM VENCIMENTO EM 31/12/2026')
  })

  it('não mexe em outras datas nem sem vencimento', () => {
    const r = proximaNota({
      competencia: '2026-12-01',
      vencimento: null,
      descricao: 'IMPLANTADO EM 23/09/2026 - PAGAMENTO VIA PIX',
    })
    expect(r).toEqual({
      competencia: '2027-01-01',
      vencimento: null,
      descricao: 'IMPLANTADO EM 23/09/2026 - PAGAMENTO VIA PIX',
    })
  })
})

describe('totalRetido', () => {
  const base = {
    iss_retido: false,
    aliquota_iss: null,
    valor_servico: 1000,
    pis_cofins_retidos: false,
    tp_ret_piscofins: null,
    valor_pis: 6.5,
    valor_cofins: 30,
    valor_csll: 10,
    valor_irrf: null,
    valor_inss: null,
  }

  it('sem retenção, nada sai do valor', () => {
    expect(totalRetido(base)).toBe(0)
  })

  it('soma PIS, COFINS, CSLL, IRRF, INSS e o ISS retido', () => {
    expect(
      totalRetido({
        ...base,
        pis_cofins_retidos: true,
        valor_irrf: 15,
        valor_inss: 110,
        iss_retido: true,
        aliquota_iss: 5,
      }),
    ).toBe(221.5)
  })

  it('só entra o que o tipo de retenção diz retido (7 = COFINS e CSLL)', () => {
    expect(totalRetido({ ...base, pis_cofins_retidos: true, tp_ret_piscofins: 7 })).toBe(40)
  })

  it('IRRF 1% e PIS/COFINS/CSLL retidos sobre 2.280,00', () => {
    expect(
      totalRetido({
        ...base,
        valor_servico: 2280,
        pis_cofins_retidos: true,
        tp_ret_piscofins: 3,
        valor_pis: 14.82,
        valor_cofins: 68.4,
        valor_csll: 22.8,
        valor_irrf: 22.8,
      }),
    ).toBe(128.82)
  })

  it('discrimina cada tributo retido, e a soma bate com o total', () => {
    const nota = {
      ...base,
      valor_servico: 2280,
      pis_cofins_retidos: true,
      tp_ret_piscofins: 3,
      valor_pis: 14.82,
      valor_cofins: 68.4,
      valor_csll: 22.8,
      valor_irrf: 22.8,
      iss_retido: true,
      aliquota_iss: 5,
    }
    const r = retencoes(nota)
    expect(r).toEqual({ iss: 114, pis: 14.82, cofins: 68.4, csll: 22.8, irrf: 22.8, inss: 0 })
    expect(somaRetencoes(r)).toBe(totalRetido(nota))
    expect(somaRetencoes({ ...r, iss: 0 })).toBe(totalRetido({ ...nota, iss_retido: false }))
  })

  it('o que o tipo não retém fica zerado (7 = COFINS e CSLL, PIS não)', () => {
    expect(retencoes({ ...base, pis_cofins_retidos: true, tp_ret_piscofins: 7 })).toEqual({
      iss: 0,
      pis: 0,
      cofins: 30,
      csll: 10,
      irrf: 0,
      inss: 0,
    })
  })
})

describe('valorPorAliquota', () => {
  it('base × alíquota nos centavos', () => {
    expect(valorPorAliquota(2280, 1)).toBe(22.8)
    expect(valorPorAliquota(2280, 0.65)).toBe(14.82)
    expect(valorPorAliquota(2280, null)).toBeNull()
  })
})

describe('calcularPisCofins', () => {
  const base = { valor: 460, aliquotaPis: 0.65, aliquotaCofins: 3, cst: '', aliquotaCsll: 1 }
  it('calcula PIS, COFINS e CSLL retidos', () => {
    expect(calcularPisCofins({ ...base, tipoRetencao: 3 })).toEqual({
      pis: 2.99,
      cofins: 13.8,
      csll: 4.6,
    })
  })
  it('sem retenção não há CSLL, mas PIS e COFINS continuam destacados', () => {
    expect(calcularPisCofins({ ...base, tipoRetencao: 0 })).toEqual({
      pis: 2.99,
      cofins: 13.8,
      csll: null,
    })
  })
  it('CST sem incidência não tem PIS nem COFINS', () => {
    expect(calcularPisCofins({ ...base, cst: '08', tipoRetencao: 0 })).toEqual({
      pis: null,
      cofins: null,
      csll: null,
    })
  })
  it('arredonda nos centavos como a Sefin (398 × 0,65% = 2,59)', () => {
    expect(calcularPisCofins({ ...base, valor: 398, tipoRetencao: 3 })).toEqual({
      pis: 2.59,
      cofins: 11.94,
      csll: 3.98,
    })
  })
})

describe('vencimentoDoContrato', () => {
  it('dia do mês seguinte', () => {
    expect(vencimentoDoContrato('2026-11', { dia_vencimento: 6, vence_mes_seguinte: true })).toBe(
      '2026-12-06',
    )
  })
  it('dia 31 em mês curto vira o último dia', () => {
    expect(
      vencimentoDoContrato('2027-02-01', { dia_vencimento: 31, vence_mes_seguinte: false }),
    ).toBe('2027-02-28')
  })
  it('cobrança por dia útil: sem cálculo aqui', () => {
    expect(
      vencimentoDoContrato('2026-11', { dia_vencimento: null, vence_mes_seguinte: false }),
    ).toBeNull()
  })
})

describe('notaDoContrato', () => {
  it('boleto: põe o vencimento no fim da descrição', () => {
    expect(
      notaDoContrato(
        { descricao: 'CONTROLE DE PRAGAS ', valor_mensal: 460, forma_pagamento: 'boleto' },
        '2026-12-06',
      ),
    ).toEqual({
      valor: 460,
      descricao: 'CONTROLE DE PRAGAS - BOLETO COM VENCIMENTO EM 06/12/2026',
      forma_pagamento: 'boleto',
    })
  })
  it('pix: só a descrição do contrato', () => {
    expect(
      notaDoContrato({ descricao: 'X', valor_mensal: 100, forma_pagamento: 'pix' }, '2026-12-06')
        .descricao,
    ).toBe('X')
  })
})

describe('códigos da NFS-e', () => {
  const lista = [
    { codigo: '071301', busca: '071301 07.13.01 dedetizacao, desinfeccao' },
    { codigo: '071101', busca: '071101 07.11.01 limpeza e conservacao' },
  ]
  it('formata como no Anexo B', () => {
    expect(formatarCodigoNfse('tributacao', '071301')).toBe('07.13.01')
    expect(formatarCodigoNfse('nbs', '118032100')).toBe('1.1803.21.00')
  })
  it('acha pelo começo do código, com ou sem pontos', () => {
    expect(filtrarCodigos(lista, '07.13').map((c) => c.codigo)).toEqual(['071301'])
    expect(filtrarCodigos(lista, '0711').map((c) => c.codigo)).toEqual(['071101'])
  })
  it('acha pelas palavras, sem acento', () => {
    expect(filtrarCodigos(lista, 'Dedetização').map((c) => c.codigo)).toEqual(['071301'])
    expect(filtrarCodigos(lista, '')).toHaveLength(2)
  })
})

describe('retencaoDaNotaDoAdn', () => {
  const nota = { valor_pis: 6.5, valor_cofins: 30 }
  it('leiaute novo: a CSLL é o vRetCSLL menos PIS e COFINS retidos', () => {
    expect(retencaoDaNotaDoAdn({ ...nota, tp_ret_piscofins: 3, valor_ret_csll: 46.5 })).toEqual({
      tipo: 3,
      csll: 10,
    })
  })
  it('leiaute novo sem CSLL retida: zero', () => {
    expect(retencaoDaNotaDoAdn({ ...nota, tp_ret_piscofins: 4, valor_ret_csll: 36.5 })).toEqual({
      tipo: 4,
      csll: 0,
    })
  })
  it('leiaute antigo: vRetCSLL é só a CSLL e o tipo passa a reter os três', () => {
    expect(retencaoDaNotaDoAdn({ ...nota, tp_ret_piscofins: 1, valor_ret_csll: 10 })).toEqual({
      tipo: 3,
      csll: 10,
    })
    expect(retencaoDaNotaDoAdn({ ...nota, tp_ret_piscofins: 1, valor_ret_csll: null })).toEqual({
      tipo: 1,
      csll: 0,
    })
  })
  it('sem tipo: nada retido', () => {
    expect(retencaoDaNotaDoAdn({ ...nota, tp_ret_piscofins: null, valor_ret_csll: null })).toEqual({
      tipo: 0,
      csll: 0,
    })
  })
})

describe('aceitaBoletoEmLote', () => {
  const nota = { status: 'emitida', arquivo_boleto_id: null, boleto_cobranca_id: null }
  it('aceita a nota emitida sem boleto', () => {
    expect(aceitaBoletoEmLote(nota)).toBe(true)
  })
  it('recusa rascunho, cancelada e nota que já tem boleto', () => {
    expect(aceitaBoletoEmLote({ ...nota, status: 'rascunho' })).toBe(false)
    expect(aceitaBoletoEmLote({ ...nota, status: 'cancelada' })).toBe(false)
    expect(aceitaBoletoEmLote({ ...nota, arquivo_boleto_id: 'pdf' })).toBe(false)
    expect(aceitaBoletoEmLote({ ...nota, boleto_cobranca_id: '211001292' })).toBe(false)
  })
})

describe('contaParaAntecipar', () => {
  const conta = { id: 'l1', status: 'pendente', valor: 150 }
  const nota = { status: 'emitida', lancamento: conta }
  it('devolve a conta a receber em aberto da nota emitida', () => {
    expect(contaParaAntecipar(nota)).toBe(conta)
    expect(contaParaAntecipar({ ...nota, lancamento: { ...conta, status: 'agendado' } })).toEqual({
      ...conta,
      status: 'agendado',
    })
  })
  it('avulsa sem conta ligada entra com o valor da nota', () => {
    expect(
      contaParaAntecipar({ ...nota, tipo: 'avulsa', valor_servico: '980.00', lancamento: null }),
    ).toEqual({ id: null, valor: '980.00' })
    expect(
      contaParaAntecipar({
        status: 'rascunho',
        tipo: 'avulsa',
        valor_servico: 980,
        lancamento: null,
      }),
    ).toBeNull()
  })
  it('com retenções, antecipa o líquido (o valor do boleto)', () => {
    const comRetencao = {
      ...nota,
      valor_servico: 150,
      iss_retido: true,
      aliquota_iss: 2,
      pis_cofins_retidos: false,
      tp_ret_piscofins: null,
      valor_pis: null,
      valor_cofins: null,
      valor_csll: null,
      valor_irrf: 2.25,
      valor_inss: null,
    }
    expect(contaParaAntecipar(comRetencao)).toEqual({ id: 'l1', valor: 144.75 })
    expect(contaParaAntecipar({ ...comRetencao, tipo: 'avulsa', lancamento: null })).toEqual({
      id: null,
      valor: 144.75,
    })
  })
  it('recusa nota sem conta, cancelada, rascunho ou já recebida', () => {
    expect(contaParaAntecipar({ ...nota, lancamento: null })).toBeNull()
    expect(
      contaParaAntecipar({ ...nota, tipo: 'contrato', valor_servico: 980, lancamento: null }),
    ).toBeNull()
    expect(contaParaAntecipar({ ...nota, status: 'cancelada' })).toBeNull()
    expect(contaParaAntecipar({ ...nota, status: 'rascunho' })).toBeNull()
    expect(
      contaParaAntecipar({ ...nota, lancamento: { ...conta, status: 'realizado' } }),
    ).toBeNull()
    expect(
      contaParaAntecipar({ ...nota, lancamento: { ...conta, status: 'cancelado' } }),
    ).toBeNull()
  })
})

describe('numeroDeOs', () => {
  it('reconhece a busca por O.S', () => {
    for (const b of ['OS-2026-0777', 'os 2026-777', '2026-0777'])
      expect(numeroDeOs(b)).toBe('-2026-0777')
    for (const b of ['O.S 777', 'os nº 0777', '0777']) expect(numeroDeOs(b)).toBe('-0777')
  })
  it('número solto é o da nota', () => {
    expect(numeroDeOs('4838')).toBeNull()
    expect(numeroDeOs('Ibis')).toBeNull()
  })
})

describe('rascunhos do dia 1', () => {
  const contrato = (competencia: string) => ({ tipo: 'contrato', competencia })
  const avulsa = (competencia: string) => ({ tipo: 'avulsa', competencia })

  it('separa os de contrato do mês seguinte dos outros', () => {
    const lista = [contrato('2027-01-01'), contrato('2026-12-01'), avulsa('2026-12-01')]
    const virada = mesDaVirada(lista, '2026-12-29')
    expect(virada).toBe('2027-01-01')
    expect(lista.map((n) => naVirada(n, virada!))).toEqual([true, false, false])
  })

  it('continua separado depois da virada do mês, até emitir', () => {
    expect(mesDaVirada([contrato('2027-01-01'), avulsa('2027-01-01')], '2027-01-04')).toBe(
      '2027-01-01',
    )
  })

  it('sem rascunho de contrato do mês, não há aba', () => {
    expect(mesDaVirada([avulsa('2026-12-01'), contrato('2026-11-01')], '2026-12-29')).toBeNull()
  })
})
