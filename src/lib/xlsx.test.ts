import { describe, expect, it } from 'vitest'

import { letraDaColuna, serialExcel } from './xlsx'

describe('xlsx', () => {
  it('letras das colunas', () => {
    expect([0, 19, 25, 26, 27].map(letraDaColuna)).toEqual(['A', 'T', 'Z', 'AA', 'AB'])
  })
  it('data no número de série do Excel', () => {
    expect(serialExcel('2026-11-01')).toBe(46327)
    expect(serialExcel('1900-03-01')).toBe(61)
  })
})
