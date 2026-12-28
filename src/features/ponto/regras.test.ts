import { describe, expect, it } from 'vitest'

import {
  saidaDoCadastro,
  textoHorario,
  avisoDeBatida,
  diaDoPontoAgora,
  ehMadrugada,
  horaDaBatida,
  orientacaoDoRosto,
  calcularDia,
  hhmm,
  minutosDe,
  montarDias,
  posicoesDoDia,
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

  it('almoço sem batida conta como feito; batido, vale o que bateu', () => {
    // Só entrada e saída: desconta 12:00–13:00 (o intervalo deste cadastro).
    const so2 = calcularDia('2026-12-01', b(['08:00', '17:48']), cad, false)
    expect(so2.almocoPresumido).toBe(60)
    expect(so2.trabalhado).toBe(528)
    expect(so2.extra50).toBe(0)
    expect(so2.foraDoHorario).toBe(0)
    // Ficou até as 20:00 sem bater almoço: extra da noite.
    const noite = calcularDia('2026-12-01', b(['08:00', '20:00']), cad, false)
    expect(noite.extra50).toBe(132)
    // Voltou 30 min mais cedo do almoço: 30 min de extra, sem "fora do horário".
    const cedo = calcularDia('2026-12-01', b(['08:00', '12:00', '12:30', '17:48']), cad, false)
    expect(cedo.extra50).toBe(30)
    expect(cedo.foraDoHorario).toBe(0)
    // Saiu às 12:30 para o almoço e voltou 13:00: 30 min de extra.
    const tarde = calcularDia('2026-12-01', b(['08:00', '12:30', '13:00', '17:48']), cad, false)
    expect(tarde.extra50).toBe(30)
    // Meio período (sai antes do almoço): nada descontado.
    const manha = calcularDia('2026-12-01', b(['08:00', '11:30']), cad, false)
    expect(manha.almocoPresumido).toBe(0)
    expect(manha.trabalhado).toBe(210)
  })

  it('bateu só uma do almoço: desconta o intervalo previsto e pede conferência', () => {
    // Só a saída (12:00), só a volta (13:00): mesmo resultado, 01:00 de almoço.
    for (const meio of ['12:00', '13:00']) {
      const d = calcularDia('2026-12-18', b(['08:00', meio, '17:48']), cad, false)
      expect(d.trabalhado).toBe(528)
      expect(d.almocoPresumido).toBe(60)
      expect(d.faltaUmaAlmoco).toBe(true)
      expect(d.semBatidaAlmoco).toBe(true)
      expect(d.incompleto).toBe(false)
      expect(d.atrasoAlmoco).toBe(0)
      expect(d.falta).toBe(0)
      expect(d.foraDoHorario).toBe(0)
    }
    // Chegou cedo: os 30 min antes do horário continuam sem contar.
    expect(calcularDia('2026-12-18', b(['07:30', '12:00', '17:48']), cad, false).extra50).toBe(0)
    expect(posicoesDoDia(['08:00', '12:00', '17:48'].map(minutosDe), cad)).toEqual([0, 1, 3])
    expect(posicoesDoDia(['08:00', '13:05', '17:48'].map(minutosDe), cad)).toEqual([0, 2, 3])
    // Voltou do almoço e ainda não saiu: continua faltando a saída.
    const aberto = calcularDia('2026-12-18', b(['08:00', '12:00', '13:00']), cad, false)
    expect(aberto.incompleto).toBe(true)
    expect(aberto.almocoPresumido).toBe(0)
    // Batida dobrada na entrada não é almoço; saída do dia + volta à noite também não.
    expect(
      calcularDia('2026-12-18', b(['08:00', '08:01', '17:48']), cad, false).faltaUmaAlmoco,
    ).toBe(false)
    expect(
      calcularDia('2026-12-18', b(['08:00', '17:48', '22:00']), cad, false).faltaUmaAlmoco,
    ).toBe(false)
  })

  it('sem batida do almoço não pede conferência; só uma batida pede', () => {
    const montar = (horas: string[]) =>
      montarDias(
        ['2026-12-18'],
        [],
        horas.map((hora, i) => ({
          id: String(i),
          data: '2026-12-18',
          tipo: 'incluir',
          hora,
          marcacao_id: null,
          status: 'aprovado',
        })),
        cad,
        new Map(),
        new Map(),
      )[0]
    const nenhuma = montar(['08:00', '17:48'])
    expect(nenhuma.trabalhado).toBe(528)
    expect(nenhuma.semBatidaAlmoco).toBe(true)
    expect(nenhuma.precisaConferir).toBe(false)
    expect(montar(['08:00', '12:00', '17:48']).precisaConferir).toBe(true)
  })

  it('extra do almoço anotada soma às extras', () => {
    const d = calcularDia('2026-12-01', b(['08:00', '17:48']), cad, false, 60)
    expect(d.trabalhado).toBe(588)
    expect(d.extra50).toBe(60)
    expect(d.extraAlmoco).toBe(60)
    expect(totalizar([d]).extraAlmoco).toBe(60)
  })

  it('extra do almoço em conflito com o almoço batido', () => {
    // Bateu 12:00–12:45 (extra pelas batidas) e anotou 1 h também: vale só o das batidas.
    const d = calcularDia('2026-12-01', b(['08:00', '12:00', '12:45', '17:48']), cad, false, 60)
    expect(d.extraAlmoco).toBe(0)
    expect(d.extra50).toBe(15)
    expect(d.conflitoAlmoco).toMatch(/Bateu o almoço \(12:00–12:45\)/)
    // Anotou mais do que o almoço descontado: conta só até ele.
    const e = calcularDia('2026-12-01', b(['08:00', '17:48']), cad, false, 120)
    expect(e.extraAlmoco).toBe(60)
    expect(e.conflitoAlmoco).toMatch(/conta 01:00/)
    // Anotação normal: sem conflito.
    expect(
      calcularDia('2026-12-01', b(['08:00', '17:48']), cad, false, 60).conflitoAlmoco,
    ).toBeNull()
    // Dia sem batidas.
    expect(calcularDia('2026-12-01', [], cad, false, 60).conflitoAlmoco).toMatch(/sem batidas/)
  })

  it('almoço obrigatório: aviso, sem batida e atraso na volta', () => {
    // Depois da entrada, aviso da saída para o almoço ao meio-dia; perto da saída, o da saída.
    expect(avisoDeBatida(cad, '2026-12-18', minutosDe('11:50'), 1)).toBeNull()
    expect(avisoDeBatida(cad, '2026-12-18', minutosDe('11:58'), 1)?.nome).toBe(
      'Saída para o almoço',
    )
    expect(avisoDeBatida(cad, '2026-12-18', minutosDe('17:45'), 1)?.nome).toBe('Saída')
    // Entrou à tarde: não cobra o almoço.
    expect(
      avisoDeBatida(cad, '2026-12-18', minutosDe('14:00'), 1, false, null, minutosDe('13:30')),
    ).toBeNull()
    // Bateu a saída para o almoço: avisa a volta.
    expect(avisoDeBatida(cad, '2026-12-18', minutosDe('12:58'), 2)?.nome).toBe('Volta do almoço')
    expect(proximaBatida(1, minutosDe('12:00'), '13:00')).toBe('Saída para o almoço')
    expect(proximaBatida(1, minutosDe('15:00'), '13:00')).toBe('Saída')

    // Sem bater o almoço a partir de 18/12: desconta e marca para conferir.
    const sem = calcularDia('2026-12-18', b(['08:00', '17:48']), cad, false)
    expect(sem.semBatidaAlmoco).toBe(true)
    expect(sem.almocoPresumido).toBe(60)
    expect(calcularDia('2026-12-17', b(['08:00', '17:48']), cad, false).semBatidaAlmoco).toBe(false)
    // Com a anotação "não almocei", não marca.
    expect(calcularDia('2026-12-18', b(['08:00', '17:48']), cad, false, 60).semBatidaAlmoco).toBe(
      false,
    )
    // Voltou 13:30 de um almoço de 1 h: 30 min de atraso (tolerância 10).
    const atr = calcularDia('2026-12-18', b(['08:00', '12:00', '13:30', '17:48']), cad, false)
    expect(atr.atrasoAlmoco).toBe(30)
    expect(atr.falta).toBe(30)
    expect(
      calcularDia('2026-12-18', b(['08:00', '12:00', '13:05', '17:48']), cad, false).atrasoAlmoco,
    ).toBe(0)
  })

  it('escala da agenda muda a entrada e a saída esperadas', () => {
    const esc = { inicio: minutosDe('06:00'), fim: minutosDe('15:48') }
    // Entrou às 06:00 e saiu 15:48 seguindo a escala: sem fora do horário nem atraso.
    const d = calcularDia('2026-12-01', b(['06:00', '15:48']), cad, false, 0, esc)
    expect(d.foraDoHorario).toBe(0)
    expect(d.atraso).toBe(0)
    expect(d.trabalhado).toBe(528)
    expect(d.escala).toEqual(esc)
    // Sem a escala, 06:00 estaria fora do horário.
    expect(calcularDia('2026-12-01', b(['06:00', '15:48']), cad, false).foraDoHorario).toBe(2)
    // Aviso às 05:55 com a escala das 06:00.
    expect(avisoDeBatida(cad, '2026-12-01', minutosDe('05:56'), 0, false, esc)?.hora).toBe('06:00')
    // Sábado com escala também avisa.
    expect(avisoDeBatida(cad, '2026-12-05', minutosDe('05:56'), 0, false, esc)?.nome).toBe(
      'Entrada',
    )
  })

  it('escala da tarde não desconta almoço; turno da noite passa da meia-noite', () => {
    const tarde = calcularDia('2026-12-01', b(['13:00', '22:00']), cad, false, 0, {
      inicio: 780,
      fim: 1320,
    })
    expect(tarde.almocoPresumido).toBe(0)
    const noite = { inicio: minutosDe('22:00'), fim: minutosDe('06:00') + 1440 }
    const n = calcularDia('2026-12-01', b(['22:00', '30:00']), cad, false, 0, noite)
    expect(n.trabalhado).toBe(480)
    expect(n.foraDoHorario).toBe(0)
    expect(horaDaBatida(1810)).toBe('06:10 (+1)')
    // 02:00 com a batida da noite em aberto: conta no dia de ontem.
    expect(diaDoPontoAgora(120, true, null, noite)).toEqual({
      ontem: true,
      agoraMin: 1560,
      escala: noite,
    })
    expect(diaDoPontoAgora(120, false, null, noite).ontem).toBe(false)
  })

  it('volta à noite depois da saída: extra, almoço presumido e sem aviso', () => {
    // 06:00–18:00, volta 22:00–00:30 (aplicação à noite), sem bater o almoço.
    const d = calcularDia('2026-12-01', b(['06:00', '18:00', '22:00', '24:30']), cad, false)
    expect(d.almocoPresumido).toBe(60)
    expect(d.trabalhado).toBe(12 * 60 - 60 + 150)
    expect(d.extra50).toBe(d.trabalhado - 528)
    expect(d.intervaloCurto).toBe(false)
    // Com o almoço batido também soma a volta.
    const c = calcularDia(
      '2026-12-01',
      b(['08:00', '12:00', '13:00', '17:48', '22:00', '24:30']),
      cad,
      false,
    )
    expect(c.almocoPresumido).toBe(0)
    expect(c.extra50).toBe(150)
    // Nome das batidas e aviso: depois da saída do dia, a próxima é entrada, sem cobrança.
    expect(
      proximaBatida(2, minutosDe('21:55'), '13:00', minutosDe('18:00'), minutosDe('17:48')),
    ).toBe('Entrada')
    expect(
      proximaBatida(2, minutosDe('12:58'), '13:00', minutosDe('12:00'), minutosDe('17:48')),
    ).toBe('Volta do almoço')
    expect(
      avisoDeBatida(cad, '2026-12-01', minutosDe('19:00'), 2, false, null, minutosDe('18:00')),
    ).toBeNull()
    expect(
      avisoDeBatida(cad, '2026-12-01', minutosDe('23:00'), 3, false, null, minutosDe('22:00')),
    ).toBeNull()
  })

  it('formatos', () => {
    expect(hhmm(528)).toBe('08:48')
    expect(hhmm(-30)).toBe('-00:30')
    expect(proximaBatida(0)).toBe('Entrada')
    expect(proximaBatida(3)).toBe('Saída')
  })
})

describe('madrugada (antes das 4h) é a saída do dia anterior', () => {
  const dia = '2026-12-22'
  const marca = (id: string, momento: string, data = dia) => ({
    id,
    data,
    momento,
    face_confere: true,
  })
  const batidas = [
    marca('1', '2026-12-22T11:00:00Z'),
    marca('2', '2026-12-22T15:00:00Z'),
    marca('3', '2026-12-22T16:00:00Z'),
  ]
  const ajuste = (hora: string) => ({
    id: 'a',
    data: dia,
    tipo: 'incluir',
    hora,
    marcacao_id: null,
    status: 'aprovado',
  })
  const montar = (hora: string, escalas?: Map<string, { inicio: number; fim: number }>) =>
    montarDias([dia], batidas, [ajuste(hora)], cad, new Map(), new Map(), [], escalas)[0]

  it('ajuste às 00:32 fecha o dia: 08–12 e 13–00:32', () => {
    const d = montar('00:32:00')
    expect(d.batidas.at(-1)?.minutos).toBe(1472)
    expect(d.incompleto).toBe(false)
    expect(d.trabalhado).toBe(240 + 692)
  })
  it('a partir das 4h é o próprio dia; escala que começa antes das 4h também', () => {
    expect(montar('04:00').batidas[0].minutos).toBe(240)
    expect(montar('03:00', new Map([[dia, { inicio: 180, fim: 900 }]])).batidas[0].minutos).toBe(
      180,
    )
    expect(ehMadrugada('03:59')).toBe(true)
    expect(ehMadrugada('')).toBe(false)
  })
  it('botão depois da meia-noite: Saída', () => {
    expect(proximaBatida(3, 1472, '13:20', 800, 1050)).toBe('Saída')
    expect(proximaBatida(2, 1472, '13:20', 720, 1050)).toBe('Saída')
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

describe('saída prevista pela jornada do dia (42 h por semana)', () => {
  const c = {
    jornada: { '0': 0, '1': 510, '2': 510, '3': 510, '4': 510, '5': 480, '6': 0 },
    entrada: '07:30',
    saida_intervalo: '12:00',
    volta_intervalo: '13:30',
    saida: '17:30:00',
  }
  it('segunda a quinta 17:30, sexta 17:00, sábado a do cadastro', () => {
    expect(saidaDoCadastro(c, 1)).toBe('17:30')
    expect(saidaDoCadastro(c, 5)).toBe('17:00')
    expect(saidaDoCadastro(c, 6)).toBe('17:30')
  })
  it('o texto mostra a sexta à parte', () => {
    expect(textoHorario(c)).toBe('07:30–12:00 · 13:30–17:30 (sex até 17:00)')
  })
})

describe('chegada antes do horário (desde 18/12)', () => {
  const dia = b(['07:30', '12:00', '13:00', '17:48'])
  it('não conta como extra e não pede conferência', () => {
    const d = calcularDia('2026-12-18', dia, cad, false)
    expect(d.antecipada).toBe(30)
    expect(d.trabalhado).toBe(528)
    expect(d.extra50).toBe(0)
    expect(d.foraDoHorario).toBe(0)
  })
  it('aprovada pelo administrador: vira extra', () => {
    const d = calcularDia('2026-12-18', dia, cad, false, 0, null, true)
    expect(d.antecipadaAprovada).toBe(true)
    expect(d.extra50).toBe(30)
  })
  it('antes de 18/12 continua contando', () => {
    expect(calcularDia('2026-12-17', dia, cad, false).extra50).toBe(30)
  })
  it('chegou 6 min antes e saiu 5 min antes: sem falta (tolerância)', () => {
    const d = calcularDia('2026-12-18', b(['07:54', '12:00', '13:00', '17:43']), cad, false)
    expect(d.trabalhado).toBe(523)
    expect(d.falta).toBe(0)
  })
})
