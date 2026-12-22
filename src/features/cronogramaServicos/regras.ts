import { somarDias, somarMeses } from '@/lib/datas'

/*
 * Cronograma dos serviços de contrato: a conta das datas e da situação de cada linha.
 * A data é de cada item: um local com 5 caixas feitas num dia e 5 em outro tem dois grupos,
 * e a próxima limpeza conta do grupo mais antigo.
 */

export const CATEGORIAS = [
  { valor: 'insetos', nome: 'CI geral' },
  { valor: 'reservatorio', nome: 'Reservatórios' },
  { valor: 'coifa', nome: 'Coifas' },
  { valor: 'bebedouro', nome: 'Bebedouros' },
  { valor: 'succao', nome: 'Sucção' },
  { valor: 'ar_condicionado', nome: 'Ar-condicionado' },
  { valor: 'veiculo', nome: 'CI veículos' },
] as const
export type CategoriaLinha = (typeof CATEGORIAS)[number]['valor']

/** Como se chama um item de cada categoria ("3 reservatórios", "1 coifa"). */
const ITEM: Record<CategoriaLinha, [string, string]> = {
  insetos: ['item', 'itens'],
  reservatorio: ['reservatório', 'reservatórios'],
  coifa: ['coifa', 'coifas'],
  bebedouro: ['bebedouro', 'bebedouros'],
  succao: ['item', 'itens'],
  ar_condicionado: ['aparelho', 'aparelhos'],
  veiculo: ['veículo', 'veículos'],
}
export function contarItens(categoria: CategoriaLinha, n: number) {
  return `${n} ${ITEM[categoria][n === 1 ? 0 : 1]}`
}

export type PontoDaLinha = { id: string; numero: number; area: string; litros: number | null }
export type GrupoDaLinha = {
  data: string | null
  quantidade: number | null
  pontos: PontoDaLinha[]
}
export type Linha = {
  id: string
  categoria: CategoriaLinha
  nome: string
  cliente_id: string | null
  endereco_id: string | null
  cliente: string | null
  endereco: string | null
  tipo: 'contrato' | 'avulsa'
  itens: string | null
  quantidade: number | null
  filtro: string | null
  periodicidade_meses: number
  observacoes: string | null
  ativo: boolean
  grupos: GrupoDaLinha[] | null
  ultimo: {
    operadores: string | null
    inicio: string | null
    termino: string | null
    observacao: string | null
    os_id: string | null
    os_numero: string | null
  } | null
  agendada: { id: string; numero: string; data: string } | null
}

export type Situacao = 'atrasado' | 'proximo' | 'sem_data' | 'em_dia' | 'encerrado'
export const NOME_SITUACAO: Record<Situacao, string> = {
  atrasado: 'Atrasado',
  proximo: 'Vence em 30 dias',
  sem_data: 'Sem data',
  em_dia: 'Em dia',
  encerrado: 'Encerrado',
}

/** A próxima data de um grupo feito em `data`. */
export function proximaData(data: string | null, meses: number) {
  return data ? somarMeses(data, meses) : null
}

/** A próxima data da linha: a do grupo mais antigo; sem data em algum grupo, não há. */
export function proximaDaLinha(l: Pick<Linha, 'grupos' | 'periodicidade_meses'>) {
  const datas = (l.grupos ?? []).map((g) => g.data)
  if (!datas.length || datas.some((d) => !d)) return null
  return proximaData(datas.sort()[0], l.periodicidade_meses)
}

export function situacaoDaLinha(
  l: Pick<Linha, 'grupos' | 'periodicidade_meses' | 'ativo'>,
  hoje: string,
): Situacao {
  if (!l.ativo) return 'encerrado'
  const proxima = proximaDaLinha(l)
  if (!proxima) return 'sem_data'
  if (proxima < hoje) return 'atrasado'
  return proxima <= somarDias(hoje, 30) ? 'proximo' : 'em_dia'
}

const simples = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const palavras = (s: string) => simples(s).match(/[a-z0-9]{2,}/g) ?? []

export function filtrarLinhas<T extends Linha>(linhas: readonly T[], termo: string): T[] {
  const busca = palavras(termo)
  if (!busca.length) return [...linhas]
  return linhas.filter((l) => {
    const texto = simples(
      [l.nome, l.cliente, l.endereco, l.itens, l.filtro, l.observacoes].filter(Boolean).join(' '),
    )
    return busca.every((p) => texto.includes(p))
  })
}

const COMUNS = new Set(['de', 'da', 'do', 'ltda', 'sa', 'etapa', 'cond', 'condominio'])

/** Quanto do nome da linha aparece no nome do cliente/unidade (0 a 1), para sugerir. */
export function semelhanca(a: string, b: string) {
  const x = new Set(palavras(a).filter((p) => !COMUNS.has(p)))
  const y = new Set(palavras(b).filter((p) => !COMUNS.has(p)))
  const iguais = [...x].filter((p) => y.has(p)).length
  return iguais / (Math.min(x.size, y.size) || 1)
}

/** "Cond. Las Brisas (LR) - 2ª etapa" → "cond las brisas": junta as linhas do mesmo cliente. */
export function raizDoNome(nome: string) {
  return palavras(nome.split(/\s[-–]\s|\(|_/)[0]).join(' ')
}

/**
 * "02 - 2m³, 01 - 1m³" → [1000, 2000, 2000]: os litros de cada caixa, para reconhecer a
 * etapa pela O.S. Nulo se sobrar número que não dá para entender.
 */
export function capacidadesDe(itens: string): number[] | null {
  const litros: number[] = []
  const resto = itens.replace(
    /(\d+)\s*[-–x]\s*(\d+(?:[.,]\d+)?)\s*m[³3]/gi,
    (_, q: string, m: string) => {
      for (let i = 0; i < Math.min(Number(q), 60); i++)
        litros.push(Math.round(Number(m.replace(',', '.')) * 1000))
      return ' '
    },
  )
  return litros.length && !/\d/.test(resto) ? litros.sort((a, b) => a - b) : null
}
