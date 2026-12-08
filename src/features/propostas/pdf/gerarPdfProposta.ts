import fontkit from '@pdf-lib/fontkit'
import {
  degrees,
  PDFDocument,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from 'pdf-lib'

import { textoSeguro } from '@/features/os/pdf/gerarPdfOs'
import { celulaNegrito, linhaCabecalho, separarTabelas } from '@/lib/tabelaTexto'
import { UNIDADE } from '@/lib/unidade'

import type { DadosPdfProposta } from './dadosPdf'

/*
 * PDF da proposta comercial, no navegador com pdf-lib (como a OS e o certificado).
 * Segue o modelo das propostas em Word: A4 em pé, logo e serviços no alto, cliente
 * ("À …"), apresentação, seções numeradas com faixa verde-clara e o rodapé da
 * empresa em todas as páginas. O vendedor responsável fica no alto, abaixo da data.
 */

const A4 = { largura: 595.28, altura: 841.89 }
const M = 46
const LARGURA = A4.largura - M * 2
/** Onde o conteúdo termina (acima do rodapé). */
const BASE = 76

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
  link: hex('#1F5FAD'),
}

const T = 9.2
const ENTRELINHA = T * 1.42

type Fontes = { normal: PDFFont; medio: PDFFont; negrito: PDFFont; extra: PDFFont }
type Parte = { texto: string; negrito: boolean }

/** "Texto com **negrito**" → partes. */
export function partesRicas(t: string): Parte[] {
  const partes: Parte[] = []
  textoSeguro(t)
    .split('**')
    .forEach((pedaco, i) => {
      if (pedaco) partes.push({ texto: pedaco, negrito: i % 2 === 1 })
    })
  return partes
}

async function carregar(caminho: string) {
  return new Uint8Array(await (await fetch(caminho)).arrayBuffer())
}

// Fontes e logo ficam guardados: a prévia gera o PDF de novo a cada mudança.
let recursos: Promise<Uint8Array[]> | null = null
export function recursosPdf() {
  const pasta = '/certificados/fontes/PlusJakartaSans_'
  recursos ??= Promise.all([
    carregar(`${pasta}400Regular.ttf`),
    carregar(`${pasta}600SemiBold.ttf`),
    carregar(`${pasta}700Bold.ttf`),
    carregar(`${pasta}800ExtraBold.ttf`),
    carregar('/certificados/logo.png'),
  ]).catch((e) => {
    recursos = null
    throw e
  })
  return recursos
}

export async function gerarPdfProposta(d: DadosPdfProposta): Promise<Blob> {
  const conf = UNIDADE.proposta
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`Proposta ${d.numero ?? ''} - ${d.cliente.nome}`.trim())
  pdf.setAuthor(conf.empresa)
  const [normal, medio, negrito, extra, logoBytes] = await recursosPdf()
  const f: Fontes = {
    normal: await pdf.embedFont(normal, { subset: true }),
    medio: await pdf.embedFont(medio, { subset: true }),
    negrito: await pdf.embedFont(negrito, { subset: true }),
    extra: await pdf.embedFont(extra, { subset: true }),
  }
  const logo = await pdf.embedPng(logoBytes)

  // ---------------------------------------------------------------------------
  // Páginas e cursor
  // ---------------------------------------------------------------------------
  let p: PDFPage = pdf.addPage([A4.largura, A4.altura])
  let y = cabecalhoPrimeira(p, f, logo, d)

  function novaPagina() {
    p = pdf.addPage([A4.largura, A4.altura])
    y = cabecalhoContinuacao(p, f, logo, d)
  }
  /** Garante espaço para o que vem (senão passa para a próxima página). */
  function garantir(altura: number) {
    if (y - altura < BASE) novaPagina()
  }

  const fonteDe = (q: Parte) => (q.negrito ? f.negrito : f.normal)

  /**
   * Escreve um parágrafo com trechos em negrito, quebrando as linhas (e as páginas).
   * Justifica todas as linhas menos a última, quando pedido.
   */
  function rico(
    partes: Parte[],
    opcoes: {
      x?: number
      largura?: number
      tamanho?: number
      justificar?: boolean
      alinhar?: 'esquerda' | 'centro'
      cor?: RGB
      antesDaLinha?: (yLinha: number, primeira: boolean) => void
    } = {},
  ) {
    const x0 = opcoes.x ?? M
    const largura = opcoes.largura ?? LARGURA
    const t = opcoes.tamanho ?? T
    const entre = t * 1.42
    type Palavra = Parte[]
    const palavras: Palavra[] = []
    let colar = false
    for (const parte of partes) {
      for (const pedaco of parte.texto.split(/(\s+)/)) {
        if (pedaco === '') continue
        if (/^\s+$/.test(pedaco)) {
          colar = false
          continue
        }
        const novo = { texto: pedaco, negrito: parte.negrito }
        if (colar && palavras.length) palavras[palavras.length - 1].push(novo)
        else palavras.push([novo])
        colar = true
      }
    }
    if (!palavras.length) return
    const larguraDe = (w: Palavra) =>
      w.reduce((s, q) => s + fonteDe(q).widthOfTextAtSize(q.texto, t), 0)
    const espaco = f.normal.widthOfTextAtSize(' ', t)

    let linha: Palavra[] = []
    let ocupado = 0
    let primeira = true
    const escrever = (ultima: boolean) => {
      garantir(entre)
      const soma = linha.reduce((s, w) => s + larguraDe(w), 0)
      const vaos = linha.length - 1
      const folga = opcoes.justificar && !ultima && vaos > 0 ? (largura - soma) / vaos : espaco
      const larguraLinha = soma + vaos * folga
      let x = opcoes.alinhar === 'centro' ? x0 + (largura - larguraLinha) / 2 : x0
      opcoes.antesDaLinha?.(y - t, primeira)
      for (const w of linha) {
        for (const q of w) {
          p.drawText(q.texto, {
            x,
            y: y - t,
            size: t,
            font: fonteDe(q),
            color: opcoes.cor ?? (q.negrito ? COR.noite : COR.texto),
          })
          x += fonteDe(q).widthOfTextAtSize(q.texto, t)
        }
        x += folga
      }
      y -= entre
      linha = []
      ocupado = 0
      primeira = false
    }
    for (const w of palavras) {
      const extraW = (linha.length ? espaco : 0) + larguraDe(w)
      if (linha.length && ocupado + extraW > largura) escrever(false)
      ocupado += (linha.length ? espaco : 0) + larguraDe(w)
      linha.push(w)
    }
    if (linha.length) escrever(true)
  }

  /** Linha com marcador (✓ verde), com recuo. */
  function marcador(textoLinha: string, opcoes: { justificar?: boolean } = {}) {
    rico(partesRicas(textoLinha), {
      x: M + 16,
      largura: LARGURA - 16,
      justificar: opcoes.justificar,
      antesDaLinha: (yl, primeira) => {
        if (primeira) desenharVisto(p, M + 4, yl + 1)
      },
    })
  }

  /** Quebra o texto de uma célula em linhas que cabem na largura (palavra longa é cortada). */
  function quebrarCelula(texto: string, fonte: PDFFont, t: number, largura: number) {
    const linhas: string[] = []
    let atual = ''
    const cabe = (s: string) => fonte.widthOfTextAtSize(s, t) <= largura
    for (let palavra of texto.split(/\s+/).filter(Boolean)) {
      while (!cabe(palavra) && palavra.length > 1) {
        // Palavra maior que a coluna: corta onde couber.
        let n = palavra.length - 1
        while (n > 1 && !cabe(palavra.slice(0, n))) n--
        if (atual) linhas.push(atual)
        linhas.push(palavra.slice(0, n))
        atual = ''
        palavra = palavra.slice(n)
      }
      const junto = atual ? `${atual} ${palavra}` : palavra
      if (atual && !cabe(junto)) {
        linhas.push(atual)
        atual = palavra
      } else atual = junto
    }
    if (atual) linhas.push(atual)
    return linhas.length ? linhas : ['']
  }

  /** Tabela do escopo ("| a | b |" em cada linha): quadro com bordas, como no Word. */
  function tabela(linhas: string[][]) {
    const t = 7.6
    const entre = t * 1.3
    const pad = 3
    const sem = (c: string) =>
      textoSeguro(
        c
          .trim()
          .replace(/^\*\*([\s\S]*)\*\*$/, '$1')
          .replace(/\*\*/g, ''),
      )
    const fonte = (c: string) => (celulaNegrito(c) ? f.negrito : f.normal)
    const cheia = (l: string[]) => l.length === 1
    const colunas = Math.max(1, ...linhas.filter((l) => !cheia(l)).map((l) => l.length))
    const linhasT = linhas.map((l) =>
      cheia(l) && colunas > 1 ? l : Array.from({ length: colunas }, (_, c) => l[c] ?? ''),
    )

    // Largura de cada coluna pelo conteúdo: nunca menor que a maior palavra.
    const minimo = Array<number>(colunas).fill(14)
    const natural = Array<number>(colunas).fill(14)
    for (const l of linhasT) {
      if (cheia(l) && colunas > 1) continue
      l.forEach((c, i) => {
        const fo = fonte(c)
        const txt = sem(c)
        const maiorPalavra = Math.max(0, ...txt.split(/\s+/).map((w) => fo.widthOfTextAtSize(w, t)))
        minimo[i] = Math.max(minimo[i], Math.min(maiorPalavra, LARGURA / 3) + pad * 2)
        natural[i] = Math.max(natural[i], fo.widthOfTextAtSize(txt, t) + pad * 2)
      })
    }
    const soma = (v: number[]) => v.reduce((s, n) => s + n, 0)
    let larguras: number[]
    if (soma(natural) <= LARGURA) larguras = natural.map((n) => (n * LARGURA) / soma(natural))
    else if (soma(minimo) >= LARGURA) larguras = minimo.map((n) => (n * LARGURA) / soma(minimo))
    else {
      const sobra = LARGURA - soma(minimo)
      const quer = soma(natural.map((n, i) => n - minimo[i]))
      larguras = minimo.map((n, i) => n + (sobra * (natural[i] - n)) / quer)
    }

    const cabecalho: string[][] = []
    for (const l of linhasT) {
      if (!linhaCabecalho(l) || (cheia(l) && colunas > 1)) break
      cabecalho.push(l)
    }

    function desenharLinha(l: string[]) {
      const larg = cheia(l) && colunas > 1 ? [LARGURA] : larguras
      const quebradas = l.map((c, i) => quebrarCelula(sem(c), fonte(c), t, larg[i] - pad * 2))
      const altura = Math.max(...quebradas.map((q) => q.length)) * entre + pad * 2
      const ehCabecalho = linhaCabecalho(l)
      let x = M
      l.forEach((c, i) => {
        p.drawRectangle({
          x,
          y: y - altura,
          width: larg[i],
          height: altura,
          color: ehCabecalho ? COR.limaClaro : undefined,
          borderColor: COR.suave,
          borderWidth: 0.5,
        })
        const q = quebradas[i]
        let yl = y - (altura - q.length * entre) / 2 - t * 0.98
        for (const linha of q) {
          const w = fonte(c).widthOfTextAtSize(linha, t)
          p.drawText(linha, {
            x: x + (larg[i] - w) / 2,
            y: yl,
            size: t,
            font: fonte(c),
            color: celulaNegrito(c) ? COR.noite : COR.texto,
          })
          yl -= entre
        }
        x += larg[i]
      })
      y -= altura
    }

    const alturaDe = (l: string[]) => {
      const larg = cheia(l) && colunas > 1 ? [LARGURA] : larguras
      const n = Math.max(
        ...l.map((c, i) => quebrarCelula(sem(c), fonte(c), t, larg[i] - pad * 2).length),
      )
      return n * entre + pad * 2
    }

    y -= 3
    linhasT.forEach((l, r) => {
      if (y - alturaDe(l) < BASE) {
        novaPagina()
        // Na página nova, o cabeçalho da tabela de novo.
        if (r >= cabecalho.length) for (const h of cabecalho) desenharLinha(h)
      }
      desenharLinha(l)
    })
    y -= 5
  }

  /** Bloco de texto: linhas com "- " viram marcador; linha vazia vira um respiro; "| a | b |" vira tabela. */
  function blocoTexto(textoBloco: string, justificar = true) {
    for (const bloco of separarTabelas(textoBloco)) {
      if (bloco.tipo === 'tabela') tabela(bloco.linhas)
      else blocoSemTabela(bloco.texto, justificar)
    }
  }

  function blocoSemTabela(textoBloco: string, justificar: boolean) {
    const inicio = y
    for (const bruta of textoBloco.split('\n')) {
      const l = bruta.trim()
      if (!l) {
        y -= 4
        continue
      }
      // Subtítulo (linha toda em negrito) no meio do texto: um respiro antes.
      if (/^\*\*[^*]+\*\*:?$/.test(l) && y < inicio) y -= 5
      if (/^[-•✓➢>]\s*/.test(l) && l.length > 1)
        marcador(l.replace(/^[-•✓➢>]\s*/, ''), { justificar })
      else rico(partesRicas(l), { justificar })
    }
  }

  let numeroSecao = 0
  function secao(titulo: string) {
    y -= 4
    garantir(17 + ENTRELINHA * 2)
    numeroSecao += 1
    p.drawRectangle({ x: M, y: y - 16, width: LARGURA, height: 16, color: COR.limaClaro })
    p.drawLine({
      start: { x: M, y: y - 16 },
      end: { x: M + LARGURA, y: y - 16 },
      thickness: 0.9,
      color: COR.verde,
    })
    const rotulo = `${numeroSecao}. ${titulo.toUpperCase()}`
    let tam = 9.5
    while (tam > 7 && f.negrito.widthOfTextAtSize(textoSeguro(rotulo), tam) > LARGURA - 12)
      tam -= 0.25
    p.drawText(textoSeguro(rotulo), {
      x: M + 5,
      y: y - 11.6,
      size: tam,
      font: f.negrito,
      color: COR.noite,
    })
    y -= 16 + 5
  }

  // ---------------------------------------------------------------------------
  // Apresentação
  // ---------------------------------------------------------------------------
  // Observação em destaque (negrito), antes da apresentação.
  if (d.observacaoDestaque) {
    y -= 4
    for (const l of d.observacaoDestaque.split('\n')) {
      const linha = l.trim().replace(/\*\*/g, '')
      if (linha) rico([{ texto: textoSeguro(linha), negrito: true }], { justificar: true })
      else y -= 4
    }
    y -= 4
  }

  if (d.introducao) {
    y -= 4
    rico(partesRicas(d.introducao), { justificar: true })
    y -= 2
  }

  // Uma seção por serviço
  for (const item of d.itens) {
    secao(item.titulo)
    if (item.escopo.trim()) blocoTexto(item.escopo)
  }

  // Metodologia
  if (d.metodologia.length) {
    secao('Metodologia')
    for (const l of d.metodologia) rico(partesRicas(l), { justificar: true })
  }

  // Recursos
  if (d.recursos.length) {
    secao('Recursos')
    for (const l of d.recursos) marcador(l, { justificar: true })
  }

  // Custos
  secao(d.tituloCustos)
  for (const l of d.custos) {
    if (l.tipo === 'espaco') {
      y -= 4
      continue
    }
    if (l.tipo === 'marcador') marcador(l.texto)
    else if (l.tipo === 'destaque') rico(partesRicas(l.texto), { alinhar: 'centro' })
    else rico(partesRicas(l.texto), { justificar: l.tipo === 'paragrafo' })
  }

  // O vendedor responsável vai no cabeçalho, abaixo da data (cabecalhoPrimeira).

  // ---------------------------------------------------------------------------
  // Rodapé e marca d'água em todas as páginas
  // ---------------------------------------------------------------------------
  const paginas = pdf.getPages()
  paginas.forEach((pg, i) => {
    rodape(pg, f, i + 1, paginas.length)
    if (d.rascunho) {
      pg.drawText('RASCUNHO', {
        x: 130,
        y: 260,
        size: 92,
        font: f.extra,
        color: COR.verde,
        opacity: 0.07,
        rotate: degrees(35),
      })
    }
  })

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

// -----------------------------------------------------------------------------
// Cabeçalhos e rodapé
// -----------------------------------------------------------------------------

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

/** Corta o texto com "..." para caber na largura. */
function caber(t: string, fonte: PDFFont, tamanho: number, largura: number) {
  let s = textoSeguro(t)
  if (fonte.widthOfTextAtSize(s, tamanho) <= largura) return s
  while (s.length > 1 && fonte.widthOfTextAtSize(`${s}...`, tamanho) > largura) s = s.slice(0, -1)
  return `${s}...`
}

function cabecalhoPrimeira(p: PDFPage, f: Fontes, logo: PDFImage, d: DadosPdfProposta) {
  const conf = UNIDADE.proposta
  const topo = A4.altura - 36
  // Faixa lima fininha no alto
  p.drawRectangle({ x: 0, y: A4.altura - 6, width: A4.largura, height: 6, color: COR.lima })

  const alturaLogo = 52
  const larguraLogo = (logo.width / logo.height) * alturaLogo
  p.drawImage(logo, { x: M, y: topo - alturaLogo, width: larguraLogo, height: alturaLogo })

  // Serviços da empresa, à direita
  let ys = topo - 9
  for (const s of conf.servicos) {
    escrever(p, s, A4.largura - M, ys, 8.6, f.medio, COR.escuro, 'direita')
    ys -= 10.8
  }

  let y = Math.min(topo - alturaLogo, ys) - 12
  // Local e data · número
  escrever(
    p,
    `${conf.cidade}, ${dataPorExtenso(d.data)}.`,
    A4.largura - M,
    y,
    T,
    f.normal,
    COR.texto,
    'direita',
  )
  escrever(
    p,
    d.numero
      ? `${d.rotuloNumero} ${d.numero}`
      : `${d.rotuloNumero.replace(' Nº', '')} (NÚMERO AO SALVAR)`,
    M,
    y,
    7.5,
    f.negrito,
    COR.verde,
  )

  // Vendedor responsável, logo abaixo da data (no fim do PDF ele às vezes ia
  // sozinho para uma página nova).
  y -= ENTRELINHA
  const nomeVendedor = textoSeguro(d.vendedor.nome)
  escrever(p, nomeVendedor, A4.largura - M, y, T, f.negrito, COR.noite, 'direita')
  escrever(
    p,
    'Vendedor responsável: ',
    A4.largura - M - f.negrito.widthOfTextAtSize(nomeVendedor, T),
    y,
    T,
    f.normal,
    COR.texto,
    'direita',
  )
  const contato = [d.vendedor.telefone, d.vendedor.email].filter(Boolean).join(' · ')
  if (contato) {
    y -= ENTRELINHA
    escrever(p, contato, A4.largura - M, y, T, f.normal, COR.texto, 'direita')
  }
  // Pedido de compra do cliente: caixinha verde abaixo do vendedor.
  if (d.pedidoCompra) {
    const rotulo = 'Pedido de compra nº '
    const numero = caber(d.pedidoCompra, f.negrito, T, 200)
    const largura =
      f.medio.widthOfTextAtSize(rotulo, T) + f.negrito.widthOfTextAtSize(numero, T) + 14
    y -= ENTRELINHA + 4
    p.drawRectangle({
      x: A4.largura - M - largura,
      y: y - 4,
      width: largura,
      height: T + 7,
      color: COR.limaClaro,
      borderColor: COR.verde,
      borderWidth: 0.8,
    })
    escrever(p, numero, A4.largura - M - 7, y, T, f.negrito, COR.verde, 'direita')
    escrever(
      p,
      rotulo,
      A4.largura - M - 7 - f.negrito.widthOfTextAtSize(numero, T),
      y,
      T,
      f.medio,
      COR.verde,
      'direita',
    )
    y -= 4
  }
  y -= 16

  // Cliente
  escrever(p, 'À', M, y, T, f.negrito, COR.noite)
  y -= ENTRELINHA
  for (const l of quebrar(d.cliente.nome.toUpperCase(), f.negrito, 10.5, LARGURA)) {
    escrever(p, l, M, y, 10.5, f.negrito, COR.noite)
    y -= 10.5 * 1.4
  }
  for (const l of d.cliente.linhas) {
    const [rotulo, valor] = l.includes(': ')
      ? [l.slice(0, l.indexOf(': ') + 2), l.slice(l.indexOf(': ') + 2)]
      : ['', l]
    let x = M
    if (rotulo) {
      escrever(p, rotulo, x, y, T, f.medio, COR.suave)
      x += f.medio.widthOfTextAtSize(textoSeguro(rotulo), T)
    }
    const ehEmail = rotulo.startsWith('E-mail')
    escrever(
      p,
      caber(valor, f.normal, T, M + LARGURA - x),
      x,
      y,
      T,
      f.normal,
      ehEmail ? COR.link : COR.texto,
    )
    y -= ENTRELINHA
  }
  return y - 2
}

function cabecalhoContinuacao(p: PDFPage, f: Fontes, logo: PDFImage, d: DadosPdfProposta) {
  p.drawRectangle({ x: 0, y: A4.altura - 6, width: A4.largura, height: 6, color: COR.lima })
  const topo = A4.altura - 30
  const alturaLogo = 32
  const larguraLogo = (logo.width / logo.height) * alturaLogo
  p.drawImage(logo, { x: M, y: topo - alturaLogo, width: larguraLogo, height: alturaLogo })
  escrever(
    p,
    // "Proposta nº 2026-0123" ou "Memorial descritivo nº 2026-0123"
    d.numero
      ? `${d.rotuloNumero.charAt(0)}${d.rotuloNumero.slice(1).toLowerCase()} ${d.numero}`
      : d.rotuloNumero.replace(' Nº', '').charAt(0) +
          d.rotuloNumero.replace(' Nº', '').slice(1).toLowerCase(),
    A4.largura - M,
    topo - 12,
    8.5,
    f.negrito,
    COR.escuro,
    'direita',
  )
  escrever(
    p,
    caber(d.cliente.nome, f.normal, 8, 260),
    A4.largura - M,
    topo - 24,
    8,
    f.normal,
    COR.suave,
    'direita',
  )
  p.drawLine({
    start: { x: M, y: topo - alturaLogo - 8 },
    end: { x: A4.largura - M, y: topo - alturaLogo - 8 },
    thickness: 0.6,
    color: COR.borda,
  })
  return topo - alturaLogo - 20
}

function rodape(p: PDFPage, f: Fontes, pagina: number, total: number) {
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
    escrever(p, caber(l, f.normal, 7, LARGURA), A4.largura / 2, y, 7, f.normal, COR.suave, 'centro')
    y -= 9
  }
  if (total > 1)
    escrever(
      p,
      `${pagina}/${total}`,
      A4.largura - M,
      y + 9 + (conf.rodape.length - 1) * 9 + 10,
      7,
      f.normal,
      COR.suave,
      'direita',
    )
}

/** Visto (✓) verde desenhado, porque a fonte não tem o caractere. */
function desenharVisto(p: PDFPage, x: number, y: number) {
  p.drawSvgPath('M 0 3.6 L 2.6 6.4 L 7.4 0', {
    x,
    y: y + 7,
    borderColor: COR.verde,
    borderWidth: 1.3,
  })
}

function quebrar(t: string, fonte: PDFFont, tamanho: number, largura: number) {
  const linhas: string[] = []
  let atual = ''
  for (const palavra of textoSeguro(t).split(/\s+/)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra
    if (fonte.widthOfTextAtSize(tentativa, tamanho) <= largura) atual = tentativa
    else {
      if (atual) linhas.push(atual)
      atual = palavra
    }
  }
  if (atual) linhas.push(atual)
  return linhas
}

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** "2026-11-09" → "09 de novembro de 2026" */
export function dataPorExtenso(iso: string) {
  const [a, m, dia] = iso.split('-')
  return `${dia} de ${MESES[Number(m) - 1] ?? ''} de ${a}`
}
