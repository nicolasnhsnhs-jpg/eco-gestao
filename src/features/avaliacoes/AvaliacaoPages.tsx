import {
  ChevronDown,
  ClipboardPen,
  FileDown,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { formatarData, hojeISO, somarDias } from '@/lib/datas'
import { formatarCnpj, formatarCpf } from '@/lib/documentos'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import { usePerfil } from '../auth/useAuth'
import { useCliente } from '../clientes/api'
import { ClienteSeletor, type ClienteEscolhido } from '../clientes/ClienteSeletor'
import { useEquipeApr } from '../documentos/api'
import { Dado, ListaPessoas } from '../documentos/AprPages'
import {
  tecnicosDaAvaliacao,
  useAtualizarAvaliacao,
  useAvaliacao,
  useAvaliacoes,
  useCancelarAvaliacao,
  useEmitirAvaliacao,
  useReabrirAvaliacao,
  type Avaliacao,
} from './avaliacaoApi'
import {
  CHAVES_MODELO,
  lerRespostas,
  lerSolicitacao,
  MODELOS,
  modelosDa,
  nomeAvaliacao,
  respondidos,
  SOLICITACAO_VAZIA,
  VISITA,
  type ChaveModelo,
  type Solicitacao,
} from './avaliacaoModelos'
import { ResumoSecao } from './CamposFicha'
import { FotosAvaliacao } from './FotosAvaliacao'
import {
  marcarPedidoAtendido,
  nomeClienteDoPedido,
  usePedidoAvaliacao,
  type PedidoAvaliacao,
} from './pedidoAvaliacaoApi'
import { PedidosAvaliacaoPendentes } from './PedidosAvaliacao'

export function situacaoAvaliacao(a: Pick<Avaliacao, 'status'>) {
  if (a.status === 'cancelada') return { texto: 'Cancelada', cor: 'cinza' as const }
  if (a.status === 'concluida') return { texto: 'Concluída', cor: 'verde' as const }
  return { texto: 'Aguardando o técnico', cor: 'alerta' as const }
}

export const nomesDosModelos = (a: { modelos: string[] }) =>
  modelosDa(a)
    .map((m) => MODELOS[m].nome)
    .join(', ')

function useBaixarPdf() {
  const [gerando, setGerando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  async function baixar(a: Avaliacao) {
    setErro(null)
    setGerando(a.id)
    try {
      const { baixarPdfAvaliacao } = await import('./avaliacaoPdf')
      await baixarPdfAvaliacao(a)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setGerando(null)
    }
  }
  return { gerando, erro, baixar }
}

// -----------------------------------------------------------------------------
// Lista
// -----------------------------------------------------------------------------

/** /os/avaliacoes */
export function AvaliacoesPage() {
  const [status, setStatus] = useState<'' | 'pendente' | 'concluida' | 'cancelada'>('')
  const lista = useAvaliacoes(status ? { status } : {})
  const [busca, setBusca] = useState('')
  const pdf = useBaixarPdf()
  const termo = busca.trim().toLowerCase()
  const itens =
    lista.data?.filter(
      (a) =>
        !termo ||
        [nomeAvaliacao(a), a.cliente_nome, a.local, nomesDosModelos(a)]
          .filter(Boolean)
          .some((t) => t!.toLowerCase().includes(termo)),
    ) ?? []

  return (
    <>
      <PageHeader
        titulo="O.S de avaliação"
        descricao="Visita técnica antes da proposta. O técnico preenche as fichas no celular; daqui sai o PDF e a proposta. Não entra em certificado, faturamento nem comissão."
        acoes={
          <Link to="/os/avaliacoes/nova">
            <Button>
              <Plus className="size-5" aria-hidden /> Nova O.S de avaliação
            </Button>
          </Link>
        }
      />
      <PedidosAvaliacaoPendentes />
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          aria-label="Buscar"
          placeholder="Buscar por número, cliente ou serviço…"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-borda bg-white px-3"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <Select
          aria-label="Situação"
          className="w-auto"
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
        >
          <option value="">Todas</option>
          <option value="pendente">Aguardando o técnico</option>
          <option value="concluida">Concluídas</option>
          <option value="cancelada">Canceladas</option>
        </Select>
      </div>
      {pdf.erro && (
        <div className="mb-4">
          <Aviso tipo="erro">{pdf.erro}</Aviso>
        </div>
      )}
      {lista.isPending && <Carregando />}
      {lista.isError && <Aviso tipo="erro">{mensagemDeErro(lista.error)}</Aviso>}
      {lista.isSuccess && itens.length === 0 && (
        <p className="rounded-2xl border border-borda bg-white p-6 text-center text-texto-suave">
          {termo || status ? 'Nada encontrado.' : 'Nenhuma O.S de avaliação emitida ainda.'}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {itens.map((a) => {
          const s = situacaoAvaliacao(a)
          return (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-white p-4"
            >
              <Link to={`/os/avaliacoes/${a.id}`} className="min-w-0 hover:underline">
                <p className="font-semibold text-verde-escuro">
                  {nomeAvaliacao(a)} · {a.cliente_nome}
                  {a.local && ` · ${a.local}`}
                </p>
                <p className="text-sm text-texto-suave">
                  {formatarData(a.data)} · {nomesDosModelos(a)} ·{' '}
                  {tecnicosDaAvaliacao(a)
                    .map((p) => p.nome)
                    .join(', ')}
                </p>
              </Link>
              <div className="flex items-center gap-2">
                {a.proposta_id && <Etiqueta cor="verde">Proposta feita</Etiqueta>}
                <Etiqueta cor={s.cor}>{s.texto}</Etiqueta>
                <Button
                  variante="secundario"
                  onClick={() => void pdf.baixar(a)}
                  disabled={pdf.gerando === a.id}
                  aria-label={`Baixar o PDF da ${nomeAvaliacao(a)}`}
                >
                  <FileDown className="size-5" aria-hidden />
                  {pdf.gerando === a.id ? 'Gerando…' : 'PDF'}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

// -----------------------------------------------------------------------------
// Resumo das fichas (detalhe)
// -----------------------------------------------------------------------------

export function ResumoAvaliacao({ a }: { a: Avaliacao }) {
  const r = lerRespostas(a.respostas)
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-2">
        <h3 className="font-titulo text-lg font-bold text-verde-escuro">Visita</h3>
        <ResumoSecao secao={VISITA} valores={r._visita ?? {}} />
        {!r._visita && <p className="text-sm text-texto-suave">Ainda não preenchida.</p>}
      </Card>
      {modelosDa(a).map((m) => {
        const modelo = MODELOS[m]
        const valores = r[m] ?? {}
        return (
          <Card key={m} className="flex flex-col gap-3">
            <h3 className="font-titulo text-lg font-bold text-verde-escuro">{modelo.nome}</h3>
            {respondidos(modelo, valores) === 0 ? (
              <p className="text-sm text-texto-suave">Ainda não preenchida.</p>
            ) : (
              modelo.secoes.map((s) => <ResumoSecao key={s.titulo} secao={s} valores={valores} />)
            )}
          </Card>
        )
      })}
    </div>
  )
}

// -----------------------------------------------------------------------------
// Detalhe
// -----------------------------------------------------------------------------

/** /os/avaliacoes/:id */
export function AvaliacaoPage() {
  const { id } = useParams()
  const avaliacao = useAvaliacao(id)
  const pdf = useBaixarPdf()
  const reabrir = useReabrirAvaliacao(id ?? '')
  const [cancelando, setCancelando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  if (avaliacao.isPending) return <Carregando />
  if (avaliacao.isError) return <Aviso tipo="erro">{mensagemDeErro(avaliacao.error)}</Aviso>
  if (!avaliacao.data) return <Aviso tipo="erro">Avaliação não encontrada.</Aviso>
  const a = avaliacao.data
  const s = situacaoAvaliacao(a)
  const sol = lerSolicitacao(a.solicitacao)
  const linkProposta = `/propostas/nova?${new URLSearchParams({
    cliente: a.cliente_id,
    cliente_nome: a.cliente_nome,
    ...(a.endereco_id && { unidade: a.endereco_id }),
    ...(sol.proposta === 'contrato' && { tipo: 'contrato' }),
    avaliacao: a.id,
  }).toString()}`

  return (
    <>
      <PageHeader
        titulo={nomeAvaliacao(a)}
        descricao={`${a.cliente_nome}${a.local ? ` · ${a.local}` : ''} · ${formatarData(a.data)}`}
        acoes={
          <>
            {a.status !== 'cancelada' && (
              <Link to={`/os/avaliacoes/${a.id}/editar`}>
                <Button variante="secundario">
                  <Pencil className="size-5" aria-hidden /> Editar
                </Button>
              </Link>
            )}
            {a.status !== 'cancelada' && (
              <Link to={`/avaliacao/${a.id}`}>
                <Button variante="secundario">
                  <ClipboardPen className="size-5" aria-hidden /> Preencher fichas
                </Button>
              </Link>
            )}
            <Button
              variante="secundario"
              onClick={() => void pdf.baixar(a)}
              disabled={pdf.gerando === a.id}
            >
              <FileDown className="size-5" aria-hidden />
              {pdf.gerando === a.id ? 'Gerando…' : 'Baixar PDF'}
            </Button>
            {a.status !== 'cancelada' &&
              (a.proposta_id ? (
                <Link to={`/propostas/${a.proposta_id}`}>
                  <Button>
                    <FileText className="size-5" aria-hidden /> Ver a proposta
                  </Button>
                </Link>
              ) : (
                <Link to={linkProposta}>
                  <Button>
                    <FileText className="size-5" aria-hidden /> Fazer proposta
                  </Button>
                </Link>
              ))}
          </>
        }
      />
      <div className="flex flex-col gap-4">
        {(pdf.erro || erro) && <Aviso tipo="erro">{pdf.erro || erro}</Aviso>}
        {a.status === 'pendente' && (
          <Aviso tipo="info">
            Os técnicos veem esta avaliação no celular, na tela de início, e preenchem as fichas.
            Quando concluírem, ela fica <strong>Concluída</strong>.
          </Aviso>
        )}
        {a.status === 'cancelada' && (
          <Aviso tipo="erro">Cancelada: {a.motivo_cancelamento ?? 'sem motivo informado'}.</Aviso>
        )}
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-titulo text-lg font-bold text-verde-escuro">
              {nomesDosModelos(a)}
            </h2>
            <Etiqueta cor={s.cor}>{s.texto}</Etiqueta>
          </div>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <Dado rotulo="Cliente">{a.cliente_nome}</Dado>
            {a.cliente_documento && <Dado rotulo="CNPJ/CPF">{a.cliente_documento}</Dado>}
            {a.local && <Dado rotulo="Local">{a.local}</Dado>}
            {a.endereco_texto && <Dado rotulo="Endereço">{a.endereco_texto}</Dado>}
            {sol.ponto_referencia && (
              <Dado rotulo="Ponto de referência">{sol.ponto_referencia}</Dado>
            )}
            <Dado rotulo="Data da visita">
              {formatarData(a.data)}
              {a.hora && ` às ${a.hora.slice(0, 5)}`}
            </Dado>
            <Dado rotulo="Técnicos">
              {tecnicosDaAvaliacao(a)
                .map((p) => p.nome)
                .join(', ')}
            </Dado>
            {sol.solicitante && (
              <Dado rotulo="Solicitado por">
                {[sol.solicitante, sol.setor].filter(Boolean).join(' · ')}
              </Dado>
            )}
            {(sol.telefone || sol.email) && (
              <Dado rotulo="Contato de quem pediu">
                {[sol.telefone, sol.email].filter(Boolean).join(' · ')}
              </Dado>
            )}
            {sol.atendente && (
              <Dado rotulo="Atendimento">
                {sol.atendente}
                {sol.data_atendimento && ` em ${formatarData(sol.data_atendimento)}`}
              </Dado>
            )}
            {sol.proposta && (
              <Dado rotulo="Proposta">{sol.proposta === 'contrato' ? 'Contrato' : 'Avulso'}</Dado>
            )}
            {a.concluida_em && (
              <Dado rotulo="Concluída em">{new Date(a.concluida_em).toLocaleString('pt-BR')}</Dado>
            )}
          </dl>
          {a.observacoes && (
            <p className="text-sm whitespace-pre-line">
              <strong>Observações do escritório:</strong> {a.observacoes}
            </p>
          )}
        </Card>

        <ResumoAvaliacao a={a} />

        <Card className="flex flex-col gap-3">
          <h2 className="font-titulo text-lg font-bold text-verde-escuro">Fotos</h2>
          <FotosAvaliacao avaliacao={a} podeMexer={a.status !== 'cancelada'} />
        </Card>

        <div className="flex flex-wrap gap-2">
          {a.status === 'concluida' && (
            <Button
              variante="fantasma"
              disabled={reabrir.isPending}
              onClick={() => {
                if (!window.confirm('Reabrir para o técnico corrigir as fichas?')) return
                setErro(null)
                reabrir.mutate(undefined, { onError: (e) => setErro(mensagemDeErro(e)) })
              }}
            >
              <RotateCcw className="size-5" aria-hidden /> Reabrir para o técnico
            </Button>
          )}
          {a.status !== 'cancelada' && (
            <Button variante="fantasma" onClick={() => setCancelando(true)}>
              <XCircle className="size-5" aria-hidden /> Cancelar avaliação
            </Button>
          )}
        </div>
      </div>
      <Modal aberto={cancelando} aoFechar={() => setCancelando(false)} titulo="Cancelar avaliação">
        <Cancelar avaliacao={a} aoFechar={() => setCancelando(false)} />
      </Modal>
    </>
  )
}

function Cancelar({ avaliacao, aoFechar }: { avaliacao: Avaliacao; aoFechar: () => void }) {
  const cancelar = useCancelarAvaliacao(avaliacao.id)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        setErro(null)
        cancelar.mutate(motivo, {
          onSuccess: aoFechar,
          onError: (err) => setErro(mensagemDeErro(err)),
        })
      }}
    >
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo rotulo="Motivo" htmlFor="avaliacao-motivo" obrigatorio>
        <Input id="avaliacao-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </Campo>
      <p className="text-sm text-texto-suave">Some do celular dos técnicos.</p>
      <div className="flex justify-end gap-2">
        <Button variante="fantasma" onClick={aoFechar}>
          Voltar
        </Button>
        <Button type="submit" disabled={cancelar.isPending}>
          {cancelar.isPending ? 'Cancelando…' : 'Cancelar'}
        </Button>
      </div>
    </form>
  )
}

// -----------------------------------------------------------------------------
// Emitir / editar
// -----------------------------------------------------------------------------

/** /os/avaliacoes/nova e /os/avaliacoes/:id/editar */
export function AvaliacaoFormPage() {
  const { id } = useParams()
  const avaliacao = useAvaliacao(id)
  // Criada a partir do pedido de avaliação do vendedor: ?pedido=<id>
  const [parametros] = useSearchParams()
  const pedidoId = id ? null : parametros.get('pedido')
  const pedido = usePedidoAvaliacao(pedidoId)
  if (id && avaliacao.isPending) return <Carregando />
  if (id && avaliacao.isError) return <Aviso tipo="erro">{mensagemDeErro(avaliacao.error)}</Aviso>
  if (id && !avaliacao.data) return <Aviso tipo="erro">Avaliação não encontrada.</Aviso>
  if (pedidoId && pedido.isPending) return <Carregando />
  if (pedidoId && pedido.isError) return <Aviso tipo="erro">{mensagemDeErro(pedido.error)}</Aviso>
  if (pedidoId && pedido.data?.status !== 'pendente')
    return (
      <Aviso tipo="erro">
        Este pedido de avaliação não está mais pendente (já virou O.S ou foi cancelado).
      </Aviso>
    )
  return (
    <Formulario
      key={id ?? pedidoId ?? 'nova'}
      avaliacao={avaliacao.data ?? null}
      pedido={pedido.data ?? null}
    />
  )
}

function Formulario({
  avaliacao,
  pedido,
}: {
  avaliacao: Avaliacao | null
  pedido: PedidoAvaliacao | null
}) {
  const navigate = useNavigate()
  const [parametros] = useSearchParams()
  const perfil = usePerfil()
  const emitir = useEmitirAvaliacao()
  const atualizar = useAtualizarAvaliacao(avaliacao?.id ?? '')
  const equipe = useEquipeApr()
  const a = avaliacao

  const [cliente, setCliente] = useState<ClienteEscolhido | null>(
    a
      ? { id: a.cliente_id, nome: a.cliente_nome }
      : pedido
        ? { id: pedido.cliente_id, nome: nomeClienteDoPedido(pedido) }
        : parametros.get('cliente')
          ? { id: parametros.get('cliente')!, nome: parametros.get('cliente_nome') ?? '' }
          : null,
  )
  const dadosCliente = useCliente(cliente?.id ?? '')
  const [enderecoId, setEnderecoId] = useState(
    a?.endereco_id ?? pedido?.endereco_id ?? parametros.get('unidade') ?? '',
  )
  const [local, setLocal] = useState(a?.local ?? '')
  const [enderecoTexto, setEnderecoTexto] = useState(a?.endereco_texto ?? '')
  // Do pedido: a data sugerida pelo vendedor ou o dia seguinte.
  const [data, setData] = useState(
    a?.data ?? (pedido ? (pedido.data_sugerida ?? somarDias(hojeISO(), 1)) : hojeISO()),
  )
  const [hora, setHora] = useState(a?.hora?.slice(0, 5) ?? '')
  const [modelos, setModelos] = useState<ChaveModelo[]>(() =>
    a ? modelosDa(a) : pedido ? modelosDa(pedido) : [],
  )
  const [sol, setSol] = useState<Solicitacao>(() =>
    a
      ? lerSolicitacao(a.solicitacao)
      : pedido
        ? {
            ...SOLICITACAO_VAZIA,
            solicitante: pedido.contato_nome ?? '',
            telefone: pedido.contato_telefone ?? '',
            atendente: pedido.solicitante?.nome ?? perfil.nome,
            data_atendimento: hojeISO(new Date(pedido.criado_em)),
            proposta: (pedido.tipo_proposta as Solicitacao['proposta'] | null) ?? '',
          }
        : { ...SOLICITACAO_VAZIA, atendente: perfil.nome, data_atendimento: hojeISO() },
  )
  const [observacoes, setObservacoes] = useState(a?.observacoes ?? pedido?.descricao ?? '')
  const [tecnicos, setTecnicos] = useState<string[]>(() =>
    a ? tecnicosDaAvaliacao(a).map((x) => x.perfil_id) : [],
  )
  const [verOutros, setVerOutros] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const respondidas = a ? lerRespostas(a.respostas) : {}

  const enderecos = dadosCliente.data?.enderecos.filter((e) => e.ativo) ?? []
  const textoDoEndereco = (e: (typeof enderecos)[number]) =>
    [[e.logradouro, e.numero].filter(Boolean).join(', '), e.bairro, `${e.cidade}/${e.uf}`]
      .filter(Boolean)
      .join(' - ')

  // Unidade vinda da Nova OS (ou única): preenche local e endereço uma vez.
  const [preenchido, setPreenchido] = useState(!!a)
  if (!preenchido && enderecos.length > 0) {
    setPreenchido(true)
    const e =
      enderecos.find((x) => x.id === enderecoId) ??
      (enderecos.length === 1 ? enderecos[0] : undefined)
    if (e) {
      setEnderecoId(e.id)
      if (e.apelido) setLocal(e.apelido)
      setEnderecoTexto(textoDoEndereco(e))
    }
  }

  function escolherEndereco(id: string) {
    setEnderecoId(id)
    const e = enderecos.find((x) => x.id === id)
    if (!e) return
    if (e.apelido) setLocal(e.apelido)
    setEnderecoTexto(textoDoEndereco(e))
  }

  function escolherCliente(c: ClienteEscolhido | null) {
    setCliente(c)
    setEnderecoId('')
    setLocal('')
    setEnderecoTexto('')
    setPreenchido(false)
  }

  function alternarModelo(m: ChaveModelo) {
    if (modelos.includes(m) && respondidas[m] && Object.keys(respondidas[m]).length > 0) {
      if (!window.confirm('O técnico já preencheu esta ficha. Tirar mesmo assim?')) return
    }
    setModelos((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]))
  }

  const alternarTecnico = (id: string) =>
    setTecnicos((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    if (!cliente) return setErro('Escolha o cliente.')
    if (enderecos.length > 1 && !enderecoId && !a) return setErro('Escolha a unidade do cliente.')
    if (modelos.length === 0) return setErro('Marque o que o técnico vai avaliar.')
    if (tecnicos.length === 0) return setErro('Escolha o técnico.')
    const comuns = {
      local,
      enderecoTexto,
      data,
      hora,
      modelos: CHAVES_MODELO.filter((c) => modelos.includes(c)),
      solicitacao: sol,
      observacoes,
      tecnicos,
    }
    try {
      if (a) {
        await atualizar.mutateAsync(comuns)
        navigate(`/os/avaliacoes/${a.id}`)
      } else {
        const unidade =
          enderecos.find((x) => x.id === enderecoId) ??
          (enderecos.length === 1 ? enderecos[0] : undefined)
        const doc = unidade?.cnpj || dadosCliente.data?.cpf_cnpj
        const emitida = await emitir.mutateAsync({
          ...comuns,
          clienteId: cliente.id,
          enderecoId: unidade?.id ?? null,
          clienteNome:
            unidade?.razao_social ||
            dadosCliente.data?.nome_fantasia ||
            dadosCliente.data?.nome ||
            cliente.nome,
          clienteDocumento: doc
            ? doc.replace(/\D/g, '').length > 11
              ? formatarCnpj(doc)
              : formatarCpf(doc)
            : null,
        })
        if (pedido) {
          await marcarPedidoAtendido(pedido.id, {
            id: emitida.id,
            nome: nomeAvaliacao(emitida),
            data,
          })
        }
        navigate(`/os/avaliacoes/${emitida.id}`)
      }
    } catch (err) {
      setErro(mensagemDeErro(err))
    }
  }

  const operadores = equipe.data?.filter((x) => x.papel === 'operador') ?? []
  const outros = equipe.data?.filter((x) => x.papel !== 'operador') ?? []
  const salvando = emitir.isPending || atualizar.isPending
  const campoSol = (k: keyof Solicitacao, rotulo: string, tipo = 'text') => (
    <Campo rotulo={rotulo} htmlFor={`av-${k}`}>
      <Input
        id={`av-${k}`}
        type={tipo}
        value={sol[k]}
        onChange={(e) => setSol({ ...sol, [k]: e.target.value })}
      />
    </Campo>
  )

  return (
    <form onSubmit={(e) => void salvar(e)} className="flex flex-col gap-4">
      <PageHeader
        titulo={a ? `Editar ${nomeAvaliacao(a)}` : 'Nova O.S de avaliação'}
        descricao="O técnico recebe no celular, preenche as fichas marcadas e tira fotos. Daqui sai o PDF e a proposta."
      />
      {pedido && (
        <Aviso tipo="info">
          Feita a partir do pedido de avaliação de {pedido.solicitante?.nome ?? 'vendedor'}. Confira
          a data, escolha o técnico e emita; o pedido sai da lista de pendentes.
        </Aviso>
      )}

      <Card className="flex flex-col gap-4">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">Cliente e local</h2>
        <Campo rotulo="Cliente" htmlFor="av-cliente" obrigatorio>
          {a ? (
            <p className="font-semibold">{a.cliente_nome}</p>
          ) : (
            <ClienteSeletor id="av-cliente" valor={cliente} aoMudar={escolherCliente} />
          )}
        </Campo>
        {!a && cliente && enderecos.length > 0 && (
          <Campo rotulo="Unidade" htmlFor="av-unidade">
            <Select
              id="av-unidade"
              value={enderecoId}
              onChange={(e) => escolherEndereco(e.target.value)}
            >
              <option value="">Escolha…</option>
              {enderecos.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.apelido || `${e.logradouro}, ${e.numero ?? 's/n'}`} · {e.cidade}/{e.uf}
                </option>
              ))}
            </Select>
          </Campo>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Local" htmlFor="av-local" dica="Ex.: matriz, cozinha industrial">
            <Input id="av-local" value={local} onChange={(e) => setLocal(e.target.value)} />
          </Campo>
          {campoSol('ponto_referencia', 'Ponto de referência')}
        </div>
        <Campo rotulo="Endereço" htmlFor="av-endereco">
          <Input
            id="av-endereco"
            value={enderecoTexto}
            onChange={(e) => setEnderecoTexto(e.target.value)}
          />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Data da visita" htmlFor="av-data" obrigatorio>
            <Input
              id="av-data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              required
            />
          </Campo>
          <Campo rotulo="Horário" htmlFor="av-hora">
            <Input
              id="av-hora"
              type="time"
              value={hora}
              onChange={(e) => setHora(e.target.value)}
            />
          </Campo>
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">
          O que avaliar <span className="text-perigo">*</span>
        </h2>
        <p className="text-sm text-texto-suave">
          Marque um ou mais. O técnico preenche uma ficha para cada um.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {CHAVES_MODELO.map((m) => (
            <label
              key={m}
              className={cn(
                'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 px-3 font-semibold',
                modelos.includes(m) ? 'border-verde bg-lima-claro' : 'border-borda bg-white',
              )}
            >
              <input
                type="checkbox"
                className="size-5 accent-verde"
                checked={modelos.includes(m)}
                onChange={() => alternarModelo(m)}
              />
              {MODELOS[m].nome}
            </label>
          ))}
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">Solicitação</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {campoSol('solicitante', 'Solicitado por')}
          {campoSol('setor', 'Setor')}
          {campoSol('telefone', 'Fone/ramal')}
          {campoSol('email', 'E-mail', 'email')}
          {campoSol('atendente', 'Atendente')}
          {campoSol('data_atendimento', 'Data do atendimento', 'date')}
        </div>
        <Campo rotulo="Proposta" htmlFor="av-proposta">
          <div id="av-proposta" role="radiogroup" className="grid grid-cols-2 gap-2 sm:w-96">
            {(['avulso', 'contrato'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={sol.proposta === p}
                onClick={() => setSol({ ...sol, proposta: sol.proposta === p ? '' : p })}
                className={cn(
                  'min-h-11 rounded-xl border px-3 font-semibold',
                  sol.proposta === p
                    ? 'border-verde bg-verde text-white'
                    : 'border-borda bg-white text-texto hover:border-verde',
                )}
              >
                {p === 'avulso' ? 'Avulso' : 'Contrato'}
              </button>
            ))}
          </div>
        </Campo>
        <Campo rotulo="Observações para o técnico" htmlFor="av-obs">
          <Textarea
            id="av-obs"
            rows={3}
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
        </Campo>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">
          Técnico(s) <span className="text-perigo">*</span>
        </h2>
        {equipe.isPending && <Carregando />}
        {equipe.isError && <Aviso tipo="erro">{mensagemDeErro(equipe.error)}</Aviso>}
        <ListaPessoas
          pessoas={operadores}
          escolhidos={tecnicos}
          travados={new Set()}
          aoAlternar={alternarTecnico}
        />
        {outros.length > 0 && (
          <button
            type="button"
            className="flex items-center gap-1 self-start text-sm font-semibold text-verde"
            onClick={() => setVerOutros((v) => !v)}
          >
            <ChevronDown className={cn('size-4', verOutros && 'rotate-180')} aria-hidden />
            Supervisor ou outra pessoa da equipe
          </button>
        )}
        {(verOutros || outros.some((x) => tecnicos.includes(x.id))) && (
          <ListaPessoas
            pessoas={outros}
            escolhidos={tecnicos}
            travados={new Set()}
            aoAlternar={alternarTecnico}
          />
        )}
      </Card>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="flex justify-end gap-2">
        <Button
          variante="fantasma"
          onClick={() => navigate(a ? `/os/avaliacoes/${a.id}` : '/os/avaliacoes')}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={salvando}>
          {salvando ? 'Salvando…' : a ? 'Salvar' : 'Emitir O.S de avaliação'}
        </Button>
      </div>
    </form>
  )
}
