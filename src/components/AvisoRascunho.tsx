import { History } from 'lucide-react'

import { formatarDataHora } from '@/lib/datas'

/**
 * Aviso no topo do formulário que voltou como estava ("cadastro em andamento"),
 * com o botão para descartar e começar de novo.
 */
export function AvisoRascunho({
  salvoEm,
  aoDescartar,
  oQue = 'Cadastro em andamento',
}: {
  /** Quando o rascunho foi guardado (ms); null = não mostra. */
  salvoEm: number | null
  aoDescartar: () => void
  oQue?: string
}) {
  if (salvoEm == null) return null
  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-alerta/30 bg-amber-50 px-4 py-3 text-sm"
    >
      <span className="flex items-center gap-2">
        <History className="size-5 shrink-0 text-alerta" aria-hidden />
        <span>
          <strong>{oQue}</strong>: voltou como você deixou ({formatarDataHora(new Date(salvoEm))}).
          Ainda não foi salvo.
        </span>
      </span>
      <button
        type="button"
        onClick={() => {
          if (window.confirm('Descartar o que foi digitado e começar de novo?')) aoDescartar()
        }}
        className="min-h-11 rounded-lg px-3 font-semibold text-perigo hover:bg-red-50"
      >
        Descartar e começar de novo
      </button>
    </div>
  )
}
