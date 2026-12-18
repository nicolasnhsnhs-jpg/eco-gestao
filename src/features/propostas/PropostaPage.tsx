import { ArrowLeft, CalendarClock, CalendarPlus, Check, Pencil, RotateCcw, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { formatarData } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'

import { ListaArquivos } from '../arquivos/ListaArquivos'
import { PedidoCompraAnexado } from '../arquivos/PedidoCompraAnexado'
import { useCliente } from '../clientes/api'
import { useServicos } from '../servicos/api'
import { ListaServicos } from '../servicos/ServicosPages'
import {
  COR_SITUACAO_PROPOSTA,
  horaCurta,
  NOME_SITUACAO_PROPOSTA,
  useContratoDaProposta,
  useProposta,
  useResponderProposta,
  type PropostaCompleta,
  type SituacaoProposta,
} from './api'
import { tipoContratual } from './contratoDaProposta'
import { EnviarAoFinanceiro } from './EnviarAoFinanceiro'
import { etapasDaProposta } from './etapas'
import { JanelaExecucao } from './JanelaExecucao'
import { descreverPrazos, nomeFrequencia, prazosDe, textoPagamento } from './modelos'
import { rotuloValorContrato, valoresDoContrato } from './pdf/dadosPdf'
import { AcoesPdfProposta } from './pdf/PdfProposta'
import { propostaGravadaParaBase, taxasDoItem } from './pdf/usoPdf'

export function PropostaPage() {
  const { id } = useParams()
  const proposta = useProposta(id)
  if (proposta.isPending) return <Carregando />
  if (proposta.isError) return <Aviso tipo="erro">{mensagemDeErro(proposta.error)}</Aviso>
  if (!proposta.data) {
    return <Aviso tipo="erro">Proposta não encontrada ou sem permissão de acesso.</Aviso>
  }
  return <Detalhe p={proposta.data} />
}

function Detalhe({ p }: { p: PropostaCompleta }) {
  const responder = useResponderProposta(p.id!)
  const cliente = useCliente(p.cliente_id!)
  const [parametros] = useSearchParams()
  const acabouDeSalvar = parametros.get('salva') === '1'
  const [erro, setErro] = useState<string | null>(null)
  const [janela, setJanela] = useState<'aprovar' | 'alterar' | null>(null)
  const etapas = etapasDaProposta(p)
  const situacao = (p.situacao ?? p.status) as SituacaoProposta
  const nomeCliente = p.cliente?.nome_fantasia || p.cliente?.nome

  async function mudar(status: 'aprovada' | 'recusada' | 'enviada') {
    setErro(null)
    if (status === 'aprovada') return setJanela('aprovar')
    let motivo: string | null = null
    if (status === 'recusada') {
      motivo = window.prompt('Motivo da recusa (opcional):') ?? null
      if (motivo === null) return
    }
    try {
      await responder.mutateAsync({ status, motivo_recusa: motivo?.trim() || null })
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Link
        to="/propostas"
        className="inline-flex items-center gap-1 self-start text-sm font-semibold text-verde"
      >
        <ArrowLeft className="size-4" aria-hidden /> Propostas
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Proposta {p.numero}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2">
            <Etiqueta cor={COR_SITUACAO_PROPOSTA[situacao]}>
              {NOME_SITUACAO_PROPOSTA[situacao]}
            </Etiqueta>
            <Link to={`/clientes/${p.cliente_id}`} className="font-semibold text-verde underline">
              {nomeCliente}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.status === 'enviada' ? (
            <>
              <Button onClick={() => void mudar('aprovada')} disabled={responder.isPending}>
                <Check className="size-4" aria-hidden /> Aprovada
              </Button>
              <Button
                variante="secundario"
                onClick={() => void mudar('recusada')}
                disabled={responder.isPending}
              >
                <X className="size-4" aria-hidden /> Recusada
              </Button>
            </>
          ) : (
            <Button
              variante="secundario"
              onClick={() => void mudar('enviada')}
              disabled={responder.isPending}
            >
              <RotateCcw className="size-4" aria-hidden /> Voltar para “aguardando resposta”
            </Button>
          )}
          <Link
            to={`/propostas/${p.id}/editar`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-borda bg-white px-4 font-semibold text-verde-escuro hover:bg-lima-claro"
          >
            <Pencil className="size-4" aria-hidden /> Editar
          </Link>
        </div>
      </header>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {acabouDeSalvar && (
        <Aviso tipo="sucesso">
          Proposta salva. O PDF já está pronto para ver, baixar ou enviar.
        </Aviso>
      )}

      <Card>
        <h2 className="mb-3 text-lg font-bold">PDF da proposta</h2>
        <AcoesPdfProposta p={p} cliente={cliente.isPending ? undefined : (cliente.data ?? null)} />
      </Card>

      {situacao === 'expirada' && (
        <Aviso>
          A validade terminou em {formatarData(p.validade)} sem resposta. Se o cliente aceitar mesmo
          assim, marque como aprovada.
        </Aviso>
      )}
      {p.status === 'aprovada' && (
        <Aviso tipo="sucesso">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Aprovada em {formatarData(p.data_resposta)}.{' '}
              {etapas.length > 1 ? (
                <>
                  <strong>Execução em {etapas.length} etapas:</strong>
                  <span className="block">
                    {etapas
                      .map(
                        (e) =>
                          `${e.etapa}ª ${formatarData(e.data)}${e.hora ? ` às ${horaCurta(e.hora)}` : ''}`,
                      )
                      .join(' · ')}
                  </span>
                </>
              ) : p.execucao_data ? (
                <strong>
                  Execução marcada para {formatarData(p.execucao_data)}
                  {p.execucao_hora && ` às ${horaCurta(p.execucao_hora)}`}.
                </strong>
              ) : (
                'Sem data de execução marcada.'
              )}
            </span>
            <Button variante="secundario" onClick={() => setJanela('alterar')}>
              <CalendarClock className="size-4" aria-hidden />
              {p.execucao_data ? 'Alterar data de execução' : 'Marcar data de execução'}
            </Button>
          </span>
        </Aviso>
      )}
      {p.status === 'recusada' && (
        <Aviso tipo="erro">
          Recusada em {formatarData(p.data_resposta)}
          {p.motivo_recusa ? `: ${p.motivo_recusa}` : '.'}
        </Aviso>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 text-lg font-bold">Serviços</h2>
          <ul className="divide-y divide-borda">
            {p.itens.map((i) => (
              <li key={i.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-semibold">{i.descricao}</p>
                  <p className="text-sm text-texto-suave">
                    {Number(i.quantidade).toLocaleString('pt-BR')} ×{' '}
                    {formatarReais(i.valor_unitario)}
                    {i.frequencia
                      ? ` · ${nomeFrequencia(i.frequencia).toLowerCase()}`
                      : i.periodicidade_meses && ` · repetir a cada ${i.periodicidade_meses} meses`}
                  </p>
                  {taxasDoItem(i.taxas_adicionais).map((t, k) => (
                    <p key={k} className="text-sm text-texto-suave">
                      + {t.descricao}: {formatarReais(t.valor)}
                    </p>
                  ))}
                </div>
                <strong>{formatarReais(valorComTaxas(i))}</strong>
              </li>
            ))}
          </ul>
          <p className="mt-3 border-t border-borda pt-3 text-right text-lg">
            Total: <strong>{formatarReais(p.valor_total)}</strong>
          </p>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-bold">Dados</h2>
          <dl className="flex flex-col gap-2 text-sm">
            <Dado rotulo="Vendedor" valor={p.vendedor?.nome} />
            {p.contato_nome && (
              <Dado
                rotulo="A/C"
                valor={[p.contato_nome, p.contato_telefone, p.contato_email]
                  .filter(Boolean)
                  .join('\n')}
              />
            )}
            <Dado rotulo="Enviada em" valor={formatarData(p.data_envio)} />
            <Dado rotulo="Válida até" valor={formatarData(p.validade) || '—'} />
            {p.endereco && (
              <Dado
                rotulo="Endereço"
                valor={[
                  p.endereco.apelido,
                  `${p.endereco.logradouro}, ${p.endereco.numero ?? 's/n'}`,
                  `${p.endereco.cidade}/${p.endereco.uf}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            )}
            <Dado
              rotulo="Tipo"
              valor={
                p.tipo !== 'contrato'
                  ? 'Serviço avulso'
                  : p.contrato_modelo === 'completo'
                    ? 'Contrato completo (memorial descritivo)'
                    : 'Proposta de contrato'
              }
            />
            {p.tipo === 'contrato' && p.contrato_modelo !== 'completo' && <DadosContrato p={p} />}
            <Dado
              rotulo="Prazo de pagamento"
              valor={
                p.prazo_pagamento_dias != null
                  ? `${descreverPrazos(prazosDe(p))} após o serviço`
                  : 'Sem prazo'
              }
            />
            {p.condicao_pagamento && (
              <Dado
                rotulo="Forma de pagamento"
                valor={textoPagamento(null, p.condicao_pagamento, {
                  parcelas: p.cartao_parcelas,
                  juros: p.cartao_juros,
                }).replace(/\*\*/g, '')}
              />
            )}
            {p.acrescimo_fora_horario != null && (
              <Dado
                rotulo="Acréscimo fora do horário"
                valor={formatarReais(p.acrescimo_fora_horario)}
              />
            )}
            {p.texto_atendimento && (
              <Dado
                rotulo="Texto do atendimento fora do horário"
                valor={p.texto_atendimento.replace(/\*\*/g, '')}
              />
            )}
            <Dado
              rotulo="Pedido de compra"
              valor={
                p.tem_pedido_compra == null
                  ? 'Não informado'
                  : !p.tem_pedido_compra
                    ? 'Não tem'
                    : p.aguardando_pedido_compra
                      ? 'Aguardando o pedido de compra'
                      : `Nº ${p.pedido_compra}`
              }
            />
            {p.tem_pedido_compra && (
              <PedidoCompraAnexado clienteId={p.cliente_id} propostaId={p.id} />
            )}
            {p.observacoes && <Dado rotulo="Observações" valor={p.observacoes} />}
          </dl>
        </Card>
      </div>

      {p.status === 'aprovada' && <EnviarAoFinanceiro propostaId={p.id!} />}

      {p.status === 'aprovada' && <ServicosDaProposta p={p} />}

      <JanelaExecucao p={p} modo={janela} aoFechar={() => setJanela(null)} />

      <Card>
        <h2 className="mb-3 text-lg font-bold">Arquivos da proposta</h2>
        <ListaArquivos
          clienteId={p.cliente_id!}
          propostaId={p.id!}
          categoria="proposta"
          semCategorias={['pedido_compra']}
          textoVazio="O PDF é gerado pelo sistema (acima). Anexe aqui a versão assinada pelo cliente, se houver."
        />
        {p.tem_pedido_compra && (
          <>
            <h3 className="mt-5 mb-3 font-bold">Pedido de compra</h3>
            <ListaArquivos
              clienteId={p.cliente_id!}
              propostaId={p.id!}
              categoria="pedido_compra"
              filtrarPorCategoria
              textoVazio="Nenhum pedido de compra anexado."
            />
          </>
        )}
      </Card>
    </div>
  )
}

/** Valor do serviço: quantidade × valor + taxas adicionais. */
function valorComTaxas(i: PropostaCompleta['itens'][number]) {
  const base = Math.round(Number(i.quantidade) * Number(i.valor_unitario) * 100)
  const taxas = taxasDoItem(i.taxas_adicionais).reduce((s, t) => s + Math.round(t.valor * 100), 0)
  return (base + taxas) / 100
}

/** Valor do contrato (anual ou do período) e parcelas da proposta de contrato. */
function DadosContrato({ p }: { p: PropostaCompleta }) {
  const { total, parcelas, parcela } = valoresDoContrato(propostaGravadaParaBase(p))
  return (
    <>
      <Dado rotulo={rotuloValorContrato(parcelas)} valor={formatarReais(total)} />
      <Dado rotulo="Parcelas" valor={`${parcelas}× de ${formatarReais(parcela)}`} />
    </>
  )
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return (
    <div>
      <dt className="text-texto-suave">{rotulo}</dt>
      <dd className="font-semibold whitespace-pre-line">{valor || '—'}</dd>
    </div>
  )
}

/** Serviços que saíram desta proposta, e atalhos para registrar/agendar cada item. */
function ServicosDaProposta({ p }: { p: PropostaCompleta }) {
  const servicos = useServicos({ propostaId: p.id! })
  const contrato = useContratoDaProposta(p.id!, !!tipoContratual(p))
  const nomeCliente = p.cliente?.nome_fantasia || p.cliente?.nome || ''

  const linkNovo = (item: PropostaCompleta['itens'][number], status: 'agendado' | 'realizado') =>
    '/servicos/novo?' +
    new URLSearchParams({
      status,
      cliente: p.cliente_id!,
      cliente_nome: nomeCliente,
      proposta: p.id!,
      valor: String(valorComTaxas(item)),
      ...(item.tipo_servico_id ? { tipo: item.tipo_servico_id } : {}),
      ...(item.periodicidade_meses ? { periodicidade: String(item.periodicidade_meses) } : {}),
      ...(p.endereco_id ? { endereco: p.endereco_id } : {}),
    })

  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold">Serviços desta proposta</h2>
      <ul className="mb-4 flex flex-col gap-2">
        {p.itens.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-fundo-suave p-3"
          >
            <span className="font-semibold">{item.descricao}</span>
            <span className="flex gap-2">
              <Link
                to={linkNovo(item, 'agendado')}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-verde hover:bg-lima-claro"
              >
                <CalendarPlus className="size-4" aria-hidden /> Agendar
              </Link>
              <Link
                to={linkNovo(item, 'realizado')}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-verde hover:bg-lima-claro"
              >
                <Check className="size-4" aria-hidden /> Registrar feito
              </Link>
            </span>
          </li>
        ))}
      </ul>
      {contrato.data ? (
        <p className="mb-4 rounded-xl bg-lima-claro p-3 text-sm">
          {contrato.data.tipo === 'criado'
            ? 'Contrato lançado na ficha do cliente: '
            : `Aditivo de ${formatarReais(contrato.data.valorMensal)} por mês somado no contrato `}
          <Link
            to={`/contratos/${contrato.data.contrato.id}`}
            className="font-semibold text-verde underline"
          >
            {contrato.data.contrato.descricao}
          </Link>
          .
        </p>
      ) : (
        <p className="mb-4 text-sm">
          Serviço com mensalidade fixa?{' '}
          <Link
            to={
              '/contratos/novo?' +
              new URLSearchParams({
                cliente: p.cliente_id!,
                cliente_nome: nomeCliente,
                proposta: p.id!,
                descricao: p.itens[0]?.descricao ?? '',
                valor: String(p.valor_total ?? ''),
                ...(p.endereco_id ? { endereco: p.endereco_id } : {}),
              })
            }
            className="font-semibold text-verde underline"
          >
            Criar contrato a partir desta proposta
          </Link>
        </p>
      )}
      {servicos.data && servicos.data.length > 0 ? (
        <ListaServicos servicos={servicos.data} />
      ) : (
        <p className="text-sm text-texto-suave">
          Nenhum serviço registrado a partir desta proposta.
        </p>
      )}
    </Card>
  )
}
