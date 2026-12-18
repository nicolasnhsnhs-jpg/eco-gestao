import { describe, expect, it } from 'vitest'

import type { PontoOs } from '../os/pragasApi'

import {
  dispositivosDaOs,
  montarCompleto,
  ocorrenciasDaOs,
  planilhaVazia,
  recalcularCompleto,
} from './completo'
import { montarRelatorio, type OsParaRelatorio } from './montarRelatorio'

const ponto = (numero: number, situacao: string, extra: Partial<PontoOs> = {}) =>
  ({
    tipo: 'porta_isca',
    numero,
    area: 'Cerca',
    tipo_isca: 'IP',
    forma_iscagem: 'PIE',
    situacao,
    capturas: {},
    observacao_fixa: null,
    ...extra,
  }) as PontoOs

const os = (extra: Partial<OsParaRelatorio>): OsParaRelatorio => ({
  id: 'os1',
  numero: 'OS-2026-0367',
  data: '2026-11-30',
  tipoNome: 'Controle de pragas',
  formulario: 'pragas',
  escopo: {},
  checklist: {},
  resultado: null,
  observacoes: null,
  equipe: ['Deivid Lemos'],
  ficha: { nome: 'Neovia' },
  pontos: [],
  produtos: [],
  insetos: [],
  ...extra,
})

describe('modelo completo', () => {
  const pontos = [
    ponto(1, 'CT'),
    ponto(2, 'DT'),
    ponto(3, 'MS'),
    ponto(39, 'MS', { area: 'Campo Futebol fundos (RETIRADO)' }),
    ponto(1, 'CAP', { forma_iscagem: 'PII', tipo_isca: 'TR' }),
    ponto(2, 'M', { forma_iscagem: 'PII', tipo_isca: 'TR' }),
  ]

  it('separa externos e internos, sem os retirados', () => {
    expect(dispositivosDaOs(os({ pontos }), 'externos')).toEqual({
      data: '2026-11-30',
      instalados: 3,
      consumidos: 1,
      capturados: 0,
      degradados: 1,
      substituidos: 2,
    })
    expect(dispositivosDaOs(os({ pontos }), 'internos')).toMatchObject({
      instalados: 2,
      capturados: 1,
    })
    expect(dispositivosDaOs(os({ pontos: [] }), 'externos')).toBeNull()
  })

  it('lê a planilha de ocorrências da O.S nas 12 linhas', () => {
    const linhas = ocorrenciasDaOs(
      os({ pontos, checklist: { ocorrencias: { ratos: { mortos: 4, comentario: 'T-Rex' } } } }),
    )!
    expect(linhas).toHaveLength(12)
    expect(linhas.find((l) => l.praga === 'Ratos')).toEqual({
      praga: 'Ratos',
      vivos: null,
      mortos: 4,
      comentario: 'T-Rex',
    })
    expect(ocorrenciasDaOs(os({ formulario: 'generico' }))).toBeNull()
  })

  it('continua o histórico do mês anterior e soma o mês atual', () => {
    const lista = [
      os({
        pontos,
        checklist: {
          ocorrencias: { baratas: { mortos: 10 }, ratos: { mortos: 4 }, formigas: { vivos: 10 } },
        },
      }),
    ]
    const r = montarCompleto(
      montarRelatorio(lista, { dataEmissao: '2026-12-18' }),
      lista,
      '2026-11',
      {
        mes: '2026-10',
        externos: [],
        internos: [],
        anual: [
          { data: '2026-10-26', consumidos: 4, capturados: 0 },
          // Do mês do relatório: é refeito pelas tabelas.
          { data: '2026-11-02', consumidos: 9, capturados: 9 },
        ],
        pragasMes: [],
        historicoMensal: [{ mes: '2026-10', praga: 'Ratos', n: 3 }],
      },
    )
    const c = r.completo!
    expect(c.anual).toEqual([
      { data: '2026-10-26', consumidos: 4, capturados: 0 },
      { data: '2026-11-30', consumidos: 1, capturados: 1 },
    ])
    // Formigas contam no volume do mês, mas ficam fora do histórico (como a Neovia).
    expect(c.pragasMes).toEqual([
      { praga: 'Baratas', n: 10 },
      { praga: 'Ratos', n: 4 },
      { praga: 'Formigas', n: 10 },
    ])
    expect(c.historicoMensal).toEqual([
      { mes: '2026-10', praga: 'Ratos', n: 3 },
      { mes: '2026-11', praga: 'Baratas', n: 10 },
      { mes: '2026-11', praga: 'Ratos', n: 4 },
    ])
  })

  it('visita de papel entra no volume do mês ao recalcular', () => {
    const lista = [os({ pontos })]
    const r = montarCompleto(
      montarRelatorio(lista, { dataEmissao: '2026-12-18' }),
      lista,
      '2026-11',
      null,
    )
    const planilha = planilhaVazia().map((l) => (l.praga === 'Moscas' ? { ...l, mortos: 20 } : l))
    const novo = recalcularCompleto({
      ...r,
      visitas: [
        ...r.visitas,
        {
          osId: 'manual-1',
          manual: true,
          data: '16/11/2026',
          numero: '09989/2026',
          equipe: '',
          texto: '',
          ocorrencias: planilha,
        },
      ],
    })
    expect(novo.completo!.pragasMes).toEqual([{ praga: 'Moscas', n: 20 }])
  })
})
