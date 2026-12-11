import { useMemo, useState } from 'react'
import {
  BellRing,
  Check,
  CarFront,
  Copy,
  FileCheck2,
  FileDown,
  RefreshCw,
  Search,
  UserPen,
} from 'lucide-react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { formatarData, formatarDataHora } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { formatarCpf } from '@/lib/documentos'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import {
  assumidaPor,
  limparRenavam,
  multaNic,
  multaResolvida,
  responsavelDaMulta,
  valorAPagar,
  usuarioPeloNome,
  useDadosMotoristas,
  maisRecentesPrimeiro,
  motoristasDaMulta,
  nomesDeMotoristas,
  totalDoMotorista,
  motoristaSuposto,
  multaPaga,
  renavamValido,
  situacaoDoPrazo,
  sugerirUsuario,
  tecnicoPeloNome,
  usuarioDoMotorista,
  useTecnicosMultas,
  custoDaConsulta,
  PRECO_CONSULTA,
  useAnotarMulta,
  useAvisarMotorista,
  useUsuariosParaAvisar,
  useConsultarMultas,
  useMarcarPdfEmitido,
  useMarcarVistas,
  useMultas,
  useSalvarMotorista,
  useSalvarRenavam,
  useVeiculosMultas,
  textoDasMultas,
  type Multa,
  type ResultadoConsulta,
  type VeiculoMultas,
} from './api'
import { gerarPdfMultas, nomeDoPdfMultas } from './gerarPdfMultas'

type Filtro = 'pendentes' | 'abertas' | 'indicar' | 'indicadas' | 'sem-pdf' | 'nic' | 'todas'

const NOME_FILTRO: Record<Filtro, string> = {
  pendentes: 'Ainda não indicadas',
  abertas: 'Em aberto (inclusive já indicadas)',
  indicar: 'Prazo de indicar correndo',
  indicadas: 'Já indicadas (ou não indicáveis)',
  'sem-pdf': 'PDF ainda não emitido',
  nic: 'Multas por não indicar o condutor (NIC)',
  todas: 'Todas (inclusive pagas)',
}

/**
 * Aba Multas: o que o Detran-RS tem contra os veículos da empresa, consultado pela
 * Infosimples todo dia útil de manhã (e pelo botão "Consultar agora").
 */
export function MultasPage() {
  const [aba, setAba] = useState<'multas' | 'veiculos'>('multas')
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Multas</h1>
          <p className="text-sm text-texto-suave">
            Consultadas no Detran-RS todo dia útil de manhã, pela placa e pelo Renavam.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-borda bg-white p-1">
          {(['multas', 'veiculos'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAba(a)}
              className={cn(
                'min-h-10 rounded-lg px-4 text-sm font-semibold',
                aba === a ? 'bg-verde text-white' : 'text-verde-escuro hover:bg-lima-claro',
              )}
            >
              {a === 'multas' ? 'Multas' : 'Veículos e Renavam'}
            </button>
          ))}
        </div>
      </div>
      {aba === 'multas' ? <ListaMultas irParaVeiculos={() => setAba('veiculos')} /> : <Veiculos />}
    </>
  )
}

// -----------------------------------------------------------------------------
// Multas
// -----------------------------------------------------------------------------

function ListaMultas({ irParaVeiculos }: { irParaVeiculos: () => void }) {
  const multas = useMultas()
  const veiculos = useVeiculosMultas()
  const consultar = useConsultarMultas()
  const marcarVistas = useMarcarVistas()
  const [filtro, setFiltro] = useState<Filtro>('pendentes')
  const [busca, setBusca] = useState('')
  const [aberta, setAberta] = useState<Multa | null>(null)
  const [motoristaDe, setMotoristaDe] = useState<Multa | null>(null)
  const [avisarDe, setAvisarDe] = useState<Multa | null>(null)
  const [confirmarTodos, setConfirmarTodos] = useState(false)
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set())
  const [motorista, setMotorista] = useState('')

  const comRenavam = veiculos.data?.filter((v) => v.ativo && v.renavam).length ?? 0
  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    const filtradas = (multas.data ?? []).filter((m) => {
      if (motorista && !motoristasDaMulta(m).includes(motorista)) return false
      if (filtro === 'indicadas') {
        if (!multaResolvida(m)) return false
      } else if (filtro !== 'todas' && (m.saiu_em || multaPaga(m.situacao))) return false
      // A lista que abre: só o que ainda falta indicar (as indicadas vão para "Já indicadas").
      if ((filtro === 'pendentes' || filtro === 'sem-pdf') && multaResolvida(m)) return false
      // A NIC (multa por não indicar) não vai para os técnicos: fica só no filtro dela.
      if (filtro === 'nic') {
        if (!multaNic(m)) return false
      } else if (['pendentes', 'indicar', 'sem-pdf'].includes(filtro) && multaNic(m)) return false
      if (filtro === 'indicar' && ['sem-prazo', 'indicado'].includes(situacaoDoPrazo(m).tipo))
        return false
      if (filtro === 'sem-pdf' && m.pdf_emitido_em) return false
      if (!termo) return true
      return [
        m.veiculo?.placa,
        m.veiculo?.sigla,
        m.descricao,
        m.local,
        m.tecnicos_provaveis,
        m.motorista,
        m.condutor,
        m.responsavel,
      ]
        .join(' ')
        .toLowerCase()
        .includes(termo)
    })
    return maisRecentesPrimeiro(filtradas)
  }, [multas.data, filtro, busca, motorista])

  const motoristas = useMemo(() => nomesDeMotoristas(multas.data ?? []), [multas.data])
  const doMotorista = useMemo(
    () =>
      motorista
        ? totalDoMotorista(
            (multas.data ?? []).filter((m) => motoristasDaMulta(m).includes(motorista)),
          )
        : null,
    [multas.data, motorista],
  )

  const escolhidas = lista.filter((m) => selecionadas.has(m.id))
  const todasMarcadas = lista.length > 0 && escolhidas.length === lista.length
  const alternar = (id: string) =>
    setSelecionadas((s) => {
      const novo = new Set(s)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })

  const novas = (multas.data ?? []).filter((m) => !m.vista_em)
  const abertas = (multas.data ?? []).filter((m) => !m.saiu_em && !multaPaga(m.situacao))
  const totalAberto = abertas.reduce((s, m) => s + (m.valor ?? 0), 0)
  const prazoCurto = abertas.filter((m) => {
    const p = situacaoDoPrazo(m)
    return p.tipo === 'urgente' || p.tipo === 'vencido'
  }).length

  return (
    <>
      {veiculos.isSuccess && comRenavam === 0 && (
        <div className="mb-4">
          <Aviso tipo="info">
            Nenhum veículo tem Renavam ainda, então nada é consultado.{' '}
            <button type="button" className="font-semibold underline" onClick={irParaVeiculos}>
              Cadastrar o Renavam dos veículos
            </button>
          </Aviso>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Resumo
          titulo="Em aberto"
          valor={String(abertas.length)}
          detalhe={formatarReais(totalAberto)}
        />
        <Resumo
          titulo="Prazo de indicar acabando"
          valor={String(prazoCurto)}
          detalhe="7 dias ou menos, ou vencido"
          alerta={prazoCurto > 0}
        />
        <Resumo
          titulo="Veículos consultados"
          valor={String(comRenavam)}
          detalhe={ultimaConsulta(veiculos.data)}
        />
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
              placeholder="Placa, infração, local ou técnico"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Operador
          <Select
            value={motorista}
            onChange={(e) => {
              setMotorista(e.target.value)
              // Escolheu alguém: mostra todas as multas dele (inclusive pagas).
              if (e.target.value) setFiltro('todas')
            }}
          >
            <option value="">Todos</option>
            {motoristas.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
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
        <Button
          disabled={consultar.isPending || comRenavam === 0}
          onClick={() => setConfirmarTodos(true)}
        >
          <RefreshCw className={cn('size-5', consultar.isPending && 'animate-spin')} aria-hidden />
          {consultar.isPending ? 'Consultando o Detran…' : 'Consultar agora'}
        </Button>
        {novas.length > 0 && (
          <Button
            variante="secundario"
            disabled={marcarVistas.isPending}
            onClick={() => marcarVistas.mutate(novas.map((m) => m.id))}
          >
            Marcar{' '}
            {novas.length === 1 ? 'a nova como vista' : `as ${novas.length} novas como vistas`}
          </Button>
        )}
      </Card>

      {motorista && doMotorista && (
        <Card className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-verde/40 p-4">
          <div className="mr-auto">
            <p className="text-sm text-texto-suave">Multas de</p>
            <p className="text-lg font-bold text-verde-escuro">{motorista}</p>
          </div>
          <div>
            <p className="text-sm text-texto-suave">
              Total ({doMotorista.quantidade} multa{doMotorista.quantidade === 1 ? '' : 's'})
            </p>
            <p className="text-lg font-bold">{formatarReais(doMotorista.valor)}</p>
          </div>
          <div>
            <p className="text-sm text-texto-suave">Em aberto ({doMotorista.abertas})</p>
            <p className="text-lg font-bold text-perigo">
              {formatarReais(doMotorista.valorAberto)}
            </p>
          </div>
          <div>
            <p className="text-sm text-texto-suave">Pontos</p>
            <p className="text-lg font-bold">{doMotorista.pontos}</p>
          </div>
          <Button variante="fantasma" onClick={() => setMotorista('')}>
            Ver todos
          </Button>
        </Card>
      )}

      {consultar.isPending && (
        <div className="mb-4">
          <Aviso tipo="info">Consultando cada veículo no Detran-RS. Pode levar até 1 minuto.</Aviso>
        </div>
      )}
      {consultar.isError && (
        <div className="mb-4">
          <Aviso tipo="erro">{mensagemDeErro(consultar.error)}</Aviso>
        </div>
      )}
      {consultar.isSuccess && <ResultadoDaConsulta {...consultar.data} />}

      {multas.isError && <Aviso tipo="erro">{mensagemDeErro(multas.error)}</Aviso>}
      {multas.isPending && <Carregando />}
      {multas.isSuccess &&
        (lista.length === 0 ? (
          <Card className="py-10 text-center text-texto-suave">
            {multas.data.length === 0
              ? 'Nenhuma multa encontrada até agora.'
              : filtro === 'pendentes'
                ? 'Nenhuma multa para indicar. As resolvidas estão em "Já indicadas".'
                : 'Nenhuma multa com esse filtro.'}
          </Card>
        ) : (
          <>
            <BarraSelecao
              escolhidas={escolhidas}
              todasMarcadas={todasMarcadas}
              marcarTodas={() =>
                setSelecionadas(todasMarcadas ? new Set() : new Set(lista.map((m) => m.id)))
              }
              limpar={() => setSelecionadas(new Set())}
            />
            <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-white">
              {lista.map((m) => (
                <LinhaMulta
                  key={m.id}
                  m={m}
                  marcada={selecionadas.has(m.id)}
                  alternar={() => alternar(m.id)}
                  abrir={() => setAberta(m)}
                  editarMotorista={() => setMotoristaDe(m)}
                  avisar={() => setAvisarDe(m)}
                />
              ))}
            </ul>
          </>
        ))}

      {aberta && <AnotarMulta m={aberta} fechar={() => setAberta(null)} />}
      {motoristaDe && <EditarMotorista m={motoristaDe} fechar={() => setMotoristaDe(null)} />}
      {avisarDe && <AvisarMotorista m={avisarDe} fechar={() => setAvisarDe(null)} />}
      {confirmarTodos && (
        <ConfirmarConsulta
          veiculos={veiculos.data?.filter((v) => v.ativo && v.renavam) ?? []}
          fechar={() => setConfirmarTodos(false)}
          consultar={() => {
            setConfirmarTodos(false)
            consultar.mutate(undefined)
          }}
        />
      )}
    </>
  )
}

function ultimaConsulta(veiculos: VeiculoMultas[] | undefined): string {
  const datas = (veiculos ?? []).map((v) => v.consultado_em).filter(Boolean) as string[]
  if (!datas.length) return 'Ainda não consultado'
  return `Última: ${formatarDataHora(datas.sort().at(-1))}`
}

function Resumo({
  titulo,
  valor,
  detalhe,
  alerta,
}: {
  titulo: string
  valor: string
  detalhe: string
  alerta?: boolean
}) {
  return (
    <Card className={cn('p-4', alerta && 'border-perigo/40 bg-red-50')}>
      <p className="text-sm text-texto-suave">{titulo}</p>
      <p className={cn('text-2xl font-bold', alerta && 'text-perigo')}>{valor}</p>
      <p className="text-sm text-texto-suave">{detalhe}</p>
    </Card>
  )
}

function ResultadoDaConsulta({
  resultados,
  pulados,
  aviso,
}: {
  resultados: ResultadoConsulta[]
  pulados: number
  aviso?: string
}) {
  const novas = resultados.reduce((s, r) => s + r.novas, 0)
  const falhas = resultados.filter((r) => !r.ok)
  return (
    <div className="mb-4">
      <Aviso tipo={falhas.length ? 'erro' : 'sucesso'}>
        {aviso ?? (
          <>
            {resultados.length} veículo{resultados.length === 1 ? '' : 's'} consultado
            {resultados.length === 1 ? '' : 's'}
            {novas
              ? `, ${novas} multa${novas === 1 ? ' nova' : 's novas'}`
              : ', nenhuma multa nova'}
            .
            {pulados > 0 &&
              ` ${pulados} já tinha${pulados === 1 ? '' : 'm'} sido consultado${pulados === 1 ? '' : 's'} há pouco.`}
            {falhas.map((f) => (
              <span key={f.veiculoId} className="block">
                {f.placa}: {f.mensagem}
              </span>
            ))}
          </>
        )}
      </Aviso>
    </div>
  )
}

function EtiquetaPrazo({ m }: { m: Multa }) {
  const p = situacaoDoPrazo(m)
  if (p.tipo === 'indicado')
    return <Etiqueta cor="verde">Condutor indicado em {formatarData(m.indicado_em)}</Etiqueta>
  if (p.tipo === 'nao-indicavel')
    return <Etiqueta cor="perigo">Não é possível indicar · multa + NIC (dobro)</Etiqueta>
  if (p.tipo === 'sem-prazo') return null
  const ate = `${p.estimado ? '~' : ''}${formatarData(p.ate)}`
  const obs = p.estimado ? ', estimado' : ''
  if (p.tipo === 'vencido')
    return (
      <Etiqueta cor="perigo">
        Prazo de indicar {p.estimado ? 'provavelmente ' : ''}venceu em {ate} (há {p.dias} dia
        {p.dias === 1 ? '' : 's'})
      </Etiqueta>
    )
  return (
    <Etiqueta cor={p.tipo === 'urgente' ? 'amarelo' : 'alerta'}>
      Indicar condutor até {ate} (
      {p.dias === 0 ? 'hoje' : `${p.dias} dia${p.dias === 1 ? '' : 's'}`}
      {obs})
    </Etiqueta>
  )
}

function LinhaMulta({
  m,
  marcada,
  alternar,
  abrir,
  editarMotorista,
  avisar,
}: {
  m: Multa
  marcada: boolean
  alternar: () => void
  abrir: () => void
  editarMotorista: () => void
  avisar: () => void
}) {
  const usuarios = useUsuariosParaAvisar()
  const veiculo = m.veiculo
    ? `${m.veiculo.sigla ? `${m.veiculo.sigla} · ` : ''}${m.veiculo.placa}`
    : 'Veículo'
  const motorista = motoristaSuposto(m)
  return (
    <li
      className={cn(
        'flex gap-3 px-4 py-3',
        !m.vista_em && 'bg-lima-claro/40',
        marcada && 'bg-lima-claro',
      )}
    >
      <label className="flex shrink-0 cursor-pointer flex-col items-center gap-2 pt-0.5">
        <input
          type="checkbox"
          className="size-5 accent-verde"
          checked={marcada}
          onChange={alternar}
          aria-label={`Escolher a multa de ${veiculo} de ${formatarData(m.data_infracao)}`}
        />
        <CarFront className="size-6 text-verde" aria-hidden />
      </label>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="font-semibold">
            {veiculo}
            {!m.vista_em && (
              <span className="ml-2 align-middle">
                <Etiqueta cor="verde">Nova</Etiqueta>
              </span>
            )}
          </p>
          <p className="text-sm text-texto-suave">
            {formatarData(m.data_infracao)} {m.hora}
          </p>
        </div>
        <p className="mt-1 text-sm">{m.descricao || 'Infração sem descrição'}</p>
        <p className="text-sm text-texto-suave">{m.local}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          {m.valor !== null && (
            <strong className="text-verde-escuro">{formatarReais(m.valor)}</strong>
          )}
          {m.nao_indicavel_em && m.valor !== null && (
            <strong className="text-perigo">
              Paga {formatarReais(m.valor)} + {formatarReais(m.valor * 2)} ={' '}
              {formatarReais(valorAPagar(m) ?? 0)}
            </strong>
          )}
          {m.pontuacao !== null && <Etiqueta>{m.pontuacao} pontos</Etiqueta>}
          {m.situacao && (
            <Etiqueta cor={multaPaga(m.situacao) ? 'verde' : 'cinza'}>{m.situacao}</Etiqueta>
          )}
          {m.saiu_em && (
            <Etiqueta cor="verde">Saiu do Detran em {formatarDataHora(m.saiu_em)}</Etiqueta>
          )}
          {!m.saiu_em && !multaPaga(m.situacao) && <EtiquetaPrazo m={m} />}
          {m.pdf_emitido_em ? (
            <Etiqueta cor="verde">
              <FileCheck2 className="mr-1 size-3.5" aria-hidden />
              PDF emitido em {formatarDataHora(m.pdf_emitido_em)}
            </Etiqueta>
          ) : (
            !m.saiu_em &&
            !multaPaga(m.situacao) &&
            !multaNic(m) && <Etiqueta cor="amarelo">PDF ainda não emitido</Etiqueta>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-texto-suave">
          <span className="flex flex-col gap-0.5">
            {multaNic(m) && motorista.origem === 'nenhum' ? (
              'Multa por não indicar o condutor, imposta à empresa: sem motorista da agenda. Confira à mão de qual multa é a cobrança.'
            ) : m.condutor || m.responsavel || m.nao_indicavel_em ? (
              <QuemIndicado m={m} />
            ) : motorista.origem === 'nenhum' ? (
              'Ninguém na agenda com este veículo nesse dia'
            ) : (
              <span>
                {motorista.origem === 'informado' ? 'Motorista suposto: ' : 'Na agenda do dia: '}
                {motorista.nome.split(',').map((n, i) => (
                  <span key={n}>
                    {i > 0 && ', '}
                    <strong className="text-texto">{n.trim()}</strong>
                    <CpfDe
                      nome={n}
                      usuarioId={
                        motorista.origem === 'informado' && !motorista.nome.includes(',')
                          ? m.motorista_usuario
                          : null
                      }
                    />
                  </span>
                ))}
              </span>
            )}
          </span>
          {!multaNic(m) && (
            <span className="flex flex-wrap gap-1">
              <Button variante="fantasma" className="min-h-9 px-3" onClick={editarMotorista}>
                <UserPen className="size-4" aria-hidden />
                {motorista.origem === 'nenhum' ? 'Informar motorista' : 'Trocar motorista'}
              </Button>
              {!m.condutor && (
                <Button variante="fantasma" className="min-h-9 px-3" onClick={avisar}>
                  <BellRing className="size-4" aria-hidden />
                  {m.avisado_em ? 'Avisar de novo' : 'Avisar motorista'}
                </Button>
              )}
              <Button
                variante={multaResolvida(m) ? 'fantasma' : 'secundario'}
                className="min-h-9 px-3"
                onClick={abrir}
              >
                <Check className="size-4" aria-hidden />
                {multaResolvida(m) ? 'Editar indicação' : 'Indicar motorista'}
              </Button>
            </span>
          )}
        </div>
        {m.avisado_em && (
          <p className="mt-1 text-xs text-verde-escuro">
            Aviso mandado no app para{' '}
            <strong>
              {usuarios.data?.find((u) => u.id === m.avisado_para)?.nome ?? 'o usuário'}
            </strong>{' '}
            em {formatarDataHora(m.avisado_em)}
          </p>
        )}
      </div>
    </li>
  )
}

function BarraSelecao({
  escolhidas,
  todasMarcadas,
  marcarTodas,
  limpar,
}: {
  escolhidas: Multa[]
  todasMarcadas: boolean
  marcarTodas: () => void
  limpar: () => void
}) {
  const [estado, setEstado] = useState<'' | 'gerando' | 'copiado' | 'erro'>('')
  const marcarPdf = useMarcarPdfEmitido()
  const n = escolhidas.length

  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoDasMultas(escolhidas))
      setEstado('copiado')
    } catch {
      setEstado('erro')
    }
  }

  async function pdf() {
    setEstado('gerando')
    try {
      const blob = await gerarPdfMultas(escolhidas)
      const nome = nomeDoPdfMultas(escolhidas)
      // Fica marcado na lista que essas já foram num PDF (as novas aparecem sem a marca).
      marcarPdf.mutate(escolhidas.map((m) => m.id))
      const arquivo = new File([blob], nome, { type: 'application/pdf' })
      // No celular abre o compartilhar (WhatsApp); no computador baixa o arquivo.
      const toque = window.matchMedia('(pointer: coarse)').matches
      if (toque && navigator.canShare?.({ files: [arquivo] })) {
        try {
          await navigator.share({ files: [arquivo], title: nome })
          setEstado('')
          return
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') {
            setEstado('')
            return
          }
        }
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = nome
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      setEstado('')
    } catch {
      setEstado('erro')
    }
  }

  return (
    <Card className="sticky top-2 z-10 mb-3 flex flex-wrap items-center gap-2 p-3">
      <label className="mr-auto flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          className="size-5 accent-verde"
          checked={todasMarcadas}
          onChange={marcarTodas}
        />
        {n === 0
          ? 'Selecionar todas'
          : `${n} multa${n === 1 ? '' : 's'} escolhida${n === 1 ? '' : 's'}`}
      </label>
      {estado === 'copiado' && <span className="text-sm text-verde-escuro">Texto copiado.</span>}
      {estado === 'erro' && (
        <span className="text-sm text-perigo">Não deu certo. Tente de novo.</span>
      )}
      {n > 0 && (
        <>
          <Button variante="secundario" onClick={copiar}>
            <Copy className="size-5" aria-hidden />
            Copiar texto
          </Button>
          <Button onClick={pdf} disabled={estado === 'gerando'}>
            <FileDown className="size-5" aria-hidden />
            {estado === 'gerando' ? 'Gerando…' : 'Gerar PDF'}
          </Button>
          <Button variante="fantasma" onClick={limpar}>
            Limpar
          </Button>
        </>
      )}
    </Card>
  )
}

function EditarMotorista({ m, fechar }: { m: Multa; fechar: () => void }) {
  const salvar = useSalvarMotorista()
  const tecnicos = useTecnicosMultas()
  const usuarios = useUsuariosParaAvisar()
  const listaTecnicos = useMemo(
    () => (tecnicos.data ?? []).filter((t) => t.ativo || semAcentoIgual(t.nome, m.motorista)),
    [tecnicos.data, m.motorista],
  )
  const listaUsuarios = useMemo(() => usuariosOrdenados(usuarios.data), [usuarios.data])

  // Escolha: '' = o da agenda do dia; 't:9' = técnico Nº 9; 'outro' = nome escrito.
  const inicial = (() => {
    if (!m.motorista) return m.tecnicos_provaveis ? '' : 'outro'
    const t = tecnicoPeloNome(m.motorista, tecnicos.data ?? [])
    return t ? `t:${t.numero}` : 'outro'
  })()
  const [escolhaFeita, setEscolha] = useState<string | null>(null)
  const escolha = escolhaFeita ?? (tecnicos.isSuccess ? inicial : '')
  const [nome, setNome] = useState(m.motorista || '')
  const tecnico = escolha.startsWith('t:')
    ? (listaTecnicos.find((t) => `t:${t.numero}` === escolha) ?? null)
    : null
  const nomeFinal = escolha === '' ? '' : tecnico ? tecnico.nome : nome.trim()

  const sugerido =
    (escolha === '' || escolhaFeita === null) && m.motorista_usuario
      ? m.motorista_usuario
      : (tecnico?.usuario_id ??
        (escolha === ''
          ? usuarioDoMotorista(
              { ...m, motorista: '', avisado_para: null, motorista_usuario: null },
              tecnicos.data ?? [],
              listaUsuarios,
            )?.id
          : sugerirUsuario(nomeFinal, listaUsuarios)?.id) ??
        '')
  const [usuarioEscolhido, setUsuario] = useState<string | null>(null)
  const usuario = usuarioEscolhido ?? sugerido
  const tecnicoDaAgenda =
    escolha === ''
      ? tecnicoPeloNome(m.tecnicos_provaveis.split(',')[0] ?? '', tecnicos.data ?? [])
      : null
  const ligar = tecnico ?? tecnicoDaAgenda
  const vaiLigar = !!(ligar && usuario && ligar.usuario_id !== usuario)

  return (
    <Modal aberto aoFechar={fechar} titulo="Motorista suposto">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          salvar.mutate(
            { id: m.id, motorista: nomeFinal, usuario: usuario || null, tecnico: ligar },
            { onSuccess: fechar },
          )
        }}
      >
        <p className="text-sm text-texto-suave">
          {m.veiculo?.sigla ? `${m.veiculo.sigla} · ` : ''}
          {m.veiculo?.placa} · {formatarData(m.data_infracao)} {m.hora} · {m.descricao}
        </p>
        <Campo rotulo="Motorista" htmlFor="motorista-tecnico">
          <Select
            id="motorista-tecnico"
            value={escolha}
            onChange={(e) => {
              setEscolha(e.target.value)
              setUsuario(null)
            }}
          >
            {m.tecnicos_provaveis && (
              <option value="">O da agenda do dia ({m.tecnicos_provaveis})</option>
            )}
            {listaTecnicos.map((t) => (
              <option key={t.numero} value={`t:${t.numero}`}>
                Técnico nº {t.numero} · {t.nome}
                {t.ativo ? '' : ' (inativo)'}
              </option>
            ))}
            <option value="outro">Outra pessoa (escrever o nome)</option>
          </Select>
        </Campo>
        {escolha === 'outro' && (
          <Campo rotulo="Nome de quem dirigia" htmlFor="motorista">
            <Input
              id="motorista"
              value={nome}
              maxLength={120}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome do motorista"
              required
            />
          </Campo>
        )}
        <Campo
          rotulo="Usuário no app (recebe o aviso da multa)"
          htmlFor="motorista-usuario"
          dica={
            vaiLigar && ligar
              ? `Fica guardado: o técnico nº ${ligar.numero} · ${ligar.nome} passa a ser este usuário nas próximas multas.`
              : undefined
          }
        >
          <Select
            id="motorista-usuario"
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
          >
            <option value="">Sem usuário no app</option>
            {listaUsuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
                {u.papel !== 'operador' ? ` (${PAPEIS[u.papel] ?? u.papel})` : ''}
              </option>
            ))}
          </Select>
        </Campo>
        {(tecnicos.isError || usuarios.isError) && (
          <Aviso tipo="erro">{mensagemDeErro(tecnicos.error ?? usuarios.error)}</Aviso>
        )}
        {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={fechar}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={salvar.isPending || (escolha === 'outro' && !nome.trim())}
          >
            {salvar.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

const semAcentoIgual = (a: string, b: string) =>
  !!a &&
  !!b &&
  a.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim() ===
    b.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** Operadores primeiro, depois os outros, em ordem alfabética. */
function usuariosOrdenados<U extends { nome: string; papel: string }>(lista: U[] | undefined): U[] {
  return [...(lista ?? [])].sort(
    (a, b) =>
      Number(b.papel === 'operador') - Number(a.papel === 'operador') ||
      a.nome.localeCompare(b.nome, 'pt-BR'),
  )
}

const PAPEIS: Record<string, string> = {
  admin: 'Administrador',
  operador: 'Operador',
  financeiro: 'Financeiro',
  administrativo: 'Administrativo',
  vendedor: 'Vendedor',
  recepcao: 'Recepção',
}

/** Antes de consultar: quanto custa e se já houve consulta hoje (a automática é de manhã). */
function ConfirmarConsulta({
  veiculos,
  fechar,
  consultar,
}: {
  veiculos: VeiculoMultas[]
  fechar: () => void
  consultar: () => void
}) {
  const { quantidade, custo, ultimaHoje } = custoDaConsulta(veiculos)
  const qual =
    quantidade === 1
      ? `${veiculos[0].sigla ? `${veiculos[0].sigla} · ` : ''}${veiculos[0].placa}`
      : `${quantidade} veículos`
  return (
    <Modal aberto aoFechar={fechar} titulo={ultimaHoje ? 'Consultar de novo?' : 'Consultar agora?'}>
      <div className="space-y-4">
        {ultimaHoje && (
          <Aviso tipo="info">
            Já foi feita uma consulta hoje, às{' '}
            {new Date(ultimaHoje).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'America/Sao_Paulo',
            })}
            . As multas novas costumam aparecer só de um dia para o outro.
          </Aviso>
        )}
        <p>
          Consultar {qual} no Detran vai gastar <strong>{formatarReais(custo)}</strong> dos créditos
          da Infosimples ({formatarReais(PRECO_CONSULTA)} por veículo).
        </p>
        <p className="text-sm text-texto-suave">
          A consulta automática já roda todo dia útil de manhã, sem precisar apertar o botão.
        </p>
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={fechar}>
            Cancelar
          </Button>
          <Button onClick={consultar}>
            <RefreshCw className="size-5" aria-hidden />
            {ultimaHoje
              ? `Consultar de novo (${formatarReais(custo)})`
              : `Consultar (${formatarReais(custo)})`}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function AvisarMotorista({ m, fechar }: { m: Multa; fechar: () => void }) {
  const usuarios = useUsuariosParaAvisar()
  const avisar = useAvisarMotorista()
  const motorista = motoristaSuposto(m)
  const tecnicos = useTecnicosMultas()
  const lista = useMemo(() => usuariosOrdenados(usuarios.data), [usuarios.data])
  const achado = usuarioDoMotorista(m, tecnicos.data ?? [], lista)
  const sugerido = achado?.id ?? ''
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const usuario = escolhido ?? sugerido

  return (
    <Modal aberto aoFechar={fechar} titulo="Avisar motorista">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (usuario) avisar.mutate({ multa: m.id, usuario }, { onSuccess: fechar })
        }}
      >
        <p className="text-sm text-texto-suave">
          {m.veiculo?.sigla ? `${m.veiculo.sigla} · ` : ''}
          {m.veiculo?.placa} · {formatarData(m.data_infracao)} {m.hora} · {m.descricao}
        </p>
        <p className="text-sm">
          {motorista.origem === 'nenhum' ? (
            'Ninguém na agenda com este veículo nesse dia. Escolha quem provavelmente dirigia.'
          ) : (
            <>
              Motorista suposto
              {motorista.origem === 'agenda' ? ' (agenda do dia)' : ''}:{' '}
              <strong>{motorista.nome}</strong>.
              {!achado &&
                usuarios.isSuccess &&
                tecnicos.isSuccess &&
                ' Não achei o usuário do app dele. Escolha na lista (fica guardado em "Trocar motorista").'}
            </>
          )}
        </p>
        <Campo
          rotulo="Mandar o aviso para"
          htmlFor="avisar-usuario"
          dica="Aparece na aba Avisos do app dele: “Você tomou uma multa: confirme com o administrador”, com os dados da multa."
        >
          <Select
            id="avisar-usuario"
            value={usuario}
            onChange={(e) => setEscolhido(e.target.value)}
            required
          >
            <option value="">Escolha…</option>
            {lista.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
                {u.papel !== 'operador' ? ` (${PAPEIS[u.papel] ?? u.papel})` : ''}
              </option>
            ))}
          </Select>
        </Campo>
        {m.avisado_em && (
          <p className="text-sm text-texto-suave">
            Já avisado em {formatarDataHora(m.avisado_em)}. Mandar de novo volta a mostrar o aviso.
          </p>
        )}
        {usuarios.isError && <Aviso tipo="erro">{mensagemDeErro(usuarios.error)}</Aviso>}
        {avisar.isError && <Aviso tipo="erro">{mensagemDeErro(avisar.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={fechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!usuario || avisar.isPending}>
            <BellRing className="size-5" aria-hidden />
            {avisar.isPending ? 'Mandando…' : 'Mandar aviso'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function AnotarMulta({ m, fechar }: { m: Multa; fechar: () => void }) {
  const anotar = useAnotarMulta()
  const suposto = motoristaSuposto(m)
  const outroJa = assumidaPor(m)
  const [dirigindo, setDirigindo] = useState(
    m.responsavel || m.condutor || (suposto.nome.includes(',') ? '' : suposto.nome),
  )
  // 'indicada' = indicada no Detran; 'nao' = não é possível indicar (paga a multa + a NIC, o dobro).
  const [modo, setModo] = useState<'indicada' | 'nao'>(m.nao_indicavel_em ? 'nao' : 'indicada')
  const [outroMarcado, setOutro] = useState(!!outroJa)
  const outro = modo === 'indicada' && outroMarcado
  const [assumiu, setAssumiu] = useState(outroJa ?? '')
  // Abrir para indicar já vem com hoje: confirmou, a multa vai para "Já indicadas".
  const [indicadoEm, setIndicadoEm] = useState(m.indicado_em ?? hojeIso())
  const [observacao, setObservacao] = useState(m.observacao)
  const usuarioSuposto =
    suposto.origem === 'informado' && semAcentoIgual(dirigindo, suposto.nome)
      ? m.motorista_usuario
      : null
  const [naoEm] = useState(m.nao_indicavel_em ?? hojeIso())
  const faltaNome =
    modo === 'nao'
      ? !dirigindo.trim()
      : !!indicadoEm && (!dirigindo.trim() || (outro && !assumiu.trim()))
  const aPagar = valorAPagar({ valor: m.valor, nao_indicavel_em: 'sim' })

  return (
    <Modal
      aberto
      aoFechar={fechar}
      titulo={modo === 'nao' ? 'Não é possível indicar' : 'Indicar motorista'}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          anotar.mutate(
            modo === 'nao'
              ? {
                  id: m.id,
                  condutor: '',
                  responsavel: dirigindo,
                  indicado_em: null,
                  nao_indicavel_em: naoEm,
                  observacao,
                }
              : {
                  id: m.id,
                  condutor: outro ? assumiu : dirigindo,
                  responsavel: dirigindo,
                  indicado_em: indicadoEm || null,
                  nao_indicavel_em: null,
                  observacao,
                },
            { onSuccess: fechar },
          )
        }}
      >
        <p className="text-sm text-texto-suave">
          {m.veiculo?.sigla ? `${m.veiculo.sigla} · ` : ''}
          {m.veiculo?.placa} · {formatarData(m.data_infracao)} {m.hora} · {m.descricao}
        </p>
        {m.tecnicos_provaveis && (
          <Aviso tipo="info">
            Na agenda desse dia, com este veículo: <strong>{m.tecnicos_provaveis}</strong>.
          </Aviso>
        )}
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Indicação">
          {(
            [
              ['indicada', 'Indicar no Detran', 'O técnico ou outra pessoa assume a multa.'],
              [
                'nao',
                'Não é possível indicar',
                'Ninguém pode assumir (ex.: suspende a CNH): o técnico paga a multa + a NIC (o dobro).',
              ],
            ] as const
          ).map(([valor, titulo, texto]) => (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={modo === valor}
              onClick={() => setModo(valor)}
              className={cn(
                'rounded-xl border p-3 text-left text-sm',
                modo === valor
                  ? valor === 'nao'
                    ? 'border-perigo bg-red-50'
                    : 'border-verde bg-lima-claro'
                  : 'border-borda hover:bg-lima-claro/40',
              )}
            >
              <strong className="block">{titulo}</strong>
              <span className="text-texto-suave">{texto}</span>
            </button>
          ))}
        </div>
        <Campo
          rotulo={
            modo === 'nao'
              ? 'Técnico responsável pela multa (quem paga)'
              : 'Quem estava dirigindo (de quem é a multa)'
          }
          htmlFor="dirigindo"
          dica={
            modo === 'nao'
              ? undefined
              : 'É de quem a empresa desconta, mesmo que outra pessoa assuma no Detran.'
          }
        >
          <Input
            id="dirigindo"
            value={dirigindo}
            maxLength={120}
            onChange={(e) => setDirigindo(e.target.value)}
            placeholder={m.tecnicos_provaveis || 'Nome do técnico'}
          />
        </Campo>
        {modo === 'indicada' && !outro && dirigindo.trim() && (
          <p className="-mt-2 text-sm">
            <CpfDe nome={dirigindo} usuarioId={usuarioSuposto} completo />
          </p>
        )}
        {modo === 'nao' && (
          <Aviso tipo="erro">
            {m.valor !== null && aPagar !== null ? (
              <>
                Valor a pagar: {formatarReais(m.valor)} da multa + {formatarReais(m.valor * 2)} da
                multa por não indicar o condutor (NIC, o dobro) ={' '}
                <strong>{formatarReais(aPagar)}</strong>.
              </>
            ) : (
              'A multa ainda está sem valor no Detran: o total é calculado quando o valor vier.'
            )}
          </Aviso>
        )}
        {modo === 'indicada' && (
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-5 accent-verde"
              checked={outroMarcado}
              onChange={(e) => setOutro(e.target.checked)}
            />
            <span>
              <strong>Outra pessoa assumiu a multa</strong>
              <span className="block text-texto-suave">
                Ex.: o técnico passou a CNH de um amigo para indicar. A multa continua sendo de quem
                dirigia.
              </span>
            </span>
          </label>
        )}
        {outro && (
          <Campo rotulo="Nome de quem assumiu (indicado no Detran)" htmlFor="assumiu">
            <Input
              id="assumiu"
              value={assumiu}
              maxLength={120}
              onChange={(e) => setAssumiu(e.target.value)}
              placeholder="Nome de quem está na CNH indicada"
            />
          </Campo>
        )}
        {modo === 'indicada' && (
          <Campo
            rotulo="Indicado em"
            htmlFor="indicado-em"
            dica="Com a data, a multa sai da lista e vai para “Já indicadas”. Vazio = ainda não indicada."
          >
            <Input
              id="indicado-em"
              type="date"
              value={indicadoEm}
              onChange={(e) => setIndicadoEm(e.target.value)}
            />
          </Campo>
        )}
        <Campo rotulo="Observação" htmlFor="observacao">
          <Textarea
            id="observacao"
            rows={3}
            maxLength={1000}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder={outro ? 'Ex.: CPF ou CNH de quem assumiu' : undefined}
          />
        </Campo>
        <p className="text-sm text-texto-suave">
          A indicação em si é feita no app Carteira Digital de Trânsito (gov.br) ou no formulário em
          papel; aqui fica o registro.
        </p>
        {anotar.isError && <Aviso tipo="erro">{mensagemDeErro(anotar.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={fechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={anotar.isPending || faltaNome}>
            {anotar.isPending
              ? 'Salvando…'
              : modo === 'nao'
                ? 'Confirmar: multa + NIC'
                : indicadoEm
                  ? 'Confirmar indicação'
                  : 'Salvar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

const hojeIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Quem foi indicado: "Condutor indicado: Victor" ou "Multa do Victor · assumida por Fulano". */
function QuemIndicado({ m }: { m: Multa }) {
  const outro = assumidaPor(m)
  const dono = responsavelDaMulta(m)
  return (
    <span>
      {m.nao_indicavel_em ? (
        <>
          Técnico responsável pela multa: <strong className="text-texto">{dono}</strong>
        </>
      ) : outro ? (
        <>
          Multa de <strong className="text-texto">{dono}</strong>
          <CpfDe nome={dono} /> · <Etiqueta cor="amarelo">Assumida por {outro}</Etiqueta>
        </>
      ) : (
        <>
          {m.indicado_em ? 'Condutor indicado' : 'Motorista'}:{' '}
          <strong className="text-texto">{dono}</strong>
          <CpfDe nome={dono} />
        </>
      )}
    </span>
  )
}

/**
 * CPF de quem dirigia (Documentos > Operadores), com botão de copiar, para indicar no gov.br
 * sem ir procurar. Acha o usuário pelo técnico da agenda ou pelo nome.
 */
function CpfDe({
  nome,
  usuarioId,
  completo,
}: {
  nome: string
  usuarioId?: string | null
  completo?: boolean
}) {
  const tecnicos = useTecnicosMultas()
  const usuarios = useUsuariosParaAvisar()
  const dados = useDadosMotoristas()
  const [copiado, setCopiado] = useState(false)
  if (!tecnicos.data || !usuarios.data || !dados.data) return null
  const usuario =
    (usuarioId ? usuarios.data.find((u) => u.id === usuarioId) : null) ??
    usuarioPeloNome(nome, tecnicos.data, usuarios.data)
  const d = usuario ? dados.data.get(usuario.id) : undefined
  const cpf = d?.cpf?.replace(/\D/g, '') ?? ''
  if (!cpf) {
    return completo ? (
      <span className="text-texto-suave">
        {usuario
          ? `Sem CPF de ${usuario.nome} em Documentos > Operadores.`
          : 'Não achei esse nome entre os usuários para mostrar o CPF.'}
      </span>
    ) : null
  }
  return (
    <span className="ml-1 inline-flex items-center gap-1 whitespace-nowrap">
      {completo && d?.nome_completo && <span>{d.nome_completo} ·</span>}
      <span>CPF {formatarCpf(cpf)}</span>
      <button
        type="button"
        className="rounded p-1 text-verde hover:bg-lima-claro"
        title="Copiar o CPF"
        aria-label={`Copiar o CPF de ${usuario?.nome ?? nome}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(cpf)
            setCopiado(true)
            setTimeout(() => setCopiado(false), 1500)
          } catch {
            /* sem área de transferência: o CPF está na tela */
          }
        }}
      >
        {copiado ? (
          <Check className="size-4" aria-hidden />
        ) : (
          <Copy className="size-4" aria-hidden />
        )}
      </button>
    </span>
  )
}

// -----------------------------------------------------------------------------
// Veículos e Renavam
// -----------------------------------------------------------------------------

function Veiculos() {
  const veiculos = useVeiculosMultas()
  const [mostrarInativos, setMostrarInativos] = useState(false)

  if (veiculos.isError) return <Aviso tipo="erro">{mensagemDeErro(veiculos.error)}</Aviso>
  if (veiculos.isPending) return <Carregando />

  const lista = veiculos.data.filter((v) => mostrarInativos || v.ativo)
  return (
    <>
      <p className="mb-3 text-sm text-texto-suave">
        Os veículos são os mesmos da agenda e da OS. Só os que têm Renavam entram na consulta (cada
        consulta custa centavos na Infosimples). O Renavam está no documento do veículo (CRLV).
      </p>
      {lista.length === 0 ? (
        <Card className="py-10 text-center text-texto-suave">
          Nenhum veículo cadastrado. Cadastre os veículos na agenda (Agenda do dia → Veículos).
        </Card>
      ) : (
        <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-white">
          {lista.map((v) => (
            <LinhaVeiculo key={`${v.id}:${v.renavam ?? ''}`} v={v} />
          ))}
        </ul>
      )}
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={mostrarInativos}
          onChange={(e) => setMostrarInativos(e.target.checked)}
        />
        Mostrar veículos inativos
      </label>
    </>
  )
}

function LinhaVeiculo({ v }: { v: VeiculoMultas }) {
  const salvar = useSalvarRenavam()
  const consultar = useConsultarMultas()
  const [texto, setTexto] = useState(v.renavam ?? '')
  const [confirmar, setConfirmar] = useState(false)

  const limpo = limparRenavam(texto)
  const mudou = limpo !== (v.renavam ?? null)
  const valido = renavamValido(limpo)

  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1">
          <p className="font-semibold">
            {v.sigla ? `${v.sigla} · ` : ''}
            {v.placa}
            {!v.ativo && (
              <span className="ml-2 align-middle">
                <Etiqueta>Inativo</Etiqueta>
              </span>
            )}
          </p>
          <p className="text-sm text-texto-suave">{v.descricao}</p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Renavam
          <Input
            inputMode="numeric"
            className="w-44"
            value={texto}
            aria-invalid={!valido}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Só números"
          />
        </label>
        <Button
          variante={mudou ? 'primario' : 'secundario'}
          disabled={!mudou || !valido || salvar.isPending}
          onClick={() => salvar.mutate({ veiculoId: v.id, renavam: limpo })}
        >
          {salvar.isPending
            ? 'Salvando…'
            : limpo === null && v.renavam
              ? 'Tirar da consulta'
              : 'Salvar'}
        </Button>
        {v.renavam && v.ativo && (
          <Button
            variante="secundario"
            disabled={consultar.isPending || mudou}
            onClick={() => setConfirmar(true)}
          >
            <RefreshCw
              className={cn('size-5', consultar.isPending && 'animate-spin')}
              aria-hidden
            />
            {consultar.isPending ? 'Consultando…' : 'Consultar'}
          </Button>
        )}
      </div>
      {!valido && <p className="mt-1 text-sm text-perigo">O Renavam tem de 9 a 11 números.</p>}
      {salvar.isError && <p className="mt-1 text-sm text-perigo">{mensagemDeErro(salvar.error)}</p>}
      {consultar.isError && (
        <p className="mt-1 text-sm text-perigo">{mensagemDeErro(consultar.error)}</p>
      )}
      {consultar.isSuccess && (
        <p className="mt-1 text-sm text-verde-escuro">
          {consultar.data.aviso ??
            consultar.data.resultados
              .map((r) =>
                r.ok ? `${r.mensagem} ${r.encontradas} multa(s), ${r.novas} nova(s).` : r.mensagem,
              )
              .join(' ')}
        </p>
      )}
      {v.renavam && (
        <p className={cn('mt-1 text-sm', v.erro ? 'text-perigo' : 'text-texto-suave')}>
          {v.erro
            ? `Última consulta com erro: ${v.erro}`
            : v.consultado_em
              ? `Consultado em ${formatarDataHora(v.consultado_em)}`
              : 'Ainda não consultado.'}
        </p>
      )}
      {confirmar && (
        <ConfirmarConsulta
          veiculos={[v]}
          fechar={() => setConfirmar(false)}
          consultar={() => {
            setConfirmar(false)
            consultar.mutate(v.id)
          }}
        />
      )}
    </li>
  )
}
