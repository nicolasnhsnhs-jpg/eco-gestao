import { CheckCircle2, ChevronDown, ChevronUp, ListChecks } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

import { mensagemDeErro } from '@/lib/erros'

import { useAnotarPontos, type PontoOs } from '../pragasApi'
import { ordenarPontos, SITUACOES_ISCA, SITUACOES_PLACA, situacaoPadrao } from '../tipos/pragas'

/*
 * Lista de conferência dos porta-iscas: o técnico abre, vê todos por setor, com
 * a situação anotada (e pode trocá-la ali, sem voltar às exceções por número —
 * bom para quem não conhece o cliente), e dá um visto em cada um que já olhou, para não esquecer
 * nenhum. Os vistos são só um apoio: ficam no celular (sem internet também) e
 * não vão para o sistema.
 */

const chave = (osId: string) => `eco-os-conferidos-${osId}`

function lerConferidos(osId: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(chave(osId)) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function gravarConferidos(osId: string, ids: Set<string>) {
  try {
    localStorage.setItem(chave(osId), JSON.stringify([...ids]))
  } catch {
    // Sem espaço ou navegação privada: o visto vale só enquanto a tela está aberta.
  }
}

/** Setores na ordem dos números (o primeiro porta-isca de cada setor manda). */
function agruparPorSetor(pontos: PontoOs[]) {
  const grupos = new Map<string, PontoOs[]>()
  for (const p of ordenarPontos(pontos)) {
    grupos.set(p.area, [...(grupos.get(p.area) ?? []), p])
  }
  return [...grupos]
}

export function ConferenciaPortaIscas({
  osId,
  pontos,
  aberta,
  implantacao = false,
}: {
  osId: string
  pontos: PontoOs[]
  aberta: boolean
  /** Implantação: o normal é "isca nova", não "mantido sem consumo". */
  implantacao?: boolean
}) {
  const [visivel, setVisivel] = useState(false)
  const [conferidos, setConferidos] = useState(() => lerConferidos(osId))
  const anotar = useAnotarPontos(osId)
  const total = pontos.length
  const feitos = pontos.filter((p) => conferidos.has(p.id)).length
  const tudo = feitos === total && total > 0

  function marcar(ids: string[], valor: boolean) {
    if (!aberta) return
    const novo = new Set(conferidos)
    for (const id of ids) {
      if (valor) novo.add(id)
      else novo.delete(id)
    }
    setConferidos(novo)
    gravarConferidos(osId, novo)
  }

  // Situação escolhida aqui grava no mesmo lugar que a tabelinha das exceções
  // (MC, CT, …): as duas se atualizam juntas. Quem escolheu a situação já olhou
  // o porta-isca, então ele ganha o visto também.
  async function mudarSituacao(p: PontoOs, situacao: string) {
    if (!aberta || !situacao || situacao === p.situacao) return
    try {
      await anotar.mutateAsync({ ids: [p.id], campos: { situacao } })
      if (!conferidos.has(p.id)) marcar([p.id], true)
    } catch (e) {
      window.alert(
        navigator.onLine ? mensagemDeErro(e) : 'Sem sinal: tente de novo quando a internet voltar.',
      )
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-borda p-3">
      <Button
        type="button"
        variante="secundario"
        aria-expanded={visivel}
        onClick={() => setVisivel((v) => !v)}
      >
        <ListChecks className="size-5" aria-hidden />
        {visivel ? 'Esconder a lista' : 'Ver a lista de porta-iscas'}
        {visivel ? (
          <ChevronUp className="size-5" aria-hidden />
        ) : (
          <ChevronDown className="size-5" aria-hidden />
        )}
      </Button>
      <p className={cn('text-sm', tudo ? 'font-semibold text-verde' : 'text-texto-suave')}>
        {tudo && <CheckCircle2 className="mr-1 inline size-4" aria-hidden />}
        Conferidos: <strong>{feitos}</strong> de <strong>{total}</strong>
        {!tudo && total - feitos > 0 && ` · faltam ${total - feitos}`}
      </p>

      {visivel && (
        <div className="flex flex-col gap-3">
          {aberta && (
            <p className="text-sm text-texto-suave">
              Pode escolher a situação de cada porta-isca aqui mesmo: ela já aparece nas exceções
              abaixo (e o que for aplicado lá aparece aqui).
            </p>
          )}
          {agruparPorSetor(pontos).map(([setor, lista]) => {
            const doSetor = lista.filter((p) => conferidos.has(p.id)).length
            const setorFeito = doSetor === lista.length
            return (
              <section key={setor} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 border-b border-borda pb-1">
                  <h4 className={cn('font-semibold', setorFeito && 'text-verde')}>
                    {setorFeito && <CheckCircle2 className="mr-1 inline size-4" aria-hidden />}
                    {setor}{' '}
                    <span className="text-sm font-normal text-texto-suave">
                      ({doSetor}/{lista.length})
                    </span>
                  </h4>
                  {aberta && (
                    <button
                      type="button"
                      className="min-h-11 px-2 text-sm font-semibold text-verde underline"
                      onClick={() =>
                        marcar(
                          lista.map((p) => p.id),
                          !setorFeito,
                        )
                      }
                    >
                      {setorFeito ? 'Desmarcar' : 'Marcar o setor'}
                    </button>
                  )}
                </div>
                <ul className="flex flex-col">
                  {lista.map((p) => {
                    const feito = conferidos.has(p.id)
                    const excecao =
                      p.situacao && p.situacao !== situacaoPadrao(p.tipo_isca, implantacao)
                    const opcoes = p.tipo_isca === 'CO' ? SITUACOES_PLACA : SITUACOES_ISCA
                    return (
                      <li key={p.id} className="flex min-h-11 items-center gap-2">
                        <label className="flex min-h-11 flex-1 items-center gap-3">
                          <input
                            type="checkbox"
                            className="size-5 accent-verde"
                            disabled={!aberta}
                            checked={feito}
                            onChange={(e) => marcar([p.id], e.target.checked)}
                          />
                          <span
                            className={cn('w-10 font-bold tabular-nums', feito && 'text-verde')}
                          >
                            {String(p.numero).padStart(2, '0')}
                          </span>
                          <span className="flex-1 text-sm text-texto-suave">
                            {p.forma_iscagem} · {p.tipo_isca}
                          </span>
                        </label>
                        {aberta ? (
                          <select
                            aria-label={`Situação do porta-isca ${p.numero} (${p.area})`}
                            className={cn(
                              'min-h-11 w-24 rounded-lg border px-1 text-sm font-bold',
                              excecao
                                ? 'border-verde bg-verde text-white'
                                : 'border-borda bg-fundo-suave text-texto',
                            )}
                            value={p.situacao ?? ''}
                            disabled={anotar.isPending && anotar.variables?.ids.includes(p.id)}
                            onChange={(e) => void mudarSituacao(p, e.target.value)}
                          >
                            {!p.situacao && <option value="">—</option>}
                            {Object.entries(opcoes).map(([codigo, nome]) => (
                              <option key={codigo} value={codigo}>
                                {codigo} · {nome}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={cn(
                              'grid min-w-11 place-items-center rounded-lg px-2 py-0.5 text-sm font-bold',
                              excecao ? 'bg-verde text-white' : 'bg-fundo-suave text-texto-suave',
                            )}
                          >
                            {p.situacao ?? '—'}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
