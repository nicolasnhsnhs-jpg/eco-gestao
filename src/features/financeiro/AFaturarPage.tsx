import { FileText } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { formatarData, formatarDataHora } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'

import { PedidoCompraAnexado } from '../arquivos/PedidoCompraAnexado'
import { textoEtapa } from '../propostas/etapas'
import {
  rotuloDoEnvio,
  useMarcarPropostaFaturada,
  usePropostasAFaturar,
  type PropostaAFaturar,
} from '../propostas/financeiroApi'
import {
  fichaDaOs,
  useInformarPedidoCompra,
  useMarcarOsFaturada,
  useOsAFaturar,
  type OsAFaturar,
} from '../os/api'

/**
 * Serviços a faturar: as OS que o escritório conferiu e deu o OK para o financeiro.
 * Saem da lista ao faturar (na própria OS) ou ao marcar como já faturadas.
 */
export function AFaturarPage() {
  const lista = useOsAFaturar()
  const propostas = usePropostasAFaturar()
  const vazio =
    lista.isSuccess && lista.data.length === 0 && propostas.isSuccess && propostas.data.length === 0
  return (
    <>
      <div className="mb-4">
        <h1 className="text-2xl font-bold">Serviços a faturar</h1>
        <p className="text-texto-suave">
          OS conferidas pelo escritório, com o OK para o financeiro, e propostas enviadas direto ao
          financeiro. As mais antigas primeiro.
        </p>
      </div>
      {lista.isError && <Aviso tipo="erro">{mensagemDeErro(lista.error)}</Aviso>}
      {propostas.isError && <Aviso tipo="erro">{mensagemDeErro(propostas.error)}</Aviso>}
      {(lista.isPending || propostas.isPending) && <Carregando />}
      {vazio && (
        <Card className="py-10 text-center text-texto-suave">Nenhum serviço a faturar.</Card>
      )}
      {!!propostas.data?.length && (
        <section className="mb-6">
          <h2 className="mb-2 text-lg font-bold">Propostas enviadas ao financeiro</h2>
          <ul className="flex flex-col gap-2">
            {propostas.data.map((item) => (
              <li key={item.proposta_id}>
                <CartaoPropostaAFaturar item={item} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!lista.data?.length && !!propostas.data?.length && (
        <h2 className="mb-2 text-lg font-bold">Ordens de serviço</h2>
      )}
      <ul className="flex flex-col gap-2">
        {lista.data?.map((item) => (
          <li key={item.os_id}>
            <CartaoAFaturar item={item} />
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * Proposta enviada pelo escritório sem OS própria: o serviço foi feito numa OS de
 * outra proposta, ou é para faturar antes de realizar.
 */
function CartaoPropostaAFaturar({ item }: { item: PropostaAFaturar }) {
  const marcar = useMarcarPropostaFaturada()
  const [confirmando, setConfirmando] = useState(false)
  const p = item.proposta
  const nome = p.cliente?.nome_fantasia || p.cliente?.nome || ''
  const itens = [...p.itens].sort((a, b) => a.ordem - b.ordem)
  const antes = item.situacao !== 'realizado'
  const taxa = item.situacao === 'taxa'

  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={
            antes
              ? 'rounded-lg bg-alerta/15 px-2 py-0.5 text-sm font-bold'
              : 'rounded-lg bg-lima-claro px-2 py-0.5 text-sm font-bold text-verde-escuro'
          }
        >
          {rotuloDoEnvio(item)}
          {item.data_servico &&
            ` ${taxa ? 'da visita de' : 'em'} ${formatarData(item.data_servico)}`}
        </span>
        <span className="ml-auto text-sm text-texto-suave">Proposta nº {p.numero}</span>
      </div>
      <p className="font-semibold">{nome}</p>
      {p.vendedor?.nome && <p className="text-sm text-texto-suave">Vendedor: {p.vendedor.nome}</p>}
      {p.aguardando_pedido_compra ? (
        <p className="rounded-xl border-2 border-alerta bg-alerta/10 p-3 text-lg font-bold">
          Aguardando pedido de compra: não emitir a nota ainda
        </p>
      ) : (
        p.tem_pedido_compra && (
          <div className="rounded-xl border-2 border-alerta bg-alerta/10 p-3 text-lg font-bold">
            Emitir com pedido de compra nº {p.pedido_compra}
            <PedidoCompraAnexado clienteId={p.cliente_id} propostaId={p.id} />
          </div>
        )
      )}
      {taxa && item.taxa_valor != null && (
        <div className="flex flex-wrap items-baseline gap-2 rounded-xl border-2 border-alerta bg-alerta/10 p-3">
          <span className="font-bold">Cobrar só a taxa</span>
          <span className="ml-auto text-xl font-bold">{formatarReais(item.taxa_valor)}</span>
        </div>
      )}
      <div className="flex flex-col gap-1 rounded-xl border-2 border-verde/40 bg-lima-claro p-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-semibold text-verde-escuro">
            Proposta nº {p.numero}
            {taxa && <span className="font-normal text-texto-suave"> (referência)</span>}
          </span>
          <span className="ml-auto text-lg font-bold">{formatarReais(p.valor_total)}</span>
        </div>
        {itens.map((i) => (
          <p key={i.id} className="text-sm">
            {i.descricao.replace(/\*\*/g, '')}
            {i.quantidade !== 1 && ` · ${i.quantidade} × ${formatarReais(i.valor_unitario)}`}
            {' = '}
            <strong>{formatarReais(i.quantidade * i.valor_unitario)}</strong>
          </p>
        ))}
      </div>
      {item.observacoes && (
        <p className="text-sm whitespace-pre-line">
          <strong>Obs. do escritório:</strong> {item.observacoes}
        </p>
      )}
      <p className="text-xs text-texto-suave">
        Enviada ao financeiro em {formatarDataHora(item.enviada_em)}
        {item.quem?.nome && ` por ${item.quem.nome}`}
      </p>
      {marcar.isError && <Aviso tipo="erro">{mensagemDeErro(marcar.error)}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <Link to={`/financeiro/notas/nova?tipo=avulsa&proposta=${p.id}`}>
          <Button>
            <FileText className="size-4" aria-hidden /> Emitir nota
          </Button>
        </Link>
        <Link to={`/propostas/${p.id}`}>
          <Button variante="secundario">Ver proposta</Button>
        </Link>
        {confirmando ? (
          <>
            <Button disabled={marcar.isPending} onClick={() => marcar.mutate(p.id)}>
              {marcar.isPending ? 'Marcando…' : 'Confirmar: já faturada'}
            </Button>
            <Button variante="fantasma" onClick={() => setConfirmando(false)}>
              Voltar
            </Button>
          </>
        ) : (
          <Button variante="fantasma" onClick={() => setConfirmando(true)}>
            Já faturada (tirar da lista)
          </Button>
        )}
      </div>
    </Card>
  )
}

/**
 * O valor vem da proposta de onde a OS saiu: o item do mesmo serviço em destaque
 * e o total da proposta. OS sem proposta ligada: o valor é combinado com o ADM.
 */
function ValorDaProposta({ item }: { item: OsAFaturar }) {
  const proposta = item.os.proposta
  if (!proposta) {
    return (
      <p className="rounded-xl bg-fundo-suave p-3 text-sm text-texto-suave">
        Sem proposta ligada a esta OS: confira o valor com o ADM.
      </p>
    )
  }
  const itens = [...proposta.itens].sort((a, b) => a.ordem - b.ordem)
  const doServico = itens.filter((i) => i.tipo_servico_id === item.os.tipo_servico_id)
  return (
    <div className="flex flex-col gap-1 rounded-xl border-2 border-verde/40 bg-lima-claro p-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-semibold text-verde-escuro">Proposta nº {proposta.numero}</span>
        <span className="ml-auto text-lg font-bold">{formatarReais(proposta.valor_total)}</span>
      </div>
      {itens.length > 1 &&
        (doServico.length > 0 ? doServico : itens).map((i) => (
          <p key={i.id} className="text-sm">
            {i.descricao}
            {i.quantidade !== 1 && ` · ${i.quantidade} × ${formatarReais(i.valor_unitario)}`}
            {' = '}
            <strong>{formatarReais(i.quantidade * i.valor_unitario)}</strong>
          </p>
        ))}
      <Link className="text-sm text-verde underline" to={`/propostas/${proposta.id}`}>
        Ver proposta
      </Link>
    </div>
  )
}

function CartaoAFaturar({ item }: { item: OsAFaturar }) {
  const marcar = useMarcarOsFaturada()
  const [confirmando, setConfirmando] = useState(false)
  const os = item.os
  const ficha = fichaDaOs(os.ficha_cliente)
  const nome = ficha.nome_fantasia || ficha.nome || ''
  const operadores = os.operadores.map((o) => o.operador?.nome).filter(Boolean)

  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-verde-escuro">{formatarData(os.data_agendada)}</span>
        {os.etapas_total && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-alerta">
            {textoEtapa(os.etapa, os.etapas_total)}
          </span>
        )}
        <span className="ml-auto text-sm text-texto-suave">{os.numero}</span>
      </div>
      {os.etapas_total && (
        <p className="text-sm text-alerta">
          Serviço em {os.etapas_total} etapas, uma O.S por etapa: o valor da proposta é do serviço
          inteiro.
        </p>
      )}
      <p className="font-semibold">
        {nome}
        {ficha.unidade?.apelido && ` · ${ficha.unidade.apelido}`}
      </p>
      <p className="text-sm text-texto-suave">
        {os.tipo?.nome}
        {operadores.length > 0 && ` · ${operadores.join(', ')}`}
      </p>
      {item.aguardando_pedido_compra && <AguardandoPedido osId={os.id} />}
      {item.tem_pedido_compra && !item.aguardando_pedido_compra && (
        <div className="rounded-xl border-2 border-alerta bg-alerta/10 p-3 text-lg font-bold">
          Emitir com pedido de compra nº {item.pedido_compra}
          <PedidoCompraAnexado clienteId={os.cliente_id} propostaId={os.proposta?.id} />
        </div>
      )}
      <ValorDaProposta item={item} />
      {item.adicional_valor != null && (
        <div className="flex flex-col gap-1 rounded-xl border-2 border-alerta bg-alerta/10 p-3">
          <p className="font-bold">
            Serviço adicional (fora da proposta): + {formatarReais(item.adicional_valor)}
          </p>
          {item.adicional_descricao && (
            <p className="text-sm whitespace-pre-line">{item.adicional_descricao}</p>
          )}
        </div>
      )}
      {item.observacoes && (
        <p className="text-sm">
          <strong>Obs. do escritório:</strong> {item.observacoes}
        </p>
      )}
      <p className="text-xs text-texto-suave">
        OK para o financeiro em {formatarDataHora(item.liberada_financeiro_em)}
      </p>
      {marcar.isError && <Aviso tipo="erro">{mensagemDeErro(marcar.error)}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <Link to={`/os/${os.id}`}>
          <Button>
            <FileText className="size-4" aria-hidden /> Abrir OS e faturar
          </Button>
        </Link>
        {confirmando ? (
          <>
            <Button disabled={marcar.isPending} onClick={() => marcar.mutate(os.id)}>
              {marcar.isPending ? 'Marcando…' : 'Confirmar: já faturada'}
            </Button>
            <Button variante="fantasma" onClick={() => setConfirmando(false)}>
              Voltar
            </Button>
          </>
        ) : (
          <Button variante="fantasma" onClick={() => setConfirmando(true)}>
            Já faturada (tirar da lista)
          </Button>
        )}
      </div>
    </Card>
  )
}

/** O serviço precisa de pedido de compra e o cliente ainda não mandou: não emitir ainda. */
function AguardandoPedido({ osId }: { osId: string }) {
  const informar = useInformarPedidoCompra()
  const [numero, setNumero] = useState('')
  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-alerta bg-alerta/10 p-3">
      <p className="text-lg font-bold">Aguardando pedido de compra: não emitir a nota ainda</p>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (numero.trim()) informar.mutate({ osId, numero })
        }}
      >
        <Input
          aria-label="Número do pedido de compra"
          placeholder="Chegou? Número do pedido"
          value={numero}
          onChange={(e) => setNumero(e.target.value)}
          maxLength={60}
          className="max-w-64 flex-1"
        />
        <Button type="submit" variante="secundario" disabled={!numero.trim() || informar.isPending}>
          {informar.isPending ? 'Salvando…' : 'Salvar número'}
        </Button>
      </form>
      {informar.isError && <p className="text-sm text-perigo">{mensagemDeErro(informar.error)}</p>}
    </div>
  )
}
