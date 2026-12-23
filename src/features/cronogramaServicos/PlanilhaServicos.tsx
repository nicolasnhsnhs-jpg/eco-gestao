import { ArrowDown, ArrowUp, CalendarCheck, Pencil, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { formatarData } from '@/lib/datas'
import { cn } from '@/lib/utils'

import {
  CATEGORIAS,
  contarItens,
  filtrarLinhas,
  NOME_SITUACAO,
  proximaData,
  type CategoriaLinha,
  type Linha,
  type Situacao,
} from './regras'

/*
 * O cronograma com cara da planilha de Excel que as gurias usavam: uma aba por serviço embaixo,
 * grade com cabeçalho e primeira coluna travados, a linha pintada pela situação.
 */

export type LinhaPlanilha = Linha & { situacao: Situacao; proxima: string | null }

const FUNDO: Record<Situacao, string> = {
  atrasado: 'bg-red-100',
  proximo: 'bg-yellow-100',
  em_dia: 'bg-white',
  sem_data: 'bg-white',
  encerrado: 'bg-gray-100 text-texto-suave',
}
const TEXTO_SITUACAO: Record<Situacao, string> = {
  atrasado: 'font-bold text-perigo',
  proximo: 'font-semibold text-alerta',
  em_dia: 'text-verde-escuro',
  sem_data: 'text-texto-suave',
  encerrado: 'text-texto-suave',
}

type Coluna = 'nome' | 'itens' | 'ultima' | 'proxima' | 'situacao' | 'operadores'
const hora = (h: string | null | undefined) => h?.slice(0, 5) ?? ''
const ultimaDe = (l: Linha) =>
  (l.grupos ?? [])
    .map((g) => g.data)
    .filter(Boolean)
    .sort()
    .at(-1) ?? null
const ORDEM_SITUACAO: Situacao[] = ['atrasado', 'proximo', 'sem_data', 'em_dia', 'encerrado']

function valorParaOrdenar(l: LinhaPlanilha, c: Coluna): string {
  if (c === 'nome') return l.nome.toLocaleLowerCase('pt-BR')
  if (c === 'itens') return (l.itens ?? '').toLocaleLowerCase('pt-BR')
  if (c === 'ultima') return ultimaDe(l) ?? '0'
  if (c === 'proxima') return l.proxima ?? '9'
  if (c === 'situacao') return String(ORDEM_SITUACAO.indexOf(l.situacao))
  return (l.ultimo?.operadores ?? '').toLocaleLowerCase('pt-BR')
}

type Ordem = { coluna: Coluna; desce: boolean }
function Cabecalho({
  coluna,
  ordem,
  aoOrdenar,
  children,
}: {
  coluna?: Coluna
  ordem: Ordem
  aoOrdenar: (o: Ordem) => void
  children: string
}) {
  return (
    <th
      scope="col"
      aria-sort={
        coluna && ordem.coluna === coluna ? (ordem.desce ? 'descending' : 'ascending') : undefined
      }
      className="sticky top-0 z-10 border border-verde-escuro bg-verde px-2 py-1.5 text-left text-xs font-bold whitespace-nowrap text-white"
    >
      {coluna ? (
        <button
          type="button"
          className="flex items-center gap-1 hover:underline"
          title="Ordenar por esta coluna"
          onClick={() =>
            aoOrdenar({ coluna, desce: ordem.coluna === coluna ? !ordem.desce : false })
          }
        >
          {children}
          {ordem.coluna === coluna &&
            (ordem.desce ? (
              <ArrowDown className="size-3" aria-hidden />
            ) : (
              <ArrowUp className="size-3" aria-hidden />
            ))}
        </button>
      ) : (
        children
      )}
    </th>
  )
}

export function PlanilhaServicos({
  linhas,
  categoriaInicial,
  aoFechar,
  aoEditar,
  aoRegistrar,
}: {
  linhas: LinhaPlanilha[]
  categoriaInicial: CategoriaLinha
  aoFechar: () => void
  aoEditar: (l: Linha) => void
  aoRegistrar: (l: Linha) => void
}) {
  const [aba, setAba] = useState<CategoriaLinha>(categoriaInicial)
  const [termo, setTermo] = useState('')
  const [encerrados, setEncerrados] = useState(false)
  const [ordem, setOrdem] = useState<Ordem>({
    coluna: 'nome',
    desce: false,
  })

  // Tela cheia: a página de trás não rola, e Esc fecha (se não houver janela aberta por cima).
  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) aoFechar()
    }
    window.addEventListener('keydown', tecla)
    return () => {
      document.body.style.overflow = antes
      window.removeEventListener('keydown', tecla)
    }
  }, [aoFechar])

  const daAba = linhas.filter((l) => l.categoria === aba && (encerrados || l.ativo))
  const visiveis = filtrarLinhas(daAba, termo).sort((a, b) => {
    const x = valorParaOrdenar(a, ordem.coluna)
    const y = valorParaOrdenar(b, ordem.coluna)
    return (ordem.desce ? y.localeCompare(x) : x.localeCompare(y)) || a.nome.localeCompare(b.nome)
  })
  const temItens = daAba.some((l) => l.itens || l.quantidade)
  const temFiltro = daAba.some((l) => l.filtro)
  const temAvulsa = daAba.some((l) => l.tipo === 'avulsa')
  const contagem = (s: Situacao) => daAba.filter((l) => l.situacao === s).length

  const celula = 'border border-gray-300 px-2 py-1 align-top'

  return (
    <div
      role="region"
      aria-label="Serviços de contrato em modo planilha"
      className="fixed inset-0 z-40 flex flex-col bg-white"
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-borda bg-fundo-suave px-3 py-2">
        <h2 className="text-lg font-bold">Serviços de contrato · planilha</h2>
        <div className="relative min-w-56 flex-1">
          <Search
            className="pointer-events-none absolute top-2 left-2.5 size-4 text-texto-suave"
            aria-hidden
          />
          <input
            type="search"
            aria-label="Pesquisar nesta aba"
            placeholder="Pesquisar nesta aba"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            className="h-8 w-full rounded-lg border border-borda bg-white pr-2 pl-8 text-sm"
          />
        </div>
        <label className="flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={encerrados}
            onChange={(e) => setEncerrados(e.target.checked)}
          />
          Mostrar encerrados
        </label>
        <p className="flex gap-3 text-xs">
          <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-perigo">
            {contagem('atrasado')} atrasado(s)
          </span>
          <span className="rounded bg-yellow-100 px-1.5 py-0.5 font-semibold text-alerta">
            {contagem('proximo')} vencem em 30 dias
          </span>
        </p>
        <button
          type="button"
          onClick={aoFechar}
          className="flex h-9 items-center gap-1 rounded-xl border border-borda bg-white px-3 text-sm font-semibold hover:bg-lima-claro"
        >
          <X className="size-4" aria-hidden /> Fechar planilha
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky top-0 left-0 z-20 w-10 border border-verde-escuro bg-verde-escuro px-1 text-xs text-white"
              >
                <span className="sr-only">Linha</span>
              </th>
              <Cabecalho coluna="nome" ordem={ordem} aoOrdenar={setOrdem}>
                Cliente
              </Cabecalho>
              {temItens && (
                <Cabecalho coluna="itens" ordem={ordem} aoOrdenar={setOrdem}>
                  Itens
                </Cabecalho>
              )}
              {temFiltro && (
                <Cabecalho ordem={ordem} aoOrdenar={setOrdem}>
                  Filtro
                </Cabecalho>
              )}
              {temAvulsa && (
                <Cabecalho ordem={ordem} aoOrdenar={setOrdem}>
                  Tipo
                </Cabecalho>
              )}
              <Cabecalho coluna="ultima" ordem={ordem} aoOrdenar={setOrdem}>
                Última
              </Cabecalho>
              <Cabecalho coluna="proxima" ordem={ordem} aoOrdenar={setOrdem}>
                Próxima
              </Cabecalho>
              <Cabecalho coluna="situacao" ordem={ordem} aoOrdenar={setOrdem}>
                Situação
              </Cabecalho>
              <Cabecalho coluna="operadores" ordem={ordem} aoOrdenar={setOrdem}>
                Operadores
              </Cabecalho>
              <Cabecalho ordem={ordem} aoOrdenar={setOrdem}>
                Início
              </Cabecalho>
              <Cabecalho ordem={ordem} aoOrdenar={setOrdem}>
                Término
              </Cabecalho>
              <Cabecalho ordem={ordem} aoOrdenar={setOrdem}>
                O.S
              </Cabecalho>
              <Cabecalho ordem={ordem} aoOrdenar={setOrdem}>
                Observações
              </Cabecalho>
              <Cabecalho ordem={ordem} aoOrdenar={setOrdem}>
                Ações
              </Cabecalho>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l, i) => {
              const grupos = (l.grupos ?? []).filter((g) => g.data || (l.grupos ?? []).length > 1)
              const varios = grupos.length > 1
              return (
                <tr
                  key={l.id}
                  onDoubleClick={() => aoEditar(l)}
                  className={cn(FUNDO[l.situacao], 'hover:brightness-95')}
                >
                  <td
                    className={cn(
                      celula,
                      'sticky left-0 bg-gray-100 text-center text-xs text-texto-suave',
                    )}
                  >
                    {i + 1}
                  </td>
                  <td className={cn(celula, 'min-w-64 font-semibold')}>
                    {l.nome}
                    {l.cliente_id ? (
                      l.cliente &&
                      l.cliente !== l.nome && (
                        <Link
                          to={`/clientes/${l.cliente_id}`}
                          className="block text-xs font-normal text-verde underline"
                        >
                          {l.cliente}
                        </Link>
                      )
                    ) : (
                      <span className="block text-xs font-normal text-alerta">
                        sem cliente ligado
                      </span>
                    )}
                  </td>
                  {temItens && (
                    <td className={cn(celula, 'min-w-40')}>
                      {l.itens ?? (l.quantidade ? contarItens(l.categoria, l.quantidade) : '')}
                    </td>
                  )}
                  {temFiltro && <td className={cn(celula, 'whitespace-nowrap')}>{l.filtro}</td>}
                  {temAvulsa && (
                    <td className={celula}>{l.tipo === 'avulsa' ? 'Avulso' : 'Contrato'}</td>
                  )}
                  <td className={cn(celula, 'whitespace-nowrap')}>
                    {varios
                      ? grupos.map((g) => (
                          <span key={`${g.data}-${g.pontos.length}`} className="block">
                            {formatarData(g.data) || 'sem data'}{' '}
                            <span className="text-xs text-texto-suave">
                              ({contarItens(l.categoria, g.quantidade ?? g.pontos.length)})
                            </span>
                          </span>
                        ))
                      : formatarData(ultimaDe(l))}
                  </td>
                  <td className={cn(celula, 'whitespace-nowrap')}>
                    {varios
                      ? grupos.map((g) => (
                          <span key={`${g.data}-${g.pontos.length}`} className="block">
                            {formatarData(proximaData(g.data, l.periodicidade_meses)) || '—'}
                          </span>
                        ))
                      : formatarData(l.proxima)}
                    {l.agendada && (
                      <Link
                        to={`/os/${l.agendada.id}`}
                        className="block text-xs font-semibold text-verde underline"
                      >
                        agendada {formatarData(l.agendada.data)}
                      </Link>
                    )}
                  </td>
                  <td className={cn(celula, 'whitespace-nowrap', TEXTO_SITUACAO[l.situacao])}>
                    {NOME_SITUACAO[l.situacao]}
                  </td>
                  <td className={cn(celula, 'min-w-32')}>{l.ultimo?.operadores}</td>
                  <td className={celula}>{hora(l.ultimo?.inicio)}</td>
                  <td className={celula}>{hora(l.ultimo?.termino)}</td>
                  <td className={cn(celula, 'whitespace-nowrap')}>
                    {l.ultimo?.os_id && (
                      <Link to={`/os/${l.ultimo.os_id}`} className="text-verde underline">
                        {l.ultimo.os_numero}
                      </Link>
                    )}
                  </td>
                  <td className={cn(celula, 'max-w-80 min-w-48 text-xs whitespace-pre-line')}>
                    {[l.observacoes, l.ultimo?.observacao].filter(Boolean).join('\n')}
                  </td>
                  <td className={cn(celula, 'whitespace-nowrap')}>
                    <button
                      type="button"
                      title="Registrar serviço feito"
                      aria-label={`Registrar serviço feito: ${l.nome}`}
                      onClick={() => aoRegistrar(l)}
                      className="rounded p-1 text-verde-escuro hover:bg-lima-claro"
                    >
                      <CalendarCheck className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      title="Editar linha"
                      aria-label={`Editar linha: ${l.nome}`}
                      onClick={() => aoEditar(l)}
                      className="rounded p-1 text-verde-escuro hover:bg-lima-claro"
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!visiveis.length && (
          <p className="py-10 text-center text-texto-suave">Nenhuma linha nesta aba.</p>
        )}
      </div>

      {/* Abas embaixo, como no Excel. */}
      <div
        role="tablist"
        aria-label="Serviço"
        className="flex gap-0.5 overflow-x-auto border-t border-borda bg-gray-100 px-2"
      >
        {CATEGORIAS.map((c) => {
          const ativa = aba === c.valor
          const atrasados = linhas.filter(
            (l) => l.categoria === c.valor && l.situacao === 'atrasado',
          ).length
          return (
            <button
              key={c.valor}
              type="button"
              role="tab"
              aria-selected={ativa}
              onClick={() => setAba(c.valor)}
              className={cn(
                '-mt-px flex items-center gap-1.5 border-x border-b px-4 py-1.5 text-sm whitespace-nowrap',
                ativa
                  ? 'border-borda bg-white font-bold text-verde-escuro'
                  : 'border-transparent text-texto-suave hover:bg-white/60',
              )}
            >
              {c.nome}
              {atrasados > 0 && (
                <span className="rounded-full bg-red-100 px-1.5 text-xs text-perigo">
                  {atrasados}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
