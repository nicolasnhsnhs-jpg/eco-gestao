import { Camera as IconeCamera, RefreshCw } from 'lucide-react'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { cn } from '@/lib/utils'

import { orientacaoDoRosto, type Orientacao } from './regras'
import { posicaoDoRosto, type PosicaoRosto } from './rosto'

export type Foto = { blob: Blob; canvas: HTMLCanvasElement; url: string }

export type CameraRef = {
  /** Tira a foto (JPEG, até 640 px). */
  tirar: () => Promise<Foto | null>
}

/** Intervalo entre uma conferência do rosto e a próxima (aviso ao vivo; leve para o A12). */
const GUIA_MS = 800

/**
 * Câmera da frente ao vivo, para a selfie do ponto. A imagem aparece como a foto
 * fica como num espelho (a foto sai normal). Embaixo, um aviso ao vivo diz o que fazer: chegar mais
 * perto, afastar, centralizar, ficar parado ou "Pronto".
 */
export const Camera = forwardRef<CameraRef>(function Camera(_props, ref) {
  const video = useRef<HTMLVideoElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const [guia, setGuia] = useState<Orientacao | null>(null)

  useEffect(() => {
    let stream: MediaStream | null = null
    let cancelado = false
    setErro(null)
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false })
      .then((s) => {
        if (cancelado) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        if (video.current) {
          video.current.srcObject = s
          void video.current.play().catch(() => {})
        }
      })
      .catch(() =>
        setErro(
          'Não foi possível abrir a câmera. Permita o uso da câmera para o app nas configurações do celular.',
        ),
      )
    if (!navigator.mediaDevices) setErro('Este aparelho não deixa o app usar a câmera.')
    return () => {
      cancelado = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [tentativa])

  // Aviso ao vivo: confere o rosto a cada instante (uma conferência por vez).
  useEffect(() => {
    let parado = false
    let t: ReturnType<typeof setTimeout>
    let anterior: PosicaoRosto | null = null
    async function conferir() {
      const v = video.current
      if (v && v.readyState >= 2 && document.visibilityState === 'visible') {
        try {
          const atual = await posicaoDoRosto(v)
          if (parado) return
          // undefined: pulou (o reconhecimento estava rodando); mantém o aviso.
          if (atual !== undefined) {
            setGuia(orientacaoDoRosto(atual, anterior))
            anterior = atual
          }
        } catch {
          // Sem o reconhecimento (ainda baixando ou falhou): fica sem aviso.
        }
      }
      if (!parado) t = setTimeout(conferir, GUIA_MS)
    }
    t = setTimeout(conferir, GUIA_MS)
    return () => {
      parado = true
      clearTimeout(t)
    }
  }, [tentativa])

  useImperativeHandle(ref, () => ({
    async tirar() {
      const v = video.current
      if (!v || !v.videoWidth) return null
      const escala = Math.min(1, 640 / v.videoWidth)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(v.videoWidth * escala)
      canvas.height = Math.round(v.videoHeight * escala)
      canvas.getContext('2d')?.drawImage(v, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.8))
      if (!blob) return null
      return { blob, canvas, url: URL.createObjectURL(blob) }
    },
  }))

  if (erro) {
    return (
      <div className="flex flex-col gap-2">
        <Aviso tipo="erro">{erro}</Aviso>
        <button
          type="button"
          className="inline-flex items-center gap-2 self-start text-sm font-semibold text-verde-escuro"
          onClick={() => setTentativa((t) => t + 1)}
        >
          <RefreshCw className="size-4" aria-hidden /> Tentar de novo
        </button>
      </div>
    )
  }

  return (
    <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-2xl bg-verde-noite">
      <video
        ref={video}
        playsInline
        muted
        className="size-full object-cover"
        // Espelho com transform comum: o Chrome antigo do A12 ignora a classe -scale-x-100
        // (propriedade "scale", Chrome 104+), e a imagem nunca virava.
        style={{ transform: 'scaleX(-1)' }}
        aria-label="Câmera para a selfie"
      />
      <div
        className={cn(
          'pointer-events-none absolute inset-x-10 top-[12%] bottom-[22%] rounded-[50%] border-4 border-dashed transition-colors',
          guia?.ok ? 'border-green-400' : 'border-white/70',
        )}
      />
      <p
        role="status"
        aria-live="polite"
        className={cn(
          'absolute inset-x-2 bottom-2 flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-center text-sm font-semibold',
          !guia
            ? 'text-white/90'
            : guia.ok
              ? 'bg-green-500 text-white'
              : 'bg-yellow-300 text-yellow-950',
        )}
      >
        {guia ? (
          guia.texto
        ) : (
          <>
            <IconeCamera className="size-3.5" aria-hidden /> Rosto dentro do círculo, de frente
          </>
        )}
      </p>
    </div>
  )
})
