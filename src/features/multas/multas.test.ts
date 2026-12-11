import { describe, expect, it } from 'vitest'

import {
  chaveDaInfracao,
  dataIso,
  lerInfracoes,
  mensagemDoCodigo,
  multaPaga,
  numero,
  tipoDoCodigo,
} from '../../../supabase/functions/_shared/multasDetran'

import {
  custoDaConsulta,
  diasAte,
  limparRenavam,
  maisRecentesPrimeiro,
  motoristaSuposto,
  motoristasDaMulta,
  assumidaPor,
  multaNic,
  motoristaSuposto as suposto,
  responsavelDaMulta,
  valorAPagar,
  multaResolvida,
  nomesDeMotoristas,
  totalDoMotorista,
  renavamValido,
  situacaoDoPrazo,
  sugerirUsuario,
  tecnicoPeloNome,
  usuarioDoMotorista,
  textoDaMulta,
  type Multa,
} from './api'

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

  it('sem prazo do Detran: 30 dias da data da infração, não da consulta', () => {
    expect(situacaoDoPrazo(base, hoje)).toEqual({
      tipo: 'no-prazo',
      dias: 9,
      ate: '2026-12-09',
      estimado: true,
    })
    expect(situacaoDoPrazo(base, new Date(2026, 11, 12))).toMatchObject({
      tipo: 'vencido',
      dias: 3,
    })
    // Achada só hoje, mas a infração foi há 40 dias: o prazo já venceu.
    expect(situacaoDoPrazo({ ...base, data_infracao: '2026-10-21' }, hoje)).toMatchObject({
      tipo: 'vencido',
      ate: '2026-11-20',
      dias: 10,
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

describe('lista, motorista e texto para mandar', () => {
  it('mais recentes primeiro (data e hora)', () => {
    const l = [
      { id: 'a', data_infracao: '2026-10-01', hora: '9:00' },
      { id: 'b', data_infracao: '2026-11-20', hora: '08:10' },
      { id: 'c', data_infracao: '2026-11-20', hora: '17:45' },
      { id: 'd', data_infracao: '', hora: '' },
    ]
    expect(maisRecentesPrimeiro(l).map((m) => m.id)).toEqual(['c', 'b', 'a', 'd'])
  })

  it('motorista: o escrito à mão vale mais que o da agenda', () => {
    expect(motoristaSuposto({ motorista: ' João ', tecnicos_provaveis: 'Lantierre' })).toEqual({
      nome: 'João',
      origem: 'informado',
    })
    expect(motoristaSuposto({ motorista: '', tecnicos_provaveis: 'Lantierre' })).toEqual({
      nome: 'Lantierre',
      origem: 'agenda',
    })
    expect(motoristaSuposto({ motorista: '', tecnicos_provaveis: '' }).origem).toBe('nenhum')
  })

  it('texto da multa para o WhatsApp', () => {
    const m = {
      veiculo: { sigla: 'ON9', placa: 'IZE1A23', dados: null },
      data_infracao: '2026-11-09',
      hora: '14:32',
      descricao: 'Transitar em velocidade superior à máxima permitida em até 20%',
      codigo_infracao: '7455-0',
      local: 'RS-118 km 12',
      valor: 130.16,
      pontuacao: 4,
      situacao: 'A Vencer',
      serie: 'A123',
      indicado_em: null,
      limite_condutor: null,
      encontrada_em: '2026-11-30T17:00:00Z',
      motorista: '',
      tecnicos_provaveis: 'Lantierre',
    } as unknown as Multa
    const t = textoDaMulta(m, new Date(2026, 10, 30))
    expect(t).toContain('*Multa: ON9 · IZE1A23*')
    expect(t).toContain('Data: 09/11/2026 às 14:32')
    expect(t).toContain('(código 7455-0)')
    expect(t).toContain('4 pontos')
    expect(t).toContain('Indicar condutor até ~09/12/2026 (estimado)')
    expect(t).toContain('Motorista (agenda do dia): Lantierre')
  })
})

describe('quem recebe o aviso da multa', () => {
  const usuarios = [
    { id: '1', nome: 'Lantierre Souza' },
    { id: '2', nome: 'João Silva' },
    { id: '3', nome: 'João Pereira' },
    { id: '4', nome: 'Márcio Lima' },
  ]
  it('acha pelo nome inteiro ou pelo primeiro nome, sem acento', () => {
    expect(sugerirUsuario('Lantierre', usuarios)?.id).toBe('1')
    expect(sugerirUsuario('marcio', usuarios)?.id).toBe('4')
    expect(sugerirUsuario('João Pereira', usuarios)?.id).toBe('3')
  })
  it('nome repetido ou desconhecido: não sugere', () => {
    expect(sugerirUsuario('João', usuarios)).toBeNull()
    expect(sugerirUsuario('Fulano', usuarios)).toBeNull()
    expect(sugerirUsuario('', usuarios)).toBeNull()
  })
  it('agenda com dois nomes: o primeiro que bater', () => {
    expect(sugerirUsuario('Fulano, Márcio', usuarios)?.id).toBe('4')
  })
})

describe('mensagem de erro da Infosimples', () => {
  it('603 por falta de saldo diz para adicionar saldo', () => {
    expect(
      mensagemDoCodigo(
        603,
        'O saldo inicial gratuito da sua conta permite uma quantidade limitada',
      ),
    ).toContain('Acabou o saldo')
    expect(mensagemDoCodigo(603)).toContain('token')
  })
})

describe('custo antes de consultar', () => {
  it('soma R$ 0,30 por veículo e acha a consulta de hoje (horário de Brasília)', () => {
    const hoje = new Date('2026-12-01T15:00:00Z')
    const r = custoDaConsulta(
      [
        { consultado_em: '2026-12-01T10:15:03Z', erro: null },
        { consultado_em: '2026-12-01T10:15:40Z', erro: null },
        { consultado_em: '2026-12-01T12:00:00Z', erro: 'Acabou o saldo' },
        { consultado_em: '2026-11-30T21:17:00Z', erro: null },
      ],
      hoje,
    )
    expect(r).toEqual({ quantidade: 4, custo: 1.2, ultimaHoje: '2026-12-01T10:15:40Z' })
  })
  it('consulta de ontem à noite (UTC já é hoje) não conta como de hoje', () => {
    const r = custoDaConsulta(
      [{ consultado_em: '2026-12-01T01:00:00Z', erro: null }],
      new Date('2026-12-01T15:00:00Z'),
    )
    expect(r.ultimaHoje).toBeNull()
  })
})

describe('filtro por operador', () => {
  const m = (condutor: string, motorista: string, tecnicos_provaveis: string) => ({
    condutor,
    motorista,
    tecnicos_provaveis,
  })
  it('condutor indicado > escrito à mão > agenda (dois na linha contam para os dois)', () => {
    expect(motoristasDaMulta(m('Ana', 'Bia', 'Caio'))).toEqual(['Ana'])
    expect(motoristasDaMulta(m('', 'Bia', 'Caio'))).toEqual(['Bia'])
    expect(motoristasDaMulta(m('', '', 'Caio, Duda'))).toEqual(['Caio', 'Duda'])
    expect(motoristasDaMulta(m('', '', ''))).toEqual([])
    // Outra pessoa assumiu no Detran: a multa continua de quem dirigia.
    expect(motoristasDaMulta({ ...m('Fulano', '', 'Victor'), responsavel: 'Victor' })).toEqual([
      'Victor',
    ])
    expect(assumidaPor({ condutor: 'Fulano', responsavel: 'Victor' })).toBe('Fulano')
    expect(assumidaPor({ condutor: 'Victor', responsavel: 'victor ' })).toBeNull()
    expect(assumidaPor({ condutor: 'Ana', responsavel: '' })).toBeNull()
    expect(nomesDeMotoristas([m('', '', 'Duda, Caio'), m('', 'Álvaro', '')])).toEqual([
      'Álvaro',
      'Caio',
      'Duda',
    ])
  })
  it('soma todas, as em aberto e os pontos', () => {
    expect(
      totalDoMotorista([
        { valor: 130.16, pontuacao: 4, situacao: 'A Vencer', saiu_em: null },
        { valor: 195.23, pontuacao: 5, situacao: 'Paga', saiu_em: null },
        { valor: null, pontuacao: null, situacao: 'A Vencer', saiu_em: null },
      ]),
    ).toEqual({ quantidade: 3, valor: 325.39, abertas: 2, valorAberto: 130.16, pontos: 9 })
  })
})

describe('técnico da agenda ligado ao usuário do app', () => {
  const tecnicos = [
    { numero: 6, nome: 'Lemos', usuario_id: 'u-deivid-lemos' },
    { numero: 9, nome: 'Lantierre', usuario_id: null },
    { numero: 14, nome: 'Fábio', usuario_id: null },
  ]
  const usuarios = [
    { id: 'u-deivid-lemos', nome: 'Deivid Edson Da Silva Lemos' },
    { id: 'u-lantierre', nome: 'Lantierre Rios Carvalho' },
    { id: 'u-ana', nome: 'Ana Souza' },
  ]
  const m = (o: Partial<Record<string, string | null>>) => ({
    avisado_para: null,
    motorista_usuario: null,
    motorista: '',
    tecnicos_provaveis: '',
    ...o,
  })
  it('acha o técnico pelo nome curto, sem acento', () => {
    expect(tecnicoPeloNome('fabio', tecnicos)?.numero).toBe(14)
    expect(tecnicoPeloNome('', tecnicos)).toBeNull()
  })
  it('a ligação guardada vale mais que o nome (Lemos = Deivid Lemos)', () => {
    expect(usuarioDoMotorista(m({ tecnicos_provaveis: 'Lemos' }), tecnicos, usuarios)?.id).toBe(
      'u-deivid-lemos',
    )
  })
  it('sem ligação: nome parecido; escolhido e já avisado vêm antes', () => {
    expect(usuarioDoMotorista(m({ tecnicos_provaveis: 'Lantierre' }), tecnicos, usuarios)?.id).toBe(
      'u-lantierre',
    )
    expect(
      usuarioDoMotorista(
        m({ motorista: 'Lantierre', motorista_usuario: 'u-ana' }),
        tecnicos,
        usuarios,
      )?.id,
    ).toBe('u-ana')
    expect(
      usuarioDoMotorista(
        m({ avisado_para: 'u-lantierre', motorista_usuario: 'u-ana' }),
        tecnicos,
        usuarios,
      )?.id,
    ).toBe('u-lantierre')
    expect(usuarioDoMotorista(m({ tecnicos_provaveis: 'Mattos' }), tecnicos, usuarios)).toBeNull()
  })
})

describe('não é possível indicar (multa + NIC no dobro)', () => {
  it('valor a pagar é 3 vezes (multa + NIC) só quando não pode ser indicada', () => {
    expect(valorAPagar({ valor: 880.41, nao_indicavel_em: '2026-12-11' })).toBe(2641.23)
    expect(valorAPagar({ valor: 880.41, nao_indicavel_em: null })).toBe(880.41)
    expect(valorAPagar({ valor: null, nao_indicavel_em: '2026-12-11' })).toBeNull()
  })
  it('conta como resolvida e o total do técnico soma multa + NIC', () => {
    expect(multaResolvida({ indicado_em: null, nao_indicavel_em: '2026-12-11' })).toBe(true)
    expect(multaResolvida({ indicado_em: null, nao_indicavel_em: null })).toBe(false)
    const t = totalDoMotorista([
      { valor: 880, pontuacao: 7, situacao: '', saiu_em: null, nao_indicavel_em: '2026-12-11' },
      { valor: 100, pontuacao: 4, situacao: '', saiu_em: null },
    ])
    expect(t.valor).toBe(2740)
  })
  it('responsável: quem dirigia, mesmo que outro tenha assumido', () => {
    const base = { motorista: '', tecnicos_provaveis: 'Lantierre' }
    expect(responsavelDaMulta({ ...base, condutor: 'Fulano', responsavel: 'Victor' })).toBe(
      'Victor',
    )
    expect(responsavelDaMulta({ ...base, condutor: '', responsavel: '' })).toBe('Lantierre')
  })
})

describe('multa por não indicar o condutor (NIC)', () => {
  const nic = {
    codigo_infracao: '50020',
    descricao: 'MULTA, POR NAO IDENTIFICACAO DO CONDUTOR INFRATOR, IMPOSTA A PESSOA JURIDICA',
  }
  it('reconhece pelo código ou pela descrição', () => {
    expect(multaNic(nic)).toBe(true)
    expect(multaNic({ codigo_infracao: '500-2', descricao: '' })).toBe(true)
    expect(
      multaNic({ codigo_infracao: '51851', descricao: 'DEIXAR O CONDUTOR DE USAR O CINTO' }),
    ).toBe(false)
  })
  it('não pega o motorista da agenda', () => {
    expect(suposto({ ...nic, motorista: '', tecnicos_provaveis: 'Lantierre' }).origem).toBe(
      'nenhum',
    )
    expect(
      motoristasDaMulta({ ...nic, condutor: '', motorista: '', tecnicos_provaveis: 'Lantierre' }),
    ).toEqual([])
  })
})
