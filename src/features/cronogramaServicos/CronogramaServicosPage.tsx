import { CalendarCheck, CalendarPlus, Pencil, Plus, Search, Sheet } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { BotaoIcone } from '@/components/ui/BotaoIcone'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { formatarData, hojeISO } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import { useLinhas } from './api'
import { ConferirOs } from './ConferirOs'
import { FormFeito } from './FormFeito'
import { FormLinha } from './FormLinha'
import { PlanilhaServicos } from './PlanilhaServicos'
import {
  CATEGORIAS,
  contarItens,
  filtrarLinhas,
  NOME_SITUACAO,
  proximaDaLinha,
  proximaData,
  situacaoDaLinha,
  type CategoriaLinha,
  type Linha,
  type Situacao,
} from './regras'

const COR: Record<Situacao, 'perigo' | 'alerta' | 'verde' | 'cinza'> = {
  atrasado: 'perigo',
  proximo: 'alerta',
  sem_data: 'cinza',
  em_dia: 'verde',
  encerrado: 'cinza',
}
const FILTROS = [
  { valor: 'ativos', nome: 'Todos os ativos' },
  { valor: 'atrasado', nome: 'Atrasados' },
  { valor: 'proximo', nome: 'Vencem em 30 dias' },
  { valor: 'em_dia', nome: 'Em dia' },
  { valor: 'sem_data', nome: 'Sem data' },
  { valor: 'sem_cliente', nome: 'Sem cliente ligado' },
  { valor: 'encerrado', nome: 'Encerrados' },
] as const
type Filtro = (typeof FILTROS)[number]['valor']

/** Quantas linhas aparecem de cada vez. */
const POR_VEZ = 100

export function CronogramaServicosPage() {
  const linhas = useLinhas()
  const [categoria, setCategoria] = useState<CategoriaLinha>('insetos')
  const [filtro, setFiltro] = useState<Filtro>('ativos')
  const [termo, setTermo] = useState('')
  const [limite, setLimite] = useState(POR_VEZ)
  const [editando, setEditando] = useState<Linha | 'nova' | null>(null)
  const [registrando, setRegistrando] = useState<Linha | null>(null)
  const [planilha, setPlanilha] = useState(false)
  const fecharPlanilha = useCallback(() => setPlanilha(false), [])
  const hoje = hojeISO()

  const todas = (linhas.data ?? []).map((l) => ({
    ...l,
    situacao: situacaoDaLinha(l, hoje),
    proxima: proximaDaLinha(l),
  }))
  // Com busca, procura em todas as categorias: o cliente aparece com todos os serviços dele.
  const buscando = termo.trim().length >= 2
  const passaNoFiltro = (l: (typeof todas)[number]) => {
    if (filtro === 'ativos') return l.ativo
    if (filtro === 'sem_cliente') return l.ativo && !l.cliente_id
    return l.situacao === filtro
  }
  const visiveis = filtrarLinhas(
    todas.filter((l) => (buscando || l.categoria === categoria) && passaNoFiltro(l)),
    buscando ? termo : '',
  ).sort(
    (a, b) => (a.proxima ?? '9').localeCompare(b.proxima ?? '9') || a.nome.localeCompare(b.nome),
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Serviços de contrato</h1>
        <div className="flex flex-wrap gap-2">
          <Button variante="secundario" onClick={() => setPlanilha(true)} disabled={!linhas.data}>
            <Sheet className="size-4" aria-hidden /> Abrir em modo planilha
          </Button>
          <Button variante="secundario" onClick={() => setEditando('nova')}>
            <Plus className="size-4" aria-hidden /> Nova linha
          </Button>
        </div>
      </div>
      {planilha && (
        <PlanilhaServicos
          linhas={todas}
          categoriaInicial={categoria}
          aoFechar={fecharPlanilha}
          aoEditar={setEditando}
          aoRegistrar={setRegistrando}
        />
      )}
      <p className="text-sm text-texto-suave">
        A última data e a próxima de cada serviço. Quando a O.S é concluída, a data muda sozinha, só
        nos itens que o técnico fez.
      </p>

      {linhas.data && <ConferirOs linhas={linhas.data} />}

      <div role="group" aria-label="Serviço" className="flex flex-wrap gap-2">
        {CATEGORIAS.map((c) => {
          const atrasados = todas.filter(
            (l) => l.categoria === c.valor && l.situacao === 'atrasado',
          ).length
          const ativa = !buscando && categoria === c.valor
          return (
            <button
              key={c.valor}
              type="button"
              aria-pressed={ativa}
              onClick={() => {
                setCategoria(c.valor)
                setTermo('')
                setLimite(POR_VEZ)
              }}
              className={cn(
                'flex min-h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold',
                ativa
                  ? 'border-verde bg-verde text-white'
                  : 'border-borda bg-white hover:bg-lima-claro',
              )}
            >
              {c.nome}
              {atrasados > 0 && (
                <span
                  className={cn(
                    'rounded-full px-2 text-xs text-perigo',
                    ativa ? 'bg-white' : 'bg-red-50',
                  )}
                  title={`${atrasados} atrasado(s)`}
                >
                  {atrasados}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-64 flex-1">
          <Search
            className="pointer-events-none absolute top-3 left-3 size-5 text-texto-suave"
            aria-hidden
          />
          <Input
            type="search"
            className="pl-10"
            aria-label="Pesquisar cliente"
            placeholder="Pesquisar cliente (em todos os serviços)"
            value={termo}
            onChange={(e) => {
              setTermo(e.target.value)
              setLimite(POR_VEZ)
            }}
          />
        </div>
        <Select
          aria-label="Situação"
          className="w-auto"
          value={filtro}
          onChange={(e) => {
            setFiltro(e.target.value as Filtro)
            setLimite(POR_VEZ)
          }}
        >
          {FILTROS.map((f) => (
            <option key={f.valor} value={f.valor}>
              {f.nome}
            </option>
          ))}
        </Select>
      </div>

      {linhas.isPending && <Carregando />}
      {linhas.isError && <Aviso tipo="erro">{mensagemDeErro(linhas.error)}</Aviso>}
      {linhas.data && !visiveis.length && (
        <Card className="py-10 text-center text-texto-suave">Nenhuma linha aqui.</Card>
      )}
      {!!visiveis.length && (
        <Card className="py-1">
          <ul className="divide-y divide-borda">
            {visiveis.slice(0, limite).map((l) => (
              <LinhaDaLista
                key={l.id}
                linha={l}
                situacao={l.situacao}
                proxima={l.proxima}
                mostrarServico={buscando}
                aoEditar={() => setEditando(l)}
                aoRegistrar={() => setRegistrando(l)}
              />
            ))}
          </ul>
        </Card>
      )}
      {visiveis.length > limite && (
        <Button variante="secundario" onClick={() => setLimite(limite + POR_VEZ)}>
          Mostrar mais ({visiveis.length - limite})
        </Button>
      )}

      <Modal
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando === 'nova' ? 'Nova linha' : 'Editar linha'}
      >
        {editando && (
          <FormLinha
            linha={editando === 'nova' ? null : editando}
            categoriaInicial={categoria}
            todas={linhas.data ?? []}
            aoTerminar={() => setEditando(null)}
          />
        )}
      </Modal>
      <Modal
        aberto={!!registrando}
        aoFechar={() => setRegistrando(null)}
        titulo="Registrar serviço feito"
      >
        {registrando && <FormFeito linha={registrando} aoTerminar={() => setRegistrando(null)} />}
      </Modal>
    </div>
  )
}

function LinhaDaLista({
  linha: l,
  situacao,
  proxima,
  mostrarServico,
  aoEditar,
  aoRegistrar,
}: {
  linha: Linha
  situacao: Situacao
  proxima: string | null
  mostrarServico: boolean
  aoEditar: () => void
  aoRegistrar: () => void
}) {
  const grupos = l.grupos ?? []
  const horario = [l.ultimo?.inicio, l.ultimo?.termino]
    .filter(Boolean)
    .map((h) => h!.slice(0, 5))
    .join(' às ')
  return (
    <li className="flex flex-wrap items-start gap-3 py-3">
      <div className="min-w-0 flex-1 basis-72">
        <p className="font-semibold">
          {mostrarServico && (
            <span className="text-texto-suave">
              {CATEGORIAS.find((c) => c.valor === l.categoria)?.nome} ·{' '}
            </span>
          )}
          {l.nome}
        </p>
        <p className="text-sm text-texto-suave">
          {l.cliente_id ? (
            <Link to={`/clientes/${l.cliente_id}`} className="text-verde underline">
              {l.cliente}
            </Link>
          ) : (
            <span className="font-semibold text-alerta">
              Sem cliente ligado: não se atualiza sozinha
            </span>
          )}
          {l.endereco && ` · ${l.endereco}`}
        </p>
        <p className="text-sm text-texto-suave">
          {[
            l.itens,
            l.filtro && `filtro ${l.filtro}`,
            `a cada ${l.periodicidade_meses} ${l.periodicidade_meses === 1 ? 'mês' : 'meses'}`,
            l.tipo === 'avulsa' && 'avulso',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {l.observacoes && (
          <p className="mt-1 text-xs whitespace-pre-line text-texto-suave">{l.observacoes}</p>
        )}
      </div>

      <div className="min-w-0 flex-1 basis-64 text-sm">
        {grupos.length > 1 ? (
          <ul className="flex flex-col gap-1">
            {grupos.map((g) => (
              <li key={`${g.data}-${g.pontos.length}`}>
                <strong>{contarItens(l.categoria, g.quantidade ?? g.pontos.length)}</strong>
                {g.data
                  ? `: ${formatarData(g.data)}, próxima ${formatarData(proximaData(g.data, l.periodicidade_meses))}`
                  : ': ainda sem data'}
                {g.pontos.length > 0 && (
                  <span className="block text-xs text-texto-suave">
                    {g.pontos.map((p) => p.area).join(', ')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>
            Última: <strong>{formatarData(grupos[0]?.data) || 'sem data'}</strong>
            {proxima && (
              <>
                {' · '}Próxima: <strong>{formatarData(proxima)}</strong>
              </>
            )}
          </p>
        )}
        {l.ultimo && (l.ultimo.operadores || horario || l.ultimo.os_id) && (
          <p className="text-xs text-texto-suave">
            {[l.ultimo.operadores, horario].filter(Boolean).join(' · ')}{' '}
            {l.ultimo.os_id && (
              <Link to={`/os/${l.ultimo.os_id}`} className="text-verde underline">
                {l.ultimo.os_numero}
              </Link>
            )}
          </p>
        )}
        {l.ultimo?.observacao && <p className="text-xs text-texto-suave">{l.ultimo.observacao}</p>}
        {l.agendada && (
          <p className="text-xs font-semibold text-verde">
            <Link to={`/os/${l.agendada.id}`} className="underline">
              Agendada para {formatarData(l.agendada.data)} ({l.agendada.numero})
            </Link>
          </p>
        )}
      </div>

      <div className="flex items-center gap-1">
        <Etiqueta cor={COR[situacao]}>{NOME_SITUACAO[situacao]}</Etiqueta>
        {l.cliente_id && !l.agendada && l.ativo && (
          <Link
            to={`/os/nova?cliente=${l.cliente_id}`}
            title="Agendar O.S"
            aria-label="Agendar O.S"
            className="grid size-10 place-items-center rounded-xl text-verde-escuro hover:bg-lima-claro"
          >
            <CalendarPlus className="size-4" aria-hidden />
          </Link>
        )}
        <BotaoIcone rotulo="Registrar serviço feito" onClick={aoRegistrar}>
          <CalendarCheck className="size-4" />
        </BotaoIcone>
        <BotaoIcone rotulo="Editar linha" onClick={aoEditar}>
          <Pencil className="size-4" />
        </BotaoIcone>
      </div>
    </li>
  )
}
