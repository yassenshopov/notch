import type { SleepSession } from "./notch-sleep"
import {
  sleepDurationMs,
  sleepStageBreakdown,
  type SleepSessionSummary,
  type SleepTrendPoint,
} from "./sleep-analytics"

export function localDateKeyFromDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function toSummary(session: SleepSession): SleepSessionSummary {
  return {
    id: session.id,
    sleepStart: session.sleepStart,
    sleepEnd: session.sleepEnd,
    durationMs: sleepDurationMs(session),
    stages: sleepStageBreakdown(session),
  }
}

/** One session per wake-up calendar day (latest wake wins). */
export function indexSleepSessionsByWakeDay(sessions: SleepSession[]): Map<string, SleepSession> {
  const map = new Map<string, SleepSession>()
  for (const s of sessions) {
    const end = new Date(s.sleepEnd)
    if (!Number.isFinite(end.getTime())) continue
    const key = localDateKeyFromDate(end)
    const prev = map.get(key)
    if (!prev || new Date(s.sleepEnd).getTime() > new Date(prev.sleepEnd).getTime()) {
      map.set(key, s)
    }
  }
  return map
}

export type SleepMonthCell = {
  inMonth: boolean
  date: string | null
  day: number | null
  isToday: boolean
  summary: SleepSessionSummary | null
}

export type SleepMonth = {
  monthLabel: string
  cells: SleepMonthCell[]
}

export function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1, 12, 0, 0, 0)
}

export function buildSleepMonth(sessions: SleepSession[], viewMonth: Date): SleepMonth {
  const byDay = indexSleepSessionsByWakeDay(sessions)
  const year = viewMonth.getFullYear()
  const month = viewMonth.getMonth()
  const monthLabel = viewMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })
  const todayKey = localDateKeyFromDate(new Date())

  const first = new Date(year, month, 1, 12)
  const last = new Date(year, month + 1, 0, 12)
  const startPad = (first.getDay() + 6) % 7
  const cells: SleepMonthCell[] = []

  const pushCell = (d: Date, inMonth: boolean) => {
    const key = localDateKeyFromDate(d)
    const session = byDay.get(key)
    cells.push({
      inMonth,
      date: key,
      day: d.getDate(),
      isToday: key === todayKey,
      summary: session ? toSummary(session) : null,
    })
  }

  for (let i = 0; i < startPad; i++) {
    pushCell(new Date(year, month, i - startPad + 1, 12), false)
  }
  for (let day = 1; day <= last.getDate(); day++) {
    pushCell(new Date(year, month, day, 12), true)
  }
  let trailing = 1
  while (cells.length < 42) {
    pushCell(new Date(year, month + 1, trailing, 12), false)
    trailing += 1
  }

  return { monthLabel, cells }
}

export function dateInMonth(dateKey: string, viewMonth: Date) {
  const [y, m] = dateKey.split("-").map(Number)
  return y === viewMonth.getFullYear() && m === viewMonth.getMonth() + 1
}

export function defaultSelectedForMonth(
  viewMonth: Date,
  previous: string | null,
): string | null {
  if (previous && dateInMonth(previous, viewMonth)) return previous
  const todayKey = localDateKeyFromDate(new Date())
  if (dateInMonth(todayKey, viewMonth)) return todayKey
  return null
}

export type SleepTrendSlot = {
  wakeDateKey: string
  point: SleepTrendPoint | null
}

export function dateFromWakeDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number)
  return new Date(y, m - 1, d, 12, 0, 0, 0)
}

/** Fixed calendar window (oldest → newest) with null slots for wake days without a log. */
export function buildSleepTrendWindow(
  sessions: SleepSession[],
  options?: { days?: number; endDate?: Date },
): SleepTrendSlot[] {
  const days = options?.days ?? 14
  const endRef = options?.endDate ?? new Date()
  const endLocal = new Date(
    endRef.getFullYear(),
    endRef.getMonth(),
    endRef.getDate(),
    12,
    0,
    0,
    0,
  )
  const byDay = indexSleepSessionsByWakeDay(sessions)
  const slots: SleepTrendSlot[] = []

  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(endLocal)
    d.setDate(d.getDate() - offset)
    const key = localDateKeyFromDate(d)
    const s = byDay.get(key)
    slots.push({
      wakeDateKey: key,
      point: s
        ? {
            sessionId: s.id,
            sleepStart: s.sleepStart,
            time: s.sleepEnd,
            durationHours: sleepDurationMs(s) / 3_600_000,
            stages: sleepStageBreakdown(s),
          }
        : null,
    })
  }
  return slots
}

export function sleepSessionWakeDateKey(session: SleepSession): string | null {
  const end = new Date(session.sleepEnd)
  if (!Number.isFinite(end.getTime())) return null
  return localDateKeyFromDate(end)
}

export function filterSleepSessionsByWakeDateRange(
  sessions: readonly SleepSession[],
  startKey: string,
  endKey: string,
): SleepSession[] {
  return sessions
    .filter((s) => {
      const key = sleepSessionWakeDateKey(s)
      if (!key) return false
      return key >= startKey && key <= endKey
    })
    .sort((a, b) => new Date(a.sleepEnd).getTime() - new Date(b.sleepEnd).getTime())
}

export type SleepSessionsExport = {
  exportedAt: string
  range: { start: string; end: string }
  sessionCount: number
  sessions: SleepSession[]
}

export function buildSleepSessionsExport(
  sessions: readonly SleepSession[],
  startKey: string,
  endKey: string,
): SleepSessionsExport {
  const inRange = filterSleepSessionsByWakeDateRange(sessions, startKey, endKey)
  return {
    exportedAt: new Date().toISOString(),
    range: { start: startKey, end: endKey },
    sessionCount: inRange.length,
    sessions: inRange,
  }
}