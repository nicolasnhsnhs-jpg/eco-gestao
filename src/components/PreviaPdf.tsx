import { ExternalLink, Eye, EyeOff, FileText } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { PaginasPdf } from '@/features/propostas/pdf/PaginasPdf'
import { mensagemDeErro } from '@/lib/erros'

/**
 * Prévia ao vivo do PDF enquanto preenche (proposta, APR, PET/PT, comunicação).
 * Mostra o PDF montado a partir do que está no formulário. Refaz o PDF um pouco
 * depois da última mudança (não a cada letra) e só troca quando o novo fica pronto.
 */
export function PreviaPdf({ gerar, chave }: { gerar: () => Promise<Blob>; chave: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [gerando, setGerando] = useState(false)
  const gerarRef = useRef(gerar)
  useEffect(() => {
    gerarRef.current = gerar
  })

  useEffect(() => {
    let cancelado = false
    const espera = setTimeout(async () => {
      setGerando(true)
      try {
        const blob = await gerarRef.current()
        if (cancelado) return
        setBlob(blob)
        const novo = URL.createObjectURL(blob)
        setUrl((antigo) => {
          if (antigo) setTimeout(() => URL.revokeObjectURL(antigo), 2000)
          return novo
        })
        setErro(null)
      } catch (e) {
        if (!cancelado) setErro(mensagemDeErro(e))
      } finally {
        if (!cancelado) setGerando(false)
      }
    }, 700)
    return () => {
      cancelado = true
      clearTimeout(espera)
    }
  }, [chave])

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-texto-suave">
          <FileText className="size-4" aria-hidden />
          Prévia do PDF {gerando && <span className="font-normal">· atualizando…</span>}
        </p>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-semibold text-verde hover:underline"
          >
            <ExternalLink className="size-4" aria-hidden /> Abrir em outra aba
          </a>
        )}
      </div>
      {erro && <Aviso tipo="erro">Não deu para montar a prévia: {erro}</Aviso>}
      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-borda bg-fundo-suave p-2">
        {blob ? (
          <PaginasPdf blob={blob} />
        ) : (
          <p className="p-6 text-center text-sm text-texto-suave">Montando a prévia…</p>
        )}
      </div>
    </div>
  )
}

/**
 * Formulário com a prévia do PDF ao lado (em tela larga) ou embaixo (celular),
 * com o botão "Esconder prévia". `chave` muda quando algo que sai no PDF muda.
 */
export function ComPrevia({
  children,
  gerar,
  chave,
}: {
  children: ReactNode
  gerar: () => Promise<Blob>
  chave: string
}) {
  const [mostrar, setMostrar] = useState(true)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-end">
        <Button variante="fantasma" onClick={() => setMostrar((v) => !v)}>
          {mostrar ? (
            <EyeOff className="size-5" aria-hidden />
          ) : (
            <Eye className="size-5" aria-hidden />
          )}
          {mostrar ? 'Esconder prévia' : 'Mostrar prévia'}
        </Button>
      </div>
      <div className={mostrar ? 'grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : ''}>
        <div className="min-w-0">{children}</div>
        {mostrar && (
          <aside className="h-[80vh] min-w-0 xl:sticky xl:top-4 xl:h-[calc(100vh-2rem)]">
            <PreviaPdf chave={chave} gerar={gerar} />
          </aside>
        )}
      </div>
    </div>
  )
}
