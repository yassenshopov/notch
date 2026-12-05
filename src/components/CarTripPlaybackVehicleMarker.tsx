import { useMemo } from "react"
import L from "leaflet"
import { Marker } from "react-leaflet"
import type { LatLngExpression } from "leaflet"

const CAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 28" width="22" height="30" aria-hidden="true">
  <path d="M6 3.5C6 2 7.6 1 10 1s4 1 4 2.5l.9 19.2c.15 1.85-1.35 3.3-4.9 3.3s-5.05-1.45-4.9-3.3L6 3.5z" fill="var(--car-fill,#3b82f6)" stroke="#fff" stroke-width="1.25" stroke-linejoin="round"/>
  <rect x="7.5" y="5.5" width="5" height="3.8" rx="1" fill="rgba(255,255,255,0.45)"/>
  <circle cx="3.6" cy="9.5" r="1.65" fill="#0a0a0a" stroke="#fff" stroke-width="0.6"/>
  <circle cx="16.4" cy="9.5" r="1.65" fill="#0a0a0a" stroke="#fff" stroke-width="0.6"/>
  <circle cx="3.6" cy="19.5" r="1.65" fill="#0a0a0a" stroke="#fff" stroke-width="0.6"/>
  <circle cx="16.4" cy="19.5" r="1.65" fill="#0a0a0a" stroke="#fff" stroke-width="0.6"/>
</svg>`

function carPlaybackIcon(bearingDeg: number, fillColor: string) {
  return L.divIcon({
    className: "car-trip-playback-vehicle-icon",
    html: `<div class="car-trip-playback-vehicle" style="transform: rotate(${bearingDeg}deg); --car-fill: ${fillColor}">${CAR_SVG}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  })
}

type Props = {
  position: LatLngExpression
  bearingDeg: number
  fillColor: string
}

export function CarTripPlaybackVehicleMarker({ position, bearingDeg, fillColor }: Props) {
  const icon = useMemo(() => carPlaybackIcon(bearingDeg, fillColor), [bearingDeg, fillColor])

  return <Marker position={position} icon={icon} zIndexOffset={800} interactive={false} />
}