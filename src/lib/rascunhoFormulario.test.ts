import { describe, expect, it } from 'vitest'

import {
  apagarRascunho,
  gravarRascunho,
  igualAoInicio,
  lerRascunho,
  VALIDADE_RASCUNHO,
} from './rascunhoFormulario'

function armazemFalso() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  }
}

describe('cadastro em andamento', () => {
  it('guarda, lê e apaga', () => {
    const a = armazemFalso()
    gravarRascunho('cliente-novo:u1', { em: 1000, formularios: { cliente: { nome: 'X' } } }, a)
    expect(lerRascunho('cliente-novo:u1', 2000, a)?.formularios).toEqual({ cliente: { nome: 'X' } })
    expect(lerRascunho('cliente-novo:u2', 2000, a)).toBeNull()
    apagarRascunho('cliente-novo:u1', a)
    expect(lerRascunho('cliente-novo:u1', 2000, a)).toBeNull()
  })

  it('o esquecido há mais de 7 dias some', () => {
    const a = armazemFalso()
    gravarRascunho('k', { em: 0, formularios: {} }, a)
    expect(lerRascunho('k', VALIDADE_RASCUNHO + 1, a)).toBeNull()
    expect(a.m.size).toBe(0)
  })

  it('texto estragado não quebra a tela', () => {
    const a = armazemFalso()
    a.setItem('cadastro-em-andamento:k', '{nada')
    expect(lerRascunho('k', 0, a)).toBeNull()
  })

  it('nada digitado = igual ao começo', () => {
    expect(igualAoInicio({ a: { nome: '' } }, { a: { nome: '' } })).toBe(true)
    expect(igualAoInicio({ a: { nome: 'Y' } }, { a: { nome: '' } })).toBe(false)
  })
})
