import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Eye, EyeOff, Paperclip, Pin, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useFieldArray, useForm, useWatch, type UseFormReturn } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { AvisoRascunho } from '@/components/AvisoRascunho'
import { Aviso } from '@/components/ui/Aviso'
import { BotaoIcone } from '@/components/ui/BotaoIcone'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { SelectForm } from '@/components/ui/SelectForm'
import { ACCEPT, formatarTamanho, TAMANHO_MAXIMO } from '@/lib/arquivos'
import { hojeISO, somarDias } from '@/lib/datas'
import { formatarReais, lerValor, mascaraValor, valorParaCampo } from '@/lib/dinheiro'
import { formatarTelefone } from '@/lib/documentos'
import { juntarEmails } from '@/lib/emails'
import { mensagemDeErro } from '@/lib/erros'
import { useRascunhoFormulario } from '@/lib/rascunhoFormulario'
import { htmlParaTextoComTabela, MODELO_TABELA } from '@/lib/tabelaTexto'
import { UNIDADE } from '@/lib/unidade'
import { cn } from '@/lib/utils'

import { enviarArquivos } from '../arquivos/api'
import { ListaArquivos } from '../arquivos/ListaArquivos'
import { usePerfil } from '../auth/useAuth'
import { ligarProposta } from '../avaliacoes/avaliacaoApi'
import { equipeComercial, useCliente, useEquipe } from '../clientes/api'
import { ClienteSeletor, type ClienteEscolhido } from '../clientes/ClienteSeletor'
import { useTiposServico } from '../servicos/api'
import {
  useProposta,
  useSalvarProposta,
  useAnterioresDoCliente,
  type PagamentoFixo,
  type PropostaCompleta,
} from './api'
import { escreverExecucao, lerExecucao } from './execucao'
import { ligarPropostaAoVencimento } from './vencimentosApi'
import { introducaoContrato, textoContratoPadrao, textoTaxaContrato } from './contratual'
import {
  esquemaProposta,
  formParaBase,
  cobrancasDoTipo,
  itemNovo,
  propostaParaBanco,
  situacaoPedidoCompra,
  TAXA_VAZIA,
  totalDoItem,
  totalDosItens,
  type FormItem,
  type FormProposta,
} from './esquema'
import {
  assuntoDosItens,
  COBRANCAS,
  FREQUENCIAS,
  introducaoPadrao,
  SEM_INTRODUCAO,
  MODELOS,
  modeloDe,
  recursosDoModelo,
  valorFrequencia,
  ehCartao,
  ehNoContrato,
  ehPix,
  descreverPrazos,
  lerPrazos,
  prazosDe,
  prazosParaCampo,
  textoAtendimento,
  type ChaveModelo,
} from './modelos'
import { rotuloValorContrato, valoresDoContrato, valorAnualDosItens } from './pdf/dadosPdf'
import { PreviaPdf } from '@/components/PreviaPdf'
import { pdfDaProposta, taxasDoItem, useVendedorPdf } from './pdf/usoPdf'

/** /propostas/nova e /propostas/:id/editar */
export function PropostaFormPage() {
  const { id } = useParams()
  const proposta = useProposta(id)
  if (!id) return <Formulario />
  if (proposta.isPending) return <Carregando />
  if (!proposta.data) return <Aviso tipo="erro">Proposta não encontrada.</Aviso>
  return <Formulario proposta={proposta.data} />
}

const VALIDADE_PADRAO_DIAS = 15

const sem = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

function valoresIniciais(
  proposta: PropostaCompleta | undefined,
  parametros: URLSearchParams,
  vendedorId: string,
): FormProposta {
  if (proposta) {
    return {
      tipo: proposta.tipo === 'contrato' ? 'contrato' : 'avulsa',
      contrato_valor_anual:
        proposta.contrato_valor_anual == null
          ? ''
          : valorParaCampo(Number(proposta.contrato_valor_anual)),
      contrato_parcelas: proposta.contrato_parcelas?.toString() ?? '12',
      contrato_modelo: proposta.contrato_modelo === 'completo' ? 'completo' : 'tradicional',
      cliente_id: proposta.cliente_id!,
      cliente_nome: proposta.cliente?.nome_fantasia || proposta.cliente?.nome || '',
      endereco_id: proposta.endereco_id ?? '',
      vendedor_id: proposta.vendedor_id!,
      data_envio: proposta.data_envio!,
      validade: proposta.validade ?? '',
      contato_nome: proposta.contato_nome ?? '',
      contato_telefone: proposta.contato_telefone ?? '',
      contato_email: proposta.contato_email ?? '',
      observacao_destaque: proposta.observacao_destaque ?? '',
      introducao: proposta.introducao ?? '',
      prazo_pagamento_dias: prazosParaCampo(proposta),
      condicao_pagamento: proposta.condicao_pagamento ?? '',
      cartao_parcelas: proposta.cartao_parcelas?.toString() ?? '',
      pagamento_fixo: proposta.pagamento_fixo ?? false,
      cartao_juros: proposta.cartao_juros ?? false,
      acrescimo_fora_horario:
        proposta.acrescimo_fora_horario == null
          ? ''
          : valorParaCampo(Number(proposta.acrescimo_fora_horario)),
      texto_atendimento: proposta.texto_atendimento ?? '',
      custos_detalhados: proposta.custos_detalhados ?? true,
      pedido_compra_situacao: situacaoPedidoCompra(proposta),
      pedido_compra: proposta.pedido_compra ?? '',
      observacoes: proposta.observacoes ?? '',
      itens: proposta.itens.map((i) => ({
        modelo: i.modelo ?? '',
        tipo_servico_id: i.tipo_servico_id ?? '',
        titulo: i.titulo ?? '',
        escopo: i.escopo ?? '',
        metodologia: i.metodologia ?? '',
        recursos: i.recursos ?? '',
        descricao: i.descricao,
        quantidade: String(i.quantidade).replace('.', ','),
        valor_unitario: valorParaCampo(i.valor_unitario),
        periodicidade_meses: valorFrequencia(i.periodicidade_meses, i.frequencia),
        cobranca: (i.cobranca as FormItem['cobranca']) ?? 'unica',
        taxas_adicionais: taxasDoItem(i.taxas_adicionais).map((t) => ({
          descricao: t.descricao,
          valor: valorParaCampo(t.valor),
        })),
        texto_contrato: i.texto_contrato ?? '',
      })),
    }
  }
  const hoje = hojeISO()
  const tipoInicial = parametros.get('tipo') === 'contrato' ? 'contrato' : 'avulsa'
  return {
    tipo: tipoInicial,
    contrato_valor_anual: '',
    contrato_parcelas: '12',
    contrato_modelo: 'tradicional',
    cliente_id: parametros.get('cliente') ?? '',
    cliente_nome: parametros.get('cliente_nome') ?? '',
    endereco_id: parametros.get('unidade') ?? '',
    vendedor_id: vendedorId,
    data_envio: hoje,
    validade: somarDias(hoje, VALIDADE_PADRAO_DIAS),
    contato_nome: '',
    contato_telefone: '',
    contato_email: '',
    observacao_destaque: '',
    introducao: '',
    prazo_pagamento_dias: '28',
    condicao_pagamento: 'boleto bancário',
    cartao_parcelas: '',
    cartao_juros: false,
    pagamento_fixo: false,
    acrescimo_fora_horario: valorParaCampo(UNIDADE.proposta.acrescimoPadrao),
    texto_atendimento: '',
    custos_detalhados: true,
    pedido_compra_situacao: '',
    pedido_compra: '',
    observacoes: '',
    itens: [itemNovo(tipoInicial)],
  }
}

function Formulario({ proposta }: { proposta?: PropostaCompleta }) {
  const editando = !!proposta
  const perfil = usePerfil()
  const navegar = useNavigate()
  const [parametros] = useSearchParams()
  const tipos = useTiposServico()
  const equipe = useEquipe()
  const salvar = useSalvarProposta()
  const ehVendedor = perfil.papel === 'vendedor'
  const [mostrarPrevia, setMostrarPrevia] = useState(true)
  // Pedido de compra escolhido numa proposta nova: sobe depois de salvar (ainda não há id).
  const [pedidosAnexar, setPedidosAnexar] = useState<File[]>([])

  const form = useForm<FormProposta>({
    resolver: zodResolver(esquemaProposta),
    defaultValues: valoresIniciais(
      proposta,
      parametros,
      ehVendedor ? perfil.id : (parametros.get('vendedor') ?? ''),
    ),
  })
  const { errors, isSubmitting } = form.formState
  const itens = useFieldArray({ control: form.control, name: 'itens' })
  const valores = useWatch({ control: form.control }) as FormProposta
  const { cliente_id: clienteId, cliente_nome: clienteNome, vendedor_id: vendedorId } = valores

  const cliente = useCliente(clienteId)
  const vendedor = useVendedorPdf(vendedorId)
  const enderecos = cliente.data?.enderecos ?? []
  const comerciais = equipeComercial(equipe.data)
  const total = totalDosItens(valores.itens ?? [])

  // Cliente escolhido (proposta nova): puxa o pagamento fixo do cliente (se houver)
  // e o "A/C" da última proposta dele; sem proposta anterior, o contato principal
  // do cadastro. Roda uma vez por cliente escolhido e não altera o cadastro.
  const anteriores = useAnterioresDoCliente(clienteId, proposta?.id ?? undefined)
  // O prazo fixo do cadastro do cliente vale mais que o "fixar" das propostas anteriores.
  const prazosCadastro =
    cliente.data?.id === clienteId ? (cliente.data?.prazos_pagamento_fixo ?? null) : null
  const fixoCadastro: PagamentoFixo | null = prazosCadastro?.length
    ? {
        prazo_pagamento_dias: prazosCadastro[0],
        prazos_pagamento: prazosCadastro.length > 1 ? prazosCadastro : null,
        condicao_pagamento: cliente.data?.condicao_pagamento_fixa ?? 'boleto bancário',
        cartao_parcelas: null,
        cartao_juros: null,
      }
    : null
  const pagamentoFixo = fixoCadastro ?? anteriores.data?.fixo ?? null
  const preenchidoPara = useRef<string | null>(null)
  // Proposta em andamento: sair para ver outra tela e voltar não perde o que foi digitado.
  const rascunho = useRascunhoFormulario({
    chave: `${proposta ? `proposta:${proposta.id}` : `proposta-nova:${parametros.toString()}`}:${perfil.id}`,
    formularios: { proposta: form },
    // O que voltou já tem o pagamento e o contato: não preenche de novo pelo cliente.
    aoRestaurar: () => {
      preenchidoPara.current = form.getValues('cliente_id') || null
    },
  })
  useEffect(() => {
    const c = cliente.data
    if (!c || editando || c.id !== clienteId || anteriores.isPending) return
    if (preenchidoPara.current === c.id) return
    preenchidoPara.current = c.id
    const { fixo: fixoProposta, contato: ultimo } = anteriores.data ?? {}
    const fixo = fixoCadastro ?? fixoProposta

    form.setValue('prazo_pagamento_dias', fixo ? prazosParaCampo(fixo) : '28')
    form.setValue('condicao_pagamento', fixo?.condicao_pagamento ?? 'boleto bancário')
    form.setValue('cartao_parcelas', fixo?.cartao_parcelas?.toString() ?? '')
    form.setValue('cartao_juros', fixo?.cartao_juros ?? false)
    form.setValue('pagamento_fixo', !!fixo)

    const { contato_nome, contato_telefone, contato_email } = form.getValues()
    if (contato_nome || contato_telefone || contato_email) return
    if (ultimo && (ultimo.contato_nome || ultimo.contato_telefone || ultimo.contato_email)) {
      form.setValue('contato_nome', ultimo.contato_nome ?? '')
      form.setValue('contato_telefone', ultimo.contato_telefone ?? '')
      form.setValue('contato_email', ultimo.contato_email ?? '')
      return
    }
    const contato = c.contatos_cliente?.[0]
    const tratamento = contato?.nome
      ? `${contato.nome}${contato.cargo ? ` - ${contato.cargo}` : ''}`
      : ''
    form.setValue('contato_nome', tratamento)
    form.setValue(
      'contato_telefone',
      formatarTelefone(contato?.telefone || c.whatsapp || c.telefone) || '',
    )
    form.setValue(
      'contato_email',
      contato?.email || juntarEmails([c.email, ...(c.emails_extras ?? [])]),
    )
    // fixoCadastro vem de cliente.data (já na lista).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cliente.data, clienteId, editando, form, anteriores.isPending, anteriores.data])

  function aoEscolherCliente(c: ClienteEscolhido | null) {
    preenchidoPara.current = null
    form.setValue('cliente_id', c?.id ?? '', { shouldValidate: !!c })
    form.setValue('cliente_nome', c?.nome ?? '')
    form.setValue('endereco_id', '')
    form.setValue('contato_nome', '')
    form.setValue('contato_telefone', '')
    form.setValue('contato_email', '')
    if (!ehVendedor && c?.vendedorId && comerciais.some((p) => p.id === c.vendedorId)) {
      form.setValue('vendedor_id', c.vendedorId, { shouldValidate: true })
    }
  }

  async function enviar(dados: FormProposta) {
    try {
      const { dados: propostaDados, itens: itensBanco } = propostaParaBanco(dados)
      const idSalvo = await salvar.mutateAsync({
        id: proposta?.id ?? undefined,
        dados: propostaDados,
        itens: itensBanco,
      })
      // Proposta feita a partir de uma O.S de avaliação: fica ligada a ela.
      const avaliacaoId = !proposta && parametros.get('avaliacao')
      if (avaliacaoId) {
        await ligarProposta(avaliacaoId, idSalvo).catch(() => undefined)
      }
      // Proposta de renovação feita na aba Vencimentos: fica ligada ao vencimento.
      const vencimentoId = !proposta && parametros.get('vencimento')
      if (vencimentoId) {
        await ligarPropostaAoVencimento(vencimentoId, idSalvo).catch(() => undefined)
      }
      if (!proposta && dados.pedido_compra_situacao === 'sim' && pedidosAnexar.length) {
        try {
          await enviarArquivos(
            { clienteId: dados.cliente_id, propostaId: idSalvo },
            pedidosAnexar,
            'pedido_compra',
          )
        } catch (e) {
          window.alert(
            `A proposta foi salva, mas o pedido de compra não foi anexado: ${mensagemDeErro(e)}

` + 'Anexe de novo em "Arquivos da proposta".',
          )
        }
      }
      rascunho.encerrar()
      navegar(`/propostas/${idSalvo}?salva=1`, { replace: true })
    } catch (erro) {
      form.setError('root', { message: mensagemDeErro(erro) })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const nomeApresentacao = cliente.data?.nome_fantasia || cliente.data?.nome || clienteNome
  const base = formParaBase(valores, proposta?.numero)
  const contrato = valores.tipo === 'contrato'
  const completo = contrato && valores.contrato_modelo === 'completo'
  const contratoCalculado = valoresDoContrato(base)

  const chavePrevia = JSON.stringify([base, cliente.data?.id, valores.endereco_id, vendedor.data])

  return (
    <div className="flex flex-col gap-5">
      <Link
        to={editando ? `/propostas/${proposta.id}` : '/propostas'}
        className="inline-flex items-center gap-1 self-start text-sm font-semibold text-verde"
      >
        <ArrowLeft className="size-4" aria-hidden /> Voltar
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {editando ? `Editar proposta ${proposta.numero}` : 'Nova proposta'}
        </h1>
        <Button variante="fantasma" onClick={() => setMostrarPrevia((v) => !v)}>
          {mostrarPrevia ? (
            <EyeOff className="size-5" aria-hidden />
          ) : (
            <Eye className="size-5" aria-hidden />
          )}
          {mostrarPrevia ? 'Esconder prévia' : 'Mostrar prévia'}
        </Button>
      </div>

      <AvisoRascunho
        salvoEm={rascunho.restaurado}
        aoDescartar={rascunho.descartar}
        oQue={editando ? 'Alteração em andamento' : 'Proposta em andamento'}
      />
      {errors.root && <Aviso tipo="erro">{errors.root.message}</Aviso>}

      <div className={mostrarPrevia ? 'grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : ''}>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex min-w-0 flex-col gap-5"
        >
          {/* ---- Avulso ou contrato ---- */}
          <Card className="flex flex-col gap-3">
            <h2 className="font-bold">Tipo de proposta</h2>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de proposta">
              {(
                [
                  ['avulsa', 'Serviço avulso', 'Valor do serviço, pago uma vez.'],
                  [
                    'contrato',
                    'Contrato',
                    'Valor do período (12 meses ou menos), pago em parcelas mensais.',
                  ],
                ] as const
              ).map(([valor, nome, dica]) => {
                const marcado = valores.tipo === valor
                return (
                  <button
                    key={valor}
                    type="button"
                    role="radio"
                    aria-checked={marcado}
                    onClick={() => {
                      if (valores.tipo === valor) return
                      form.setValue('tipo', valor, { shouldDirty: true })
                      // Contrato é pago por mês: os serviços passam para "Por mês" (e voltam).
                      form.setValue('itens', cobrancasDoTipo(form.getValues('itens'), valor), {
                        shouldDirty: true,
                      })
                    }}
                    className={`min-h-11 rounded-xl border-2 p-3 text-left ${
                      marcado
                        ? 'border-verde bg-lima-claro text-verde-escuro'
                        : 'border-borda hover:border-verde'
                    }`}
                  >
                    <strong className="block">{nome}</strong>
                    <span className="text-sm text-texto-suave">{dica}</span>
                  </button>
                )
              })}
            </div>
            {contrato && (
              <div
                className="grid grid-cols-2 gap-2"
                role="radiogroup"
                aria-label="Modelo da proposta de contrato"
              >
                {(
                  [
                    [
                      'tradicional',
                      'Proposta tradicional',
                      'O modelo de sempre, com o valor do contrato.',
                    ],
                    [
                      'completo',
                      'Proposta contratual completa',
                      'Memorial descritivo: texto técnico de cada serviço e valor mensal.',
                    ],
                  ] as const
                ).map(([valor, nome, dica]) => {
                  const marcado = valores.contrato_modelo === valor
                  return (
                    <button
                      key={valor}
                      type="button"
                      role="radio"
                      aria-checked={marcado}
                      onClick={() => form.setValue('contrato_modelo', valor, { shouldDirty: true })}
                      className={`min-h-11 rounded-xl border p-3 text-left text-sm ${
                        marcado
                          ? 'border-verde bg-lima-claro text-verde-escuro'
                          : 'border-borda hover:border-verde'
                      }`}
                    >
                      <strong className="block">{nome}</strong>
                      <span className="text-texto-suave">{dica}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </Card>

          {/* ---- Cliente ---- */}
          <Card className="grid gap-4 sm:grid-cols-2">
            <h2 className="font-bold sm:col-span-2">Cliente</h2>
            <Campo
              rotulo="Cliente"
              htmlFor="cliente"
              obrigatorio
              erro={errors.cliente_id?.message}
              className="sm:col-span-2"
            >
              {editando ? (
                <p className="flex min-h-11 items-center font-semibold">{clienteNome}</p>
              ) : (
                <ClienteSeletor
                  id="cliente"
                  valor={clienteId ? { id: clienteId, nome: clienteNome } : null}
                  aoMudar={aoEscolherCliente}
                />
              )}
            </Campo>

            {enderecos.length > 1 && (
              <Campo
                rotulo="Endereço / unidade"
                htmlFor="endereco"
                className="sm:col-span-2"
                dica="Vai no PDF, embaixo do nome do cliente."
              >
                <SelectForm id="endereco" control={form.control} name="endereco_id">
                  <option value="">Endereço principal</option>
                  {enderecos.map((e) => (
                    <option key={e.id} value={e.id}>
                      {[e.apelido, `${e.logradouro}, ${e.numero ?? 's/n'}`, e.cidade]
                        .filter(Boolean)
                        .join(' · ')}
                    </option>
                  ))}
                </SelectForm>
              </Campo>
            )}

            <Campo rotulo="A/C (contato)" htmlFor="contato_nome" dica="Ex.: Sra. Camila - Compras">
              <Input id="contato_nome" {...form.register('contato_nome')} />
            </Campo>
            <Campo rotulo="Telefone do contato" htmlFor="contato_telefone">
              <Input id="contato_telefone" inputMode="tel" {...form.register('contato_telefone')} />
            </Campo>
            <Campo
              rotulo="E-mail do contato"
              htmlFor="contato_email"
              className="sm:col-span-2"
              dica="Mais de um? Separe com ponto e vírgula."
            >
              <Input id="contato_email" {...form.register('contato_email')} />
            </Campo>

            <Campo
              rotulo="Vendedor"
              htmlFor="vendedor"
              obrigatorio
              erro={errors.vendedor_id?.message}
            >
              {ehVendedor ? (
                <p className="flex min-h-11 items-center">{perfil.nome}</p>
              ) : (
                <SelectForm id="vendedor" control={form.control} name="vendedor_id">
                  <option value="">Escolha…</option>
                  {comerciais.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </SelectForm>
              )}
            </Campo>
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="Data" htmlFor="data_envio" erro={errors.data_envio?.message}>
                <Input id="data_envio" type="date" {...form.register('data_envio')} />
              </Campo>
              <Campo rotulo="Válida até" htmlFor="validade" erro={errors.validade?.message}>
                <Input id="validade" type="date" {...form.register('validade')} />
              </Campo>
            </div>
          </Card>

          {/* ---- Serviços ---- */}
          <Card className="flex flex-col gap-4">
            <div>
              <h2 className="font-bold">Serviços</h2>
              <p className="text-sm text-texto-suave">
                Escolha o serviço e o texto do modelo já entra. Ajuste o que precisar: linha
                começando com “-” vira marcador e **assim** sai em negrito.
              </p>
            </div>
            {errors.itens?.root?.message && <Aviso tipo="erro">{errors.itens.root.message}</Aviso>}
            {errors.itens?.message && <Aviso tipo="erro">{errors.itens.message}</Aviso>}

            {itens.fields.map((campo, i) => (
              <ItemServico
                key={campo.id}
                form={form}
                i={i}
                tipos={tipos.data ?? []}
                podeRemover={itens.fields.length > 1}
                remover={() => itens.remove(i)}
                completo={completo}
              />
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button variante="secundario" onClick={() => itens.append(itemNovo(valores.tipo))}>
                <Plus className="size-4" aria-hidden /> Adicionar outro serviço
              </Button>
              {contrato ? (
                <SomaDoContrato
                  porMes={totalMensal(valores.itens ?? [])}
                  somaNoAno={valorAnualDosItens(base.itens, contratoCalculado.parcelas)}
                  {...contratoCalculado}
                  informado={!!valores.contrato_valor_anual?.trim()}
                />
              ) : (
                <p className="text-lg">
                  Total: <strong>{formatarReais(total)}</strong>
                </p>
              )}
            </div>
          </Card>

          {/* ---- Textos e custos ---- */}
          <Card className="grid gap-4 sm:grid-cols-2">
            <h2 className="font-bold sm:col-span-2">Apresentação e custos</h2>
            {completo && (
              <div className="grid gap-4 rounded-xl bg-fundo-suave p-3 sm:col-span-2 sm:grid-cols-2">
                <p className="text-sm sm:col-span-2">
                  <strong>Contrato completo:</strong> o PDF sai como memorial descritivo, com o
                  texto técnico de cada serviço, atendimento, corpo técnico e o investimento com o
                  valor de cada serviço (use a cobrança “Por mês” nos serviços mensais).
                </p>
                <Campo
                  rotulo="Período do contrato (meses)"
                  htmlFor="parcelas"
                  erro={errors.contrato_parcelas?.message}
                >
                  <Input
                    id="parcelas"
                    inputMode="numeric"
                    {...form.register('contrato_parcelas')}
                  />
                </Campo>
              </div>
            )}
            {contrato && !completo && (
              <div className="grid gap-4 rounded-xl bg-fundo-suave p-3 sm:col-span-2 sm:grid-cols-2">
                <p className="text-sm sm:col-span-2">
                  <strong>Contrato:</strong> o PDF mostra o valor do contrato, os serviços que ele
                  contempla (com a frequência) e as parcelas mensais. Uma parcela por mês: 12 =
                  contrato anual; para um contrato mais curto, ponha os meses (ex.: 6).
                </p>
                <Campo
                  rotulo="Período do contrato (meses)"
                  htmlFor="parcelas"
                  erro={errors.contrato_parcelas?.message}
                  dica={`${contratoCalculado.parcelas}× de ${formatarReais(contratoCalculado.parcela)}`}
                >
                  <Input
                    id="parcelas"
                    inputMode="numeric"
                    {...form.register('contrato_parcelas')}
                  />
                </Campo>
                <CampoValor
                  form={form}
                  nome="contrato_valor_anual"
                  rotulo={`${rotuloValorContrato(contratoCalculado.parcelas)} (R$)`}
                  placeholder={valorParaCampo(
                    valorAnualDosItens(base.itens, contratoCalculado.parcelas),
                  )}
                  dica="Em branco: a soma dos serviços no período (o valor em cinza)."
                  erro={errors.contrato_valor_anual?.message}
                />
              </div>
            )}
            <Campo
              rotulo="Observação em destaque (opcional)"
              htmlFor="observacao_destaque"
              className="sm:col-span-2"
              dica="Sai em negrito no começo da proposta, logo abaixo dos dados do cliente e antes da apresentação. Em branco, não aparece."
            >
              <Textarea
                id="observacao_destaque"
                rows={2}
                className="font-semibold"
                {...form.register('observacao_destaque')}
              />
            </Campo>
            {valores.introducao?.trim() === SEM_INTRODUCAO ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-borda p-3 sm:col-span-2">
                <p className="text-sm text-texto-suave">
                  <strong className="text-texto">Apresentação removida.</strong> A proposta começa
                  direto nos serviços.
                </p>
                <Button
                  variante="fantasma"
                  onClick={() => form.setValue('introducao', '', { shouldDirty: true })}
                >
                  <RotateCcw className="size-4" aria-hidden /> Mostrar apresentação
                </Button>
              </div>
            ) : (
              <Campo
                rotulo="Apresentação"
                htmlFor="introducao"
                className="sm:col-span-2"
                dica="Em branco, vai o texto padrão (o que aparece aqui dentro, em cinza)."
              >
                <Textarea
                  id="introducao"
                  rows={4}
                  placeholder={(completo
                    ? introducaoContrato(nomeApresentacao || '...')
                    : introducaoPadrao(
                        nomeApresentacao || '...',
                        assuntoDosItens(valores.itens ?? []),
                      )
                  ).replace(/\*\*/g, '')}
                  {...form.register('introducao')}
                />
                <Button
                  variante="fantasma"
                  className="mt-1 self-start text-perigo"
                  onClick={() => form.setValue('introducao', SEM_INTRODUCAO, { shouldDirty: true })}
                >
                  <Trash2 className="size-4" aria-hidden /> Remover apresentação
                </Button>
              </Campo>
            )}
            <CamposPagamento
              form={form}
              fixo={pagamentoFixo}
              doCadastro={!!fixoCadastro}
              temCliente={!!clienteId}
            />
            <CampoValor
              form={form}
              nome="acrescimo_fora_horario"
              rotulo="Acréscimo fora do horário (R$)"
              dica="Após as 18h, fins de semana, feriados e deslocamento sem êxito. Em branco: sem acréscimo."
              erro={errors.acrescimo_fora_horario?.message}
            />
            <label className="flex items-center gap-3 self-center rounded-xl border border-borda p-3">
              <input
                type="checkbox"
                className="size-5 accent-verde"
                {...form.register('custos_detalhados')}
              />
              <span className="text-sm">
                <strong>Mostrar o valor de cada serviço</strong>
                <br />
                <span className="text-texto-suave">Desmarcado, o PDF mostra só o total.</span>
              </span>
            </label>
            <TextoAtendimento form={form} completo={completo} />
            <Campo
              rotulo="Observações (vão nos custos)"
              htmlFor="obs"
              className="sm:col-span-2"
              dica="Ex.: **Obs.:** valores considerando a execução dos serviços em conjunto."
            >
              <Textarea id="obs" rows={3} {...form.register('observacoes')} />
            </Campo>
          </Card>

          <PedidoDeCompra
            form={form}
            clienteId={proposta?.cliente_id ?? null}
            propostaId={proposta?.id ?? null}
            anexar={pedidosAnexar}
            aoAnexar={setPedidosAnexar}
          />

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link
              to={editando ? `/propostas/${proposta.id}` : '/propostas'}
              className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold text-verde-escuro hover:bg-lima-claro"
            >
              Cancelar
            </Link>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando…' : editando ? 'Salvar alterações' : 'Salvar e gerar PDF'}
            </Button>
          </div>
        </form>

        {mostrarPrevia && (
          <aside className="h-[80vh] min-w-0 xl:sticky xl:top-4 xl:h-[calc(100vh-2rem)]">
            <PreviaPdf
              chave={chavePrevia}
              gerar={() => pdfDaProposta(base, cliente.data, valores.endereco_id, vendedor.data)}
            />
          </aside>
        )}
      </div>
    </div>
  )
}

// -----------------------------------------------------------------------------
// Contrato: quanto fica por mês e no ano
// -----------------------------------------------------------------------------

/** Soma dos serviços cobrados "Por mês". */
function totalMensal(itens: FormItem[]) {
  return totalDosItens(itens.filter((i) => i.cobranca === 'mensal'))
}

function SomaDoContrato({
  porMes,
  somaNoAno,
  total,
  parcelas,
  parcela,
  informado,
}: {
  porMes: number
  somaNoAno: number
  total: number
  parcelas: number
  parcela: number
  informado: boolean
}) {
  return (
    <div className="flex flex-col items-end gap-0.5 text-right">
      {porMes > 0 && (
        <p className="text-sm text-texto-suave">
          Serviços por mês: <strong>{formatarReais(porMes)}</strong>
        </p>
      )}
      <p className="text-lg">
        {parcelas === 12
          ? 'No ano'
          : `No contrato (${parcelas} ${parcelas === 1 ? 'mês' : 'meses'})`}
        : <strong>{formatarReais(total)}</strong>
      </p>
      <p className="text-sm text-texto-suave">
        {parcelas}× de {formatarReais(parcela)}
        {informado && Math.abs(total - somaNoAno) >= 0.01 && (
          <> · soma dos serviços: {formatarReais(somaNoAno)}</>
        )}
      </p>
    </div>
  )
}

/** Arquivos escolhidos numa proposta nova: ficam aqui e sobem depois de salvar. */
function AnexarAoSalvar({
  arquivos,
  aoMudar,
}: {
  arquivos: File[]
  aoMudar: (arquivos: File[]) => void
}) {
  const campo = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  return (
    <>
      {arquivos.length > 0 && (
        <ul className="flex flex-col gap-1">
          {arquivos.map((a, i) => (
            <li
              key={`${a.name}-${i}`}
              className="flex items-center gap-2 rounded-lg border border-borda px-2 py-1"
            >
              <Paperclip className="size-4 shrink-0 text-verde" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{a.name}</span>
              <span className="text-xs text-texto-suave">{formatarTamanho(a.size)}</span>
              <BotaoIcone
                rotulo={`Tirar ${a.name}`}
                onClick={() => aoMudar(arquivos.filter((_, j) => j !== i))}
              >
                <X className="size-4" />
              </BotaoIcone>
            </li>
          ))}
        </ul>
      )}
      {erro && <p className="text-sm font-semibold text-perigo">{erro}</p>}
      <input
        ref={campo}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        id="anexar-pedido-compra"
        onChange={(e) => {
          const lista = [...(e.target.files ?? [])]
          e.target.value = ''
          // Fotos grandes são reduzidas no envio; só barra aqui o que não tem como caber.
          const grande = lista.find((f) => f.size > TAMANHO_MAXIMO && !f.type.startsWith('image/'))
          setErro(grande ? `“${grande.name}” passa de 20 MB.` : null)
          aoMudar([...arquivos, ...lista.filter((f) => f !== grande)])
        }}
      />
      <Button variante="secundario" className="self-start" onClick={() => campo.current?.click()}>
        <Paperclip className="size-4" aria-hidden /> Escolher arquivo do pedido
      </Button>
      {arquivos.length > 0 && (
        <p className="text-xs text-texto-suave">O pedido é anexado quando a proposta for salva.</p>
      )}
    </>
  )
}

// -----------------------------------------------------------------------------
// Pedido de compra: o vendedor responde antes de salvar
// -----------------------------------------------------------------------------

/**
 * "O cliente tem pedido de compra?" em destaque, junto do botão de salvar. Com
 * pedido, o número já entra aqui ou fica "Aguardando o pedido de compra". A O.S
 * feita a partir da proposta já nasce com essa resposta na conferência.
 */
function PedidoDeCompra({
  form,
  clienteId,
  propostaId,
  anexar,
  aoAnexar,
}: {
  form: UseFormReturn<FormProposta>
  /** Proposta já salva: o anexo sobe na hora. */
  clienteId: string | null
  propostaId: string | null
  /** Proposta nova: arquivos escolhidos que sobem ao salvar. */
  anexar: File[]
  aoAnexar: (arquivos: File[]) => void
}) {
  const situacao = useWatch({ control: form.control, name: 'pedido_compra_situacao' })
  const erros = form.formState.errors
  const mudar = { shouldDirty: true, shouldValidate: form.formState.isSubmitted }
  const escolher = (v: FormProposta['pedido_compra_situacao']) =>
    form.setValue('pedido_compra_situacao', v, mudar)
  const tem = situacao === 'sim' || situacao === 'aguardando'
  const botao = (ativo: boolean) =>
    cn(
      'min-h-11 rounded-xl border-2 px-4 font-bold',
      ativo ? 'border-alerta bg-alerta text-white' : 'border-alerta/40 bg-white text-alerta',
    )

  return (
    <Card
      className={cn(
        'flex flex-col gap-3 border-2',
        situacao === '' ? 'border-alerta bg-amber-50' : 'border-alerta/40 bg-amber-50/50',
      )}
    >
      <p id="pedido-compra-pergunta" className="text-base font-bold text-alerta">
        O cliente tem pedido de compra? *
      </p>
      <div role="group" aria-labelledby="pedido-compra-pergunta" className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={tem}
          className={botao(tem)}
          onClick={() => escolher(situacao === 'aguardando' ? 'aguardando' : 'sim')}
        >
          Sim, tem pedido de compra
        </button>
        <button
          type="button"
          aria-pressed={situacao === 'nao'}
          className={botao(situacao === 'nao')}
          onClick={() => escolher('nao')}
        >
          Não tem
        </button>
      </div>
      {erros.pedido_compra_situacao && (
        <p className="text-sm font-semibold text-perigo">{erros.pedido_compra_situacao.message}</p>
      )}
      {tem && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Campo
            rotulo="Número do pedido de compra"
            htmlFor="pedido_compra"
            className="flex-1"
            erro={situacao === 'sim' ? erros.pedido_compra?.message : undefined}
          >
            <Input
              id="pedido_compra"
              maxLength={60}
              disabled={situacao === 'aguardando'}
              placeholder={
                situacao === 'aguardando' ? 'Aguardando o cliente mandar' : 'Ex.: PC 4512'
              }
              {...form.register('pedido_compra')}
            />
          </Campo>
          <label className="flex min-h-11 items-center gap-2 rounded-xl border border-borda bg-white px-3">
            <input
              type="checkbox"
              className="size-5 accent-verde"
              checked={situacao === 'aguardando'}
              onChange={(e) => {
                if (e.target.checked) form.setValue('pedido_compra', '', mudar)
                escolher(e.target.checked ? 'aguardando' : 'sim')
              }}
            />
            <span className="text-sm font-semibold">Aguardando o pedido de compra</span>
          </label>
        </div>
      )}
      {situacao === 'sim' && (
        <div className="flex flex-col gap-2 rounded-xl border border-borda bg-white p-3">
          <p className="text-sm font-bold">Anexar o pedido de compra (opcional)</p>
          {clienteId && propostaId ? (
            <ListaArquivos
              clienteId={clienteId}
              propostaId={propostaId}
              categoria="pedido_compra"
              filtrarPorCategoria
              textoVazio="Nenhum pedido anexado."
            />
          ) : (
            <AnexarAoSalvar arquivos={anexar} aoMudar={aoAnexar} />
          )}
          <p className="text-xs text-texto-suave">
            O financeiro vê o pedido anexado junto do número na hora de emitir a nota.
          </p>
        </div>
      )}
      {tem && (
        <p className="text-sm text-texto-suave">
          A O.S desta proposta já vai para o financeiro com essa resposta. Chegou o número depois?
          Edite a proposta e preencha: as O.S que aguardavam recebem o número.
        </p>
      )}
    </Card>
  )
}

// -----------------------------------------------------------------------------
// Um serviço da proposta
// -----------------------------------------------------------------------------

type Tipo = { id: string; nome: string; ativo: boolean }

function ItemServico({
  form,
  i,
  tipos,
  podeRemover,
  remover,
  completo,
}: {
  form: UseFormReturn<FormProposta>
  i: number
  tipos: Tipo[]
  podeRemover: boolean
  remover: () => void
  completo: boolean
}) {
  const erro = form.formState.errors.itens?.[i]
  const modeloAtual = useWatch({ control: form.control, name: `itens.${i}.modelo` })
  const [textosAbertos, setTextosAbertos] = useState(false)
  /** Cobrado por unidade (ex.: armadilha luminosa): quantidade e valor de cada uma. */
  const porUnidade = modeloDe(modeloAtual)?.porUnidade

  function textosDoModelo(chave: string) {
    const m = modeloDe(chave)
    if (!m) return null
    return {
      titulo: m.titulo,
      escopo: m.escopo,
      metodologia: m.metodologia,
      recursos: recursosDoModelo(m),
      descricao: m.descricao,
    }
  }

  /** Troca o modelo: substitui só o texto que ainda é o padrão do modelo anterior (ou vazio). */
  function trocarModelo(nova: string, anterior: string) {
    const novo = textosDoModelo(nova)
    const velho = textosDoModelo(anterior)
    const m = modeloDe(nova)
    if (!novo || !m) return
    for (const campo of ['titulo', 'escopo', 'metodologia', 'recursos', 'descricao'] as const) {
      const atual = form.getValues(`itens.${i}.${campo}`)
      if (!atual.trim() || (velho && atual === velho[campo])) {
        form.setValue(`itens.${i}.${campo}`, novo[campo], {
          shouldValidate: campo === 'descricao' && !!novo[campo],
        })
      }
    }
    const tipo = m.tipo ? tipos.find((t) => sem(t.nome) === sem(m.tipo!)) : undefined
    form.setValue(`itens.${i}.tipo_servico_id`, tipo?.id ?? '')
    if (!form.getValues(`itens.${i}.periodicidade_meses`) && m.periodicidade)
      form.setValue(`itens.${i}.periodicidade_meses`, String(m.periodicidade))
    // Ex.: armadilha luminosa já vem cobrada por mês.
    if (m.cobranca) form.setValue(`itens.${i}.cobranca`, m.cobranca)
  }

  function restaurarTextos() {
    const t = textosDoModelo(modeloAtual)
    if (!t) return
    if (!window.confirm('Voltar metodologia e recursos para o texto padrão do modelo?')) return
    form.setValue(`itens.${i}.metodologia`, t.metodologia)
    form.setValue(`itens.${i}.recursos`, t.recursos)
  }

  /** Põe o texto (tabela colada ou o modelo) onde está o cursor, em linhas próprias. */
  function inserirNoEscopo(el: HTMLTextAreaElement, texto: string) {
    const atual = el.value
    const ini = el.selectionStart ?? atual.length
    const fim = el.selectionEnd ?? ini
    const antes = atual.slice(0, ini)
    const depois = atual.slice(fim)
    const inserido =
      (antes && !antes.endsWith('\n') ? '\n' : '') +
      texto +
      (depois && !depois.startsWith('\n') ? '\n' : '')
    form.setValue(`itens.${i}.escopo`, antes + inserido + depois, { shouldDirty: true })
    const cursor = antes.length + inserido.length
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(cursor, cursor)
    })
  }

  return (
    <fieldset className="grid gap-3 rounded-xl border border-borda p-3 sm:grid-cols-12">
      <legend className="px-1 text-sm font-bold text-verde-escuro">Serviço {i + 1}</legend>
      <Campo rotulo="Modelo do serviço" htmlFor={`modelo-${i}`} className="sm:col-span-6">
        <SelectForm
          id={`modelo-${i}`}
          control={form.control}
          name={`itens.${i}.modelo`}
          onChange={(e) => trocarModelo(e.target.value, modeloAtual)}
        >
          <option value="">Escolha…</option>
          {(Object.keys(MODELOS) as ChaveModelo[]).map((k) => (
            <option key={k} value={k}>
              {MODELOS[k].nome}
            </option>
          ))}
        </SelectForm>
      </Campo>
      <Campo
        rotulo="Frequência"
        htmlFor={`freq-${i}`}
        className="sm:col-span-4"
        erro={erro?.periodicidade_meses?.message}
      >
        <SelectForm id={`freq-${i}`} control={form.control} name={`itens.${i}.periodicidade_meses`}>
          {FREQUENCIAS.map((f) => (
            <option key={f.valor} value={f.valor}>
              {f.nome}
            </option>
          ))}
        </SelectForm>
      </Campo>
      <div className="flex items-end justify-end sm:col-span-2">
        {podeRemover && (
          <BotaoIcone rotulo={`Remover serviço ${i + 1}`} onClick={remover}>
            <Trash2 className="size-4" />
          </BotaoIcone>
        )}
      </div>

      <Campo
        rotulo="Título da seção no PDF"
        htmlFor={`titulo-${i}`}
        className="sm:col-span-12"
        dica="A frequência entra no fim sozinha (ex.: “/ SEMESTRAL”)."
        erro={erro?.titulo?.message}
      >
        <Input id={`titulo-${i}`} {...form.register(`itens.${i}.titulo`)} />
      </Campo>
      <Campo
        rotulo="O que será feito (escopo)"
        htmlFor={`escopo-${i}`}
        className="sm:col-span-12"
        dica="Troque os “...” pelos dados do cliente: áreas, quantidades, metragem. Tabela: cada linha começa com | e as colunas são separadas por | (entre ** fica em negrito). Dá para colar uma tabela do Word."
        erro={erro?.escopo?.message}
      >
        <Textarea
          id={`escopo-${i}`}
          rows={4}
          {...form.register(`itens.${i}.escopo`)}
          onPaste={(e) => {
            const html = e.clipboardData.getData('text/html')
            const texto = html ? htmlParaTextoComTabela(html) : null
            if (texto === null) return
            e.preventDefault()
            inserirNoEscopo(e.currentTarget, texto)
          }}
        />
      </Campo>
      <div className="-mt-2 sm:col-span-12">
        <button
          type="button"
          className="text-sm font-semibold text-verde hover:underline"
          onClick={() => {
            const el = document.getElementById(`escopo-${i}`)
            if (el instanceof HTMLTextAreaElement) inserirNoEscopo(el, MODELO_TABELA)
          }}
        >
          + Inserir tabela
        </button>
      </div>

      <Campo
        rotulo="Linha nos custos"
        htmlFor={`descricao-${i}`}
        erro={erro?.descricao?.message}
        className="sm:col-span-12"
        dica="Ex.: Limpeza de caixas d'água: 4 unidades de 5.000 litros"
      >
        <Input id={`descricao-${i}`} {...form.register(`itens.${i}.descricao`)} />
      </Campo>
      <Campo
        rotulo={porUnidade ? 'Qtd. de armadilhas' : 'Qtd.'}
        htmlFor={`qtd-${i}`}
        erro={erro?.quantidade?.message}
        className={porUnidade ? 'sm:col-span-3' : 'sm:col-span-2'}
      >
        <Input id={`qtd-${i}`} inputMode="decimal" {...form.register(`itens.${i}.quantidade`)} />
      </Campo>
      <CampoValor
        form={form}
        nome={`itens.${i}.valor_unitario`}
        rotulo={porUnidade ? `Valor por ${porUnidade.singular} (R$)` : 'Valor (R$)'}
        dica={porUnidade ? 'O PDF mostra o valor de cada uma e o total.' : undefined}
        erro={erro?.valor_unitario?.message}
        className="sm:col-span-5"
      />
      <Campo
        rotulo="Cobrança"
        htmlFor={`cobranca-${i}`}
        className={porUnidade ? 'sm:col-span-4' : 'sm:col-span-5'}
      >
        <SelectForm id={`cobranca-${i}`} control={form.control} name={`itens.${i}.cobranca`}>
          {COBRANCAS.map((c) => (
            <option key={c.valor} value={c.valor}>
              {c.nome}
            </option>
          ))}
        </SelectForm>
      </Campo>

      <TempoEOperadores form={form} i={i} />

      <TaxasAdicionais form={form} i={i} />

      {completo && <TextoContrato form={form} i={i} modelo={modeloAtual} />}

      <div className="sm:col-span-12">
        <button
          type="button"
          onClick={() => setTextosAbertos((v) => !v)}
          className="text-sm font-semibold text-verde hover:underline"
          aria-expanded={textosAbertos}
        >
          {textosAbertos ? '▾' : '▸'} Metodologia e recursos
        </button>
        {textosAbertos && (
          <div className="mt-3 grid gap-3">
            <Campo rotulo="Metodologia" htmlFor={`met-${i}`} erro={erro?.metodologia?.message}>
              <Textarea id={`met-${i}`} rows={4} {...form.register(`itens.${i}.metodologia`)} />
            </Campo>
            <Campo
              rotulo="Recursos (um por linha)"
              htmlFor={`rec-${i}`}
              erro={erro?.recursos?.message}
              dica="Com mais de um serviço, as linhas iguais aparecem uma vez só."
            >
              <Textarea id={`rec-${i}`} rows={6} {...form.register(`itens.${i}.recursos`)} />
            </Campo>
            {modeloAtual && (
              <Button variante="fantasma" className="self-start" onClick={restaurarTextos}>
                <RotateCcw className="size-4" aria-hidden /> Voltar ao texto padrão
              </Button>
            )}
          </div>
        )}
      </div>
    </fieldset>
  )
}

/**
 * Tempo de execução e quantidade de operadores: reescrevem a linha "Execução do
 * serviço: …" dos recursos (o texto que vai ao PDF), sem abrir o texto todo.
 */
function TempoEOperadores({ form, i }: { form: UseFormReturn<FormProposta>; i: number }) {
  const recursos = useWatch({ control: form.control, name: `itens.${i}.recursos` }) ?? ''
  const execucao = lerExecucao(recursos)
  // O tempo fica num estado próprio para o espaço no fim (enquanto digita) não sumir.
  const [tempo, setTempo] = useState(execucao.tempo)
  useEffect(() => {
    if (execucao.tempo !== tempo.trim()) setTempo(execucao.tempo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [execucao.tempo])

  function gravar(mudanca: Partial<typeof execucao>) {
    const atual = lerExecucao(form.getValues(`itens.${i}.recursos`) ?? '')
    form.setValue(
      `itens.${i}.recursos`,
      escreverExecucao(form.getValues(`itens.${i}.recursos`) ?? '', { ...atual, ...mudanca }),
      { shouldDirty: true },
    )
  }

  return (
    <>
      <Campo
        rotulo="Tempo de execução"
        htmlFor={`tempo-${i}`}
        className="sm:col-span-6"
        dica="Ex.: 02 horas, 01h30. Vai no PDF em “Execução do serviço”."
      >
        <Input
          id={`tempo-${i}`}
          value={tempo}
          placeholder="02 horas"
          onChange={(e) => {
            setTempo(e.target.value)
            gravar({ tempo: e.target.value })
          }}
        />
      </Campo>
      <Campo rotulo="Operadores" htmlFor={`operadores-${i}`} className="sm:col-span-6">
        <Input
          id={`operadores-${i}`}
          type="number"
          inputMode="numeric"
          min={0}
          max={50}
          value={execucao.operadores ?? ''}
          placeholder="2"
          onChange={(e) => {
            const n = Number.parseInt(e.target.value, 10)
            gravar({ operadores: Number.isFinite(n) && n > 0 ? Math.min(n, 50) : null })
          }}
        />
      </Campo>
    </>
  )
}

/**
 * Texto do serviço no contrato completo. Abre com o texto padrão do modelo; as
 * marcas {cliente}, {escopo} e {frequencia} o PDF troca sozinho.
 */
function TextoContrato({
  form,
  i,
  modelo,
}: {
  form: UseFormReturn<FormProposta>
  i: number
  modelo: string
}) {
  const [aberto, setAberto] = useState(false)
  const campo = `itens.${i}.texto_contrato` as const
  const editado = !!useWatch({ control: form.control, name: campo })?.trim()
  const padrao = () => textoContratoPadrao(modelo, form.getValues(`itens.${i}.metodologia`))

  function abrir() {
    if (!aberto && !form.getValues(campo).trim()) form.setValue(campo, padrao())
    setAberto((v) => !v)
  }

  return (
    <div className="sm:col-span-12">
      <button
        type="button"
        onClick={abrir}
        className="text-sm font-semibold text-verde hover:underline"
        aria-expanded={aberto}
      >
        {aberto ? '▾' : '▸'} Texto no contrato completo
        {!aberto && (
          <span className="font-normal text-texto-suave">
            {editado ? ' (editado)' : ' (padrão do modelo)'}
          </span>
        )}
      </button>
      {aberto && (
        <div className="mt-3 grid gap-3">
          <Campo
            rotulo="Texto do serviço no memorial"
            htmlFor={`contrato-${i}`}
            erro={form.formState.errors.itens?.[i]?.texto_contrato?.message}
            dica="{escopo} vira o “o que será feito”, {cliente} o nome do cliente e {FREQUENCIA} a frequência. Troque os “...” pelos dados do cliente."
          >
            <Textarea id={`contrato-${i}`} rows={14} {...form.register(campo)} />
          </Campo>
          <Button
            variante="fantasma"
            className="self-start"
            onClick={() => {
              if (window.confirm('Voltar o texto do contrato para o padrão do modelo?'))
                form.setValue(campo, padrao())
            }}
          >
            <RotateCcw className="size-4" aria-hidden /> Voltar ao texto padrão
          </Button>
        </div>
      )}
    </div>
  )
}

/** Taxas adicionais do serviço (ex.: trabalho ao domingo, noturno). Somam no valor do serviço. */
function TaxasAdicionais({ form, i }: { form: UseFormReturn<FormProposta>; i: number }) {
  const taxas = useFieldArray({ control: form.control, name: `itens.${i}.taxas_adicionais` })
  const item = useWatch({ control: form.control, name: `itens.${i}` })
  const erros = form.formState.errors.itens?.[i]?.taxas_adicionais
  const temTaxas = taxas.fields.length > 0

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-fundo-suave p-3 sm:col-span-12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">Taxas adicionais</p>
        <Button variante="fantasma" onClick={() => taxas.append({ ...TAXA_VAZIA })}>
          <Plus className="size-4" aria-hidden /> Adicionar taxa
        </Button>
      </div>
      {!temTaxas && (
        <p className="text-sm text-texto-suave">
          Ex.: adicional para trabalho ao domingo, adicional noturno. Soma no valor do serviço.
        </p>
      )}
      {taxas.fields.map((campo, j) => {
        const registroValor = form.register(`itens.${i}.taxas_adicionais.${j}.valor`)
        return (
          <div key={campo.id} className="grid gap-3 sm:grid-cols-12">
            <Campo
              rotulo="O que é a taxa"
              htmlFor={`taxa-${i}-${j}`}
              className="sm:col-span-7"
              erro={erros?.[j]?.descricao?.message}
            >
              <Input
                id={`taxa-${i}-${j}`}
                placeholder="Adicional para trabalho ao domingo"
                {...form.register(`itens.${i}.taxas_adicionais.${j}.descricao`)}
              />
            </Campo>
            <Campo
              rotulo="Valor (R$)"
              htmlFor={`taxa-valor-${i}-${j}`}
              className="sm:col-span-4"
              erro={erros?.[j]?.valor?.message}
            >
              <Input
                id={`taxa-valor-${i}-${j}`}
                inputMode="numeric"
                placeholder="0,00"
                {...registroValor}
                onChange={(e) => {
                  e.target.value = mascaraValor(e.target.value)
                  void registroValor.onChange(e)
                }}
              />
            </Campo>
            <div className="flex items-end justify-end sm:col-span-1">
              <BotaoIcone rotulo={`Remover taxa ${j + 1}`} onClick={() => taxas.remove(j)}>
                <Trash2 className="size-4" />
              </BotaoIcone>
            </div>
          </div>
        )
      })}
      {temTaxas && item && (
        <p className="text-right text-sm">
          Valor do serviço com as taxas: <strong>{formatarReais(totalDoItem(item))}</strong>
        </p>
      )}
    </div>
  )
}

function CampoValor({
  form,
  nome,
  rotulo,
  dica,
  erro,
  className,
  placeholder = '0,00',
}: {
  form: UseFormReturn<FormProposta>
  nome: 'acrescimo_fora_horario' | 'contrato_valor_anual' | `itens.${number}.valor_unitario`
  rotulo: string
  placeholder?: string
  dica?: string
  erro?: string
  className?: string
}) {
  const registro = form.register(nome)
  return (
    <Campo rotulo={rotulo} htmlFor={nome} erro={erro} dica={dica} className={className}>
      <Input
        id={nome}
        inputMode="numeric"
        placeholder={placeholder}
        {...registro}
        onChange={(e) => {
          e.target.value = mascaraValor(e.target.value)
          void registro.onChange(e)
        }}
      />
    </Campo>
  )
}

const FORMAS_RAPIDAS = ['boleto bancário', 'PIX', 'cartão de crédito']
/** Só aparecem quando algum serviço é cobrado por mês. */
const FORMAS_MENSAIS = ['aditivo no contrato', 'contrato mensal']

/**
 * Prazo e forma de pagamento. A forma é escrita à mão (com atalhos). Com PIX ou
 * cartão dá para tirar o prazo; no cartão, em quantas vezes e se tem juros.
 */
function CamposPagamento({
  form,
  fixo,
  doCadastro,
  temCliente,
}: {
  form: UseFormReturn<FormProposta>
  /** Pagamento fixo do cliente (do cadastro ou de uma proposta anterior), se houver. */
  fixo: PagamentoFixo | null
  /** O fixo vem do cadastro do cliente (muda lá, não na proposta). */
  doCadastro: boolean
  temCliente: boolean
}) {
  const { errors } = form.formState
  const [condicao, prazo, parcelas, juros] = useWatch({
    control: form.control,
    name: ['condicao_pagamento', 'prazo_pagamento_dias', 'cartao_parcelas', 'cartao_juros'],
  })
  const itens = useWatch({ control: form.control, name: 'itens' })
  const temMensal = itens.some((i) => i.cobranca === 'mensal')
  const formas = temMensal ? [...FORMAS_RAPIDAS, ...FORMAS_MENSAIS] : FORMAS_RAPIDAS
  const cartao = ehCartao(condicao)
  const podeSemPrazo = cartao || ehPix(condicao) || ehNoContrato(condicao)
  const semPrazo = podeSemPrazo && prazo.trim() === ''
  const mudar = { shouldDirty: true, shouldValidate: true } as const

  return (
    <>
      <Campo
        rotulo="Forma de pagamento"
        htmlFor="condicao"
        dica="Escreva como quiser ou use um atalho."
      >
        <Input
          id="condicao"
          placeholder="boleto bancário"
          {...form.register('condicao_pagamento')}
        />
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {formas.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                form.setValue('condicao_pagamento', f, mudar)
                if (ehNoContrato(f)) form.setValue('prazo_pagamento_dias', '', mudar)
              }}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                condicao.trim().toLowerCase() === f.toLowerCase()
                  ? 'border-verde bg-verde text-white'
                  : 'border-borda text-texto-suave hover:border-verde',
              )}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </Campo>
      <Campo
        rotulo="Prazo de pagamento (dias)"
        htmlFor="prazo"
        erro={errors.prazo_pagamento_dias?.message}
        dica={
          semPrazo
            ? 'Sem prazo: o PDF não fala em dias e a conta a receber vence no dia do serviço.'
            : (lerPrazos(prazo)?.length ?? 0) > 1
              ? `Parcelado: ${descreverPrazos(lerPrazos(prazo)!)}.`
              : 'Parcelado? Separe os dias por barra: 21/42 = duas vezes.'
        }
      >
        {!semPrazo && (
          <>
            <Input
              id="prazo"
              placeholder="28 ou 21/42"
              {...form.register('prazo_pagamento_dias')}
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {PRAZOS_RAPIDOS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => form.setValue('prazo_pagamento_dias', p, mudar)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                    prazo.trim() === p
                      ? 'border-verde bg-verde text-white'
                      : 'border-borda text-texto-suave hover:border-verde',
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </>
        )}
        {podeSemPrazo && (
          <label className="mt-1.5 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-verde"
              checked={semPrazo}
              onChange={(e) =>
                form.setValue('prazo_pagamento_dias', e.target.checked ? '' : '28', mudar)
              }
            />
            Sem prazo de pagamento
          </label>
        )}
      </Campo>
      {cartao && (
        <>
          <Campo
            rotulo="Parcelas no cartão"
            htmlFor="cartao_parcelas"
            erro={errors.cartao_parcelas?.message}
            dica="1 = à vista. Em branco, o PDF não fala em parcelas."
          >
            <Input
              id="cartao_parcelas"
              inputMode="numeric"
              placeholder="Ex.: 3"
              {...form.register('cartao_parcelas')}
            />
          </Campo>
          {Number(parcelas) > 1 && (
            <Campo rotulo="Juros no cartão" htmlFor="cartao_juros">
              <div className="flex gap-1.5">
                {[
                  { v: false, t: 'Sem juros' },
                  { v: true, t: 'Com juros' },
                ].map(({ v, t }) => (
                  <button
                    key={t}
                    type="button"
                    id={v ? undefined : 'cartao_juros'}
                    aria-pressed={form.watch('cartao_juros') === v}
                    onClick={() => form.setValue('cartao_juros', v, mudar)}
                    className={cn(
                      'min-h-11 flex-1 rounded-xl border-2 px-3 text-sm font-semibold',
                      form.watch('cartao_juros') === v
                        ? 'border-verde bg-verde text-white'
                        : 'border-borda text-texto-suave',
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </Campo>
          )}
        </>
      )}
      {temCliente && (
        <PagamentoFixoDoCliente
          form={form}
          fixo={fixo}
          doCadastro={doCadastro}
          igual={!!fixo && mesmoPagamento(fixo, { condicao, prazo, parcelas, juros })}
        />
      )}
    </>
  )
}

/** O que está na tela é o mesmo pagamento fixo do cliente? */
function mesmoPagamento(
  fixo: PagamentoFixo,
  atual: { condicao: string; prazo: string; parcelas: string; juros: boolean },
) {
  const parcelas = ehCartao(atual.condicao) ? atual.parcelas.trim() : ''
  return (
    (fixo.condicao_pagamento ?? '').trim().toLowerCase() === atual.condicao.trim().toLowerCase() &&
    prazosParaCampo(fixo) === (lerPrazos(atual.prazo) ?? []).join('/') &&
    (fixo.cartao_parcelas?.toString() ?? '') === parcelas &&
    (Number(parcelas) > 1 ? !!fixo.cartao_juros === atual.juros : true)
  )
}

function descreverPagamento(p: PagamentoFixo) {
  return [
    descreverPrazos(prazosDe(p)) || 'sem prazo',
    p.condicao_pagamento,
    p.cartao_parcelas ? `${p.cartao_parcelas}x` : null,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * Fixar o pagamento para as próximas propostas do cliente, ou usar um prazo
 * diferente só nesta (ex.: prazo reduzido num serviço avulso).
 */
function PagamentoFixoDoCliente({
  form,
  fixo,
  doCadastro,
  igual,
}: {
  form: UseFormReturn<FormProposta>
  fixo: PagamentoFixo | null
  doCadastro: boolean
  igual: boolean
}) {
  const marcado = useWatch({ control: form.control, name: 'pagamento_fixo' })
  const mudar = { shouldDirty: true } as const

  // Prazo fixo do cadastro do cliente: muda lá; aqui só dá para usar outro nesta proposta.
  if (fixo && doCadastro) {
    return (
      <div className="flex items-start gap-2 rounded-xl bg-verde/10 px-3 py-2 text-sm text-verde-escuro">
        <Pin className="mt-0.5 size-4 shrink-0 text-verde" aria-hidden />
        <p>
          {igual ? (
            <strong>Prazo fixo do cadastro do cliente.</strong>
          ) : (
            <>
              Prazo fixo do cadastro do cliente: <strong>{descreverPagamento(fixo)}</strong>. Esta
              proposta está com outro prazo.{' '}
              <button
                type="button"
                className="font-semibold text-verde underline"
                onClick={() => voltarAoFixo(fixo)}
              >
                Voltar ao fixo
              </button>
            </>
          )}{' '}
          <span className="text-texto-suave">
            Para mudar o fixo, altere no cadastro do cliente.
          </span>
        </p>
      </div>
    )
  }

  if (fixo && igual) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-verde/10 px-3 py-2 text-sm font-semibold text-verde">
        <Pin className="size-4 shrink-0" aria-hidden />
        Prazo fixo deste cliente: vale também para os próximos orçamentos.
      </p>
    )
  }

  if (!fixo) {
    return (
      <label className="flex items-start gap-2 rounded-xl border border-borda px-3 py-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-verde"
          checked={marcado}
          onChange={(e) => form.setValue('pagamento_fixo', e.target.checked, mudar)}
        />
        <span>
          <span className="font-semibold">Manter este prazo fixo</span> para os próximos orçamentos
          deste cliente
        </span>
      </label>
    )
  }

  function voltarAoFixo(f: PagamentoFixo) {
    const opcoes = { shouldDirty: true, shouldValidate: true } as const
    form.setValue('prazo_pagamento_dias', prazosParaCampo(f), opcoes)
    form.setValue('condicao_pagamento', f.condicao_pagamento ?? '', opcoes)
    form.setValue('cartao_parcelas', f.cartao_parcelas?.toString() ?? '', opcoes)
    form.setValue('cartao_juros', f.cartao_juros ?? false, opcoes)
    form.setValue('pagamento_fixo', true, mudar)
  }

  return (
    <div className="space-y-1.5 rounded-xl border border-borda px-3 py-2">
      <p className="text-sm">
        Prazo fixo deste cliente: <strong>{descreverPagamento(fixo)}</strong>.{' '}
        <button
          type="button"
          className="font-semibold text-verde underline"
          onClick={() => voltarAoFixo(fixo)}
        >
          Voltar ao fixo
        </button>
      </p>
      <div className="flex flex-col gap-1.5 sm:flex-row">
        {[
          { v: false, t: 'Só para esta proposta' },
          { v: true, t: 'Fixar para os próximos' },
        ].map(({ v, t }) => (
          <button
            key={t}
            type="button"
            aria-pressed={marcado === v}
            onClick={() => form.setValue('pagamento_fixo', v, mudar)}
            className={cn(
              'min-h-11 flex-1 rounded-xl border-2 px-3 text-sm font-semibold',
              marcado === v ? 'border-verde bg-verde text-white' : 'border-borda text-texto-suave',
            )}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  )
}

const PRAZOS_RAPIDOS = ['28', '21/42', '30/60', '30/60/90']

/** Texto padrão do atendimento fora do horário para o que está no formulário (sem negrito). */
function textoAtendimentoPadrao(acrescimo: string, completo: boolean) {
  const valor = acrescimo.trim() ? lerValor(acrescimo) : null
  const texto = completo ? (valor == null ? '' : textoTaxaContrato(valor)) : textoAtendimento(valor)
  return texto.replace(/\*\*/g, '')
}

/**
 * O parágrafo "após as 18h, aos sábados, domingos e feriados…" do PDF. Vazio usa o
 * padrão; dá para escrever outro (ex.: o valor já inclui o sábado).
 */
function TextoAtendimento({
  form,
  completo,
}: {
  form: UseFormReturn<FormProposta>
  completo: boolean
}) {
  const [texto, acrescimo] = useWatch({
    control: form.control,
    name: ['texto_atendimento', 'acrescimo_fora_horario'],
  })
  const [editando, setEditando] = useState(false)
  const mudar = { shouldDirty: true, shouldValidate: true } as const
  const padrao = textoAtendimentoPadrao(acrescimo ?? '', completo)
  const proprio = !!texto?.trim()

  if (!proprio && !editando) {
    return (
      <div className="flex flex-col gap-1.5 rounded-xl border border-borda px-3 py-2 text-sm sm:col-span-2">
        <span className="font-semibold">Texto do atendimento fora do horário</span>
        <span className="text-texto-suave">{padrao || 'Sem texto (sem acréscimo).'}</span>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="font-semibold text-verde underline"
            onClick={() => {
              form.setValue('texto_atendimento', padrao, mudar)
              setEditando(true)
            }}
          >
            Mudar este texto
          </button>
          <button
            type="button"
            className="font-semibold text-verde underline"
            onClick={() => {
              form.setValue('texto_atendimento', TEXTO_JA_INCLUSO, mudar)
              setEditando(true)
            }}
          >
            Já está incluso
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="sm:col-span-2">
      <Campo
        rotulo="Texto do atendimento fora do horário"
        htmlFor="texto_atendimento"
        erro={form.formState.errors.texto_atendimento?.message}
        dica="Sai no PDF no lugar do texto padrão. Para destacar, use **negrito**."
      >
        <Textarea id="texto_atendimento" rows={3} {...form.register('texto_atendimento')} />
      </Campo>
      <button
        type="button"
        className="mt-1 text-sm font-semibold text-verde underline"
        onClick={() => {
          form.setValue('texto_atendimento', '', mudar)
          setEditando(false)
        }}
      >
        Voltar ao texto padrão
      </button>
    </div>
  )
}

const TEXTO_JA_INCLUSO =
  'Valor já considera o atendimento após as 18h, aos sábados, domingos e feriados, sem acréscimo.'
