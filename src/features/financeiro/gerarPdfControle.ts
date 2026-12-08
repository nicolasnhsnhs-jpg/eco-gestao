import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib'

import { textoSeguro } from '@/features/os/pdf/gerarPdfOs'
import { recursosPdf } from '@/features/propostas/pdf/gerarPdfProposta'
import { formatarDataHora } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { UNIDADE } from '@/lib/unidade'

import {
  nomeDoMes,
  textoObservacoes,
  type LinhaControle,
  type TotaisControle,
} from './controleContratos'
import { formatarValorPlanilha } from './planilhaFaturamento'

/*
 * PDF do controle de contratos, para imprimir e bater à mão: A4 deitado, o cabeçalho
 * da tabela em cada página, linhas altas (dá para escrever ao lado), as observações
 * em até duas linhas e um quadradinho "Conf." em cada linha (marcado quando já foi
 * conferido no sistema). No fim, a soma e quantos estão sem nota.
 */

export type DadosPdfControle = {
  mes: string
  linhas: LinhaControle[]
  totais: TotaisControle
}

const PAGINA = { largura: 841.89, altura: 595.28 }
const M = 24
const ALTURA_LINHA = 17
const TAMANHO = 7
const PAD = 3

const hex = (h: string) =>
  rgb(
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  )

const COR = {
  escuro: hex('#1F4D1A'),
  verde: hex('#3E7B1F'),
  limaClaro: hex('#E9F5D6'),
  zebra: hex('#F5F8F1'),
  texto: hex('#1E2A1C'),
  suave: hex('#55624F'),
  borda: hex('#C9D4C0'),
  alerta: hex('#B45309'),
  branco: rgb(1, 1, 1),
}

type Alinhar = 'e' | 'd' | 'c'
type Coluna = { titulo: string; largura: number; alinhar: Alinhar }

const COLUNAS: Coluna[] = [
  { titulo: 'N°', largura: 18, alinhar: 'd' },
  { titulo: 'CNPJ', largura: 74, alinhar: 'e' },
  { titulo: 'Cliente (razão social)', largura: 196, alinhar: 'e' },
  { titulo: 'N° Boleto', largura: 48, alinhar: 'e' },
  { titulo: 'N° NFe', largura: 36, alinhar: 'd' },
  { titulo: 'Serviços', largura: 64, alinhar: 'e' },
  { titulo: 'Vcto', largura: 26, alinhar: 'c' },
  { titulo: 'Valor bruto', largura: 50, alinhar: 'd' },
  { titulo: 'Líquido NFe', largura: 50, alinhar: 'd' },
  { titulo: 'Observações', largura: 212, alinhar: 'e' },
  { titulo: 'OK', largura: 20, alinhar: 'c' },
]
const LARGURA = COLUNAS.reduce((s, c) => s + c.largura, 0)
const X0 = (PAGINA.largura - LARGURA) / 2
const XS = COLUNAS.reduce<number[]>(
  (xs, _c, i) => [...xs, i ? xs[i - 1] + COLUNAS[i - 1].largura : X0],
  [],
)

type Fontes = { normal: PDFFont; negrito: PDFFont; extra: PDFFont }

function caber(texto: string, fonte: PDFFont, tamanho: number, largura: number): string {
  const t = textoSeguro(texto)
  if (fonte.widthOfTextAtSize(t, tamanho) <= largura) return t
  let corte = t
  while (corte.length > 1 && fonte.widthOfTextAtSize(`${corte}...`, tamanho) > largura)
    corte = corte.slice(0, -1)
  return `${corte.trimEnd()}...`
}

/** Quebra em até `max` linhas (a última cortada com "..."). */
function quebrar(texto: string, fonte: PDFFont, tamanho: number, largura: number, max: number) {
  const palavras = textoSeguro(texto).split(/\s+/).filter(Boolean)
  const linhas: string[] = []
  let atual = ''
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p
    if (fonte.widthOfTextAtSize(teste, tamanho) <= largura) atual = teste
    else {
      if (atual) linhas.push(atual)
      atual = p
    }
  }
  if (atual) linhas.push(atual)
  if (linhas.length <= max) return linhas
  const resto = linhas.slice(max - 1).join(' ')
  return [...linhas.slice(0, max - 1), caber(resto, fonte, tamanho, largura)]
}

function escrever(
  p: PDFPage,
  texto: string,
  coluna: number,
  y: number,
  fonte: PDFFont,
  tamanho = TAMANHO,
  cor = COR.texto,
) {
  const c = COLUNAS[coluna]
  const t = caber(texto, fonte, tamanho, c.largura - PAD * 2)
  const w = fonte.widthOfTextAtSize(t, tamanho)
  const x =
    c.alinhar === 'd'
      ? XS[coluna] + c.largura - PAD - w
      : c.alinhar === 'c'
        ? XS[coluna] + (c.largura - w) / 2
        : XS[coluna] + PAD
  p.drawText(t, { x, y, size: tamanho, font: fonte, color: cor })
}

export async function gerarPdfControle(d: DadosPdfControle): Promise<Blob> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const titulo = `CONTROLE DE CONTRATOS - MÊS REFERÊNCIA: ${nomeDoMes(d.mes)}`
  pdf.setTitle(titulo)
  pdf.setAuthor(UNIDADE.proposta.empresa)
  const [normal, , negrito, extra, logoBytes] = await recursosPdf()
  const f: Fontes = {
    normal: await pdf.embedFont(normal, { subset: true }),
    negrito: await pdf.embedFont(negrito, { subset: true }),
    extra: await pdf.embedFont(extra, { subset: true }),
  }
  const logo = await pdf.embedPng(logoBytes)
  const gerado = `Gerado em ${formatarDataHora(new Date())}`

  const paginas: PDFPage[] = []
  let p!: PDFPage
  let y = 0
  const rodape = M + 12

  function cabecalhoTabela() {
    const h = 14
    p.drawRectangle({ x: X0, y: y - h, width: LARGURA, height: h, color: COR.escuro })
    COLUNAS.forEach((c, i) => escrever(p, c.titulo, i, y - h + 4.5, f.negrito, 6.5, COR.branco))
    y -= h
  }

  function novaPagina() {
    p = pdf.addPage([PAGINA.largura, PAGINA.altura])
    paginas.push(p)
    y = PAGINA.altura - M
    if (paginas.length === 1) {
      const alturaLogo = 28
      const larguraLogo = (logo.width / logo.height) * alturaLogo
      p.drawImage(logo, { x: X0, y: y - alturaLogo, width: larguraLogo, height: alturaLogo })
      p.drawText(textoSeguro(titulo), {
        x: X0 + larguraLogo + 12,
        y: y - 13,
        size: 13,
        font: f.extra,
        color: COR.escuro,
      })
      p.drawText(
        textoSeguro(
          `${d.totais.linhas} contrato(s) · ${d.totais.emitidas} nota(s) emitida(s) · ${d.totais.pendentes} sem nota · em ordem alfabética pela razão social`,
        ),
        { x: X0 + larguraLogo + 12, y: y - 25, size: 7.5, font: f.normal, color: COR.suave },
      )
      p.drawText(gerado, {
        x: X0 + LARGURA - f.normal.widthOfTextAtSize(gerado, 7),
        y: y - 13,
        size: 7,
        font: f.normal,
        color: COR.suave,
      })
      y -= alturaLogo + 10
    } else {
      p.drawText(textoSeguro(titulo), {
        x: X0,
        y: y - 9,
        size: 8,
        font: f.negrito,
        color: COR.escuro,
      })
      y -= 14
    }
    cabecalhoTabela()
  }

  novaPagina()

  d.linhas.forEach((l, i) => {
    if (y - ALTURA_LINHA < rodape) novaPagina()
    const topo = y
    const base = y - ALTURA_LINHA
    if (i % 2 === 1)
      p.drawRectangle({ x: X0, y: base, width: LARGURA, height: ALTURA_LINHA, color: COR.zebra })
    const meio = base + (ALTURA_LINHA - TAMANHO) / 2 + 1

    escrever(p, String(i + 1), 0, meio, f.normal, TAMANHO, COR.suave)
    escrever(p, l.cnpj, 1, meio, f.normal, 6.5)

    // Cliente e, logo depois, as retenções em laranja (como o "(4,65%)" da planilha).
    const larguraCliente = COLUNAS[2].largura - PAD * 2
    const imp = l.impostos ? ` ${textoSeguro(l.impostos)}` : ''
    const larguraImp = f.negrito.widthOfTextAtSize(imp, 6.5)
    const nome = caber(l.cliente, f.negrito, TAMANHO, larguraCliente - larguraImp)
    p.drawText(nome, { x: XS[2] + PAD, y: meio, size: TAMANHO, font: f.negrito, color: COR.texto })
    if (imp)
      p.drawText(imp, {
        x: XS[2] + PAD + f.negrito.widthOfTextAtSize(nome, TAMANHO),
        y: meio,
        size: 6.5,
        font: f.negrito,
        color: COR.alerta,
      })

    escrever(p, l.boleto, 3, meio, f.normal)
    if (l.substituidaPor != null) escrever(p, l.nfe, 4, meio, f.negrito, TAMANHO, COR.suave)
    else if (l.notaId && !l.pendente) escrever(p, l.nfe, 4, meio, f.negrito)
    else escrever(p, l.notaId ? 'Rascunho' : 'Sem nota', 4, meio, f.negrito, 6, COR.alerta)
    escrever(p, l.servicos, 5, meio, f.normal)
    escrever(p, l.vencimento, 6, meio, f.normal)
    escrever(p, formatarValorPlanilha(l.bruto), 7, meio, f.negrito)
    escrever(p, l.liquido == null ? '' : formatarValorPlanilha(l.liquido), 8, meio, f.normal)

    const obs = quebrar(textoObservacoes(l), f.normal, 6, COLUNAS[9].largura - PAD * 2, 2)
    obs.forEach((linha, j) =>
      p.drawText(linha, {
        x: XS[9] + PAD,
        y: obs.length === 1 ? meio : topo - 7 - j * 7,
        size: 6,
        font: f.normal,
        color: COR.texto,
      }),
    )

    // Quadradinho para marcar à mão (já marcado se conferido no sistema).
    const lado = 8
    const xq = XS[10] + (COLUNAS[10].largura - lado) / 2
    const yq = base + (ALTURA_LINHA - lado) / 2
    p.drawRectangle({
      x: xq,
      y: yq,
      width: lado,
      height: lado,
      borderColor: COR.suave,
      borderWidth: 0.7,
    })
    if (l.conferido) {
      p.drawLine({
        start: { x: xq + 1.5, y: yq + 4 },
        end: { x: xq + 3.5, y: yq + 1.8 },
        thickness: 1.2,
        color: COR.verde,
      })
      p.drawLine({
        start: { x: xq + 3.5, y: yq + 1.8 },
        end: { x: xq + 7, y: yq + 6.8 },
        thickness: 1.2,
        color: COR.verde,
      })
    }

    p.drawLine({
      start: { x: X0, y: base },
      end: { x: X0 + LARGURA, y: base },
      thickness: 0.4,
      color: COR.borda,
    })
    y = base
  })

  // Soma.
  if (y - 16 < rodape) novaPagina()
  p.drawRectangle({ x: X0, y: y - 16, width: LARGURA, height: 16, color: COR.limaClaro })
  const meio = y - 16 + 5.5
  p.drawText(
    textoSeguro(`${d.totais.linhas} contrato(s) · ${d.totais.pendentes} sem nota emitida`),
    {
      x: X0 + PAD,
      y: meio,
      size: TAMANHO,
      font: f.negrito,
      color: COR.escuro,
    },
  )
  escrever(p, formatarValorPlanilha(d.totais.bruto), 7, meio, f.negrito, TAMANHO, COR.escuro)
  escrever(p, formatarValorPlanilha(d.totais.liquido), 8, meio, f.negrito, TAMANHO, COR.escuro)
  const total = `Bruto ${formatarReais(d.totais.bruto)} · Líquido das notas ${formatarReais(d.totais.liquido)}`
  escrever(p, total, 9, meio, f.normal, 6.5, COR.escuro)

  paginas.forEach((pg, i) => {
    const esquerda = caber(`${UNIDADE.proposta.empresa} - ${titulo}`, f.normal, 6.5, 520)
    pg.drawText(esquerda, { x: X0, y: M - 4, size: 6.5, font: f.normal, color: COR.suave })
    const pag = `Página ${i + 1} de ${paginas.length}`
    pg.drawText(pag, {
      x: X0 + LARGURA - f.normal.widthOfTextAtSize(pag, 6.5),
      y: M - 4,
      size: 6.5,
      font: f.normal,
      color: COR.suave,
    })
  })

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}
