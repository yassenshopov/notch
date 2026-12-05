/** CARTO “light, no labels” — minimal basemap (requires API key on CDN). */
const CARTO_LIGHT_NOLABELS =
  "https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png"

export type StravaMapTileLayerProps = {
  url: string
  subdomains: string
}

function cartoApiKey(): string {
  return import.meta.env.VITE_CARTO_API_KEY?.trim() ?? ""
}

export function stravaLeafletInteraction(interactive = false) {
  return {
    scrollWheelZoom: interactive,
    dragging: interactive,
    doubleClickZoom: interactive,
    touchZoom: interactive,
    boxZoom: interactive,
    keyboard: interactive,
    zoomControl: interactive,
  }
}

export function getStravaMapTileLayerProps(apiKeyOverride?: string): StravaMapTileLayerProps {
  const apiKey = (apiKeyOverride ?? cartoApiKey()).trim()
  const url = apiKey
    ? `${CARTO_LIGHT_NOLABELS}?key=${encodeURIComponent(apiKey)}`
    : CARTO_LIGHT_NOLABELS

  return {
    url,
    subdomains: "abcd",
  }
}

/** CARTO key from a tile URL after async resolution in useStravaMapTiles. */
export function parseCartoApiKeyFromTileUrl(url: string): string | undefined {
  const match = url.match(/[?&]key=([^&]+)/)
  return match ? decodeURIComponent(match[1]) : undefined
}
