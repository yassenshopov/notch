import type { StravaMapTileLayerProps } from "./strava-map-tiles"
import { getStravaMapTileLayerProps, parseCartoApiKeyFromTileUrl } from "./strava-map-tiles"

export type CarMapBasemapId = "light" | "dark" | "voyager" | "satellite"

export type CarMapBasemapDef = {
  id: CarMapBasemapId
  label: string
  /** Neutral preview swatch for layer picker */
  swatch: string
}

export const CAR_MAP_BASEMAPS: CarMapBasemapDef[] = [
  { id: "light", label: "Light", swatch: "#e8e8e8" },
  { id: "dark", label: "Dark", swatch: "#1a1a1a" },
  { id: "voyager", label: "Voyager", swatch: "#d4cfc4" },
  { id: "satellite", label: "Satellite", swatch: "#3d4f3a" },
]

const CARTO = "https://{s}.basemaps.cartocdn.com"
const ESRI_IMAGERY =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"

function cartoApiKey(): string {
  const fromVite = import.meta.env.VITE_CARTO_API_KEY?.trim()
  if (fromVite) return fromVite
  const fromBridge = window.notch?.mapTiles?.cartoApiKey?.trim()
  if (fromBridge) return fromBridge
  return ""
}

function withCartoKey(url: string, apiKey?: string): string {
  const key = (apiKey ?? cartoApiKey()).trim()
  return key ? `${url}?key=${encodeURIComponent(key)}` : url
}

export function getCarMapBasemapTiles(
  id: CarMapBasemapId,
  apiKeyOverride?: string,
): StravaMapTileLayerProps {
  switch (id) {
    case "dark":
      return {
        url: withCartoKey(`${CARTO}/dark_nolabels/{z}/{x}/{y}{r}.png`, apiKeyOverride),
        subdomains: "abcd",
      }
    case "voyager": {
      const key = (apiKeyOverride ?? cartoApiKey()).trim()
      // voyager_nolabels 404s without ?key=; legacy rastertiles works keyless (lower LOD).
      const tilePath = key
        ? `${CARTO}/voyager_nolabels/{z}/{x}/{y}{r}.png`
        : `${CARTO}/rastertiles/voyager/{z}/{x}/{y}{r}.png`
      return {
        url: key ? `${tilePath}?key=${encodeURIComponent(key)}` : tilePath,
        subdomains: "abcd",
      }
    }
    case "satellite":
      return { url: ESRI_IMAGERY, subdomains: "a" }
    case "light":
    default:
      return getStravaMapTileLayerProps(apiKeyOverride)
  }
}

export type CarMapOverlayToggles = {
  speedRoute: boolean
  speedHeat: boolean
  markers: boolean
  dimGhostRoute: boolean
}

/** Resolve CARTO API key from the hook’s current light tile URL (async Electron fetch). */
export function carMapBasemapTilesForSelection(
  basemap: CarMapBasemapId,
  resolvedLightTiles: StravaMapTileLayerProps,
): StravaMapTileLayerProps {
  const keyOverride =
    parseCartoApiKeyFromTileUrl(resolvedLightTiles.url) || cartoApiKey() || undefined
  const next = getCarMapBasemapTiles(basemap, keyOverride)
  if (
    basemap === "light" &&
    resolvedLightTiles.url.includes("?key=") &&
    !next.url.includes("?key=")
  ) {
    return resolvedLightTiles
  }
  return next
}

export const CAR_MAP_OVERLAY_DEFAULTS: CarMapOverlayToggles = {
  speedRoute: true,
  speedHeat: false,
  markers: true,
  dimGhostRoute: true,
}