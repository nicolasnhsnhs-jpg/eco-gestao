import { Camera as IconeCamera, RefreshCw } from 'lucide-react'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'

export type Foto = { blob: Blob; canvas: HTMLCanvasElement; url: string }

export type CameraRef = {
  /** Tira a foto (JPEG, até 640 px). */
  tirar: () => Promise<Foto | null>
}

/**
 * Câmera da frente ao vivo, para a selfie do ponto. A imagem aparece espelhada
 * (como no espelho), mas a foto sai normal.
 */
export const Camera = forwardRef<CameraRef>(function Camera(_props, ref) {
  const video = useRef<HTMLVideoElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)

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
        className="size-full -scale-x-100 object-cover"
        aria-label="Câmera para a selfie"
      />
      <div className="pointer-events-none absolute inset-x-10 top-[12%] bottom-[22%] rounded-[50%] border-2 border-dashed border-white/70" />
      <p className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-1 text-xs text-white/90">
        <IconeCamera className="size-3.5" aria-hidden /> Rosto dentro do círculo, de frente
      </p>
    </div>
  )
})
