import { describe, expect, it } from 'vitest'

import {
  chaveDaInfracao,
  dataIso,
  lerInfracoes,
  multaPaga,
  numero,
  tipoDoCodigo,
} from '../../../supabase/functions/_shared/multasDetran'

import { diasAte, limparRenavam, renavamValido, situacaoDoPrazo } from './api'

const INFRACAO = {
  placa: 'IWA9709',
  uf: 'RS',
  codigo_orgao: '111111',
  serie: '11111111E',
  descricao: 'Transitar em velocidade superior à máxima permitida em até 20%',
  data: '05/11/2026',
  hora: '14:32',
  local: 'BR 116 KM 250',
  pontuacao: 4,
  valor_normalizado: 130.16,
  valor: 'R$ 130,16',
  codigo_infracao: '7455-0',
  situacao: 'Em aberto',
  data_limite_apresentacao_condutor: '10/12/2026',
}

describe('leitura da resposta da Infosimples', () => {
  it('converte datas dd/mm/aaaa e recusa datas inválidas', () => {
    expect(dataIso('05/11/2026')).toBe('2026-11-05')
    expect(dataIso('31/02/2026')).toBeNull()
    expect(dataIso('')).toBeNull()
    expect(dataIso(undefined)).toBeNull()
  })

  it('lê valores em número ou em texto brasileiro', () => {
    expect(numero(130.16)).toBe(130.16)
    expect(numero('R$ 1.195,23')).toBe(1195.23)
    expect(numero('195.23')).toBe(195.23)
    expect(numero('')).toBeNull()
  })

  it('monta a multa e junta as repetidas (a Infosimples pode repetir a mesma linha)', () => {
    const lidas = lerInfracoes({ code: 200, data: [{ infracoes: [INFRACAO, { ...INFRACAO }] }] })
    expect(lidas).toHaveLength(1)
    expect(lidas[0]).toMatchObject({
      data_infracao: '2026-11-05',
      hora: '14:32',
      valor: 130.16,
      pontuacao: 4,
      limite_condutor: '2026-12-10',
      chave: chaveDaInfracao(INFRACAO),
    })
  })

  it('infrações diferentes no mesmo dia ficam separadas', () => {
    const outra = { ...INFRACAO, hora: '15:10' }
    expect(lerInfracoes({ code: 200, data: [{ infracoes: [INFRACAO, outra] }] })).toHaveLength(2)
  })

  it('valor R$ 0,00 (ainda sem valor) vira vazio', () => {
    const semValor = { ...INFRACAO, valor_normalizado: 0, valor: 'R$ 0,00' }
    expect(lerInfracoes({ code: 200, data: [{ infracoes: [semValor] }] })[0].valor).toBeNull()
  })

  it('reconhece multa paga', () => {
    expect(multaPaga('Paga')).toBe(true)
    expect(multaPaga('Vencida em 28/01/2020')).toBe(false)
    expect(multaPaga('')).toBe(false)
    expect(multaPaga(null)).toBe(false)
  })

  it('sem dados, nenhuma multa', () => {
    expect(lerInfracoes({ code: 612 })).toEqual([])
    expect(lerInfracoes({ code: 200, data: [{}] })).toEqual([])
  })

  it('separa "nada consta" (ok), falha passageira (repetir) e erro de dados', () => {
    expect(tipoDoCodigo(200)).toBe('ok')
    expect(tipoDoCodigo(612)).toBe('ok')
    expect(tipoDoCodigo(605)).toBe('repetir')
    expect(tipoDoCodigo(615)).toBe('repetir')
    expect(tipoDoCodigo(608)).toBe('erro')
    expect(tipoDoCodigo(601)).toBe('erro')
  })
})

describe('regras da tela', () => {
  const hoje = new Date(2026, 10, 30)

  it('conta os dias até o prazo', () => {
    expect(diasAte('2026-11-30', hoje)).toBe(0)
    expect(diasAte('2026-12-07', hoje)).toBe(7)
    expect(diasAte('2026-11-28', hoje)).toBe(-2)
  })

  const base = {
    indicado_em: null,
    limite_condutor: null,
    encontrada_em: '2026-11-30T17:00:00Z',
    data_infracao: '2026-11-09',
    pontuacao: 7,
    situacao: 'A Vencer',
  }

  it('prazo do Detran, quando vem', () => {
    expect(situacaoDoPrazo({ ...base, indicado_em: '2026-11-20' }, hoje)).toEqual({
      tipo: 'indicado',
    })
    expect(situacaoDoPrazo({ ...base, limite_condutor: '2026-12-05' }, hoje)).toEqual({
      tipo: 'urgente',
      dias: 5,
      ate: '2026-12-05',
      estimado: false,
    })
    expect(situacaoDoPrazo({ ...base, limite_condutor: '2026-11-27' }, hoje)).toMatchObject({
      tipo: 'vencido',
      dias: 3,
    })
  })

  it('sem prazo do Detran: 30 dias de quando a multa apareceu (infração recente)', () => {
    expect(situacaoDoPrazo(base, hoje)).toEqual({
      tipo: 'no-prazo',
      dias: 30,
      ate: '2026-12-30',
      estimado: true,
    })
    expect(situacaoDoPrazo(base, new Date(2027, 0, 2))).toMatchObject({
      tipo: 'vencido',
      dias: 3,
    })
  })

  it('sem prazo estimado: histórico antigo, sem pontos ou paga', () => {
    expect(situacaoDoPrazo({ ...base, data_infracao: '2026-08-01' }, hoje).tipo).toBe('sem-prazo')
    expect(situacaoDoPrazo({ ...base, pontuacao: 0 }, hoje).tipo).toBe('sem-prazo')
    expect(situacaoDoPrazo({ ...base, situacao: 'Paga' }, hoje).tipo).toBe('sem-prazo')
  })

  it('Renavam: só números, de 9 a 11', () => {
    expect(limparRenavam(' 0123.456.789-0 ')).toBe('01234567890')
    expect(limparRenavam('')).toBeNull()
    expect(renavamValido('01234567890')).toBe(true)
    expect(renavamValido('1234')).toBe(false)
    expect(renavamValido(null)).toBe(true)
  })
})
