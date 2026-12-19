import { describe, expect, it } from "vitest"
import {
  allDayScheduleForSpan,
  convertEventToAllDay,
  convertEventToTimed,
  moveEventToDay,
  resizeTimedEventEnd,
  schedulesEquivalent,
  type CalendarEventSchedulePatch,
} from "../../src/lib/calendar-schedule"
import type { CalendarEvent } from "../../src/lib/calendar"

const timed = (start: string, end: string): CalendarEvent => ({
  id: "cal:1",
  summary: "Focus",
  start,
  end,
  allDay: false,
  location: null,
  joinUrl: null,
})

const allDay = (startDay: string, endDay: string): CalendarEvent => ({
  id: "cal:2",
  summary: "Trip",
  start: `${startDay}T12:00:00`,
  end: `${endDay}T12:00:00`,
  allDay: true,
  location: null,
  joinUrl: null,
})

describe("calendar schedule", () => {
  it("converts timed to all-day on drop", () => {
    const patch = convertEventToAllDay(timed("2026-12-18T09:00:00", "2026-12-18T10:00:00"), "2026-12-19")
    expect(patch.allDay).toBe(true)
    expect(patch.start.startsWith("2026-12-19")).toBe(true)
    expect(patch.end.startsWith("2026-12-20")).toBe(true)
  })

  it("converts all-day to timed with default duration", () => {
    const patch = convertEventToTimed(allDay("2026-12-18", "2026-12-19"), "2026-12-18", 600)
    expect(patch.allDay).toBe(false)
    expect(patch.start).toBe("2026-12-18T10:00:00")
    expect(patch.end).toBe("2026-12-18T11:00:00")
  })

  it("resizes timed event end without rewriting start", () => {
    const origin = timed("2026-12-18T07:30:00.000Z", "2026-12-18T08:30:00.000Z")
    const patch = resizeTimedEventEnd(origin, "2026-12-18", 12 * 60)
    expect(patch.start).toBe(origin.start)
    expect(patch.end).toBe("2026-12-18T12:00:00")
    expect(patch.allDay).toBe(false)
  })

  it("moves timed event keeping clock time", () => {
    const patch = moveEventToDay(
      timed("2026-12-18T09:30:00", "2026-12-18T10:30:00"),
      "2026-12-20",
    )
    expect(patch.start).toBe("2026-12-20T09:30:00")
    expect(patch.end).toBe("2026-12-20T10:30:00")
  })

  it("builds single-day all-day span", () => {
    const patch: CalendarEventSchedulePatch = allDayScheduleForSpan("2026-12-18", 1)
    expect(patch.end).toBe("2026-12-19T12:00:00")
  })

  it("treats ISO and local wall times as equivalent schedules", () => {
    const patch = moveEventToDay(
      timed("2026-12-18T09:30:00", "2026-12-18T10:30:00"),
      "2026-12-20",
    )
    const origin = {
      allDay: false,
      start: "2026-12-18T07:30:00.000Z",
      end: "2026-12-18T08:30:00.000Z",
    }
    expect(
      schedulesEquivalent(patch, {
        allDay: false,
        start: "2026-12-20T09:30:00",
        end: "2026-12-20T10:30:00",
      }),
    ).toBe(true)
    expect(schedulesEquivalent(patch, origin)).toBe(false)
  })
})