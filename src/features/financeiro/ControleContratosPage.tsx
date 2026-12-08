import { FileDown, FileSpreadsheet, Pencil, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Modal } from '@/components/ui/Modal'
import { hojeISO, mesDe } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'
import { gerarXlsx, TIPO_XLSX } from '@/lib/xlsx'

import { AlternarPlanilha } from './AlternarPlanilha'
import {
  controleParaExcel,
  nomeDoMes,
  ORDENS_CONTROLE,
  organizarControle,
  totaisDoControle,
  type LinhaControle,
  type NomeExibido,
  type OrdemControle,
} from './controleContratos'
import { useAnotarControle, useControleContratos } from './controleContratosApi'
import { textoSubstituida } from './notas'
import { formatarValorPlanilha as v } from './planilhaFaturamento'

type Mostrar = 'todos' | 'pendentes' | 'nao-conferidos'

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Controle de contratos: a planilha que o financeiro imprime todo mês para bater à
 * mão. Um contrato por linha, em ordem alfabética pela razão social (como as notas
 * do dia 1º são emitidas), com a nota do mês, o boleto, o vencimento, os valores e
 * as observações/aditivos, que o financeiro escreve aqui e saem no PDF.
 */
export function ControleContratosPage() {
  const [parametros, setParametros] = useSearchParams()
  const mes = parametros.get('mes') || mesDe(hojeISO())
  const mostrar = (parametros.get('mostrar') as Mostrar | null) ?? 'todos'
  const nome: NomeExibido = parametros.get('nome') === 'razao' ? 'razao' : 'fantasia'
  const ordem = (parametros.get('ordem') as OrdemControle | null) ?? 'az'
  const [busca, setBusca] = useState('')
  const [filtrando, setFiltrando] = useState(false)

  const controle = useControleContratos(mes)
  const anotar = useAnotarControle()
  const todas = controle.data ?? []
  const t = totaisDoControle(todas)
  const termo = semAcento(busca.trim())
  const filtradas = todas.filter(
    (l) =>
      (mostrar === 'todos' ||
        (mostrar === 'pendentes' && l.pendente) ||
        (mostrar === 'nao-conferidos' && !l.conferido)) &&
      (!termo ||
        semAcento(`${l.cliente} ${l.nomeFantasia ?? ''} ${l.cnpj} ${l.nfe}`).includes(termo)),
  )
  // Nome fantasia (ou razão social) na frente e a ordem escolhida em "Filtrar".
  const linhas = organizarControle(filtradas, nome, ordem)

  const [editando, setEditando] = useState<LinhaControle | null>(null)
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  function mudar(valores: Record<string, string>) {
    const novos = new URLSearchParams(parametros)
    for (const [chave, valor] of Object.entries(valores)) {
      if (valor) novos.set(chave, valor)
      else novos.delete(chave)
    }
    setParametros(novos, { replace: true })
  }

  async function salvarPdf() {
    setGerando(true)
    setErro(null)
    try {
      const { gerarPdfControle } = await import('./gerarPdfControle')
      // O PDF sai com o que está na tela (filtro e busca) e os totais dessas linhas.
      const blob = await gerarPdfControle({ mes, linhas, totais: totaisDoControle(linhas) })
      const link = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = link
      a.download = `Controle de contratos - ${nomeDoMes(mes).replace('/', '-')}.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(link), 60_000)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setGerando(false)
    }
  }

  /** Excel nas colunas da planilha do financeiro (o que está na tela: filtro e busca). */
  function baixarExcel() {
    const bytes = gerarXlsx(controleParaExcel(mes, linhas))
    const link = URL.createObjectURL(new Blob([bytes as BlobPart], { type: TIPO_XLSX }))
    const a = document.createElement('a')
    a.href = link
    a.download = `Controle de contratos - ${nomeDoMes(mes).replace('/', '-')}.xlsx`
    a.click()
    setTimeout(() => URL.revokeObjectURL(link), 60_000)
  }

  function conferir(l: LinhaControle, conferido: boolean) {
    if (!l.contratoId) return
    setErro(null)
    anotar.mutate(
      { contratoId: l.contratoId, mes, conferido },
      { onError: (e) => setErro(mensagemDeErro(e)) },
    )
  }

  return (
    <>
      <AlternarPlanilha />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Controle de contratos</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            variante={filtrando ? 'primario' : 'secundario'}
            onClick={() => setFiltrando((f) => !f)}
            aria-expanded={filtrando}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Filtrar
          </Button>
          <Button
            variante="secundario"
            onClick={baixarExcel}
            disabled={!controle.isSuccess || linhas.length === 0}
          >
            <FileSpreadsheet className="size-4" aria-hidden />
            Baixar Excel
          </Button>
          <Button
            variante="secundario"
            onClick={salvarPdf}
            disabled={gerando || !controle.isSuccess || linhas.length === 0}
          >
            <FileDown className="size-4" aria-hidden />
            {gerando ? 'Gerando PDF…' : 'Salvar PDF'}
          </Button>
        </div>
      </div>

      {filtrando && (
        <Card className="mb-4 flex flex-wrap items-end gap-3 p-4">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Mostrar o cliente pelo
            <Select
              value={nome}
              onChange={(e) => mudar({ nome: e.target.value === 'razao' ? 'razao' : '' })}
            >
              <option value="fantasia">Nome fantasia</option>
              <option value="razao">Razão social</option>
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Ordenar por
            <Select
              value={ordem}
              onChange={(e) => mudar({ ordem: e.target.value === 'az' ? '' : e.target.value })}
            >
              {ORDENS_CONTROLE.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Select>
          </label>
        </Card>
      )}

      <Card className="mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Mês de referência
          <Input type="month" value={mes} onChange={(e) => mudar({ mes: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Mostrar
          <Select
            value={mostrar}
            onChange={(e) => mudar({ mostrar: e.target.value === 'todos' ? '' : e.target.value })}
          >
            <option value="todos">Todos os contratos</option>
            <option value="pendentes">Sem nota emitida</option>
            <option value="nao-conferidos">Não conferidos</option>
          </Select>
        </label>
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm font-semibold">
          Buscar
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Cliente, CNPJ ou nº da nota"
          />
        </label>
      </Card>

      {controle.isError && <Aviso tipo="erro">{mensagemDeErro(controle.error)}</Aviso>}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {controle.isPending && <Carregando />}

      {controle.isSuccess && (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-sm font-semibold text-texto-suave">Contratos do mês</p>
              <p className="text-2xl font-bold">{t.linhas}</p>
              <p className="text-sm text-texto-suave">{nomeDoMes(mes)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm font-semibold text-texto-suave">Notas emitidas</p>
              <p className="text-2xl font-bold text-verde">{t.emitidas}</p>
              <p className={cn('text-sm', t.pendentes ? 'text-alerta' : 'text-texto-suave')}>
                {t.pendentes} sem nota emitida
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-sm font-semibold text-texto-suave">Conferidos</p>
              <p className="text-2xl font-bold">
                {t.conferidas} <span className="text-base text-texto-suave">de {t.linhas}</span>
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-sm font-semibold text-texto-suave">Valor bruto</p>
              <p className="text-2xl font-bold">{formatarReais(t.bruto)}</p>
              <p className="text-sm text-texto-suave">Líquido: {formatarReais(t.liquido)}</p>
            </Card>
          </div>

          {linhas.length === 0 ? (
            <Card className="py-10 text-center text-texto-suave">
              Nenhum contrato com esse filtro.
            </Card>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-borda bg-white">
              <table className="w-full min-w-[1250px] border-collapse text-xs">
                <thead>
                  <tr className="bg-verde-escuro text-left text-white">
                    <th colSpan={11} className="px-3 py-2 text-sm font-bold tracking-wide">
                      MÊS REFERÊNCIA: {nomeDoMes(mes)}
                    </th>
                  </tr>
                  <tr className="bg-lima-claro text-verde-escuro [&>th]:border-b [&>th]:border-borda [&>th]:px-2 [&>th]:py-2 [&>th]:font-bold">
                    <th className="text-right">N°</th>
                    <th className="text-left">CNPJ</th>
                    <th className="text-left">
                      Cliente ({nome === 'razao' ? 'razão social' : 'nome fantasia'})
                    </th>
                    <th className="text-left">N° Boleto</th>
                    <th className="text-right">N° NFe</th>
                    <th className="text-left">Serviços</th>
                    <th className="text-center">Vcto</th>
                    <th className="text-right">Valor bruto</th>
                    <th className="text-right">Líquido NFe</th>
                    <th className="text-left">Observações</th>
                    <th className="text-center">Conferido</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l, i) => (
                    <tr
                      key={l.chave}
                      className={cn(
                        'border-b border-borda align-top hover:bg-lima-claro/50 [&>td]:px-2 [&>td]:py-1.5',
                        l.conferido ? 'bg-lima-claro/40' : i % 2 ? 'bg-fundo-suave' : 'bg-white',
                        // Substituída: aparece riscada e fora dos totais (vale a nota nova).
                        l.substituidaPor != null &&
                          'text-texto-suave [&>td:nth-child(8)]:line-through [&>td:nth-child(9)]:line-through',
                      )}
                    >
                      <td className="text-right text-texto-suave tabular-nums">{i + 1}</td>
                      <td className="whitespace-nowrap tabular-nums">{l.cnpj}</td>
                      <td className="max-w-80">
                        <span className="font-semibold">{l.cliente}</span>
                        {l.impostos && (
                          <span className="ml-1 font-semibold text-alerta">{l.impostos}</span>
                        )}
                        {l.nomeFantasia && (
                          <span className="block text-[11px] text-texto-suave">
                            {l.nomeFantasia}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">{l.boleto}</td>
                      <td className="text-right tabular-nums">
                        {l.notaId ? (
                          <Link
                            to={`/financeiro/notas/${l.notaId}`}
                            className={cn(
                              'font-semibold underline-offset-2 hover:underline',
                              l.pendente ? 'text-alerta' : 'text-verde-escuro',
                            )}
                          >
                            {l.nfe || '—'}
                          </Link>
                        ) : null}
                        {l.substituidaPor != null ? (
                          <span className="block text-[11px] font-semibold whitespace-nowrap text-texto-suave">
                            {textoSubstituida(l.substituidaPor)}
                          </span>
                        ) : l.notaId ? null : l.previsto ? null : (
                          <span className="font-semibold text-alerta">Sem nota</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">{l.servicos}</td>
                      <td className="text-center tabular-nums">{l.vencimento}</td>
                      <td className="text-right font-semibold tabular-nums">{v(l.bruto)}</td>
                      <td className="text-right tabular-nums">
                        {l.liquido == null ? '' : v(l.liquido)}
                      </td>
                      <td className="min-w-64">
                        {l.contratoId ? (
                          <button
                            type="button"
                            onClick={() => setEditando(todas.find((x) => x.chave === l.chave) ?? l)}
                            className="group flex w-full items-start gap-1.5 rounded-lg text-left hover:text-verde-escuro"
                            aria-label={`Anotar em ${l.cliente}`}
                          >
                            <span className="flex-1">
                              {l.aditivos && (
                                <span className="block font-semibold text-verde-escuro">
                                  {l.aditivos}
                                </span>
                              )}
                              {l.observacoes && <span className="block">{l.observacoes}</span>}
                              {l.anotacao && (
                                <span className="block text-texto-suave italic">{l.anotacao}</span>
                              )}
                              {!l.aditivos && !l.observacoes && !l.anotacao && (
                                <span className="text-texto-suave/70">Anotar…</span>
                              )}
                            </span>
                            <Pencil
                              className="mt-0.5 size-3.5 shrink-0 text-texto-suave opacity-60 group-hover:opacity-100"
                              aria-hidden
                            />
                          </button>
                        ) : (
                          <span className="text-texto-suave">Nota sem contrato</span>
                        )}
                      </td>
                      <td className="text-center">
                        {l.contratoId && (
                          <input
                            type="checkbox"
                            className="size-5 accent-verde"
                            checked={l.conferido}
                            onChange={(e) => conferir(l, e.target.checked)}
                            aria-label={`Conferido: ${l.cliente}`}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-lima-claro font-bold text-verde-escuro [&>td]:px-2 [&>td]:py-2">
                    <td colSpan={7} className="text-right">
                      {totaisDoControle(linhas).linhas} linha(s)
                    </td>
                    <td className="text-right tabular-nums">{v(totaisDoControle(linhas).bruto)}</td>
                    <td className="text-right tabular-nums">
                      {v(totaisDoControle(linhas).liquido)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="mt-3 text-sm text-texto-suave">
            Os contratos ativos e as notas de contrato do mês de referência (a competência da nota),
            em ordem alfabética pela razão social. Ao lado do nome, as retenções da nota (INSS,
            PIS/COFINS/CSLL + IR, ISS). Clique nas observações para anotar: aditivos e observações
            ficam para os próximos meses; a anotação do mês, só neste.
          </p>
        </>
      )}

      {editando?.contratoId && (
        <JanelaAnotacao linha={editando} mes={mes} aoFechar={() => setEditando(null)} />
      )}
    </>
  )
}

function JanelaAnotacao({
  linha,
  mes,
  aoFechar,
}: {
  linha: LinhaControle
  mes: string
  aoFechar: () => void
}) {
  const anotar = useAnotarControle()
  const [nomeFantasia, setNomeFantasia] = useState(linha.nomeFantasia ?? '')
  const [servicos, setServicos] = useState(linha.servicos)
  const [aditivos, setAditivos] = useState(linha.aditivos)
  const [observacoes, setObservacoes] = useState(linha.observacoes)
  const [anotacao, setAnotacao] = useState(linha.anotacao)
  const [erro, setErro] = useState<string | null>(null)

  function salvar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    anotar.mutate(
      {
        contratoId: linha.contratoId!,
        mes,
        nomeFantasia,
        servicos,
        aditivos,
        observacoes,
        anotacao,
      },
      { onSuccess: aoFechar, onError: (err) => setErro(mensagemDeErro(err)) },
    )
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={linha.cliente}>
      <form onSubmit={salvar} className="flex flex-col gap-4">
        <Campo
          rotulo="Nome fantasia"
          dica="Como o financeiro conhece o cliente (ex.: IBIS Aeroporto). Vale para todos os meses."
        >
          <Input
            maxLength={200}
            value={nomeFantasia}
            onChange={(e) => setNomeFantasia(e.target.value)}
            data-autofocus
          />
        </Campo>
        <Campo
          rotulo="Serviços"
          dica="Siglas como na planilha (ex.: CI CR LR LB). Vale para todos os meses."
        >
          <Input maxLength={100} value={servicos} onChange={(e) => setServicos(e.target.value)} />
        </Campo>
        <Campo rotulo="Aditivos" dica="Ex.: R$ 780,00 Aditivo. Vale para todos os meses.">
          <Textarea
            rows={2}
            maxLength={1000}
            value={aditivos}
            onChange={(e) => setAditivos(e.target.value)}
          />
        </Campo>
        <Campo
          rotulo="Observações"
          dica="Ex.: Pedido: 4504003597 / Mandar NF pelo WhatsApp. Vale para todos os meses."
        >
          <Textarea
            rows={3}
            maxLength={1000}
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
        </Campo>
        <Campo rotulo={`Anotação de ${nomeDoMes(mes).toLowerCase()}`} dica="Só deste mês.">
          <Textarea
            rows={2}
            maxLength={1000}
            value={anotacao}
            onChange={(e) => setAnotacao(e.target.value)}
          />
        </Campo>
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={anotar.isPending}>
            {anotar.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
