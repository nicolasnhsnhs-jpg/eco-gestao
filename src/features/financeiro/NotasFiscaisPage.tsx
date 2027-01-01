import {
  CircleCheck,
  FileCheck,
  FileText,
  HandCoins,
  Landmark,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { formatarData, formatarMes, hojeISO, mesDe } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { juntarEmails } from '@/lib/emails'
import { mensagemDeErro } from '@/lib/erros'
import { useValorAtrasado } from '@/lib/useValorAtrasado'
import { cn } from '@/lib/utils'

import { AntecipacaoModal } from './AntecipacaoModal'
import { totalBruto } from './antecipacao'
import { impostosDaNota, liquidoDaNota } from './controleContratos'
import {
  aceitaBoletoEmLote,
  contaParaAntecipar,
  mesDaVirada,
  naVirada,
  oQueFoiEnviado,
  osDaNota,
  substituidaPela,
  textoEmissao,
  textoSubstituida,
} from './notas'
import {
  BANCOS_DA_UNIDADE,
  NOME_BANCO,
  NOME_TIPO_NOTA,
  useAmbienteNfse,
  useConferirNota,
  useConfigBoleto,
  useEmitirNota,
  useEnviarNotaPorEmail,
  useGerarBoleto,
  useNotasFiscais,
  usePrepararBoletoDoRascunho,
  type BancoBoleto,
  type FiltroNotas,
  type NotaFiscalCompleta,
} from './notasApi'

const ORDENS = {
  az: 'Cliente de A a Z',
  za: 'Cliente de Z a A',
  maior: 'Maior valor primeiro',
  menor: 'Menor valor primeiro',
  vencimento: 'Vencimento mais próximo',
  numero: 'Número da nota',
} as const
type Ordem = keyof typeof ORDENS

function ordenarNotas(notas: NotaFiscalCompleta[], ordem: Ordem) {
  const nome = (n: NotaFiscalCompleta) => n.cliente?.nome_fantasia || n.cliente?.nome || ''
  const porNome = (a: NotaFiscalCompleta, b: NotaFiscalCompleta) =>
    nome(a).localeCompare(nome(b), 'pt-BR', { sensitivity: 'base' })
  const valor = (n: NotaFiscalCompleta) => Number(n.valor_servico)
  switch (ordem) {
    case 'az':
      return [...notas].sort(porNome)
    case 'za':
      return [...notas].sort((a, b) => porNome(b, a))
    case 'maior':
      return [...notas].sort((a, b) => valor(b) - valor(a) || porNome(a, b))
    case 'menor':
      return [...notas].sort((a, b) => valor(a) - valor(b) || porNome(a, b))
    case 'vencimento':
      // Sem vencimento vai para o fim.
      return [...notas].sort(
        (a, b) => (a.vencimento ?? '9999').localeCompare(b.vencimento ?? '9999') || porNome(a, b),
      )
    default:
      return notas // como vem do banco: competência e número, do mais novo ao mais antigo
  }
}

export function NotasFiscaisPage() {
  // Filtros no endereço (?mes=2026-11&tipo=contrato…): "voltar" mantém tudo.
  const [parametros, setParametros] = useSearchParams()
  // Modo antecipar: só notas emitidas com a conta a receber em aberto, do mês inteiro
  // da emissão (?antecipar=1&emissao=2026-11), com caixinhas para escolher. O dia (&dia=2026-11-10)
  // só encurta a lista na tela: as marcadas dos outros dias continuam valendo.
  const antecipando = parametros.get('antecipar') === '1'
  const filtro: FiltroNotas = {
    mes: antecipando ? '' : (parametros.get('mes') ?? ''),
    mesEmissao: antecipando ? (parametros.get('emissao') ?? '') : '',
    tipo: (parametros.get('tipo') as FiltroNotas['tipo']) ?? 'todos',
    status: antecipando
      ? 'emitida'
      : ((parametros.get('status') as FiltroNotas['status']) ?? 'emitida'),
    busca: parametros.get('q') ?? '',
    // As substituídas pelo sistema continuam aparecendo nas emitidas, marcadas.
    comSubstituidas: !antecipando,
  }
  const dia = antecipando ? (parametros.get('dia') ?? '') : ''
  const buscaAtrasada = useValorAtrasado(filtro.busca)
  const notas = useNotasFiscais({ ...filtro, busca: buscaAtrasada })
  const ambiente = useAmbienteNfse()
  const configBoleto = useConfigBoleto()
  // Os rascunhos de contrato do dia 1 ficam numa aba própria, sem misturar com os do dia a dia.
  const nosRascunhos = !antecipando && filtro.status === 'rascunho'
  const todosRascunhos = useNotasFiscais(TODOS_OS_RASCUNHOS)
  const virada = nosRascunhos ? mesDaVirada(todosRascunhos.data ?? [], hojeISO()) : null
  // O aviso do sistema abre com o mês no endereço (?status=rascunho&mes=2027-01).
  const abaVirada =
    !!virada &&
    (parametros.get('aba')
      ? parametros.get('aba') === 'dia1'
      : !!filtro.mes && filtro.mes === mesDe(virada))
  const viradaBloqueada = abaVirada && virada > hojeISO()
  // Na lista de rascunhos, com a emissão ligada: marcar várias e emitir de uma vez.
  const emLote = nosRascunhos && !viradaBloqueada && ambiente.data === 'producao'
  // Na lista de emitidas, com um banco ligado: marcar as sem boleto e gerar de uma vez.
  // Só com o mês escolhido no filtro, para não pegar as notas antigas que nunca tiveram boleto.
  const bancoLigado = BANCOS_DA_UNIDADE.some((b) => configBoleto.data?.ambiente[b] === 'producao')
  const boletoEmLote = !antecipando && filtro.status === 'emitida' && bancoLigado && !!filtro.mes
  const pedirMes = !antecipando && filtro.status === 'emitida' && bancoLigado && !filtro.mes
  // Cada barra só conta as marcadas que estão na lista dela (rascunhos e emitidas são outras notas).
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const conferir = useConferirNota()
  const [antecipacaoAberta, setAntecipacaoAberta] = useState(false)

  function mudar(chave: string, valor: string) {
    const novos = new URLSearchParams(parametros)
    if (valor) novos.set(chave, valor)
    else novos.delete(chave)
    // Trocou o mês da emissão: o dia escolhido era do outro mês.
    if (chave === 'emissao') novos.delete('dia')
    // Trocou o mês ou a situação: a aba dos rascunhos volta a ser a do filtro.
    if (chave === 'mes' || chave === 'status') novos.delete('aba')
    setParametros(novos, { replace: true })
  }

  function abrirAba(aba: 'outros' | 'dia1') {
    const novos = new URLSearchParams(parametros)
    novos.set('aba', aba)
    novos.delete('mes')
    setParametros(novos, { replace: true })
    setMarcadas(new Set())
  }

  function alternarAntecipacao(ligar: boolean) {
    const novos = new URLSearchParams(parametros)
    if (ligar) {
      novos.set('antecipar', '1')
      novos.set('emissao', mesDe(hojeISO()))
      novos.delete('dia')
    } else {
      novos.delete('antecipar')
      novos.delete('emissao')
      novos.delete('dia')
    }
    setParametros(novos, { replace: true })
    setMarcadas(new Set())
  }

  // Ordem da lista: rascunho (ainda sem número) vem de A a Z; as outras pelo número.
  const ordem =
    (parametros.get('ordem') as Ordem) || (filtro.status === 'rascunho' ? 'az' : 'numero')
  const daAba = ordenarNotas(notas.data ?? [], ordem).filter(
    (n) => !virada || naVirada(n, virada) === abaVirada,
  )
  // Rascunhos: quantos já foram conferidos e, se quiser, só os que faltam.
  const conferidas = nosRascunhos ? daAba.filter((n) => n.conferida_em) : []
  const soFaltam = nosRascunhos && parametros.get('faltam') === '1'
  const todasDoFiltro = soFaltam ? daAba.filter((n) => !n.conferida_em) : daAba
  // Na antecipação só aparecem as que dá para antecipar; as outras são contadas à parte.
  const doMes = antecipando ? todasDoFiltro.filter((n) => contaParaAntecipar(n)) : todasDoFiltro
  const doDia = (n: NotaFiscalCompleta) => !dia || n.data_emissao === dia
  const lista = doMes.filter(doDia)
  const foraDaAntecipacao = todasDoFiltro.filter(doDia).length - lista.length
  // Dias do mês que têm nota para antecipar (e o escolhido, mesmo que já não tenha mais).
  const diasComNota = [
    ...new Set([...doMes.map((n) => n.data_emissao), dia].filter((d): d is string => !!d)),
  ].sort()
  // Valem as marcadas de todos os dias do mês, mesmo com a lista mostrando um dia só.
  const notasMarcadas = antecipando ? doMes.filter((n) => marcadas.has(n.id)) : []
  const contasMarcadas = notasMarcadas.map((n) => contaParaAntecipar(n)!)
  const somar = (lista: NotaFiscalCompleta[]) =>
    lista.reduce((s, n) => s + Number(n.valor_servico), 0)
  // Nos totais, a substituída não conta (o valor está na nota nova).
  const queContam = lista.filter((n) => substituidaPela(n) === null)
  const deContrato = queContam.filter((n) => n.tipo === 'contrato')
  const avulsas = queContam.filter((n) => n.tipo === 'avulsa')

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Notas fiscais</h1>
        <div className="flex flex-wrap gap-2">
          <Button variante="secundario" onClick={() => alternarAntecipacao(!antecipando)}>
            {antecipando ? (
              <>
                <X className="size-5" aria-hidden /> Sair da antecipação
              </>
            ) : (
              <>
                <HandCoins className="size-5" aria-hidden /> Antecipar
              </>
            )}
          </Button>
          <Link
            to="/financeiro/notas/nova?tipo=contrato"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-verde px-4 font-semibold text-white hover:bg-verde-escuro"
          >
            <Plus className="size-5" aria-hidden /> Nota de contrato
          </Link>
          <Link
            to="/financeiro/notas/nova?tipo=avulsa"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-borda bg-white px-4 font-semibold text-verde-escuro hover:bg-lima-claro"
          >
            <Plus className="size-5" aria-hidden /> Nota avulsa
          </Link>
        </div>
      </div>

      {antecipando && (
        <div className="mb-4">
          <Aviso>
            Marque as notas que foram antecipadas, de um ou de vários dias do mês, e toque em{' '}
            <strong>Antecipar</strong>. Aparecem as notas emitidas no mês, com a conta a receber em
            aberto e as avulsas ainda sem conta (o sistema acha a conta do cliente ou cria uma no
            Sicredi); os vencimentos dos clientes continuam registrados e no saldo entra só o que
            caiu na conta.{' '}
            <Link to="/financeiro/antecipacoes" className="font-semibold underline">
              Ver antecipações feitas
            </Link>
          </Aviso>
        </div>
      )}

      <Card
        className={cn(
          'mb-4 grid gap-3 p-4 sm:grid-cols-2',
          antecipando ? 'lg:grid-cols-3' : 'lg:grid-cols-5',
        )}
      >
        <label className="relative sm:col-span-2 lg:col-span-1">
          <span className="sr-only">
            Buscar pelo cliente, CNPJ, número da nota, da O.S ou descrição
          </span>
          <Search
            className="pointer-events-none absolute top-3 left-3 size-5 text-texto-suave"
            aria-hidden
          />
          <Input
            type="search"
            placeholder="Cliente, nº da nota ou da O.S"
            className="pl-10"
            value={filtro.busca}
            onChange={(e) => mudar('q', e.target.value)}
          />
        </label>
        <Select
          aria-label="Tipo"
          value={filtro.tipo}
          onChange={(e) => mudar('tipo', e.target.value === 'todos' ? '' : e.target.value)}
        >
          <option value="todos">Contrato e avulsa</option>
          <option value="contrato">Só de contrato</option>
          <option value="avulsa">Só avulsas</option>
        </Select>
        <Select
          aria-label="Situação"
          value={filtro.status}
          disabled={antecipando}
          onChange={(e) => mudar('status', e.target.value === 'emitida' ? '' : e.target.value)}
        >
          <option value="emitida">Emitidas</option>
          <option value="rascunho">Rascunhos (a emitir)</option>
          <option value="cancelada">Canceladas</option>
          <option value="todos">Todas</option>
        </Select>
        {antecipando ? (
          <>
            <Input
              type="month"
              aria-label="Mês da emissão"
              title="Mês da emissão (vazio = todos)"
              value={filtro.mesEmissao}
              onChange={(e) => mudar('emissao', e.target.value)}
            />
            <Select
              aria-label="Dia da emissão"
              value={dia}
              onChange={(e) => mudar('dia', e.target.value)}
            >
              <option value="">Todos os dias</option>
              {diasComNota.map((d) => (
                <option key={d} value={d}>
                  {formatarData(d)}
                </option>
              ))}
            </Select>
          </>
        ) : (
          <Input
            type="month"
            aria-label="Mês de competência"
            title="Mês de competência (vazio = todos)"
            value={filtro.mes}
            onChange={(e) => mudar('mes', e.target.value)}
          />
        )}
        <Select aria-label="Ordem" value={ordem} onChange={(e) => mudar('ordem', e.target.value)}>
          {Object.entries(ORDENS).map(([valor, rotulo]) => (
            <option key={valor} value={valor}>
              {rotulo}
            </option>
          ))}
        </Select>
      </Card>

      {!antecipando && <RascunhosDoMes />}

      {virada && (
        <div
          role="group"
          aria-label="Quais rascunhos"
          className="mb-4 flex flex-wrap gap-1 rounded-xl border border-borda bg-white p-1"
        >
          {(['outros', 'dia1'] as const).map((aba) => {
            const ativa = (aba === 'dia1') === abaVirada
            const quantas = (todosRascunhos.data ?? []).filter(
              (n) => naVirada(n, virada) === (aba === 'dia1'),
            ).length
            return (
              <button
                key={aba}
                type="button"
                aria-pressed={ativa}
                onClick={() => abrirAba(aba)}
                className={cn(
                  'min-h-11 flex-1 rounded-lg px-4 text-sm font-semibold',
                  ativa ? 'bg-verde text-white' : 'text-verde-escuro hover:bg-lima-claro',
                )}
              >
                {aba === 'dia1' ? `Rascunhos para ${diaCurto(virada)}` : 'Outros rascunhos'} (
                {quantas})
              </button>
            )
          })}
        </div>
      )}
      {viradaBloqueada && (
        <p className="mb-3 text-sm text-texto-suave">
          Notas de contrato para conferir agora. A emissão fica liberada a partir de{' '}
          {formatarData(virada)}.
        </p>
      )}

      {notas.isError && <Aviso tipo="erro">{mensagemDeErro(notas.error)}</Aviso>}
      {notas.isPending && <Carregando />}

      {nosRascunhos && notas.isSuccess && daAba.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
          <span role="status">
            <strong>{conferidas.length}</strong> de <strong>{daAba.length}</strong> conferida(s)
            {conferidas.length === daAba.length
              ? ': tudo conferido.'
              : ` · faltam ${daAba.length - conferidas.length}`}
          </span>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
            <input
              type="checkbox"
              className="size-5 accent-verde"
              checked={soFaltam}
              onChange={(e) => mudar('faltam', e.target.checked ? '1' : '')}
            />
            Só as que faltam conferir
          </label>
        </div>
      )}
      {conferir.isError && <Aviso tipo="erro">{mensagemDeErro(conferir.error)}</Aviso>}

      {notas.isSuccess && lista.length === 0 && (
        <Card className="py-10 text-center text-texto-suave">
          {antecipando
            ? 'Nenhuma nota para antecipar com estes filtros.'
            : soFaltam && daAba.length > 0
              ? 'Todas conferidas.'
              : 'Nenhuma nota fiscal com estes filtros.'}
        </Card>
      )}

      {antecipando && notas.isSuccess && foraDaAntecipacao > 0 && (
        <p className="mb-3 text-sm text-texto-suave">
          {foraDaAntecipacao} nota(s) com estes filtros ficaram de fora: já recebidas, antecipadas
          ou sem conta a receber.
        </p>
      )}

      {lista.length > 0 && (
        <>
          {antecipando && (
            <div className="mb-2 px-4">
              <MarcarTodas
                lista={lista}
                marcadas={marcadas}
                aoMarcar={setMarcadas}
                disabled={false}
              />
            </div>
          )}
          {emLote && <EmitirMarcadas lista={lista} marcadas={marcadas} aoMarcar={setMarcadas} />}
          {boletoEmLote && (
            <BoletoDasMarcadas lista={lista} marcadas={marcadas} aoMarcar={setMarcadas} />
          )}
          {pedirMes && (
            <p className="mb-3 text-sm text-texto-suave">
              Para gerar boleto de várias notas de uma vez, escolha o mês de competência no filtro.
            </p>
          )}
          <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-white">
            {lista.map((n) => (
              <LinhaNota
                key={n.id}
                n={n}
                marcada={
                  antecipando || emLote || (boletoEmLote && aceitaBoletoEmLote(n))
                    ? marcadas.has(n.id)
                    : undefined
                }
                antecipacao={antecipando}
                aoConferir={
                  nosRascunhos
                    ? (sim) => conferir.mutate({ notaId: n.id, conferida: sim })
                    : undefined
                }
                conferindo={conferir.isPending && conferir.variables.notaId === n.id}
                aoMarcar={(sim) => {
                  const novas = new Set(marcadas)
                  if (sim) novas.add(n.id)
                  else novas.delete(n.id)
                  setMarcadas(novas)
                }}
              />
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap justify-end gap-x-6 gap-y-1 text-sm">
            <span>
              {deContrato.length} de contrato:{' '}
              <strong className="text-verde">{formatarReais(somar(deContrato))}</strong>
            </span>
            <span>
              {avulsas.length} avulsa(s):{' '}
              <strong className="text-verde">{formatarReais(somar(avulsas))}</strong>
            </span>
            <span>
              {nosRascunhos ? 'Total bruto' : 'Total'}:{' '}
              <strong>{formatarReais(somar(queContam))}</strong>
            </span>
            {nosRascunhos && (
              <span>
                Total líquido:{' '}
                <strong className="text-verde">
                  {formatarReais(queContam.reduce((s, n) => s + liquidoDaNota(n), 0))}
                </strong>
              </span>
            )}
          </div>
        </>
      )}

      {antecipando && contasMarcadas.length > 0 && (
        <div className="sticky bottom-4 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-white p-3 shadow-lg">
          <p className="text-sm">
            {contasMarcadas.length} nota(s) marcada(s) · A receber{' '}
            <strong className="text-verde">
              {formatarReais(totalBruto(contasMarcadas.map((l) => l.valor ?? 0)))}
            </strong>
          </p>
          <Button onClick={() => setAntecipacaoAberta(true)}>
            <HandCoins className="size-5" aria-hidden /> Antecipar
          </Button>
        </div>
      )}

      <AntecipacaoModal
        aberto={antecipacaoAberta}
        selecionados={contasMarcadas}
        notas={notasMarcadas.map((n) => n.id)}
        aoFechar={() => setAntecipacaoAberta(false)}
        aoAntecipar={() => {
          setAntecipacaoAberta(false)
          setMarcadas(new Set())
        }}
      />
    </>
  )
}

export function LinhaNota({
  n,
  marcada,
  aoMarcar,
  antecipacao,
  aoConferir,
  conferindo,
}: {
  n: NotaFiscalCompleta
  /** Com valor, a linha ganha a caixa de marcar (emissão em lote). */
  marcada?: boolean
  aoMarcar?: (sim: boolean) => void
  /** Na antecipação mostra o líquido da nota (o valor do boleto, que é o antecipado). */
  antecipacao?: boolean
  /** Na lista de rascunhos: o botão "Conferir" / "Conferida". */
  aoConferir?: (sim: boolean) => void
  conferindo?: boolean
}) {
  const cancelada = n.status === 'cancelada'
  const substituida = substituidaPela(n)
  const rascunho = n.status === 'rascunho'
  const envioPendente = n.status === 'emitida' && !!n.pdf && !n.enviada_em
  const ordens = osDaNota(n)
  return (
    <li className={cn('flex items-center', aoConferir && 'flex-wrap sm:flex-nowrap')}>
      {marcada !== undefined && (
        <label className="flex min-h-11 cursor-pointer items-center self-stretch pl-4">
          <span className="sr-only">Marcar esta nota</span>
          <input
            type="checkbox"
            className="size-5 accent-verde"
            checked={marcada}
            onChange={(e) => aoMarcar?.(e.target.checked)}
          />
        </label>
      )}
      <Link
        to={`/financeiro/notas/${n.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-fundo-suave"
      >
        <FileText
          className={cn(
            'size-6 shrink-0',
            cancelada ? 'text-texto-suave' : rascunho ? 'text-alerta' : 'text-verde',
          )}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className={cn('truncate font-semibold', cancelada && 'line-through')}>
            {rascunho ? 'Rascunho' : n.numero ? `NF ${n.numero}` : 'NF sem número'} ·{' '}
            {n.cliente?.nome_fantasia || n.cliente?.nome}
          </p>
          <p className="truncate text-sm text-texto-suave">
            {[
              !rascunho && `Emitida ${formatarData(n.data_emissao)}`,
              // Razão social quando a lista mostra o nome fantasia (ex.: Lar de Idosos São José).
              n.cliente?.nome_fantasia &&
                n.cliente.nome &&
                n.cliente.nome.toLowerCase() !== n.cliente.nome_fantasia.toLowerCase() &&
                n.cliente.nome,
              formatarMes(n.competencia),
              n.vencimento && `vence ${formatarData(n.vencimento)}`,
              n.contrato?.descricao,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {ordens.length > 0 && (
            <p className="text-sm font-semibold text-verde-escuro">
              {ordens.map((o) => o.numero).join(', ')}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {rascunho ? (
            // No rascunho, bruto e líquido juntos: dá para conferir sem abrir a nota.
            <div className="text-right text-sm">
              <p>
                <span className="text-texto-suave">Bruto</span>{' '}
                <strong>{formatarReais(n.valor_servico)}</strong>
              </p>
              <p>
                <span className="text-texto-suave">Líquido</span>{' '}
                <strong className="text-verde">{formatarReais(liquidoDaNota(n))}</strong>
              </p>
              <p className="text-xs text-texto-suave">{impostosDaNota(n) || 'sem retenção'}</p>
              {n.iss_retido && !n.aliquota_iss && (
                <p className="text-xs font-semibold text-alerta">ISS retido sem alíquota</p>
              )}
            </div>
          ) : (
            <strong className="text-sm">
              {formatarReais(
                antecipacao ? (contaParaAntecipar(n)?.valor ?? n.valor_servico) : n.valor_servico,
              )}
            </strong>
          )}
          <span className="flex gap-1">
            {substituida !== null ? (
              <Etiqueta cor="cinza">{textoSubstituida(substituida)}</Etiqueta>
            ) : (
              cancelada && <Etiqueta cor="perigo">Cancelada</Etiqueta>
            )}
            {rascunho && n.erro_emissao && <Etiqueta cor="perigo">Erro na emissão</Etiqueta>}
            {rascunho && <Etiqueta cor="alerta">A emitir</Etiqueta>}
            {envioPendente && <Etiqueta cor="perigo">Envio pendente</Etiqueta>}
            {n.enviada_em && <Etiqueta cor="cinza">Enviada</Etiqueta>}
            <Etiqueta cor={n.tipo === 'contrato' ? 'verde' : 'alerta'}>
              {NOME_TIPO_NOTA[n.tipo]}
            </Etiqueta>
          </span>
        </div>
      </Link>
      {aoConferir && (
        <div className="basis-full px-4 pb-3 sm:basis-auto sm:py-2 sm:pl-0">
          <button
            type="button"
            aria-pressed={!!n.conferida_em}
            disabled={conferindo}
            title={n.conferida_em ? 'Toque para desmarcar' : 'Marcar esta nota como conferida'}
            onClick={() => aoConferir(!n.conferida_em)}
            className={cn(
              'inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-semibold disabled:opacity-60 sm:w-32',
              n.conferida_em
                ? 'border-verde bg-verde text-white hover:bg-verde-escuro'
                : 'border-borda bg-white text-verde-escuro hover:bg-lima-claro',
            )}
          >
            {n.conferida_em && <CircleCheck className="size-4" aria-hidden />}
            {n.conferida_em ? 'Conferida' : 'Conferir'}
          </button>
        </div>
      )}
    </li>
  )
}

const TODOS_OS_RASCUNHOS: FiltroNotas = { mes: '', tipo: 'todos', status: 'rascunho', busca: '' }

/** "2027-01-01" → "01/01/27". */
const diaCurto = (iso: string) => formatarData(iso).replace(/\d{2}(\d{2})$/, '$1')

/** Aviso no topo: rascunhos que ainda não foram emitidos; os do dia 1 contam à parte. */
function RascunhosDoMes() {
  const [parametros, setParametros] = useSearchParams()
  const rascunhos = useNotasFiscais(TODOS_OS_RASCUNHOS)
  const todos = rascunhos.data ?? []
  if (todos.length === 0 || parametros.get('status') === 'rascunho') return null
  const virada = mesDaVirada(todos, hojeISO())
  const doDia1 = virada ? todos.filter((n) => naVirada(n, virada)).length : 0
  const outros = todos.length - doDia1
  const abrir = (aba: 'outros' | 'dia1') =>
    setParametros({ status: 'rascunho', aba }, { replace: true })
  return (
    <div className="mb-4 space-y-2 rounded-xl border border-alerta/30 bg-amber-50 px-4 py-3 text-sm">
      {outros > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            <strong>{outros}</strong> nota(s) em rascunho, para conferir e emitir.
          </span>
          <button
            type="button"
            className="font-semibold text-verde-escuro underline"
            onClick={() => abrir('outros')}
          >
            Ver rascunhos
          </button>
        </div>
      )}
      {virada && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            <strong>{doDia1}</strong> nota(s) de contrato em rascunho para {diaCurto(virada)}.
          </span>
          <button
            type="button"
            className="font-semibold text-verde-escuro underline"
            onClick={() => abrir('dia1')}
          >
            Ver rascunhos para {diaCurto(virada)}
          </button>
        </div>
      )}
    </div>
  )
}

type Progresso = {
  feitas: number
  total: number
  linhas: { id: string; nome: string; ok: boolean; texto: string }[]
}

const nomeDaNota = (n: NotaFiscalCompleta) => n.cliente?.nome_fantasia || n.cliente?.nome || ''

/** Passa pelas notas uma de cada vez (o erro de uma não para as outras), com progresso. */
function useLote() {
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const rodando = !!progresso && progresso.feitas < progresso.total
  async function rodar(
    notas: NotaFiscalCompleta[],
    fazer: (n: NotaFiscalCompleta) => Promise<string>,
  ) {
    const p: Progresso = { feitas: 0, total: notas.length, linhas: [] }
    setProgresso({ ...p })
    for (const n of notas) {
      try {
        p.linhas.push({ id: n.id, nome: nomeDaNota(n), ok: true, texto: await fazer(n) })
      } catch (erro) {
        p.linhas.push({ id: n.id, nome: nomeDaNota(n), ok: false, texto: mensagemDeErro(erro) })
      }
      p.feitas++
      setProgresso({ ...p, linhas: [...p.linhas] })
    }
  }
  return { progresso, rodando, rodar }
}

function ProgressoLote({
  progresso,
  rodando,
  feito,
  seErro,
}: {
  progresso: Progresso | null
  rodando: boolean
  /** "emitida(s)", "com boleto"… */
  feito: string
  seErro: string
}) {
  if (!progresso) return null
  const comErro = progresso.linhas.filter((l) => !l.ok)
  return (
    <>
      <div
        className="h-2 overflow-hidden rounded-full bg-fundo-suave"
        role="progressbar"
        aria-label="Andamento"
        aria-valuenow={progresso.feitas}
        aria-valuemax={progresso.total}
      >
        <div
          className="h-full bg-verde transition-all"
          style={{ width: `${(progresso.feitas / progresso.total) * 100}%` }}
        />
      </div>
      {!rodando && (
        <Aviso tipo={comErro.length ? 'erro' : 'sucesso'}>
          {progresso.total - comErro.length} de {progresso.total} {feito}.
          {comErro.length > 0 && ` ${seErro}`}
        </Aviso>
      )}
      {progresso.linhas.length > 0 && (
        <ul className="max-h-64 overflow-y-auto text-sm">
          {progresso.linhas.map((l) => (
            <li key={l.id} className={cn('py-1', l.ok ? 'text-verde-escuro' : 'text-perigo')}>
              <strong>{l.nome}:</strong> {l.texto}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function MarcarTodas({
  lista,
  marcadas,
  aoMarcar,
  disabled,
  rotulo = 'Marcar todas',
}: {
  lista: NotaFiscalCompleta[]
  marcadas: Set<string>
  aoMarcar: (s: Set<string>) => void
  disabled: boolean
  rotulo?: string
}) {
  const todas = lista.length > 0 && lista.every((n) => marcadas.has(n.id))
  // Mexe só nas que estão na lista: na antecipação, as marcadas de outro dia ficam.
  function alternar() {
    const novas = new Set(marcadas)
    for (const n of lista) {
      if (todas) novas.delete(n.id)
      else novas.add(n.id)
    }
    aoMarcar(novas)
  }
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
      <input
        type="checkbox"
        className="size-5 accent-verde"
        checked={todas}
        disabled={disabled || lista.length === 0}
        onChange={alternar}
      />
      {rotulo} ({lista.length})
    </label>
  )
}

/**
 * Barra acima da lista de rascunhos: marca todas e emite as marcadas, uma a uma. Nas notas
 * por boleto, dá para escolher o banco: o boleto sai junto na emissão e vai no mesmo e-mail.
 * "Só emitir" para antes do boleto e do e-mail: o financeiro anexa o boleto e envia depois.
 */
function EmitirMarcadas({
  lista,
  marcadas,
  aoMarcar,
}: {
  lista: NotaFiscalCompleta[]
  marcadas: Set<string>
  aoMarcar: (s: Set<string>) => void
}) {
  const emitir = useEmitirNota()
  const preparar = usePrepararBoletoDoRascunho()
  const config = useConfigBoleto()
  const ligados = BANCOS_DA_UNIDADE.filter((b) => config.data?.ambiente[b] === 'producao')
  // "" = como está em cada nota; "sem" = nenhuma gera boleto; ou o banco de todas.
  const [boleto, setBoleto] = useState<'' | 'sem' | BancoBoleto>('')
  const [soEmitiu, setSoEmitiu] = useState(false)
  const { progresso, rodando, rodar } = useLote()
  const escolhidas = lista.filter((n) => marcadas.has(n.id))
  const porBoleto = escolhidas.filter((n) => n.forma_pagamento === 'boleto')
  const conferidas = lista.filter((n) => n.conferida_em)

  async function emitirTodas(enviar: boolean) {
    const semConferir = escolhidas.filter((n) => !n.conferida_em).length
    const falta = semConferir
      ? ` Atenção: ${semConferir} ainda não foram marcadas como conferidas.`
      : ''
    const comBoleto =
      boleto && boleto !== 'sem' && porBoleto.length
        ? ` ${porBoleto.length} delas por boleto: o boleto sai no ${NOME_BANCO[boleto]} e vai junto no e-mail.`
        : ''
    if (
      !window.confirm(
        enviar
          ? `Emitir e ENVIAR ${escolhidas.length} nota(s) agora? Elas vão para o Sistema Nacional NFS-e e o PDF segue a cada cliente.${comBoleto}${falta}`
          : `Só emitir ${escolhidas.length} nota(s) agora? Elas vão para o Sistema Nacional NFS-e, mas nada é enviado aos clientes e nenhum boleto é gerado. Depois anexe o boleto em cada nota e clique em Enviar.${falta}`,
      )
    )
      return
    setSoEmitiu(!enviar)
    // Uma de cada vez: a Sefin recusa pedidos demais seguidos.
    await rodar(escolhidas, async (n) => {
      if (enviar && boleto && n.forma_pagamento === 'boleto')
        await preparar.mutateAsync({ notaId: n.id, banco: boleto === 'sem' ? null : boleto })
      return textoEmissao(await emitir.mutateAsync({ notaId: n.id, enviar }))
    })
    aoMarcar(new Set())
  }

  return (
    <Card className="mb-3 flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <MarcarTodas lista={lista} marcadas={marcadas} aoMarcar={aoMarcar} disabled={rodando} />
          {conferidas.length > 0 && conferidas.length < lista.length && (
            <MarcarTodas
              lista={conferidas}
              marcadas={marcadas}
              aoMarcar={aoMarcar}
              disabled={rodando}
              rotulo="Marcar as conferidas"
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ligados.length > 0 && (
            <Select
              aria-label="Boleto das notas por boleto"
              className="w-auto"
              value={boleto}
              disabled={rodando}
              onChange={(e) => setBoleto(e.target.value as typeof boleto)}
            >
              <option value="">Boleto: como está em cada nota</option>
              {ligados.map((b) => (
                <option key={b} value={b}>
                  Gerar boleto no {NOME_BANCO[b]}
                </option>
              ))}
              <option value="sem">Sem boleto (gerar depois)</option>
            </Select>
          )}
          <Button
            variante="secundario"
            disabled={rodando || escolhidas.length === 0}
            onClick={() => void emitirTodas(false)}
          >
            <FileCheck className="size-4" aria-hidden />
            {rodando && soEmitiu
              ? `Emitindo ${progresso!.feitas + 1} de ${progresso!.total}…`
              : `Só emitir (${escolhidas.length})`}
          </Button>
          <Button
            disabled={rodando || escolhidas.length === 0}
            onClick={() => void emitirTodas(true)}
          >
            <Send className="size-4" aria-hidden />
            {rodando && !soEmitiu
              ? `Emitindo ${progresso!.feitas + 1} de ${progresso!.total}…`
              : `Emitir e enviar (${escolhidas.length})`}
          </Button>
        </div>
      </div>
      <p className="text-sm text-texto-suave">
        <strong>Só emitir</strong>: não manda nada ao cliente nem gera boleto. Depois anexe o boleto
        na nota e clique em Enviar.
      </p>
      <ProgressoLote
        progresso={progresso}
        rodando={rodando}
        feito={soEmitiu ? 'emitida(s), sem enviar ao cliente' : 'emitida(s)'}
        seErro="As que deram erro continuam na lista como rascunho."
      />
    </Card>
  )
}

/**
 * Barra acima da lista de emitidas: marca as notas sem boleto e gera o boleto de todas no
 * banco escolhido, uma a uma; com "enviar", cada cliente já recebe a nota e o boleto.
 */
function BoletoDasMarcadas({
  lista,
  marcadas,
  aoMarcar,
}: {
  lista: NotaFiscalCompleta[]
  marcadas: Set<string>
  aoMarcar: (s: Set<string>) => void
}) {
  const gerar = useGerarBoleto()
  const enviarEmail = useEnviarNotaPorEmail()
  const config = useConfigBoleto()
  const [enviar, setEnviar] = useState(true)
  const [banco, setBanco] = useState<BancoBoleto | null>(null)
  const { progresso, rodando, rodar } = useLote()
  const aceitas = lista.filter(aceitaBoletoEmLote)
  const escolhidas = aceitas.filter((n) => marcadas.has(n.id))
  const ligados = BANCOS_DA_UNIDADE.filter((b) => config.data?.ambiente[b] === 'producao')

  async function gerarTodas(b: BancoBoleto) {
    if (
      !window.confirm(
        `Gerar o boleto de ${escolhidas.length} nota(s) no ${NOME_BANCO[b]}?${enviar ? ' Cada cliente recebe por e-mail a nota e o boleto.' : ''}`,
      )
    )
      return
    setBanco(b)
    await rodar(escolhidas, async (n) => {
      const r = await gerar.mutateAsync({ notaId: n.id, banco: b })
      const texto = `boleto de ${formatarReais(r.valor)}, vence ${formatarData(r.vencimento)}`
      if (!enviar) return `${texto}.`
      if (!n.pdf) throw new Error(`${texto}, mas a nota ainda não tem PDF: não foi enviada.`)
      const e = await enviarEmail.mutateAsync({ notaId: n.id })
      if (!e.enviada) throw new Error(`${texto}, mas o e-mail não foi: ${e.motivo}`)
      return `${texto}; ${oQueFoiEnviado(e.comBoleto, e.boletos).toLowerCase()} para ${juntarEmails(e.para)}.`
    })
    aoMarcar(new Set())
  }

  if (aceitas.length === 0 && !progresso) return null
  return (
    <Card className="mb-3 flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MarcarTodas
          lista={aceitas}
          marcadas={marcadas}
          aoMarcar={aoMarcar}
          disabled={rodando}
          rotulo="Marcar todas sem boleto"
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-verde"
              checked={enviar}
              disabled={rodando}
              onChange={(e) => setEnviar(e.target.checked)}
            />
            Enviar ao cliente logo depois
          </label>
          {BANCOS_DA_UNIDADE.map((b) => (
            <Button
              key={b}
              disabled={rodando || escolhidas.length === 0 || !ligados.includes(b)}
              title={ligados.includes(b) ? undefined : `O ${NOME_BANCO[b]} ainda não está valendo.`}
              onClick={() => void gerarTodas(b)}
            >
              <Landmark className="size-4" aria-hidden />
              {rodando && banco === b
                ? `Gerando ${progresso!.feitas + 1} de ${progresso!.total}…`
                : `Boleto no ${NOME_BANCO[b]} (${escolhidas.length})`}
            </Button>
          ))}
        </div>
      </div>
      <ProgressoLote
        progresso={progresso}
        rodando={rodando}
        feito={enviar ? 'com boleto e enviada(s)' : 'com boleto'}
        seErro="Confira as que deram erro: a nota fica como estava ou com o boleto já gerado."
      />
    </Card>
  )
}
