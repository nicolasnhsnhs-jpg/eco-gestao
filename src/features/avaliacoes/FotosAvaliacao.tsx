import { Camera, Download, Images, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { BotaoIcone } from '@/components/ui/BotaoIcone'
import { Carregando } from '@/components/ui/Carregando'
import { mensagemDeErro } from '@/lib/erros'

import { salvarNoCelular } from '../arquivos/api'
import { usePerfil } from '../auth/useAuth'
import {
  useApagarFotoAvaliacao,
  useEnviarFotosAvaliacao,
  useFotosAvaliacao,
  type Avaliacao,
  type FotoAvaliacao,
} from './avaliacaoApi'

/** Fotos da avaliação: câmera ou galeria; precisa de internet (sobem na hora). */
export function FotosAvaliacao({
  avaliacao,
  podeMexer,
}: {
  avaliacao: Pick<Avaliacao, 'id' | 'cliente_id'>
  podeMexer: boolean
}) {
  const perfil = usePerfil()
  const fotos = useFotosAvaliacao(avaliacao)
  const enviar = useEnviarFotosAvaliacao(avaliacao, perfil.id)
  const apagar = useApagarFotoAvaliacao(avaliacao.id)
  const [erro, setErro] = useState<string | null>(null)

  function adicionar(arquivos: File[]) {
    setErro(null)
    enviar.mutate(arquivos, { onError: (e) => setErro(mensagemDeErro(e)) })
  }

  async function salvar(f: FotoAvaliacao) {
    setErro(null)
    try {
      const r = await fetch(f.url)
      await salvarNoCelular(await r.blob(), f.nome)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {podeMexer && (
        <div className="grid grid-cols-2 gap-2">
          <BotaoFoto camera rotulo="Tirar foto" aoEscolher={adicionar} />
          <BotaoFoto rotulo="Galeria" aoEscolher={adicionar} />
        </div>
      )}
      {enviar.isPending && <p className="text-sm text-texto-suave">Enviando foto(s)…</p>}
      {fotos.isPending && <Carregando />}
      {fotos.isError && <Aviso tipo="erro">{mensagemDeErro(fotos.error)}</Aviso>}
      {fotos.isSuccess && fotos.data.length === 0 && (
        <p className="text-sm text-texto-suave">Nenhuma foto ainda.</p>
      )}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {fotos.data?.map((f) => (
          <li
            key={f.caminho}
            className="relative aspect-square overflow-hidden rounded-xl border border-borda bg-fundo-suave"
          >
            <a href={f.url} target="_blank" rel="noreferrer">
              <img src={f.url} alt="Foto da avaliação" className="size-full object-cover" />
            </a>
            <span className="absolute top-1 right-1 flex gap-1">
              <span className="rounded-lg bg-white/90">
                <BotaoIcone rotulo="Salvar a foto no celular" onClick={() => void salvar(f)}>
                  <Download className="size-4" />
                </BotaoIcone>
              </span>
              {podeMexer && (
                <span className="rounded-lg bg-white/90">
                  <BotaoIcone
                    rotulo="Apagar foto"
                    onClick={() => {
                      if (!window.confirm('Apagar esta foto?')) return
                      apagar.mutate(f.caminho, { onError: (e) => setErro(mensagemDeErro(e)) })
                    }}
                  >
                    <Trash2 className="size-4" />
                  </BotaoIcone>
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function BotaoFoto({
  camera,
  rotulo,
  aoEscolher,
}: {
  camera?: boolean
  rotulo: string
  aoEscolher: (arquivos: File[]) => void
}) {
  const Icone = camera ? Camera : Images
  return (
    <label
      className={
        camera
          ? 'flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-verde px-4 font-semibold text-white'
          : 'flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-verde px-4 font-semibold text-verde'
      }
    >
      <Icone className="size-5" aria-hidden /> {rotulo}
      <input
        type="file"
        accept="image/*"
        capture={camera ? 'environment' : undefined}
        multiple
        className="sr-only"
        onChange={(e) => {
          const arquivos = [...(e.target.files ?? [])]
          e.target.value = ''
          if (arquivos.length) aoEscolher(arquivos)
        }}
      />
    </label>
  )
}
