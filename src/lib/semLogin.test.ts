import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))

import { ehSemLogin } from './semLogin'

describe('ehSemLogin', () => {
  it('consulta que chegou ao banco sem o login', () => {
    expect(ehSemLogin({ code: '42501', message: 'permission denied for table servicos' })).toBe(
      true,
    )
  })

  it('bloqueio da RLS não é falta de login', () => {
    expect(
      ehSemLogin({
        code: '42501',
        message: 'new row violates row-level security policy for table "servicos"',
      }),
    ).toBe(false)
  })

  it('outros erros', () => {
    expect(ehSemLogin(new Error('Failed to fetch'))).toBe(false)
    expect(ehSemLogin(null)).toBe(false)
  })
})
