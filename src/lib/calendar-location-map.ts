const NOMINATIM_SEARCH = "https://nominatim.openstreetmap.org/search"
const STATIC_MAP_BASE = "https://staticmap.openstreetmap.de/staticmap.php"

const geocodeCache = new Map<string, { lat: number; lon: number } | null>()

/** Parse "lat, lon" or Google Maps URLs with @lat,lon */
export function parseLatLonFromLocation(location: string): { lat: number; lon: number } | null {
  const trimmed = location.trim()
  const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  if (coordMatch) {
    const lat = Number(coordMatch[1])
    const lon = Number(coordMatch[2])
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat, lon }
    }
  }
  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)
  if (atMatch) {
    const lat = Number(atMatch[1])
    const lon = Number(atMatch[2])
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { lat, lon }
    }
  }
  return null
}

export function openStreetMapStaticImageUrl(
  lat: number,
  lon: number,
  width = 640,
  height = 256,
): string {
  const params = new URLSearchParams({
    center: `${lat},${lon}`,
    zoom: "15",
    size: `${width}x${height}`,
    markers: `${lat},${lon},red-pushpin`,
  })
  return `${STATIC_MAP_BASE}?${params}`
}

export async function resolveLocationCoordinates(location: string): Promise<{
  lat: number
  lon: number
} | null> {
  const q = location.trim()
  if (!q) return null

  const direct = parseLatLonFromLocation(q)
  if (direct) return direct

  const cacheKey = q.toLowerCase()
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey) ?? null
  }

  try {
    const params = new URLSearchParams({
      q,
      format: "json",
      limit: "1",
    })
    const response = await fetch(`${NOMINATIM_SEARCH}?${params}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Notch/1.0 (calendar event location map)",
      },
    })
    if (!response.ok) {
      geocodeCache.set(cacheKey, null)
      return null
    }
    const data = (await response.json()) as { lat?: string; lon?: string }[]
    const hit = data[0]
    if (!hit?.lat || !hit?.lon) {
      geocodeCache.set(cacheKey, null)
      return null
    }
    const coords = { lat: Number(hit.lat), lon: Number(hit.lon) }
    if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lon)) {
      geocodeCache.set(cacheKey, null)
      return null
    }
    geocodeCache.set(cacheKey, coords)
    return coords
  } catch {
    geocodeCache.set(cacheKey, null)
    return null
  }
}