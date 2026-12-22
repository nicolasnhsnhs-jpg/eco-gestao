import { describe, expect, it } from 'vitest'

import { filtrarEnderecos } from './buscaEndereco'

const lista = [
  {
    id: '1',
    apelido: 'Presídio Central',
    logradouro: 'Av. Rócio',
    numero: '1100',
    cidade: 'Porto Alegre',
    cep: '90660-900',
  },
  {
    id: '2',
    apelido: null,
    logradouro: 'Rua São João',
    numero: null,
    bairro: 'Centro',
    cidade: 'Canoas',
    cnpj: '11.222.333/0002-62',
  },
]
const ids = (t: string) => filtrarEnderecos(lista, t).map((e) => e.id)

describe('filtrarEnderecos', () => {
  it('acha por palavras soltas, sem acento nem maiúscula', () => {
    expect(ids('')).toEqual(['1', '2'])
    expect(ids('presidio')).toEqual(['1'])
    expect(ids('canoas sao joao')).toEqual(['2'])
    expect(ids('rocio, 1100')).toEqual(['1'])
    expect(ids('presidio canoas')).toEqual([])
  })
  it('acha por CEP e CNPJ, com ou sem pontuação', () => {
    expect(ids('90660900')).toEqual(['1'])
    expect(ids('11.222.333/0002')).toEqual(['2'])
  })
})
