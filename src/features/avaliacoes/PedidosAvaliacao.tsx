import { ClipboardCheck, Pencil, Plus, UserPlus, XCircle } from 'lucide-react'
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
import { formatarData, formatarDataHora, hojeISO } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import { usePerfil } from '../auth/useAuth'
import { useCliente } from '../clientes/api'
import { ClienteSeletor, type ClienteEscolhido } from '../clientes/ClienteSeletor'

import { CHAVES_MODELO, MODELOS, modelosDa, type ChaveModelo } from './avaliacaoModelos'
import {
  nomeClienteDoPedido,
  unidadeDoPedido,
  useCancelarPedidoAvaliacao,
  usePedidoAvaliacao,
  usePedidosAvaliacao,
  useSalvarPedidoAvaliacao,
  type PedidoAvaliacao,
  type SituacaoPedido,
} from './pedidoAvaliacaoApi'

/*
 * Pedido de avaliação: o vendedor lança (Propostas > Pedidos de avaliação) e o
 * escritório, ao emitir as O.S do dia seguinte, cria a O.S de avaliação a partir
 * dele (Ordens de serviço e O.S de avaliação mostram os pendentes).
 */

const BASE = '/propostas/avaliacao'

const nomesModelos = (p: { modelos: string[] }) =>
  modelosDa(p)
    .map((m) => MODELOS[m].nome)
    .join(', ')

const SITUACAO: Record<SituacaoPedido, { nome: string; cor: 'alerta' | 'verde' | 'cinza' }> = {
  pendente: { nome: 'Aguardando O.S', cor: 'alerta' },
  atendido: { nome: 'O.S emitida', cor: 'verde' },
  cancelado: { nome: 'Cancelado', cor: 'cinza' },
}

// -----------------------------------------------------------------------------
// Lista (aba de Propostas)
// -----------------------------------------------------------------------------

export function PedidosAvaliacaoPage() {
  const [status, setStatus] = useState<'' | SituacaoPedido>('')
  const lista = usePedidosAvaliacao(status ? { status } : {})
  const perfil = usePerfil()
  const [busca, setBusca] = useState('')
  const [cancelando, setCancelando] = useState<PedidoAvaliacao | null>(null)
  const termo = busca.trim().toLowerCase()
  const itens =
    lista.data?.filter(
      (p) =>
        !termo ||
        [nomeClienteDoPedido(p), p.cliente?.nome, nomesModelos(p), p.descricao, p.solicitante?.nome]
          .filter(Boolean)
          .some((t) => t!.toLowerCase().includes(termo)),
    ) ?? []

  return (
    <>
      <PageHeader
        titulo="Pedidos de avaliação"
        descricao="Peça ao escritório uma visita técnica antes da proposta. O escritório vê o pedido quando emite as O.S do dia seguinte e cria a O.S de avaliação."
        acoes={
          <Link to={`${BASE}/novo`}>
            <Button>
              <Plus className="size-5" aria-hidden /> Novo pedido
            </Button>
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          aria-label="Buscar"
          placeholder="Buscar por cliente, serviço ou vendedor…"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-borda bg-white px-3"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <Select
          aria-label="Situação"
          className="w-auto"
          value={status}
          onChange={(e) => setStatus(e.target.value as '' | SituacaoPedido)}
        >
          <option value="">Todos</option>
          <option value="pendente">Aguardando O.S</option>
          <option value="atendido">O.S emitida</option>
          <option value="cancelado">Cancelados</option>
        </Select>
      </div>

      {lista.isPending && <Carregando />}
      {lista.isError && <Aviso tipo="erro">{mensagemDeErro(lista.error)}</Aviso>}
      {lista.isSuccess && itens.length === 0 && (
        <Card>
          <p className="text-texto-suave">Nenhum pedido de avaliação.</p>
        </Card>
      )}
      <ul className="flex flex-col gap-2">
        {itens.map((p) => {
          const meu = p.solicitado_por === perfil.id
          const situacao = SITUACAO[p.status as SituacaoPedido]
          return (
            <li key={p.id}>
              <Card className="flex flex-col gap-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {nomeClienteDoPedido(p)}
                      {unidadeDoPedido(p) && (
                        <span className="font-normal text-texto-suave">
                          {' '}
                          · {unidadeDoPedido(p)}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-texto-suave">
                      {nomesModelos(p)} · pedido por {p.solicitante?.nome ?? '—'} em{' '}
                      {formatarDataHora(p.criado_em)}
                    </p>
                  </div>
                  <Etiqueta cor={situacao.cor}>{situacao.nome}</Etiqueta>
                </div>
                <p className="text-sm whitespace-pre-line">{p.descricao}</p>
                {(p.contato_nome || p.contato_telefone || p.data_sugerida) && (
                  <p className="text-sm text-texto-suave">
                    {[
                      p.contato_nome && `Falar com ${p.contato_nome}`,
                      p.contato_telefone,
                      p.data_sugerida && `Sugestão de data: ${formatarData(p.data_sugerida)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                {p.status === 'atendido' && (
                  <p className="text-sm font-semibold text-verde-escuro">
                    {p.avaliacao_nome ?? 'O.S de avaliação'} marcada para{' '}
                    {formatarData(p.avaliacao_data)}
                  </p>
                )}
                {p.status === 'cancelado' && p.motivo_cancelamento && (
                  <p className="text-sm text-texto-suave">Motivo: {p.motivo_cancelamento}</p>
                )}
                {p.status === 'pendente' && (
                  <div className="flex flex-wrap justify-end gap-2">
                    {meu && (
                      <>
                        <Button variante="fantasma" onClick={() => setCancelando(p)}>
                          <XCircle className="size-4" aria-hidden /> Cancelar pedido
                        </Button>
                        <Link to={`${BASE}/${p.id}`}>
                          <Button variante="secundario">
                            <Pencil className="size-4" aria-hidden /> Editar
                          </Button>
                        </Link>
                      </>
                    )}
                    {perfil.papel !== 'vendedor' && <BotaoCriarOs pedido={p} />}
                  </div>
                )}
              </Card>
            </li>
          )
        })}
      </ul>
      {cancelando && <CancelarPedido pedido={cancelando} aoFechar={() => setCancelando(null)} />}
    </>
  )
}

function CancelarPedido({ pedido, aoFechar }: { pedido: PedidoAvaliacao; aoFechar: () => void }) {
  const cancelar = useCancelarPedidoAvaliacao()
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Cancelar pedido de avaliação">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          cancelar.mutate(
            { id: pedido.id, motivo },
            { onSuccess: aoFechar, onError: (err) => setErro(mensagemDeErro(err)) },
          )
        }}
      >
        <p>
          Cancelar o pedido de <strong>{nomeClienteDoPedido(pedido)}</strong>? O escritório deixa de
          ver.
        </p>
        <Campo rotulo="Motivo" htmlFor="pa-motivo">
          <Input id="pa-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </Campo>
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="fantasma" onClick={aoFechar}>
            Voltar
          </Button>
          <Button type="submit" variante="perigo" disabled={cancelar.isPending}>
            {cancelar.isPending ? 'Cancelando…' : 'Cancelar pedido'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function BotaoCriarOs({ pedido }: { pedido: { id: string } }) {
  return (
    <Link to={`/os/avaliacoes/nova?pedido=${pedido.id}`}>
      <Button>
        <ClipboardCheck className="size-4" aria-hidden /> Criar O.S de avaliação
      </Button>
    </Link>
  )
}

// -----------------------------------------------------------------------------
// Pendentes para o escritório (Ordens de serviço e O.S de avaliação)
// -----------------------------------------------------------------------------

export function PedidosAvaliacaoPendentes() {
  const lista = usePedidosAvaliacao({ status: 'pendente' })
  const pedidos = [...(lista.data ?? [])].sort((a, b) =>
    (a.data_sugerida ?? '9999').localeCompare(b.data_sugerida ?? '9999'),
  )
  if (pedidos.length === 0) return null
  return (
    <Card className="mb-4 flex flex-col gap-3 border-alerta bg-amber-50/60">
      <h2 className="font-titulo text-lg font-bold text-verde-escuro">
        Pedidos de avaliação dos vendedores ({pedidos.length})
      </h2>
      <ul className="flex flex-col divide-y divide-borda">
        {pedidos.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {nomeClienteDoPedido(p)}
                {unidadeDoPedido(p) && (
                  <span className="font-normal text-texto-suave"> · {unidadeDoPedido(p)}</span>
                )}
              </p>
              <p className="text-sm text-texto-suave">
                {nomesModelos(p)} · {p.solicitante?.nome ?? '—'}
                {p.data_sugerida && ` · sugestão ${formatarData(p.data_sugerida)}`}
              </p>
              <p className="line-clamp-2 text-sm whitespace-pre-line">{p.descricao}</p>
            </div>
            <BotaoCriarOs pedido={p} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

// -----------------------------------------------------------------------------
// Lançar / editar (vendedor)
// -----------------------------------------------------------------------------

/** /propostas/avaliacao/novo e /propostas/avaliacao/:id */
export function PedidoAvaliacaoFormPage() {
  const { id } = useParams()
  const pedido = usePedidoAvaliacao(id)
  if (id && pedido.isPending) return <Carregando />
  if (id && pedido.isError) return <Aviso tipo="erro">{mensagemDeErro(pedido.error)}</Aviso>
  if (id && !pedido.data) return <Aviso tipo="erro">Pedido não encontrado.</Aviso>
  if (pedido.data && pedido.data.status !== 'pendente')
    return (
      <Aviso tipo="info">
        Este pedido já foi atendido ou cancelado e não pode mais ser editado.
      </Aviso>
    )
  return <FormularioPedido key={id ?? 'novo'} pedido={pedido.data ?? null} />
}

function FormularioPedido({ pedido }: { pedido: PedidoAvaliacao | null }) {
  const navigate = useNavigate()
  const [parametros] = useSearchParams()
  const p = pedido
  const salvar = useSalvarPedidoAvaliacao(p?.id)

  // Voltando do cadastro de cliente novo: ?cliente=<id>
  const clienteDaUrl = parametros.get('cliente')
  const [cliente, setCliente] = useState<ClienteEscolhido | null>(
    p
      ? { id: p.cliente_id, nome: nomeClienteDoPedido(p) }
      : clienteDaUrl
        ? { id: clienteDaUrl, nome: '' }
        : null,
  )
  const dadosCliente = useCliente(cliente?.id ?? '')
  const nomeCliente =
    cliente?.nome || dadosCliente.data?.nome_fantasia || dadosCliente.data?.nome || '…'
  const enderecos = dadosCliente.data?.enderecos.filter((e) => e.ativo) ?? []
  const [enderecoId, setEnderecoId] = useState(p?.endereco_id ?? '')
  const [modelos, setModelos] = useState<ChaveModelo[]>(() => (p ? modelosDa(p) : []))
  const [descricao, setDescricao] = useState(p?.descricao ?? '')
  const [contatoNome, setContatoNome] = useState(p?.contato_nome ?? '')
  const [contatoTelefone, setContatoTelefone] = useState(p?.contato_telefone ?? '')
  const [dataSugerida, setDataSugerida] = useState(p?.data_sugerida ?? '')
  const [tipoProposta, setTipoProposta] = useState<'' | 'avulso' | 'contrato'>(
    (p?.tipo_proposta as 'avulso' | 'contrato' | null) ?? '',
  )
  const [erro, setErro] = useState<string | null>(null)

  const alternarModelo = (m: ChaveModelo) =>
    setModelos((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]))

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    if (!cliente) return setErro('Escolha o cliente (ou cadastre, se ainda não for cliente).')
    if (enderecos.length > 1 && !enderecoId) return setErro('Escolha a unidade do cliente.')
    if (modelos.length === 0) return setErro('Marque o serviço a ser avaliado.')
    if (!descricao.trim()) return setErro('Descreva o que precisa ser avaliado.')
    try {
      await salvar.mutateAsync({
        clienteId: cliente.id,
        enderecoId: enderecoId || (enderecos.length === 1 ? enderecos[0].id : null),
        modelos: CHAVES_MODELO.filter((c) => modelos.includes(c)),
        descricao,
        contatoNome,
        contatoTelefone,
        dataSugerida,
        tipoProposta,
      })
      navigate(BASE)
    } catch (err) {
      setErro(mensagemDeErro(err))
    }
  }

  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <PageHeader
        titulo={p ? 'Editar pedido de avaliação' : 'Novo pedido de avaliação'}
        descricao="O escritório recebe o pedido e cria a O.S de avaliação para o técnico ir ao cliente."
      />

      <Card className="flex flex-col gap-4">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">Cliente</h2>
        <Campo rotulo="Cliente" htmlFor="pa-cliente" obrigatorio>
          {p ? (
            <p className="font-semibold">{nomeCliente}</p>
          ) : (
            <ClienteSeletor
              id="pa-cliente"
              valor={cliente ? { ...cliente, nome: nomeCliente } : null}
              aoMudar={(c) => {
                setCliente(c)
                setEnderecoId('')
              }}
            />
          )}
        </Campo>
        {!p && !cliente && (
          <Link
            to={`/clientes/novo?voltar=${encodeURIComponent(`${BASE}/novo`)}`}
            className="inline-flex items-center gap-2 self-start text-sm font-semibold text-verde"
          >
            <UserPlus className="size-4" aria-hidden /> Ainda não é cliente? Cadastrar cliente
          </Link>
        )}
        {cliente && enderecos.length > 1 && (
          <Campo rotulo="Unidade" htmlFor="pa-unidade" obrigatorio>
            <Select
              id="pa-unidade"
              value={enderecoId}
              onChange={(e) => setEnderecoId(e.target.value)}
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
          <Campo rotulo="Falar com" htmlFor="pa-contato" dica="Quem vai receber o técnico">
            <Input
              id="pa-contato"
              value={contatoNome}
              onChange={(e) => setContatoNome(e.target.value)}
            />
          </Campo>
          <Campo rotulo="Telefone" htmlFor="pa-telefone">
            <Input
              id="pa-telefone"
              type="tel"
              value={contatoTelefone}
              onChange={(e) => setContatoTelefone(e.target.value)}
            />
          </Campo>
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">
          Serviço a ser avaliado <span className="text-perigo">*</span>
        </h2>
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
        <Campo
          rotulo="Peculiaridades e o que precisa ser avaliado"
          htmlFor="pa-descricao"
          obrigatorio
          dica="Ex.: reservatório de difícil acesso, precisa de escada; ver se cabe limpeza dos 3 tanques."
        >
          <Textarea
            id="pa-descricao"
            rows={5}
            maxLength={4000}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Data sugerida para a visita" htmlFor="pa-data">
            <Input
              id="pa-data"
              type="date"
              min={hojeISO()}
              value={dataSugerida}
              onChange={(e) => setDataSugerida(e.target.value)}
            />
          </Campo>
          <Campo rotulo="Proposta" htmlFor="pa-proposta">
            <div id="pa-proposta" role="radiogroup" className="grid grid-cols-2 gap-2">
              {(['avulso', 'contrato'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={tipoProposta === t}
                  onClick={() => setTipoProposta(tipoProposta === t ? '' : t)}
                  className={cn(
                    'min-h-11 rounded-xl border px-3 font-semibold',
                    tipoProposta === t
                      ? 'border-verde bg-verde text-white'
                      : 'border-borda bg-white text-texto hover:border-verde',
                  )}
                >
                  {t === 'avulso' ? 'Avulso' : 'Contrato'}
                </button>
              ))}
            </div>
          </Campo>
        </div>
      </Card>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="flex justify-end gap-2">
        <Button variante="fantasma" onClick={() => navigate(BASE)}>
          Cancelar
        </Button>
        <Button type="submit" disabled={salvar.isPending}>
          {salvar.isPending ? 'Salvando…' : p ? 'Salvar' : 'Enviar pedido'}
        </Button>
      </div>
    </form>
  )
}
