import { Link, useSearchParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { formatarData, hojeISO, mesDe, somarDias, somarMeses } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import { NOME_STATUS_OS } from '../os/api'
import { useFaturamento, type NotaFiscalCompleta } from './notasApi'
import { LinhaNota } from './NotasFiscaisPage'
import { projetarMes, resumirNaoFaturadas, valorProvavel } from './projecaoFaturamento'
import { useContratoAEmitir, useOsNaoFaturadasDoMes } from './projecaoFaturamentoApi'

/** "2026-11" → primeiro e último dia do mês. */
function diasDoMes(mes: string): [string, string] {
  const inicio = `${mes}-01`
  return [inicio, somarDias(somarMeses(inicio, 1), -1)]
}

/**
 * Quanto a empresa faturou num mês ou num período (de tal dia até tal dia):
 * as notas emitidas nessas datas, na ordem de emissão, com os totais.
 */
export function FaturamentoPage() {
  // Filtro no endereço (?mes=2026-11 ou ?de=…&ate=…): "voltar" da nota mantém tudo.
  const [parametros, setParametros] = useSearchParams()
  const porPeriodo = parametros.get('modo') === 'periodo'
  const mes = parametros.get('mes') || mesDe(hojeISO())
  const [inicioMes, fimMes] = diasDoMes(mes)
  const de = porPeriodo ? (parametros.get('de') ?? inicioMes) : inicioMes
  const ate = porPeriodo ? (parametros.get('ate') ?? fimMes) : fimMes
  const periodoInvalido = !de || !ate || de > ate

  const notas = useFaturamento(de, ate)
  const lista = periodoInvalido ? [] : (notas.data ?? [])

  function mudar(valores: Record<string, string>) {
    const novos = new URLSearchParams(parametros)
    for (const [chave, valor] of Object.entries(valores)) {
      if (valor) novos.set(chave, valor)
      else novos.delete(chave)
    }
    setParametros(novos, { replace: true })
  }

  const somar = (l: NotaFiscalCompleta[]) => l.reduce((s, n) => s + Number(n.valor_servico), 0)
  const deContrato = lista.filter((n) => n.tipo === 'contrato')
  const avulsas = lista.filter((n) => n.tipo === 'avulsa')
  const total = somar(lista)

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Faturamento</h1>

      <Card className="mb-4 flex flex-wrap items-end gap-3 p-4">
        <div
          role="group"
          aria-label="Escolher por"
          className="flex rounded-xl border border-borda bg-white p-1"
        >
          {[
            { rotulo: 'Mês', ligado: !porPeriodo, modo: '' },
            { rotulo: 'Período', ligado: porPeriodo, modo: 'periodo' },
          ].map((b) => (
            <button
              key={b.rotulo}
              type="button"
              aria-pressed={b.ligado}
              className={cn(
                'min-h-10 rounded-lg px-4 text-sm font-semibold',
                b.ligado ? 'bg-verde text-white' : 'text-texto-suave hover:bg-lima-claro',
              )}
              // Ao trocar para período, já começa com o mês que estava escolhido.
              onClick={() =>
                mudar(
                  b.modo
                    ? { modo: 'periodo', de: inicioMes, ate: fimMes }
                    : { modo: '', de: '', ate: '' },
                )
              }
            >
              {b.rotulo}
            </button>
          ))}
        </div>

        {porPeriodo ? (
          <>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              De
              <Input type="date" value={de} onChange={(e) => mudar({ de: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Até
              <Input type="date" value={ate} onChange={(e) => mudar({ ate: e.target.value })} />
            </label>
          </>
        ) : (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Mês da emissão
            <Input type="month" value={mes} onChange={(e) => mudar({ mes: e.target.value })} />
          </label>
        )}
      </Card>

      {periodoInvalido && (
        <Aviso tipo="erro">Escolha as duas datas, com a data inicial antes da final.</Aviso>
      )}
      {notas.isError && <Aviso tipo="erro">{mensagemDeErro(notas.error)}</Aviso>}
      {!periodoInvalido && notas.isPending && <Carregando />}

      {!periodoInvalido && notas.isSuccess && (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-sm text-texto-suave">
                Faturamento de {formatarData(de)} a {formatarData(ate)}
              </p>
              <p className="text-2xl font-bold text-verde">{formatarReais(total)}</p>
              <p className="text-sm text-texto-suave">{lista.length} nota(s) emitida(s)</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-texto-suave">De contrato</p>
              <p className="text-xl font-bold">{formatarReais(somar(deContrato))}</p>
              <p className="text-sm text-texto-suave">{deContrato.length} nota(s)</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-texto-suave">Avulsas</p>
              <p className="text-xl font-bold">{formatarReais(somar(avulsas))}</p>
              <p className="text-sm text-texto-suave">{avulsas.length} nota(s)</p>
            </Card>
          </div>

          {!porPeriodo && (
            <ProjecaoDoMes
              mes={mes}
              inicio={inicioMes}
              fim={fimMes}
              contratoEmitido={somar(deContrato)}
              avulsasEmitidas={somar(avulsas)}
            />
          )}

          {lista.length === 0 ? (
            <Card className="py-10 text-center text-texto-suave">
              Nenhuma nota emitida nessas datas.
            </Card>
          ) : (
            <>
              <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-white">
                {lista.map((n) => (
                  <LinhaNota key={n.id} n={n} />
                ))}
              </ul>
              <p className="mt-3 text-right text-sm">
                Total: <strong>{formatarReais(total)}</strong>
              </p>
            </>
          )}
          <p className="mt-2 text-sm text-texto-suave">
            Conta o valor do serviço das notas emitidas, pela data de emissão. Notas canceladas e
            rascunhos ficam de fora.
          </p>
        </>
      )}
    </>
  )
}

/**
 * Projeção do mês (só no mês corrente) e os serviços avulsos agendados no mês que
 * ainda não foram faturados.
 */
function ProjecaoDoMes(props: {
  mes: string
  inicio: string
  fim: string
  contratoEmitido: number
  avulsasEmitidas: number
}) {
  const hoje = hojeISO()
  const mesAtual = props.mes === mesDe(hoje)
  const passado = props.fim < hoje
  const contratoAEmitir = useContratoAEmitir(props.inicio, props.fim)
  const os = useOsNaoFaturadasDoMes(props.inicio, props.fim)

  if (contratoAEmitir.isError || os.isError)
    return <Aviso tipo="erro">{mensagemDeErro(contratoAEmitir.error ?? os.error)}</Aviso>
  if (contratoAEmitir.isPending || os.isPending) return <Carregando />

  const aEmitir = contratoAEmitir.data
  const resumo = resumirNaoFaturadas(os.data)
  const faturado = props.contratoEmitido + props.avulsasEmitidas
  const projecao = projetarMes({
    inicio: props.inicio,
    fim: props.fim,
    hoje,
    avulsasEmitidas: props.avulsasEmitidas,
    contratoEmitido: props.contratoEmitido,
    contratoAEmitir: aEmitir.valor,
  })
  const comTudo = faturado + aEmitir.valor + resumo.total

  return (
    <div className="mb-4 flex flex-col gap-4">
      <div className={cn('grid gap-4', mesAtual && 'sm:grid-cols-2')}>
        {mesAtual && (
          <Card className="p-4">
            <p className="text-sm text-texto-suave">Projeção: no ritmo de hoje, o mês fecha em</p>
            <p className="text-2xl font-bold text-verde">{formatarReais(projecao.total)}</p>
            <p className="mt-1 text-sm text-texto-suave">
              Avulsas: {formatarReais(props.avulsasEmitidas)} em {projecao.diasPassados} de{' '}
              {projecao.diasDoMes} dias úteis → {formatarReais(projecao.avulsasProjetadas)} no mês.
            </p>
            <p className="text-sm text-texto-suave">
              Contrato: {formatarReais(projecao.contrato)}
              {aEmitir.quantidade > 0 &&
                ` (com ${formatarReais(aEmitir.valor)} em ${aEmitir.quantidade} rascunho(s) ainda a emitir)`}
              , não segue o ritmo (sai no dia 01).
            </p>
          </Card>
        )}
        <Card className="p-4">
          <p className="text-sm text-texto-suave">
            {passado ? 'Se faturar o que ficou pendente' : 'Se faturar tudo o que está agendado'}, o
            mês fecha em
          </p>
          <p className="text-2xl font-bold">{formatarReais(comTudo)}</p>
          <p className="mt-1 text-sm text-texto-suave">
            Já faturado {formatarReais(faturado)}
            {aEmitir.valor > 0 && ` + contrato a emitir ${formatarReais(aEmitir.valor)}`} +
            agendados não faturados {formatarReais(resumo.total)}.
          </p>
        </Card>
      </div>

      <Card className="p-4">
        <p className="text-sm text-texto-suave">
          Serviços avulsos agendados no mês e não faturados
        </p>
        <p className="text-xl font-bold">
          {formatarReais(resumo.total)}{' '}
          <span className="text-sm font-normal text-texto-suave">· {os.data.length} O.S</span>
        </p>
        <ul className="mt-1 text-sm">
          <li>
            Já realizados, esperando a nota:{' '}
            <strong>{formatarReais(resumo.realizadas.valor)}</strong> (
            {resumo.realizadas.quantidade} O.S)
          </li>
          <li>
            Ainda vão ser realizados: <strong>{formatarReais(resumo.aRealizar.valor)}</strong> (
            {resumo.aRealizar.quantidade} O.S)
          </li>
          {resumo.semValor > 0 && (
            <li className="text-alerta">
              {resumo.semValor} O.S sem proposta ligada: valor desconhecido, fora da soma.
            </li>
          )}
        </ul>
        {os.data.length > 0 && (
          <details className="mt-2 rounded-xl border border-borda open:bg-fundo-suave/40">
            <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Ver as O.S</summary>
            <ul className="divide-y divide-borda text-sm">
              {os.data.map((o) => {
                const valor = valorProvavel(o)
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-x-3 px-3 py-2">
                    <span className="w-20">{formatarData(o.data_agendada)}</span>
                    <Link className="text-verde underline" to={`/os/${o.id}`}>
                      {o.numero}
                    </Link>
                    <span className="text-texto-suave">
                      {NOME_STATUS_OS[o.status as keyof typeof NOME_STATUS_OS] ?? o.status}
                      {o.etapas_total && o.etapas_total > 1 && ` · em ${o.etapas_total} etapas`}
                    </span>
                    <span className="ml-auto font-semibold">
                      {valor == null ? 'sem proposta' : formatarReais(valor)}
                    </span>
                  </li>
                )
              })}
            </ul>
          </details>
        )}
        <p className="mt-2 text-sm text-texto-suave">
          O.S de contrato ficam de fora (entram na nota mensal). Valor pela proposta da O.S (serviço
          em etapas: dividido pelas etapas) mais o adicional da conferência. Dias úteis de segunda a
          sexta, sem descontar feriados.
        </p>
      </Card>
    </div>
  )
}
