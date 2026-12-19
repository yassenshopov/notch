import type { CalendarEvent } from "./calendar"
import { eventLocalDayKey } from "./calendar"
import {
  CALENDAR_DEFAULT_DURATION_MIN,
  CALENDAR_SNAP_MINUTES,
  clampGridMinutes,
  dateKeyFromDate,
  localDateTimeFromDayAndMinutes,
  minutesFromMidnight,
  normalizedEventRangeFromDay,
  snapGridMinutes,
  timedSegmentOnDay,
} from "./calendar-views"

export type CalendarEventSchedulePatch = {
  start: string
  end: string
  allDay: boolean
}

export function eventTimedDurationMinutes(event: CalendarEvent) {
  if (event.allDay) return CALENDAR_DEFAULT_DURATION_MIN
  const start = minutesFromMidnight(event.start)
  const end = minutesFromMidnight(event.end)
  return Math.max(CALENDAR_SNAP_MINUTES, end - start)
}

export function allDaySpanDays(event: CalendarEvent) {
  if (!event.allDay) return 1
  const startKey = event.start.slice(0, 10)
  const endKey = event.end.slice(0, 10)
  const start = new Date(`${startKey}T12:00:00`)
  const endExclusive = new Date(`${endKey}T12:00:00`)
  const days = Math.round((endExclusive.getTime() - start.getTime()) / 86_400_000)
  return Math.max(1, days)
}

export function exclusiveEndDateKeyFromDaySpan(startDayKey: string, spanDays: number) {
  const end = new Date(`${startDayKey}T12:00:00`)
  end.setDate(end.getDate() + spanDays)
  return dateKeyFromDate(end)
}

export function allDayScheduleForSpan(startDayKey: string, spanDays: number): CalendarEventSchedulePatch {
  const endKey = exclusiveEndDateKeyFromDaySpan(startDayKey, spanDays)
  return {
    allDay: true,
    start: `${startDayKey}T12:00:00`,
    end: `${endKey}T12:00:00`,
  }
}

export function timedSchedule(
  dayKey: string,
  startMin: number,
  endMin: number,
): CalendarEventSchedulePatch {
  const start = clampGridMinutes(startMin)
  let end = clampGridMinutes(endMin)
  if (end - start < CALENDAR_SNAP_MINUTES) {
    end = clampGridMinutes(start + CALENDAR_SNAP_MINUTES)
  }
  return {
    allDay: false,
    start: localDateTimeFromDayAndMinutes(dayKey, start),
    end: localDateTimeFromDayAndMinutes(dayKey, end),
  }
}

export function applySchedulePatch(
  event: CalendarEvent,
  patch: CalendarEventSchedulePatch,
): CalendarEvent {
  return { ...event, ...patch }
}

export function moveTimedEvent(
  event: CalendarEvent,
  dayKey: string,
  startMin: number,
): CalendarEventSchedulePatch {
  const duration = eventTimedDurationMinutes(event)
  const start = snapGridMinutes(clampGridMinutes(startMin))
  const end = clampGridMinutes(start + duration)
  return timedSchedule(dayKey, start, end)
}

export function resizeTimedEventEnd(
  event: CalendarEvent,
  dayKey: string,
  endMin: number,
): CalendarEventSchedulePatch {
  const startDayKey = eventLocalDayKey(event)
  const segment = timedSegmentOnDay(event, dayKey)
  const anchorStartMin = segment?.startMin ?? minutesFromMidnight(event.start)
  const anchorDayKey = segment ? dayKey : startDayKey
  let { end } = normalizedEventRangeFromDay(anchorDayKey, anchorStartMin, endMin)

  const startMs = new Date(event.start).getTime()
  const endMs = new Date(end).getTime()
  if (!Number.isFinite(endMs) || endMs <= startMs) {
    const floorStartMin =
      segment && dayKey === startDayKey ? segment.startMin : minutesFromMidnight(event.start)
    end = normalizedEventRangeFromDay(
      startDayKey,
      floorStartMin,
      floorStartMin + CALENDAR_SNAP_MINUTES,
    ).end
  }

  return { allDay: false, start: event.start, end }
}

export function moveAllDayEvent(event: CalendarEvent, startDayKey: string): CalendarEventSchedulePatch {
  return allDayScheduleForSpan(startDayKey, allDaySpanDays(event))
}

export function moveEventToDay(event: CalendarEvent, dayKey: string): CalendarEventSchedulePatch {
  if (event.allDay) return moveAllDayEvent(event, dayKey)
  const startMin = minutesFromMidnight(event.start)
  return moveTimedEvent(event, dayKey, startMin)
}

export function convertEventToAllDay(event: CalendarEvent, dayKey: string): CalendarEventSchedulePatch {
  if (event.allDay) return moveAllDayEvent(event, dayKey)
  return allDayScheduleForSpan(dayKey, 1)
}

export function convertEventToTimed(
  event: CalendarEvent,
  dayKey: string,
  startMin: number,
): CalendarEventSchedulePatch {
  const duration = event.allDay ? CALENDAR_DEFAULT_DURATION_MIN : eventTimedDurationMinutes(event)
  const start = snapGridMinutes(clampGridMinutes(startMin))
  return timedSchedule(dayKey, start, start + duration)
}

export function schedulesEquivalent(a: CalendarEventSchedulePatch, b: CalendarEventSchedulePatch) {
  if (a.allDay !== b.allDay) return false
  if (a.allDay) {
    return (
      a.start.slice(0, 10) === b.start.slice(0, 10) &&
      a.end.slice(0, 10) === b.end.slice(0, 10)
    )
  }
  const aStart = new Date(a.start).getTime()
  const bStart = new Date(b.start).getTime()
  const aEnd = new Date(a.end).getTime()
  const bEnd = new Date(b.end).getTime()
  return aStart === bStart && aEnd === bEnd
}