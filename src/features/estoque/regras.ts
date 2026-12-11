/*
 * Sala de produtos: contas e textos que não dependem do banco.
 * O estoque é contado na unidade de controle do produto (mL, g ou un).
 */

export type UnidadeEstoque = 'ml' | 'g' | 'un'

export const NOME_UNIDADE: Record<UnidadeEstoque, string> = { ml: 'mL', g: 'g', un: 'un' }

export const STATUS_PEDIDO: Record<string, string> = {
  pedido: 'Pedido',
  retirado: 'Retirado',
  devolvido: 'Devolvido',
  cancelado: 'Cancelado',
}

const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/** 5000, 'ml' → "5.000 mL" */
export function formatarQtd(valor: number | null | undefined, unidade: string): string {
  if (valor == null) return '—'
  return `${numero.format(valor)} ${NOME_UNIDADE[unidade as UnidadeEstoque] ?? unidade}`
}

/** "1.500,5" / "1500.5" / "200" → número; vazio ou inválido → null. */
export function lerQtd(texto: string): number | null {
  const limpo = texto.trim().replace(/\s/g, '')
  if (!limpo) return null
  // Com vírgula, o ponto é separador de milhar ("1.500,5"). Sem vírgula, "1.000" e
  // "10.000" também são milhar (três dígitos depois do ponto); "12.5" é decimal.
  const normal = limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(limpo)
      ? limpo.replace(/\./g, '')
      : limpo
  const n = Number(normal)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

/** Nome do produto como aparece na lista: comercial (princípio ativo). */
export function nomeProduto(p: { nome_comercial: string | null; principio_ativo: string }): string {
  return p.nome_comercial ? `${p.nome_comercial} (${p.principio_ativo})` : p.principio_ativo
}

/**
 * A diferença entre o gasto e o lançado nas O.S passou da margem?
 * Gasto zero com lançamento também é alerta (lançou sem ter retirado).
 */
export function foraDaMargem(gasto: number | null, lancado: number, margem: number): boolean {
  if (gasto == null) return false
  if (gasto <= 0) return lancado > 0
  return Math.abs(gasto - lancado) / gasto > margem / 100
}

/** O disponível ficou abaixo do mínimo? (sem mínimo, nunca) */
export function precisaComprar(disponivel: number, minimo: number | null): boolean {
  return minimo != null && disponivel < minimo
}
