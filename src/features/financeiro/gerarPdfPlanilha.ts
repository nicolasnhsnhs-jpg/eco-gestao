import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'

import { textoSeguro } from '@/features/os/pdf/gerarPdfOs'
import { recursosPdf } from '@/features/propostas/pdf/gerarPdfProposta'
import { formatarData, formatarDataHora } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { UNIDADE } from '@/lib/unidade'

import {
  formatarPercentual,
  formatarValorPlanilha,
  type LinhaPlanilha,
  type TotaisPlanilha,
} from './planilhaFaturamento'

/*
 * PDF da planilha de faturamento (Financeiro > Planilha): A4 deitado, as mesmas
 * colunas da tela, cabeçalho da tabela repetido em cada página, a linha de soma e o
 * quadro de totais (Faturado, Recebidos, Em aberto, Impostos) no fim.
 */

export type DadosPdfPlanilha = {
  titulo: string
  tipo: 'todos' | 'contrato' | 'avulsa'
  linhas: LinhaPlanilha[]
  totais: TotaisPlanilha
}

const PAGINA = { largura: 841.89, altura: 595.28 }
const M = 24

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
  borda: hex('#D9E2D2'),
  alerta: hex('#B45309'),
  perigo: hex('#B91C1C'),
  branco: rgb(1, 1, 1),
}

type Alinhamento = 'e' | 'd' | 'c'
type Coluna = {
  titulo: string
  largura: number
  alinhar: Alinhamento
  valor: (l: LinhaPlanilha) => string
  negrito?: boolean
}

const COLUNAS: Coluna[] = [
  { titulo: 'Nº NF', largura: 24, alinhar: 'd', valor: (l) => l.numero, negrito: true },
  { titulo: 'Cliente (razão social)', largura: 112, alinhar: 'e', valor: (l) => l.cliente },
  { titulo: 'Serviço', largura: 50, alinhar: 'e', valor: (l) => l.servico },
  { titulo: 'Emissão', largura: 40, alinhar: 'c', valor: (l) => formatarData(l.emissao) },
  {
    titulo: 'Valor bruto',
    largura: 44,
    alinhar: 'd',
    valor: (l) => formatarValorPlanilha(l.bruto),
    negrito: true,
  },
  { titulo: 'Cidade', largura: 60, alinhar: 'e', valor: (l) => l.cidade },
  { titulo: 'INSS', largura: 32, alinhar: 'd', valor: (l) => formatarValorPlanilha(l.inss) },
  { titulo: '%', largura: 22, alinhar: 'd', valor: (l) => formatarPercentual(l.pInss) },
  { titulo: 'ISSQN', largura: 32, alinhar: 'd', valor: (l) => formatarValorPlanilha(l.iss) },
  { titulo: '%', largura: 20, alinhar: 'd', valor: (l) => formatarPercentual(l.pIss) },
  { titulo: 'PCC', largura: 34, alinhar: 'd', valor: (l) => formatarValorPlanilha(l.pcc) },
  { titulo: '%', largura: 24, alinhar: 'd', valor: (l) => formatarPercentual(l.pPcc) },
  { titulo: 'IR', largura: 30, alinhar: 'd', valor: (l) => formatarValorPlanilha(l.ir) },
  { titulo: '%', largura: 20, alinhar: 'd', valor: (l) => formatarPercentual(l.pIr) },
  {
    titulo: 'Valor líquido',
    largura: 44,
    alinhar: 'd',
    valor: (l) => formatarValorPlanilha(l.liquido),
    negrito: true,
  },
  { titulo: 'Tipo', largura: 36, alinhar: 'e', valor: (l) => l.tipo },
  { titulo: 'Cobrança', largura: 44, alinhar: 'e', valor: (l) => l.cobranca },
  { titulo: 'Vcto', largura: 40, alinhar: 'c', valor: (l) => formatarData(l.vencimento) },
  { titulo: 'Pagamento', largura: 40, alinhar: 'c', valor: (l) => formatarData(l.pagamento) },
  {
    titulo: 'Situação',
    largura: 38,
    alinhar: 'c',
    valor: (l) =>
      l.substituidaPor !== null
        ? `Subst.${l.substituidaPor ? ` NF ${l.substituidaPor}` : ''}`
        : l.situacao,
  },
]

const TAMANHO = 6
const ALTURA_LINHA = 12
const PAD = 2.5

type Fontes = { normal: PDFFont; negrito: PDFFont; extra: PDFFont }

/** Corta o texto com "..." para caber na largura. */
function caber(texto: string, fonte: PDFFont, tamanho: number, largura: number): string {
  const t = textoSeguro(texto)
  if (fonte.widthOfTextAtSize(t, tamanho) <= largura) return t
  let corte = t
  while (corte.length > 1 && fonte.widthOfTextAtSize(`${corte}...`, tamanho) > largura)
    corte = corte.slice(0, -1)
  return `${corte.trimEnd()}...`
}

function escrever(
  p: PDFPage,
  texto: string,
  x: number,
  y: number,
  largura: number,
  alinhar: Alinhamento,
  fonte: PDFFont,
  tamanho: number,
  cor = COR.texto,
) {
  const t = caber(texto, fonte, tamanho, largura - PAD * 2)
  const w = fonte.widthOfTextAtSize(t, tamanho)
  const xi =
    alinhar === 'd' ? x + largura - PAD - w : alinhar === 'c' ? x + (largura - w) / 2 : x + PAD
  p.drawText(t, { x: xi, y, size: tamanho, font: fonte, color: cor })
}

export async function gerarPdfPlanilha(d: DadosPdfPlanilha): Promise<Blob> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`Planilha de faturamento - ${d.titulo}`)
  pdf.setAuthor(UNIDADE.proposta.empresa)
  const [normal, , negrito, extra, logoBytes] = await recursosPdf()
  const f: Fontes = {
    normal: await pdf.embedFont(normal, { subset: true }),
    negrito: await pdf.embedFont(negrito, { subset: true }),
    extra: await pdf.embedFont(extra, { subset: true }),
  }
  const logo = await pdf.embedPng(logoBytes)
  const larguraTabela = COLUNAS.reduce((s, c) => s + c.largura, 0)
  const x0 = (PAGINA.largura - larguraTabela) / 2
  const gerado = `Gerado em ${formatarDataHora(new Date())}`
  const subtitulo =
    d.tipo === 'contrato'
      ? 'Só notas de contrato'
      : d.tipo === 'avulsa'
        ? 'Só notas avulsas'
        : 'Notas de contrato e avulsas'

  const paginas: PDFPage[] = []
  let p!: PDFPage
  let y = 0

  function cabecalhoTabela() {
    p.drawRectangle({
      x: x0,
      y: y - ALTURA_LINHA - 2,
      width: larguraTabela,
      height: ALTURA_LINHA + 2,
      color: COR.escuro,
    })
    let x = x0
    for (const c of COLUNAS) {
      escrever(
        p,
        c.titulo,
        x,
        y - ALTURA_LINHA + 2,
        c.largura,
        c.alinhar,
        f.negrito,
        5.6,
        COR.branco,
      )
      x += c.largura
    }
    y -= ALTURA_LINHA + 2
  }

  function novaPagina(comCabecalho = true) {
    p = pdf.addPage([PAGINA.largura, PAGINA.altura])
    paginas.push(p)
    y = PAGINA.altura - M
    if (paginas.length === 1) desenharTopo(p, logo, f, d.titulo, subtitulo, gerado, x0, y)
    y -= paginas.length === 1 ? 44 : 6
    if (comCabecalho) cabecalhoTabela()
  }

  novaPagina()
  const rodape = M + 14

  d.linhas.forEach((l, i) => {
    if (y - ALTURA_LINHA < rodape) novaPagina()
    if (i % 2 === 1)
      p.drawRectangle({
        x: x0,
        y: y - ALTURA_LINHA,
        width: larguraTabela,
        height: ALTURA_LINHA,
        color: COR.zebra,
      })
    let x = x0
    for (const c of COLUNAS) {
      const cor =
        l.substituidaPor !== null
          ? COR.suave
          : c.titulo === 'Situação'
            ? l.situacao === 'Pago'
              ? COR.verde
              : l.situacao === 'Vencida'
                ? COR.perigo
                : COR.alerta
            : c.titulo === '%'
              ? COR.suave
              : COR.texto
      const fonte = c.negrito || c.titulo === 'Situação' ? f.negrito : f.normal
      escrever(p, c.valor(l), x, y - ALTURA_LINHA + 3.5, c.largura, c.alinhar, fonte, TAMANHO, cor)
      x += c.largura
    }
    p.drawLine({
      start: { x: x0, y: y - ALTURA_LINHA },
      end: { x: x0 + larguraTabela, y: y - ALTURA_LINHA },
      thickness: 0.3,
      color: COR.borda,
    })
    y -= ALTURA_LINHA
  })

  // Linha de soma, logo abaixo das notas.
  if (y - ALTURA_LINHA - 2 < rodape) novaPagina()
  const t = d.totais
  p.drawRectangle({
    x: x0,
    y: y - ALTURA_LINHA - 2,
    width: larguraTabela,
    height: ALTURA_LINHA + 2,
    color: COR.limaClaro,
  })
  const somas: Record<number, string> = {
    4: formatarValorPlanilha(t.bruto),
    6: formatarValorPlanilha(t.inss),
    8: formatarValorPlanilha(t.iss),
    10: formatarValorPlanilha(t.pcc),
    12: formatarValorPlanilha(t.ir),
    14: formatarValorPlanilha(t.liquido),
  }
  let xs = x0
  COLUNAS.forEach((c, i) => {
    if (somas[i])
      escrever(
        p,
        somas[i],
        xs,
        y - ALTURA_LINHA + 2.5,
        c.largura,
        'd',
        f.negrito,
        TAMANHO,
        COR.escuro,
      )
    xs += c.largura
  })
  escrever(
    p,
    `${t.notas} nota(s)`,
    x0,
    y - ALTURA_LINHA + 2.5,
    COLUNAS.slice(0, 4).reduce((s, c) => s + c.largura, 0),
    'd',
    f.negrito,
    TAMANHO,
    COR.escuro,
  )
  y -= ALTURA_LINHA + 2

  // Quadro de totais (como no fim da planilha do Excel).
  const alturaQuadro = 62
  // Sem caber, vai para uma página nova, sem o cabeçalho da tabela.
  if (y - 14 - alturaQuadro < rodape) novaPagina(false)
  y -= 14
  const blocos: {
    titulo: string
    valor: string
    linhas: string[]
    cor?: ReturnType<typeof hex>
  }[] = [
    {
      titulo: 'FATURADO',
      valor: formatarReais(t.bruto),
      linhas: [
        `Contrato (${t.qtdContrato}): ${formatarReais(t.contrato)}`,
        `Avulso (${t.qtdAvulso}): ${formatarReais(t.avulso)}`,
      ],
    },
    {
      titulo: 'RECEBIDOS',
      valor: formatarReais(t.recebido),
      linhas: [`${t.qtdRecebido} nota(s), valor líquido`],
    },
    {
      titulo: 'EM ABERTO',
      valor: formatarReais(t.emAberto),
      linhas: [
        `${t.qtdEmAberto} nota(s), valor líquido`,
        ...(t.qtdVencido ? [`Vencidas (${t.qtdVencido}): ${formatarReais(t.vencido)}`] : []),
      ],
    },
    {
      titulo: 'IMPOSTOS RETIDOS',
      valor: formatarReais(t.impostos),
      linhas: ['INSS / ISSQN / PIS, COFINS, CSLL / IR'],
    },
  ]
  const espaco = 8
  const larguraBloco = (larguraTabela - espaco * (blocos.length - 1)) / blocos.length
  blocos.forEach((b, i) => {
    const x = x0 + i * (larguraBloco + espaco)
    p.drawRectangle({
      x,
      y: y - alturaQuadro,
      width: larguraBloco,
      height: alturaQuadro,
      borderColor: COR.borda,
      borderWidth: 0.8,
      color: COR.branco,
    })
    p.drawRectangle({ x, y: y - 3, width: larguraBloco, height: 3, color: COR.verde })
    p.drawText(b.titulo, { x: x + 8, y: y - 15, size: 7, font: f.negrito, color: COR.suave })
    p.drawText(textoSeguro(b.valor), {
      x: x + 8,
      y: y - 31,
      size: 13,
      font: f.extra,
      color: COR.escuro,
    })
    b.linhas.forEach((linha, j) =>
      p.drawText(caber(linha, f.normal, 7, larguraBloco - 16), {
        x: x + 8,
        y: y - 43 - j * 9,
        size: 7,
        font: f.normal,
        color: j === 1 && b.titulo === 'EM ABERTO' ? COR.perigo : COR.texto,
      }),
    )
  })

  // Rodapé de todas as páginas: empresa, período e "página x de y".
  paginas.forEach((pg, i) => {
    pg.drawText(
      caber(
        `${UNIDADE.proposta.empresa} - Planilha de faturamento - ${d.titulo}`,
        f.normal,
        6.5,
        500,
      ),
      {
        x: x0,
        y: M - 4,
        size: 6.5,
        font: f.normal,
        color: COR.suave,
      },
    )
    const pag = `Página ${i + 1} de ${paginas.length}`
    pg.drawText(pag, {
      x: x0 + larguraTabela - f.normal.widthOfTextAtSize(pag, 6.5),
      y: M - 4,
      size: 6.5,
      font: f.normal,
      color: COR.suave,
    })
  })

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

function desenharTopo(
  p: PDFPage,
  logo: PDFImage,
  f: Fontes,
  titulo: string,
  subtitulo: string,
  gerado: string,
  x0: number,
  y: number,
) {
  const alturaLogo = 30
  const larguraLogo = (logo.width / logo.height) * alturaLogo
  p.drawImage(logo, { x: x0, y: y - alturaLogo, width: larguraLogo, height: alturaLogo })
  const xt = x0 + larguraLogo + 12
  p.drawText(textoSeguro(`NOTAS FISCAIS - ${titulo}`), {
    x: xt,
    y: y - 13,
    size: 13,
    font: f.extra,
    color: COR.escuro,
  })
  p.drawText(textoSeguro(`Planilha de faturamento · ${subtitulo} · na ordem da numeração`), {
    x: xt,
    y: y - 25,
    size: 7.5,
    font: f.normal,
    color: COR.suave,
  })
  const larguraPagina = PAGINA.largura - x0 * 2
  p.drawText(gerado, {
    x: x0 + larguraPagina - f.normal.widthOfTextAtSize(gerado, 7),
    y: y - 13,
    size: 7,
    font: f.normal,
    color: COR.suave,
  })
  p.drawLine({
    start: { x: x0, y: y - alturaLogo - 6 },
    end: { x: x0 + larguraPagina, y: y - alturaLogo - 6 },
    thickness: 1,
    color: COR.verde,
  })
}
