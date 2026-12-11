import {
  ArrowDownToLine,
  ClipboardCheck,
  Image as IconeFoto,
  MapPin,
  Power,
  TriangleAlert,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { formatarData, formatarDataHora, hojeISO, somarDias } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import {
  useCancelarPedido,
  useConferencia,
  useContagem,
  useDefinirEstoqueAtivo,
  useDefinirRegras,
  useEntrada,
  useEstoqueAtivo,
  useMovimentos,
  usePassarPedido,
  usePedidos,
  usePessoas,
  useRegras,
  useSaldos,
  useSalvarProdutoEstoque,
  useUrlFoto,
  type PedidoComItens,
  type Saldo,
} from './api'
import {
  foraDaMargem,
  formatarQtd,
  lerQtd,
  NOME_UNIDADE,
  nomeProduto,
  precisaComprar,
  STATUS_PEDIDO,
  type UnidadeEstoque,
} from './regras'

type Aba = 'estoque' | 'pedidos' | 'conferencia' | 'contagem' | 'historico' | 'regras'

const ABAS: { aba: Aba; rotulo: string }[] = [
  { aba: 'estoque', rotulo: 'Estoque' },
  { aba: 'pedidos', rotulo: 'Pedidos' },
  { aba: 'conferencia', rotulo: 'Conferência' },
  { aba: 'contagem', rotulo: 'Contagem' },
  { aba: 'historico', rotulo: 'Histórico' },
  { aba: 'regras', rotulo: 'Regras' },
]

/** Sala de produtos: só o Administrador. */
export function EstoquePage() {
  const [aba, setAba] = useState<Aba>('estoque')
  return (
    <>
      <PageHeader
        titulo="Sala de produtos"
        descricao="Estoque, pedidos dos técnicos, retirada, devolução e conferência com as O.S."
        acoes={
          <Link to="/material">
            <Button variante="secundario">Pedido de material</Button>
          </Link>
        }
      />
      <AtivarEstoque />
      <nav className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-borda bg-white p-1">
        {ABAS.map((a) => (
          <button
            key={a.aba}
            type="button"
            onClick={() => setAba(a.aba)}
            className={cn(
              'flex min-h-10 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold whitespace-nowrap',
              aba === a.aba ? 'bg-verde text-white' : 'text-texto-suave hover:bg-lima-claro',
            )}
          >
            {a.rotulo}
          </button>
        ))}
      </nav>
      {aba === 'estoque' && <EstoqueAba />}
      {aba === 'pedidos' && <PedidosAba />}
      {aba === 'conferencia' && <ConferenciaAba />}
      {aba === 'contagem' && <ContagemAba />}
      {aba === 'historico' && <HistoricoAba />}
      {aba === 'regras' && <RegrasAba />}
    </>
  )
}

// ---------------------------------------------------------------------------
// Ativar / desativar
// ---------------------------------------------------------------------------
function AtivarEstoque() {
  const ativo = useEstoqueAtivo()
  const definir = useDefinirEstoqueAtivo()
  const [confirmar, setConfirmar] = useState(false)

  if (ativo.isPending) return null
  if (ativo.isError) return <Aviso tipo="erro">{mensagemDeErro(ativo.error)}</Aviso>
  const valendo = ativo.data

  return (
    <Card
      className={cn(
        'mb-6 flex flex-wrap items-center gap-3',
        valendo ? 'border-verde bg-lima-claro' : 'border-yellow-500 bg-yellow-50',
      )}
    >
      <Power
        className={cn('size-6 shrink-0', valendo ? 'text-verde-escuro' : 'text-yellow-700')}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {valendo
            ? 'Sala de produtos ativada: os técnicos já pedem pelo app'
            : 'Sala de produtos desativada: só você vê'}
        </p>
        <p className="text-sm text-texto-suave">
          {valendo
            ? 'Os técnicos veem "Pedido de material" no menu, pedem, retiram com foto e devolvem o que sobrou.'
            : 'Os técnicos não veem nada. Dá para acertar os produtos, lançar o estoque inicial e testar um pedido seu antes de ativar.'}
        </p>
        {definir.isError && <Aviso tipo="erro">{mensagemDeErro(definir.error)}</Aviso>}
      </div>
      <Button
        variante={valendo ? 'secundario' : 'primario'}
        disabled={definir.isPending}
        onClick={() => setConfirmar(true)}
      >
        {valendo ? 'Desativar' : 'Ativar sala de produtos'}
      </Button>
      <Modal
        aberto={confirmar}
        titulo={valendo ? 'Desativar a sala de produtos?' : 'Ativar a sala de produtos?'}
        aoFechar={() => setConfirmar(false)}
      >
        <p className="mb-4">
          {valendo
            ? 'O "Pedido de material" some para os técnicos e eles não conseguem mais pedir, retirar nem devolver. O estoque e os pedidos já feitos ficam guardados.'
            : 'A partir de agora os técnicos veem "Pedido de material" no menu e passam a pedir, retirar e devolver pelo app. Confira antes se o estoque inicial já foi lançado.'}
        </p>
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={() => setConfirmar(false)}>
            Cancelar
          </Button>
          <Button
            disabled={definir.isPending}
            onClick={() => definir.mutate(!valendo, { onSuccess: () => setConfirmar(false) })}
          >
            {valendo ? 'Desativar' : 'Ativar'}
          </Button>
        </div>
      </Modal>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Estoque: saldos, unidade, mínimo, entrada
// ---------------------------------------------------------------------------
function EstoqueAba() {
  const saldos = useSaldos()
  const [busca, setBusca] = useState('')
  const [mostrarFora, setMostrarFora] = useState(false)
  const [editar, setEditar] = useState<Saldo | null>(null)
  const [entrada, setEntrada] = useState<Saldo | 'nova' | null>(null)

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return (saldos.data ?? []).filter(
      (s) =>
        (mostrarFora || (s.ativo && s.controla)) &&
        (!termo || nomeProduto(s).toLowerCase().includes(termo)),
    )
  }, [saldos.data, busca, mostrarFora])

  if (saldos.isPending) return <Carregando />
  if (saldos.isError) return <Aviso tipo="erro">{mensagemDeErro(saldos.error)}</Aviso>

  const comprar = (saldos.data ?? []).filter(
    (s) => s.ativo && s.controla && precisaComprar(s.disponivel, s.minimo),
  )
  const vazio = (saldos.data ?? []).every((s) => s.na_sala === 0)

  return (
    <div className="flex flex-col gap-4">
      {vazio && (
        <Aviso>
          O estoque ainda está vazio. Os produtos são os mesmos dos certificados. Confira a unidade
          de cada um (mL, g ou un) e depois lance o que tem na sala em <strong>Contagem</strong> ou
          em <strong>Entrada</strong>.
        </Aviso>
      )}
      {comprar.length > 0 && (
        <Card className="border-yellow-500 bg-yellow-50">
          <p className="mb-1 flex items-center gap-2 font-semibold">
            <TriangleAlert className="size-5 text-yellow-700" aria-hidden /> Comprar
          </p>
          <p className="text-sm">
            {comprar
              .map((s) => `${nomeProduto(s)}: ${formatarQtd(s.disponivel, s.unidade)}`)
              .join(' · ')}
          </p>
        </Card>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="Buscar produto" htmlFor="busca-produto" className="min-w-52 flex-1">
          <Input id="busca-produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </Campo>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={mostrarFora}
            onChange={(e) => setMostrarFora(e.target.checked)}
          />
          Mostrar os que não entram na sala
        </label>
        <Button onClick={() => setEntrada('nova')}>
          <ArrowDownToLine className="size-4" aria-hidden /> Entrada de compra
        </Button>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-fundo-suave text-left text-texto-suave">
            <tr>
              <th className="px-4 py-2">Produto</th>
              <th className="px-3 py-2">Unid.</th>
              <th className="px-3 py-2 text-right">Na sala</th>
              <th className="px-3 py-2 text-right">Reservado</th>
              <th className="px-3 py-2 text-right">Disponível</th>
              <th className="px-3 py-2 text-right">Mínimo</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {lista.map((s) => (
              <tr key={s.produto_id} className="border-t border-borda">
                <td className="px-4 py-2">
                  <span className={cn(!(s.ativo && s.controla) && 'text-texto-suave')}>
                    {nomeProduto(s)}
                  </span>{' '}
                  {!s.ativo && <Etiqueta>Inativo</Etiqueta>}
                  {s.ativo && !s.controla && <Etiqueta>Fora da sala</Etiqueta>}
                </td>
                <td className="px-3 py-2">{NOME_UNIDADE[s.unidade as UnidadeEstoque]}</td>
                <td className="px-3 py-2 text-right">{formatarQtd(s.na_sala, s.unidade)}</td>
                <td className="px-3 py-2 text-right">
                  {s.reservado ? formatarQtd(s.reservado, s.unidade) : '—'}
                </td>
                <td
                  className={cn(
                    'px-3 py-2 text-right font-semibold',
                    precisaComprar(s.disponivel, s.minimo) && 'text-perigo',
                  )}
                >
                  {formatarQtd(s.disponivel, s.unidade)}
                </td>
                <td className="px-3 py-2 text-right">
                  {s.minimo != null ? formatarQtd(s.minimo, s.unidade) : '—'}
                </td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    <Button variante="fantasma" className="min-h-9" onClick={() => setEditar(s)}>
                      Ajustar
                    </Button>
                    <Button variante="fantasma" className="min-h-9" onClick={() => setEntrada(s)}>
                      Entrada
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {!lista.length && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-texto-suave">
                  Nenhum produto.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <p className="text-sm text-texto-suave">
        Novos produtos são cadastrados em Certificados &gt; Produtos e aparecem aqui sozinhos.
      </p>

      {editar && <AjustarProduto saldo={editar} aoFechar={() => setEditar(null)} />}
      {entrada && (
        <EntradaModal
          inicial={entrada === 'nova' ? null : entrada}
          produtos={(saldos.data ?? []).filter((s) => s.ativo)}
          aoFechar={() => setEntrada(null)}
        />
      )}
    </div>
  )
}

function AjustarProduto({ saldo, aoFechar }: { saldo: Saldo; aoFechar: () => void }) {
  const salvar = useSalvarProdutoEstoque()
  const [unidade, setUnidade] = useState(saldo.unidade)
  const [minimo, setMinimo] = useState(saldo.minimo != null ? String(saldo.minimo) : '')
  const [controla, setControla] = useState(saldo.controla)
  const temMovimento = saldo.na_sala !== 0 || saldo.reservado !== 0

  return (
    <Modal aberto titulo={nomeProduto(saldo)} aoFechar={aoFechar}>
      <div className="flex flex-col gap-4">
        <Campo
          rotulo="Unidade de controle"
          htmlFor="aj-unidade"
          dica={
            temMovimento && unidade !== saldo.unidade
              ? 'Atenção: o estoque já lançado não é convertido. Faça uma contagem depois de trocar.'
              : 'Líquido em mL (galão de 5 L = 5.000 mL), pó e isca em g, o resto por unidade.'
          }
        >
          <Select id="aj-unidade" value={unidade} onChange={(e) => setUnidade(e.target.value)}>
            <option value="ml">mL (mililitro)</option>
            <option value="g">g (grama)</option>
            <option value="un">un (unidade)</option>
          </Select>
        </Campo>
        <Campo
          rotulo={`Estoque mínimo (${NOME_UNIDADE[unidade as UnidadeEstoque]})`}
          htmlFor="aj-minimo"
          dica='Abaixo disso aparece "Comprar". Vazio = sem aviso.'
        >
          <Input
            id="aj-minimo"
            inputMode="decimal"
            value={minimo}
            onChange={(e) => setMinimo(e.target.value)}
          />
        </Campo>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={controla}
            onChange={(e) => setControla(e.target.checked)}
          />
          Entra na sala de produtos (o técnico pode pedir)
        </label>
        {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            disabled={salvar.isPending || (minimo.trim() !== '' && lerQtd(minimo) == null)}
            onClick={() =>
              salvar.mutate(
                {
                  id: saldo.produto_id,
                  estoque_unidade: unidade,
                  estoque_minimo: minimo.trim() ? lerQtd(minimo) : null,
                  estoque_controla: controla,
                },
                { onSuccess: aoFechar },
              )
            }
          >
            Salvar
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function EntradaModal({
  inicial,
  produtos,
  aoFechar,
}: {
  inicial: Saldo | null
  produtos: Saldo[]
  aoFechar: () => void
}) {
  const entrada = useEntrada()
  const [produtoId, setProdutoId] = useState(inicial?.produto_id ?? '')
  const [quantidade, setQuantidade] = useState('')
  const [lote, setLote] = useState('')
  const [validade, setValidade] = useState('')
  const [observacao, setObservacao] = useState('')
  const produto = produtos.find((p) => p.produto_id === produtoId)
  const qtd = lerQtd(quantidade)

  return (
    <Modal aberto titulo="Entrada de compra" aoFechar={aoFechar}>
      <div className="flex flex-col gap-4">
        <Campo rotulo="Produto" htmlFor="en-produto" obrigatorio>
          <Select id="en-produto" value={produtoId} onChange={(e) => setProdutoId(e.target.value)}>
            <option value="">Escolha…</option>
            {produtos.map((p) => (
              <option key={p.produto_id} value={p.produto_id}>
                {nomeProduto(p)}
              </option>
            ))}
          </Select>
        </Campo>
        <Campo
          rotulo={`Quantidade${produto ? ` (${NOME_UNIDADE[produto.unidade as UnidadeEstoque]})` : ''}`}
          htmlFor="en-qtd"
          obrigatorio
          dica={produto?.unidade === 'ml' ? 'Ex.: 2 galões de 5 L = 10000' : undefined}
        >
          <Input
            id="en-qtd"
            inputMode="decimal"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
          />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Lote" htmlFor="en-lote">
            <Input id="en-lote" value={lote} onChange={(e) => setLote(e.target.value)} />
          </Campo>
          <Campo rotulo="Validade" htmlFor="en-validade">
            <Input
              id="en-validade"
              type="date"
              value={validade}
              onChange={(e) => setValidade(e.target.value)}
            />
          </Campo>
        </div>
        <Campo rotulo="Observação" htmlFor="en-obs">
          <Textarea
            id="en-obs"
            rows={2}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
          />
        </Campo>
        {entrada.isError && <Aviso tipo="erro">{mensagemDeErro(entrada.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            disabled={!produtoId || !qtd || entrada.isPending}
            onClick={() =>
              entrada.mutate(
                { produto: produtoId, quantidade: qtd!, lote, validade, observacao },
                { onSuccess: aoFechar },
              )
            }
          >
            Lançar entrada
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------
function PedidosAba() {
  const hoje = hojeISO()
  const [inicio, setInicio] = useState(somarDias(hoje, -7))
  const [fim, setFim] = useState(somarDias(hoje, 1))
  const pedidos = usePedidos(inicio, fim)
  const saldos = useSaldos()
  const pessoas = usePessoas()

  const nomes = new Map((pessoas.data ?? []).map((p) => [p.id, p.nome]))
  const produtos = new Map((saldos.data ?? []).map((s) => [s.produto_id, s]))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <Campo rotulo="De" htmlFor="ped-inicio">
          <Input
            id="ped-inicio"
            type="date"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Até" htmlFor="ped-fim">
          <Input id="ped-fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
        </Campo>
      </div>
      {pedidos.isPending ? (
        <Carregando />
      ) : pedidos.isError ? (
        <Aviso tipo="erro">{mensagemDeErro(pedidos.error)}</Aviso>
      ) : !pedidos.data.length ? (
        <Card className="py-10 text-center text-texto-suave">Nenhum pedido no período.</Card>
      ) : (
        pedidos.data.map((p) => (
          <PedidoCard
            key={p.id}
            pedido={p}
            tecnico={nomes.get(p.tecnico_id) ?? '—'}
            produtos={produtos}
            pessoas={(pessoas.data ?? []).filter((x) => x.ativo)}
          />
        ))
      )}
    </div>
  )
}

function PedidoCard({
  pedido,
  tecnico,
  produtos,
  pessoas,
}: {
  pedido: PedidoComItens
  tecnico: string
  produtos: Map<string, Saldo>
  pessoas: { id: string; nome: string }[]
}) {
  const cancelar = useCancelarPedido()
  const passar = usePassarPedido()
  const [passarPara, setPassarPara] = useState('')
  const [foto, setFoto] = useState<string | null>(null)
  const faltou = pedido.status === 'pedido' && pedido.itens.some((i) => i.reservado < i.pedido)

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{tecnico}</p>
        <span className="text-texto-suave">· para {formatarData(pedido.data)}</span>
        <Etiqueta
          cor={
            pedido.status === 'devolvido'
              ? 'verde'
              : pedido.status === 'cancelado'
                ? 'cinza'
                : 'alerta'
          }
        >
          {STATUS_PEDIDO[pedido.status]}
        </Etiqueta>
        {pedido.fora_do_prazo && <Etiqueta cor="amarelo">Fora do prazo</Etiqueta>}
        {faltou && <Etiqueta cor="perigo">Faltou produto</Etiqueta>}
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-texto-suave">
          <tr>
            <th className="py-1">Produto</th>
            <th className="py-1 text-right">Pedido</th>
            <th className="py-1 text-right">Retirado</th>
            <th className="py-1 text-right">Devolvido</th>
          </tr>
        </thead>
        <tbody>
          {pedido.itens.map((i) => {
            const p = produtos.get(i.produto_id)
            const u = p?.unidade ?? 'un'
            return (
              <tr key={i.id} className="border-t border-borda">
                <td className="py-1">{p ? nomeProduto(p) : '—'}</td>
                <td className="py-1 text-right">
                  {formatarQtd(i.pedido, u)}
                  {pedido.status === 'pedido' && i.reservado < i.pedido && (
                    <span className="block text-xs text-perigo">
                      faltou {formatarQtd(i.pedido - i.reservado, u)}
                    </span>
                  )}
                </td>
                <td className="py-1 text-right">{formatarQtd(i.retirado, u)}</td>
                <td className="py-1 text-right">{formatarQtd(i.devolvido, u)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {pedido.observacao && <p className="text-sm">Obs.: {pedido.observacao}</p>}
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-texto-suave">
        <span>Pedido em {formatarDataHora(pedido.criado_em)}</span>
        {pedido.retirado_em && (
          <span className="flex items-center gap-1">
            Retirado em {formatarDataHora(pedido.retirado_em)}
            <Local lat={pedido.retirada_lat} lng={pedido.retirada_lng} />
          </span>
        )}
        {pedido.devolvido_em && (
          <span className="flex items-center gap-1">
            Devolvido em {formatarDataHora(pedido.devolvido_em)}
            <Local lat={pedido.devolucao_lat} lng={pedido.devolucao_lng} />
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {pedido.retirada_foto && (
          <Button variante="secundario" onClick={() => setFoto(pedido.retirada_foto)}>
            <IconeFoto className="size-4" aria-hidden /> Foto da retirada
          </Button>
        )}
        {pedido.devolucao_foto && (
          <Button variante="secundario" onClick={() => setFoto(pedido.devolucao_foto)}>
            <IconeFoto className="size-4" aria-hidden /> Foto da devolução
          </Button>
        )}
        {pedido.status === 'pedido' && (
          <>
            <Select
              aria-label="Passar o pedido para"
              className="w-auto"
              value={passarPara}
              onChange={(e) => setPassarPara(e.target.value)}
            >
              <option value="">Passar para…</option>
              {pessoas
                .filter((x) => x.id !== pedido.tecnico_id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nome}
                  </option>
                ))}
            </Select>
            {passarPara && (
              <Button
                variante="secundario"
                disabled={passar.isPending}
                onClick={() =>
                  passar.mutate(
                    { pedido: pedido.id, tecnico: passarPara },
                    { onSuccess: () => setPassarPara('') },
                  )
                }
              >
                Passar
              </Button>
            )}
            <Button
              variante="fantasma"
              className="text-perigo"
              disabled={cancelar.isPending}
              onClick={() => cancelar.mutate(pedido.id)}
            >
              Cancelar pedido
            </Button>
          </>
        )}
      </div>
      {(cancelar.isError || passar.isError) && (
        <Aviso tipo="erro">{mensagemDeErro(cancelar.error ?? passar.error)}</Aviso>
      )}
      {foto && <FotoModal caminho={foto} aoFechar={() => setFoto(null)} />}
    </Card>
  )
}

function Local({ lat, lng }: { lat: number | null; lng: number | null }) {
  if (lat == null || lng == null) return <span>(sem localização)</span>
  return (
    <a
      href={`https://www.google.com/maps?q=${lat},${lng}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center text-verde-escuro underline"
    >
      <MapPin className="size-3.5" aria-hidden /> mapa
    </a>
  )
}

function FotoModal({ caminho, aoFechar }: { caminho: string; aoFechar: () => void }) {
  const url = useUrlFoto(caminho)
  return (
    <Modal aberto titulo="Foto" aoFechar={aoFechar}>
      {url.isPending ? (
        <Carregando />
      ) : url.isError ? (
        <Aviso tipo="erro">{mensagemDeErro(url.error)}</Aviso>
      ) : (
        <img src={url.data} alt="Foto do material" className="w-full rounded-xl" />
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Conferência: gasto x lançado nas O.S
// ---------------------------------------------------------------------------
function ConferenciaAba() {
  const hoje = hojeISO()
  const [inicio, setInicio] = useState(somarDias(hoje, -7))
  const [fim, setFim] = useState(hoje)
  const [soAlertas, setSoAlertas] = useState(false)
  const conferencia = useConferencia(inicio, fim)
  const regras = useRegras()
  const margem = regras.data?.margem ?? 10

  const linhas = (conferencia.data ?? []).filter(
    (l) => !soAlertas || foraDaMargem(l.gasto, l.lancado, margem),
  )

  return (
    <div className="flex flex-col gap-4">
      <Aviso>
        Gasto = retirado − devolvido. Comparado com o produto puro lançado nas O.S do técnico no
        mesmo dia. Alerta quando a diferença passa de {margem}%. O.S com mais de um técnico divide o
        lançado igualmente entre eles.
      </Aviso>
      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="De" htmlFor="conf-inicio">
          <Input
            id="conf-inicio"
            type="date"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Até" htmlFor="conf-fim">
          <Input id="conf-fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
        </Campo>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={soAlertas}
            onChange={(e) => setSoAlertas(e.target.checked)}
          />
          Só os alertas
        </label>
      </div>
      {conferencia.isPending ? (
        <Carregando />
      ) : conferencia.isError ? (
        <Aviso tipo="erro">{mensagemDeErro(conferencia.error)}</Aviso>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-fundo-suave text-left text-texto-suave">
              <tr>
                <th className="px-4 py-2">Dia</th>
                <th className="px-3 py-2">Técnico</th>
                <th className="px-3 py-2">Produto</th>
                <th className="px-3 py-2 text-right">Retirou</th>
                <th className="px-3 py-2 text-right">Devolveu</th>
                <th className="px-3 py-2 text-right">Gastou</th>
                <th className="px-3 py-2 text-right">Nas O.S</th>
                <th className="px-3 py-2 text-right">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const alerta = foraDaMargem(l.gasto, l.lancado, margem)
                return (
                  <tr
                    key={`${l.pedido_id}-${l.produto_id}`}
                    className={cn('border-t border-borda', alerta && 'bg-red-50')}
                  >
                    <td className="px-4 py-2">{formatarData(l.data)}</td>
                    <td className="px-3 py-2">{l.tecnico}</td>
                    <td className="px-3 py-2">
                      {l.produto}
                      {l.os_compartilhada && (
                        <span className="block text-xs text-texto-suave">
                          O.S com mais de um técnico
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">{formatarQtd(l.retirado, l.unidade)}</td>
                    <td className="px-3 py-2 text-right">
                      {l.status === 'devolvido' ? (
                        formatarQtd(l.devolvido, l.unidade)
                      ) : (
                        <Etiqueta cor="amarelo">Sem devolução</Etiqueta>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">{formatarQtd(l.gasto, l.unidade)}</td>
                    <td className="px-3 py-2 text-right">{formatarQtd(l.lancado, l.unidade)}</td>
                    <td
                      className={cn('px-3 py-2 text-right font-semibold', alerta && 'text-perigo')}
                    >
                      {l.diferenca == null
                        ? '—'
                        : `${l.diferenca > 0 ? '+' : ''}${formatarQtd(l.diferenca, l.unidade)}`}
                      {l.diferenca_pct != null && (
                        <span className="block text-xs font-normal">
                          {l.diferenca_pct > 0 ? '+' : ''}
                          {l.diferenca_pct.toLocaleString('pt-BR')}%
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
              {!linhas.length && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-texto-suave">
                    Nada para conferir no período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-sm text-texto-suave">
        Diferença positiva: gastou mais do que lançou nas O.S. Negativa: lançou mais do que gastou.
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Contagem da sala
// ---------------------------------------------------------------------------
function ContagemAba() {
  const saldos = useSaldos()
  const contagem = useContagem()
  const [valores, setValores] = useState<Record<string, string>>({})
  const [observacao, setObservacao] = useState('')
  const [feito, setFeito] = useState<number | null>(null)

  if (saldos.isPending) return <Carregando />
  if (saldos.isError) return <Aviso tipo="erro">{mensagemDeErro(saldos.error)}</Aviso>

  const produtos = saldos.data.filter((s) => s.ativo && s.controla)
  const itens = produtos
    .map((s) => ({ produto_id: s.produto_id, contado: lerQtd(valores[s.produto_id] ?? '') }))
    .filter((i): i is { produto_id: string; contado: number } => i.contado != null)

  return (
    <div className="flex flex-col gap-4">
      <Aviso>
        Conte o que está na sala e digite só os produtos contados. O sistema guarda a diferença para
        o que deveria ter e passa a usar o número contado. A primeira contagem abre o estoque.
      </Aviso>
      {feito != null && (
        <Aviso tipo="sucesso">Contagem lançada: {feito} produto(s) acertado(s).</Aviso>
      )}
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-fundo-suave text-left text-texto-suave">
            <tr>
              <th className="px-4 py-2">Produto</th>
              <th className="px-3 py-2 text-right">No sistema</th>
              <th className="px-3 py-2">Contado</th>
              <th className="px-3 py-2 text-right">Diferença</th>
            </tr>
          </thead>
          <tbody>
            {produtos.map((s) => {
              const contado = lerQtd(valores[s.produto_id] ?? '')
              const dif = contado == null ? null : contado - s.na_sala
              return (
                <tr key={s.produto_id} className="border-t border-borda">
                  <td className="px-4 py-2">{nomeProduto(s)}</td>
                  <td className="px-3 py-2 text-right">{formatarQtd(s.na_sala, s.unidade)}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label={`Contado de ${nomeProduto(s)}`}
                        inputMode="decimal"
                        className="min-h-9 w-28"
                        value={valores[s.produto_id] ?? ''}
                        onChange={(e) =>
                          setValores((v) => ({ ...v, [s.produto_id]: e.target.value }))
                        }
                      />
                      <span className="text-texto-suave">
                        {NOME_UNIDADE[s.unidade as UnidadeEstoque]}
                      </span>
                    </div>
                  </td>
                  <td
                    className={cn(
                      'px-3 py-2 text-right',
                      dif != null && dif < 0 && s.na_sala !== 0 && 'text-perigo',
                    )}
                  >
                    {dif == null ? '' : `${dif > 0 ? '+' : ''}${formatarQtd(dif, s.unidade)}`}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
      <Campo rotulo="Observação" htmlFor="cont-obs">
        <Input
          id="cont-obs"
          value={observacao}
          placeholder="Ex.: contagem inicial, contagem de dezembro"
          onChange={(e) => setObservacao(e.target.value)}
        />
      </Campo>
      {contagem.isError && <Aviso tipo="erro">{mensagemDeErro(contagem.error)}</Aviso>}
      <div>
        <Button
          disabled={!itens.length || contagem.isPending}
          onClick={() =>
            contagem.mutate(
              { itens, observacao },
              {
                onSuccess: (n) => {
                  setFeito(n)
                  setValores({})
                  setObservacao('')
                },
              },
            )
          }
        >
          <ClipboardCheck className="size-4" aria-hidden /> Lançar contagem ({itens.length})
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Histórico de movimentos
// ---------------------------------------------------------------------------
const TIPO_MOVIMENTO: Record<string, string> = {
  entrada: 'Entrada',
  retirada: 'Retirada',
  devolucao: 'Devolução',
  contagem: 'Contagem',
}

function HistoricoAba() {
  const [produtoId, setProdutoId] = useState('')
  const [tipo, setTipo] = useState('')
  const movimentos = useMovimentos(produtoId || null, tipo || null)
  const saldos = useSaldos()
  const pessoas = usePessoas()
  const produtos = new Map((saldos.data ?? []).map((s) => [s.produto_id, s]))
  const nomes = new Map((pessoas.data ?? []).map((p) => [p.id, p.nome]))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <Campo rotulo="Produto" htmlFor="hist-produto" className="min-w-60">
          <Select
            id="hist-produto"
            value={produtoId}
            onChange={(e) => setProdutoId(e.target.value)}
          >
            <option value="">Todos</option>
            {(saldos.data ?? []).map((s) => (
              <option key={s.produto_id} value={s.produto_id}>
                {nomeProduto(s)}
              </option>
            ))}
          </Select>
        </Campo>
        <Campo rotulo="Tipo" htmlFor="hist-tipo">
          <Select id="hist-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(TIPO_MOVIMENTO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Select>
        </Campo>
      </div>
      {movimentos.isPending ? (
        <Carregando />
      ) : movimentos.isError ? (
        <Aviso tipo="erro">{mensagemDeErro(movimentos.error)}</Aviso>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-fundo-suave text-left text-texto-suave">
              <tr>
                <th className="px-4 py-2">Quando</th>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Produto</th>
                <th className="px-3 py-2 text-right">Quantidade</th>
                <th className="px-3 py-2">Quem</th>
                <th className="px-3 py-2">Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {movimentos.data.map((m) => {
                const p = produtos.get(m.produto_id)
                const u = p?.unidade ?? 'un'
                return (
                  <tr key={m.id} className="border-t border-borda">
                    <td className="px-4 py-2 whitespace-nowrap">{formatarDataHora(m.criado_em)}</td>
                    <td className="px-3 py-2">{TIPO_MOVIMENTO[m.tipo]}</td>
                    <td className="px-3 py-2">{p ? nomeProduto(p) : '—'}</td>
                    <td
                      className={cn(
                        'px-3 py-2 text-right font-semibold',
                        m.quantidade < 0 && 'text-perigo',
                      )}
                    >
                      {m.quantidade > 0 ? '+' : ''}
                      {formatarQtd(m.quantidade, u)}
                    </td>
                    <td className="px-3 py-2">{m.criado_por ? nomes.get(m.criado_por) : '—'}</td>
                    <td className="px-3 py-2 text-texto-suave">
                      {m.tipo === 'contagem' &&
                        `sistema ${formatarQtd(m.saldo_antes, u)} → contado ${formatarQtd(m.contado, u)}`}
                      {m.lote && `Lote ${m.lote}`}
                      {m.validade && ` · val. ${formatarData(m.validade)}`}
                      {m.observacao && ` ${m.observacao}`}
                    </td>
                  </tr>
                )
              })}
              {!movimentos.data.length && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-texto-suave">
                    Nenhum movimento ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Regras
// ---------------------------------------------------------------------------
function RegrasAba() {
  const regras = useRegras()
  if (regras.isPending) return <Carregando />
  if (regras.isError) return <Aviso tipo="erro">{mensagemDeErro(regras.error)}</Aviso>
  return <RegrasForm inicial={regras.data} />
}

function RegrasForm({
  inicial,
}: {
  inicial: { margem: number; prazo_pedido: string; reserva_ate: string }
}) {
  const salvar = useDefinirRegras()
  const [margem, setMargem] = useState(String(inicial.margem))
  const [prazo, setPrazo] = useState(inicial.prazo_pedido)
  const [reserva, setReserva] = useState(inicial.reserva_ate)
  const m = lerQtd(margem)

  return (
    <Card className="flex max-w-xl flex-col gap-4">
      <Campo
        rotulo="Pedido até (na véspera)"
        htmlFor="reg-prazo"
        dica='Depois desse horário o pedido ainda entra, mas fica marcado "Fora do prazo".'
      >
        <Input
          id="reg-prazo"
          type="time"
          value={prazo}
          onChange={(e) => setPrazo(e.target.value)}
        />
      </Campo>
      <Campo
        rotulo="Reserva vale até (no dia do pedido)"
        htmlFor="reg-reserva"
        dica="Se o técnico não retirar até esse horário, o material reservado volta a ficar disponível."
      >
        <Input
          id="reg-reserva"
          type="time"
          value={reserva}
          onChange={(e) => setReserva(e.target.value)}
        />
      </Campo>
      <Campo
        rotulo="Margem da conferência (%)"
        htmlFor="reg-margem"
        dica="Diferença entre o gasto e o lançado nas O.S que gera alerta."
      >
        <Input
          id="reg-margem"
          inputMode="decimal"
          value={margem}
          onChange={(e) => setMargem(e.target.value)}
        />
      </Campo>
      {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
      {salvar.isSuccess && <Aviso tipo="sucesso">Regras salvas.</Aviso>}
      <div>
        <Button
          disabled={m == null || salvar.isPending}
          onClick={() => salvar.mutate({ margem: m!, prazo, reserva })}
        >
          Salvar regras
        </Button>
      </div>
    </Card>
  )
}
