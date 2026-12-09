import type { ObdTripSample } from "./car-mock"
import {
  buildStravaRoutePlaybackGeometry,
  routePointAtProgress,
  type StravaRoutePlaybackGeometry,
  type StravaRoutePoint,
} from "./strava-route-playback"

export type CarSpeedRoutePoint = StravaRoutePoint & {
  speedKmh: number | null
  t_s: number
  rpm: number | null
}

export type SpeedColoredSegment = {
  positions: [number, number][]
  color: string
  speedKmh: number
}

/** Strava-style blue → yellow → red by speed relative to trip max. */
export function speedToColor(speedKmh: number, maxKmh: number): string {
  const cap = Math.max(1, maxKmh)
  const t = Math.min(1, Math.max(0, speedKmh / cap))
  const hue = 210 * (1 - t)
  const light = 38 + t * 14
  return `hsl(${hue.toFixed(1)}, 88%, ${light.toFixed(1)}%)`
}

function sampleMaxSpeed(samples: ObdTripSample[]): number {
  if (samples.length === 0) return 50
  const speeds = samples.map((s) => s.speed_kmh).filter((v): v is number => v != null)
  return speeds.length ? Math.max(10, ...speeds) : 50
}

function telemetryDurationSec(samples: ObdTripSample[]): number {
  if (samples.length === 0) return 0
  return samples[samples.length - 1].t_s
}

function cumulativeDistanceFromSamples(samples: ObdTripSample[]): number[] {
  const out = [0]
  let km = 0
  for (let i = 0; i < samples.length - 1; i++) {
    const dt = samples[i + 1].t_s - samples[i].t_s
    const a = samples[i].speed_kmh
    const b = samples[i + 1].speed_kmh
    if (a == null || b == null) {
      out.push(km)
      continue
    }
    const avg = (a + b) / 2
    km += (avg * dt) / 3600
    out.push(km)
  }
  return out
}

/**
 * Places each OBD sample on the route polyline using distance dead-reckoned from speed×time,
 * so speed coloring works on GPS paths and OBD-inferred shapes alike.
 */
export function buildCarSpeedRoutePoints(
  path: [number, number][],
  samples: ObdTripSample[],
): CarSpeedRoutePoint[] {
  if (path.length < 2 || samples.length === 0) return []

  const geometry = buildStravaRoutePlaybackGeometry(
    path.map(([lat, lng]) => ({ lat, lng })),
  )
  if (!geometry) return []

  const cumKm = cumulativeDistanceFromSamples(samples)
  const totalKm = cumKm[cumKm.length - 1] ?? 0
  const useProgress = totalKm > 0.0001

  return samples.map((s, i) => {
    const progress = useProgress ? Math.min(1, cumKm[i] / totalKm) : i / Math.max(1, samples.length - 1)
    const pt = routePointAtProgress(geometry, progress)
    return {
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: s.speed_kmh,
      t_s: s.t_s,
      rpm: s.rpm,
    }
  })
}

/** Speed-colored segments along every edge of the full route polyline (not OBD chord shortcuts). */
export function buildSpeedColoredSegmentsFromPath(
  path: [number, number][],
  samples: ObdTripSample[],
  maxKmh?: number,
): SpeedColoredSegment[] {
  if (path.length < 2 || samples.length === 0) return []
  const geometry = buildStravaRoutePlaybackGeometry(
    path.map(([lat, lng]) => ({ lat, lng })),
  )
  if (!geometry || geometry.totalMeters <= 0) return []

  const max = maxKmh ?? sampleMaxSpeed(samples)
  const segments: SpeedColoredSegment[] = []
  for (let i = 0; i < path.length - 1; i++) {
    const d0 = geometry.cumulativeMeters[i] ?? 0
    const d1 = geometry.cumulativeMeters[i + 1] ?? d0
    const midProgress = (d0 + d1) / 2 / geometry.totalMeters
    const sample = telemetrySampleAtProgress(samples, midProgress)
    const speed = sample?.speed_kmh ?? 0
    segments.push({
      positions: [path[i], path[i + 1]],
      color: speedToColor(speed, max),
      speedKmh: speed,
    })
  }
  return segments
}

export function buildSpeedColoredSegments(
  points: CarSpeedRoutePoint[],
  maxKmh?: number,
): SpeedColoredSegment[] {
  if (points.length < 2) return []
  const max = maxKmh ?? sampleMaxSpeed(points.map((p) => ({ speed_kmh: p.speedKmh } as ObdTripSample)))

  const segments: SpeedColoredSegment[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    const av = a.speedKmh ?? 0
    const bv = b.speedKmh ?? 0
    const speed = (av + bv) / 2
    segments.push({
      positions: [
        [a.lat, a.lng],
        [b.lat, b.lng],
      ],
      color: speedToColor(speed, max),
      speedKmh: speed,
    })
  }
  return segments
}

export function carSpeedRouteToPlaybackPoints(points: CarSpeedRoutePoint[]): StravaRoutePoint[] {
  return points.map(({ lat, lng }) => ({ lat, lng }))
}

export function carTripPlaybackDurationMs(samples: ObdTripSample[], geometry: StravaRoutePlaybackGeometry | null): number {
  const fromTelemetry = telemetryDurationSec(samples) * 1000
  if (fromTelemetry > 500) return Math.min(120_000, fromTelemetry)
  if (geometry && geometry.totalMeters > 0) {
    const scaled = (geometry.totalMeters / 5000) * 20_000
    return Math.min(60_000, Math.max(12_000, scaled))
  }
  return 20_000
}

export function telemetrySampleAtProgress(samples: ObdTripSample[], progress: number): ObdTripSample | null {
  if (samples.length === 0) return null
  const p = Math.min(1, Math.max(0, progress))
  if (p <= 0) return samples[0]
  if (p >= 1) return samples[samples.length - 1]
  const total = telemetryDurationSec(samples)
  const target = p * total
  let hi = 1
  while (hi < samples.length && samples[hi].t_s < target) hi++
  const lo = hi - 1
  if (lo === hi - 1 && samples[hi].t_s === samples[lo].t_s) return samples[lo]
  const span = samples[hi].t_s - samples[lo].t_s || 1
  const t = (target - samples[lo].t_s) / span
  const pick = t < 0.5 ? samples[lo] : samples[hi]
  return pick
}

export function heatPointsFromSpeedRoute(points: CarSpeedRoutePoint[]): [number, number, number][] {
  const max = sampleMaxSpeed(points.map((p) => ({ speed_kmh: p.speedKmh } as ObdTripSample)))
  return points.map((p) => [p.lat, p.lng, Math.max(0.08, (p.speedKmh ?? 0) / max)])
}