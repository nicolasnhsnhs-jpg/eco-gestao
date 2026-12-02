/*
 * Local da empresa no cadastro do ponto sem estar lá: busca pelo endereço
 * (OpenStreetMap, gratuito) ou coordenadas coladas do Google Maps.
 */

export type ResultadoEndereco = { nome: string; latitude: number; longitude: number }

/** Busca o endereço no mapa do OpenStreetMap (só no Brasil, até 5 resultados). */
export async function buscarEndereco(texto: string): Promise<ResultadoEndereco[]> {
  const url =
    'https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=br&limit=5&q=' +
    encodeURIComponent(texto.trim())
  const resposta = await fetch(url, { headers: { 'Accept-Language': 'pt-BR' } })
  if (!resposta.ok) throw new Error('A busca de endereço não respondeu. Tente de novo.')
  const lista = (await resposta.json()) as { display_name: string; lat: string; lon: string }[]
  return lista.map((r) => ({
    nome: r.display_name,
    latitude: Number(r.lat),
    longitude: Number(r.lon),
  }))
}

/**
 * Lê "-29.6842, -51.1305" (o que o Google Maps copia ao clicar com o botão direito
 * no mapa) ou um link do Google Maps com "@-29.68,-51.13" / "q=-29.68,-51.13".
 */
export function lerCoordenadas(texto: string): { latitude: number; longitude: number } | null {
  const t = texto.trim()
  const m =
    t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ??
    t.match(/[?&](?:q|query|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) ??
    t.match(/^(-?\d+[.,]\d+)\s*[,;]\s*(-?\d+[.,]\d+)$/) ??
    t.match(/^(-?\d+\.\d+)\s+(-?\d+\.\d+)$/)
  if (!m) return null
  const latitude = Number(m[1].replace(',', '.'))
  const longitude = Number(m[2].replace(',', '.'))
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude, longitude }
}
