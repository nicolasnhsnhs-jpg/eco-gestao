import { useState } from 'react'
import { Link } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { formatarData } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'

import { useConferir, useResolver, type OsConferir } from './api'
import { semelhanca, type Linha } from './regras'

/** As O.S em que o sistema não soube de qual linha é o que foi feito. */
export function ConferirOs({ linhas }: { linhas: readonly Linha[] }) {
  const conferir = useConferir()
  if (conferir.isError) return <Aviso tipo="erro">{mensagemDeErro(conferir.error)}</Aviso>
  if (!conferir.data?.length) return null
  return (
    <Card className="border-amber-300 bg-amber-50 p-0">
      <details open={conferir.data.length <= 3}>
        <summary className="min-h-11 cursor-pointer px-4 py-3 font-semibold">
          Conferir ({conferir.data.length}): de qual linha é esta O.S?
        </summary>
        <ul className="flex flex-col gap-3 px-4 pb-4">
          {conferir.data.map((c) => (
            <Pergunta key={c.os_id} conferir={c} linhas={linhas} />
          ))}
        </ul>
      </details>
    </Card>
  )
}

function EscolheLinha({
  rotulo,
  valor,
  opcoes,
  aoMudar,
}: {
  rotulo: string
  valor: string
  opcoes: readonly Linha[]
  aoMudar: (id: string) => void
}) {
  return (
    <Select aria-label={rotulo} value={valor} onChange={(e) => aoMudar(e.target.value)}>
      <option value="">Escolha a linha…</option>
      {opcoes.map((l) => (
        <option key={l.id} value={l.id}>
          {[l.nome, l.itens, l.filtro && `filtro ${l.filtro}`].filter(Boolean).join(' · ')}
        </option>
      ))}
    </Select>
  )
}

function Pergunta({ conferir: c, linhas }: { conferir: OsConferir; linhas: readonly Linha[] }) {
  const resolver = useResolver()
  const [padrao, setPadrao] = useState('')
  const [separar, setSeparar] = useState(false)
  const [porPonto, setPorPonto] = useState<Record<string, string>>({})
  const [varias, setVarias] = useState<string[]>([])

  const os = c.os
  const local = [os?.cliente?.nome_fantasia || os?.cliente?.nome, os?.endereco?.apelido]
    .filter(Boolean)
    .join(' · ')
  const daCategoria = linhas.filter((l) => l.ativo && l.categoria === c.categoria)
  // Primeiro as do local, depois as do cliente em outro endereço e as sem cliente (da mais
  // parecida para a menos).
  const ordem = (l: Linha) => {
    if (l.cliente_id !== os?.cliente_id) return l.cliente_id ? 3 : 2
    return !l.endereco_id || !os?.endereco_id || l.endereco_id === os.endereco_id ? 0 : 1
  }
  const doLocal = daCategoria.filter((l) => ordem(l) === 0)
  const opcoes = doLocal.length
    ? doLocal
    : daCategoria
        .filter((l) => ordem(l) < 3)
        .sort(
          (a, b) => ordem(a) - ordem(b) || semelhanca(b.nome, local) - semelhanca(a.nome, local),
        )

  const temItens = c.pontos.length > 0
  const linhaDo = (ponto: string) => (separar ? (porPonto[ponto] ?? padrao) : padrao)
  const escolhas = temItens
    ? [...new Set(c.pontos.map((p) => linhaDo(p.id)).filter(Boolean))].map((linha) => ({
        linha,
        pontos: c.pontos.filter((p) => linhaDo(p.id) === linha).map((p) => p.id),
      }))
    : varias.map((linha) => ({ linha, pontos: [] }))
  const completo = temItens ? c.pontos.every((p) => linhaDo(p.id)) : varias.length > 0

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-borda bg-white p-3 text-sm">
      <p>
        <Link to={`/os/${c.os_id}`} className="font-semibold text-verde underline">
          {os?.numero}
        </Link>{' '}
        · {os?.tipo?.nome} em <strong>{formatarData(os?.execucao?.data)}</strong> · {local}
      </p>
      {temItens ? (
        <>
          {!separar && (
            <>
              <p className="text-texto-suave">Feito: {c.pontos.map((p) => p.nome).join('; ')}</p>
              <EscolheLinha
                rotulo="Linha do cronograma"
                valor={padrao}
                opcoes={opcoes}
                aoMudar={setPadrao}
              />
            </>
          )}
          {c.pontos.length > 1 && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-5 accent-verde"
                checked={separar}
                onChange={(e) => setSeparar(e.target.checked)}
              />
              Os itens são de linhas diferentes
            </label>
          )}
          {separar &&
            c.pontos.map((p) => (
              <div key={p.id} className="grid items-center gap-2 sm:grid-cols-2">
                <span>{p.nome}</span>
                <EscolheLinha
                  rotulo={`Linha de ${p.nome}`}
                  valor={linhaDo(p.id)}
                  opcoes={opcoes}
                  aoMudar={(v) => setPorPonto((antes) => ({ ...antes, [p.id]: v }))}
                />
              </div>
            ))}
        </>
      ) : (
        <fieldset className="flex max-h-56 flex-col gap-1 overflow-y-auto">
          <legend className="sr-only">Linhas do cronograma</legend>
          {opcoes.map((l) => (
            <label key={l.id} className="flex min-h-8 items-center gap-2">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-verde"
                checked={varias.includes(l.id)}
                onChange={(e) =>
                  setVarias(e.target.checked ? [...varias, l.id] : varias.filter((v) => v !== l.id))
                }
              />
              {[l.nome, l.itens].filter(Boolean).join(' · ')}
            </label>
          ))}
        </fieldset>
      )}
      {resolver.isError && <Aviso tipo="erro">{mensagemDeErro(resolver.error)}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <Button
          className="min-h-9"
          disabled={!completo || resolver.isPending}
          onClick={() => resolver.mutate({ osId: c.os_id, escolhas })}
        >
          Confirmar
        </Button>
        <Button
          variante="secundario"
          className="min-h-9"
          disabled={resolver.isPending}
          onClick={() => resolver.mutate({ osId: c.os_id, escolhas: [], nova: true })}
        >
          Criar linha nova
        </Button>
        <Button
          variante="fantasma"
          className="min-h-9"
          disabled={resolver.isPending}
          onClick={() => resolver.mutate({ osId: c.os_id, escolhas: [] })}
        >
          Não entra no cronograma
        </Button>
      </div>
    </li>
  )
}
