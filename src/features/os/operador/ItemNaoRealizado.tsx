import { Ban, RotateCcw } from 'lucide-react'
import { useState } from 'react'

import { Input } from '@/components/ui/Campo'

import { NAO_REALIZADO, NAO_REALIZADO_NA_VISITA, type NaoRealizado } from '../tipos/arCondicionado'

/**
 * Botões "Não realizado" / "Fica para outra visita" de um item da OS (aparelho de
 * ar-condicionado, coifa). Marcado, as perguntas do item somem e o técnico só diz
 * o motivo, que fica na observação do item.
 */
export function ItemNaoRealizado({
  valor,
  observacao,
  aberta,
  aoMarcar,
  aoDesfazer,
  aoMudarMotivo,
}: {
  valor: string | null | undefined
  observacao: string | null | undefined
  aberta: boolean
  /** Marca o item; quem chama limpa as respostas dele. */
  aoMarcar: (v: NaoRealizado) => void
  aoDesfazer: () => void
  aoMudarMotivo: (motivo: string | null) => void
}) {
  const [motivo, setMotivo] = useState(observacao ?? '')
  const fixo = valor === 'sem_acesso' || valor === 'desativado'

  if (!valor) {
    if (!aberta) return null
    return (
      <div className="flex flex-wrap gap-2">
        {NAO_REALIZADO_NA_VISITA.map((codigo) => (
          <button
            key={codigo}
            type="button"
            onClick={() => aoMarcar(codigo)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-borda bg-white px-3 text-sm font-semibold text-texto-suave"
          >
            <Ban className="size-4" aria-hidden /> {NAO_REALIZADO[codigo]}
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-yellow-50 p-3 ring-1 ring-yellow-400">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-yellow-950">
          {NAO_REALIZADO[valor as NaoRealizado] ?? valor}
          {fixo && (
            <span className="block text-xs font-normal">
              Marcado pelo escritório. Conseguiu acesso? Toque em Desfazer e faça a limpeza.
            </span>
          )}
        </p>
        {aberta && (
          <button
            type="button"
            onClick={aoDesfazer}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-verde-escuro"
          >
            <RotateCcw className="size-4" aria-hidden /> Desfazer
          </button>
        )}
      </div>
      <Input
        aria-label="Motivo"
        placeholder="Motivo (ex.: aparelho desligado, sala trancada, cliente pediu outro dia)"
        disabled={!aberta}
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        onBlur={() => {
          if (motivo.trim() !== (observacao ?? '')) aoMudarMotivo(motivo.trim() || null)
        }}
      />
    </div>
  )
}
