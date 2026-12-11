import { describe, expect, it } from 'vitest'

import { foraDaMargem, formatarQtd, lerQtd, precisaComprar } from './regras'

describe('lerQtd', () => {
  it('entende vírgula e ponto como o brasileiro digita', () => {
    expect(lerQtd('200')).toBe(200)
    expect(lerQtd('1.500,5')).toBe(1500.5)
    expect(lerQtd('0,25')).toBe(0.25)
    expect(lerQtd('12.5')).toBe(12.5)
    expect(lerQtd('1.000')).toBe(1000)
    expect(lerQtd('10.000')).toBe(10000)
  })
  it('vazio ou inválido vira nulo', () => {
    expect(lerQtd('')).toBeNull()
    expect(lerQtd('abc')).toBeNull()
    expect(lerQtd('-3')).toBeNull()
  })
})

describe('formatarQtd', () => {
  it('mostra a unidade de controle', () => {
    expect(formatarQtd(5000, 'ml')).toBe('5.000 mL')
    expect(formatarQtd(20.5, 'g')).toBe('20,5 g')
    expect(formatarQtd(null, 'un')).toBe('—')
  })
})

describe('foraDaMargem', () => {
  it('retirou 200, devolveu 50: gastou 150 e lançou 140 está dentro de 10%', () => {
    expect(foraDaMargem(150, 140, 10)).toBe(false)
  })
  it('lançou bem menos que gastou é alerta', () => {
    expect(foraDaMargem(150, 80, 10)).toBe(true)
  })
  it('lançou mais do que gastou também é alerta', () => {
    expect(foraDaMargem(100, 130, 10)).toBe(true)
  })
  it('sem devolução ainda não compara', () => {
    expect(foraDaMargem(null, 0, 10)).toBe(false)
  })
  it('gastou zero e lançou alguma coisa é alerta', () => {
    expect(foraDaMargem(0, 20, 10)).toBe(true)
    expect(foraDaMargem(0, 0, 10)).toBe(false)
  })
})

describe('precisaComprar', () => {
  it('só avisa com mínimo cadastrado', () => {
    expect(precisaComprar(100, null)).toBe(false)
    expect(precisaComprar(100, 500)).toBe(true)
    expect(precisaComprar(500, 500)).toBe(false)
  })
})
