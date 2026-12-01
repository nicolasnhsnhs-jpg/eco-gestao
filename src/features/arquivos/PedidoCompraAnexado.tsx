import { Paperclip } from 'lucide-react'
import { useState } from 'react'

import { mensagemDeErro } from '@/lib/erros'

import { abrirArquivo, useArquivos } from './api'

/**
 * Links para o pedido de compra anexado na proposta (só leitura). Sem anexo, não
 * mostra nada. Usado pelo financeiro junto do número do pedido.
 */
export function PedidoCompraAnexado({
  clienteId,
  propostaId,
}: {
  clienteId: string | null | undefined
  propostaId: string | null | undefined
}) {
  if (!clienteId || !propostaId) return null
  return <Links clienteId={clienteId} propostaId={propostaId} />
}

function Links({ clienteId, propostaId }: { clienteId: string; propostaId: string }) {
  const arquivos = useArquivos({ clienteId, propostaId }, 'pedido_compra')
  const [erro, setErro] = useState<string | null>(null)
  if (!arquivos.data?.length) return null
  return (
    <span className="flex flex-col gap-1">
      {arquivos.data.map((a) => (
        <button
          key={a.id}
          type="button"
          className="inline-flex items-center gap-1 self-start text-left text-sm font-semibold text-verde underline"
          onClick={() => {
            setErro(null)
            abrirArquivo(a).catch((e) => setErro(mensagemDeErro(e)))
          }}
        >
          <Paperclip className="size-4 shrink-0" aria-hidden />
          Ver pedido anexado: {a.nome_original}
        </button>
      ))}
      {erro && <span className="text-sm text-perigo">{erro}</span>}
    </span>
  )
}
