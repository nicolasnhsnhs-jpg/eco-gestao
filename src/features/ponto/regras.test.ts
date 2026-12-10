import { describe, expect, it } from 'vitest'

import {
  avisoDeBatida,
  orientacaoDoRosto,
  calcularDia,
  hhmm,
  minutosDe,
  proximaBatida,
  totalizar,
  type CadastroPonto,
} from './regras'

const cad: CadastroPonto = {
  jornada: { '0': 0, '1': 528, '2': 528, '3': 528, '4': 528, '5': 528, '6': 0 },
  entrada: '08:00:00',
  saida_intervalo: '12:00',
  volta_intervalo: '13:00',
  saida: '17:48',
  intervalo_min: 60,
  limite_extra_min: 120,
  tolerancia_min: 10,
}

const b = (horas: string[], desconsiderar: number[] = []) =>
  horas.map((h, i) => ({
    minutos: minutosDe(h),
    original: true,
    desconsiderada: desconsiderar.includes(i),
    id: String(i),
  }))

describe('ponto', () => {
  it('dia normal de 8h48 sem extra', () => {
    // terça 01/12/2026
    const d = calcularDia('2026-12-01', b(['08:00', '12:00', '13:00', '17:48']), cad, false)
    expect(d.trabalhado).toBe(528)
    expect(d.extra50).toBe(0)
    expect(d.falta).toBe(0)
    expect(d.incompleto).toBe(false)
  })

  it('extra acima do limite fica marcada', () => {
    const d = calcularDia('2026-12-01', b(['07:00', '12:00', '13:00', '20:00']), cad, false)
    expect(d.trabalhado).toBe(720)
    expect(d.extra50).toBe(192)
    expect(d.acimaDoLimite).toBe(true)
  })

  it('tolerância de 10 minutos não conta', () => {
    const d = calcularDia('2026-12-01', b(['08:05', '12:00', '13:00', '17:50']), cad, false)
    expect(d.extra50).toBe(0)
    expect(d.falta).toBe(0)
    expect(d.atraso).toBe(0)
  })

  it('domingo e feriado são 100%', () => {
    const dom = calcularDia('2026-12-06', b(['08:00', '12:00']), cad, false)
    expect(dom.extra100).toBe(240)
    const fer = calcularDia('2026-12-25', b(['08:00', '12:00']), cad, true)
    expect(fer.extra100).toBe(240)
    expect(fer.previsto).toBe(0)
  })

  it('batida desconsiderada sai da conta e ímpar fica incompleto', () => {
    const d = calcularDia('2026-12-01', b(['08:00', '08:01', '12:00'], [1]), cad, false)
    expect(d.trabalhado).toBe(240)
    const inc = calcularDia('2026-12-01', b(['08:00', '12:00', '13:00']), cad, false)
    expect(inc.incompleto).toBe(true)
  })

  it('intervalo curto e falta de dia inteiro', () => {
    const d = calcularDia('2026-12-01', b(['08:00', '12:00', '12:30', '17:18']), cad, false)
    expect(d.intervaloCurto).toBe(true)
    const f = calcularDia('2026-12-02', [], cad, false)
    expect(f.falta).toBe(528)
    expect(totalizar([d, f]).falta).toBe(528)
  })

  it('aviso de bater e fora do horário', () => {
    // terça: entrada 08:00, aviso a partir de 07:55
    expect(avisoDeBatida(cad, '2026-12-01', minutosDe('07:50'), 0)).toBeNull()
    expect(avisoDeBatida(cad, '2026-12-01', minutosDe('07:56'), 0)?.nome).toBe('Entrada')
    expect(avisoDeBatida(cad, '2026-12-01', minutosDe('08:10'), 0)?.atrasado).toBe(true)
    expect(avisoDeBatida(cad, '2026-12-01', minutosDe('10:00'), 1)).toBeNull()
    expect(avisoDeBatida(cad, '2026-12-06', minutosDe('08:00'), 0)).toBeNull()
    const d = calcularDia('2026-12-01', b(['08:00', '12:00', '13:00', '19:00']), cad, false)
    expect(d.foraDoHorario).toBe(1)
  })

  it('formatos', () => {
    expect(hhmm(528)).toBe('08:48')
    expect(hhmm(-30)).toBe('-00:30')
    expect(proximaBatida(0)).toBe('Entrada')
    expect(proximaBatida(3)).toBe('Saída')
  })
})

describe('orientacaoDoRosto', () => {
  const centro = { x: 0.3, y: 0.25, largura: 0.4, altura: 0.4 }
  it('sem rosto pede para ficar de frente', () => {
    expect(orientacaoDoRosto(null, null).ok).toBe(false)
    expect(orientacaoDoRosto(null, null).texto).toMatch(/rosto/)
  })
  it('longe pede para chegar perto; perto demais pede para afastar', () => {
    expect(orientacaoDoRosto({ x: 0.4, y: 0.35, largura: 0.2, altura: 0.2 }, null).texto).toMatch(
      /perto/,
    )
    expect(orientacaoDoRosto({ x: 0.1, y: 0.05, largura: 0.8, altura: 0.8 }, null).texto).toMatch(
      /Afaste/,
    )
  })
  it('fora do meio pede para centralizar', () => {
    expect(orientacaoDoRosto({ ...centro, x: 0.02 }, null).texto).toMatch(/meio/)
  })
  it('na primeira vez ou mexendo pede para ficar parado', () => {
    expect(orientacaoDoRosto(centro, null).texto).toMatch(/parado/)
    expect(orientacaoDoRosto(centro, { ...centro, x: 0.36 }).texto).toMatch(/parado/)
  })
  it('parado e no lugar: pronto', () => {
    expect(orientacaoDoRosto(centro, { ...centro, x: 0.31 })).toEqual({
      texto: 'Pronto! Pode tocar no botão.',
      ok: true,
    })
  })
})
