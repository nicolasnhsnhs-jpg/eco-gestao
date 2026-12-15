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

/** Converte HEIC/HEIF em JPEG. */
export async function heicParaJpeg(arquivo: Blob, qualidade = 0.85): Promise<Blob> {
  const { heicTo } = await import('heic-to')
  return heicTo({ blob: arquivo, type: 'image/jpeg', quality: qualidade })
}
