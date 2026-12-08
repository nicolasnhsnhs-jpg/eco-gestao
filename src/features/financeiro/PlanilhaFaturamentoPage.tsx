import { FileDown, FileSpreadsheet } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { formatarData, hojeISO, mesDe, somarDias, somarMeses } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'
import { gerarXlsx, TIPO_XLSX } from '@/lib/xlsx'

import { AlternarPlanilha } from './AlternarPlanilha'
import { usePlanilhaFaturamento, type FiltroPlanilha } from './planilhaApi'
import {
  formatarPercentual,
  formatarValorPlanilha as v,
  planilhaParaExcel,
  textoSituacao,
  totaisDaPlanilha,
  type LinhaPlanilha,
} from './planilhaFaturamento'

type Modo = 'mes' | 'dia' | 'periodo'

const MODOS: { modo: Modo; rotulo: string }[] = [
  { modo: 'mes', rotulo: 'Mês' },
  { modo: 'dia', rotulo: 'Dia' },
  { modo: 'periodo', rotulo: 'Período' },
]

const COR_SITUACAO: Record<LinhaPlanilha['situacao'], string> = {
  Pago: 'bg-lima-claro text-verde-escuro',
  'Em aberto': 'bg-amber-50 text-alerta',
  Vencida: 'bg-red-50 text-perigo',
  Substituída: 'bg-fundo-suave text-texto-suave',
}

/** Título do período: "NOVEMBRO 2026", "01/12/2026" ou "01/11/2026 a 15/11/2026". */
function tituloDoPeriodo(modo: Modo, de: string, ate: string): string {
  if (modo === 'dia') return formatarData(de)
  if (modo === 'mes') {
    const nome = new Date(`${de}T12:00:00`).toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    })
    return nome.replace(' de ', ' ').toUpperCase()
  }
  return `${formatarData(de)} a ${formatarData(ate)}`
}

/**
 * Planilha de faturamento: as notas emitidas no molde da planilha que o financeiro
 * usava no Excel, na ordem da numeração (as de contrato saem no dia 1º, de A a Z pela
 * razão social), com o quadro de totais no fim e o botão para salvar em PDF.
 */
export function PlanilhaFaturamentoPage() {
  // Filtro no endereço (?modo=dia&dia=…): "voltar" da nota mantém tudo.
  const [parametros, setParametros] = useSearchParams()
  const modo = (parametros.get('modo') as Modo | null) ?? 'mes'
  const hoje = hojeISO()
  const mes = parametros.get('mes') || mesDe(hoje)
  const dia = parametros.get('dia') || hoje
  const inicioMes = `${mes}-01`
  const fimMes = somarDias(somarMeses(inicioMes, 1), -1)
  const de =
    modo === 'dia' ? dia : modo === 'periodo' ? (parametros.get('de') ?? inicioMes) : inicioMes
  const ate = modo === 'dia' ? dia : modo === 'periodo' ? (parametros.get('ate') ?? fimMes) : fimMes
  const tipo = (parametros.get('tipo') as FiltroPlanilha['tipo'] | null) ?? 'todos'
  const periodoInvalido = !de || !ate || de > ate

  const planilha = usePlanilhaFaturamento({ de, ate, tipo })
  const linhas = periodoInvalido ? [] : (planilha.data ?? [])
  const t = totaisDaPlanilha(linhas)
  const titulo = tituloDoPeriodo(modo, de, ate)

  const [gerando, setGerando] = useState(false)
  const [erroPdf, setErroPdf] = useState<string | null>(null)

  function mudar(valores: Record<string, string>) {
    const novos = new URLSearchParams(parametros)
    for (const [chave, valor] of Object.entries(valores)) {
      if (valor) novos.set(chave, valor)
      else novos.delete(chave)
    }
    setParametros(novos, { replace: true })
  }

  function baixar(blob: Blob, nome: string) {
    const link = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = link
    a.download = nome.replace(/[\\/:*?"<>|]/g, '-')
    a.click()
    setTimeout(() => URL.revokeObjectURL(link), 60_000)
  }

  /** Excel com as colunas A a T da planilha antiga, para copiar e colar nela. */
  function baixarExcel() {
    const bytes = gerarXlsx(planilhaParaExcel(linhas, titulo))
    baixar(
      new Blob([bytes as BlobPart], { type: TIPO_XLSX }),
      `Planilha de faturamento - ${titulo}.xlsx`,
    )
  }

  async function salvarPdf() {
    setGerando(true)
    setErroPdf(null)
    try {
      const { gerarPdfPlanilha } = await import('./gerarPdfPlanilha')
      const blob = await gerarPdfPlanilha({ titulo, tipo, linhas, totais: t })
      baixar(blob, `Planilha de faturamento - ${titulo}.pdf`)
    } catch (e) {
      setErroPdf(mensagemDeErro(e))
    } finally {
      setGerando(false)
    }
  }

  return (
    <>
      <AlternarPlanilha />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Planilha de faturamento</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            variante="secundario"
            onClick={baixarExcel}
            disabled={!planilha.isSuccess || linhas.length === 0}
          >
            <FileSpreadsheet className="size-4" aria-hidden />
            Baixar Excel
          </Button>
          <Button
            variante="secundario"
            onClick={salvarPdf}
            disabled={gerando || !planilha.isSuccess || linhas.length === 0}
          >
            <FileDown className="size-4" aria-hidden />
            {gerando ? 'Gerando PDF…' : 'Salvar PDF'}
          </Button>
        </div>
      </div>

      <Card className="mb-4 flex flex-wrap items-end gap-3 p-4">
        <div
          role="group"
          aria-label="Escolher por"
          className="flex rounded-xl border border-borda bg-white p-1"
        >
          {MODOS.map((b) => (
            <button
              key={b.modo}
              type="button"
              aria-pressed={modo === b.modo}
              className={cn(
                'min-h-10 rounded-lg px-4 text-sm font-semibold',
                modo === b.modo ? 'bg-verde text-white' : 'text-texto-suave hover:bg-lima-claro',
              )}
              onClick={() =>
                mudar(
                  b.modo === 'periodo'
                    ? { modo: 'periodo', de: inicioMes, ate: fimMes }
                    : { modo: b.modo === 'mes' ? '' : b.modo, de: '', ate: '' },
                )
              }
            >
              {b.rotulo}
            </button>
          ))}
        </div>

        {modo === 'mes' && (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Mês da emissão
            <Input type="month" value={mes} onChange={(e) => mudar({ mes: e.target.value })} />
          </label>
        )}
        {modo === 'dia' && (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Dia da emissão
            <Input type="date" value={dia} onChange={(e) => mudar({ dia: e.target.value })} />
          </label>
        )}
        {modo === 'periodo' && (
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
        )}
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Notas
          <Select
            value={tipo}
            onChange={(e) => mudar({ tipo: e.target.value === 'todos' ? '' : e.target.value })}
          >
            <option value="todos">Contrato e avulsas</option>
            <option value="contrato">Só de contrato</option>
            <option value="avulsa">Só avulsas</option>
          </Select>
        </label>
      </Card>

      {periodoInvalido && (
        <Aviso tipo="erro">Escolha as duas datas, com a data inicial antes da final.</Aviso>
      )}
      {planilha.isError && <Aviso tipo="erro">{mensagemDeErro(planilha.error)}</Aviso>}
      {erroPdf && <Aviso tipo="erro">Não deu para gerar o PDF: {erroPdf}</Aviso>}
      {!periodoInvalido && planilha.isPending && <Carregando />}

      {!periodoInvalido && planilha.isSuccess && (
        <>
          {linhas.length === 0 ? (
            <Card className="py-10 text-center text-texto-suave">
              Nenhuma nota emitida nessas datas.
            </Card>
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-borda bg-white">
                <table className="w-full min-w-[1400px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-verde-escuro text-left text-white">
                      <th colSpan={20} className="px-3 py-2 text-sm font-bold tracking-wide">
                        NOTAS FISCAIS — {titulo}
                      </th>
                    </tr>
                    <tr className="bg-lima-claro text-verde-escuro [&>th]:border-b [&>th]:border-borda [&>th]:px-2 [&>th]:py-2 [&>th]:font-bold">
                      <th className="text-right">Nº NF</th>
                      <th className="text-left">Cliente (razão social)</th>
                      <th className="text-left">Serviço</th>
                      <th className="text-center">Emissão</th>
                      <th className="text-right">Valor bruto</th>
                      <th className="text-left">Cidade</th>
                      <th className="text-right">INSS</th>
                      <th className="text-right">%</th>
                      <th className="text-right">ISSQN</th>
                      <th className="text-right">%</th>
                      <th className="text-right">PIS/COFINS/CSLL</th>
                      <th className="text-right">%</th>
                      <th className="text-right">IR</th>
                      <th className="text-right">%</th>
                      <th className="text-right">Valor líquido</th>
                      <th className="text-left">Contr./Avulso</th>
                      <th className="text-left">Cobrança</th>
                      <th className="text-center">Vcto</th>
                      <th className="text-center">Pagamento</th>
                      <th className="text-center">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((l) => (
                      <tr
                        key={l.id}
                        className={cn(
                          'border-b border-borda odd:bg-white even:bg-fundo-suave hover:bg-lima-claro/50 [&>td]:px-2 [&>td]:py-1.5',
                          // Substituída: aparece (vai para a planilha), riscada e fora dos totais.
                          l.substituidaPor !== null &&
                            'text-texto-suave [&>td:not(:last-child)]:line-through',
                        )}
                      >
                        <td className="text-right font-semibold tabular-nums">
                          <Link
                            to={`/financeiro/notas/${l.id}`}
                            className="text-verde-escuro underline-offset-2 hover:underline"
                          >
                            {l.numero || '—'}
                          </Link>
                        </td>
                        <td className="max-w-72">
                          <span className="font-semibold">{l.cliente}</span>
                          {l.nomeFantasia && (
                            <span className="block text-[11px] text-texto-suave">
                              {l.nomeFantasia}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap">{l.servico}</td>
                        <td className="text-center tabular-nums">{formatarData(l.emissao)}</td>
                        <td className="text-right font-semibold tabular-nums">{v(l.bruto)}</td>
                        <td className="whitespace-nowrap">{l.cidade}</td>
                        <td className="text-right tabular-nums">{v(l.inss)}</td>
                        <td className="text-right text-texto-suave">
                          {formatarPercentual(l.pInss)}
                        </td>
                        <td className="text-right tabular-nums">{v(l.iss)}</td>
                        <td className="text-right text-texto-suave">
                          {formatarPercentual(l.pIss)}
                        </td>
                        <td className="text-right tabular-nums">{v(l.pcc)}</td>
                        <td className="text-right text-texto-suave">
                          {formatarPercentual(l.pPcc)}
                        </td>
                        <td className="text-right tabular-nums">{v(l.ir)}</td>
                        <td className="text-right text-texto-suave">{formatarPercentual(l.pIr)}</td>
                        <td className="text-right font-semibold tabular-nums">{v(l.liquido)}</td>
                        <td>{l.tipo}</td>
                        <td className="whitespace-nowrap">{l.cobranca}</td>
                        <td className="text-center tabular-nums">{formatarData(l.vencimento)}</td>
                        <td className="text-center tabular-nums">{formatarData(l.pagamento)}</td>
                        <td className="text-center">
                          <span
                            className={cn(
                              'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
                              COR_SITUACAO[l.situacao],
                            )}
                          >
                            {textoSituacao(l)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-lima-claro font-bold text-verde-escuro [&>td]:px-2 [&>td]:py-2">
                      <td colSpan={4} className="text-right">
                        {t.notas} nota(s)
                      </td>
                      <td className="text-right tabular-nums">{v(t.bruto)}</td>
                      <td />
                      <td className="text-right tabular-nums">{v(t.inss)}</td>
                      <td />
                      <td className="text-right tabular-nums">{v(t.iss)}</td>
                      <td />
                      <td className="text-right tabular-nums">{v(t.pcc)}</td>
                      <td />
                      <td className="text-right tabular-nums">{v(t.ir)}</td>
                      <td />
                      <td className="text-right tabular-nums">{v(t.liquido)}</td>
                      <td colSpan={5} />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="p-4">
                  <p className="text-sm font-semibold text-texto-suave">Faturado</p>
                  <p className="text-2xl font-bold text-verde">{formatarReais(t.bruto)}</p>
                  <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 text-sm">
                    <dt>Contrato ({t.qtdContrato})</dt>
                    <dd className="text-right font-semibold">{formatarReais(t.contrato)}</dd>
                    <dt>Avulso ({t.qtdAvulso})</dt>
                    <dd className="text-right font-semibold">{formatarReais(t.avulso)}</dd>
                  </dl>
                </Card>
                <Card className="p-4">
                  <p className="text-sm font-semibold text-texto-suave">Recebidos</p>
                  <p className="text-2xl font-bold">{formatarReais(t.recebido)}</p>
                  <p className="text-sm text-texto-suave">{t.qtdRecebido} nota(s), valor líquido</p>
                </Card>
                <Card className="p-4">
                  <p className="text-sm font-semibold text-texto-suave">Em aberto</p>
                  <p className="text-2xl font-bold">{formatarReais(t.emAberto)}</p>
                  <p className="text-sm text-texto-suave">
                    {t.qtdEmAberto} nota(s)
                    {t.qtdVencido > 0 && (
                      <span className="text-perigo">
                        {' '}
                        · {t.qtdVencido} vencida(s): {formatarReais(t.vencido)}
                      </span>
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-sm font-semibold text-texto-suave">Impostos retidos</p>
                  <p className="text-2xl font-bold">{formatarReais(t.impostos)}</p>
                  <p className="text-sm text-texto-suave">INSS, ISSQN, PIS/COFINS/CSLL e IR</p>
                </Card>
              </div>
            </>
          )}
          <p className="mt-3 text-sm text-texto-suave">
            Notas emitidas nessas datas, na ordem da numeração. Canceladas e rascunhos ficam de
            fora; a substituída pelo sistema aparece riscada, sem somar (o valor está na nota nova).
            O serviço sai em siglas pelo texto da nota (CI, CR, LR, LC, SÇ, LB, AL, AR, ANA…); a
            situação e o pagamento vêm do lançamento da nota.
          </p>
        </>
      )}
    </>
  )
}
