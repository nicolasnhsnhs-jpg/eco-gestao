import { describe, expect, it } from 'vitest'

import { celulasDaLinha, linhaCabecalho, MODELO_TABELA, separarTabelas } from './tabelaTexto'

describe('tabela no texto', () => {
  it('separa texto comum e tabela', () => {
    const blocos = separarTabelas(
      [
        'Substituição de filtros:',
        '| **Nº** | **Local** |',
        '| 1 | Administrativo |',
        '',
        'Obs.: fim.',
      ].join('\n'),
    )
    expect(blocos).toEqual([
      { tipo: 'texto', texto: 'Substituição de filtros:' },
      {
        tipo: 'tabela',
        linhas: [
          ['**Nº**', '**Local**'],
          ['1', 'Administrativo'],
        ],
      },
      { tipo: 'texto', texto: '\nObs.: fim.' },
    ])
  })

  it('lê células vazias e sem barra no fim', () => {
    expect(celulasDaLinha('| 1 |  | x')).toEqual(['1', '', 'x'])
  })

  it('texto sem tabela fica igual', () => {
    expect(separarTabelas('- item\nOutro')).toEqual([{ tipo: 'texto', texto: '- item\nOutro' }])
  })

  it('cabeçalho é a linha toda em negrito', () => {
    const blocos = separarTabelas(MODELO_TABELA)
    expect(blocos).toHaveLength(1)
    const tab = blocos[0]
    if (tab.tipo !== 'tabela') throw new Error('esperava tabela')
    expect(linhaCabecalho(tab.linhas[0])).toBe(true)
    expect(linhaCabecalho(tab.linhas[1])).toBe(false)
  })
})
