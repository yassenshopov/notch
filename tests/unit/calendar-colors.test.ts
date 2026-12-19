import { describe, expect, it } from "vitest"
import type { CalendarEvent } from "../../src/lib/calendar"
import {
  eventDisplayColor,
  isValidCalendarColor,
  resolveCalendarColor,
} from "../../src/lib/calendar-colors"

const event: CalendarEvent = {
  id: "cal-primary:evt1",
  summary: "Standup",
  start: "2026-01-01T09:00:00",
  end: "2026-01-01T09:30:00",
  allDay: false,
  location: null,
  joinUrl: null,
  calendarId: "cal-primary",
  color: "#7986cb",
}

describe("calendar colors", () => {
  it("validates hex colors", () => {
    expect(isValidCalendarColor("#4285f4")).toBe(true)
    expect(isValidCalendarColor("#zzz")).toBe(false)
  })

  it("prefers per-calendar override over Google color", () => {
    expect(eventDisplayColor(event, { "cal-primary": "#ff00aa" })).toBe("#ff00aa")
    expect(eventDisplayColor(event, {}, { "cal-primary": "#111111" })).toBe("#7986cb")
    expect(eventDisplayColor(event, {}, {}, { "cal-primary": "#22aabb" })).toBe("#7986cb")
    expect(
      eventDisplayColor({ ...event, color: null }, {}, {}, { "cal-primary": "#22aabb" }),
    ).toBe("#22aabb")
    expect(eventDisplayColor(event, {}, {})).toBe("#7986cb")
  })

  it("matches overrides on event id prefix when calendarId differs", () => {
    const mismatched: CalendarEvent = {
      ...event,
      calendarId: "wrong-id",
      color: "#111111",
    }
    expect(
      eventDisplayColor(mismatched, { "cal-primary": "#ff00aa" }),
    ).toBe("#ff00aa")
  })

  it("resolves calendar list display colors", () => {
    expect(resolveCalendarColor("x", "#111111", { x: "#222222" })).toBe("#222222")
    expect(resolveCalendarColor("x", "#111111", {})).toBe("#111111")
  })
})