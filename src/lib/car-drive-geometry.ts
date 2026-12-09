import type { ObdTripSample } from "./car-mock"

const R_EARTH_M = 6_371_000

function movePoint(
  lat: number,
  lng: number,
  bearingDeg: number,
  distM: number,
): [number, number] {
  if (distM <= 0) return [lat, lng]
  const br = (bearingDeg * Math.PI) / 180
  const dLat = ((distM / R_EARTH_M) * Math.cos(br) * 180) / Math.PI
  const cosLat = Math.cos((lat * Math.PI) / 180)
  const dLng = cosLat > 1e-6 ? ((distM / R_EARTH_M) * Math.sin(br) * 180) / (Math.PI * cosLat) : 0
  return [lat + dLat, lng + dLng]
}

/**
 * Dead-reckoning path from OBD speed samples (no GPS). Corners when speed drops after movement.
 */
export function inferRouteFromObdSamples(
  samples: ObdTripSample[],
  origin: [number, number],
): [number, number][] {
  if (samples.length === 0) return [origin]
  const path: [number, number][] = [origin]
  let lat = origin[0]
  let lng = origin[1]
  let bearing = 48
  let wasMoving = false

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    const dt = Math.max(0, b.t_s - a.t_s)
    if (a.speed_kmh == null || b.speed_kmh == null) continue
    const avgSpeed = (a.speed_kmh + b.speed_kmh) / 2
    const distM = (avgSpeed * dt) / 3.6

    const moving = avgSpeed > 5
    if (wasMoving && !moving) bearing = (bearing + 82) % 360
    if (moving && distM > 0.5) {
      ;[lat, lng] = movePoint(lat, lng, bearing, distM)
      path.push([lat, lng])
    }
    wasMoving = moving
  }

  if (path.length === 1 && samples.some((s) => (s.speed_kmh ?? 0) > 0)) {
    const loop: [number, number][] = [
      origin,
      movePoint(origin[0], origin[1], 40, 120),
      movePoint(origin[0], origin[1], 130, 120),
      movePoint(origin[0], origin[1], 220, 90),
      origin,
    ]
    return loop
  }

  path.push(origin)
  return path
}