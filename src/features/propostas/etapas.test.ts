import { describe, expect, it } from 'vitest'

import { etapasDaProposta, problemaNasEtapas, textoEtapa } from './etapas'

describe('etapasDaProposta', () => {
  it('sem dia marcado não tem etapa', () => {
    expect(etapasDaProposta({ execucao_data: null, execucao_hora: null, etapas: [] })).toEqual([])
  })

  it('a 1ª etapa é a execução da proposta e as demais vêm na ordem', () => {
    expect(
      etapasDaProposta({
        execucao_data: '2026-12-10',
        execucao_hora: '08:00:00',
        etapas: [
          { etapa: 3, data: '2026-12-12', hora: null },
          { etapa: 2, data: '2026-12-11', hora: '07:30:00' },
        ],
      }),
    ).toEqual([
      { etapa: 1, data: '2026-12-10', hora: '08:00:00' },
      { etapa: 2, data: '2026-12-11', hora: '07:30:00' },
      { etapa: 3, data: '2026-12-12', hora: null },
    ])
  })
})

describe('textoEtapa', () => {
  it('só aparece com mais de uma etapa', () => {
    expect(textoEtapa(2, 3)).toBe('Etapa 2 de 3')
    expect(textoEtapa(null, null)).toBe('')
    expect(textoEtapa(1, 1)).toBe('')
  })
})

describe('problemaNasEtapas', () => {
  it('pede o dia de cada etapa', () => {
    expect(problemaNasEtapas([{ data: '2026-12-10' }, { data: '' }])).toBe(
      'Informe o dia da etapa 2.',
    )
  })

  it('não deixa uma etapa antes da anterior', () => {
    expect(problemaNasEtapas([{ data: '2026-12-10' }, { data: '2026-12-09' }])).toBe(
      'A etapa 2 está antes da etapa 1.',
    )
  })

  it('mesmo dia ou depois está certo', () => {
    expect(
      problemaNasEtapas([{ data: '2026-12-10' }, { data: '2026-12-10' }, { data: '2026-12-11' }]),
    ).toBeNull()
  })
})
