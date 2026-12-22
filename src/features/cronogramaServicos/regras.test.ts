import { describe, expect, it } from 'vitest'

import {
  capacidadesDe,
  contarItens,
  filtrarLinhas,
  proximaDaLinha,
  raizDoNome,
  semelhanca,
  situacaoDaLinha,
  type Linha,
} from './regras'

const grupo = (data: string | null, quantidade = 5) => ({ data, quantidade, pontos: [] })
const linha = (l: Partial<Linha>) =>
  ({
    nome: 'X',
    ativo: true,
    periodicidade_meses: 6,
    grupos: [grupo('2026-12-10')],
    ...l,
  }) as Linha

describe('próxima data', () => {
  it('feito em partes conta do grupo mais antigo', () => {
    expect(proximaDaLinha(linha({ grupos: [grupo('2026-12-15'), grupo('2026-12-10')] }))).toBe(
      '2027-06-10',
    )
  })
  it('com parte nunca feita não tem próxima data', () => {
    expect(proximaDaLinha(linha({ grupos: [grupo(null), grupo('2026-12-10')] }))).toBeNull()
  })
})

describe('situação', () => {
  const s = (data: string | null, ativo = true) =>
    situacaoDaLinha(linha({ grupos: [grupo(data)], ativo }), '2026-12-22')
  it('separa atrasado, próximo, em dia, sem data e encerrado', () => {
    expect(s('2026-06-21')).toBe('atrasado')
    expect(s('2026-06-22')).toBe('proximo')
    expect(s('2026-07-21')).toBe('proximo')
    expect(s('2026-07-22')).toBe('em_dia')
    expect(s(null)).toBe('sem_data')
    expect(s('2020-01-01', false)).toBe('encerrado')
  })
})

describe('textos', () => {
  it('lê os litros das caixas', () => {
    expect(capacidadesDe('02 - 2m³, 01 - 1m³ e 02 - 0,5m³')).toEqual([500, 500, 1000, 2000, 2000])
    expect(capacidadesDe('01 cel de 48m³ e 01 cel de 300m³')).toBeNull()
    expect(capacidadesDe('DESATIVADO')).toBeNull()
  })
  it('conta os itens no singular e no plural', () => {
    expect(contarItens('coifa', 1)).toBe('1 coifa')
    expect(contarItens('reservatorio', 5)).toBe('5 reservatórios')
  })
  it('junta as etapas do mesmo cliente', () => {
    expect(raizDoNome('Cond. Las Brisas (LR) - 2ª etapa')).toBe(raizDoNome('Cond. Las Brisas - CI'))
  })
  it('busca sem acento e em qualquer ordem', () => {
    const l = [linha({ nome: 'Asun Tramandaí' }), linha({ nome: 'Asun Torres' })]
    expect(filtrarLinhas(l, 'tramandai asun')).toHaveLength(1)
  })
  it('sugere pelo nome parecido', () => {
    expect(semelhanca('IBIS Canoas (LR) 1ª etapa', 'IBIS CANOAS')).toBe(1)
    expect(semelhanca('Marsala', 'IBIS CANOAS')).toBe(0)
  })
})
