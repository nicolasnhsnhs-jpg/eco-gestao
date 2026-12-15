import fontkit from '@pdf-lib/fontkit'
import { degrees, PDFDocument, type PDFImage, type PDFPage } from 'pdf-lib'

import { carregar, cartao, COR, rotulo, texto, type Fontes } from '@/features/documentos/aprPdf'
import { quebrarLinhas } from '@/features/os/pdf/gerarPdfOs'
import { ehHeic, heicParaJpeg } from '@/lib/heic'
import { supabase } from '@/lib/supabase'
import { formatarData } from '@/lib/datas'
import { UNIDADE } from '@/lib/unidade'

import { tecnicosDaAvaliacao, type Avaliacao } from './avaliacaoApi'
import {
  chaveOutro,
  lerRespostas,
  lerSolicitacao,
  MODELOS,
  modelosDa,
  nomeAvaliacao,
  numeroAvaliacao,
  textoDoValor,
  VISITA,
  type Campo,
  type CampoSimples,
  type Linha,
  type RespostasModelo,
} from './avaliacaoModelos'

/*
 * PDF da O.S de Avaliação no visual da APR/PET (Plus Jakarta Sans, verde-escuro e
 * lima), A4 em pé: dados da visita · uma parte por ficha (tabelas viram uma linha
 * por item) · observações · fotos.
 */

const A4 = { largura: 595.28, altura: 841.89 }
const M = 30
const LARGURA = A4.largura - M * 2
const MOLDURA = 14
const BASE = 74

/** Texto do campo com o "outros" escrito (marcar). */
function valorDoCampo(c: CampoSimples, r: RespostasModelo) {
  let t = textoDoValor(c, r[c.chave])
  const outro = r[chaveOutro(c.chave)]
  if (c.tipo === 'marcar' && typeof outro === 'string' && outro.trim()) {
    t = [t, outro.trim()].filter(Boolean).join(', ')
  }
  return t
}

/** "Reservatório 1: Qtde 2 · Setor: Cozinha · Tampas: Sim …" */
function textoDaLinha(colunas: CampoSimples[], l: Linha) {
  return colunas
    .flatMap((c) => {
      const t = textoDoValor(c, l[c.chave])
      return t ? [`${c.rotulo}: ${t}`] : []
    })
    .join('  ·  ')
}

async function baixarFotos(a: Avaliacao) {
  const pasta = `clientes/${a.cliente_id}/avaliacao/${a.id}`
  const { data } = await supabase.storage
    .from('arquivos')
    .list(pasta, { limit: 200, sortBy: { column: 'name', order: 'asc' } })
  const fotos: { bytes: Uint8Array; png: boolean }[] = []
  for (const f of data?.filter((x) => x.id) ?? []) {
    const r = await supabase.storage.from('arquivos').download(`${pasta}/${f.name}`)
    if (!r.data) continue
    let foto: Blob = r.data
    if (ehHeic(foto, f.name)) {
      // HEIC (iPhone/Samsung): o PDF só aceita JPEG ou PNG.
      try {
        foto = await heicParaJpeg(foto)
      } catch {
        continue
      }
    }
    fotos.push({
      bytes: new Uint8Array(await foto.arrayBuffer()),
      png: foto.type.includes('png') || (foto === r.data && f.name.endsWith('.png')),
    })
  }
  return fotos
}

export async function gerarPdfAvaliacao(a: Avaliacao): Promise<Blob> {
  const r = lerRespostas(a.respostas)
  const sol = lerSolicitacao(a.solicitacao)

  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`${nomeAvaliacao(a)} - ${a.cliente_nome}`)
  pdf.setAuthor(UNIDADE.nome)
  const pasta = '/certificados/fontes/PlusJakartaSans_'
  const [normal, medio, negrito, extra, logoBytes, fotosBrutas] = await Promise.all([
    carregar(`${pasta}400Regular.ttf`),
    carregar(`${pasta}600SemiBold.ttf`),
    carregar(`${pasta}700Bold.ttf`),
    carregar(`${pasta}800ExtraBold.ttf`),
    carregar('/certificados/logo.png'),
    baixarFotos(a),
  ])
  const f: Fontes = {
    normal: await pdf.embedFont(normal, { subset: true }),
    medio: await pdf.embedFont(medio, { subset: true }),
    negrito: await pdf.embedFont(negrito, { subset: true }),
    extra: await pdf.embedFont(extra, { subset: true }),
  }
  const logo = await pdf.embedPng(logoBytes)
  const fotos: PDFImage[] = []
  for (const x of fotosBrutas) {
    try {
      fotos.push(x.png ? await pdf.embedPng(x.bytes) : await pdf.embedJpg(x.bytes))
    } catch {
      // Formato que o PDF não aceita (ex.: HEIC): fica de fora.
    }
  }

  const paginas: PDFPage[] = []
  let p!: PDFPage
  let y = 0

  function novaPagina() {
    p = pdf.addPage([A4.largura, A4.altura])
    paginas.push(p)
    cartao(p, MOLDURA, MOLDURA, A4.largura - MOLDURA * 2, A4.altura - MOLDURA * 2, 14, {
      borda: COR.borda,
      espessura: 1,
    })
    cartao(p, A4.largura / 2 - 45, A4.altura - MOLDURA - 1.5, 90, 3, 1.5, { cor: COR.lima })
    y = A4.altura - 32
    if (paginas.length > 1) {
      const h = 22
      p.drawImage(logo, { x: M, y: y - h, width: (logo.width / logo.height) * h, height: h })
      texto(p, nomeAvaliacao(a), A4.largura - M, y - 9, 9, f.extra, COR.noite, 'direita')
      texto(p, a.cliente_nome, A4.largura - M, y - 20, 7.2, f.normal, COR.suave, 'direita')
      y -= h + 12
    }
  }

  function espaco(altura: number) {
    if (y - altura >= BASE) return false
    novaPagina()
    return true
  }

  novaPagina()

  // ---- Cabeçalho ----
  const alturaLogo = 42
  p.drawImage(logo, {
    x: M,
    y: y - alturaLogo,
    width: (logo.width / logo.height) * alturaLogo,
    height: alturaLogo,
  })
  texto(p, 'Nº DA AVALIAÇÃO', A4.largura - M, y - 11, 7, f.negrito, COR.suave, 'direita', 1.1)
  texto(p, numeroAvaliacao(a), A4.largura - M, y - 27, 14, f.extra, COR.noite, 'direita')
  texto(
    p,
    `Visita: ${formatarData(a.data)}${a.hora ? ` às ${a.hora.slice(0, 5)}` : ''}`,
    A4.largura - M,
    y - 40,
    8,
    f.medio,
    COR.suave,
    'direita',
  )
  y -= alturaLogo + 10

  const nomes = modelosDa(a).map((m) => MODELOS[m].nome)
  // "O.S DE AVALIAÇÃO DE COIFA" / "… DE RESERVATÓRIO, COIFA E BEBEDOURO", tudo no mesmo tamanho.
  const servicos =
    nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0]
  const linhasTitulo = quebrarLinhas(
    `O.S DE AVALIAÇÃO DE ${servicos}`.toUpperCase(),
    f.extra,
    14,
    LARGURA - 36,
  )
  const alturaFaixa = 52 + (linhasTitulo.length - 1) * 17
  cartao(p, M, y - alturaFaixa, LARGURA, alturaFaixa, 12, { cor: COR.escuro })
  rotulo(p, f, 'Visita técnica antes da proposta', M + 18, y - 18, COR.lima)
  linhasTitulo.forEach((l, i) => texto(p, l, M + 18, y - 36 - i * 17, 14, f.extra, COR.branco))
  y -= alturaFaixa + 10

  // ---- Blocos ----
  function linhaBaixo() {
    p.drawLine({ start: { x: M, y }, end: { x: M + LARGURA, y }, thickness: 0.5, color: COR.borda })
  }

  function secao(titulo: string, minimo = 50, cor = COR.verde) {
    espaco(18 + minimo)
    y -= 4
    cartao(p, M, y - 18, LARGURA, 18, 6, { cor })
    texto(
      p,
      titulo.toUpperCase(),
      A4.largura / 2,
      y - 12.5,
      7.2,
      f.negrito,
      COR.branco,
      'centro',
      0.7,
    )
    y -= 18
  }

  function subtitulo(t: string) {
    espaco(40)
    y -= 6
    texto(p, t.toUpperCase(), M + 2, y - 9, 7.4, f.extra, COR.escuro, 'esquerda', 0.6)
    y -= 14
    linhaBaixo()
  }

  /** Linha de campos: [rótulo, valor, peso]. */
  function campos(lista: [string, string, number][]) {
    const total = lista.reduce((s, c) => s + c[2], 0)
    const cel = lista.map(([rt, v, peso]) => {
      const w = (peso / total) * LARGURA
      return {
        r: quebrarLinhas(rt.toUpperCase(), f.negrito, 6.2, w - 14),
        w,
        vazio: !v,
        linhas: quebrarLinhas(v || '-', f.medio, 8.3, w - 14),
      }
    })
    const h = Math.max(...cel.map((c) => c.linhas.length * 10.5 + c.r.length * 7.5)) + 14
    espaco(h)
    let x = M
    cel.forEach((c, i) => {
      c.r.forEach((l, j) =>
        texto(p, l, x + 7, y - 9 - j * 7.5, 6.2, f.negrito, COR.suave, 'esquerda', 0.4),
      )
      const y0 = y - 9 - c.r.length * 7.5 - 4
      c.linhas.forEach((l, j) =>
        texto(p, l, x + 7, y0 - j * 10.5, 8.3, f.medio, c.vazio ? COR.suave : COR.texto),
      )
      if (i > 0)
        p.drawLine({ start: { x, y }, end: { x, y: y - h }, thickness: 0.5, color: COR.borda })
      x += c.w
    })
    y -= h
    linhaBaixo()
  }

  /** Campos simples em linhas de 3 (texto longo ocupa a linha toda). */
  function grupoDeCampos(lista: Campo[], valores: RespostasModelo) {
    let fila: [string, string, number][] = []
    const soltar = () => {
      if (fila.length) campos(fila)
      fila = []
    }
    for (const c of lista) {
      if (c.tipo === 'tabela') {
        soltar()
        tabela(c, valores)
        continue
      }
      const v = valorDoCampo(c, valores)
      const largo = (c.tipo === 'texto' && c.longo) || c.tipo === 'marcar'
      if (largo) {
        soltar()
        campos([[c.rotulo, v, 1]])
        continue
      }
      fila.push([c.rotulo, v, 1])
      if (fila.length === 3) soltar()
    }
    soltar()
  }

  function tabela(c: Extract<Campo, { tipo: 'tabela' }>, valores: RespostasModelo) {
    const linhas = Array.isArray(valores[c.chave]) ? (valores[c.chave] as Linha[]) : []
    if (linhas.length === 0) {
      campos([[c.rotulo, 'Nenhum informado', 1]])
      return
    }
    linhas.forEach((l, i) => {
      const titulo = `${c.rotuloLinha} ${i + 1}`
      const corpo = quebrarLinhas(textoDaLinha(c.colunas, l) || '-', f.normal, 7.8, LARGURA - 96)
      const h = corpo.length * 10 + 10
      espaco(h)
      if (i % 2 === 0)
        p.drawRectangle({ x: M, y: y - h, width: LARGURA, height: h, color: COR.fundoSuave })
      texto(p, titulo, M + 7, y - 13, 7.8, f.negrito, COR.verde)
      corpo.forEach((t, j) => texto(p, t, M + 90, y - 13 - j * 10, 7.8, f.normal, COR.texto))
      y -= h
      linhaBaixo()
    })
  }

  // ---- Dados ----
  secao('Cliente e solicitação')
  campos([
    ['Cliente', a.cliente_nome, 3],
    ['CNPJ/CPF', a.cliente_documento ?? '', 1.4],
  ])
  campos([
    ['Endereço', a.endereco_texto ?? '', 3],
    ['Local', a.local ?? '', 1.4],
  ])
  campos([
    ['Ponto de referência', sol.ponto_referencia, 2],
    [
      'Técnico(s)',
      tecnicosDaAvaliacao(a)
        .map((t) => t.nome)
        .join(', '),
      2.4,
    ],
  ])
  campos([
    ['Solicitado por', sol.solicitante, 1.6],
    ['Setor', sol.setor, 1],
    ['Fone/ramal', sol.telefone, 1.2],
    ['E-mail', sol.email, 1.8],
  ])
  campos([
    ['Atendente', sol.atendente, 1.6],
    ['Data do atendimento', sol.data_atendimento ? formatarData(sol.data_atendimento) : '', 1.2],
    [
      'Proposta',
      sol.proposta === 'contrato' ? 'Contrato' : sol.proposta === 'avulso' ? 'Avulso' : '',
      1,
    ],
    [
      'Situação',
      a.status === 'concluida' ? 'Concluída' : a.status === 'cancelada' ? 'Cancelada' : 'Em aberto',
      1,
    ],
  ])

  secao('Visita')
  grupoDeCampos(VISITA.campos, r._visita ?? {})

  // ---- Fichas ----
  for (const m of modelosDa(a)) {
    const modelo = MODELOS[m]
    const valores = r[m] ?? {}
    secao(modelo.nome, 80, COR.escuro)
    for (const s of modelo.secoes) {
      subtitulo(s.titulo)
      grupoDeCampos(s.campos, valores)
    }
  }

  if (a.observacoes) {
    secao('Observações do escritório')
    campos([['Observações', a.observacoes, 1]])
  }

  // ---- Fotos ----
  if (fotos.length > 0) {
    secao('Fotos', 150)
    const porLinha = 3
    const gap = 8
    const w = (LARGURA - gap * (porLinha - 1)) / porLinha
    const h = w * 0.75
    y -= gap
    fotos.forEach((img, i) => {
      if (i % porLinha === 0) {
        if (i > 0) y -= h + gap
        espaco(h)
      }
      const x = M + (i % porLinha) * (w + gap)
      const escala = Math.min(w / img.width, h / img.height)
      const iw = img.width * escala
      const ih = img.height * escala
      p.drawRectangle({ x, y: y - h, width: w, height: h, color: COR.fundoSuave })
      p.drawImage(img, { x: x + (w - iw) / 2, y: y - h + (h - ih) / 2, width: iw, height: ih })
    })
    y -= h + gap
  }

  // ---- Assinatura do técnico (à mão, no papel) ----
  espaco(46)
  y -= 30
  const wl = 240
  p.drawLine({
    start: { x: A4.largura / 2 - wl / 2, y },
    end: { x: A4.largura / 2 + wl / 2, y },
    thickness: 0.7,
    color: COR.suave,
  })
  texto(
    p,
    `Responsável pela avaliação${a.concluida_em ? ` · concluída em ${new Date(a.concluida_em).toLocaleDateString('pt-BR')}` : ''}`,
    A4.largura / 2,
    y - 10,
    7.4,
    f.medio,
    COR.texto,
    'centro',
  )

  // ---- Rodapé e cancelada ----
  const rodape = UNIDADE.certificado.rodape
  paginas.forEach((pg, i) => {
    pg.drawLine({
      start: { x: M, y: BASE - 12 },
      end: { x: A4.largura - M, y: BASE - 12 },
      thickness: 0.6,
      color: COR.borda,
    })
    let yr = BASE - 23
    texto(pg, rodape[0], A4.largura / 2, yr, 7, f.negrito, COR.escuro, 'centro')
    for (const l of rodape.slice(1)) {
      yr -= 8.2
      texto(pg, l, A4.largura / 2, yr, 6, f.normal, COR.suave, 'centro')
    }
    texto(
      pg,
      `Página ${i + 1} de ${paginas.length}`,
      A4.largura - M,
      BASE - 4,
      6.4,
      f.normal,
      COR.suave,
      'direita',
    )
    if (a.status === 'cancelada')
      pg.drawText('CANCELADA', {
        x: 110,
        y: 260,
        size: 90,
        font: f.extra,
        color: COR.vermelho,
        opacity: 0.2,
        rotate: degrees(40),
      })
  })

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

/** Baixa o PDF: "Avaliação 001-2026 - Cliente.pdf". */
export async function baixarPdfAvaliacao(a: Avaliacao) {
  const blob = await gerarPdfAvaliacao(a)
  const nome = `Avaliação ${numeroAvaliacao(a).replace('/', '-')} - ${a.cliente_nome}`
    .replace(/[\\/:*?"<>|]+/g, '-')
    .slice(0, 120)
  const link = URL.createObjectURL(blob)
  const el = document.createElement('a')
  el.href = link
  el.download = `${nome}.pdf`
  document.body.appendChild(el)
  el.click()
  el.remove()
  setTimeout(() => URL.revokeObjectURL(link), 60_000)
}
