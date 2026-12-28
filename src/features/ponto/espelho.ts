import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib'

import { formatarData } from '@/lib/datas'
import { UNIDADE } from '@/lib/unidade'

import { hhmm, horaDaBatida, totalizar, type DiaPonto } from './regras'

/*
 * Espelho de ponto do mês (para o funcionário conferir e assinar). Os horários
 * incluídos por ajuste saem com "*" e os desconsiderados riscados entre colchetes:
 * a batida original nunca some do espelho.
 */

export type DadosEspelho = {
  mes: string // "2026-12"
  nome: string
  cpf: string | null
  empregadorNome: string
  empregadorCnpj: string | null
  horario: string // "07:30–12:00 / 13:30–17:40"
  dias: DiaPonto[]
}

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const A4 = { l: 595.28, a: 841.89 }
const M = 36
const cinza = rgb(0.4, 0.42, 0.4)
const borda = rgb(0.82, 0.85, 0.8)

const cpfFmt = (c: string | null) =>
  c ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : '—'
const cnpjFmt = (c: string) =>
  `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`
const zero = (m: number) => (m ? hhmm(m) : '')

export async function gerarEspelho(d: DadosEspelho): Promise<Blob> {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`Espelho de ponto ${d.mes} - ${d.nome}`)
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold)

  let p: PDFPage = pdf.addPage([A4.l, A4.a])
  let y = A4.a - M
  const txt = (
    t: string,
    x: number,
    yy: number,
    tam = 8,
    f: PDFFont = normal,
    cor = rgb(0, 0, 0),
  ) => p.drawText(t, { x, y: yy, size: tam, font: f, color: cor })

  const [ano, m] = d.mes.split('-')
  const empresa = d.empregadorCnpj
    ? `${d.empregadorNome || 'Empregador'} · CNPJ ${cnpjFmt(d.empregadorCnpj)}`
    : `${UNIDADE.nome} · CNPJ ${UNIDADE.cnpj}`

  function cabecalho() {
    txt('ESPELHO DE PONTO', M, y, 14, negrito)
    txt(`${m}/${ano}`, A4.l - M - 50, y, 14, negrito)
    y -= 18
    txt(empresa, M, y, 9)
    y -= 13
    txt(`Funcionário: ${d.nome}   ·   CPF: ${cpfFmt(d.cpf)}`, M, y, 9, negrito)
    y -= 13
    txt(`Horário: ${d.horario}`, M, y, 9)
    y -= 18
  }

  const COLS = [
    { t: 'Dia', x: M, w: 52 },
    { t: 'Marcações', x: M + 52, w: 250 },
    { t: 'Trab.', x: M + 302, w: 42 },
    { t: 'Prev.', x: M + 344, w: 42 },
    { t: 'Extra 50%', x: M + 386, w: 50 },
    { t: 'Extra 100%', x: M + 436, w: 52 },
    { t: 'Falta', x: M + 488, w: 35 },
  ]

  function titulos() {
    p.drawRectangle({
      x: M,
      y: y - 4,
      width: A4.l - 2 * M,
      height: 14,
      color: rgb(0.9, 0.96, 0.85),
    })
    for (const c of COLS) txt(c.t, c.x + 2, y, 7.5, negrito)
    y -= 15
  }

  cabecalho()
  titulos()

  for (const dia of d.dias) {
    if (y < M + 120) {
      p = pdf.addPage([A4.l, A4.a])
      y = A4.a - M
      cabecalho()
      titulos()
    }
    const sem = SEMANA[new Date(`${dia.data}T12:00:00Z`).getUTCDay()]
    const marcas = dia.batidas
      .map((b) =>
        b.desconsiderada
          ? `[${horaDaBatida(b.minutos)}]`
          : b.original
            ? horaDaBatida(b.minutos)
            : `${horaDaBatida(b.minutos)}*`,
      )
      .join('  ')
      .concat(
        dia.almocoPresumido > 0
          ? dia.faltaUmaAlmoco
            ? '  (falta uma batida do almoço)'
            : '  (sem batida do almoço)'
          : '',
      )
      .concat(dia.extraAlmoco > 0 ? `  +${hhmm(dia.extraAlmoco)} almoço**` : '')
      .concat(
        dia.antecipada > 0 && dia.previsto > 0 && dia.batidas.length > 1
          ? dia.antecipadaAprovada
            ? `  (antes do horário: extra aprovada)`
            : `  (antes do horário: não computado)`
          : '',
      )
    txt(`${formatarData(dia.data).slice(0, 5)} ${sem}`, COLS[0].x + 2, y)
    txt(
      marcas || (dia.feriado ? 'Feriado' : dia.previsto ? 'Sem marcação' : ''),
      COLS[1].x + 2,
      y,
      8,
      normal,
      marcas ? rgb(0, 0, 0) : cinza,
    )
    txt(zero(dia.trabalhado), COLS[2].x + 2, y)
    txt(zero(dia.previsto), COLS[3].x + 2, y)
    txt(zero(dia.extra50), COLS[4].x + 2, y)
    txt(zero(dia.extra100), COLS[5].x + 2, y)
    txt(zero(dia.falta), COLS[6].x + 2, y)
    p.drawLine({
      start: { x: M, y: y - 4 },
      end: { x: A4.l - M, y: y - 4 },
      thickness: 0.4,
      color: borda,
    })
    y -= 13
  }

  const t = totalizar(d.dias)
  y -= 4
  txt('Totais', COLS[0].x + 2, y, 8, negrito)
  txt(hhmm(t.trabalhado), COLS[2].x + 2, y, 8, negrito)
  txt(hhmm(t.previsto), COLS[3].x + 2, y, 8, negrito)
  txt(hhmm(t.extra50), COLS[4].x + 2, y, 8, negrito)
  txt(hhmm(t.extra100), COLS[5].x + 2, y, 8, negrito)
  txt(hhmm(t.falta), COLS[6].x + 2, y, 8, negrito)
  y -= 16
  txt(
    '* horário incluído por ajuste   ·   [ ] marcação desconsiderada por ajuste   ·   ** não almoçou (extra anotada)',
    M,
    y,
    7,
    normal,
    cinza,
  )

  y -= 10
  txt(
    'Sem batida do almoço (ou só uma): descontado o intervalo do horário acima (pré-assinalação, CLT art. 74, § 2º). Não gera marcação.',
    M,
    y,
    7,
    normal,
    cinza,
  )

  y -= 10
  txt(
    'Antes do horário: a jornada conta da entrada prevista (chegada antecipada sem trabalho, CLT art. 4º, § 2º), salvo extra aprovada.',
    M,
    y,
    7,
    normal,
    cinza,
  )

  y -= 40
  const meio = A4.l / 2
  p.drawLine({ start: { x: M, y }, end: { x: meio - 20, y }, thickness: 0.6 })
  p.drawLine({ start: { x: meio + 20, y }, end: { x: A4.l - M, y }, thickness: 0.6 })
  txt(d.nome, M, y - 11, 8)
  txt('Empregador', meio + 20, y - 11, 8)
  txt('Declaro que conferi as marcações acima.', M, y - 22, 7, normal, cinza)

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}
