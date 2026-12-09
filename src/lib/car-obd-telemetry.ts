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
        if (raw == null) return null
        const value = typeof raw === "number" ? raw : Number(raw)
        if (!Number.isFinite(value)) return null
        return { time: s.iso, value }
      })
      .filter((p): p is { time: string; value: number } => p != null),
  })

  const series = [
    pick("speed_kmh", "Vehicle speed", "km/h"),
    pick("rpm", "Engine RPM", "rpm"),
    pick("coolant_c", "Coolant", "°C"),
    pick("iat_c", "Intake air", "°C"),
    pick("load_pct", "Engine load", "%"),
    pick("stft_pct", "STFT B1", "%"),
    pick("ltft_pct", "LTFT B1", "%"),
    pick("voltage_v", "ECU voltage", "V"),
    pick("maf_gs", "MAF", "g/s"),
  ]
  return series.filter((s) => s.points.length > 0)
}

function cell(v: number | null | undefined, fmt?: (n: number) => string) {
  if (v == null || !Number.isFinite(v)) return "—"
  return fmt ? fmt(v) : `${v}`
}

export function telemetryTableRows(samples: ObdTripSample[]) {
  return samples.map((s) => ({
    t: s.t_s.toFixed(1),
    time: s.iso,
    speed: cell(s.speed_kmh),
    rpm: cell(s.rpm, (n) => n.toFixed(0)),
    coolant: cell(s.coolant_c),
    load: cell(s.load_pct),
    throttle: cell(s.throttle_pct),
    stft: cell(s.stft_pct),
    voltage: cell(s.voltage_v, (n) => n.toFixed(2)),
  }))
}

export function estimateDistanceKm(samples: ObdTripSample[]): number {
  let km = 0
  for (let i = 0; i < samples.length - 1; i++) {
    const dt = samples[i + 1].t_s - samples[i].t_s
    const a = samples[i].speed_kmh
    const b = samples[i + 1].speed_kmh
    if (a == null || b == null) continue
    const avg = (a + b) / 2
    km += (avg * dt) / 3600
  }
  return Math.round(km * 1000) / 1000
}