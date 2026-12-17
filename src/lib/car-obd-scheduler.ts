import type { ObdPollTier } from "./car-obd-schema"

/** Wall-clock telemetry rows. Independent of how many PIDs were just requested. */
export const SNAPSHOT_INTERVAL_MS = 650

export const FAILURES_BEFORE_BACKOFF = 3
export const BACKOFF_CAP_MS = 30_000

/**
 * Acquire these before other supported PIDs when overdue equally.
 * Fuel system and upstream wideband are elevated for fueling diagnostics.
 */
export const PRIORITY_PIDS = ["010C", "010D", "0105", "0142", "0106", "0107", "0110", "0103", "0134", "0114"] as const

const INTERVAL_MS: Record<string, number> = {
  "010C": 200,
  "010D": 200,
  "0105": 1000,
  "0142": 1000,
  "0106": 400,
  "0107": 1000,
  "0110": 400,
  "0103": 1000,
  "0114": 2500,
  "0134": 2500,
  "010F": 2000,
}

/** Hard ceiling — force a poll if the last success is older than this. */
const MAX_INTERVAL_MS: Record<string, number> = {
  "0103": 4000,
  "0114": 6000,
  "0134": 6000,
  "0104": 8000,
  "010B": 8000,
  "010E": 8000,
  "010F": 8000,
  "0111": 8000,
  "0149": 8000,
}

export type PidScheduleState = {
  nextDueAt: number
  consecutiveFailures: number
  lastSuccessAt: number | null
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

export function maxIntervalMs(pid: string, tier: ObdPollTier = "slow"): number {
  const key = normalizePid(pid)
  const override = MAX_INTERVAL_MS[key]
  if (override != null) return override
  if (tier === "fast") return 4000
  if (tier === "medium") return 10000
  return 18000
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

function overdueScore(entry: { pid: string; tier: ObdPollTier }, state: PidScheduleState, now: number): number {
  const interval = baseIntervalMs(entry.pid, entry.tier)
  const dueAt = state.nextDueAt ?? 0
  if (now < dueAt) return 0
  return (now - dueAt) / interval
}

function starvationScore(
  entry: { pid: string; tier: ObdPollTier },
  state: PidScheduleState,
  now: number,
): number {
  const ceiling = maxIntervalMs(entry.pid, entry.tier)
  const last = state.lastSuccessAt
  if (last == null) return Number.POSITIVE_INFINITY
  const age = now - last
  if (age <= ceiling) return 0
  return age / ceiling
}

export function selectNextPid<T extends { pid: string; tier: ObdPollTier }>(
  entries: T[],
  state: Record<string, PidScheduleState>,
  now: number,
): T | null {
  if (!entries.length) return null

  const ranked = entries
    .map((entry) => {
      const key = normalizePid(entry.pid)
      const row = state[key] ?? { nextDueAt: 0, consecutiveFailures: 0, lastSuccessAt: null }
      return {
        entry,
        row,
        starve: starvationScore(entry, row, now),
        overdue: overdueScore(entry, row, now),
      }
    })
    .filter((item) => item.overdue > 0 || item.starve > 0 || now >= (item.row.nextDueAt ?? 0))

  if (!ranked.length) return null

  ranked.sort((a, b) => {
    if (a.starve !== b.starve && (a.starve > 0 || b.starve > 0)) return b.starve - a.starve
    if (a.overdue !== b.overdue) return b.overdue - a.overdue
    const pr = priorityRank(a.entry.pid) - priorityRank(b.entry.pid)
    if (pr !== 0) return pr
    return (a.row.nextDueAt ?? 0) - (b.row.nextDueAt ?? 0)
  })

  return ranked[0]?.entry ?? null
}