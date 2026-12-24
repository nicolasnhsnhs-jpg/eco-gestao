import { Download, Map as IconeMapa, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Carregando } from '@/components/ui/Carregando'
import { Input } from '@/components/ui/Campo'
import { Modal } from '@/components/ui/Modal'
import { PaginasPdf } from '@/features/propostas/pdf/PaginasPdf'
import { formatarMes } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'

import { usePerfil } from '../auth/useAuth'
import {
  baixarLayout,
  tipoDoLayout,
  useApagarLayout,
  useEnviarLayout,
  useLayouts,
  type Layout,
} from './api'

const PODE_CUIDAR = ['admin', 'administrativo', 'financeiro']

/**
 * "Consultar layout" na O.S: abre o layout do cliente/endereço da O.S
 * (o mais recente já aparece na tela; os anteriores ficam na lista).
 */
export function BotaoLayout({
  clienteId,
  enderecoId,
  titulo,
}: {
  clienteId: string
  enderecoId: string | null
  titulo: string
}) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <Button variante="secundario" onClick={() => setAberto(true)}>
        <IconeMapa className="size-5" aria-hidden />
        Consultar layout
      </Button>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo={`Layout · ${titulo}`}>
        <JanelaLayout clienteId={clienteId} enderecoId={enderecoId} />
      </Modal>
    </>
  )
}

function JanelaLayout({ clienteId, enderecoId }: { clienteId: string; enderecoId: string | null }) {
  const perfil = usePerfil()
  const podeCuidar = PODE_CUIDAR.includes(perfil.papel)
  const { data: layouts, isLoading, error } = useLayouts(clienteId, enderecoId)
  const [escolhidoId, setEscolhidoId] = useState<string | null>(null)

  if (isLoading) return <Carregando />
  if (error) return <Aviso tipo="erro">{mensagemDeErro(error)}</Aviso>

  const lista = layouts ?? []
  const escolhido = lista.find((l) => l.id === escolhidoId) ?? lista[0]

  return (
    <div className="space-y-4">
      {lista.length === 0 && (
        <Aviso tipo="info">Ainda não há layout cadastrado para este cliente/endereço.</Aviso>
      )}
      {escolhido && <VerLayout key={escolhido.id} layout={escolhido} podeApagar={podeCuidar} />}
      {lista.length > 1 && (
        <div>
          <h3 className="mb-2 font-semibold text-verde-escuro">Outros layouts</h3>
          <ul className="space-y-1">
            {lista.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => setEscolhidoId(l.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-lima-claro ${
                    l.id === escolhido?.id ? 'bg-lima-claro font-semibold' : ''
                  }`}
                >
                  {l.nome_original}
                  {l.referencia && (
                    <span className="text-texto-suave"> · {formatarMes(l.referencia)}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {podeCuidar && <AnexarLayout clienteId={clienteId} enderecoId={enderecoId} />}
    </div>
  )
}

function VerLayout({ layout, podeApagar }: { layout: Layout; podeApagar: boolean }) {
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const apagar = useApagarLayout()
  const tipo = tipoDoLayout(layout)

  useEffect(() => {
    let cancelado = false
    let criado: string | null = null
    baixarLayout(layout)
      .then((b) => {
        if (cancelado) return
        criado = URL.createObjectURL(b)
        setBlob(b)
        setUrl(criado)
      })
      .catch((e) => !cancelado && setErro(mensagemDeErro(e)))
    return () => {
      cancelado = true
      if (criado) URL.revokeObjectURL(criado)
    }
  }, [layout])

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {layout.nome_original}
          {layout.referencia && (
            <span className="font-normal text-texto-suave">
              {' '}
              · {formatarMes(layout.referencia)}
            </span>
          )}
        </p>
        <div className="flex gap-2">
          {url && (
            <a href={url} download={layout.nome_original}>
              <Button variante="secundario">
                <Download className="size-4" aria-hidden />
                Baixar
              </Button>
            </a>
          )}
          {podeApagar && (
            <Button
              variante="secundario"
              disabled={apagar.isPending}
              onClick={() => {
                if (confirm(`Tirar o layout “${layout.nome_original}”?`)) apagar.mutate(layout)
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Tirar
            </Button>
          )}
        </div>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {apagar.error && <Aviso tipo="erro">{mensagemDeErro(apagar.error)}</Aviso>}
      {!blob && !erro && <Carregando texto="Abrindo o layout…" />}
      {blob && tipo === 'pdf' && <PaginasPdf blob={blob} />}
      {url && tipo === 'imagem' && (
        <img src={url} alt={`Layout ${layout.nome_original}`} className="w-full rounded-lg" />
      )}
      {blob && tipo === 'outro' && (
        <Aviso tipo="info">Este arquivo não abre na tela. Use “Baixar”.</Aviso>
      )}
    </div>
  )
}

function AnexarLayout({ clienteId, enderecoId }: { clienteId: string; enderecoId: string | null }) {
  const enviar = useEnviarLayout()
  const campo = useRef<HTMLInputElement>(null)
  const [mes, setMes] = useState('')

  async function escolher(arquivos: FileList | null) {
    if (!arquivos?.length) return
    for (const arquivo of Array.from(arquivos)) {
      await enviar.mutateAsync({
        clienteId,
        enderecoId,
        referencia: mes ? `${mes}-01` : null,
        arquivo,
      })
    }
    if (campo.current) campo.current.value = ''
  }

  return (
    <div className="rounded-xl border border-borda p-3">
      <h3 className="mb-2 font-semibold text-verde-escuro">Anexar layout novo</h3>
      <p className="mb-2 text-sm text-texto-suave">
        Fica para este endereço da O.S. PDF ou imagem abrem direto na tela.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Mês do layout
          <Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} />
        </label>
        <input
          ref={campo}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          multiple
          className="hidden"
          onChange={(e) => void escolher(e.target.files).catch(() => {})}
        />
        <Button disabled={enviar.isPending} onClick={() => campo.current?.click()}>
          <Upload className="size-4" aria-hidden />
          {enviar.isPending ? 'Enviando…' : 'Escolher arquivo'}
        </Button>
      </div>
      {enviar.error && <Aviso tipo="erro">{mensagemDeErro(enviar.error)}</Aviso>}
    </div>
  )
}
