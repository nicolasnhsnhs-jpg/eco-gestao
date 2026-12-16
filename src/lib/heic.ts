/**
 * Fotos HEIC/HEIF (padrão do iPhone e de vários Samsung). O Chrome e o Android não
 * abrem esse formato: sem converter, a foto sobe mas some do PDF da OS.
 * O conversor é grande, então só é baixado quando aparece uma foto HEIC.
 */

/** Diz se o arquivo é HEIC/HEIF, pelo tipo ou pela extensão (o tipo às vezes vem vazio). */
export function ehHeic(arquivo: Blob, nome?: string | null): boolean {
  const tipo = arquivo.type.toLowerCase()
  if (tipo === 'image/heic' || tipo === 'image/heif') return true
  return /\.hei[cf]$/i.test(nome ?? (arquivo instanceof File ? arquivo.name : ''))
}

/** Tempo máximo de uma conversão: sem resposta, desiste (a foto fica de fora, não trava). */
const PRAZO_MS = 60_000

/**
 * Converte HEIC/HEIF em JPEG. Usa a versão "csp" do conversor (sem eval), que roda num
 * worker criado de um blob: o netlify.toml precisa de worker-src blob: e de
 * 'wasm-unsafe-eval' no script-src, senão o worker é barrado.
 */
export async function heicParaJpeg(arquivo: Blob, qualidade = 0.85): Promise<Blob> {
  const { heicTo } = await import('heic-to/csp')
  let prazo: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      heicTo({ blob: arquivo, type: 'image/jpeg', quality: qualidade }),
      new Promise<never>((_, rejeitar) => {
        prazo = setTimeout(
          () => rejeitar(new Error('Não foi possível converter a foto HEIC.')),
          PRAZO_MS,
        )
      }),
    ])
  } finally {
    clearTimeout(prazo)
  }
}
