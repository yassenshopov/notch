import type { UpsertSleepSessionInput } from "./notch-sleep"
import { formatSleepDuration, sleepDurationMs } from "./sleep-analytics"

export type SleepLogDraft = {
  asleepDate: string
  asleepTime: string
  wakeDate: string
  wakeTime: string
  deepPct: number
  lightPct: number
  remPct: number
}

const pad2 = (n: number) => String(n).padStart(2, "0")

export function localDateKeyFromDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function localTimeFromDate(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function parseLocalDateTime(dateKey: string, time: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number)
  const [hh, mm] = time.split(":").map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0, 0, 0)
}

const DEFAULT_STAGES = { deepPct: 20, lightPct: 55, remPct: 25 } as const

/** Wake-up calendar day (sleep logged on wake date) with sensible defaults. */
export function sleepLogDraftForWakeDay(wakeDateKey: string): SleepLogDraft {
  const wake = parseLocalDateTime(wakeDateKey, "07:00")
  const asleep = new Date(wake.getTime() - 8 * 60 * 60_000)
  return {
    asleepDate: localDateKeyFromDate(asleep),
    asleepTime: localTimeFromDate(asleep),
    wakeDate: wakeDateKey,
    wakeTime: "07:00",
    ...DEFAULT_STAGES,
  }
}

export function defaultSleepLogDraft(): SleepLogDraft {
  const wake = new Date()
  wake.setSeconds(0, 0)
  if (wake.getHours() < 6) {
    wake.setHours(7, 0, 0, 0)
  }
  const asleep = new Date(wake.getTime() - 8 * 60 * 60_000)
  return sleepInputToDraft({
    sleepStart: asleep.toISOString(),
    sleepEnd: wake.toISOString(),
    ...DEFAULT_STAGES,
  })
}

export function sleepInputToDraft(input: UpsertSleepSessionInput): SleepLogDraft {
  const start = new Date(input.sleepStart)
  const end = new Date(input.sleepEnd)
  return {
    asleepDate: localDateKeyFromDate(start),
    asleepTime: localTimeFromDate(start),
    wakeDate: localDateKeyFromDate(end),
    wakeTime: localTimeFromDate(end),
    deepPct: input.deepPct,
    lightPct: input.lightPct,
    remPct: input.remPct,
  }
}

export function draftToSleepInput(draft: SleepLogDraft): UpsertSleepSessionInput {
  const sleepStart = parseLocalDateTime(draft.asleepDate, draft.asleepTime)
  const sleepEnd = parseLocalDateTime(draft.wakeDate, draft.wakeTime)
  return {
    sleepStart: sleepStart.toISOString(),
    sleepEnd: sleepEnd.toISOString(),
    deepPct: draft.deepPct,
    lightPct: draft.lightPct,
    remPct: draft.remPct,
  }
}

export function draftDurationMs(draft: SleepLogDraft): number {
  const input = draftToSleepInput(draft)
  return sleepDurationMs(input)
}

export function formatDraftDuration(draft: SleepLogDraft): string {
  return formatSleepDuration(draftDurationMs(draft))
}

export function cloneSleepLogDraft(draft: SleepLogDraft): SleepLogDraft {
  return { ...draft }
}

export function sleepLogDraftsEqual(a: SleepLogDraft, b: SleepLogDraft): boolean {
  return (
    a.asleepDate === b.asleepDate &&
    a.asleepTime === b.asleepTime &&
    a.wakeDate === b.wakeDate &&
    a.wakeTime === b.wakeTime &&
    a.deepPct === b.deepPct &&
    a.lightPct === b.lightPct &&
    a.remPct === b.remPct
  )
}

export function sleepWindowSummary(draft: SleepLogDraft): {
  bedIso: string
  wakeIso: string
} {
  const input = draftToSleepInput(draft)
  return { bedIso: input.sleepStart, wakeIso: input.sleepEnd }
}