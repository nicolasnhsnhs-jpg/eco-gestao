import { describe, expect, it } from 'vitest'

import { lerCoordenadas } from './enderecoLocal'

describe('lerCoordenadas', () => {
  it('o que o Google Maps copia com o botão direito', () => {
    expect(lerCoordenadas('-29.684215, -51.130512')).toEqual({
      latitude: -29.684215,
      longitude: -51.130512,
    })
  })

  it('link do Google Maps', () => {
    expect(
      lerCoordenadas('https://www.google.com/maps/place/X/@-29.6842,-51.1305,17z/data=abc'),
    ).toEqual({ latitude: -29.6842, longitude: -51.1305 })
    expect(lerCoordenadas('https://www.google.com/maps?q=-29.68,-51.13')).toEqual({
      latitude: -29.68,
      longitude: -51.13,
    })
  })

  it('vírgula como decimal separada por ponto e vírgula', () => {
    expect(lerCoordenadas('-29,68; -51,13')).toEqual({ latitude: -29.68, longitude: -51.13 })
  })

  it('texto que não é coordenada', () => {
    expect(lerCoordenadas('Rua das Flores, 100')).toBeNull()
    expect(lerCoordenadas('-29.68')).toBeNull()
  })
})
