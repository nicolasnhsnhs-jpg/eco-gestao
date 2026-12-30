import { ArrowDown, ArrowUp, CalendarPlus, Plus, Route, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { formatarData, hojeISO, mesDe } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { podeApagar } from '@/lib/papeis'
import { useValorAtrasado } from '@/lib/useValorAtrasado'

import { usePerfil } from '../auth/useAuth'
import {
  cronogramasDaRota,
  useAgendarRota,
  useApagarRota,
  useCriarRota,
  useBuscaModelos,
  useInformarEmissao,
  useOperadores,
  usePorNaRota,
  useRota,
  useRotas,
  useTirarDaRota,
  useTrocarOrdemRota,
  useUltimasEmissoes,
  useVeiculos,
  type RotaCompleta,
} from './api'
import {
  combinaComBusca,
  contagemPontos,
  contarPontos,
  nomeCliente,
  nomeUnidade,
} from './modelosUtil'
import { nomeVeiculo } from './nomeVeiculo'

/*
 * Rotas: as O.S de contrato agrupadas por rota de visita (ex.: "Gravataí A"), em
 * ordem. Quem agenda escolhe o dia, confere cada uma, põe as observações e gera
 * todas as visitas de uma vez.
 */

/** Aba "Rotas" da tela de O.S salvas. */
export function RotasLista() {
  const rotas = useRotas()
  const criar = useCriarRota()
  const navigate = useNavigate()
  const [nome, setNome] = useState('')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const termo = busca.trim().toLowerCase()
  const lista = rotas.data?.filter((r) => !termo || r.nome.toLowerCase().includes(termo)) ?? []

  async function nova(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    try {
      const id = await criar.mutateAsync(nome.trim())
      navigate(`/os/rotas/${id}`)
    } catch (err) {
      setErro(mensagemDeErro(err))
    }
  }

  return (
    <>
      <form onSubmit={nova} className="mb-4 flex gap-2">
        <Input
          aria-label="Nome da nova rota"
          placeholder="Nova rota (ex.: Gravataí A)"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <Button type="submit" disabled={!nome.trim() || criar.isPending}>
          <Plus className="size-5" aria-hidden /> Criar
        </Button>
      </form>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <input
        aria-label="Buscar rota"
        placeholder="Buscar rota…"
        className="mb-4 min-h-11 w-full rounded-xl border border-borda bg-white px-3"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      {rotas.isPending && <Carregando />}
      {rotas.isError && <Aviso tipo="erro">{mensagemDeErro(rotas.error)}</Aviso>}
      {rotas.isSuccess && lista.length === 0 && (
        <p className="rounded-2xl border border-borda bg-white p-6 text-center text-texto-suave">
          Nenhuma rota.
        </p>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {lista.map((r) => (
          <li key={r.id}>
            <Link
              to={`/os/rotas/${r.id}`}
              className="flex items-center gap-3 rounded-2xl border border-borda bg-white p-4 hover:border-verde"
            >
              <Route className="size-5 shrink-0 text-verde" aria-hidden />
              <span className="font-semibold text-verde-escuro">{r.nome}</span>
              <span className="ml-auto text-sm text-texto-suave">{r.itens.length} O.S</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

export function RotaPage() {
  const { id = '' } = useParams()
  const rota = useRota(id)

  if (rota.isPending) return <Carregando />
  if (rota.isError) return <Aviso tipo="erro">{mensagemDeErro(rota.error)}</Aviso>
  if (!rota.data) return <Aviso tipo="erro">Rota não encontrada.</Aviso>
  return <Rota key={rota.data.id} rota={rota.data} />
}

function Rota({ rota }: { rota: RotaCompleta }) {
  const itens = rota.itens.filter((i) => i.modelo?.ativo)
  // Guarda só as desmarcadas: toda O.S da rota (inclusive as adicionadas agora) já vem marcada.
  const [desmarcados, setDesmarcados] = useState<Set<string>>(() => new Set())
  const marcados = new Set(itens.map((i) => i.modelo!.id).filter((id) => !desmarcados.has(id)))
  const setMarcados = (novos: Set<string>) =>
    setDesmarcados(new Set(itens.map((i) => i.modelo!.id).filter((id) => !novos.has(id))))
  const [obs, setObs] = useState<Record<string, string>>({})
  // A pesquisa só filtra o que aparece: as marcadas continuam marcadas.
  const [busca, setBusca] = useState('')
  const buscando = busca.trim() !== ''
  const visiveis = itens.filter((i) => combinaComBusca(i.modelo!, busca))
  const tirar = useTirarDaRota()
  const apagar = useApagarRota()
  const navigate = useNavigate()
  const perfil = usePerfil()
  const trocar = useTrocarOrdemRota()
  const emissoes = useUltimasEmissoes(itens.map((i) => i.modelo!.id))
  const [erro, setErro] = useState<string | null>(null)

  const alternar = (modeloId: string, sim: boolean) =>
    setDesmarcados((atual) => {
      const novo = new Set(atual)
      if (sim) novo.delete(modeloId)
      else novo.add(modeloId)
      return novo
    })

  async function acao(f: () => Promise<unknown>) {
    setErro(null)
    try {
      await f()
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <>
      <PageHeader
        titulo={rota.nome}
        descricao={`Rota · ${itens.length} O.S de contrato`}
        acoes={
          <>
            <Link to="/os/modelos?aba=rotas">
              <Button variante="secundario">Todas as rotas</Button>
            </Link>
            {podeApagar(perfil) && (
              <Button
                variante="fantasma"
                disabled={apagar.isPending}
                onClick={() =>
                  void acao(async () => {
                    const cronogramas = await cronogramasDaRota(rota.id)
                    const aviso = [
                      `Apagar a rota "${rota.nome}"?`,
                      'As O.S salvas continuam; some só a rota.',
                      cronogramas > 0 &&
                        `O cronograma de pragas desta rota (${cronogramas}) também será apagado.`,
                    ]
                      .filter(Boolean)
                      .join(' ')
                    if (!window.confirm(aviso)) return
                    await apagar.mutateAsync(rota.id)
                    navigate('/os/modelos?aba=rotas')
                  })
                }
              >
                <Trash2 className="size-5" aria-hidden /> Apagar rota
              </Button>
            )}
          </>
        }
      />
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-titulo text-lg font-bold text-verde-escuro">O.S da rota</h2>
              {itens.length > 0 && !buscando && (
                <Button
                  variante="fantasma"
                  className="min-h-9"
                  onClick={() =>
                    setMarcados(
                      marcados.size === itens.length
                        ? new Set()
                        : new Set(itens.map((i) => i.modelo!.id)),
                    )
                  }
                >
                  {marcados.size === itens.length ? 'Desmarcar todas' : 'Marcar todas'}
                </Button>
              )}
            </div>
            {itens.length === 0 && (
              <p className="text-texto-suave">Nenhuma O.S nesta rota ainda. Adicione abaixo.</p>
            )}
            {itens.length > 0 && (
              <Input
                type="search"
                aria-label="Pesquisar nesta rota"
                placeholder="Pesquisar nesta rota: nome, endereço ou CNPJ…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            )}
            {buscando && (
              <p role="status" className="text-sm text-texto-suave">
                {visiveis.length === 0
                  ? 'Nenhuma O.S desta rota com essa pesquisa.'
                  : `Mostrando ${visiveis.length} de ${itens.length}.`}{' '}
                {marcados.size} marcada{marcados.size === 1 ? '' : 's'} para agendar na rota toda.
              </p>
            )}
            <ol className="flex flex-col gap-2">
              {visiveis.map((item) => {
                const i = itens.indexOf(item)
                const m = item.modelo!
                const contagem = contagemPontos(contarPontos(m.pontos))
                const marcado = marcados.has(m.id)
                return (
                  <li
                    key={item.id}
                    className={`flex flex-col gap-2 rounded-xl border p-3 ${marcado ? 'border-verde' : 'border-borda opacity-70'}`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Agendar ${nomeCliente(m.cliente)}`}
                        className="mt-1 size-5 shrink-0 accent-verde"
                        checked={marcado}
                        onChange={(e) => alternar(m.id, e.target.checked)}
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/os/modelos/${m.id}`}
                          className="font-semibold text-verde-escuro hover:underline"
                        >
                          {i + 1}. {nomeCliente(m.cliente)}
                          {nomeUnidade(m.endereco) && ` · ${nomeUnidade(m.endereco)}`}
                        </Link>
                        <p className="text-sm text-texto-suave">
                          {m.tipo?.nome}
                          {contagem.length > 0 && ` · ${contagem.join(' · ')}`}
                        </p>
                        <UltimaEmissao
                          modeloId={m.id}
                          informada={m.ultima_emissao_informada}
                          doSistema={emissoes.data?.get(m.id)}
                        />
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button
                          variante="fantasma"
                          className="min-h-9 px-2"
                          title="Subir"
                          disabled={buscando || i === 0 || trocar.isPending}
                          onClick={() => void acao(() => trocar.mutateAsync([item, itens[i - 1]]))}
                        >
                          <ArrowUp className="size-4" aria-hidden />
                          <span className="sr-only">Subir</span>
                        </Button>
                        <Button
                          variante="fantasma"
                          className="min-h-9 px-2"
                          title="Descer"
                          disabled={buscando || i === itens.length - 1 || trocar.isPending}
                          onClick={() => void acao(() => trocar.mutateAsync([item, itens[i + 1]]))}
                        >
                          <ArrowDown className="size-4" aria-hidden />
                          <span className="sr-only">Descer</span>
                        </Button>
                        {podeApagar(perfil) && (
                          <Button
                            variante="fantasma"
                            className="min-h-9 px-2"
                            title="Tirar da rota"
                            disabled={tirar.isPending}
                            onClick={() => {
                              if (confirm(`Tirar ${nomeCliente(m.cliente)} desta rota?`))
                                void acao(() => tirar.mutateAsync(item.id))
                            }}
                          >
                            <Trash2 className="size-4" aria-hidden />
                            <span className="sr-only">Tirar da rota</span>
                          </Button>
                        )}
                      </div>
                    </div>
                    {marcado && (
                      <Textarea
                        aria-label={`Observações para ${nomeCliente(m.cliente)}`}
                        rows={2}
                        placeholder={
                          m.observacoes_adm_padrao
                            ? 'Observação a mais só desta visita (as fixas já vão junto)'
                            : 'Observações desta visita (opcional)'
                        }
                        value={obs[m.id] ?? ''}
                        onChange={(e) => setObs((o) => ({ ...o, [m.id]: e.target.value }))}
                      />
                    )}
                  </li>
                )
              })}
            </ol>
          </Card>
          <AdicionarNaRota rota={rota} />
        </div>

        <AgendarRota
          modelos={itens
            .filter((i) => marcados.has(i.modelo!.id))
            .map((i) => ({ id: i.modelo!.id, fixas: i.modelo!.observacoes_adm_padrao }))}
          obs={obs}
        />
      </div>
    </>
  )
}

/** Dia (Brasília) de um carimbo de data e hora: "2026-11-24". */
const diaDe = (carimbo: string) => hojeISO(new Date(carimbo))

/**
 * Última OS emitida para o cliente: sai sozinha das OS do sistema; o ADM pode
 * informar à mão (OS feita por fora). Vale a mais recente das duas.
 */
function UltimaEmissao({
  modeloId,
  informada,
  doSistema,
}: {
  modeloId: string
  informada: string | null
  doSistema?: { emitida: string; agendada: string; numero: string }
}) {
  const informar = useInformarEmissao()
  const [editando, setEditando] = useState(false)
  const [data, setData] = useState(informada ?? hojeISO())
  const [erro, setErro] = useState<string | null>(null)

  const sistema = doSistema ? diaDe(doSistema.emitida) : null
  const vale =
    informada && (!sistema || informada > sistema) ? 'informada' : sistema ? 'sistema' : null
  const dia = vale === 'informada' ? informada : sistema
  const desteMes = !!dia && mesDe(dia) === mesDe(hojeISO())

  async function salvar(valor: string | null) {
    setErro(null)
    try {
      await informar.mutateAsync({ modeloId, data: valor })
      setEditando(false)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <div className="mt-1 flex flex-col gap-1 text-sm">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={desteMes ? 'font-semibold text-verde-escuro' : 'text-texto-suave'}>
          Última emissão:{' '}
          {dia ? (
            <>
              {formatarData(dia)}
              {vale === 'sistema' && doSistema
                ? ` (${doSistema.numero}, para ${formatarData(doSistema.agendada)})`
                : ' (informada à mão)'}
            </>
          ) : (
            'nenhuma'
          )}
        </span>
        {desteMes && (
          <span className="rounded-md bg-lima-claro px-1.5 text-xs font-semibold text-verde-escuro">
            este mês
          </span>
        )}
        {!editando && (
          <button
            type="button"
            className="font-semibold text-verde hover:underline"
            onClick={() => {
              setData(informada ?? hojeISO())
              setEditando(true)
            }}
          >
            Informar data
          </button>
        )}
      </p>
      {editando && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            aria-label="Data da última emissão"
            className="w-auto"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
          <Button
            className="min-h-9"
            disabled={!data || informar.isPending}
            onClick={() => void salvar(data)}
          >
            Salvar
          </Button>
          {informada && (
            <Button
              variante="fantasma"
              className="min-h-9"
              disabled={informar.isPending}
              onClick={() => void salvar(null)}
            >
              Apagar a informada
            </Button>
          )}
          <Button variante="fantasma" className="min-h-9" onClick={() => setEditando(false)}>
            Cancelar
          </Button>
        </div>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
    </div>
  )
}

function AdicionarNaRota({ rota }: { rota: RotaCompleta }) {
  const [busca, setBusca] = useState('')
  const termo = useValorAtrasado(busca.trim())
  const modelos = useBuscaModelos('contrato', termo)
  const por = usePorNaRota(rota.id)
  const [erro, setErro] = useState<string | null>(null)
  const naRota = new Set(rota.itens.map((i) => i.modelo?.id))
  const proxima = Math.max(0, ...rota.itens.map((i) => i.ordem)) + 1
  const lista = termo ? (modelos.data ?? []).filter((m) => !naRota.has(m.id)) : []

  async function adicionar(modeloId: string) {
    setErro(null)
    try {
      await por.mutateAsync({ modeloId, ordem: proxima })
      setBusca('')
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-titulo text-lg font-bold text-verde-escuro">Adicionar O.S na rota</h2>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Input
        aria-label="Buscar O.S de contrato"
        placeholder="Nome fantasia, razão social ou CNPJ…"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      {modelos.isPending && busca && <Carregando />}
      <ul className="flex flex-col gap-1">
        {lista.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              disabled={por.isPending}
              onClick={() => void adicionar(m.id)}
              className="flex w-full items-center gap-2 rounded-xl border border-borda bg-white p-3 text-left hover:border-verde"
            >
              <Plus className="size-4 shrink-0 text-verde" aria-hidden />
              <span className="min-w-0">
                <span className="font-semibold">{nomeCliente(m.cliente)}</span>
                {nomeUnidade(m.endereco) && ` · ${nomeUnidade(m.endereco)}`}
                <span className="block text-sm text-texto-suave">{m.tipo?.nome}</span>
              </span>
            </button>
          </li>
        ))}
        {busca.trim() && modelos.isSuccess && lista.length === 0 && (
          <li className="text-sm text-texto-suave">Nenhuma O.S de contrato encontrada.</li>
        )}
      </ul>
    </Card>
  )
}

function AgendarRota({
  modelos,
  obs,
}: {
  modelos: { id: string; fixas: string | null }[]
  obs: Record<string, string>
}) {
  const operadores = useOperadores()
  const veiculos = useVeiculos()
  const agendar = useAgendarRota()
  const [data, setData] = useState(hojeISO())
  const [escolhidos, setEscolhidos] = useState<string[]>([])
  const [veiculoId, setVeiculoId] = useState('')
  const [resultado, setResultado] = useState<{ criadas: number; erros: string[] } | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar() {
    setErro(null)
    setResultado(null)
    if (
      !confirm(
        `Agendar ${modelos.length} visita${modelos.length === 1 ? '' : 's'} para ${data.split('-').reverse().join('/')}?`,
      )
    )
      return
    try {
      const r = await agendar.mutateAsync({
        data,
        operadores: escolhidos,
        veiculoId: veiculoId || null,
        // Observações da visita entram junto com as fixas do cliente.
        itens: modelos.map((m) => ({
          modeloId: m.id,
          observacoesAdm: [m.fixas?.trim(), obs[m.id]?.trim()].filter(Boolean).join('\n'),
        })),
      })
      setResultado({ criadas: r.criadas.length, erros: r.erros })
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <Card className="flex flex-col gap-4 lg:sticky lg:top-4">
      <h2 className="font-titulo text-lg font-bold text-verde-escuro">Agendar a rota</h2>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {resultado && (
        <Aviso tipo={resultado.erros.length ? 'erro' : 'sucesso'}>
          {resultado.criadas} OS agendada{resultado.criadas === 1 ? '' : 's'}.{' '}
          <Link className="font-semibold underline" to="/os">
            Ver agenda
          </Link>
          {resultado.erros.length > 0 && (
            <span className="mt-1 block">
              {resultado.erros.length} não saíram: {resultado.erros.join(' · ')}
            </span>
          )}
        </Aviso>
      )}
      <Campo rotulo="Data" htmlFor="rota-data" obrigatorio>
        <Input id="rota-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
      </Campo>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-semibold">Operadores</legend>
        <p className="mb-1 text-sm text-texto-suave">
          Nenhum marcado: cada O.S sai com os operadores de costume dela.
        </p>
        {operadores.data?.map((o) => (
          <label key={o.id} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-verde"
              checked={escolhidos.includes(o.id)}
              onChange={(e) =>
                setEscolhidos((atual) =>
                  e.target.checked ? [...atual, o.id] : atual.filter((x) => x !== o.id),
                )
              }
            />
            {o.nome}
          </label>
        ))}
      </fieldset>
      <Campo rotulo="Veículo" htmlFor="rota-veiculo">
        <Select id="rota-veiculo" value={veiculoId} onChange={(e) => setVeiculoId(e.target.value)}>
          <option value="">O de costume de cada O.S</option>
          {veiculos.data?.map((v) => (
            <option key={v.id} value={v.id}>
              {nomeVeiculo(v)}
            </option>
          ))}
        </Select>
      </Campo>
      <Button
        disabled={modelos.length === 0 || !data || agendar.isPending}
        onClick={() => void enviar()}
      >
        <CalendarPlus className="size-5" aria-hidden />
        {agendar.isPending ? 'Agendando…' : `Agendar ${modelos.length} O.S`}
      </Button>
    </Card>
  )
}
