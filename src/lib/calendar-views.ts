import type { CalendarEvent } from "./calendar"
import { eventLocalDayKey, eventsOnDay } from "./calendar"
import { startOfMonth } from "./calendar-month"

export type CalendarViewMode = "month" | "week" | "day" | "year"

export const YEAR_TABLE_DAY_COLUMNS = 31

export function startOfYear(date: Date) {
  const d = new Date(date.getFullYear(), 0, 1, 12, 0, 0, 0)
  return d
}

export function daysInMonth(year: number, monthIndex: number) {
  return new Date(year, monthIndex + 1, 0).getDate()
}

export function startOfWeek(date: Date) {
  const d = new Date(date)
  d.setHours(12, 0, 0, 0)
  const day = d.getDay()
  const diff = (day + 6) % 7
  d.setDate(d.getDate() - diff)
  return d
}

export function addDays(date: Date, days: number) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

export function dateKeyFromDate(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function weekDays(anchor: Date) {
  const start = startOfWeek(anchor)
  const out = []
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i)
    out.push({
      date: dateKeyFromDate(d),
      label: d.toLocaleDateString(undefined, { weekday: "short" }),
      dom: d.getDate(),
      isToday: dateKeyFromDate(new Date()) === dateKeyFromDate(d),
    })
  }
  return out
}

export function eventsForDay(events: CalendarEvent[], dayKey: string) {
  return eventsOnDay(events, dayKey).sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
  )
}

export function timedEventsForDay(events: CalendarEvent[], dayKey: string) {
  return eventsForDay(events, dayKey).filter((e) => !e.allDay)
}

export function allDayEventsForDay(events: CalendarEvent[], dayKey: string) {
  return eventsForDay(events, dayKey).filter((e) => e.allDay)
}

export const GRID_START_HOUR = 0
export const GRID_END_HOUR = 23
export const CALENDAR_HOUR_HEIGHT_PX = 48
export const CALENDAR_SNAP_MINUTES = 15
export const CALENDAR_DEFAULT_DURATION_MIN = 60

export function gridHours() {
  const out: number[] = []
  for (let h = GRID_START_HOUR; h <= GRID_END_HOUR; h++) out.push(h)
  return out
}

export function gridHourCount() {
  return GRID_END_HOUR - GRID_START_HOUR + 1
}

/** Default fixed height for scrollable day view (hour slots × px). */
export function defaultGridHeightPx() {
  return gridHourCount() * CALENDAR_HOUR_HEIGHT_PX
}

function pxPerMinuteForGrid(gridHeightPx: number) {
  return gridHeightPx / (gridHourCount() * 60)
}

/** Y offset (px) for the current-time indicator in the time grid, or null if outside visible hours. */
export function nowLineTopPx(now: Date, gridHeightPx = defaultGridHeightPx()) {
  const gridStartMin = GRID_START_HOUR * 60
  const gridEndMin = (GRID_END_HOUR + 1) * 60
  const min = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
  if (min < gridStartMin || min > gridEndMin) return null
  return (min - gridStartMin) * pxPerMinuteForGrid(gridHeightPx)
}

export function minutesFromMidnight(iso: string) {
  const d = new Date(iso)
  return d.getHours() * 60 + d.getMinutes()
}

/** Timed portion of an event visible on `dayKey` (minutes from local midnight). */
export function timedSegmentOnDay(
  event: CalendarEvent,
  dayKey: string,
): { startMin: number; endMin: number } | null {
  if (event.allDay) return null

  const startMs = new Date(event.start).getTime()
  const endMs = new Date(event.end).getTime()
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null
  }

  const dayStartMs = new Date(`${dayKey}T00:00:00`).getTime()
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000
  if (endMs <= dayStartMs || startMs >= dayEndMs) return null

  const startDay = eventLocalDayKey(event)
  const endDay = eventLocalDayKey({ start: event.end, allDay: false })

  const startMin = startDay === dayKey ? minutesFromMidnight(event.start) : 0
  const endMin = endDay === dayKey ? minutesFromMidnight(event.end) : 24 * 60

  if (endMin <= startMin) return null
  return { startMin, endMin }
}

export function snapGridMinutes(minutes: number, step = CALENDAR_SNAP_MINUTES) {
  return Math.round(minutes / step) * step
}

export function clampGridMinutes(minutes: number) {
  const minBound = GRID_START_HOUR * 60
  const maxBound = (GRID_END_HOUR + 1) * 60
  return Math.min(maxBound, Math.max(minBound, snapGridMinutes(minutes)))
}

/** Minutes from grid top (px) in the visible time grid. */
export function minutesFromGridOffsetY(offsetY: number, gridHeightPx = defaultGridHeightPx()) {
  const gridStartMin = GRID_START_HOUR * 60
  const spanMin = gridHourCount() * 60
  const ratio = gridHeightPx > 0 ? Math.max(0, Math.min(1, offsetY / gridHeightPx)) : 0
  return clampGridMinutes(gridStartMin + ratio * spanMin)
}

export function addDaysToDateKey(dayKey: string, days: number) {
  const d = new Date(`${dayKey}T12:00:00`)
  d.setDate(d.getDate() + days)
  return dateKeyFromDate(d)
}

export function localDateTimeFromDayAndMinutes(dayKey: string, minutes: number) {
  if (minutes >= 24 * 60) {
    const days = Math.floor(minutes / (24 * 60))
    const rest = minutes % (24 * 60)
    return localDateTimeFromDayAndMinutes(addDaysToDateKey(dayKey, days), rest)
  }
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${dayKey}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`
}

/** Map grid selection on one day to wall-clock start/end (handles overnight end). */
export function normalizedEventRangeFromDay(
  dayKey: string,
  startMin: number,
  endMin: number,
): { start: string; end: string } {
  let endDay = dayKey
  let endM = endMin

  const rolledPastMidnight = endM >= 24 * 60
  if (rolledPastMidnight) {
    const days = Math.floor(endM / (24 * 60))
    endM %= 24 * 60
    endDay = addDaysToDateKey(dayKey, days)
  } else if (endM <= startMin) {
    endDay = addDaysToDateKey(dayKey, 1)
  }

  const start = localDateTimeFromDayAndMinutes(dayKey, startMin)
  let end = localDateTimeFromDayAndMinutes(endDay, endM)
  if (new Date(end).getTime() <= new Date(start).getTime()) {
    end = localDateTimeFromDayAndMinutes(addDaysToDateKey(endDay, 1), endM)
  }
  return { start, end }
}

export function timeSelectionStyle(
  startMin: number,
  endMin: number,
  gridHeightPx = defaultGridHeightPx(),
) {
  const gridStartMin = GRID_START_HOUR * 60
  const pxPerMin = pxPerMinuteForGrid(gridHeightPx)
  const topMin = Math.min(startMin, endMin)
  const bottomMin = Math.max(startMin, endMin)
  const heightMin = Math.max(CALENDAR_SNAP_MINUTES, bottomMin - topMin)
  return {
    top: (topMin - gridStartMin) * pxPerMin,
    height: heightMin * pxPerMin,
  }
}

export type TimedBlock = {
  event: CalendarEvent
  topPx: number
  heightPx: number
  startMin: number
  endMin: number
}

export type TimedBlockLayout = TimedBlock & {
  column: number
  columnCount: number
}

function blockRange(block: TimedBlock) {
  return { start: block.topPx, end: block.topPx + block.heightPx }
}

function blocksOverlap(a: TimedBlock, b: TimedBlock) {
  const ra = blockRange(a)
  const rb = blockRange(b)
  return ra.start < rb.end - 0.5 && rb.start < ra.end - 0.5
}

export function layoutTimedBlocks(
  events: CalendarEvent[],
  dayKey: string,
  gridHeightPx = defaultGridHeightPx(),
): TimedBlock[] {
  const gridStartMin = GRID_START_HOUR * 60
  const gridEndMin = (GRID_END_HOUR + 1) * 60
  const pxPerMin = pxPerMinuteForGrid(gridHeightPx)

  return timedEventsForDay(events, dayKey)
    .map((event) => {
      const segment = timedSegmentOnDay(event, dayKey)
      if (!segment) return null
      const endMin = Math.max(segment.startMin + 15, segment.endMin)
      const clampStart = Math.max(segment.startMin, gridStartMin)
      const clampEnd = Math.min(endMin, gridEndMin)
      if (clampEnd <= gridStartMin || clampStart >= gridEndMin) return null
      const topPx = (clampStart - gridStartMin) * pxPerMin
      const heightPx = Math.max(18, (clampEnd - clampStart) * pxPerMin)
      return { event, topPx, heightPx, startMin: clampStart, endMin: clampEnd }
    })
    .filter((b): b is TimedBlock => b !== null)
}

/** Side-by-side columns for overlapping events (week/day time grid). */
export function layoutTimedBlocksColumns(
  events: CalendarEvent[],
  dayKey: string,
  gridHeightPx = defaultGridHeightPx(),
): TimedBlockLayout[] {
  const blocks = layoutTimedBlocks(events, dayKey, gridHeightPx).sort(
    (a, b) => a.topPx - b.topPx || b.heightPx - a.heightPx,
  )

  const columns: TimedBlock[][] = []
  for (const block of blocks) {
    let placed = false
    for (let c = 0; c < columns.length; c++) {
      const col = columns[c]
      const last = col[col.length - 1]
      if (last.topPx + last.heightPx <= block.topPx + 0.5) {
        col.push(block)
        placed = true
        break
      }
    }
    if (!placed) columns.push([block])
  }

  const columnIndex = new Map<TimedBlock, number>()
  columns.forEach((col, i) => {
    for (const b of col) columnIndex.set(b, i)
  })

  return blocks.map((block) => {
    const overlapping = blocks.filter((b) => blocksOverlap(b, block))
    const columnCount = Math.max(1, ...overlapping.map((b) => (columnIndex.get(b) ?? 0) + 1))
    return {
      ...block,
      column: columnIndex.get(block) ?? 0,
      columnCount,
    }
  })
}

export function timedBlockStyle(layout: TimedBlockLayout) {
  const gap = 2
  const widthPct = 100 / layout.columnCount
  const leftPct = layout.column * widthPct
  return {
    top: layout.topPx,
    height: layout.heightPx,
    left: `calc(${leftPct}% + ${gap / 2}px)`,
    width: `calc(${widthPct}% - ${gap}px)`,
  }
}

export type CalendarYearDayCell = {
  date: string | null
  dom: number
  inMonth: boolean
  isToday: boolean
  eventCount: number
}

export type CalendarYearMonthRow = {
  monthIndex: number
  label: string
  days: CalendarYearDayCell[]
}

export function buildCalendarYearTable(events: CalendarEvent[], anchor: Date) {
  const year = anchor.getFullYear()
  const todayKey = dateKeyFromDate(new Date())
  const months: CalendarYearMonthRow[] = []

  for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
    const dim = daysInMonth(year, monthIndex)
    const label = new Date(year, monthIndex, 1).toLocaleDateString(undefined, { month: "short" })
    const days: CalendarYearDayCell[] = []
    for (let dom = 1; dom <= YEAR_TABLE_DAY_COLUMNS; dom++) {
      if (dom > dim) {
        days.push({ date: null, dom, inMonth: false, isToday: false, eventCount: 0 })
        continue
      }
      const date = dateKeyFromDate(new Date(year, monthIndex, dom, 12, 0, 0, 0))
      const eventCount = eventsForDay(events, date).length
      days.push({
        date,
        dom,
        inMonth: true,
        isToday: date === todayKey,
        eventCount,
      })
    }
    months.push({ monthIndex, label, days })
  }

  return { year, months }
}

export function shiftAnchor(mode: CalendarViewMode, anchor: Date, delta: number) {
  if (mode === "year") {
    return startOfYear(new Date(anchor.getFullYear() + delta, 0, 1))
  }
  if (mode === "month") {
    return startOfMonth(new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1))
  }
  if (mode === "week") {
    return addDays(anchor, delta * 7)
  }
  return addDays(anchor, delta)
}

export function anchorLabel(mode: CalendarViewMode, anchor: Date) {
  if (mode === "year") {
    return String(anchor.getFullYear())
  }
  if (mode === "month") {
    return anchor.toLocaleDateString(undefined, { month: "long", year: "numeric" })
  }
  if (mode === "week") {
    const days = weekDays(anchor)
    const a = new Date(days[0].date + "T12:00:00")
    const b = new Date(days[6].date + "T12:00:00")
    const sameYear = a.getFullYear() === b.getFullYear()
    const left = a.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      ...(sameYear ? {} : { year: "numeric" }),
    })
    const right = b.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    })
    return `${left} – ${right}`
  }
  return anchor.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}
