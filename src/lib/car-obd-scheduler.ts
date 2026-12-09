import type { ObdPollTier } from "./car-obd-schema"

/** Wall-clock telemetry rows. Independent of how many PIDs were just requested. */
export const SNAPSHOT_INTERVAL_MS = 650

export const FAILURES_BEFORE_BACKOFF = 3
export const BACKOFF_CAP_MS = 30_000

/**
 * Acquire these before any other supported PID.
 * Order is the tie-break when several are due: RPM, speed, coolant, voltage, STFT, LTFT, MAF, fuel system.
 */
export const PRIORITY_PIDS = ["010C", "010D", "0105", "0142", "0106", "0107", "0110", "0103"] as const

const INTERVAL_MS: Record<string, number> = {
  "010C": 200,
  "010D": 200,
  "0105": 1000,
  "0142": 1000,
  "0106": 400,
  "0107": 1000,
  "0110": 400,
  "0103": 1000,
  "010F": 2000,
}

export type PidScheduleState = {
  nextDueAt: number
  consecutiveFailures: number
}

export function normalizePid(pid: string): string {
  const compact = pid.replace(/\s+/g, "").toUpperCase()
  if (compact.length === 2) return `01${compact}`
  return compact
}

export function priorityRank(pid: string): number {
  const key = normalizePid(pid)
  const index = PRIORITY_PIDS.indexOf(key as (typeof PRIORITY_PIDS)[number])
  return index === -1 ? 1000 : index
}

export function baseIntervalMs(pid: string, tier: ObdPollTier = "slow"): number {
  const override = INTERVAL_MS[normalizePid(pid)]
  if (override != null) return override
  if (tier === "fast") return 800
  if (tier === "medium") return 2000
  return 5000
}

/** A repeated measurement inside this window is still fresh. Age, not an unchanged number, makes it stale. */
export function freshnessMs(intervalMs: number): number {
  return Math.max(1500, Math.round(intervalMs * 2.5))
}

export function backoffIntervalMs(baseMs: number, consecutiveFailures: number): number {
  if (consecutiveFailures < FAILURES_BEFORE_BACKOFF) return baseMs
  const exponent = consecutiveFailures - (FAILURES_BEFORE_BACKOFF - 1)
  const mult = Math.min(32, 2 ** exponent)
  return Math.min(BACKOFF_CAP_MS, baseMs * mult)
}

export function commandTimeoutMs(pid: string): number {
  const rank = priorityRank(pid)
  if (rank === 0 || rank === 1) return 250
  return 450
}

export function selectNextPid<T extends { pid: string; tier: ObdPollTier }>(
  entries: T[],
  state: Record<string, PidScheduleState>,
  now: number,
): T | null {
  const due = entries.filter((entry) => now >= (state[normalizePid(entry.pid)]?.nextDueAt ?? 0))
  if (!due.length) return null
  const priorityDue = due.filter((entry) => priorityRank(entry.pid) < 1000)
  const pool = priorityDue.length ? priorityDue : due
  pool.sort((a, b) => {
    const rank = priorityRank(a.pid) - priorityRank(b.pid)
    if (rank !== 0) return rank
    const aDue = state[normalizePid(a.pid)]?.nextDueAt ?? 0
    const bDue = state[normalizePid(b.pid)]?.nextDueAt ?? 0
    return aDue - bDue
  })
  return pool[0] ?? null
}
