/**
 * Busca de endereço (geocodificação) para marcar um ponto no mapa.
 *
 * Chama o proxy do próprio site (/api/geocode), que repassa ao Nominatim/OpenStreetMap com
 * User-Agent próprio. O endereço digitado é consultado no serviço público de mapas (como já
 * acontece com as imagens do mapa); nada é gravado em servidor.
 */
export type GeoHit = { label: string; name?: string; full?: string; lat: number; lon: number; precise?: boolean }

export async function geocode(q: string, signal?: AbortSignal): Promise<GeoHit[]> {
  const t = q.trim()
  if (t.length < 3) return []
  const r = await fetch(`/api/geocode?q=${encodeURIComponent(t)}`, { signal })
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Falha na busca de endereço.')
  const { hits } = (await r.json()) as { hits: GeoHit[] }
  return Array.isArray(hits) ? hits : []
}
