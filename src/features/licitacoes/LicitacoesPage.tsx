import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Check,
  ExternalLink,
  FileText,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Tags,
  ThumbsDown,
  ThumbsUp,
  Undo2,
  X,
} from 'lucide-react'

import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select, Textarea } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { formatarDataHora } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'
import { UNIDADE } from '@/lib/unidade'
import { cn } from '@/lib/utils'

import {
  nomeDoPortal,
  objetoLimpo,
  pendente,
  prazoDaProposta,
  useBuscaLicitacoes,
  useBuscarAgora,
  useIncluirPalavra,
  useLicitacoes,
  useMarcarLicitacao,
  usePalavras,
  useTirarPalavra,
  type BuscaLicitacoes,
  type Licitacao,
  type Situacao,
} from './api'
import { assuntosPreenchidos, lerResumo, SECOES } from './resumo'

type Filtro = 'abertas' | Situacao | 'todas'

const NOME_FILTRO: Record<Filtro, string> = {
  abertas: 'Abertas (menos as que não vou participar)',
  nova: 'Novas (ainda não vistas)',
  participar: 'Vou participar',
  participei: 'Participei',
  descartada: 'Não vou participar',
  todas: 'Todas',
}

export function LicitacoesPage() {
  const licitacoes = useLicitacoes()
  const busca = useBuscaLicitacoes()
  const buscar = useBuscarAgora()
  const [filtro, setFiltro] = useState<Filtro>('abertas')
  const [termo, setTermo] = useState('')
  const [palavrasAbertas, setPalavrasAbertas] = useState(false)

  const todas = licitacoes.data ?? []
  const agora = new Date()
  const abertas = todas.filter(
    (l) => prazoDaProposta(l.encerramento_proposta, agora).tipo !== 'encerrada',
  )
  const novas = todas.filter((l) => pendente(l, agora))
  const urgentes = abertas.filter((l) => {
    const p = prazoDaProposta(l.encerramento_proposta, agora)
    return l.situacao !== 'descartada' && (p.tipo === 'hoje' || p.tipo === 'urgente')
  })
  const participar = abertas.filter((l) => l.situacao === 'participar')

  const lista = useMemo(() => {
    const t = termo.trim().toLowerCase()
    const agora = new Date()
    return (licitacoes.data ?? []).filter((l) => {
      const encerrada = prazoDaProposta(l.encerramento_proposta, agora).tipo === 'encerrada'
      if (filtro === 'abertas' && (encerrada || l.situacao === 'descartada')) return false
      if (filtro !== 'abertas' && filtro !== 'todas' && l.situacao !== filtro) return false
      if (!t) return true
      return [l.objeto, l.orgao, l.unidade, l.municipio, l.modalidade, l.numero, l.observacao]
        .join(' ')
        .toLowerCase()
        .includes(t)
    })
  }, [licitacoes.data, filtro, termo])

  return (
    <div>
      <PageHeader
        titulo="Licitações"
        descricao={`Licitações do ramo com proposta aberta (encerrando em até 30 dias) no ${UNIDADE.uf}, achadas no PNCP (Portal de Compras Públicas, Banrisul, BLL, Compras.gov e os outros publicam lá).`}
        acoes={
          <Button
            disabled={buscar.isPending || busca.data?.proxima_pagina != null}
            onClick={() => buscar.mutate()}
          >
            <RefreshCw
              className={cn(
                'size-5',
                (buscar.isPending || busca.data?.proxima_pagina != null) && 'animate-spin',
              )}
              aria-hidden
            />
            {busca.data?.proxima_pagina != null ? 'Buscando…' : 'Buscar agora'}
          </Button>
        }
      />

      <SituacaoDaBusca busca={busca.data ?? null} />
      {buscar.isError && <Aviso tipo="erro">{mensagemDeErro(buscar.error)}</Aviso>}
      {buscar.data?.aviso && <Aviso tipo="info">{buscar.data.aviso}</Aviso>}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Resumo titulo="Novas, ainda não vistas" valor={novas.length} alerta={novas.length > 0} />
        <Resumo
          titulo="Proposta acaba em até 3 dias"
          valor={urgentes.length}
          alerta={urgentes.length > 0}
        />
        <Resumo titulo="Vou participar" valor={participar.length} />
      </div>

      <Card className="mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-semibold">
          Pesquisar
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-texto-suave"
              aria-hidden
            />
            <Input
              type="search"
              className="pl-10"
              placeholder="Objeto, órgão, município"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
            />
          </div>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Mostrar
          <Select value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
            {(Object.keys(NOME_FILTRO) as Filtro[]).map((f) => (
              <option key={f} value={f}>
                {NOME_FILTRO[f]}
              </option>
            ))}
          </Select>
        </label>
        <Button variante="secundario" onClick={() => setPalavrasAbertas((a) => !a)}>
          <Tags className="size-5" aria-hidden />
          Palavras do ramo
        </Button>
      </Card>

      {palavrasAbertas && <PalavrasDoRamo />}

      {licitacoes.isError && <Aviso tipo="erro">{mensagemDeErro(licitacoes.error)}</Aviso>}
      {licitacoes.isPending ? (
        <Carregando />
      ) : lista.length === 0 ? (
        <Card className="py-10 text-center text-texto-suave">
          {todas.length === 0
            ? 'Nenhuma licitação ainda. A busca no PNCP roda todo dia às 6h e fica pronta por volta das 7h.'
            : 'Nenhuma licitação neste filtro.'}
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {lista.map((l) => (
            <CartaoLicitacao key={l.id} licitacao={l} />
          ))}
        </div>
      )}
    </div>
  )
}

function SituacaoDaBusca({ busca }: { busca: BuscaLicitacoes | null }) {
  if (!busca) return null
  const andando = busca.proxima_pagina != null
  return (
    <div className="mb-4 flex flex-col gap-2">
      <p className="text-sm text-texto-suave">
        {andando
          ? `Buscando no PNCP: página ${Math.min(busca.proxima_pagina!, busca.total_paginas ?? busca.proxima_pagina!)}${busca.total_paginas ? ` de ${busca.total_paginas}` : ''}. O PNCP é lento; a busca continua sozinha, pode fechar a tela.`
          : busca.ciclo_concluido_em
            ? `Última busca completa: ${formatarDataHora(busca.ciclo_concluido_em)} (${busca.lidas} contratações lidas). Busca sozinha todo dia às 6h (pronta por volta das 7h).`
            : 'A busca automática ainda não rodou.'}
      </p>
      {busca.ultimo_erro && (
        <Aviso tipo="info">
          Última tentativa ({formatarDataHora(busca.erro_em)}): {busca.ultimo_erro}
        </Aviso>
      )}
    </div>
  )
}

function Resumo({ titulo, valor, alerta }: { titulo: string; valor: number; alerta?: boolean }) {
  return (
    <Card className={cn('p-4', alerta && 'border-alerta/40 bg-amber-50')}>
      <p className="text-sm text-texto-suave">{titulo}</p>
      <p className="text-2xl font-bold">{valor}</p>
    </Card>
  )
}

export function EtiquetaPrazo({ encerramento }: { encerramento: string | null }) {
  const p = prazoDaProposta(encerramento)
  if (p.tipo === 'sem-data') return <Etiqueta>Sem prazo informado</Etiqueta>
  if (p.tipo === 'encerrada') return <Etiqueta>Encerrada</Etiqueta>
  if (p.tipo === 'hoje') return <Etiqueta cor="perigo">Proposta até hoje</Etiqueta>
  if (p.tipo === 'urgente')
    return (
      <Etiqueta cor="perigo">{p.dias === 1 ? 'Acaba amanhã' : `Faltam ${p.dias} dias`}</Etiqueta>
    )
  return <Etiqueta cor="verde">Faltam {p.dias} dias</Etiqueta>
}

const CLASSE_LINK =
  'inline-flex min-h-9 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors'

function CartaoLicitacao({ licitacao: l }: { licitacao: Licitacao }) {
  const marcar = useMarcarLicitacao()
  const [obs, setObs] = useState(l.observacao)
  const [aberto, setAberto] = useState(false)
  const portal = nomeDoPortal(l.link_origem)
  const objeto = objetoLimpo(l.objeto)
  const encerrada = prazoDaProposta(l.encerramento_proposta).tipo === 'encerrada'
  const preenchidos = assuntosPreenchidos(lerResumo(l.resumo))

  return (
    <Card
      className={cn(
        'p-4',
        l.situacao === 'nova' && !encerrada && 'border-verde/50',
        (l.situacao === 'descartada' || encerrada) && 'opacity-70',
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <EtiquetaPrazo encerramento={l.encerramento_proposta} />
        {l.situacao === 'nova' && !encerrada && <Etiqueta cor="amarelo">Nova</Etiqueta>}
        {l.situacao === 'participar' && <Etiqueta cor="verde">Vou participar</Etiqueta>}
        {l.situacao === 'participei' && <Etiqueta cor="verde">Participei</Etiqueta>}
        {l.situacao === 'descartada' && <Etiqueta>Não vou participar</Etiqueta>}
        <span className="text-sm text-texto-suave">
          {l.modalidade}
          {l.numero && ` nº ${l.numero}`}
          {l.registro_precos && ' · Registro de preços'}
        </span>
      </div>

      <p className={cn('font-semibold', !aberto && 'line-clamp-3')}>{objeto}</p>
      {(objeto.length > 220 || l.informacao) && (
        <button
          type="button"
          className="text-sm font-semibold text-verde-escuro underline"
          onClick={() => setAberto((a) => !a)}
        >
          {aberto ? 'Mostrar menos' : 'Mostrar tudo'}
        </button>
      )}
      {aberto && l.informacao && (
        <p className="mt-1 text-sm whitespace-pre-line text-texto-suave">{l.informacao}</p>
      )}

      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="inline text-texto-suave">Órgão: </dt>
          <dd className="inline">
            {l.orgao}
            {l.unidade && l.unidade.toLowerCase() !== l.orgao.toLowerCase() && ` · ${l.unidade}`}
          </dd>
        </div>
        <div>
          <dt className="inline text-texto-suave">Município: </dt>
          <dd className="inline">
            {l.municipio}/{l.uf}
          </dd>
        </div>
        <div>
          <dt className="inline text-texto-suave">Propostas: </dt>
          <dd className="inline">
            {l.abertura_proposta && `de ${formatarDataHora(l.abertura_proposta)} `}
            {l.encerramento_proposta
              ? `até ${formatarDataHora(l.encerramento_proposta)}`
              : 'sem data no PNCP'}
          </dd>
        </div>
        <div>
          <dt className="inline text-texto-suave">Valor estimado: </dt>
          <dd className="inline">
            {l.valor_estimado ? formatarReais(l.valor_estimado) : 'não informado (sigiloso)'}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="inline text-texto-suave">Achada por: </dt>
          <dd className="inline">{l.palavras.join(', ')}</dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {l.link_origem && (
          <a
            href={l.link_origem}
            target="_blank"
            rel="noreferrer"
            className={cn(CLASSE_LINK, 'bg-verde text-white hover:bg-verde-escuro')}
          >
            <ExternalLink className="size-4" aria-hidden />
            Abrir no {portal || 'portal'}
          </a>
        )}
        {l.link_pncp && (
          <a
            href={l.link_pncp}
            target="_blank"
            rel="noreferrer"
            className={cn(
              CLASSE_LINK,
              'border border-borda bg-white text-verde-escuro hover:bg-lima-claro',
            )}
          >
            <FileText className="size-4" aria-hidden />
            Edital no PNCP
          </a>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {l.situacao === 'nova' && (
            <>
              <Button
                className="min-h-9 px-3 text-sm"
                disabled={marcar.isPending}
                onClick={() => marcar.mutate({ id: l.id, situacao: 'participar' })}
              >
                <ThumbsUp className="size-4" aria-hidden />
                Vou participar
              </Button>
              <Button
                variante="secundario"
                className="min-h-9 px-3 text-sm"
                disabled={marcar.isPending}
                onClick={() => marcar.mutate({ id: l.id, situacao: 'descartada' })}
              >
                <ThumbsDown className="size-4" aria-hidden />
                Não vou participar
              </Button>
            </>
          )}
          {l.situacao === 'participar' && (
            <Button
              className="min-h-9 px-3 text-sm"
              disabled={marcar.isPending}
              onClick={() => marcar.mutate({ id: l.id, situacao: 'participei' })}
            >
              <Check className="size-4" aria-hidden />
              Já participei
            </Button>
          )}
          {(l.situacao === 'participar' || l.situacao === 'participei') && (
            <Link
              to={`/licitacoes/${l.id}`}
              className="inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border border-borda bg-white px-3 text-sm font-semibold text-verde-escuro hover:bg-lima-claro"
            >
              <NotebookPen className="size-4" aria-hidden />
              Resumo do pregão
              {preenchidos > 0 && (
                <span className="text-texto-suave">
                  ({preenchidos}/{SECOES.length})
                </span>
              )}
            </Link>
          )}
          {l.situacao !== 'nova' && (
            <Button
              variante="fantasma"
              className="min-h-9 px-3 text-sm"
              disabled={marcar.isPending}
              onClick={() => marcar.mutate({ id: l.id, situacao: 'nova' })}
            >
              <Undo2 className="size-4" aria-hidden />
              Desfazer
            </Button>
          )}
        </div>
      </div>

      <Textarea
        className="mt-3 min-h-0"
        rows={1}
        placeholder="Observação (ex.: documentos que faltam, valor da proposta)"
        value={obs}
        maxLength={1000}
        onChange={(e) => setObs(e.target.value)}
        onBlur={() => {
          if (obs.trim() !== l.observacao) marcar.mutate({ id: l.id, observacao: obs })
        }}
      />
      {marcar.isError && <Aviso tipo="erro">{mensagemDeErro(marcar.error)}</Aviso>}
    </Card>
  )
}

function PalavrasDoRamo() {
  const palavras = usePalavras()
  const incluir = useIncluirPalavra()
  const tirar = useTirarPalavra()
  const [nova, setNova] = useState('')

  return (
    <Card className="mb-4 p-4">
      <h2 className="font-bold">Palavras do ramo</h2>
      <p className="mb-3 text-sm text-texto-suave">
        Entra na lista a licitação que tiver no objeto o começo de alguma destas palavras, sem
        contar acento e maiúscula ("dedetiza" acha "dedetização"). Vale a partir da próxima busca.
      </p>
      {palavras.isError && <Aviso tipo="erro">{mensagemDeErro(palavras.error)}</Aviso>}
      <div className="mb-3 flex flex-wrap gap-2">
        {(palavras.data ?? []).map((p) => (
          <span
            key={p.id}
            className="inline-flex items-center gap-1 rounded-full border border-borda bg-fundo-suave py-0.5 pr-1 pl-3 text-sm"
          >
            {p.palavra}
            <button
              type="button"
              className="rounded-full p-1 text-texto-suave hover:bg-red-50 hover:text-perigo"
              aria-label={`Tirar "${p.palavra}"`}
              disabled={tirar.isPending}
              onClick={() => tirar.mutate(p.id)}
            >
              <X className="size-4" aria-hidden />
            </button>
          </span>
        ))}
      </div>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          incluir.mutate(nova, { onSuccess: () => setNova('') })
        }}
      >
        <Input
          className="max-w-xs"
          placeholder="Nova palavra (ex.: controle de pombos)"
          value={nova}
          maxLength={80}
          onChange={(e) => setNova(e.target.value)}
        />
        <Button type="submit" variante="secundario" disabled={incluir.isPending || !nova.trim()}>
          <Plus className="size-5" aria-hidden />
          Incluir
        </Button>
      </form>
      {(incluir.isError || tirar.isError) && (
        <Aviso tipo="erro">{mensagemDeErro(incluir.error ?? tirar.error)}</Aviso>
      )}
    </Card>
  )
}
