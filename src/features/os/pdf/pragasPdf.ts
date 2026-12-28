import { rgb, type PDFFont, type PDFPage } from 'pdf-lib'

import { formatarData } from '@/lib/datas'
import { supabase } from '@/lib/supabase'

import type { OsCompleta } from '../api'
import { quebrarLinhas, textoSeguro } from './gerarPdfOs'
import { nomeDoProduto, textoMl, type InsetoOs, type PontoOs, type ProdutoOs } from '../pragasApi'
import {
  CONDICOES,
  DILUENTES,
  escreverFaixas,
  ESPECIES,
  FORMAS_PRODUTO,
  HIGIENE,
  NIVEIS,
  OCORRENCIAS,
  PRAGAS_INSETOS,
  REFIL,
  PROCEDIMENTOS,
  SITUACOES_ARMADILHA,
  SITUACOES_FEROMONIO,
  SITUACOES_ISCA,
  SITUACOES_PLACA,
  nomeModeloArmadilha,
  situacaoPadrao,
  sugerirNivelRoedores,
  type ChecklistPragas,
  type EscopoPragas,
  ordenarPontos,
  FORMAS_ISCAGEM,
  TIPOS_ISCA,
} from '../tipos/pragas'
import { dosesMarcadas, type ChecklistProgramas, type EscopoProgramas } from '../tipos/programas'
import { controleDoProduto } from '../tipos/usoProduto'

/*
 * Seções do controle de pragas no PDF da OS. Os porta-iscas saem resumidos por
 * área e código ("MS: 1-18; DT: 7, 9"), não numa tabela de 200 linhas.
 */

export type DadosPragas = { pontos: PontoOs[]; produtos: ProdutoOs[]; insetos: InsetoOs[] }

export async function buscarDadosPragas(osId: string): Promise<DadosPragas> {
  const [pontos, produtos, insetos] = await Promise.all([
    supabase.from('os_pontos').select('*').eq('os_id', osId).order('numero'),
    supabase.from('os_produtos').select('*').eq('os_id', osId).order('criado_em'),
    supabase.from('os_insetos').select('*').eq('os_id', osId).order('criado_em'),
  ])
  for (const r of [pontos, produtos, insetos]) if (r.error) throw r.error
  return {
    pontos: ordenarPontos(pontos.data ?? []),
    produtos: produtos.data ?? [],
    insetos: insetos.data ?? [],
  }
}

/** O que o PDF precisa do escritor de páginas (ver gerarPdfOs.ts). */
export type EscritorPdf = {
  pagina: PDFPage
  y: number
  secao: (titulo: string) => void
  campo: (rotulo: string, valor: string | null | undefined) => void
  item: (texto: string, destaque?: string) => void
  garantir: (altura: number) => void
  novaPagina: () => void
}

/** "Expedição (PIE · IP): MS 1-3, 5 · DT 4" — uma linha por área e tipo de isca. */
export function resumoPorArea(pontos: PontoOs[]) {
  const areas = new Map<string, Map<string, number[]>>()
  for (const p of pontos) {
    const chave = `${p.area} (${p.forma_iscagem} · ${p.tipo_isca})`
    const codigos = areas.get(chave) ?? new Map<string, number[]>()
    codigos.set(p.situacao ?? '—', [...(codigos.get(p.situacao ?? '—') ?? []), p.numero])
    areas.set(chave, codigos)
  }
  return [...areas].map(([area, codigos]) => ({
    area,
    texto: [...codigos]
      .map(([codigo, numeros]) => `${codigo} ${escreverFaixas(numeros)}`)
      .join(' · '),
  }))
}

/*
 * Grade de 3 colunas por folha (branca · verde clarinho · branca), usada para os
 * porta-iscas e as armadilhas luminosas. A lista desce na esquerda, segue no meio,
 * depois na direita, e só então abre outra folha. Assim 150+ itens cabem em bem
 * menos folhas para imprimir.
 */
const GRADE = {
  margem: 40,
  largura: 595.28 - 80,
  rodape: 60, // mesmo limite do garantir() do Escritor
  colunas: 3,
  folga: 6,
  tamanho: 8,
  linha: 9.8,
}
const VERDE_CLARO = rgb(0.93, 0.96, 0.91)
const SEPARADOR = rgb(0.89, 0.91, 0.87)

function desenharGrade(
  w: EscritorPdf,
  normal: PDFFont,
  negrito: PDFFont,
  entradas: { titulo: string; linhas: string[] }[],
  rotuloContinuacao: string,
) {
  const larguraCol = GRADE.largura / GRADE.colunas
  const larguraTexto = larguraCol - GRADE.folga * 2
  const itens = entradas.map((e) => {
    // "(PIE · IP)" não se parte no meio: os espaços dentro viram não-quebráveis.
    const rotulo = e.titulo.replace(/\([^)]*\)$/, (m) => m.replace(/ /g, ' '))
    const area = quebrarLinhas(rotulo, negrito, GRADE.tamanho, larguraTexto)
    const codigos = e.linhas.flatMap((l) => quebrarLinhas(l, normal, GRADE.tamanho, larguraTexto))
    return { area, codigos, altura: (area.length + codigos.length) * GRADE.linha + 5 }
  })

  let i = 0
  let continuacao = false
  while (i < itens.length) {
    // Pouco espaço no fim da folha: a grade começa na próxima.
    if (w.y - GRADE.rodape < 70) {
      w.novaPagina()
      continuacao = true
    }
    if (continuacao) {
      w.pagina.drawText(textoSeguro(`${rotuloContinuacao} (continuação)`), {
        x: GRADE.margem,
        y: w.y - 7.5,
        size: 7.5,
        font: normal,
        color: CINZA,
      })
      w.y -= 14
    }
    const topo = w.y - 2
    const alturaMax = topo - GRADE.rodape

    // Distribui os itens nas colunas desta folha (enche uma, passa para a próxima).
    const distribuir = (limite: number, inicio: number) => {
      const cols: (typeof itens)[] = []
      let k = inicio
      for (let c = 0; c < GRADE.colunas; c++) {
        const col: typeof itens = []
        let h = GRADE.folga
        while (k < itens.length && (h + itens[k].altura <= limite - 2 || col.length === 0)) {
          col.push(itens[k])
          h += itens[k].altura
          k++
        }
        cols.push(col)
      }
      return { cols, fim: k }
    }
    let { cols: colunas, fim } = distribuir(alturaMax, i)
    if (fim === itens.length) {
      // Última folha da grade: a menor altura em que tudo ainda cabe, para as
      // três colunas ficarem parecidas em vez de só a esquerda preenchida.
      let baixo = 0
      let alto = alturaMax
      while (alto - baixo > 2) {
        const meio = (baixo + alto) / 2
        if (distribuir(meio, i).fim === itens.length) alto = meio
        else baixo = meio
      }
      colunas = distribuir(alto, i).cols
    }
    i = fim
    const alturaUsada = Math.max(
      ...colunas.map((col) => col.reduce((s, it) => s + it.altura, GRADE.folga + 2)),
    )
    const altura = i < itens.length ? alturaMax : Math.min(alturaMax, alturaUsada)

    // Fundo do meio, bordas e divisórias.
    w.pagina.drawRectangle({
      x: GRADE.margem + larguraCol,
      y: topo - altura,
      width: larguraCol,
      height: altura,
      color: VERDE_CLARO,
    })
    w.pagina.drawRectangle({
      x: GRADE.margem,
      y: topo - altura,
      width: GRADE.largura,
      height: altura,
      borderColor: LINHA,
      borderWidth: 0.6,
    })
    for (let c = 1; c < GRADE.colunas; c++) {
      const x = GRADE.margem + larguraCol * c
      w.pagina.drawLine({
        start: { x, y: topo },
        end: { x, y: topo - altura },
        thickness: 0.6,
        color: LINHA,
      })
    }

    for (const [c, col] of colunas.entries()) {
      const x = GRADE.margem + larguraCol * c + GRADE.folga
      let y = topo - GRADE.folga
      for (const [n, it] of col.entries()) {
        if (n > 0) {
          w.pagina.drawLine({
            start: { x, y: y + 1.5 },
            end: { x: x + larguraTexto, y: y + 1.5 },
            thickness: 0.4,
            color: SEPARADOR,
          })
        }
        for (const t of it.area) {
          w.pagina.drawText(t, {
            x,
            y: y - GRADE.tamanho,
            size: GRADE.tamanho,
            font: negrito,
            color: VERDE_ESCURO,
          })
          y -= GRADE.linha
        }
        for (const t of it.codigos) {
          w.pagina.drawText(t, { x, y: y - GRADE.tamanho, size: GRADE.tamanho, font: normal })
          y -= GRADE.linha
        }
        y -= 5
      }
    }

    w.y = topo - altura - 8
    continuacao = true
  }
}

const CORES_PIZZA: Record<string, ReturnType<typeof rgb>> = {
  MS: rgb(0.643, 0.839, 0.369),
  MC: rgb(0.243, 0.482, 0.122),
  CT: rgb(0.122, 0.302, 0.102),
  DT: rgb(0.8, 0.55, 0.15),
  IN: rgb(0.45, 0.65, 0.85),
  CAP: rgb(0.55, 0.2, 0.45),
  Q: rgb(0.55, 0.35, 0.2),
  SA: rgb(0.6, 0.6, 0.6),
  NE: rgb(0.8, 0.3, 0.3),
}

type Fatia = { rotulo: string; n: number; cor: ReturnType<typeof rgb> }

const VERDE_ESCURO = rgb(0.122, 0.302, 0.102)
const CINZA = rgb(0.4, 0.4, 0.4)
const LINHA = rgb(0.82, 0.86, 0.8)

/**
 * Pizza com a tabela ao lado (cor · item · quantidade · %), como na ficha de papel.
 * Fatias zeradas ficam fora da pizza, mas continuam na tabela.
 */
function desenharPizza(
  w: EscritorPdf,
  fonte: PDFFont,
  titulo: string,
  fatias: Fatia[],
  rodape?: string,
) {
  const total = fatias.reduce((soma, f) => soma + f.n, 0)
  if (total === 0) return

  const altLinha = 15
  const altTabela = 18 + (fatias.length + 1) * altLinha + (rodape ? 14 : 0)
  const raio = 42
  w.garantir(Math.max(raio * 2 + 18, altTabela + 10))
  const cx = 40 + raio + 10
  const cy = w.y - raio - 6
  let inicio = -Math.PI / 2
  for (const f of fatias.filter((f) => f.n > 0)) {
    const angulo = (f.n / total) * Math.PI * 2
    if (f.n === total) {
      w.pagina.drawCircle({ x: cx, y: cy, size: raio, color: f.cor })
    } else {
      const fim = inicio + angulo
      const x1 = raio * Math.cos(inicio)
      const y1 = raio * Math.sin(inicio)
      const x2 = raio * Math.cos(fim)
      const y2 = raio * Math.sin(fim)
      const grande = angulo > Math.PI ? 1 : 0
      w.pagina.drawSvgPath(`M 0 0 L ${x1} ${y1} A ${raio} ${raio} 0 ${grande} 1 ${x2} ${y2} Z`, {
        x: cx,
        y: cy,
        color: f.cor,
      })
    }
    inicio += angulo
  }

  // Tabela: item à esquerda, quantidade e % alinhadas à direita.
  const x = cx + raio + 24
  const xQtd = x + 250
  const xPct = x + 300
  const topo = w.y - 4
  const direita = (texto: string, xFim: number, y: number) =>
    w.pagina.drawText(texto, {
      x: xFim - fonte.widthOfTextAtSize(texto, 9),
      y,
      size: 9,
      font: fonte,
    })
  w.pagina.drawText(titulo, { x, y: topo - 10, size: 9.5, font: fonte, color: VERDE_ESCURO })
  let y = topo - 10 - altLinha
  w.pagina.drawText('Qtd.', {
    x: xQtd - fonte.widthOfTextAtSize('Qtd.', 8),
    y,
    size: 8,
    font: fonte,
    color: CINZA,
  })
  w.pagina.drawText('%', {
    x: xPct - fonte.widthOfTextAtSize('%', 8),
    y,
    size: 8,
    font: fonte,
    color: CINZA,
  })
  for (const f of fatias) {
    y -= altLinha
    w.pagina.drawRectangle({ x, y: y - 1, width: 9, height: 9, color: f.cor })
    w.pagina.drawText(f.rotulo, { x: x + 14, y, size: 9, font: fonte })
    direita(f.n.toLocaleString('pt-BR'), xQtd, y)
    direita(`${Math.round((f.n / total) * 100)}%`, xPct, y)
  }
  w.pagina.drawLine({
    start: { x, y: y - 4 },
    end: { x: xPct, y: y - 4 },
    thickness: 0.6,
    color: LINHA,
  })
  y -= altLinha + 2
  w.pagina.drawText('Total', { x: x + 14, y, size: 9, font: fonte, color: VERDE_ESCURO })
  direita(total.toLocaleString('pt-BR'), xQtd, y)
  direita('100%', xPct, y)
  if (rodape) {
    y -= 14
    w.pagina.drawText(rodape, { x, y, size: 8, font: fonte, color: CINZA })
  }
  w.y = Math.min(cy - raio - 12, y - 10)
}

const CORES_PLACA: Record<keyof typeof SITUACOES_PLACA, ReturnType<typeof rgb>> = {
  M: rgb(0.643, 0.839, 0.369),
  SC: rgb(0.122, 0.302, 0.102),
  T: rgb(0.45, 0.65, 0.85),
  I: rgb(0.8, 0.55, 0.15),
  Q: rgb(0.55, 0.35, 0.2),
  SA: rgb(0.6, 0.6, 0.6),
  NE: rgb(0.8, 0.3, 0.3),
}

/** "F = Funcionando; D = Danificada…" para o cliente entender os códigos. */
const legendaDe = (codigos: Record<string, string>) =>
  Object.entries(codigos)
    .map(([codigo, nome]) => `${codigo} = ${nome}`)
    .join('; ')

/** Códigos da ficha das armadilhas luminosas (pedido Naturovos: "o que é F, DL?"). */
export const LEGENDA_ARMADILHAS = [
  `Situação: ${legendaDe(SITUACOES_ARMADILHA)}.`,
  `Refil: ${legendaDe(REFIL)}.`,
  `Higiene: ${legendaDe(HIGIENE)}.`,
].join(' ')

/** Na armadilha de feromônio a "Situação" é a do refil. */
export const LEGENDA_FEROMONIO = [
  `Situação: ${legendaDe(SITUACOES_FEROMONIO)}.`,
  `Higiene: ${legendaDe(HIGIENE)}.`,
].join(' ')

/** Quantos pontos em cada situação (só as que aparecem), na ordem da legenda. */
export function contarSituacoes<C extends string>(
  pontos: PontoOs[],
  situacoes: Record<C, string>,
): { codigo: C; nome: string; n: number }[] {
  return (Object.keys(situacoes) as C[])
    .map((codigo) => ({
      codigo,
      nome: situacoes[codigo],
      n: pontos.filter((p) => (p.situacao ?? situacaoPadrao(p.tipo_isca)) === codigo).length,
    }))
    .filter((s) => s.n > 0)
}

/**
 * Resumo para o cliente: "De 150 iscas parafinadas, 130 MS (mantido sem consumo),
 * 15 MC (mantido com consumo) e 5 CT (consumido e trocado)."
 */
export function resumoSituacoes(
  contagem: { codigo: string; nome: string; n: number }[],
  total: number,
  nome: string,
): string {
  const partes = contagem.map((s) => `${s.n} ${s.codigo} (${s.nome.toLowerCase()})`)
  const lista =
    partes.length > 1
      ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`
      : partes[0]
  return `De ${total} ${nome}, ${lista}.`
}

/** Pizza do consumo da isca parafinada (MS / MC / CT…). */
function pizzaIscas(w: EscritorPdf, fonte: PDFFont, pontos: PontoOs[]) {
  const parafinadas = pontos.filter((p) => p.tipo_isca === 'IP')
  if (parafinadas.length === 0) return
  // Todas as situações das iscas parafinadas, para a pizza fechar 100%.
  const contagem = contarSituacoes(parafinadas, SITUACOES_ISCA)
  desenharPizza(
    w,
    fonte,
    'Consumo da isca parafinada',
    contagem.map((s) => ({
      rotulo: `${s.codigo} · ${s.nome}`,
      n: s.n,
      cor: CORES_PIZZA[s.codigo] ?? rgb(0.75, 0.75, 0.75),
    })),
    `${parafinadas.length} iscas parafinadas`,
  )
  w.campo('Resumo das iscas', resumoSituacoes(contagem, parafinadas.length, 'iscas parafinadas'))
}

/** Pizza das placas de cola (M / SC / T…), igual à da isca parafinada. */
function pizzaColas(w: EscritorPdf, fonte: PDFFont, pontos: PontoOs[]) {
  const colas = pontos.filter((p) => p.tipo_isca === 'CO')
  if (colas.length === 0) return
  const contagem = contarSituacoes(colas, SITUACOES_PLACA)
  desenharPizza(
    w,
    fonte,
    'Placas de cola',
    contagem.map((s) => ({
      rotulo: `${s.codigo} · ${s.nome}`,
      n: s.n,
      cor: CORES_PLACA[s.codigo],
    })),
    `${colas.length} ${colas.length === 1 ? 'placa de cola' : 'placas de cola'}`,
  )
  w.campo(
    'Resumo das colas',
    resumoSituacoes(
      contagem,
      colas.length,
      colas.length === 1 ? 'placa de cola' : 'placas de cola',
    ),
  )
}

/** Pizza das ratoeiras T-Rex (MS / CAP / Q…), igual à da isca parafinada e à das colas. */
function pizzaTrex(w: EscritorPdf, fonte: PDFFont, pontos: PontoOs[]) {
  const trex = pontos.filter((p) => p.tipo_isca === 'TR')
  if (trex.length === 0) return
  const contagem = contarSituacoes(trex, SITUACOES_ISCA)
  const nome = trex.length === 1 ? 'armadilha T-Rex' : 'armadilhas T-Rex'
  desenharPizza(
    w,
    fonte,
    'Armadilhas T-Rex',
    contagem.map((s) => ({
      rotulo: `${s.codigo} · ${s.nome}`,
      n: s.n,
      cor: CORES_PIZZA[s.codigo] ?? rgb(0.75, 0.75, 0.75),
    })),
    `${trex.length} ${nome}`,
  )
  w.campo('Resumo das T-Rex', resumoSituacoes(contagem, trex.length, nome))
}

const CORES_INSETOS: Record<keyof typeof ESPECIES, ReturnType<typeof rgb>> = {
  M: rgb(0.243, 0.482, 0.122),
  MQ: rgb(0.45, 0.65, 0.85),
  MA: rgb(0.8, 0.55, 0.15),
  B: rgb(0.55, 0.35, 0.2),
}

/** Soma das capturas de todas as armadilhas, por espécie. */
export function totalCapturas(armadilhas: PontoOs[]) {
  const codigos = Object.keys(ESPECIES) as (keyof typeof ESPECIES)[]
  return codigos.map((codigo) => ({
    codigo,
    n: armadilhas.reduce(
      (soma, a) => soma + (Number(((a.capturas ?? {}) as Record<string, unknown>)[codigo]) || 0),
      0,
    ),
  }))
}

/** Teve captura: alguma quantidade lançada ou o refil foi trocado (refil só é trocado com insetos). */
function temCaptura(a: PontoOs) {
  return (
    a.refil === 'T' ||
    Object.values((a.capturas ?? {}) as Record<string, number>).some((n) => Number(n) > 0)
  )
}

/** Pizza e tabela do geral de insetos capturados nas armadilhas luminosas. */
function pizzaInsetos(w: EscritorPdf, fonte: PDFFont, todas: PontoOs[]) {
  // A que não estava no local não entra na conta.
  const armadilhas = todas.filter((a) => a.situacao_armadilha !== 'NL')
  const fatias = totalCapturas(armadilhas).map(({ codigo, n }) => ({
    rotulo: ESPECIES[codigo],
    n,
    cor: CORES_INSETOS[codigo],
  }))
  const total = fatias.reduce((soma, f) => soma + f.n, 0)
  // Refil trocado = houve captura, mesmo que o técnico tenha deixado a quantidade em 0.
  const comCaptura = armadilhas.filter((a) => temCaptura(a)).length
  if (total === 0) {
    const n = armadilhas.length
    w.campo(
      'Capturas',
      comCaptura === 0
        ? `Nenhum inseto capturado nas ${n} armadilhas.`
        : comCaptura === n
          ? `Houve captura de insetos ${n === 1 ? 'na armadilha' : `nas ${n} armadilhas`} (refil trocado).`
          : `Houve captura de insetos em ${comCaptura} de ${n} armadilhas (refil trocado).`,
    )
    return
  }
  desenharPizza(
    w,
    fonte,
    'Insetos capturados — geral das armadilhas',
    fatias,
    `${comCaptura} de ${armadilhas.length} armadilhas com captura`,
  )
}

/** OS de implantação: só o que foi instalado e onde (sem consumo, captura nem nível). */
export function escreverImplantacao(
  w: EscritorPdf,
  fonte: PDFFont,
  negrito: PDFFont,
  dados: DadosPragas,
) {
  w.secao('Implantação: pontos instalados')
  for (const { titulo, total, areas } of resumoImplantacao(dados.pontos)) {
    w.campo(titulo, `${total} no total`)
    desenharGrade(
      w,
      fonte,
      negrito,
      areas.map((a) => ({ titulo: a.area, linhas: a.linhas })),
      titulo,
    )
  }
  if (dados.produtos.length > 0) escreverProdutos(w, dados.produtos)
}

const TIPOS_INSTALADOS = {
  porta_isca: 'Porta-iscas',
  armadilha_luminosa: 'Armadilhas luminosas',
  feromonio: 'Armadilhas com feromônio',
  armadilha_moscas: 'Armadilhas de moscas',
} as const

/** Por tipo e área: "10 un. (nº 1-10) · Porta-isca externo · Isca parafinada". */
export function resumoImplantacao(pontos: PontoOs[]) {
  return Object.entries(TIPOS_INSTALADOS).flatMap(([tipo, titulo]) => {
    const doTipo = pontos.filter((p) => p.tipo === tipo)
    if (doTipo.length === 0) return []
    const areas = new Map<string, Map<string, number[]>>()
    for (const p of doTipo) {
      const area = p.area.trim()
      const detalhe = [
        FORMAS_ISCAGEM[p.forma_iscagem as keyof typeof FORMAS_ISCAGEM],
        TIPOS_ISCA[p.tipo_isca as keyof typeof TIPOS_ISCA],
        tipo === 'armadilha_luminosa' && nomeModeloArmadilha(p.modelo_armadilha),
      ]
        .filter(Boolean)
        .join(' · ')
      const grupos = areas.get(area) ?? new Map<string, number[]>()
      grupos.set(detalhe, [...(grupos.get(detalhe) ?? []), p.numero])
      areas.set(area, grupos)
    }
    return [
      {
        titulo,
        total: doTipo.length,
        areas: [...areas].map(([area, grupos]) => ({
          area,
          linhas: [...grupos].map(([detalhe, numeros]) =>
            [`${numeros.length} un. (nº ${escreverFaixas(numeros)})`, detalhe]
              .filter(Boolean)
              .join(' · '),
          ),
        })),
      },
    ]
  })
}

export function escreverPragas(
  w: EscritorPdf,
  fonte: PDFFont,
  negrito: PDFFont,
  os: OsCompleta,
  dados: DadosPragas,
) {
  const escopo = (os.escopo ?? {}) as EscopoPragas
  const checklist = (os.execucao?.checklist ?? {}) as ChecklistPragas
  const portaIscas = dados.pontos.filter((p) => p.tipo === 'porta_isca')
  const armadilhas = dados.pontos.filter((p) => p.tipo === 'armadilha_luminosa')
  const feromonios = dados.pontos.filter((p) => p.tipo === 'feromonio')
  const moscas = dados.pontos.filter((p) => p.tipo === 'armadilha_moscas')

  w.secao('Controle de roedores')
  w.campo('Pragas alvo', (checklist.pragas_alvo ?? escopo.pragas_alvo ?? []).join(', '))
  const sugestao = sugerirNivelRoedores(portaIscas.map((p) => p.situacao))
  w.campo(
    'Nível de infestação',
    checklist.nivel_infestacao
      ? `${NIVEIS[checklist.nivel_infestacao]} (${sugestao.percentual.toFixed(0)}% das iscas visitadas com consumo)`
      : '',
  )
  w.campo('Porta-iscas', `${portaIscas.length} no total`)
  desenharGrade(
    w,
    fonte,
    negrito,
    resumoPorArea(portaIscas).map((l) => ({ titulo: l.area, linhas: [l.texto] })),
    'Porta-iscas',
  )
  pizzaIscas(w, fonte, portaIscas)
  pizzaColas(w, fonte, portaIscas)
  pizzaTrex(w, fonte, portaIscas)
  w.campo('Sem acesso', checklist.sem_acesso)
  w.campo('Quebrados', checklist.quebrados)
  w.campo('Comentários', checklist.comentarios_roedores)

  escreverProgramas(w, os.escopo, checklist)
  const produtosInsetos = dados.produtos.filter((p) => controleDoProduto(p) === 'insetos')
  escreverProdutos(
    w,
    dados.produtos.filter((p) => controleDoProduto(p) === 'roedores'),
    produtosInsetos.length > 0 ? 'Produtos utilizados no controle de roedores' : undefined,
  )

  if (armadilhas.length > 0) {
    const contrato = escopo.armadilhas_contrato ?? armadilhas.length
    w.secao(
      `Armadilhas luminosas (${contrato} ${contrato === 1 ? 'unidade' : 'unidades'} no contrato)`,
    )
    // Mesma grade de 3 colunas dos porta-iscas: uma "ficha" curta por armadilha.
    desenharGrade(
      w,
      fonte,
      negrito,
      armadilhas.map((a) => {
        if (a.situacao_armadilha === 'NL')
          return {
            titulo: `${String(a.numero).padStart(2, '0')} · ${a.area}`,
            linhas: [
              `Modelo ${nomeModeloArmadilha(a.modelo_armadilha) || '—'}`,
              'Não está no local',
              ...(a.observacao?.trim() ? [`Obs.: ${a.observacao.trim()}`] : []),
            ],
          }
        const capturas = Object.entries((a.capturas ?? {}) as Record<string, number>)
          .filter(([, n]) => n > 0)
          .map(([codigo, n]) => `${ESPECIES[codigo as keyof typeof ESPECIES] ?? codigo} ${n}`)
          .join(', ')
        return {
          titulo: `${String(a.numero).padStart(2, '0')} · ${a.area}`,
          // Rótulo e valor ficam juntos (espaço não-quebrável) quando a linha quebra.
          linhas: [
            `Modelo ${nomeModeloArmadilha(a.modelo_armadilha) || '—'}`,
            `Refil ${a.refil ?? '—'} · Higiene ${a.higiene ?? '—'}`,
            `Situação ${a.situacao_armadilha ?? '—'}`,
            `Lâmpadas trocadas: ${a.lampadas_trocadas == null ? '—' : a.lampadas_trocadas ? 'sim' : 'não'}`,
            `Última troca de lâmpada: ${a.ultima_troca_lampada ? formatarData(a.ultima_troca_lampada) : '—'}`,
            `Capturas: ${capturas || (a.refil === 'T' ? 'houve captura (refil trocado)' : 'nenhuma')}`,
            ...(a.observacao_fixa?.trim() ? [`Obs.: ${a.observacao_fixa.trim()}`] : []),
          ],
        }
      }),
      'Armadilhas luminosas',
    )
    w.campo('Legenda', LEGENDA_ARMADILHAS)
    w.campo('Observação', 'Troca de lâmpada com custo à parte.')
    w.secao('Capturas nas armadilhas luminosas')
    pizzaInsetos(w, fonte, armadilhas)
  }

  if (feromonios.length > 0) {
    w.secao('Monitoramento — armadilha adesiva com feromônios e atrativos alimentares')
    w.campo('Objetivo', escopo.objetivo_feromonio)
    desenharGrade(
      w,
      fonte,
      negrito,
      feromonios.map((f) => {
        const qtd = ((f.capturas ?? {}) as Record<string, number>).qtd
        return {
          titulo: `${String(f.numero).padStart(2, '0')} · ${f.area}`,
          linhas: [
            `Última troca: ${f.ultima_troca_lampada ? formatarData(f.ultima_troca_lampada) : '—'}`,
            `Situação ${f.refil ?? '—'} · Higiene ${f.higiene ?? '—'}`,
            `Qtd: ${qtd ?? '—'}`,
            ...(f.observacao?.trim() ? [`Pragas: ${f.observacao.trim()}`] : []),
          ],
        }
      }),
      'Armadilhas de feromônio',
    )
    w.campo('Legenda', LEGENDA_FEROMONIO)
  }

  if (moscas.length > 0) {
    w.secao('Monitoramento — armadilha biológica para captura de moscas')
    for (const m of moscas) {
      w.campo(
        `${String(m.numero).padStart(2, '0')} · ${m.area}`,
        [
          `refil ${m.refil ? REFIL[m.refil as keyof typeof REFIL] : '—'}`,
          `higiene ${m.higiene ? HIGIENE[m.higiene as keyof typeof HIGIENE] : '—'}`,
          `nível ${m.nivel ? NIVEIS[m.nivel as keyof typeof NIVEIS] : '—'}`,
          m.observacao?.trim(),
        ]
          .filter(Boolean)
          .join(' · '),
      )
    }
  }

  if (escopo.subtipo === 'insetos_roedores') {
    w.secao('Controle de insetos')
    w.campo('Áreas do cliente', escopo.areas_insetos)
    w.campo('Pragas combatidas', escopo.pragas_insetos)
    w.campo(
      'Monitoramento',
      checklist.monitoramento_insetos
        ? 'Realizado nas áreas descritas'
        : 'Realizado, porém sem necessidade de aplicação conforme avaliação técnica',
    )
    for (const i of dados.insetos) {
      w.campo(
        i.area,
        [
          PRAGAS_INSETOS[i.praga as keyof typeof PRAGAS_INSETOS],
          i.nivel && `nível ${NIVEIS[i.nivel as keyof typeof NIVEIS]}`,
          i.condicoes,
          i.principio_ativo,
          i.quantidade,
          i.diluente && (DILUENTES[i.diluente as keyof typeof DILUENTES] ?? i.diluente),
          i.calda && `calda ${i.calda} L`,
          i.procedimento && PROCEDIMENTOS[i.procedimento as keyof typeof PROCEDIMENTOS],
        ]
          .filter(Boolean)
          .join(' · '),
      )
    }
  }

  escreverProdutos(w, produtosInsetos, 'Produtos utilizados no controle de insetos')

  if ((escopo.locais_planilha ?? []).length > 0) {
    w.secao('Locais com planilha de ocorrência de pragas')
    for (const local of escopo.locais_planilha ?? []) {
      w.campo(local, checklist.planilha_vistos?.[local] ? 'Visto técnico: sim' : 'Visto técnico: —')
    }
  }

  const ocorrencias = Object.entries(checklist.ocorrencias ?? {}).filter(
    ([, o]) => o && (o.vivos != null || o.mortos != null || o.comentario?.trim()),
  )
  if (escopo.planilha_ocorrencias) {
    w.secao('Planilha de gerenciamento de ocorrências com pragas')
    if (ocorrencias.length === 0) w.campo('Ocorrências', 'Nenhuma praga encontrada')
    for (const [tipo, o] of ocorrencias) {
      w.campo(
        OCORRENCIAS[tipo as keyof typeof OCORRENCIAS] ?? tipo,
        [`vivos ${o?.vivos ?? 0}`, `mortos ${o?.mortos ?? 0}`, o?.comentario?.trim()]
          .filter(Boolean)
          .join(' · '),
      )
    }
  }

  w.secao('Observações gerais')
  w.campo(
    'Medidas preventivas',
    checklist.medidas_preventivas == null
      ? ''
      : checklist.medidas_preventivas
        ? `Sim: ${checklist.medidas_descricao ?? ''}`
        : 'Não',
  )
  w.campo('Locais de aplicação', checklist.comentarios_aplicacao)
  w.campo('Solicitações do cliente', checklist.solicitacoes_cliente)
  if (escopo.envelope) {
    w.campo(
      'Envelope entregue',
      checklist.envelope_entregue == null
        ? ''
        : checklist.envelope_entregue
          ? ['Sim', checklist.envelope_documentos?.trim()].filter(Boolean).join(': ')
          : 'Não',
    )
    if (checklist.envelope_entregue) w.campo('Recebido por', checklist.envelope_responsavel)
  }
}

/** Produtos programados (aplicações prontas do contrato): o que o técnico marcou. */
export function escreverProgramas(w: EscritorPdf, escopoOs: unknown, checklistOs: unknown) {
  const programas = ((escopoOs ?? {}) as EscopoProgramas).programas ?? []
  const marcacoes = ((checklistOs ?? {}) as ChecklistProgramas).programas ?? {}
  for (const g of programas) {
    const m = marcacoes[g.id]
    w.secao(g.titulo)
    w.campo('Áreas do cliente', g.areas)
    w.campo('Nível de infestação', m?.nivel ? NIVEIS[m.nivel] : '')
    w.campo(
      'Condições das áreas',
      m?.condicoes ? (CONDICOES[m.condicoes as keyof typeof CONDICOES] ?? m.condicoes) : '',
    )
    const marcadas = dosesMarcadas(g, m)
    if (marcadas.length === 0) w.campo('Aplicado', 'Nenhum produto marcado')
    for (const { produto, texto } of marcadas) {
      w.item(texto, produto.alvos ? `Alvos: ${produto.alvos}` : undefined)
    }
  }
}

/** Produtos usados na OS (pragas e controle só de insetos ou roedores). */
export function escreverProdutos(
  w: EscritorPdf,
  produtos: ProdutoOs[],
  titulo = 'Produtos utilizados',
) {
  if (produtos.length === 0) return
  w.secao(titulo)
  for (const p of produtos) {
    w.campo(
      nomeDoProduto(p),
      [
        FORMAS_PRODUTO[p.forma as keyof typeof FORMAS_PRODUTO],
        p.unidades != null && `${p.unidades.toLocaleString('pt-BR')} un`,
        p.gramas != null && `${p.gramas.toLocaleString('pt-BR')} g`,
        p.ml != null && textoMl(p.ml),
      ]
        .filter(Boolean)
        .join(' · '),
    )
  }
}
