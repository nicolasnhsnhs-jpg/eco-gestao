import { describe, expect, it } from 'vitest'

import {
  classificarEmpresa,
  classificarFuncionario,
  lerData,
  podeEnviar,
  situacaoDocumento,
} from './classificar'

describe('classificarFuncionario', () => {
  it('tira tipo e validade do nome', () => {
    expect(classificarFuncionario('NR 35 WENDEL 23.06.27 RECICLAGEM.pdf')).toMatchObject({
      tipo: 'NR 35',
      validade: '2027-06-23',
      enviaCliente: true,
      observacao: 'Reciclagem',
      conferir: null,
    })
    expect(classificarFuncionario('NR 33 S GEONE 29.06.27.pdf')).toMatchObject({
      tipo: 'NR 33 Supervisor',
    })
    expect(classificarFuncionario('NR 33 - Deivid Hernandes 04.12.2027.pdf')).toMatchObject({
      tipo: 'NR 33',
      validade: '2027-12-04',
    })
    expect(classificarFuncionario('NR 01 LC VICTOR 01.10.27.pdf').tipo).toBe('NR 1 LC')
    expect(classificarFuncionario('NR 06 EDSON 28.05.26.pdf').tipo).toBe('NR 6')
    expect(classificarFuncionario('PTA GEONE 02.10.27.pdf').tipo).toBe('NR 18 PTA')
    expect(classificarFuncionario('OPERADOR TÉCNICOC 09.11.27.pdf').tipo).toBe(
      'Operador técnico (OT)',
    )
    expect(classificarFuncionario('FICHA DE EPI LEMOS 11.08.27.pdf').tipo).toBe('Ficha de EPI')
    expect(classificarFuncionario('VEDAÇÃO FÁBIO 14.08.27.pdf').tipo).toBe('Ensaio de vedação')
  })

  it('documento pessoal não vai ao cliente e data que não é validade é ignorada', () => {
    expect(classificarFuncionario('CTPS WENDEL.pdf')).toMatchObject({
      tipo: 'CTPS',
      enviaCliente: false,
    })
    expect(classificarFuncionario('CONTRATO VICTOR 01.10.26.pdf')).toMatchObject({
      tipo: 'Contrato de trabalho',
      validade: null,
    })
    expect(classificarFuncionario('CNH DEIVID 07.08.33.pdf')).toMatchObject({
      tipo: 'CNH',
      validade: '2033-08-07',
      enviaCliente: false,
    })
  })

  it('data quebrada pede conferência', () => {
    const c = classificarFuncionario('NR 35 DEIVID 26.10.2 RECICLAGEM.pdf')
    expect(c.tipo).toBe('NR 35')
    expect(c.validade).toBeNull()
    expect(c.conferir).toMatch(/26\.10\.2/)
  })

  it('tipo desconhecido fica pessoal e para conferir', () => {
    const c = classificarFuncionario('INTEGRAÇÃO MADAL WENDEL.pdf', ['WENDEL', 'DA', 'SILVA'])
    expect(c).toMatchObject({ tipo: 'Integracao madal', enviaCliente: false })
    expect(c.conferir).toBeTruthy()
  })
})

describe('classificarEmpresa', () => {
  it('lê VAL. com e sem espaço, indeterminada e observação', () => {
    expect(classificarEmpresa('CND FEDERAL - VAL. 27.02.27.pdf')).toMatchObject({
      tipo: 'CND FEDERAL',
      validade: '2027-02-27',
    })
    expect(classificarEmpresa('AFT CRQV AR CONDICIONADO - VAL.16.11.27.pdf')).toMatchObject({
      tipo: 'AFT CRQV AR CONDICIONADO',
      validade: '2027-11-16',
    })
    expect(classificarEmpresa('CNDT TRABALHISTA - VAL 17.02.2027.pdf').validade).toBe('2027-02-17')
    expect(classificarEmpresa('ALVARÁ APPCI - VAL. 30.09.27 (BOMBEIROS).pdf')).toMatchObject({
      tipo: 'ALVARÁ APPCI',
      observacao: 'BOMBEIROS',
    })
    expect(classificarEmpresa('CNPJ ECO - VAL. INDETERMINADA.pdf')).toMatchObject({
      tipo: 'CNPJ ECO',
      validade: null,
      conferir: null,
    })
    expect(classificarEmpresa('SEGURO DE VIDA APÓLICE 30.06.2031.pdf')).toMatchObject({
      tipo: 'SEGURO DE VIDA APÓLICE',
      validade: '2031-06-30',
    })
  })
})

describe('validade', () => {
  it('lerData recusa data impossível', () => {
    expect(lerData('31.02.27')).toBeNull()
    expect(lerData('01.07.27')).toBe('2027-07-01')
  })

  it('situação e envio', () => {
    const hoje = '2026-12-09'
    expect(situacaoDocumento({ validade: '2026-12-08', substituido_em: null }, hoje)).toBe(
      'vencido',
    )
    expect(situacaoDocumento({ validade: '2026-12-20', substituido_em: null }, hoje)).toBe(
      'vencendo',
    )
    expect(situacaoDocumento({ validade: '2027-06-01', substituido_em: null }, hoje)).toBe('valido')
    expect(situacaoDocumento({ validade: null, substituido_em: 'x' }, hoje)).toBe('substituido')
    expect(
      podeEnviar({ validade: '2026-12-09', substituido_em: null, envia_cliente: true }, hoje),
    ).toBe(true)
    expect(podeEnviar({ validade: null, substituido_em: null, envia_cliente: false }, hoje)).toBe(
      false,
    )
  })
})
