/*
 * Reconhecimento do rosto no próprio celular (sem custo por batida).
 * A biblioteca e os modelos (~7 MB, em /modelos-rosto) só baixam na tela do ponto,
 * e o navegador guarda depois da primeira vez. Do rosto sai um "descritor" de 128
 * números: é ele que vai ao banco, que compara com o cadastrado (até 0,5 = mesma pessoa).
 */

type FaceApi = typeof import('@vladmandic/face-api')

let carregando: Promise<FaceApi> | null = null

export function carregarRosto(): Promise<FaceApi> {
  carregando ??= (async () => {
    const faceapi = await import('@vladmandic/face-api')
    // Os tipos da biblioteca não trazem estas duas funções do TensorFlow.
    const tf = faceapi.tf as unknown as {
      setBackend: (nome: string) => Promise<boolean>
      ready: () => Promise<void>
    }
    const ok = await tf.setBackend('webgl').catch(() => false)
    if (!ok) await tf.setBackend('cpu')
    await tf.ready()
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri('/modelos-rosto'),
      faceapi.nets.faceLandmark68Net.loadFromUri('/modelos-rosto'),
      faceapi.nets.faceRecognitionNet.loadFromUri('/modelos-rosto'),
    ])
    // Aquece: a primeira análise de cada rede monta os programas da placa de vídeo
    // e demora segundos no A12. Faz isso agora, com uma imagem vazia, para a foto
    // de verdade sair rápido.
    const vazio = document.createElement('canvas')
    vazio.width = vazio.height = 150
    try {
      await faceapi.detectSingleFace(vazio, new faceapi.TinyFaceDetectorOptions({ inputSize: 160 }))
      await faceapi.nets.faceLandmark68Net.detectLandmarks(vazio)
      await faceapi.computeFaceDescriptor(vazio)
    } catch {
      // Aquecer é só para ganhar tempo: se falhar, a primeira foto demora um pouco mais.
    }
    return faceapi
  })()
  carregando.catch(() => {
    carregando = null
  })
  return carregando
}

/*
 * Celular fraco (A12): duas análises ao mesmo tempo na placa de vídeo travam o
 * aparelho. Então uma por vez: o reconhecimento espera a vez, e o aviso ao vivo
 * simplesmente pula quando já tem uma rodando (ou quando o reconhecimento pediu a vez).
 */
let fila: Promise<unknown> = Promise.resolve()
let ocupado = 0

function naVez<T>(fn: () => Promise<T>): Promise<T> {
  ocupado++
  const r = fila.then(fn, fn)
  fila = r.catch(() => {}).finally(() => ocupado--)
  return r
}

/** Descritor do rosto na imagem, ou null se não achar um rosto. */
export async function descritorDoRosto(
  imagem: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
): Promise<number[] | null> {
  const faceapi = await carregarRosto()
  return naVez(async () => {
    const r = await faceapi
      .detectSingleFace(
        imagem,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }),
      )
      .withFaceLandmarks()
      .withFaceDescriptor()
    return r ? Array.from(r.descriptor) : null
  })
}

/** Onde está o rosto na imagem (0 a 1, relativo ao quadro), para guiar a pessoa. */
export type PosicaoRosto = { x: number; y: number; largura: number; altura: number }

/** Detecção rápida, só a caixa do rosto (sem o descritor), para o aviso ao vivo. */
export async function posicaoDoRosto(
  video: HTMLVideoElement,
): Promise<PosicaoRosto | null | undefined> {
  if (!video.videoWidth || !video.videoHeight) return null
  const faceapi = await carregarRosto()
  // Já tem análise rodando (ou o reconhecimento na fila): pula esta (undefined).
  if (ocupado > 0) return undefined
  const r = await naVez(async () =>
    faceapi.detectSingleFace(
      video,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.5 }),
    ),
  )
  if (!r) return null
  const { x, y, width, height } = r.box
  return {
    x: x / video.videoWidth,
    y: y / video.videoHeight,
    largura: width / video.videoWidth,
    altura: height / video.videoHeight,
  }
}

/** Mesma pessoa? (distância entre descritores; o banco usa o mesmo limite) */
export const LIMITE_ROSTO = 0.5
