import { dateFromWakeDateKey, type SleepTrendSlot } from "./sleep-calendar"

/** Minutes relative to wake-day local midnight (sleep start is usually negative). */
export function wakeRelativeMinutes(iso: string, wakeDateKey: string): number {
  const t = new Date(iso)
  const wake = dateFromWakeDateKey(wakeDateKey)
  wake.setHours(0, 0, 0, 0)
  return (t.getTime() - wake.getTime()) / 60_000
}

export function dateFromWakeRelativeMinutes(wakeDateKey: string, minutes: number): Date {
  const d = dateFromWakeDateKey(wakeDateKey)
  d.setHours(0, 0, 0, 0)
  d.setMinutes(d.getMinutes() + minutes)
  return d
}

export type SleepClockAxis = {
  yMin: number
  yMax: number
  /** Tick positions in wake-relative minutes (evenly spaced). */
  ticks: number[]
}

const PAD_MIN = 40
const MIN_SPAN_MIN = 3 * 60
const EMPTY_AXIS_MIN = 22 * 60 - 24 * 60 // 10 PM previous evening
const EMPTY_AXIS_MAX = 8 * 60 // 8 AM

function buildTicks(yMin: number, yMax: number): SleepClockAxis {
  const span = yMax - yMin
  const step =
    span <= 4 * 60 ? 60 : span <= 7 * 60 ? 90 : span <= 10 * 60 ? 2 * 60 : 3 * 60
  const ticks: number[] = []
  let t = Math.ceil(yMin / step) * step
  while (t <= yMax) {
    ticks.push(t)
    t += step
  }
  if (ticks.length < 2) {
    ticks.push(yMin, yMax)
  }
  return { yMin, yMax, ticks }
}

/** Y-axis hugs logged bed/wake times with modest padding (not a full 6 PM–noon band). */
export function buildSleepClockAxis(slots: SleepTrendSlot[]): SleepClockAxis {
  let dataMin = Infinity
  let dataMax = -Infinity

  for (const slot of slots) {
    if (!slot.point) continue
    const p = slot.point
    const startM = wakeRelativeMinutes(p.sleepStart, slot.wakeDateKey)
    const endM = wakeRelativeMinutes(p.time, slot.wakeDateKey)
    dataMin = Math.min(dataMin, startM)
    dataMax = Math.max(dataMax, endM)
  }

  if (!Number.isFinite(dataMin) || !Number.isFinite(dataMax)) {
    return buildTicks(EMPTY_AXIS_MIN, EMPTY_AXIS_MAX)
  }

  let yMin = dataMin - PAD_MIN
  let yMax = dataMax + PAD_MIN

  yMin = Math.floor(yMin / 60) * 60
  yMax = Math.ceil(yMax / 60) * 60

  if (yMax - yMin < MIN_SPAN_MIN) {
    const mid = (yMin + yMax) / 2
    yMin = Math.floor((mid - MIN_SPAN_MIN / 2) / 60) * 60
    yMax = yMin + MIN_SPAN_MIN
  }

  return buildTicks(yMin, yMax)
}

/** 0 = top of plot (earliest time), 1 = bottom (latest) — night flows downward. */
export function minuteToVerticalFraction(minute: number, axis: SleepClockAxis): number {
  const { yMin, yMax } = axis
  if (yMax <= yMin) return 0.5
  return (minute - yMin) / (yMax - yMin)
}