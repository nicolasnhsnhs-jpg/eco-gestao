import { describe, expect, it } from 'vitest'

import {
  diasUteis,
  projetarMes,
  resumirNaoFaturadas,
  valorProvavel,
  type OsNaoFaturada,
} from './projecaoFaturamento'

describe('diasUteis', () => {
  it('conta de segunda a sexta', () => {
    // Dezembro/2026: dia 1 é terça; 23 dias úteis.
    expect(diasUteis('2026-12-01', '2026-12-31')).toBe(23)
    expect(diasUteis('2026-12-01', '2026-12-09')).toBe(7)
    expect(diasUteis('2026-12-05', '2026-12-06')).toBe(0)
  })
})

describe('projetarMes', () => {
  it('estica só as avulsas pelo ritmo; o contrato soma como está', () => {
    const p = projetarMes({
      inicio: '2026-12-01',
      fim: '2026-12-31',
      hoje: '2026-12-09',
      avulsasEmitidas: 7000,
      contratoEmitido: 50000,
      contratoAEmitir: 2000,
    })
    expect(p.diasPassados).toBe(7)
    expect(p.diasDoMes).toBe(23)
    expect(p.avulsasProjetadas).toBe(23000)
    expect(p.contrato).toBe(52000)
    expect(p.total).toBe(75000)
  })

  it('mês que já acabou: sem esticar', () => {
    const p = projetarMes({
      inicio: '2026-11-01',
      fim: '2026-11-30',
      hoje: '2026-12-09',
      avulsasEmitidas: 1000,
      contratoEmitido: 0,
      contratoAEmitir: 0,
    })
    expect(p.avulsasProjetadas).toBe(1000)
  })
})

const base: OsNaoFaturada = {
  id: '1',
  numero: 'OS-1',
  data_agendada: '2026-12-10',
  status: 'agendada',
  etapas_total: null,
  tipo_servico_id: 'caixa',
  proposta: {
    id: 'p',
    valor_total: 1000,
    itens: [
      {
        id: 'a',
        ordem: 1,
        descricao: 'Caixa',
        quantidade: 2,
        valor_unitario: 300,
        tipo_servico_id: 'caixa',
      },
      {
        id: 'b',
        ordem: 2,
        descricao: 'Dedetização',
        quantidade: 1,
        valor_unitario: 400,
        tipo_servico_id: 'dede',
      },
    ],
  },
  adicional: null,
}

describe('valorProvavel', () => {
  it('itens do serviço da O.S, divididos pelas etapas, mais o adicional', () => {
    expect(valorProvavel(base)).toBe(600)
    expect(valorProvavel({ ...base, etapas_total: 3, adicional: 50 })).toBe(250)
    expect(valorProvavel({ ...base, proposta: null })).toBeNull()
    expect(valorProvavel({ ...base, proposta: null, adicional: 80 })).toBe(80)
  })
})

describe('resumirNaoFaturadas', () => {
  it('separa realizadas, a realizar e sem valor', () => {
    const r = resumirNaoFaturadas([
      { ...base, status: 'concluida' },
      { ...base, id: '2', status: 'conferida' },
      { ...base, id: '3' },
      { ...base, id: '4', proposta: null },
    ])
    expect(r.realizadas).toEqual({ quantidade: 2, valor: 1200 })
    expect(r.aRealizar).toEqual({ quantidade: 2, valor: 600 })
    expect(r.semValor).toBe(1)
    expect(r.total).toBe(1800)
  })
})
