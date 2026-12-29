import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, CircleCheck, Copy, ExternalLink, MapPin, Search, Trash2 } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { z } from 'zod'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { SelectForm } from '@/components/ui/SelectForm'
import type { Tables } from '@/lib/database.types'
import { formatarData, formatarMes, hojeISO, mesDe, somarMeses } from '@/lib/datas'
import { formatarReais, lerValor, mascaraValor, valorParaCampo } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'

import { PedidoCompraAnexado } from '../arquivos/PedidoCompraAnexado'
import { ClienteSeletor, type ClienteEscolhido } from '../clientes/ClienteSeletor'
import { useContratos } from '../contratos/api'
import { textoPagamento, descreverPrazos, prazosDe } from '../propostas/modelos'
import { fichaDaOs, useFaturarOs, useOsParaNota, type OsParaNotaCompleta } from '../os/api'
import {
  nomeDaTaxa,
  rotuloDoEnvio,
  useFaturarProposta,
  usePropostaParaNota,
  type PropostaParaNota,
} from '../propostas/financeiroApi'
import { BoletoNota } from './BoletoNota'
import { CampoCodigoNfse } from './CampoCodigoNfse'
import { AvisoSubstituicao, CancelamentoNota } from './CancelamentoNota'
import { EmissaoNota } from './EmissaoNota'
import { EnvioNota } from './EnvioNota'
import { OsDaNota } from './OsDaNota'
import {
  calcularPisCofins,
  notaDoContrato,
  proximaNota,
  RETENCOES_PISCOFINS,
  retemPisCofins,
  retencaoDaNotaDoAdn,
  tipoRetencaoPisCofins,
  retencoes,
  somaRetencoes,
  valorPorAliquota,
  vencimentoDoContrato,
} from './notas'
import {
  descricaoDaOs,
  descricaoDaPropostaEnviada,
  formaDaProposta,
  itensDaOs,
  valorDaOs,
  valorDaProposta,
  vencimentoDaProposta,
  type OsParaNota,
} from './notaDaOs'
import {
  ligarNotaAoLancamento,
  useAliquotaCsll,
  useAliquotaIssDaCidade,
  useConferirNota,
  useDescartarRascunho,
  useIbsCbs,
  useMensalidadesDoContrato,
  useNotaFiscal,
  useSalvarNotaFiscal,
  useUltimaNotaDoContrato,
  useUltimasNotasDoCliente,
  type NotaDoAdn,
  type NotaFiscalCompleta,
  type StatusNota,
} from './notasApi'
import { FORMAS, type FormaPagamento } from './rotulos'

const valorOpcional = z
  .string()
  .trim()
  .refine((v) => v === '' || lerValor(v) !== null, 'Valor inválido.')

const esquema = z
  .object({
    tipo: z.enum(['contrato', 'avulsa']),
    status: z.enum(['rascunho', 'emitida', 'cancelada']),
    cliente_id: z.string().min(1, 'Escolha o cliente.'),
    cliente_nome: z.string(),
    contrato_id: z.string(),
    lancamento_id: z.string(),
    numero: z.string().trim(),
    data_emissao: z.string().min(1, 'Informe a data de emissão.'),
    competencia: z.string().min(1, 'Informe o mês.'),
    vencimento: z.string(),
    forma_pagamento: z.string(),
    valor_servico: z.string().refine((v) => (lerValor(v) ?? 0) > 0, 'Informe o valor.'),
    descricao: z.string().trim().min(2, 'Descreva o serviço.'),
    codigo_tributacao: z.string().trim(),
    codigo_nbs: z.string().trim(),
    iss_retido: z.boolean(),
    aliquota_iss: valorOpcional,
    pis_cofins_retidos: z.boolean(),
    aliquota_pis: valorOpcional,
    aliquota_cofins: valorOpcional,
    valor_pis: valorOpcional,
    valor_cofins: valorOpcional,
    aliquota_csll: valorOpcional,
    valor_csll: valorOpcional,
    aliquota_irrf: valorOpcional,
    valor_irrf: valorOpcional,
    aliquota_inss: valorOpcional,
    valor_inss: valorOpcional,
    municipio_prestacao: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{7}$/.test(v), 'O código IBGE tem 7 números.'),
    cst_piscofins: z.string(),
    trib_issqn: z.string(),
    tp_imunidade: z.string(),
    tp_ret_piscofins: z.string(),
    observacoes: z.string().trim(),
  })
  .refine((d) => d.tipo === 'avulsa' || d.status === 'cancelada' || d.contrato_id, {
    path: ['contrato_id'],
    message: 'Escolha o contrato desta nota.',
  })
  .refine((d) => d.status !== 'emitida' || d.numero, {
    path: ['numero'],
    message:
      'Informe o número da nota emitida fora do sistema. Para emitir pelo sistema, deixe a situação como Rascunho: o número vem sozinho.',
  })
type Dados = z.infer<typeof esquema>

const ouNulo = (v: string) => (v.trim() === '' ? null : v.trim())
const numeroOuNulo = (v: string) => (v.trim() === '' ? null : lerValor(v))
/** Percentual com vírgula: 0.65 → "0,65". */
const percentualParaCampo = (v: number | null | undefined) =>
  v == null ? '' : String(v).replace('.', ',')
/** Alíquota da nota; nas antigas (só com o valor em reais), a que dá aquele valor. */
const aliquotaDaNota = (aliquota: number | null, valor: number | null, base: number) =>
  percentualParaCampo(
    aliquota ?? (valor != null && base > 0 ? Math.round((valor / base) * 10000) / 100 : null),
  )

/** /financeiro/notas/nova e /financeiro/notas/:id */
export function NotaFiscalFormPage() {
  const { id } = useParams()
  const nota = useNotaFiscal(id)
  if (!id) return <Formulario />
  if (nota.isPending) return <Carregando />
  if (nota.isError) return <Aviso tipo="erro">{mensagemDeErro(nota.error)}</Aviso>
  if (!nota.data) return <Aviso tipo="erro">Nota fiscal não encontrada.</Aviso>
  // A situação muda fora do formulário (emitir, cancelar no Sistema Nacional): o formulário
  // recomeça com os dados novos, senão o Salvar gravaria por cima a situação antiga.
  return <Formulario key={`${nota.data.id}:${nota.data.status}`} nota={nota.data} />
}

function valoresIniciais(nota: NotaFiscalCompleta | undefined, p: URLSearchParams): Dados {
  if (nota)
    return {
      tipo: nota.tipo,
      status: nota.status,
      cliente_id: nota.cliente_id,
      cliente_nome: nota.cliente?.nome_fantasia || nota.cliente?.nome || '',
      contrato_id: nota.contrato_id ?? '',
      lancamento_id: nota.lancamento_id ?? '',
      numero: nota.numero ?? '',
      data_emissao: nota.data_emissao,
      competencia: mesDe(nota.competencia),
      vencimento: nota.vencimento ?? '',
      forma_pagamento: nota.forma_pagamento ?? '',
      valor_servico: valorParaCampo(nota.valor_servico),
      descricao: nota.descricao,
      codigo_tributacao: nota.codigo_tributacao ?? '',
      codigo_nbs: nota.codigo_nbs ?? '',
      iss_retido: nota.iss_retido,
      aliquota_iss: percentualParaCampo(nota.aliquota_iss),
      pis_cofins_retidos: nota.pis_cofins_retidos,
      aliquota_pis: percentualParaCampo(nota.aliquota_pis),
      aliquota_cofins: percentualParaCampo(nota.aliquota_cofins),
      valor_pis: valorParaCampo(nota.valor_pis),
      valor_cofins: valorParaCampo(nota.valor_cofins),
      aliquota_csll: aliquotaDaNota(nota.aliquota_csll, nota.valor_csll, nota.valor_servico),
      valor_csll: valorParaCampo(nota.valor_csll),
      aliquota_irrf: aliquotaDaNota(nota.aliquota_irrf, nota.valor_irrf, nota.valor_servico),
      valor_irrf: valorParaCampo(nota.valor_irrf),
      aliquota_inss: aliquotaDaNota(nota.aliquota_inss, nota.valor_inss, nota.valor_servico),
      valor_inss: valorParaCampo(nota.valor_inss),
      municipio_prestacao: nota.municipio_prestacao ?? '',
      cst_piscofins: nota.cst_piscofins ?? '',
      trib_issqn: String(nota.trib_issqn ?? 1),
      tp_imunidade: nota.tp_imunidade == null ? '' : String(nota.tp_imunidade),
      tp_ret_piscofins: String(tipoRetencaoPisCofins(nota)),
      observacoes: nota.observacoes ?? '',
    }
  const hoje = hojeISO()
  return {
    tipo: p.get('tipo') === 'avulsa' ? 'avulsa' : 'contrato',
    // Nota nova é rascunho: salva e emite pelo sistema (o governo dá o número).
    // "Emitida" é para registrar uma nota feita fora do sistema, com o número dela.
    status: 'rascunho',
    cliente_id: p.get('cliente') ?? '',
    cliente_nome: p.get('cliente_nome') ?? '',
    contrato_id: p.get('contrato') ?? '',
    lancamento_id: '',
    numero: '',
    data_emissao: hoje,
    competencia: mesDe(hoje),
    vencimento: '',
    forma_pagamento: 'boleto',
    valor_servico: '',
    descricao: '',
    codigo_tributacao: '',
    codigo_nbs: '',
    iss_retido: false,
    aliquota_iss: '',
    // A maioria dos tomadores retém PIS/COFINS: nota nova já vem assim; quem não retém
    // troca o tipo de retenção.
    pis_cofins_retidos: true,
    // Padrão da empresa (lucro presumido, cumulativo): PIS 0,65% e COFINS 3%.
    aliquota_pis: '0,65',
    aliquota_cofins: '3,00',
    valor_pis: '',
    valor_cofins: '',
    aliquota_csll: '',
    valor_csll: '',
    aliquota_irrf: '',
    valor_irrf: '',
    aliquota_inss: '',
    valor_inss: '',
    municipio_prestacao: '',
    cst_piscofins: '',
    trib_issqn: '1',
    tp_imunidade: '',
    tp_ret_piscofins: '1',
    observacoes: '',
  }
}

function Formulario({ nota }: { nota?: NotaFiscalCompleta }) {
  const editando = !!nota
  const navegar = useNavigate()
  const [p] = useSearchParams()
  const salvar = useSalvarNotaFiscal()
  const descartar = useDescartarRascunho()
  const conferir = useConferirNota()
  const location = useLocation()
  const erroAoFaturar = (location.state as { erroOs?: string } | null)?.erroOs
  // Nota a partir da OS (Abrir OS > Emitir nota): vem preenchida pela proposta e, ao
  // registrar, a OS é faturada e a conta a receber fica ligada à nota.
  const osId = editando ? null : p.get('os')
  const osNota = useOsParaNota(osId)
  const faturarOs = useFaturarOs(osId ?? '')
  // Nota de proposta enviada direto ao financeiro (A faturar > Emitir nota): mesma ideia.
  const propostaId = editando || osId ? null : p.get('proposta')
  const propNota = usePropostaParaNota(propostaId)
  const faturarProposta = useFaturarProposta(propostaId ?? '')

  const form = useForm<Dados>({
    resolver: zodResolver(esquema),
    defaultValues: valoresIniciais(nota, p),
  })
  const { errors, isSubmitting } = form.formState
  const [tipo, clienteId, clienteNome, contratoId] = useWatch({
    control: form.control,
    name: ['tipo', 'cliente_id', 'cliente_nome', 'contrato_id'],
  })
  const contratos = useContratos({ clienteId: clienteId || undefined })
  const contratosDoCliente = clienteId ? (contratos.data ?? []) : []
  const ultima = useUltimaNotaDoContrato(tipo === 'contrato' ? contratoId || undefined : undefined)
  const mensalidades = useMensalidadesDoContrato(
    tipo === 'contrato' ? contratoId || undefined : undefined,
  )

  // Ao escolher o contrato numa nota nova: valor, vencimento, forma e descrição vêm dele.
  // Se houver nota anterior, "Copiar dados da última" continua disponível por cima disso.
  const preenchido = useRef(editando ? contratoId : '')
  const contratoEscolhido = contratosDoCliente.find((c) => c.id === contratoId)
  useEffect(() => {
    if (editando || tipo !== 'contrato' || !contratoEscolhido || !mensalidades.isFetched) return
    if (preenchido.current === contratoEscolhido.id) return
    preenchido.current = contratoEscolhido.id
    const competencia = form.getValues('competencia')
    const mensalidade = (mensalidades.data ?? []).find(
      (m) => m.competencia.slice(0, 7) === competencia,
    )
    const vencimento =
      mensalidade?.vencimento ?? vencimentoDoContrato(competencia, contratoEscolhido)
    const n = notaDoContrato(contratoEscolhido, vencimento)
    form.setValue('valor_servico', valorParaCampo(mensalidade?.valor ?? n.valor))
    form.setValue('vencimento', vencimento ?? '')
    form.setValue('forma_pagamento', n.forma_pagamento)
    form.setValue('descricao', n.descricao)
    form.setValue('lancamento_id', mensalidade?.id ?? '')
  }, [editando, tipo, contratoEscolhido, mensalidades.isFetched, mensalidades.data, form])

  const preenchidoDaOs = useRef(false)
  useEffect(() => {
    const os = osNota.data
    if (!os || preenchidoDaOs.current) return
    preenchidoDaOs.current = true
    const dados = paraNota(os)
    const ficha = fichaDaOs(os.ficha_cliente)
    form.setValue('tipo', 'avulsa')
    form.setValue('cliente_id', os.cliente_id)
    form.setValue('cliente_nome', ficha.nome || ficha.nome_fantasia || '')
    const valor = valorDaOs(dados)
    if (valor != null) form.setValue('valor_servico', valorParaCampo(valor))
    form.setValue('descricao', descricaoDaOs(dados))
    form.setValue('vencimento', vencimentoDaProposta(dados.proposta))
    form.setValue('forma_pagamento', formaDaProposta(dados.proposta?.condicao_pagamento))
  }, [osNota.data, form])

  const preenchidoDaProposta = useRef(false)
  useEffect(() => {
    const d = propNota.data
    if (!d || preenchidoDaProposta.current) return
    preenchidoDaProposta.current = true
    const prop = d.proposta
    form.setValue('tipo', 'avulsa')
    form.setValue('cliente_id', prop.cliente_id)
    form.setValue('cliente_nome', prop.cliente?.nome || prop.cliente?.nome_fantasia || '')
    form.setValue(
      'valor_servico',
      valorParaCampo(Number(d.situacao === 'taxa' ? d.taxa_valor : prop.valor_total)),
    )
    form.setValue('descricao', descricaoDaPropostaEnviada(paraNotaDaProposta(d)))
    form.setValue('vencimento', vencimentoDaProposta(prop))
    form.setValue('forma_pagamento', formaDaProposta(prop.condicao_pagamento))
  }, [propNota.data, form])

  function aoEscolherCliente(c: ClienteEscolhido | null) {
    form.setValue('cliente_id', c?.id ?? '', { shouldValidate: !!c })
    form.setValue('cliente_nome', c?.nome ?? '')
    form.setValue('contrato_id', '')
    form.setValue('lancamento_id', '')
  }

  function gravar(d: Dados) {
    return salvar.mutateAsync({
      id: nota?.id,
      dados: {
        tipo: d.tipo,
        // Nota emitida pelo sistema: a situação só muda pela emissão ou pelo cancelamento no
        // Sistema Nacional. Gravar a do formulário desfez o cancelamento da NF 4838 (RS).
        ...(nota?.emitida_sistema ? {} : { status: d.status as StatusNota }),
        cliente_id: d.cliente_id,
        contrato_id: d.tipo === 'contrato' ? ouNulo(d.contrato_id) : null,
        lancamento_id: ouNulo(d.lancamento_id),
        numero: ouNulo(d.numero),
        data_emissao: d.data_emissao,
        competencia: `${d.competencia}-01`,
        vencimento: ouNulo(d.vencimento),
        forma_pagamento: (ouNulo(d.forma_pagamento) as FormaPagamento | null) ?? null,
        valor_servico: lerValor(d.valor_servico)!,
        descricao: d.descricao.trim(),
        codigo_tributacao: ouNulo(d.codigo_tributacao),
        codigo_nbs: ouNulo(d.codigo_nbs),
        iss_retido: d.iss_retido,
        aliquota_iss: numeroOuNulo(d.aliquota_iss),
        pis_cofins_retidos: retemPisCofins(Number(d.tp_ret_piscofins)),
        aliquota_pis: numeroOuNulo(d.aliquota_pis),
        aliquota_cofins: numeroOuNulo(d.aliquota_cofins),
        valor_pis: numeroOuNulo(d.valor_pis),
        valor_cofins: numeroOuNulo(d.valor_cofins),
        aliquota_csll: numeroOuNulo(d.aliquota_csll),
        valor_csll: numeroOuNulo(d.valor_csll),
        aliquota_irrf: numeroOuNulo(d.aliquota_irrf),
        valor_irrf: numeroOuNulo(d.valor_irrf),
        aliquota_inss: numeroOuNulo(d.aliquota_inss),
        valor_inss: numeroOuNulo(d.valor_inss),
        municipio_prestacao: ouNulo(d.municipio_prestacao),
        cst_piscofins: ouNulo(d.cst_piscofins),
        trib_issqn: Number(d.trib_issqn || 1),
        tp_imunidade: d.trib_issqn === '2' && d.tp_imunidade !== '' ? Number(d.tp_imunidade) : null,
        tp_ret_piscofins: Number(d.tp_ret_piscofins || 0),
        observacoes: ouNulo(d.observacoes),
      },
    })
  }

  function mostrarErro(erro: unknown) {
    form.setError('root', { message: mensagemDeErro(erro) })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function enviar(d: Dados) {
    let id: string
    try {
      id = await gravar(d)
    } catch (erro) {
      mostrarErro(erro)
      return
    }
    // Nota da OS: fatura a OS (conta a receber) e liga à nota. A nota já foi gravada;
    // se faturar falhar, ela abre com o aviso e a OS continua em "A faturar".
    let erroOs: string | undefined
    if (osId && osNota.data && !osNota.data.conferencia?.lancamento_id) {
      try {
        const lancamento = await faturarOs.mutateAsync({
          valor: lerValor(d.valor_servico)!,
          vencimento: d.vencimento || vencimentoDaProposta(null),
          numeroNf: d.numero,
        })
        await ligarNotaAoLancamento(id, lancamento)
      } catch (e) {
        erroOs = mensagemDeErro(e)
      }
    }
    if (propostaId && propNota.data && !propNota.data.faturada_em) {
      try {
        const lancamento = await faturarProposta.mutateAsync({
          valor: lerValor(d.valor_servico)!,
          vencimento: d.vencimento || vencimentoDaProposta(null),
          numeroNf: d.numero,
        })
        await ligarNotaAoLancamento(id, lancamento)
      } catch (e) {
        erroOs = `${mensagemDeErro(e)} (proposta)`
      }
    }
    navegar(`/financeiro/notas/${id}`, { replace: true, state: erroOs ? { erroOs } : null })
  }

  /** Antes de emitir: grava o que foi conferido, ainda como rascunho. */
  function salvarRascunho() {
    return new Promise<boolean>((resolve) => {
      void form.handleSubmit(
        async (d) => {
          try {
            await gravar({ ...d, status: 'rascunho' })
            form.reset({ ...d, status: 'rascunho' })
            resolve(true)
          } catch (erro) {
            mostrarErro(erro)
            resolve(false)
          }
        },
        () => {
          window.scrollTo({ top: 0, behavior: 'smooth' })
          resolve(false)
        },
      )()
    })
  }

  /** Conferida: grava o que estiver na tela e marca; de novo, desmarca. */
  async function alternarConferida(notaId: string, conferida: boolean) {
    try {
      if (conferida && !(await salvarRascunho())) return
      await conferir.mutateAsync({ notaId, conferida })
    } catch (erro) {
      mostrarErro(erro)
    }
  }

  const titulo = editando
    ? `${nota.numero ? `NF ${nota.numero}` : 'Nota fiscal'} · ${formatarMes(nota.competencia)}`
    : tipo === 'contrato'
      ? 'Nova nota de contrato'
      : 'Nova nota avulsa'

  return (
    <div className="flex flex-col gap-5">
      <button
        type="button"
        onClick={() => navegar(-1)}
        className="inline-flex items-center gap-1 self-start text-sm font-semibold text-verde"
      >
        <ArrowLeft className="size-4" aria-hidden /> Voltar
      </button>
      <h1 className="text-2xl font-bold">{titulo}</h1>
      {errors.root && <Aviso tipo="erro">{errors.root.message}</Aviso>}
      {erroAoFaturar && (
        <Aviso tipo="erro">
          A nota foi registrada, mas a OS não foi faturada: {erroAoFaturar} Fature pela OS (parte
          Financeiro da conferência) para ela sair de &quot;A faturar&quot;.
        </Aviso>
      )}
      {osId && osNota.isError && <Aviso tipo="erro">{mensagemDeErro(osNota.error)}</Aviso>}
      {propostaId && propNota.isError && (
        <Aviso tipo="erro">{mensagemDeErro(propNota.error)}</Aviso>
      )}
      {propNota.data?.faturada_em && (
        <Aviso tipo="erro">
          Esta proposta já foi faturada. Confira em Notas fiscais se a nota dela já existe antes de
          registrar outra.
        </Aviso>
      )}
      {propNota.data?.proposta.aguardando_pedido_compra && (
        <Aviso tipo="erro">
          Aguardando o pedido de compra: esta nota sai com o número do pedido, que o cliente ainda
          não mandou. Não emita antes de ele chegar.
        </Aviso>
      )}
      {osNota.data?.conferencia?.lancamento_id && (
        <Aviso tipo="erro">
          Esta OS já foi faturada. Confira em Notas fiscais se a nota dela já existe antes de
          registrar outra.
        </Aviso>
      )}
      {osNota.data?.conferencia?.aguardando_pedido_compra && (
        <Aviso tipo="erro">
          Aguardando o pedido de compra: o ADM marcou que esta nota sai com o número do pedido, que
          o cliente ainda não mandou. Não emita antes de ele chegar.
        </Aviso>
      )}
      {nota?.status === 'rascunho' && (
        <Aviso>
          Rascunho montado pelo sistema a partir da última nota do contrato. Confira e emita pelo
          sistema (mais abaixo) ou, se emitir no Safenota, preencha o número, mude a situação para{' '}
          <strong>Emitida</strong> e anexe o PDF: o sistema manda ao cliente.
        </Aviso>
      )}
      {nota && <OsDaNota nota={nota} />}
      {nota?.importada_de && (
        <Aviso>
          Importada do {nota.importada_de}
          {nota.numero_dps && ` (DPS ${nota.numero_dps})`}.
        </Aviso>
      )}

      <div
        className={
          osId || propostaId
            ? 'grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start'
            : 'contents'
        }
      >
        {osId && (
          <aside className="lg:sticky lg:top-4 lg:order-2">
            {osNota.isPending ? <Carregando /> : osNota.data && <PropostaAoLado os={osNota.data} />}
          </aside>
        )}
        {propostaId && (
          <aside className="lg:sticky lg:top-4 lg:order-2">
            {propNota.isPending ? (
              <Carregando />
            ) : (
              propNota.data && <PropostaEnviadaAoLado d={propNota.data} />
            )}
          </aside>
        )}
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex min-w-0 flex-col gap-5"
        >
          <Card className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Campo rotulo="Tipo de nota" htmlFor="tipo" obrigatorio>
              <SelectForm id="tipo" control={form.control} name="tipo">
                <option value="contrato">Contrato (mensalidade)</option>
                <option value="avulsa">Serviço avulso</option>
              </SelectForm>
            </Campo>
            <Campo rotulo="Situação" htmlFor="status">
              <SelectForm
                id="status"
                control={form.control}
                name="status"
                disabled={!!nota?.emitida_sistema}
                title={
                  nota?.emitida_sistema
                    ? 'Emitida pelo sistema: para cancelar, use "Cancelar no Sistema Nacional".'
                    : undefined
                }
              >
                <option value="rascunho">Rascunho (a emitir)</option>
                <option value="emitida">Emitida</option>
                <option value="cancelada">Cancelada</option>
              </SelectForm>
            </Campo>
            <Campo
              rotulo="Cliente (tomador)"
              htmlFor="cliente"
              obrigatorio
              erro={errors.cliente_id?.message}
              className="sm:col-span-2"
            >
              {editando ? (
                <p className="flex min-h-11 items-center font-semibold">
                  <Link to={`/clientes/${clienteId}`} className="text-verde underline">
                    {clienteNome}
                  </Link>
                </p>
              ) : (
                <ClienteSeletor
                  id="cliente"
                  valor={clienteId ? { id: clienteId, nome: clienteNome } : null}
                  aoMudar={aoEscolherCliente}
                />
              )}
            </Campo>
            {tipo === 'contrato' && (
              <Campo
                rotulo="Contrato"
                htmlFor="contrato"
                obrigatorio
                erro={errors.contrato_id?.message}
                className="sm:col-span-2"
              >
                <SelectForm
                  id="contrato"
                  control={form.control}
                  name="contrato_id"
                  disabled={!clienteId}
                >
                  <option value="">{clienteId ? 'Escolha…' : 'Escolha o cliente antes'}</option>
                  {contratosDoCliente.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.descricao} · {formatarReais(c.valor_mensal)}/mês
                      {c.status !== 'ativo' ? ` (${c.status})` : ''}
                    </option>
                  ))}
                </SelectForm>
              </Campo>
            )}
            {!editando && tipo === 'contrato' && ultima.data && (
              <CopiarUltima
                form={form}
                ultima={ultima.data}
                valorContrato={contratosDoCliente.find((c) => c.id === contratoId)?.valor_mensal}
                mensalidades={mensalidades.data ?? []}
              />
            )}
            {!editando && tipo === 'avulsa' && clienteId && (
              <CopiarDoSistemaNacional key={clienteId} form={form} clienteId={clienteId} />
            )}
          </Card>

          <Card className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Campo rotulo="Número da nota" htmlFor="numero" erro={errors.numero?.message}>
              <Input id="numero" inputMode="numeric" {...form.register('numero')} />
            </Campo>
            <Campo
              rotulo="Emitida em"
              htmlFor="emissao"
              obrigatorio
              erro={errors.data_emissao?.message}
            >
              <Input id="emissao" type="date" {...form.register('data_emissao')} />
            </Campo>
            <Campo
              rotulo="Mês de competência"
              htmlFor="competencia"
              obrigatorio
              erro={errors.competencia?.message}
            >
              <Input id="competencia" type="month" {...form.register('competencia')} />
            </Campo>
            <Campo rotulo="Vencimento" htmlFor="vencimento">
              <Input id="vencimento" type="date" {...form.register('vencimento')} />
            </Campo>
            <Campo rotulo="Forma de pagamento" htmlFor="forma">
              <SelectForm id="forma" control={form.control} name="forma_pagamento">
                <option value="">—</option>
                {FORMAS.map((f) => (
                  <option key={f.valor} value={f.valor}>
                    {f.rotulo}
                  </option>
                ))}
              </SelectForm>
            </Campo>
            {tipo === 'contrato' && contratoId && (
              <Campo
                rotulo="Conta a receber (mensalidade)"
                htmlFor="lancamento"
                className="sm:col-span-2 lg:col-span-3"
                dica="O número da nota passa a aparecer nesta conta a receber."
              >
                <SelectForm id="lancamento" control={form.control} name="lancamento_id">
                  <option value="">Não ligar</option>
                  {(mensalidades.data ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {formatarMes(m.competencia)} · vence {formatarData(m.vencimento)} ·{' '}
                      {formatarReais(m.valor)}
                      {m.numero_nota_fiscal ? ` · NF ${m.numero_nota_fiscal}` : ''}
                    </option>
                  ))}
                </SelectForm>
              </Campo>
            )}
            <Campo
              rotulo="Descrição do serviço (como na nota)"
              htmlFor="descricao"
              obrigatorio
              erro={errors.descricao?.message}
              className="sm:col-span-2 lg:col-span-3"
            >
              <Textarea id="descricao" rows={4} {...form.register('descricao')} />
            </Campo>
          </Card>

          <Impostos form={form} />

          <Card>
            <Campo rotulo="Observações" htmlFor="obs">
              <Textarea id="obs" {...form.register('observacoes')} />
            </Campo>
          </Card>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            {nota?.status === 'rascunho' && (
              <Button
                variante="secundario"
                className="sm:mr-auto"
                disabled={descartar.isPending}
                onClick={() => {
                  if (
                    !window.confirm(
                      nota.contrato_id
                        ? 'Descartar este rascunho? O sistema não monta outro para este contrato neste mês; se precisar, lance a nota à mão.'
                        : 'Descartar este rascunho? Ele não vai ser emitido.',
                    )
                  )
                    return
                  descartar
                    .mutateAsync(nota.id)
                    .then(() => navegar('/financeiro/notas?status=rascunho', { replace: true }))
                    .catch((e: unknown) => form.setError('root', { message: mensagemDeErro(e) }))
                }}
              >
                <Trash2 className="size-4" aria-hidden /> Descartar rascunho
              </Button>
            )}
            <Link
              to="/financeiro/notas"
              className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold text-verde-escuro hover:bg-lima-claro"
            >
              Cancelar
            </Link>
            {nota?.status === 'rascunho' && (
              <Button
                variante={nota.conferida_em ? 'primario' : 'secundario'}
                aria-pressed={!!nota.conferida_em}
                disabled={isSubmitting || conferir.isPending}
                onClick={() => void alternarConferida(nota.id, !nota.conferida_em)}
              >
                <CircleCheck className="size-4" aria-hidden />
                {nota.conferida_em ? 'Conferida' : 'Salvar e marcar conferida'}
              </Button>
            )}
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando…' : editando ? 'Salvar alterações' : 'Registrar nota'}
            </Button>
          </div>
        </form>
      </div>

      {nota && nota.status !== 'cancelada' && <BoletoNota nota={nota} />}
      {nota && <AvisoSubstituicao nota={nota} />}
      {nota?.status === 'rascunho' && <EmissaoNota nota={nota} salvarAntes={salvarRascunho} />}
      {nota?.status === 'emitida' && <EmissaoNota nota={nota} modelo />}
      {nota?.status === 'emitida' && <EnvioNota nota={nota} />}
      {nota && <CancelamentoNota nota={nota} />}
    </div>
  )
}

/**
 * Nota avulsa: as últimas notas emitidas para o cliente, do Sistema Nacional (também as
 * do Safe Nota e do portal), para o financeiro achar a que bate e copiar.
 */
function CopiarDoSistemaNacional({
  form,
  clienteId,
}: {
  form: UseFormReturn<Dados>
  clienteId: string
}) {
  const buscar = useUltimasNotasDoCliente()
  const [copiada, setCopiada] = useState<string | null>(null)
  const r = buscar.data

  function copiar(n: NotaDoAdn) {
    const valor = Number(n.valor ?? 0)
    const { tipo, csll } = retencaoDaNotaDoAdn(n)
    const opcoes = { shouldDirty: true }
    form.setValue('valor_servico', valorParaCampo(n.valor), opcoes)
    form.setValue('descricao', n.descricao ?? '', opcoes)
    form.setValue('codigo_tributacao', n.codigo_tributacao ?? '', opcoes)
    form.setValue('codigo_nbs', n.codigo_nbs ?? '', opcoes)
    form.setValue('municipio_prestacao', n.municipio_prestacao ?? '', opcoes)
    form.setValue('iss_retido', n.iss_retido, opcoes)
    form.setValue('aliquota_iss', percentualParaCampo(n.aliquota_iss), opcoes)
    form.setValue('tp_ret_piscofins', String(tipo), opcoes)
    form.setValue('pis_cofins_retidos', retemPisCofins(tipo), opcoes)
    if (n.aliquota_pis != null) form.setValue('aliquota_pis', percentualParaCampo(n.aliquota_pis))
    if (n.aliquota_cofins != null)
      form.setValue('aliquota_cofins', percentualParaCampo(n.aliquota_cofins))
    form.setValue('valor_pis', valorParaCampo(n.valor_pis))
    form.setValue('valor_cofins', valorParaCampo(n.valor_cofins))
    form.setValue('aliquota_csll', aliquotaDaNota(null, csll || null, valor))
    form.setValue('valor_csll', csll ? valorParaCampo(csll) : '')
    form.setValue('aliquota_irrf', aliquotaDaNota(null, n.valor_irrf, valor))
    form.setValue('valor_irrf', valorParaCampo(n.valor_irrf))
    form.setValue('aliquota_inss', aliquotaDaNota(null, n.valor_inss, valor))
    form.setValue('valor_inss', valorParaCampo(n.valor_inss))
    setCopiada(n.chave)
  }

  return (
    <div className="grid min-w-0 gap-3 rounded-xl bg-lima-claro p-3 text-sm sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex-1">
          Já fez nota para este cliente? Busque as últimas no Sistema Nacional (também as feitas
          fora do sistema) e copie a que bate.
        </p>
        <Button
          variante="secundario"
          disabled={buscar.isPending}
          onClick={() => buscar.mutate(clienteId)}
        >
          <Search className="size-4" aria-hidden />
          {buscar.isPending ? 'Buscando…' : r ? 'Buscar de novo' : 'Buscar últimas notas'}
        </Button>
      </div>
      {buscar.isPending && !r && (
        <p className="text-texto-suave">
          Na primeira vez o sistema lê todo o histórico de notas do Sistema Nacional: pode levar um
          ou dois minutos.
        </p>
      )}
      {buscar.error && <Aviso tipo="erro">{mensagemDeErro(buscar.error)}</Aviso>}
      {r && !r.completo && (
        <p>
          Ainda estou lendo o histórico do Sistema Nacional: clique em{' '}
          <strong>Buscar de novo</strong> para continuar.
        </p>
      )}
      {r && r.completo && r.notas.length === 0 && (
        <p>Nenhuma nota emitida para este CPF/CNPJ no Sistema Nacional.</p>
      )}
      {r && r.notas.length > 0 && (
        <ul className="grid min-w-0 gap-2">
          {r.notas.map((n) => (
            <li key={n.chave} className="flex min-w-0 items-center gap-3 rounded-lg bg-white p-2">
              <div className="min-w-0 flex-1">
                <p>
                  <strong>NF {n.numero ?? '—'}</strong>
                  {n.emitida_em && <> · {formatarData(n.emitida_em.slice(0, 10))}</>} ·{' '}
                  <strong>{formatarReais(n.valor ?? 0)}</strong>
                  {n.iss_retido && <> · ISS retido</>}
                </p>
                <p className="truncate text-texto-suave" title={n.descricao ?? ''}>
                  {n.descricao}
                </p>
              </div>
              <Button variante="secundario" className="shrink-0" onClick={() => copiar(n)}>
                <Copy className="size-4" aria-hidden />
                {copiada === n.chave ? 'Copiada' : 'Copiar'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {copiada && (
        <p>
          Copiei valor, descrição, códigos e retenções. Confira as datas da descrição e o vencimento
          antes de salvar.
        </p>
      )}
    </div>
  )
}

/**
 * Preenche a nota nova copiando a última do contrato, como o financeiro faz à mão:
 * mesma descrição e impostos. Se o contrato mudou de valor (aditivo), usa o novo
 * e ajusta os impostos na mesma proporção.
 */
function CopiarUltima({
  form,
  ultima,
  valorContrato,
  mensalidades,
}: {
  form: UseFormReturn<Dados>
  ultima: Tables<'notas_fiscais'>
  valorContrato: number | undefined
  mensalidades: { id: string; competencia: string; vencimento: string }[]
}) {
  const valor = Number(valorContrato ?? ultima.valor_servico)
  const fator = valor / Number(ultima.valor_servico)
  const ajustar = (v: number | null) => valorParaCampo(v == null ? null : v * fator)

  function copiar() {
    const mensalidade = mensalidades.find(
      (m) => m.competencia === somarMeses(ultima.competencia, 1),
    )
    const proxima = proximaNota(ultima, mensalidade?.vencimento)
    form.setValue('competencia', mesDe(proxima.competencia))
    form.setValue('vencimento', proxima.vencimento ?? '')
    form.setValue('lancamento_id', mensalidade?.id ?? '')
    form.setValue('valor_servico', valorParaCampo(valor))
    form.setValue('descricao', proxima.descricao)
    form.setValue('forma_pagamento', ultima.forma_pagamento ?? '')
    form.setValue('codigo_tributacao', ultima.codigo_tributacao ?? '')
    form.setValue('codigo_nbs', ultima.codigo_nbs ?? '')
    form.setValue('iss_retido', ultima.iss_retido)
    form.setValue('aliquota_iss', percentualParaCampo(ultima.aliquota_iss))
    form.setValue('pis_cofins_retidos', ultima.pis_cofins_retidos)
    form.setValue('aliquota_pis', percentualParaCampo(ultima.aliquota_pis))
    form.setValue('aliquota_cofins', percentualParaCampo(ultima.aliquota_cofins))
    form.setValue('valor_pis', ajustar(ultima.valor_pis))
    form.setValue('valor_cofins', ajustar(ultima.valor_cofins))
    // Com alíquota, o valor sai da conta; sem ela (notas antigas), na proporção.
    const porAliquota = (aliquota: number | null, antigo: number | null) =>
      aliquota != null ? valorParaCampo(valorPorAliquota(valor, Number(aliquota))) : ajustar(antigo)
    const base = Number(ultima.valor_servico)
    form.setValue('aliquota_csll', aliquotaDaNota(ultima.aliquota_csll, ultima.valor_csll, base))
    form.setValue('valor_csll', porAliquota(ultima.aliquota_csll, ultima.valor_csll))
    form.setValue('aliquota_irrf', aliquotaDaNota(ultima.aliquota_irrf, ultima.valor_irrf, base))
    form.setValue('valor_irrf', porAliquota(ultima.aliquota_irrf, ultima.valor_irrf))
    form.setValue('aliquota_inss', aliquotaDaNota(ultima.aliquota_inss, ultima.valor_inss, base))
    form.setValue('valor_inss', porAliquota(ultima.aliquota_inss, ultima.valor_inss))
    form.setValue('municipio_prestacao', ultima.municipio_prestacao ?? '')
    form.setValue('cst_piscofins', ultima.cst_piscofins ?? '')
    form.setValue('trib_issqn', String(ultima.trib_issqn ?? 1))
    form.setValue('tp_imunidade', ultima.tp_imunidade == null ? '' : String(ultima.tp_imunidade))
    form.setValue('tp_ret_piscofins', String(tipoRetencaoPisCofins(ultima)))
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-lima-claro p-3 text-sm sm:col-span-2">
      <p>
        Última nota deste contrato: <strong>NF {ultima.numero ?? '—'}</strong> de{' '}
        {formatarMes(ultima.competencia)}, {formatarReais(ultima.valor_servico)}.
        {fator !== 1 && (
          <>
            {' '}
            O contrato agora vale <strong>{formatarReais(valor)}</strong>: os impostos são ajustados
            na mesma proporção.
          </>
        )}{' '}
        A cópia já avança o mês e o vencimento (também na descrição): confira antes de salvar.
      </p>
      <Button variante="secundario" onClick={copiar}>
        <Copy className="size-4" aria-hidden /> Copiar dados da última
      </Button>
    </div>
  )
}

/** Tributação no mesmo arranjo do emissor que o financeiro usava (Safe Nota). */
function Impostos({ form }: { form: UseFormReturn<Dados> }) {
  const d = useWatch({ control: form.control })
  const valor = lerValor(d.valor_servico ?? '') ?? 0
  const csllDaEmpresa = useAliquotaCsll().data ?? 1
  const ibsCbs = useIbsCbs().data
  const tipo = Number(d.tp_ret_piscofins || 0)
  const retemCsll = RETENCOES_PISCOFINS[tipo]?.retidos[2] ?? false

  // Tipo que retém CSLL e a alíquota vazia: a da empresa (configuração).
  useEffect(() => {
    if (retemCsll && !form.getValues('aliquota_csll'))
      form.setValue('aliquota_csll', percentualParaCampo(csllDaEmpresa))
  }, [retemCsll, csllDaEmpresa, form])

  // PIS, COFINS e CSLL saem da conta (o fisco confere): ao mudar o valor, as alíquotas,
  // o tipo de retenção ou o CST, recalcula. Ao abrir uma nota salva, mantém o que ela tem.
  const entrada = [
    d.valor_servico,
    d.aliquota_pis,
    d.aliquota_cofins,
    d.aliquota_csll,
    d.tp_ret_piscofins,
    d.cst_piscofins,
  ].join('|')
  const anterior = useRef(entrada)
  useEffect(() => {
    if (anterior.current === entrada) return
    anterior.current = entrada
    const r = calcularPisCofins({
      valor,
      aliquotaPis: lerValor(d.aliquota_pis ?? ''),
      aliquotaCofins: lerValor(d.aliquota_cofins ?? ''),
      tipoRetencao: tipo,
      cst: d.cst_piscofins ?? '',
      aliquotaCsll: lerValor(d.aliquota_csll ?? ''),
    })
    form.setValue('valor_pis', valorParaCampo(r.pis))
    form.setValue('valor_cofins', valorParaCampo(r.cofins))
    form.setValue('valor_csll', valorParaCampo(r.csll))
  }, [entrada]) // eslint-disable-line react-hooks/exhaustive-deps

  // CP e IRRF pela alíquota: com a porcentagem preenchida, o valor em reais sai da conta.
  // Sem ela, vale o valor digitado.
  const entradaAliquotas = `${d.valor_servico}|${d.aliquota_inss}|${d.aliquota_irrf}`
  const anteriorAliquotas = useRef(entradaAliquotas)
  useEffect(() => {
    if (anteriorAliquotas.current === entradaAliquotas) return
    anteriorAliquotas.current = entradaAliquotas
    for (const [aliquota, campo] of [
      [d.aliquota_inss, 'valor_inss'],
      [d.aliquota_irrf, 'valor_irrf'],
    ] as const) {
      const a = lerValor(aliquota ?? '')
      if (a != null) form.setValue(campo, valorParaCampo(valorPorAliquota(valor, a)))
    }
  }, [entradaAliquotas]) // eslint-disable-line react-hooks/exhaustive-deps

  const contas = {
    aliquota_iss: lerValor(d.aliquota_iss ?? ''),
    valor_servico: valor,
    pis_cofins_retidos: retemPisCofins(tipo),
    tp_ret_piscofins: tipo,
    valor_pis: lerValor(d.valor_pis ?? ''),
    valor_cofins: lerValor(d.valor_cofins ?? ''),
    valor_csll: lerValor(d.valor_csll ?? ''),
    valor_irrf: lerValor(d.valor_irrf ?? ''),
    valor_inss: lerValor(d.valor_inss ?? ''),
  }
  // Uma conta só: cada tributo retido, o total federal (sem ISS) e o total com o ISS.
  const porTributo = retencoes({ ...contas, iss_retido: !!d.iss_retido })
  const federais = somaRetencoes({ ...porTributo, iss: 0 })
  const retido = somaRetencoes(porTributo)
  const [pisRetido, cofinsRetido] = RETENCOES_PISCOFINS[tipo]?.retidos ?? []
  // PIS, COFINS e CSLL: primeiro a soma dos três, depois cada um.
  const contribuicoes = (
    [
      ['PIS', porTributo.pis],
      ['COFINS', porTributo.cofins],
      ['CSLL', porTributo.csll],
    ] as const
  ).filter(([, v]) => v > 0)
  const somaContribuicoes =
    Math.round((porTributo.pis + porTributo.cofins + porTributo.csll) * 100) / 100
  const linhasFederais: { nome: string; valor: number; detalhe?: boolean }[] = [
    ...(contribuicoes.length > 1
      ? [
          { nome: contribuicoes.map(([n]) => n).join(' + '), valor: somaContribuicoes },
          ...contribuicoes.map(([nome, valor]) => ({ nome, valor, detalhe: true })),
        ]
      : contribuicoes.map(([nome, valor]) => ({ nome, valor }))),
    ...(
      [
        ['IRRF', porTributo.irrf],
        ['INSS (CP)', porTributo.inss],
      ] as const
    )
      .filter(([, v]) => v > 0)
      .map(([nome, valor]) => ({ nome, valor })),
  ]

  return (
    <>
      <Card className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="font-bold sm:col-span-2 lg:col-span-4">Serviço</h2>
        <Campo rotulo="Código de tributação nacional" htmlFor="ctn" className="lg:col-span-2">
          <CampoCodigoNfse
            id="ctn"
            lista="tributacao"
            placeholder="Clique para ver a lista ou digite (ex.: dedetização)"
            valor={d.codigo_tributacao ?? ''}
            aoMudar={(c) => form.setValue('codigo_tributacao', c, { shouldDirty: true })}
          />
        </Campo>
        <Campo rotulo="Código NBS" htmlFor="nbs" className="lg:col-span-2">
          <CampoCodigoNfse
            id="nbs"
            lista="nbs"
            placeholder="Clique para ver a lista ou digite (ex.: pragas)"
            valor={d.codigo_nbs ?? ''}
            aoMudar={(c) => form.setValue('codigo_nbs', c, { shouldDirty: true })}
          />
        </Campo>
        <Campo
          rotulo="Município da prestação (IBGE)"
          htmlFor="mun"
          dica="Vazio = cidade do endereço do cliente."
          erro={form.formState.errors.municipio_prestacao?.message}
        >
          <Input
            id="mun"
            inputMode="numeric"
            placeholder="4314902"
            {...form.register('municipio_prestacao')}
          />
        </Campo>
      </Card>

      <Card className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="font-bold sm:col-span-2 lg:col-span-4">Valores</h2>
        <CampoValor
          form={form}
          nome="valor_servico"
          rotulo="Valor do(s) serviço(s) (R$)"
          obrigatorio
        />
        <CampoPercentual form={form} nome="aliquota_iss" rotulo="Alíquota ISS (%)" />
        <TributacaoIss form={form} />
        <Campo rotulo="Tipo de retenção do ISSQN" htmlFor="retiss">
          <Select
            id="retiss"
            value={d.iss_retido ? '2' : '1'}
            onChange={(e) =>
              form.setValue('iss_retido', e.target.value === '2', { shouldDirty: true })
            }
          >
            <option value="1">Não retido</option>
            <option value="2">Retido pelo tomador</option>
          </Select>
        </Campo>
        {d.iss_retido && <AliquotaDaCidade form={form} />}
      </Card>

      <Card className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="font-bold sm:col-span-2 lg:col-span-4">Retenções federais</h2>
        <Campo rotulo="Base de cálculo (R$)" htmlFor="base">
          <Input id="base" readOnly tabIndex={-1} value={valorParaCampo(valor)} />
        </Campo>
        <CampoPercentual form={form} nome="aliquota_inss" rotulo="Alíquota CP (%)" />
        <CampoValor form={form} nome="valor_inss" rotulo="Valor CP retido (R$)" />
        <div className="hidden lg:block" />
        <CampoPercentual form={form} nome="aliquota_irrf" rotulo="Alíquota IRRF (%)" />
        <CampoValor form={form} nome="valor_irrf" rotulo="Valor IRRF retido (R$)" />
        <Campo rotulo="Situação tributária (CST)" htmlFor="cst" className="sm:col-span-2">
          <SelectForm id="cst" control={form.control} name="cst_piscofins">
            <option value="">Padrão da empresa (01 · tributável)</option>
            {Object.entries(CST_PISCOFINS).map(([v, r]) => (
              <option key={v} value={v}>
                {v} · {r}
              </option>
            ))}
          </SelectForm>
        </Campo>
        <Campo
          rotulo="Tipo de retenção PIS/COFINS"
          htmlFor="tpret"
          className="sm:col-span-2 lg:col-span-4"
        >
          <SelectForm id="tpret" control={form.control} name="tp_ret_piscofins">
            {Object.entries(RETENCOES_PISCOFINS).map(([v, r]) => (
              <option key={v} value={v}>
                {r.rotulo}
              </option>
            ))}
          </SelectForm>
        </Campo>
        <CampoPercentual form={form} nome="aliquota_pis" rotulo="Alíquota PIS (%)" />
        <CampoValor form={form} nome="valor_pis" rotulo="Valor PIS (R$)" />
        <CampoPercentual form={form} nome="aliquota_cofins" rotulo="Alíquota COFINS (%)" />
        <CampoValor form={form} nome="valor_cofins" rotulo="Valor COFINS (R$)" />
        {pisRetido && (
          <Campo rotulo="Valor PIS retido (R$)" htmlFor="pisret">
            <Input id="pisret" readOnly tabIndex={-1} value={valorParaCampo(porTributo.pis)} />
          </Campo>
        )}
        {cofinsRetido && (
          <Campo rotulo="Valor COFINS retido (R$)" htmlFor="cofinsret">
            <Input
              id="cofinsret"
              readOnly
              tabIndex={-1}
              value={valorParaCampo(porTributo.cofins)}
            />
          </Campo>
        )}
        {(pisRetido || cofinsRetido) && <div className="hidden lg:col-span-2 lg:block" />}
        {retemCsll && (
          <>
            <CampoPercentual form={form} nome="aliquota_csll" rotulo="Alíquota CSLL (%)" />
            <CampoValor form={form} nome="valor_csll" rotulo="Valor CSLL retido (R$)" />
          </>
        )}
        <div className="flex flex-col justify-end gap-1 text-sm sm:col-span-2 lg:col-span-4 lg:items-end">
          {linhasFederais.length > 0 && (
            <dl className="grid grid-cols-[auto_auto] gap-x-4 text-right">
              {linhasFederais.map(({ nome, valor: v, detalhe }) => (
                <Fragment key={nome}>
                  <dt className={detalhe ? 'text-texto-suave' : undefined}>
                    {detalhe ? `↳ ${nome}` : `${nome} retido${nome.includes('+') ? 's' : ''}`}:
                  </dt>
                  <dd className={detalhe ? 'text-texto-suave' : 'font-semibold'}>
                    {formatarReais(v)}
                  </dd>
                </Fragment>
              ))}
            </dl>
          )}
          <span className={linhasFederais.length > 0 ? 'border-t border-borda pt-1' : undefined}>
            Total tributos federais retidos: <strong>{formatarReais(federais)}</strong>
          </span>
          {d.iss_retido && (
            <span>
              Com o ISS retido: <strong>{formatarReais(retido)}</strong>
            </span>
          )}
          <span>
            Valor líquido a receber:{' '}
            <strong className="text-verde">{formatarReais(valor - retido)}</strong>
          </span>
        </div>
      </Card>

      <Card className="grid gap-4 sm:grid-cols-2">
        <h2 className="font-bold sm:col-span-2">IBS/CBS</h2>
        <Campo rotulo="Situação tributária" htmlFor="ibscst">
          <Input
            id="ibscst"
            readOnly
            tabIndex={-1}
            value={
              ibsCbs ? `${ibsCbs.cst}${ibsCbs.cst === '000' ? ' - Tributação integral' : ''}` : ''
            }
          />
        </Campo>
        <Campo rotulo="Classificação tributária" htmlFor="ibsclass">
          <Input
            id="ibsclass"
            readOnly
            tabIndex={-1}
            value={
              ibsCbs
                ? `${ibsCbs.classificacao}${ibsCbs.classificacao === '000001' ? ' - Situações tributadas integralmente pelo IBS e CBS' : ''}`
                : ''
            }
          />
        </Campo>
        <p className="text-sm text-texto-suave sm:col-span-2">
          Vai igual em todas as notas, pela configuração da empresa. Os valores de IBS e CBS só
          entram a partir de 2027.
        </p>
      </Card>
    </>
  )
}

/**
 * ISS retido pelo tomador: a alíquota é a da cidade de incidência (a da prestação ou a
 * do endereço do cliente), como está no Sistema Nacional. Busca sozinha quando a
 * alíquota está vazia; o botão busca de novo.
 */
function AliquotaDaCidade({ form }: { form: UseFormReturn<Dados> }) {
  const [clienteId, contratoId, municipio, codigo, aliquota] = useWatch({
    control: form.control,
    name: ['cliente_id', 'contrato_id', 'municipio_prestacao', 'codigo_tributacao', 'aliquota_iss'],
  })
  const buscar = useAliquotaIssDaCidade()
  const [aviso, setAviso] = useState<string | null>(null)
  const pronto = !!clienteId && codigo.replace(/\D/g, '').length === 6

  async function consultar() {
    setAviso(null)
    try {
      const r = await buscar.mutateAsync({
        clienteId,
        contratoId: contratoId || null,
        municipio: municipio || null,
        codigoTributacao: codigo,
      })
      if (r.aliquota != null) {
        form.setValue('aliquota_iss', percentualParaCampo(r.aliquota), { shouldDirty: true })
        setAviso(
          `Alíquota do município ${r.municipio} no Sistema Nacional: ${percentualParaCampo(r.aliquota)}%${r.codigoServico ? ` (serviço ${r.codigoServico})` : ''}.`,
        )
      } else
        setAviso(
          `O Sistema Nacional não devolveu alíquota para o município ${r.municipio}. Informe à mão.${r.detalhe ? ` (${r.detalhe})` : ''}`,
        )
    } catch (e) {
      setAviso(mensagemDeErro(e))
    }
  }

  const tentado = useRef('')
  useEffect(() => {
    const chave = `${clienteId}|${municipio}|${codigo}`
    if (!pronto || aliquota || tentado.current === chave) return
    tentado.current = chave
    void consultar()
  }, [pronto, aliquota, clienteId, municipio, codigo]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-lima-claro p-3 text-sm sm:col-span-2 lg:col-span-4">
      <p className="flex-1">
        {aviso ??
          (pronto
            ? 'Retido pelo tomador: o ISS vai pela alíquota da cidade do cliente.'
            : 'Retido pelo tomador: escolha o cliente e o código de tributação para buscar a alíquota da cidade.')}
      </p>
      <Button
        variante="secundario"
        disabled={!pronto || buscar.isPending}
        onClick={() => void consultar()}
      >
        <MapPin className="size-4" aria-hidden />
        {buscar.isPending ? 'Buscando…' : 'Buscar alíquota da cidade'}
      </Button>
    </div>
  )
}

/** tribISSQN e tpImunidade do leiaute nacional. */
const TRIBUTACAO_ISS: Record<string, string> = {
  '1': 'Operação tributável',
  '2': 'Imunidade',
  '3': 'Exportação de serviço',
  '4': 'Não incidência',
}
const IMUNIDADE: Record<string, string> = {
  '1': 'Patrimônio, renda ou serviços (art. 150, VI, a)',
  '2': 'Templos de qualquer culto',
  '3': 'Partidos, sindicatos, educação e assistência social',
  '4': 'Livros, jornais e papel',
  '5': 'Fonogramas e videofonogramas',
  '0': 'Imunidade (tipo não informado)',
}

function TributacaoIss({ form }: { form: UseFormReturn<Dados> }) {
  const trib = useWatch({ control: form.control, name: 'trib_issqn' })
  return (
    <>
      <Campo rotulo="Tributação do ISSQN" htmlFor="tribiss">
        <SelectForm id="tribiss" control={form.control} name="trib_issqn">
          {Object.entries(TRIBUTACAO_ISS).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </SelectForm>
      </Campo>
      {trib === '2' && (
        <Campo rotulo="Tipo imunidade" htmlFor="imun" className="sm:col-span-2">
          <SelectForm id="imun" control={form.control} name="tp_imunidade">
            <option value="">Escolha…</option>
            {Object.entries(IMUNIDADE).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </SelectForm>
        </Campo>
      )}
    </>
  )
}

const CST_PISCOFINS: Record<string, string> = {
  '00': 'Nenhum',
  '01': 'Tributável (alíquota básica)',
  '02': 'Tributável (alíquota diferenciada)',
  '06': 'Alíquota zero',
  '07': 'Isenta',
  '08': 'Sem incidência',
  '09': 'Com suspensão',
}

type CampoTexto = Exclude<keyof Dados, 'tipo' | 'status' | 'iss_retido' | 'pis_cofins_retidos'>

function CampoValor({
  form,
  nome,
  rotulo,
  obrigatorio,
}: {
  form: UseFormReturn<Dados>
  nome: CampoTexto
  rotulo: string
  obrigatorio?: boolean
}) {
  const registro = form.register(nome)
  return (
    <Campo
      rotulo={rotulo}
      htmlFor={nome}
      obrigatorio={obrigatorio}
      erro={form.formState.errors[nome]?.message}
    >
      <Input
        id={nome}
        inputMode="numeric"
        placeholder="0,00"
        {...registro}
        onChange={(e) => {
          e.target.value = mascaraValor(e.target.value)
          void registro.onChange(e)
        }}
      />
    </Campo>
  )
}

function CampoPercentual({
  form,
  nome,
  rotulo,
}: {
  form: UseFormReturn<Dados>
  nome: CampoTexto
  rotulo: string
}) {
  return (
    <Campo rotulo={rotulo} htmlFor={nome} erro={form.formState.errors[nome]?.message}>
      <Input id={nome} inputMode="decimal" placeholder="0,00" {...form.register(nome)} />
    </Campo>
  )
}

/** A proposta enviada ao financeiro no formato das contas da nota (notaDaOs.ts). */
function paraNotaDaProposta(d: PropostaParaNota) {
  const p = d.proposta
  return {
    proposta: p,
    dataServico: d.situacao === 'faturar_antes' ? null : d.data_servico,
    pedidoCompra: p.tem_pedido_compra && !p.aguardando_pedido_compra ? p.pedido_compra : null,
    taxa: d.situacao === 'taxa' ? nomeDaTaxa(d) : null,
  }
}

/** Ao lado da nota da proposta enviada: o financeiro confere o que o sistema puxou. */
function PropostaEnviadaAoLado({ d }: { d: PropostaParaNota }) {
  const p = d.proposta
  const itens = [...p.itens].sort((a, b) => a.ordem - b.ordem)
  const linha = 'flex justify-between gap-3'
  return (
    <Card className="flex flex-col gap-3 border-2 border-verde/40 bg-lima-claro/40 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-titulo text-base font-bold text-verde-escuro">
          Proposta nº {p.numero ?? '—'}
        </h2>
        <a
          href={`/propostas/${p.id}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-verde underline"
        >
          Ver proposta <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
      <p className="font-semibold">
        {rotuloDoEnvio(d)}
        {d.data_servico &&
          ` ${d.situacao === 'taxa' ? 'da visita de' : 'em'} ${formatarData(d.data_servico)}`}
      </p>
      {d.situacao === 'taxa' && d.taxa_valor != null && (
        <p className="rounded-xl border-2 border-alerta bg-alerta/10 p-2 font-bold">
          Nota só da taxa: {formatarReais(d.taxa_valor)} (a proposta abaixo é para referência)
        </p>
      )}
      <dl className="flex flex-col gap-1">
        <div className={linha}>
          <dt className="text-texto-suave">Cliente</dt>
          <dd className="text-right font-semibold">
            {p.cliente?.nome || p.cliente?.nome_fantasia}
          </dd>
        </div>
        {p.cliente?.cpf_cnpj && (
          <div className={linha}>
            <dt className="text-texto-suave">CPF/CNPJ</dt>
            <dd className="text-right">{p.cliente.cpf_cnpj}</dd>
          </div>
        )}
      </dl>
      <ul className="flex flex-col gap-1.5 border-t border-borda pt-2">
        {itens.map((i) => (
          <li key={i.id} className="font-semibold">
            <span className="block">{i.descricao.replace(/\*\*/g, '')}</span>
            <span className="block text-right">
              {i.quantidade !== 1 && `${i.quantidade} × ${formatarReais(i.valor_unitario)} = `}
              {formatarReais(i.quantidade * i.valor_unitario)}
            </span>
          </li>
        ))}
      </ul>
      <dl className="flex flex-col gap-1 border-t border-borda pt-2">
        <div className={`${linha} text-base font-bold`}>
          <dt>Total da proposta</dt>
          <dd>{formatarReais(p.valor_total)}</dd>
        </div>
        <div className={linha}>
          <dt className="text-texto-suave">Prazo</dt>
          <dd className="text-right">
            {p.prazo_pagamento_dias != null
              ? `${descreverPrazos(prazosDe(p))} após o serviço`
              : 'Sem prazo (10 dias)'}
          </dd>
        </div>
        <div className={linha}>
          <dt className="text-texto-suave">Pagamento</dt>
          <dd className="text-right">
            {textoPagamento(null, p.condicao_pagamento, {
              parcelas: p.cartao_parcelas,
              juros: p.cartao_juros,
            }).replace(/\*\*/g, '')}
          </dd>
        </div>
      </dl>
      {p.observacoes && (
        <p className="border-t border-borda pt-2">
          <strong>Obs. da proposta:</strong> {p.observacoes}
        </p>
      )}
      <div className="flex flex-col gap-1 border-t border-borda pt-2">
        <p>
          <strong>Pedido de compra:</strong>{' '}
          {p.aguardando_pedido_compra
            ? 'aguardando (não emitir ainda)'
            : p.tem_pedido_compra
              ? `nº ${p.pedido_compra}`
              : p.tem_pedido_compra === false
                ? 'não tem'
                : 'não informado'}
        </p>
        {p.tem_pedido_compra && <PedidoCompraAnexado clienteId={p.cliente_id} propostaId={p.id} />}
        {d.observacoes && (
          <p className="whitespace-pre-line">
            <strong>Obs. do escritório:</strong> {d.observacoes}
          </p>
        )}
      </div>
    </Card>
  )
}

/** A OS no formato das contas da nota (notaDaOs.ts). */
function paraNota(os: OsParaNotaCompleta): OsParaNota {
  return {
    numero: os.numero,
    data_agendada: os.data_agendada,
    tipo_servico_id: os.tipo_servico_id,
    proposta: os.proposta,
    adicional:
      os.conferencia?.adicional_descricao && os.conferencia.adicional_valor != null
        ? {
            descricao: os.conferencia.adicional_descricao,
            valor: Number(os.conferencia.adicional_valor),
          }
        : null,
    pedidoCompra: os.conferencia?.aguardando_pedido_compra
      ? null
      : os.conferencia?.tem_pedido_compra
        ? os.conferencia.pedido_compra
        : null,
  }
}

/**
 * Rascunho da proposta ao lado da nota da OS: o financeiro confere se o que o sistema
 * puxou (valor, serviço, prazo, pedido de compra) bate com a proposta.
 */
function PropostaAoLado({ os }: { os: OsParaNotaCompleta }) {
  const dados = paraNota(os)
  const p = os.proposta
  const conf = os.conferencia
  const ficha = fichaDaOs(os.ficha_cliente)
  const daOs = new Set(itensDaOs(dados).map((i) => i.id))
  const itens = [...(p?.itens ?? [])].sort((a, b) => a.ordem - b.ordem)
  const valor = valorDaOs(dados)
  const linha = 'flex justify-between gap-3'
  const adicional = dados.adicional

  return (
    <Card className="flex flex-col gap-3 border-2 border-verde/40 bg-lima-claro/40 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-titulo text-base font-bold text-verde-escuro">
          {p ? `Proposta nº ${p.numero ?? '—'}` : 'Sem proposta'}
        </h2>
        {p && (
          <a
            href={`/propostas/${p.id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-verde underline"
          >
            Ver proposta <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
      <p className="text-texto-suave">
        Confira se a nota ao lado puxou tudo certo da proposta antes de registrar.
      </p>

      <dl className="flex flex-col gap-1">
        <div className={linha}>
          <dt className="text-texto-suave">Cliente</dt>
          <dd className="text-right font-semibold">{ficha.nome || ficha.nome_fantasia}</dd>
        </div>
        {ficha.cpf_cnpj && (
          <div className={linha}>
            <dt className="text-texto-suave">CPF/CNPJ</dt>
            <dd className="text-right">{ficha.cpf_cnpj}</dd>
          </div>
        )}
        <div className={linha}>
          <dt className="text-texto-suave">OS</dt>
          <dd className="text-right">
            <Link to={`/os/${os.id}`} className="text-verde underline">
              {os.numero}
            </Link>
            {os.data_agendada && ` · ${formatarData(os.data_agendada)}`}
            {os.tipo?.nome && ` · ${os.tipo.nome}`}
          </dd>
        </div>
      </dl>

      {p ? (
        <>
          <ul className="flex flex-col gap-1.5 border-t border-borda pt-2">
            {itens.map((i) => (
              <li
                key={i.id}
                className={daOs.has(i.id) ? 'font-semibold' : 'text-texto-suave line-through'}
                title={daOs.has(i.id) ? 'Entra nesta nota' : 'Outro serviço da proposta'}
              >
                <span className="block">{i.descricao.replace(/\*\*/g, '')}</span>
                <span className="block text-right">
                  {i.quantidade !== 1 && `${i.quantidade} × ${formatarReais(i.valor_unitario)} = `}
                  {formatarReais(i.quantidade * i.valor_unitario)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="flex flex-col gap-1 border-t border-borda pt-2">
            <div className={linha}>
              <dt className="text-texto-suave">Total da proposta</dt>
              <dd>{formatarReais(p.valor_total)}</dd>
            </div>
            {adicional && (
              <div className={linha}>
                <dt className="text-texto-suave">Desta OS, pela proposta</dt>
                <dd>{formatarReais(valorDaProposta(dados))}</dd>
              </div>
            )}
            {adicional && (
              <div className={linha}>
                <dt className="text-texto-suave">+ Serviço adicional</dt>
                <dd>{formatarReais(adicional.valor)}</dd>
              </div>
            )}
            <div className={`${linha} text-base font-bold`}>
              <dt>Valor desta nota</dt>
              <dd>{formatarReais(valor)}</dd>
            </div>
            <div className={linha}>
              <dt className="text-texto-suave">Prazo</dt>
              <dd className="text-right">
                {p.prazo_pagamento_dias != null
                  ? `${descreverPrazos(prazosDe(p))} após o serviço`
                  : 'Sem prazo (10 dias)'}
              </dd>
            </div>
            <div className={linha}>
              <dt className="text-texto-suave">Pagamento</dt>
              <dd className="text-right">
                {textoPagamento(null, p.condicao_pagamento, {
                  parcelas: p.cartao_parcelas,
                  juros: p.cartao_juros,
                }).replace(/\*\*/g, '')}
              </dd>
            </div>
          </dl>
          {p.observacoes && (
            <p className="border-t border-borda pt-2">
              <strong>Obs. da proposta:</strong> {p.observacoes}
            </p>
          )}
        </>
      ) : (
        <p>Esta OS não saiu de uma proposta: confira o valor e a descrição com o ADM.</p>
      )}

      {adicional && (
        <div className="flex flex-col gap-1 rounded-lg border-2 border-alerta bg-alerta/10 p-2">
          <p className="font-bold">
            Serviço adicional (fora da proposta): {formatarReais(adicional.valor)}
          </p>
          <p className="whitespace-pre-line">{adicional.descricao}</p>
          {!p && <p>Já somado no valor da nota.</p>}
        </div>
      )}

      <div className="flex flex-col gap-1 border-t border-borda pt-2">
        <p>
          <strong>Pedido de compra:</strong>{' '}
          {conf?.aguardando_pedido_compra
            ? 'aguardando (não emitir ainda)'
            : conf?.tem_pedido_compra
              ? `nº ${conf.pedido_compra}`
              : conf?.tem_pedido_compra === false
                ? 'não tem'
                : 'não informado'}
        </p>
        {conf?.tem_pedido_compra && (
          <PedidoCompraAnexado clienteId={os.cliente_id} propostaId={p?.id} />
        )}
        {conf?.observacoes && (
          <p>
            <strong>Obs. do escritório:</strong> {conf.observacoes}
          </p>
        )}
      </div>
    </Card>
  )
}
