import { Camera, ChevronDown } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/lib/utils'

import type { OsCompleta } from '../api'
import { FotosOs } from '../offline/FotosOs'

/**
 * Fotos de antes e depois de um item da OS (um reservatório, uma coifa). Opcional:
 * o técnico pode continuar usando as fotos gerais de antes e depois. As tiradas
 * aqui entram nas mesmas fotos de antes/depois da OS, com o nome do item.
 */
export function FotosDoItem({
  os,
  nome,
  aberta,
}: {
  os: Pick<OsCompleta, 'id' | 'cliente_id' | 'status'>
  /** Vai junto com a foto (ex.: "Cozinha · 10.000 L"). */
  nome: string
  aberta: boolean
}) {
  const [aberto, setAberto] = useState(false)
  // Como nas fotos gerais: dá para trocar até o escritório conferir a OS concluída.
  const podeMexer = aberta || os.status === 'concluida'
  const descricao = nome.slice(0, 120)

  return (
    <div className="rounded-xl bg-fundo-suave">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
        className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm font-semibold text-verde-escuro"
      >
        <Camera className="size-4 shrink-0" aria-hidden />
        <span className="flex-1">Fotos de antes e depois deste item (opcional)</span>
        <ChevronDown className={cn('size-4 shrink-0', aberto && 'rotate-180')} aria-hidden />
      </button>
      {aberto && (
        <div className="flex flex-col gap-3 border-t border-borda p-3">
          <h4 className="text-sm font-semibold">Antes</h4>
          <FotosOs
            clienteId={os.cliente_id}
            osId={os.id}
            aberta={podeMexer}
            categoria="foto_antes"
            descricao={descricao}
            compacto
            rotuloBotao="Foto antes"
            textoVazio="Nenhuma foto de antes deste item."
          />
          <h4 className="text-sm font-semibold">Depois</h4>
          <FotosOs
            clienteId={os.cliente_id}
            osId={os.id}
            aberta={podeMexer}
            categoria="foto_depois"
            descricao={descricao}
            compacto
            rotuloBotao="Foto depois"
            textoVazio="Nenhuma foto de depois deste item."
          />
        </div>
      )}
    </div>
  )
}
