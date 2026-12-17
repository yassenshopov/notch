import type { CarObdJourneyRecord, ObdTripAnalytics, ObdTelemetryFrame } from "./car-obd-schema"
import {
  isOperatingTemp,
  isWarmEngine,
  OPERATING_COOLANT_C,
  signalNumber,
  thermalState,
  WARM_COOLANT_C,
} from "./car-obd-journey-phase"
import { estimateDistanceKm } from "./car-obd-telemetry"
import seed from "../data/mazda6-obd-capability-seed.json"

const BASELINE_STFT = 1.0
const BASELINE_LTFT = 3.0
const BASELINE_VOLTAGE = 13.4

/** Gasoline stoich. Trims and commanded enrichment are not applied. */
export const MAF_FUEL_AFR = 14.7
/** Typical gasoline density. */
export const MAF_FUEL_DENSITY_G_PER_L = 745
/** Do not invent fuel across a dropout longer than this. */
export const MAF_FUEL_MAX_GAP_MS = 5_000

const MAF_FUEL_ASSUMPTIONS = [
  "Gasoline stoichiometric AFR 14.7 (lambda 1.0); fuel trims and commanded enrichment are not applied.",
  "Fuel density 745 g/L.",
  "Volume (L) = ∫ MAF (g/s) dt / (AFR × density).",
  "Intervals longer than 5s between fresh MAF samples are excluded.",
  "Stale cached MAF values are excluded.",
]

export function estimateMafFuel(frames: ObdTelemetryFrame[]): NonNullable<ObdTripAnalytics["fuelEstimate"]> {
  const method = `MAF×dt/(AFR×density); AFR=${MAF_FUEL_AFR}, density=${MAF_FUEL_DENSITY_G_PER_L} g/L`
  const empty = {
    status: "unsupported" as const,
    lphIdle: null,
    lphMean: null,
    litersTrip: null,
    method,
    assumptions: MAF_FUEL_ASSUMPTIONS,
    quality: "unsupported" as const,
    freshSampleCount: 0,
    staleExcludedCount: 0,
    integrationIntervalCount: 0,
    coverage: null,
  }

  let staleExcludedCount = 0
  const points: { tMs: number; maf: number }[] = []
  for (const frame of frames) {
    const row = frame.signals.maf_gs
    if (!row || typeof row.value !== "number" || !Number.isFinite(row.value)) continue
    if (row.quality === "stale") {
      staleExcludedCount += 1
      continue
    }
    if (row.quality !== "valid" || row.value < 0) continue
    const tMs = Date.parse(row.sampledAt)
    if (!Number.isFinite(tMs)) continue
    const prev = points[points.length - 1]
    if (prev && prev.tMs === tMs) continue
    points.push({ tMs, maf: row.value })
  }

  if (!points.length) return { ...empty, staleExcludedCount }

  let liters = 0
  let integratedMs = 0
  let integrationIntervalCount = 0
  for (let i = 0; i < points.length - 1; i++) {
    const dt = points[i + 1].tMs - points[i].tMs
    if (dt <= 0 || dt > MAF_FUEL_MAX_GAP_MS) continue
    const maf = (points[i].maf + points[i + 1].maf) / 2
    liters += (maf * (dt / 1000)) / (MAF_FUEL_AFR * MAF_FUEL_DENSITY_G_PER_L)
    integratedMs += dt
    integrationIntervalCount += 1
  }

  const spanMs = points.length > 1 ? points[points.length - 1].tMs - points[0].tMs : 0
  const coverage = spanMs > 0 ? Math.round((integratedMs / spanMs) * 1000) / 1000 : null
  const instantaneous = points.reduce((sum, point) => sum + (point.maf * 3600) / (MAF_FUEL_AFR * MAF_FUEL_DENSITY_G_PER_L), 0) / points.length
  const lphMean = integrationIntervalCount
    ? Math.round(((liters * 3600_000) / integratedMs) * 1000) / 1000
    : Math.round(instantaneous * 1000) / 1000
  const quality = integrationIntervalCount === 0 ? "insufficient" : coverage != null && coverage >= 0.6 ? "good" : "partial"

  return {
    status: "estimated",
    lphIdle: null,
    lphMean,
    litersTrip: integrationIntervalCount ? Math.round(liters * 1000) / 1000 : null,
    method,
    assumptions: MAF_FUEL_ASSUMPTIONS,
    quality,
    freshSampleCount: points.length,
    staleExcludedCount,
    integrationIntervalCount,
    coverage,
  }
}

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null
  const idx = Math.min(sorted.length - 1, Math.floor(p * sorted.length))
  return sorted[idx]
}

function collectSignal(frames: ObdTelemetryFrame[], signal: string, warmOnly: boolean): number[] {
  const out: number[] = []
  for (const f of frames) {
    const coolant = signalNumber(f.signals, "coolant_c")
    if (warmOnly && !isWarmEngine(coolant)) continue
    const v = signalNumber(f.signals, signal)
    if (v != null) out.push(v)
  }
  return out
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function computeDistanceCheck(frames: ObdTelemetryFrame[]): NonNullable<ObdTripAnalytics["distance"]> {
  const gpsPoints = frames
    .filter((f) => f.lat != null && f.lng != null && Number.isFinite(f.lat) && Number.isFinite(f.lng))
    .map((f) => ({ lat: f.lat as number, lng: f.lng as number }))
  let gpsPathKm: number | null = null
  if (gpsPoints.length > 1) {
    gpsPathKm = 0
    for (let i = 1; i < gpsPoints.length; i++) gpsPathKm += haversineKm(gpsPoints[i - 1], gpsPoints[i])
    gpsPathKm = Math.round(gpsPathKm * 1000) / 1000
  }
  const legacy = frames.map((f) => ({
    t_s: f.t_s,
    iso: f.iso,
    speed_kmh: signalNumber(f.signals, "speed_kmh"),
  }))
  const obdSpeedKm = legacy.some((s) => s.speed_kmh != null) ? estimateDistanceKm(legacy as import("./car-mock").ObdTripSample[]) : null
  const deltaKm =
    gpsPathKm != null && obdSpeedKm != null ? Math.round(Math.abs(gpsPathKm - obdSpeedKm) * 1000) / 1000 : null
  return {
    gpsPathKm,
    obdSpeedKm,
    deltaKm,
    note: "GPS path uses haversine between frame coordinates; OBD uses fresh speed integration (stale excluded).",
  }
}

export function computeTripAnalytics(record: CarObdJourneyRecord): ObdTripAnalytics {
  const frames = record.frames
  const now = new Date().toISOString()

  const warmIdleFrames = frames.filter((f) => {
    const rpm = signalNumber(f.signals, "rpm")
    const spd = signalNumber(f.signals, "speed_kmh")
    const coolant = signalNumber(f.signals, "coolant_c")
    return (
      isOperatingTemp(coolant) &&
      spd != null &&
      spd <= 3 &&
      rpm != null &&
      rpm > 400 &&
      rpm < 1100 &&
      (f.phase === "stationary" || f.phase === "parked_diagnostic" || f.phase === "unknown")
    )
  })

  const mean = (vals: number[]) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null)

  const stftAll = collectSignal(frames, "stft_pct", false)
  const ltftAll = collectSignal(frames, "ltft_pct", false)
  const stftSorted = [...stftAll].sort((a, b) => a - b)
  const ltftSorted = [...ltftAll].sort((a, b) => a - b)

  const voltages = collectSignal(frames, "voltage_v", false)

  let driving_s = 0
  let idle_s = 0
  let stationary_s = 0
  let parked_s = 0
  let cranking_s = 0
  let ignition_on_s = 0
  for (let i = 0; i < frames.length - 1; i++) {
    const dt = frames[i + 1].t_s - frames[i].t_s
    if (dt <= 0 || dt > 30) continue
    const spd = signalNumber(frames[i].signals, "speed_kmh") ?? 0
    const phase = frames[i].phase
    if (phase === "cranking") cranking_s += dt
    else if (phase === "ignition_on_engine_off") ignition_on_s += dt
    else if (phase === "parked_diagnostic") parked_s += dt
    else if (phase === "stationary") stationary_s += dt
    else if (spd > 5) driving_s += dt
    else idle_s += dt
  }

  const loadBuckets: Record<string, number> = { "0-25": 0, "25-50": 0, "50-75": 0, "75-100": 0 }
  for (const f of frames) {
    const load = signalNumber(f.signals, "load_pct")
    if (load == null) continue
    if (load < 25) loadBuckets["0-25"] += 1
    else if (load < 50) loadBuckets["25-50"] += 1
    else if (load < 75) loadBuckets["50-75"] += 1
    else loadBuckets["75-100"] += 1
  }

  const mafIdle = mean(collectSignal(warmIdleFrames, "maf_gs", false))
  const fuelEstimate = estimateMafFuel(frames)
  if (mafIdle != null && mafIdle > 0) {
    fuelEstimate.lphIdle = Math.round(((mafIdle * 3600) / (MAF_FUEL_AFR * MAF_FUEL_DENSITY_G_PER_L)) * 1000) / 1000
  }

  const coolantWarmup = frames
    .map((f) => ({ t_s: f.t_s, coolant_c: signalNumber(f.signals, "coolant_c") }))
    .filter((p) => p.coolant_c != null)

  const failureDiag = record.diagnostics.find((d) => d.kind === "throughput" && d.detail?.startsWith("{"))
  let sensorFailureRates: ObdTripAnalytics["sensorFailureRates"]
  if (failureDiag?.detail) {
    try {
      const raw = JSON.parse(failureDiag.detail) as Record<string, { attempts: number; failures: number }>
      sensorFailureRates = {}
      for (const [pid, row] of Object.entries(raw)) {
        sensorFailureRates[pid] = {
          attempts: row.attempts,
          failures: row.failures,
          rate: row.attempts ? Math.round((row.failures / row.attempts) * 1000) / 1000 : null,
        }
      }
    } catch {
      /* ignore */
    }
  }

  const warmStft = mean(collectSignal(warmIdleFrames, "stft_pct", false))
  const warmLtft = mean(collectSignal(warmIdleFrames, "ltft_pct", false))
  const warmVolt = mean(collectSignal(warmIdleFrames, "voltage_v", false))

  return {
    computedAt: now,
    warmIdle: warmIdleFrames.length
      ? {
          sampleCount: warmIdleFrames.length,
          rpmMean: mean(collectSignal(warmIdleFrames, "rpm", false)),
          stftMean: warmStft,
          ltftMean: warmLtft,
          voltageMean: warmVolt,
          coolantC: mean(collectSignal(warmIdleFrames, "coolant_c", false)),
        }
      : undefined,
    coolantWarmup: coolantWarmup.length ? { points: coolantWarmup } : undefined,
    voltageTrend: voltages.length
      ? {
          startV: voltages[0],
          endV: voltages[voltages.length - 1],
          minV: Math.min(...voltages),
          maxV: Math.max(...voltages),
        }
      : undefined,
    fuelTrimDistribution: {
      stft: { min: stftSorted[0] ?? null, max: stftSorted[stftSorted.length - 1] ?? null, p50: percentile(stftSorted, 0.5) },
      ltft: { min: ltftSorted[0] ?? null, max: ltftSorted[ltftSorted.length - 1] ?? null, p50: percentile(ltftSorted, 0.5) },
    },
    fuelEstimate,
    durations_s: {
      driving: Math.round(driving_s),
      idle: Math.round(idle_s),
      stationary: Math.round(stationary_s),
      parkedDiagnostic: Math.round(parked_s),
      cranking: Math.round(cranking_s),
      ignitionOn: Math.round(ignition_on_s),
    },
    pidAcquisition: record.pidAcquisition,
    distance: computeDistanceCheck(frames),
    loadDistribution: { buckets: loadBuckets },
    sensorFailureRates,
    baselineDeviation: {
      stft_pct: { current: warmStft, baseline: BASELINE_STFT, delta: warmStft != null ? Math.round((warmStft - BASELINE_STFT) * 10) / 10 : null },
      ltft_pct: { current: warmLtft, baseline: BASELINE_LTFT, delta: warmLtft != null ? Math.round((warmLtft - BASELINE_LTFT) * 10) / 10 : null },
      voltage_v: {
        current: warmVolt,
        baseline: BASELINE_VOLTAGE,
        delta: warmVolt != null ? Math.round((warmVolt - BASELINE_VOLTAGE) * 100) / 100 : null,
      },
    },
    coldVsWarm: (() => {
      let coldSampleCount = 0
      let warmingSampleCount = 0
      let warmSampleCount = 0
      let unknownSampleCount = 0
      for (const frame of frames) {
        const state = thermalState(signalNumber(frame.signals, "coolant_c"))
        if (state === "cold") coldSampleCount += 1
        else if (state === "warming") warmingSampleCount += 1
        else if (state === "warm") warmSampleCount += 1
        else unknownSampleCount += 1
      }
      return {
        coldSampleCount,
        warmSampleCount: warmSampleCount + warmingSampleCount,
        unknownSampleCount,
        note: `Cold <${WARM_COOLANT_C}°C; warming ${WARM_COOLANT_C}–${OPERATING_COOLANT_C - 1}°C (${warmingSampleCount} samples); operating warm ≥${OPERATING_COOLANT_C}°C. Missing/stale coolant is unknown.`,
      }
    })(),
    idleByGear: {
      unavailable: {
        sampleCount: 0,
        rpmMean: null,
      },
    },
  }
}

export function finalizeJourneyRecord(record: CarObdJourneyRecord): CarObdJourneyRecord {
  return { ...record, analytics: computeTripAnalytics(record) }
}

/** Historical baseline stub — extend when aggregating past trips in Supabase. */
export function vehicleBaselineNote(): string {
  return `Seed baseline from ${(seed as { source: string }).source}`
}