import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'

import { textoSeguro } from '@/features/os/pdf/gerarPdfOs'
import { recursosPdf } from '@/features/propostas/pdf/gerarPdfProposta'
import { formatarReais } from '@/lib/dinheiro'
import { UNIDADE } from '@/lib/unidade'

import {
  assumidaPor,
  maisRecentesPrimeiro,
  motoristaSuposto,
  multaNic,
  multaResolvida,
  nomeDoVeiculo,
  responsavelDaMulta,
  situacaoDoPrazo,
  valorAPagar,
  type Multa,
} from './api'

/*
 * PDF das multas escolhidas na aba Multas, para mandar ao motorista: cada multa num
 * quadro com o veículo, a data e a hora, a infração completa, o local, o valor, os
 * pontos, a situação no Detran, o prazo de indicar o condutor e o motorista suposto
 * (o escrito à mão ou o da agenda do dia). Várias páginas quando precisa.
 * Multa já indicada: o técnico responsável (quem paga) e, se for outra pessoa, quem assumiu.
 * Multa que não pode ser indicada: a multa + a NIC (o dobro). No fim, o total a pagar por técnico.
 */

const A4 = { largura: 595.28, altura: 841.89 }
const M = 44
const LARGURA = A4.largura - M * 2
const PAD = 12
const RODAPE = 70

const hex = (h: string) =>
  rgb(
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  )

const COR = {
  noite: hex('#0F2A0D'),
  escuro: hex('#1F4D1A'),
  verde: hex('#3E7B1F'),
  lima: hex('#A4D65E'),
  limaClaro: hex('#E6F4D2'),
  texto: hex('#1A2617'),
  suave: hex('#5B6657'),
  borda: hex('#D9E2D2'),
  perigo: hex('#C0392B'),
  alerta: hex('#B26A00'),
}

type Fontes = { normal: PDFFont; medio: PDFFont; negrito: PDFFont; extra: PDFFont }
type Linha = { rotulo: string; valor: string; cor?: RGB; negrito?: boolean }

const dataBr = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

export function nomeDoPdfMultas(multas: Multa[], hoje = new Date()) {
  const d = `${String(hoje.getDate()).padStart(2, '0')}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${hoje.getFullYear()}`
  const placas = [...new Set(multas.map((m) => m.veiculo?.sigla || m.veiculo?.placa))].filter(
    Boolean,
  )
  const quem = placas.length === 1 ? ` ${placas[0]}` : ''
  return `Multas${quem} ${d}.pdf`
}

export async function gerarPdfMultas(lista: Multa[], hoje = new Date()): Promise<Blob> {
  const conf = UNIDADE.proposta
  const multas = maisRecentesPrimeiro(lista)
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(nomeDoPdfMultas(multas, hoje).replace(/\.pdf$/, ''))
  pdf.setAuthor(conf.empresa)
  const [normal, medio, negrito, extra, logoBytes] = await recursosPdf()
  const f: Fontes = {
    normal: await pdf.embedFont(normal, { subset: true }),
    medio: await pdf.embedFont(medio, { subset: true }),
    negrito: await pdf.embedFont(negrito, { subset: true }),
    extra: await pdf.embedFont(extra, { subset: true }),
  }
  const logo = await pdf.embedPng(logoBytes)

  let p!: PDFPage
  let y = 0
  const novaPagina = (primeira: boolean) => {
    p = pdf.addPage([A4.largura, A4.altura])
    p.drawRectangle({ x: 0, y: A4.altura - 6, width: A4.largura, height: 6, color: COR.lima })
    const topo = A4.altura - 30
    const alturaLogo = primeira ? 46 : 30
    const larguraLogo = (logo.width / logo.height) * alturaLogo
    p.drawImage(logo, { x: M, y: topo - alturaLogo, width: larguraLogo, height: alturaLogo })
    if (primeira) {
      escrever(
        p,
        'MULTAS DE TRÂNSITO',
        A4.largura - M,
        topo - 18,
        18,
        f.extra,
        COR.noite,
        'direita',
      )
      escrever(
        p,
        `${multas.length} multa${multas.length === 1 ? '' : 's'} · emitido em ${dataBr(isoDe(hoje))}`,
        A4.largura - M,
        topo - 34,
        9.5,
        f.medio,
        COR.suave,
        'direita',
      )
    }
    y = topo - alturaLogo - (primeira ? 22 : 16)
    rodape(p, f)
  }
  novaPagina(true)

  for (const m of multas) {
    const linhas = linhasDaMulta(m, hoje)
    const larguraValor = LARGURA - PAD * 2 - 118
    const blocos = linhas.map((l) => ({
      ...l,
      partes: quebrar(l.valor, l.negrito ? f.negrito : f.normal, 9.5, larguraValor),
    }))
    const titulo = nomeDoVeiculo(m)
    const altura =
      PAD + 18 + blocos.reduce((s, b) => s + Math.max(1, b.partes.length) * 13 + 3, 0) + PAD - 3
    if (y - altura < RODAPE) novaPagina(false)

    // Quadro da multa.
    p.drawRectangle({
      x: M,
      y: y - altura,
      width: LARGURA,
      height: altura,
      borderColor: COR.borda,
      borderWidth: 1,
      color: rgb(1, 1, 1),
    })
    p.drawRectangle({ x: M, y: y - altura, width: 4, height: altura, color: COR.verde })
    let yy = y - PAD - 11
    escrever(
      p,
      caber(titulo, f.extra, 12, LARGURA - PAD * 2 - 150),
      M + PAD + 4,
      yy,
      12,
      f.extra,
      COR.noite,
    )
    escrever(
      p,
      `${dataBr(m.data_infracao)}${m.hora ? ` às ${m.hora}` : ''}`,
      A4.largura - M - PAD,
      yy,
      11,
      f.negrito,
      COR.escuro,
      'direita',
    )
    yy -= 18
    for (const b of blocos) {
      escrever(p, b.rotulo, M + PAD + 4, yy, 8.5, f.negrito, COR.suave)
      const partes = b.partes.length ? b.partes : ['']
      for (const parte of partes) {
        escrever(
          p,
          parte,
          M + PAD + 118,
          yy,
          9.5,
          b.negrito ? f.negrito : f.normal,
          b.cor ?? COR.texto,
        )
        yy -= 13
      }
      yy -= 3
    }
    y -= altura + 12
  }

  // Total a pagar, por técnico responsável (a conta vai para quem dirigia, não para quem
  // assumiu). Só as multas com valor.
  const porTecnico = new Map<string, number>()
  for (const m of multas) {
    const v = valorAPagar(m)
    if (!v) continue
    const quem =
      responsavelDaMulta(m) ||
      (multaNic(m) ? 'Multa por não indicar o condutor (empresa)' : 'Motorista não identificado')
    porTecnico.set(quem, Math.round(((porTecnico.get(quem) ?? 0) + v) * 100) / 100)
  }
  if (porTecnico.size) {
    const linhasTotal = [...porTecnico.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
    const total = Math.round(linhasTotal.reduce((s, [, v]) => s + v, 0) * 100) / 100
    const mostrarGeral = linhasTotal.length > 1
    const altura = PAD * 2 + 16 + linhasTotal.length * 15 + (mostrarGeral ? 20 : 0)
    if (y - altura < RODAPE) novaPagina(false)
    p.drawRectangle({
      x: M,
      y: y - altura,
      width: LARGURA,
      height: altura,
      color: COR.limaClaro,
      borderColor: COR.verde,
      borderWidth: 1,
    })
    let yy = y - PAD - 11
    escrever(p, 'TOTAL A PAGAR', M + PAD + 4, yy, 11, f.extra, COR.noite)
    yy -= 18
    for (const [quem, v] of linhasTotal) {
      escrever(
        p,
        caber(`Técnico responsável: ${quem}`, f.medio, 10, LARGURA - 160),
        M + PAD + 4,
        yy,
        10,
        f.medio,
        COR.texto,
      )
      escrever(p, formatarReais(v), A4.largura - M - PAD, yy, 10.5, f.negrito, COR.noite, 'direita')
      yy -= 15
    }
    if (mostrarGeral) {
      yy -= 5
      escrever(p, 'Total geral', M + PAD + 4, yy, 10.5, f.negrito, COR.noite)
      escrever(p, formatarReais(total), A4.largura - M - PAD, yy, 11, f.extra, COR.noite, 'direita')
    }
    y -= altura + 12
  }

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

function linhasDaMulta(m: Multa, hoje: Date): Linha[] {
  const motorista = motoristaSuposto(m)
  const prazo = situacaoDoPrazo(m, hoje)
  const linhas: Linha[] = [
    { rotulo: 'INFRAÇÃO', valor: m.descricao || 'Sem descrição', negrito: true },
  ]
  if (m.codigo_infracao) linhas.push({ rotulo: 'CÓDIGO', valor: m.codigo_infracao })
  if (m.local) linhas.push({ rotulo: 'LOCAL', valor: m.local })
  const valor = [
    m.valor ? formatarReais(m.valor) : 'Ainda sem valor',
    m.pontuacao ? `${m.pontuacao} pontos na CNH` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  linhas.push({ rotulo: 'VALOR', valor, negrito: true })
  const pagar = valorAPagar(m)
  if (m.nao_indicavel_em && m.valor && pagar) {
    linhas.push({
      rotulo: 'VALOR A PAGAR',
      valor: `${formatarReais(m.valor)} + ${formatarReais(m.valor * 2)} (NIC, o dobro: não pode ser indicada) = ${formatarReais(pagar)}`,
      negrito: true,
      cor: COR.perigo,
    })
  }
  if (m.situacao) linhas.push({ rotulo: 'SITUAÇÃO NO DETRAN', valor: m.situacao })
  if (m.serie) linhas.push({ rotulo: 'AUTO DE INFRAÇÃO', valor: m.serie })
  if (prazo.tipo === 'vencido' || prazo.tipo === 'urgente' || prazo.tipo === 'no-prazo') {
    const ate = `${prazo.estimado ? '~' : ''}${dataBr(prazo.ate)}${prazo.estimado ? ' (estimado)' : ''}`
    linhas.push({
      rotulo: 'INDICAR CONDUTOR',
      valor: prazo.tipo === 'vencido' ? `Prazo venceu em ${ate}` : `Até ${ate}`,
      cor:
        prazo.tipo === 'vencido' ? COR.perigo : prazo.tipo === 'urgente' ? COR.alerta : undefined,
      negrito: prazo.tipo !== 'no-prazo',
    })
  } else if (prazo.tipo === 'indicado') {
    linhas.push({ rotulo: 'INDICAÇÃO', valor: `Indicada em ${dataBr(m.indicado_em)}` })
  } else if (prazo.tipo === 'nao-indicavel') {
    linhas.push({
      rotulo: 'INDICAÇÃO',
      valor: 'Não é possível indicar: o técnico paga a multa + a NIC (o dobro)',
      negrito: true,
      cor: COR.perigo,
    })
  }
  if (multaResolvida(m)) {
    linhas.push({
      rotulo: 'TÉCNICO RESPONSÁVEL',
      valor: responsavelDaMulta(m) || 'Não identificado',
      negrito: true,
      cor: COR.noite,
    })
    const outro = assumidaPor(m)
    if (outro) linhas.push({ rotulo: 'QUEM ASSUMIU', valor: outro })
    return linhas
  }
  if (multaNic(m) && motorista.origem === 'nenhum') {
    linhas.push({
      rotulo: 'MOTORISTA',
      valor: 'Multa por não indicar o condutor, imposta à empresa',
      cor: COR.suave,
    })
    return linhas
  }
  linhas.push({
    rotulo: 'MOTORISTA',
    valor:
      motorista.origem === 'nenhum'
        ? 'Não identificado'
        : `${motorista.nome}${motorista.origem === 'agenda' ? ' (pela agenda do dia)' : ''}`,
    negrito: motorista.origem !== 'nenhum',
    cor: motorista.origem === 'nenhum' ? COR.suave : COR.noite,
  })
  return linhas
}

const isoDe = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Quebra o texto em linhas que cabem na largura. */
function quebrar(t: string, fonte: PDFFont, tamanho: number, largura: number): string[] {
  const palavras = textoSeguro(t).split(/\s+/).filter(Boolean)
  const linhas: string[] = []
  let atual = ''
  for (const w of palavras) {
    const tentativa = atual ? `${atual} ${w}` : w
    if (atual && fonte.widthOfTextAtSize(tentativa, tamanho) > largura) {
      linhas.push(atual)
      atual = w
    } else atual = tentativa
  }
  if (atual) linhas.push(atual)
  return linhas.map((l) => caber(l, fonte, tamanho, largura))
}

function rodape(p: PDFPage, f: Fontes) {
  const conf = UNIDADE.proposta
  let y = 26 + (conf.rodape.length - 1) * 9
  p.drawLine({
    start: { x: M, y: y + 22 },
    end: { x: A4.largura - M, y: y + 22 },
    thickness: 0.7,
    color: COR.verde,
  })
  escrever(p, conf.empresa, A4.largura / 2, y + 10, 8.5, f.negrito, COR.noite, 'centro')
  for (const l of conf.rodape) {
    escrever(
      p,
      caber(l, f.normal, 7, A4.largura - 60),
      A4.largura / 2,
      y,
      7,
      f.normal,
      COR.suave,
      'centro',
    )
    y -= 9
  }
}

function escrever(
  p: PDFPage,
  t: string,
  x: number,
  y: number,
  tamanho: number,
  fonte: PDFFont,
  cor: RGB,
  alinhar: 'esquerda' | 'direita' | 'centro' = 'esquerda',
) {
  const s = textoSeguro(t)
  const w = fonte.widthOfTextAtSize(s, tamanho)
  const x0 = alinhar === 'direita' ? x - w : alinhar === 'centro' ? x - w / 2 : x
  p.drawText(s, { x: x0, y, size: tamanho, font: fonte, color: cor })
}

function caber(t: string, fonte: PDFFont, tamanho: number, largura: number) {
  let s = textoSeguro(t)
  if (fonte.widthOfTextAtSize(s, tamanho) <= largura) return s
  while (s.length > 1 && fonte.widthOfTextAtSize(`${s}...`, tamanho) > largura) s = s.slice(0, -1)
  return `${s}...`
}
