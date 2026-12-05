import type { ObdTripSample } from "./car-mock"

export type TelemetrySeries = {
  key: string
  label: string
  unit: string
  points: { time: string; value: number }[]
}

export function telemetrySeriesFromSamples(samples: ObdTripSample[]): TelemetrySeries[] {
  if (samples.length === 0) return []

  const pick = (key: keyof ObdTripSample, label: string, unit: string): TelemetrySeries => ({
    key,
    label,
    unit,
    points: samples
      .map((s) => {
        const raw = s[key]
        const value = typeof raw === "number" ? raw : Number(raw)
        if (!Number.isFinite(value)) return null
        return { time: s.iso, value }
      })
      .filter((p): p is { time: string; value: number } => p != null),
  })

  return [
    pick("speed_kmh", "Vehicle speed", "km/h"),
    pick("rpm", "Engine RPM", "rpm"),
    pick("coolant_c", "Coolant", "°C"),
    pick("load_pct", "Engine load", "%"),
  ].filter((s) => s.points.length > 0)
}

export function telemetryTableRows(samples: ObdTripSample[]) {
  return samples.map((s) => ({
    t: s.t_s.toFixed(1),
    time: s.iso,
    speed: `${s.speed_kmh}`,
    rpm: s.rpm.toFixed(0),
    coolant: `${s.coolant_c}`,
    load: `${s.load_pct}`,
    throttle: s.throttle_pct != null ? `${s.throttle_pct}` : "—",
  }))
}

export function estimateDistanceKm(samples: ObdTripSample[]): number {
  let km = 0
  for (let i = 0; i < samples.length - 1; i++) {
    const dt = samples[i + 1].t_s - samples[i].t_s
    const avg = (samples[i].speed_kmh + samples[i + 1].speed_kmh) / 2
    km += (avg * dt) / 3600
  }
  return Math.round(km * 1000) / 1000
}