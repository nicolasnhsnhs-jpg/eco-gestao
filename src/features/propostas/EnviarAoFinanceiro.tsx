import { Send, Undo2 } from 'lucide-react'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { formatarData, formatarDataHora, hojeISO } from '@/lib/datas'
import { formatarReais, lerValor, valorParaCampo } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'
import { PAPEIS_ESCRITORIO_OS } from '@/lib/papeis'
import { cn } from '@/lib/utils'

import { usePerfil } from '../auth/useAuth'
import {
  NOME_SITUACAO_ENVIO,
  rotuloDoEnvio,
  useEnviarPropostaFinanceiro,
  useEnvioFinanceiro,
  useRetirarPropostaFinanceiro,
  type SituacaoEnvio,
  type TipoTaxa,
} from './financeiroApi'

/**
 * "Enviar ao financeiro" na proposta aprovada: para quando o serviço foi feito numa
 * OS de outra proposta (uma OS só para todos os serviços do cliente) ou quando é
 * para faturar antes de realizar, ou para cobrar só uma taxa (ex.: deslocamento).
 * A proposta entra em Financeiro > A faturar.
 */
export function EnviarAoFinanceiro({ propostaId }: { propostaId: string }) {
  const perfil = usePerfil()
  const podeEnviar = PAPEIS_ESCRITORIO_OS.includes(perfil.papel)
  const envio = useEnvioFinanceiro(propostaId)
  const retirar = useRetirarPropostaFinanceiro(propostaId)
  const [editando, setEditando] = useState(false)

  if (envio.isPending) return null
  const e = envio.data
  if (!e && !podeEnviar) return null

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Financeiro</h2>
      {envio.isError && <Aviso tipo="erro">{mensagemDeErro(envio.error)}</Aviso>}

      {e && !editando && (
        <>
          <Aviso tipo={e.faturada_em ? 'sucesso' : undefined}>
            <strong>
              Enviada ao financeiro: {rotuloDoEnvio(e)}
              {e.taxa_valor != null && ` (${formatarReais(e.taxa_valor)})`}
              {e.data_servico &&
                ` ${e.situacao === 'taxa' ? 'da visita de' : 'em'} ${formatarData(e.data_servico)}`}
              .
            </strong>{' '}
            {e.faturada_em
              ? `Faturada em ${formatarData(e.faturada_em)}${
                  e.valor_faturado != null ? ` (${formatarReais(e.valor_faturado)})` : ''
                }.`
              : 'Aguardando o faturamento.'}
            <span className="mt-1 block text-sm">
              Enviada em {formatarDataHora(e.enviada_em)}
              {e.quem?.nome && ` por ${e.quem.nome}`}.
            </span>
            {e.observacoes && (
              <span className="mt-1 block text-sm whitespace-pre-line">
                <strong>Obs.:</strong> {e.observacoes}
              </span>
            )}
          </Aviso>
          {podeEnviar && e.faturada_em && e.situacao === 'taxa' && (
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" onClick={() => setEditando(true)}>
                <Send className="size-4" aria-hidden /> Enviar o serviço ao financeiro
              </Button>
            </div>
          )}
          {podeEnviar && !e.faturada_em && (
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" onClick={() => setEditando(true)}>
                Corrigir envio
              </Button>
              <Button
                variante="fantasma"
                disabled={retirar.isPending}
                onClick={() => {
                  if (window.confirm('Tirar esta proposta da lista "A faturar" do financeiro?')) {
                    retirar.mutate()
                  }
                }}
              >
                <Undo2 className="size-4" aria-hidden /> Tirar do financeiro
              </Button>
            </div>
          )}
          {retirar.isError && <Aviso tipo="erro">{mensagemDeErro(retirar.error)}</Aviso>}
        </>
      )}

      {podeEnviar && (!e || editando) && (
        <FormularioEnvio
          propostaId={propostaId}
          inicial={
            e && !e.faturada_em
              ? {
                  situacao: e.situacao as SituacaoEnvio,
                  data: e.data_servico ?? hojeISO(),
                  observacoes: e.observacoes ?? '',
                  taxaTipo: (e.taxa_tipo as TipoTaxa | null) ?? 'deslocamento',
                  taxaDescricao: e.taxa_descricao ?? '',
                  taxaValor: e.taxa_valor != null ? valorParaCampo(e.taxa_valor) : '',
                }
              : null
          }
          aoTerminar={() => setEditando(false)}
          aoCancelar={e ? () => setEditando(false) : undefined}
        />
      )}
    </Card>
  )
}

function FormularioEnvio({
  propostaId,
  inicial,
  aoTerminar,
  aoCancelar,
}: {
  propostaId: string
  inicial: {
    situacao: SituacaoEnvio
    data: string
    observacoes: string
    taxaTipo: TipoTaxa
    taxaDescricao: string
    taxaValor: string
  } | null
  aoTerminar: () => void
  aoCancelar?: () => void
}) {
  const enviar = useEnviarPropostaFinanceiro(propostaId)
  const [situacao, setSituacao] = useState<SituacaoEnvio | null>(inicial?.situacao ?? null)
  const [data, setData] = useState(inicial?.data ?? hojeISO())
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? '')
  const [taxaTipo, setTaxaTipo] = useState<TipoTaxa>(inicial?.taxaTipo ?? 'deslocamento')
  const [taxaDescricao, setTaxaDescricao] = useState(inicial?.taxaDescricao ?? '')
  const [taxaValor, setTaxaValor] = useState(inicial?.taxaValor ?? '')
  const taxa = situacao === 'taxa'
  const valorTaxa = lerValor(taxaValor)
  const faltaData = (situacao === 'realizado' || taxa) && !data
  const faltaTaxa =
    taxa && (!valorTaxa || valorTaxa <= 0 || (taxaTipo === 'outra' && !taxaDescricao.trim()))

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(ev) => {
        ev.preventDefault()
        if (!situacao || faltaData || faltaTaxa) return
        enviar.mutate(
          {
            situacao,
            data: situacao === 'realizado' || taxa ? data : null,
            observacoes,
            taxa: taxa
              ? { tipo: taxaTipo, descricao: taxaDescricao.trim(), valor: valorTaxa! }
              : null,
          },
          { onSuccess: aoTerminar },
        )
      }}
    >
      {!inicial && (
        <p className="text-sm text-texto-suave">
          Use quando o serviço desta proposta foi feito numa OS de outra proposta (uma OS só para
          todos os serviços do cliente), quando é para faturar antes de realizar ou para cobrar uma
          taxa (ex.: deslocamento, quando a equipe foi e não conseguiu fazer o serviço). A proposta
          vai para Financeiro &gt; A faturar.
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Situação">
        {(Object.keys(NOME_SITUACAO_ENVIO) as SituacaoEnvio[]).map((s) => (
          <label
            key={s}
            className={cn(
              'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 font-semibold',
              situacao === s ? 'border-verde bg-lima-claro' : 'border-borda bg-white',
            )}
          >
            <input
              type="radio"
              name="situacao-envio"
              checked={situacao === s}
              onChange={() => setSituacao(s)}
            />
            {NOME_SITUACAO_ENVIO[s]}
          </label>
        ))}
      </div>
      {situacao === 'realizado' && (
        <Campo rotulo="Data em que o serviço foi realizado" htmlFor="envio-data" obrigatorio>
          <Input
            id="envio-data"
            type="date"
            value={data}
            max={hojeISO()}
            onChange={(ev) => setData(ev.target.value)}
            className="max-w-48"
          />
        </Campo>
      )}
      {taxa && (
        <div className="flex flex-col gap-3 rounded-xl border-2 border-alerta/50 bg-alerta/5 p-3">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo da taxa">
            {(
              [
                ['deslocamento', 'Deslocamento'],
                ['outra', 'Outra taxa'],
              ] as const
            ).map(([t, nome]) => (
              <label
                key={t}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 font-semibold',
                  taxaTipo === t ? 'border-verde bg-lima-claro' : 'border-borda bg-white',
                )}
              >
                <input
                  type="radio"
                  name="tipo-taxa"
                  checked={taxaTipo === t}
                  onChange={() => setTaxaTipo(t)}
                />
                {nome}
              </label>
            ))}
          </div>
          {taxaTipo === 'outra' && (
            <Campo rotulo="Qual taxa" htmlFor="taxa-descricao" obrigatorio>
              <Input
                id="taxa-descricao"
                maxLength={200}
                placeholder="Ex.: visita técnica"
                value={taxaDescricao}
                onChange={(ev) => setTaxaDescricao(ev.target.value)}
              />
            </Campo>
          )}
          <div className="flex flex-wrap gap-3">
            <Campo rotulo="Valor da taxa (R$)" htmlFor="taxa-valor" obrigatorio>
              <Input
                id="taxa-valor"
                inputMode="decimal"
                placeholder="0,00"
                value={taxaValor}
                onChange={(ev) => setTaxaValor(ev.target.value)}
                className="max-w-40"
              />
            </Campo>
            <Campo rotulo="Data da visita" htmlFor="taxa-data" obrigatorio>
              <Input
                id="taxa-data"
                type="date"
                value={data}
                max={hojeISO()}
                onChange={(ev) => setData(ev.target.value)}
                className="max-w-48"
              />
            </Campo>
          </div>
          <p className="text-sm text-texto-suave">
            A nota sai só com o valor da taxa. Depois, o serviço em si segue pela OS ou é enviado de
            novo aqui.
          </p>
        </div>
      )}
      <Campo rotulo="Observação para o financeiro" htmlFor="envio-obs">
        <Textarea
          id="envio-obs"
          rows={2}
          maxLength={2000}
          placeholder={
            taxa
              ? 'Ex.: cliente fechado, equipe não conseguiu entrar'
              : 'Ex.: feito junto com a OS-2026-0412'
          }
          value={observacoes}
          onChange={(ev) => setObservacoes(ev.target.value)}
        />
      </Campo>
      {enviar.isError && <Aviso tipo="erro">{mensagemDeErro(enviar.error)}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!situacao || faltaData || faltaTaxa || enviar.isPending}>
          <Send className="size-4" aria-hidden />
          {enviar.isPending ? 'Enviando…' : inicial ? 'Salvar' : 'Enviar ao financeiro'}
        </Button>
        {aoCancelar && (
          <Button variante="fantasma" onClick={aoCancelar}>
            Voltar
          </Button>
        )}
      </div>
    </form>
  )
}
