import { Copy, Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Campo'
import { cn } from '@/lib/utils'

import {
  chaveOutro,
  textoDoValor,
  type Campo,
  type CampoSimples,
  type Linha,
  type RespostasModelo,
  type Secao,
  type Valor,
} from './avaliacaoModelos'

/**
 * Campos de uma ficha da avaliação, no jeito do celular: botões grandes para
 * Sim/Não e opções, caixas de marcar, e tabelas como uma lista de cartões
 * (um cartão por reservatório, coifa, sala…).
 */
export function SecaoFicha({
  prefixo,
  secao,
  valores,
  aoMudar,
}: {
  prefixo: string
  secao: Secao
  valores: RespostasModelo
  aoMudar: (chave: string, v: Valor) => void
}) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 font-titulo text-base font-bold text-verde-escuro">
        {secao.titulo}
      </legend>
      {secao.campos.map((c) =>
        c.tipo === 'tabela' ? (
          <Tabela
            key={c.chave}
            id={`${prefixo}-${c.chave}`}
            campo={c}
            linhas={Array.isArray(valores[c.chave]) ? (valores[c.chave] as Linha[]) : []}
            aoMudar={(l) => aoMudar(c.chave, l)}
          />
        ) : (
          <CampoFicha
            key={c.chave}
            id={`${prefixo}-${c.chave}`}
            campo={c}
            valor={valores[c.chave] as string | string[] | undefined}
            outro={valores[chaveOutro(c.chave)] as string | undefined}
            aoMudar={(v) => aoMudar(c.chave, v)}
            aoMudarOutro={(v) => aoMudar(chaveOutro(c.chave), v)}
          />
        ),
      )}
    </fieldset>
  )
}

function Rotulo({ id, campo }: { id: string; campo: Campo }) {
  return (
    <span className="flex flex-col">
      <label htmlFor={id} id={`${id}-rotulo`} className="text-sm font-semibold text-texto">
        {campo.rotulo}
        {campo.tipo === 'numero' && campo.unidade ? ` (${campo.unidade})` : ''}
      </label>
      {campo.dica && <span className="text-xs text-texto-suave">{campo.dica}</span>}
    </span>
  )
}

function Botoes({
  id,
  opcoes,
  valor,
  aoMudar,
}: {
  id: string
  opcoes: { valor: string; nome: string }[]
  valor: string | undefined
  aoMudar: (v: string) => void
}) {
  return (
    <div
      id={id}
      role="radiogroup"
      aria-labelledby={`${id}-rotulo`}
      className="flex flex-wrap gap-2"
    >
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          // Tocar de novo na escolhida desmarca.
          onClick={() => aoMudar(valor === o.valor ? '' : o.valor)}
          className={cn(
            'min-h-11 rounded-xl border-2 px-3 text-sm font-semibold',
            valor === o.valor
              ? 'border-verde bg-verde text-white'
              : 'border-borda bg-white text-texto hover:border-verde',
          )}
        >
          {o.nome}
        </button>
      ))}
    </div>
  )
}

const SIM_NAO = [
  { valor: 's', nome: 'Sim' },
  { valor: 'n', nome: 'Não' },
]

export function CampoFicha({
  id,
  campo,
  valor,
  outro,
  aoMudar,
  aoMudarOutro,
}: {
  id: string
  campo: CampoSimples
  valor: string | string[] | undefined
  outro?: string
  aoMudar: (v: Valor) => void
  aoMudarOutro?: (v: string) => void
}) {
  const texto = typeof valor === 'string' ? valor : ''
  return (
    <div className="flex flex-col gap-1.5">
      <Rotulo id={id} campo={campo} />
      {campo.tipo === 'texto' &&
        (campo.longo ? (
          <Textarea id={id} rows={3} value={texto} onChange={(e) => aoMudar(e.target.value)} />
        ) : (
          <Input id={id} value={texto} onChange={(e) => aoMudar(e.target.value)} />
        ))}
      {campo.tipo === 'numero' && (
        <Input
          id={id}
          inputMode="decimal"
          value={texto}
          onChange={(e) => aoMudar(e.target.value.replace(/[^\d.,]/g, ''))}
        />
      )}
      {campo.tipo === 'simnao' && (
        <Botoes id={id} opcoes={SIM_NAO} valor={texto} aoMudar={aoMudar} />
      )}
      {campo.tipo === 'opcao' && (
        <Botoes id={id} opcoes={campo.opcoes} valor={texto} aoMudar={aoMudar} />
      )}
      {campo.tipo === 'marcar' && (
        <>
          <div id={id} className="grid gap-2 sm:grid-cols-2">
            {campo.opcoes.map((o) => {
              const lista = Array.isArray(valor) ? valor : []
              const marcado = lista.includes(o.valor)
              return (
                <label
                  key={o.valor}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 text-sm font-semibold',
                    marcado ? 'border-verde bg-lima-claro' : 'border-borda bg-white',
                  )}
                >
                  <input
                    type="checkbox"
                    className="size-5 accent-verde"
                    checked={marcado}
                    onChange={() =>
                      aoMudar(marcado ? lista.filter((x) => x !== o.valor) : [...lista, o.valor])
                    }
                  />
                  {o.nome}
                </label>
              )
            })}
          </div>
          {campo.outro && aoMudarOutro && (
            <Input
              aria-label={`${campo.rotulo}: outros`}
              placeholder="Outros (escreva)"
              value={outro ?? ''}
              onChange={(e) => aoMudarOutro(e.target.value)}
            />
          )}
        </>
      )}
    </div>
  )
}

function Tabela({
  id,
  campo,
  linhas,
  aoMudar,
}: {
  id: string
  campo: Extract<Campo, { tipo: 'tabela' }>
  linhas: Linha[]
  aoMudar: (l: Linha[]) => void
}) {
  const mudar = (i: number, chave: string, v: Valor) =>
    aoMudar(linhas.map((l, j) => (j === i ? { ...l, [chave]: v as string | string[] } : l)))
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-texto">{campo.rotulo}</p>
      {linhas.length === 0 && (
        <p className="rounded-xl border border-dashed border-borda p-3 text-sm text-texto-suave">
          Nenhum ainda. Toque em &quot;Adicionar&quot;.
        </p>
      )}
      {linhas.map((l, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-2xl border-2 border-lima bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-verde-escuro">
              {campo.rotuloLinha} {i + 1}
            </p>
            <div className="flex gap-1">
              <Button
                variante="fantasma"
                type="button"
                aria-label={`Duplicar ${campo.rotuloLinha} ${i + 1}`}
                onClick={() =>
                  aoMudar([...linhas.slice(0, i + 1), { ...l }, ...linhas.slice(i + 1)])
                }
              >
                <Copy className="size-4" aria-hidden />
              </Button>
              <Button
                variante="fantasma"
                type="button"
                aria-label={`Tirar ${campo.rotuloLinha} ${i + 1}`}
                onClick={() => {
                  if (window.confirm(`Tirar ${campo.rotuloLinha} ${i + 1}?`)) {
                    aoMudar(linhas.filter((_, j) => j !== i))
                  }
                }}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {campo.colunas.map((c) => (
              <CampoFicha
                key={c.chave}
                id={`${id}-${i}-${c.chave}`}
                campo={c}
                valor={l[c.chave]}
                aoMudar={(v) => mudar(i, c.chave, v)}
              />
            ))}
          </div>
        </div>
      ))}
      <Button variante="secundario" type="button" onClick={() => aoMudar([...linhas, {}])}>
        <Plus className="size-5" aria-hidden /> Adicionar {campo.rotuloLinha.toLowerCase()}
      </Button>
    </div>
  )
}

/** Resumo de uma ficha em texto (detalhe no escritório). Só o que foi respondido. */
export function ResumoSecao({ secao, valores }: { secao: Secao; valores: RespostasModelo }) {
  const simples = secao.campos.flatMap((c) => {
    if (c.tipo === 'tabela') return []
    let t = textoDoValor(c, valores[c.chave])
    const outro = valores[chaveOutro(c.chave)]
    if (c.tipo === 'marcar' && typeof outro === 'string' && outro.trim()) {
      t = [t, outro.trim()].filter(Boolean).join(', ')
    }
    return t ? [[c.rotulo, t] as const] : []
  })
  const tabelas = secao.campos.flatMap((c) =>
    c.tipo === 'tabela' && Array.isArray(valores[c.chave]) && valores[c.chave].length > 0
      ? [{ campo: c, linhas: valores[c.chave] as Linha[] }]
      : [],
  )
  if (simples.length === 0 && tabelas.length === 0) return null
  return (
    <div className="flex flex-col gap-2 text-sm">
      <h4 className="font-bold text-verde-escuro">{secao.titulo}</h4>
      {tabelas.map(({ campo, linhas }) => (
        <ul key={campo.chave} className="flex flex-col gap-1">
          {linhas.map((l, i) => (
            <li key={i} className="rounded-lg bg-fundo-suave px-2 py-1">
              <strong>
                {campo.rotuloLinha} {i + 1}:
              </strong>{' '}
              {campo.colunas
                .flatMap((c) => {
                  const t = textoDoValor(c, l[c.chave])
                  if (!t) return []
                  return [
                    c.tipo === 'simnao'
                      ? t === 'Sim'
                        ? c.rotulo
                        : `sem ${c.rotulo.toLowerCase()}`
                      : `${c.rotulo}: ${t}`,
                  ]
                })
                .join(' · ') || '-'}
            </li>
          ))}
        </ul>
      ))}
      {simples.length > 0 && (
        <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {simples.map(([r, t]) => (
            <div key={r} className="flex justify-between gap-2 border-b border-borda py-0.5">
              <dt className="text-texto-suave">{r}</dt>
              <dd className="text-right font-semibold whitespace-pre-line">{t}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
