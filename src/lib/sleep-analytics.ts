import type { SleepSession } from "./notch-sleep"

export type SleepStageBreakdown = {
  deep: number
  light: number
  rem: number
  awake: number
}

export type SleepSessionSummary = {
  id: string
  sleepStart: string
  sleepEnd: string
  durationMs: number
  stages: SleepStageBreakdown
}

export type SleepTrendPoint = {
  sessionId: string
  sleepStart: string
  /** ISO timestamp — wake time, for chart x-axis */
  time: string
  durationHours: number
  stages: SleepStageBreakdown
}

export type SleepAnalytics = {
  sessionCount: number
  lastNight: SleepSessionSummary | null
  avgDurationMs: number | null
  avgStages: SleepStageBreakdown | null
  /** Newest last, capped */
  trend: SleepTrendPoint[]
}

export function sleepDurationMs(session: Pick<SleepSession, "sleepStart" | "sleepEnd">): number {
  const ms = new Date(session.sleepEnd).getTime() - new Date(session.sleepStart).getTime()
  return Number.isFinite(ms) && ms > 0 ? ms : 0
}

export function sleepStageBreakdown(
  session: Pick<SleepSession, "deepPct" | "lightPct" | "remPct">,
): SleepStageBreakdown {
  const deep = Math.max(0, session.deepPct)
  const light = Math.max(0, session.lightPct)
  const rem = Math.max(0, session.remPct)
  const awake = Math.max(0, 100 - deep - light - rem)
  return { deep, light, rem, awake }
}

export function formatSleepDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—"
  const totalMin = Math.round(ms / 60_000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h <= 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

/** Hero line e.g. `8 hr 29 min` (reference-style). */
export function formatSleepDurationWords(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—"
  const totalMin = Math.round(ms / 60_000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h <= 0) return `${m} min`
  if (m === 0) return `${h} hr`
  return `${h} hr ${m} min`
}

export function asleepDurationMs(totalMs: number, stages: SleepStageBreakdown): number {
  if (totalMs <= 0) return 0
  const sleepPct = stages.deep + stages.light + stages.rem
  return Math.round((totalMs * sleepPct) / 100)
}

export function stageDurationsMs(
  totalMs: number,
  stages: SleepStageBreakdown,
): SleepStageBreakdown {
  if (totalMs <= 0) {
    return { awake: 0, rem: 0, light: 0, deep: 0 }
  }
  return {
    awake: Math.round((totalMs * stages.awake) / 100),
    rem: Math.round((totalMs * stages.rem) / 100),
    light: Math.round((totalMs * stages.light) / 100),
    deep: Math.round((totalMs * stages.deep) / 100),
  }
}

export function formatSleepDurationHours(ms: number, digits = 1): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—"
  return `${(ms / 3_600_000).toFixed(digits)}h`
}

function averageStages(sessions: SleepSession[]): SleepStageBreakdown | null {
  if (sessions.length === 0) return null
  let deep = 0
  let light = 0
  let rem = 0
  let awake = 0
  for (const s of sessions) {
    const st = sleepStageBreakdown(s)
    deep += st.deep
    light += st.light
    rem += st.rem
    awake += st.awake
  }
  const n = sessions.length
  return {
    deep: Math.round((deep / n) * 10) / 10,
    light: Math.round((light / n) * 10) / 10,
    rem: Math.round((rem / n) * 10) / 10,
    awake: Math.round((awake / n) * 10) / 10,
  }
}

export function buildSleepAnalytics(
  sessions: SleepSession[],
  options?: { trendDays?: number },
): SleepAnalytics {
  const trendDays = options?.trendDays ?? 14
  const sorted = [...sessions].sort(
    (a, b) => new Date(b.sleepEnd).getTime() - new Date(a.sleepEnd).getTime(),
  )
  const last = sorted[0]
  const lastNight = last
    ? {
        id: last.id,
        sleepStart: last.sleepStart,
        sleepEnd: last.sleepEnd,
        durationMs: sleepDurationMs(last),
        stages: sleepStageBreakdown(last),
      }
    : null

  const trendSlice = sorted.slice(0, trendDays).reverse()
  const trend: SleepTrendPoint[] = trendSlice.map((s) => ({
    sessionId: s.id,
    sleepStart: s.sleepStart,
    time: s.sleepEnd,
    durationHours: sleepDurationMs(s) / 3_600_000,
    stages: sleepStageBreakdown(s),
  }))

  const durations = sorted.map(sleepDurationMs).filter((d) => d > 0)
  const avgDurationMs =
    durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : null

  return {
    sessionCount: sorted.length,
    lastNight,
    avgDurationMs,
    avgStages: averageStages(sorted.slice(0, trendDays)),
    trend,
  }
}

export { DEFAULT_SLEEP_STAGE_COLORS as SLEEP_STAGE_COLORS } from "./sleep-stage-colors"