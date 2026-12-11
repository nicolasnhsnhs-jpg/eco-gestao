import { Camera, PackageCheck, Plus, Sparkles, Trash2, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { usePerfil } from '@/features/auth/useAuth'
import { formatarData, formatarDataHora, hojeISO, somarDias } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'

import {
  useCancelarPedido,
  useEstoqueAtivo,
  useFazerPedido,
  useMeusPedidos,
  useRegras,
  useRetirarOuDevolver,
  useSaldos,
  useSugestao,
  type PedidoComItens,
  type QtdProduto,
  type Saldo,
} from './api'
import {
  formatarQtd,
  lerQtd,
  NOME_UNIDADE,
  nomeProduto,
  STATUS_PEDIDO,
  type UnidadeEstoque,
} from './regras'

/**
 * Pedido de material (celular do técnico): pede na véspera, retira na sala com foto
 * e devolve o que sobrou lendo o frasco graduado, também com foto.
 */
export function PedidoMaterialPage() {
  const perfil = usePerfil()
  const ativo = useEstoqueAtivo()
  const liberado = perfil.papel === 'admin' || ativo.data === true
  const pedidos = useMeusPedidos(perfil.id, liberado)
  const saldos = useSaldos(liberado)
  const [novo, setNovo] = useState(false)

  if (ativo.isPending) return <Carregando />
  if (!liberado) {
    return (
      <Card className="py-12 text-center text-texto-suave">
        A sala de produtos ainda não está valendo.
      </Card>
    )
  }
  if (pedidos.isPending || saldos.isPending) return <Carregando />
  if (pedidos.isError) return <Aviso tipo="erro">{mensagemDeErro(pedidos.error)}</Aviso>
  if (saldos.isError) return <Aviso tipo="erro">{mensagemDeErro(saldos.error)}</Aviso>

  const produtos = new Map(saldos.data.map((s) => [s.produto_id, s]))
  const hoje = hojeISO()
  // Pedido de dia que já passou e não foi retirado vai para "Anteriores" (a reserva venceu).
  const abertos = pedidos.data
    .filter((p) => p.status === 'retirado' || (p.status === 'pedido' && p.data >= hoje))
    .sort((a, b) => a.data.localeCompare(b.data))
  const anteriores = pedidos.data.filter((p) => !abertos.includes(p)).slice(0, 5)

  return (
    <>
      <PageHeader
        titulo="Pedido de material"
        descricao="Peça na véspera, retire na sala com foto e devolva o que sobrou."
      />
      {!ativo.data && (
        <Aviso>
          A sala de produtos ainda está desativada: só o Administrador vê esta tela (para testar).
        </Aviso>
      )}
      <div className="mt-4 flex flex-col gap-4">
        {abertos.map((p) =>
          p.status === 'retirado' ? (
            <Devolucao key={p.id} pedido={p} produtos={produtos} perfilId={perfil.id} />
          ) : (
            <PedidoAberto
              key={p.id}
              pedido={p}
              produtos={produtos}
              perfilId={perfil.id}
              podeRetirar={p.data <= hoje}
            />
          ),
        )}

        {novo ? (
          <NovoPedido
            produtos={saldos.data}
            datasOcupadas={abertos.map((p) => p.data)}
            aoFechar={() => setNovo(false)}
          />
        ) : (
          <Button onClick={() => setNovo(true)}>
            <Plus className="size-5" aria-hidden /> Novo pedido
          </Button>
        )}

        {anteriores.length > 0 && (
          <section>
            <h2 className="mt-4 mb-2 font-semibold">Anteriores</h2>
            <div className="flex flex-col gap-2">
              {anteriores.map((p) => (
                <Card key={p.id} className="p-4 text-sm">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-semibold">{formatarData(p.data)}</span>
                    <Etiqueta cor={p.status === 'devolvido' ? 'verde' : 'cinza'}>
                      {p.status === 'pedido' ? 'Não retirado' : STATUS_PEDIDO[p.status]}
                    </Etiqueta>
                  </div>
                  {/* Retirado/devolvido: só o que ele levou (o que faltou e não pegou some). */}
                  {p.itens
                    .filter(
                      (i) =>
                        p.status === 'pedido' || p.status === 'cancelado' || (i.retirado ?? 0) > 0,
                    )
                    .map((i) => {
                      const pr = produtos.get(i.produto_id)
                      const u = pr?.unidade ?? 'un'
                      return (
                        <p key={i.id} className="text-texto-suave">
                          {pr ? nomeProduto(pr) : '—'}:{' '}
                          {i.retirado == null
                            ? `pediu ${formatarQtd(i.pedido, u)}`
                            : `retirou ${formatarQtd(i.retirado, u)}`}
                          {i.devolvido != null && `, devolveu ${formatarQtd(i.devolvido, u)}`}
                        </p>
                      )
                    })}
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Lista de produtos e quantidades (usada no pedido, na retirada e na devolução)
// ---------------------------------------------------------------------------
type Linha = { produto_id: string; texto: string }

function paraEnvio(linhas: Linha[]): QtdProduto[] {
  return linhas
    .map((l) => ({ produto_id: l.produto_id, quantidade: lerQtd(l.texto) ?? 0 }))
    .filter((l) => l.quantidade > 0)
}

function nomeCurto(p: Saldo | undefined) {
  return p ? (p.nome_comercial ?? p.principio_ativo) : '—'
}

function unidadeDe(p: Saldo | undefined) {
  return NOME_UNIDADE[(p?.unidade ?? 'un') as UnidadeEstoque]
}

// ---------------------------------------------------------------------------
// Novo pedido
// ---------------------------------------------------------------------------
function NovoPedido({
  produtos,
  datasOcupadas,
  aoFechar,
}: {
  produtos: Saldo[]
  datasOcupadas: string[]
  aoFechar: () => void
}) {
  const amanha = somarDias(hojeISO(), 1)
  const [data, setData] = useState(datasOcupadas.includes(amanha) ? hojeISO() : amanha)
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [escolha, setEscolha] = useState('')
  const [observacao, setObservacao] = useState('')
  const [pedirSugestao, setPedirSugestao] = useState(false)
  const fazer = useFazerPedido()
  const regras = useRegras()
  const sugestao = useSugestao(data, pedirSugestao)
  const mapa = useMemo(() => new Map(produtos.map((p) => [p.produto_id, p])), [produtos])
  const disponiveis = produtos.filter((p) => !linhas.some((l) => l.produto_id === p.produto_id))
  const ocupada = datasOcupadas.includes(data)

  function aplicarSugestao() {
    setPedirSugestao(true)
  }

  // Quando a sugestão chega, junta na lista (sem apagar o que já foi digitado).
  const [aplicada, setAplicada] = useState<string | null>(null)
  if (sugestao.data && aplicada !== data) {
    setAplicada(data)
    setLinhas((atual) => {
      const novas = [...atual]
      for (const s of sugestao.data) {
        if (!mapa.has(s.produto_id) || novas.some((l) => l.produto_id === s.produto_id)) continue
        novas.push({ produto_id: s.produto_id, texto: String(s.quantidade) })
      }
      return novas
    })
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-bold">Novo pedido</h2>
      <Campo
        rotulo="Para o dia"
        htmlFor="np-data"
        dica={regras.data ? `Peça até as ${regras.data.prazo_pedido} da véspera.` : undefined}
        erro={ocupada ? 'Você já tem um pedido para este dia. Altere o pedido de cima.' : undefined}
      >
        <Input
          id="np-data"
          type="date"
          min={hojeISO()}
          value={data}
          onChange={(e) => {
            setData(e.target.value)
            setPedirSugestao(false)
          }}
        />
      </Campo>

      <Button variante="secundario" disabled={sugestao.isFetching} onClick={aplicarSugestao}>
        <Sparkles className="size-4" aria-hidden />
        {sugestao.isFetching ? 'Olhando as O.S…' : 'Sugerir pelas minhas O.S do dia'}
      </Button>
      {sugestao.isError && <Aviso tipo="erro">{mensagemDeErro(sugestao.error)}</Aviso>}
      {sugestao.data && !sugestao.data.length && (
        <Aviso>
          Sem sugestão: nenhuma O.S sua nesse dia com visita anterior que tenha produto.
        </Aviso>
      )}

      <ListaQuantidades
        linhas={linhas}
        produtos={mapa}
        mostrarDisponivel
        aoMudar={setLinhas}
        podeRemover
      />

      <div className="flex gap-2">
        <Select
          aria-label="Adicionar produto"
          value={escolha}
          onChange={(e) => setEscolha(e.target.value)}
        >
          <option value="">Adicionar produto…</option>
          {disponiveis.map((p) => (
            <option key={p.produto_id} value={p.produto_id}>
              {nomeProduto(p)}
            </option>
          ))}
        </Select>
        <Button
          variante="secundario"
          disabled={!escolha}
          aria-label="Adicionar"
          onClick={() => {
            setLinhas((l) => [...l, { produto_id: escolha, texto: '' }])
            setEscolha('')
          }}
        >
          <Plus className="size-5" aria-hidden />
        </Button>
      </div>

      <Campo rotulo="Observação" htmlFor="np-obs">
        <Textarea
          id="np-obs"
          rows={2}
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
        />
      </Campo>
      {fazer.isError && <Aviso tipo="erro">{mensagemDeErro(fazer.error)}</Aviso>}
      <div className="flex gap-2">
        <Button variante="secundario" onClick={aoFechar}>
          Cancelar
        </Button>
        <Button
          className="flex-1"
          disabled={ocupada || !paraEnvio(linhas).length || fazer.isPending}
          onClick={() =>
            fazer.mutate({ data, itens: paraEnvio(linhas), observacao }, { onSuccess: aoFechar })
          }
        >
          Enviar pedido
        </Button>
      </div>
    </Card>
  )
}

function ListaQuantidades({
  linhas,
  produtos,
  aoMudar,
  mostrarDisponivel = false,
  podeRemover = false,
  referencia,
}: {
  linhas: Linha[]
  produtos: Map<string, Saldo>
  aoMudar: (l: Linha[]) => void
  mostrarDisponivel?: boolean
  podeRemover?: boolean
  /** Texto embaixo de cada produto (ex.: "retirou 200 mL"). */
  referencia?: (produtoId: string) => string | null
}) {
  if (!linhas.length) {
    return <p className="text-sm text-texto-suave">Nenhum produto ainda.</p>
  }
  return (
    <ul className="flex flex-col gap-2">
      {linhas.map((l, n) => {
        const p = produtos.get(l.produto_id)
        const qtd = lerQtd(l.texto)
        const passou = mostrarDisponivel && p && qtd != null && qtd > p.disponivel
        return (
          <li key={l.produto_id} className="rounded-xl border border-borda p-3">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{nomeCurto(p)}</p>
                {mostrarDisponivel && p && (
                  <p className="text-xs text-texto-suave">
                    Disponível: {formatarQtd(p.disponivel, p.unidade)}
                  </p>
                )}
                {referencia?.(l.produto_id) && (
                  <p className="text-xs text-texto-suave">{referencia(l.produto_id)}</p>
                )}
              </div>
              <Input
                aria-label={`Quantidade de ${nomeCurto(p)}`}
                inputMode="decimal"
                className="w-24 text-right"
                value={l.texto}
                onChange={(e) =>
                  aoMudar(linhas.map((x, i) => (i === n ? { ...x, texto: e.target.value } : x)))
                }
              />
              <span className="w-8 text-sm text-texto-suave">{unidadeDe(p)}</span>
              {podeRemover && (
                <button
                  type="button"
                  aria-label={`Tirar ${nomeCurto(p)}`}
                  className="grid size-10 place-items-center rounded-xl text-perigo hover:bg-red-50"
                  onClick={() => aoMudar(linhas.filter((_, i) => i !== n))}
                >
                  <Trash2 className="size-5" aria-hidden />
                </button>
              )}
            </div>
            {passou && (
              <p className="mt-1 text-sm text-perigo">
                Só tem {formatarQtd(p.disponivel, p.unidade)}: o resto fica como "faltou".
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// ---------------------------------------------------------------------------
// Pedido feito (ainda não retirado): ver, alterar, cancelar, retirar
// ---------------------------------------------------------------------------
function PedidoAberto({
  pedido,
  produtos,
  perfilId,
  podeRetirar,
}: {
  pedido: PedidoComItens
  produtos: Map<string, Saldo>
  perfilId: string
  podeRetirar: boolean
}) {
  const [modo, setModo] = useState<'ver' | 'alterar' | 'retirar'>('ver')
  const cancelar = useCancelarPedido()
  const fazer = useFazerPedido()
  const [linhas, setLinhas] = useState<Linha[]>([])

  function comecar(m: 'alterar' | 'retirar') {
    // Na retirada já vem o que foi reservado (o que dá para pegar); dá para corrigir.
    setLinhas(
      pedido.itens.map((i) => ({
        produto_id: i.produto_id,
        texto: String(m === 'retirar' ? i.reservado : i.pedido),
      })),
    )
    setModo(m)
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">Pedido para {formatarData(pedido.data)}</h2>
        <Etiqueta cor="alerta">Reservado</Etiqueta>
        {pedido.fora_do_prazo && <Etiqueta cor="amarelo">Fora do prazo</Etiqueta>}
      </div>

      {modo === 'ver' && (
        <>
          <ul className="flex flex-col gap-1 text-sm">
            {pedido.itens.map((i) => {
              const p = produtos.get(i.produto_id)
              const u = p?.unidade ?? 'un'
              return (
                <li key={i.id} className="flex justify-between gap-2 border-b border-borda py-1">
                  <span>{nomeCurto(p)}</span>
                  <span className="text-right">
                    {formatarQtd(i.pedido, u)}
                    {i.reservado < i.pedido && (
                      <span className="block text-xs text-perigo">
                        faltou {formatarQtd(i.pedido - i.reservado, u)}
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
          {pedido.observacao && <p className="text-sm">Obs.: {pedido.observacao}</p>}
          {podeRetirar ? (
            <Button onClick={() => comecar('retirar')}>
              <PackageCheck className="size-5" aria-hidden /> Retirar na sala
            </Button>
          ) : (
            <p className="text-sm text-texto-suave">
              A retirada abre no dia {formatarData(pedido.data)}.
            </p>
          )}
          <div className="flex gap-2">
            <Button variante="secundario" className="flex-1" onClick={() => comecar('alterar')}>
              Alterar
            </Button>
            <Button
              variante="fantasma"
              className="flex-1 text-perigo"
              disabled={cancelar.isPending}
              onClick={() => cancelar.mutate(pedido.id)}
            >
              Cancelar pedido
            </Button>
          </div>
          {cancelar.isError && <Aviso tipo="erro">{mensagemDeErro(cancelar.error)}</Aviso>}
        </>
      )}

      {modo === 'alterar' && (
        <>
          <ListaQuantidades
            linhas={linhas}
            produtos={produtos}
            aoMudar={setLinhas}
            mostrarDisponivel
            podeRemover
          />
          <AdicionarProduto produtos={produtos} linhas={linhas} aoMudar={setLinhas} />
          {fazer.isError && <Aviso tipo="erro">{mensagemDeErro(fazer.error)}</Aviso>}
          <div className="flex gap-2">
            <Button variante="secundario" onClick={() => setModo('ver')}>
              Voltar
            </Button>
            <Button
              className="flex-1"
              disabled={!paraEnvio(linhas).length || fazer.isPending}
              onClick={() =>
                fazer.mutate(
                  {
                    data: pedido.data,
                    itens: paraEnvio(linhas),
                    observacao: pedido.observacao ?? '',
                  },
                  { onSuccess: () => setModo('ver') },
                )
              }
            >
              Salvar pedido
            </Button>
          </div>
        </>
      )}

      {modo === 'retirar' && (
        <ComFoto
          tipo="retirada"
          pedido={pedido}
          perfilId={perfilId}
          linhas={linhas}
          produtos={produtos}
          aoMudar={setLinhas}
          aoVoltar={() => setModo('ver')}
        />
      )}
    </Card>
  )
}

function AdicionarProduto({
  produtos,
  linhas,
  aoMudar,
}: {
  produtos: Map<string, Saldo>
  linhas: Linha[]
  aoMudar: (l: Linha[]) => void
}) {
  const [escolha, setEscolha] = useState('')
  const lista = [...produtos.values()].filter(
    (p) => p.ativo && p.controla && !linhas.some((l) => l.produto_id === p.produto_id),
  )
  return (
    <div className="flex gap-2">
      <Select
        aria-label="Adicionar produto"
        value={escolha}
        onChange={(e) => setEscolha(e.target.value)}
      >
        <option value="">Adicionar produto…</option>
        {lista.map((p) => (
          <option key={p.produto_id} value={p.produto_id}>
            {nomeProduto(p)}
          </option>
        ))}
      </Select>
      <Button
        variante="secundario"
        aria-label="Adicionar"
        disabled={!escolha}
        onClick={() => {
          aoMudar([...linhas, { produto_id: escolha, texto: '' }])
          setEscolha('')
        }}
      >
        <Plus className="size-5" aria-hidden />
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Retirada / devolução: quantidades + foto só pela câmera
// ---------------------------------------------------------------------------
function ComFoto({
  tipo,
  pedido,
  perfilId,
  linhas,
  produtos,
  aoMudar,
  aoVoltar,
  referencia,
}: {
  tipo: 'retirada' | 'devolucao'
  pedido: PedidoComItens
  perfilId: string
  linhas: Linha[]
  produtos: Map<string, Saldo>
  aoMudar: (l: Linha[]) => void
  aoVoltar?: () => void
  referencia?: (produtoId: string) => string | null
}) {
  const [foto, setFoto] = useState<File | null>(null)
  const [previa, setPrevia] = useState<string | null>(null)
  const enviar = useRetirarOuDevolver()
  const retirada = tipo === 'retirada'
  const erroQtd =
    !retirada &&
    linhas.some((l) => {
      const q = lerQtd(l.texto) ?? 0
      const item = pedido.itens.find((i) => i.produto_id === l.produto_id)
      return q > (item?.retirado ?? 0)
    })

  return (
    <div className="flex flex-col gap-3">
      <Aviso>
        {retirada
          ? 'Confira o que você está levando (corrija se pegou diferente), coloque tudo na mesa e tire a foto.'
          : 'Leia a marca de cada frasco e digite o que sobrou (0 se gastou tudo). Tire a foto dos frascos mostrando o nível.'}
      </Aviso>
      <ListaQuantidades
        linhas={linhas}
        produtos={produtos}
        aoMudar={aoMudar}
        podeRemover={retirada}
        referencia={referencia}
      />
      {retirada && <AdicionarProduto produtos={produtos} linhas={linhas} aoMudar={aoMudar} />}
      {erroQtd && <Aviso tipo="erro">A sobra não pode ser maior do que o que você retirou.</Aviso>}

      <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-verde px-4 font-semibold text-verde">
        <Camera className="size-5" aria-hidden />
        {foto ? 'Tirar outra foto' : retirada ? 'Tirar foto do material' : 'Tirar foto dos frascos'}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null
            e.target.value = ''
            if (!f) return
            if (previa) URL.revokeObjectURL(previa)
            setFoto(f)
            setPrevia(URL.createObjectURL(f))
          }}
        />
      </label>
      {previa && (
        <img src={previa} alt="Foto tirada" className="max-h-72 rounded-xl object-contain" />
      )}

      {enviar.isError && <Aviso tipo="erro">{mensagemDeErro(enviar.error)}</Aviso>}
      <div className="flex gap-2">
        {aoVoltar && (
          <Button variante="secundario" onClick={aoVoltar}>
            Voltar
          </Button>
        )}
        <Button
          className="flex-1"
          disabled={
            !foto ||
            erroQtd ||
            enviar.isPending ||
            (retirada && !paraEnvio(linhas).length) ||
            linhas.some((l) => l.texto.trim() !== '' && lerQtd(l.texto) == null)
          }
          onClick={() =>
            foto &&
            enviar.mutate({
              tipo,
              perfilId,
              pedidoId: pedido.id,
              itens: paraEnvio(linhas),
              foto,
            })
          }
        >
          {enviar.isPending ? 'Enviando…' : retirada ? 'Confirmar retirada' : 'Confirmar devolução'}
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Devolução (pedido retirado)
// ---------------------------------------------------------------------------
function Devolucao({
  pedido,
  produtos,
  perfilId,
}: {
  pedido: PedidoComItens
  produtos: Map<string, Saldo>
  perfilId: string
}) {
  const retirados = pedido.itens.filter((i) => (i.retirado ?? 0) > 0)
  const [aberto, setAberto] = useState(false)
  const [linhas, setLinhas] = useState<Linha[]>(
    retirados.map((i) => ({ produto_id: i.produto_id, texto: '' })),
  )

  return (
    <Card className="flex flex-col gap-3 border-verde">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">Material de {formatarData(pedido.data)}</h2>
        <Etiqueta cor="verde">Retirado</Etiqueta>
      </div>
      <p className="text-sm text-texto-suave">
        Retirado em {formatarDataHora(pedido.retirado_em)}. Na volta, devolva o que sobrou.
      </p>
      {!aberto ? (
        <>
          <ul className="flex flex-col gap-1 text-sm">
            {retirados.map((i) => {
              const p = produtos.get(i.produto_id)
              return (
                <li key={i.id} className="flex justify-between border-b border-borda py-1">
                  <span>{nomeCurto(p)}</span>
                  <span>{formatarQtd(i.retirado, p?.unidade ?? 'un')}</span>
                </li>
              )
            })}
          </ul>
          <Button onClick={() => setAberto(true)}>
            <Undo2 className="size-5" aria-hidden /> Devolver o que sobrou
          </Button>
        </>
      ) : (
        <ComFoto
          tipo="devolucao"
          pedido={pedido}
          perfilId={perfilId}
          linhas={linhas}
          produtos={produtos}
          aoMudar={setLinhas}
          aoVoltar={() => setAberto(false)}
          referencia={(id) => {
            const i = pedido.itens.find((x) => x.produto_id === id)
            return i
              ? `Retirou ${formatarQtd(i.retirado, produtos.get(id)?.unidade ?? 'un')}`
              : null
          }}
        />
      )}
    </Card>
  )
}
