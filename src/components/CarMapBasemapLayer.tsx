import { useEffect } from "react"
import L from "leaflet"
import { useMap } from "react-leaflet"
import type { StravaMapTileLayerProps } from "../lib/strava-map-tiles"

/**
 * Imperatively swaps the basemap tile layer so Light/Voyager/Satellite replace each other
 * reliably (react-leaflet TileLayer URL changes can leave stale layers stacked on top).
 */
export function CarMapBasemapLayer({ url, subdomains }: StravaMapTileLayerProps) {
  const map = useMap()

  useEffect(() => {
    const options: L.TileLayerOptions = { maxZoom: 19 }
    if (subdomains) options.subdomains = subdomains
    const layer = L.tileLayer(url, options)
    layer.addTo(map)
    return () => {
      map.removeLayer(layer)
    }
  }, [map, url, subdomains])

  return null
}