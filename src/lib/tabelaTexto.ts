/*
 * Tabela dentro de um texto livre (ex.: o escopo da proposta), sem mudar o banco: cada
 * linha da tabela é uma linha do texto que começa com "|", com as colunas separadas por
 * "|". Ex.:
 *
 *   | **Nº** | **Local** | **Modelo** |
 *   | 1 | Administrativo | Libell simples |
 *
 * Célula entre ** sai em negrito; linha com todas as células em negrito é o cabeçalho.
 * Uma linha com uma célula só ocupa a largura toda (título no meio da tabela).
 * Colar uma tabela do Word converte para esse formato (htmlParaTextoComTabela).
 */

export type BlocoTexto = { tipo: 'texto'; texto: string } | { tipo: 'tabela'; linhas: string[][] }

export const ehLinhaDeTabela = (linha: string) => linha.trim().startsWith('|')

/** "| a | b |" → ["a", "b"]. */
export function celulasDaLinha(linha: string): string[] {
  let l = linha.trim()
  if (l.startsWith('|')) l = l.slice(1)
  if (l.endsWith('|')) l = l.slice(0, -1)
  return l.split('|').map((c) => c.trim())
}

/** Separa o texto em trechos de texto comum e tabelas (linhas seguidas começando com "|"). */
export function separarTabelas(texto: string): BlocoTexto[] {
  const blocos: BlocoTexto[] = []
  let comum: string[] = []
  let tabela: string[][] = []
  const fecharComum = () => {
    if (comum.length) blocos.push({ tipo: 'texto', texto: comum.join('\n') })
    comum = []
  }
  const fecharTabela = () => {
    if (tabela.length) blocos.push({ tipo: 'tabela', linhas: tabela })
    tabela = []
  }
  for (const linha of texto.split('\n')) {
    if (ehLinhaDeTabela(linha)) {
      fecharComum()
      tabela.push(celulasDaLinha(linha))
    } else {
      fecharTabela()
      comum.push(linha)
    }
  }
  fecharComum()
  fecharTabela()
  return blocos
}

/** Célula escrita entre ** (negrito inteiro). */
export const celulaNegrito = (c: string) => /^\*\*[\s\S]+\*\*$/.test(c.trim())

/** Linha de cabeçalho: todas as células preenchidas estão em negrito. */
export const linhaCabecalho = (linha: string[]) => {
  const cheias = linha.filter((c) => c.trim())
  return cheias.length > 0 && cheias.every(celulaNegrito)
}

/** Modelo do botão "Inserir tabela". */
export const MODELO_TABELA = [
  '| **Nº** | **Local** | **Descrição** |',
  '| 1 |  |  |',
  '| 2 |  |  |',
].join('\n')

const limpar = (t: string) =>
  t
    .replace(/[ \s]+/g, ' ')
    .replace(/\|/g, '/')
    .trim()

/** Texto de um elemento do Word (parágrafos e quebras dentro da célula viram espaço). */
function textoDe(el: Element): string {
  let s = ''
  const andar = (no: Node) => {
    if (no.nodeType === Node.TEXT_NODE) s += no.textContent ?? ''
    else if (no.nodeType === Node.ELEMENT_NODE) {
      const bloco = /^(P|DIV|BR|LI|H\d)$/.test((no as Element).tagName)
      if (bloco) s += ' '
      no.childNodes.forEach(andar)
      if (bloco) s += ' '
    }
  }
  el.childNodes.forEach(andar)
  return limpar(s)
}

/** O Word marca negrito com <b>/<strong> ou font-weight no estilo. */
function emNegrito(el: Element): boolean {
  if (el.tagName === 'TH') return true
  const texto = textoDe(el)
  if (!texto) return false
  let negrito = ''
  for (const b of el.querySelectorAll(
    'b, strong, [style*="font-weight:bold"], [style*="font-weight: bold"], [style*="font-weight:700"]',
  ))
    negrito += b.textContent ?? ''
  return limpar(negrito).length >= texto.length
}

function linhasDaTabela(tabela: HTMLTableElement): string[] {
  // Grade com as células mescladas (rowspan) ocupando o espaço de baixo, vazio.
  const grade: (string | undefined)[][] = []
  const unica: boolean[] = []
  Array.from(tabela.rows).forEach((tr, r) => {
    grade[r] ??= []
    const celulas = Array.from(tr.cells)
    unica[r] = celulas.length === 1 && celulas[0].colSpan > 1
    let c = 0
    for (const td of celulas) {
      while (grade[r][c] !== undefined) c++
      const texto = textoDe(td)
      const valor = texto && emNegrito(td) ? `**${texto}**` : texto
      for (let dr = 0; dr < Math.max(1, td.rowSpan); dr++) {
        grade[r + dr] ??= []
        for (let dc = 0; dc < Math.max(1, td.colSpan); dc++)
          grade[r + dr][c + dc] = dr === 0 && dc === 0 ? valor : ''
      }
      c += Math.max(1, td.colSpan)
    }
  })
  const colunas = Math.max(0, ...grade.map((l) => l.length))
  return grade
    .map((linha, r) => {
      if (unica[r]) return `| ${linha[0] ?? ''} |`
      const cel = Array.from({ length: colunas }, (_, c) => linha[c] ?? '')
      return `| ${cel.join(' | ')} |`
    })
    .filter((l) => l.replace(/[|\s]/g, ''))
}

const BLOCOS = new Set(['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TR'])

/**
 * HTML colado (Word, Excel, navegador) → texto com as tabelas no formato "| a | b |".
 * Devolve null quando não há tabela: aí a colagem segue normal.
 */
export function htmlParaTextoComTabela(html: string): string | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  if (!doc.body.querySelector('table')) return null
  const saida: string[] = []
  const percorrer = (no: Element) => {
    for (const filho of Array.from(no.children)) {
      if (filho.tagName === 'TABLE') {
        // Tabela dentro de tabela: fica com a de fora.
        saida.push(...linhasDaTabela(filho as HTMLTableElement))
      } else if (BLOCOS.has(filho.tagName) && !filho.querySelector('table')) {
        const t = textoDe(filho)
          // Marcadores de lista do Word (·, •, , §) viram "- ".
          .replace(/^[·•\u{f0b7}\u{f0a7}\u{f0d8}\u{f0fc}§]\s*/u, '- ')
        // Parágrafo todo em negrito (título) continua em negrito.
        saida.push(t && !t.startsWith('- ') && emNegrito(filho) ? `**${t}**` : t)
      } else if (filho.tagName === 'BR') {
        saida.push('')
      } else {
        percorrer(filho)
      }
    }
  }
  percorrer(doc.body)
  // Sem linhas vazias repetidas nem nas pontas.
  return saida
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
