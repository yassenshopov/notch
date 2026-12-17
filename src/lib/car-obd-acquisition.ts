import type { ObdCapabilityEntry, ObdPollTier, ObdTelemetryFrame } from "./car-obd-schema"
import { baseIntervalMs, freshnessMs, maxIntervalMs, normalizePid } from "./car-obd-scheduler"

export type PidAcquisitionRow = {
  pid: string
  label?: string
  tier: ObdPollTier
  successCount: number
  targetIntervalMs: number
  maxIntervalMs: number
  freshnessMs: number
  /** Distinct successful sample timestamps. */
  distinctSamples: number
  meanIntervalMs: number | null
  maxAgeMs: number | null
  /** Share of telemetry rows where this signal was fresh (not stale). */
  freshnessCoverage: number | null
}

export type PidScheduleSample = {
  pid: string
  tier: ObdPollTier
  successAt: number
}

export function computePidAcquisitionStats(
  supported: ObdCapabilityEntry[],
  successes: PidScheduleSample[],
  frames: ObdTelemetryFrame[],
  tripEndMs: number,
): Record<string, PidAcquisitionRow> {
  const byPid = new Map<string, number[]>()
  for (const row of successes) {
    const key = normalizePid(row.pid)
    const list = byPid.get(key) ?? []
    list.push(row.successAt)
    byPid.set(key, list)
  }

  const signalForPid = (pid: string) => {
    const hex = normalizePid(pid).slice(2)
    if (hex === "03") return ["fuelSystemBank1", "fuelSystemBank2"]
    if (hex === "06") return ["stft_pct"]
    if (hex === "07") return ["ltft_pct"]
    if (hex === "0C") return ["rpm"]
    if (hex === "0D") return ["speed_kmh"]
    if (hex === "10") return ["maf_gs"]
    if (hex === "34") return ["wb_34_meas_equiv_ratio", "wb_34_lambda"]
    if (hex === "44") return ["cmd_equiv_ratio"]
    return [`pid_${hex}_raw`]
  }

  const out: Record<string, PidAcquisitionRow> = {}
  for (const entry of supported) {
    const key = normalizePid(entry.pid)
    const times = (byPid.get(key) ?? []).sort((a, b) => a - b)
    let meanIntervalMs: number | null = null
    if (times.length > 1) {
      let sum = 0
      for (let i = 1; i < times.length; i++) sum += times[i] - times[i - 1]
      meanIntervalMs = Math.round((sum / (times.length - 1)) * 10) / 10
    }
    const maxAgeMs =
      times.length && tripEndMs > 0 ? Math.max(0, tripEndMs - times[times.length - 1]) : times.length ? 0 : null

    const targetIntervalMs = baseIntervalMs(entry.pid, entry.tier)
    const freshFor = freshnessMs(targetIntervalMs)
    const signals = signalForPid(entry.pid)
    let freshFrames = 0
    let seenFrames = 0
    for (const frame of frames) {
      for (const sig of signals) {
        const row = frame.signals[sig]
        if (!row) continue
        seenFrames += 1
        if (row.quality === "valid") freshFrames += 1
        break
      }
    }

    out[key] = {
      pid: key,
      label: entry.label,
      tier: entry.tier,
      successCount: times.length,
      targetIntervalMs,
      maxIntervalMs: maxIntervalMs(entry.pid, entry.tier),
      freshnessMs: freshFor,
      distinctSamples: new Set(times).size,
      meanIntervalMs,
      maxAgeMs,
      freshnessCoverage: seenFrames ? Math.round((freshFrames / seenFrames) * 1000) / 1000 : null,
    }
  }
  return out
}