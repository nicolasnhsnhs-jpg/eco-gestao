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
    return faceapi
  })()
  carregando.catch(() => {
    carregando = null
  })
  return carregando
}

/** Descritor do rosto na imagem, ou null se não achar um rosto. */
export async function descritorDoRosto(
  imagem: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
): Promise<number[] | null> {
  const faceapi = await carregarRosto()
  const r = await faceapi
    .detectSingleFace(
      imagem,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }),
    )
    .withFaceLandmarks()
    .withFaceDescriptor()
  return r ? Array.from(r.descriptor) : null
}

/** Mesma pessoa? (distância entre descritores; o banco usa o mesmo limite) */
export const LIMITE_ROSTO = 0.5
