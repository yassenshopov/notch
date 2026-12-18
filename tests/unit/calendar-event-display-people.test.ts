import { describe, expect, it } from "vitest"
import type { CalendarEvent } from "../../src/lib/calendar"
import { resolveEventDisplayPeople } from "../../src/lib/calendar-event-display-people"
import type { NotchPerson } from "../../src/lib/notch-people"

const baseEvent: CalendarEvent = {
  id: "cal-1:evt-1",
  summary: "Coffee w/ Jane",
  start: "",
  end: "",
  allDay: false,
  location: null,
  joinUrl: null,
}

const jane: NotchPerson = {
  id: "p1",
  name: "Jane Doe",
  nicknames: ["Janey"],
  email: "jane@example.com",
  imageUrl: "https://example.com/jane.jpg",
  company: null,
  role: null,
  relationship: null,
  notes: null,
  birthday: null,
  createdAt: "",
  updatedAt: "",
}

describe("resolveEventDisplayPeople", () => {
  it("prefers explicitly linked people", () => {
    const out = resolveEventDisplayPeople(
      { ...baseEvent, summary: "Standup" },
      [jane],
      [jane],
    )
    expect(out).toHaveLength(1)
    expect(out[0]?.personId).toBe("p1")
    expect(out[0]?.imageUrl).toBe(jane.imageUrl)
  })

  it("matches roster from w/ titles", () => {
    const out = resolveEventDisplayPeople(baseEvent, [jane], [])
    expect(out[0]?.name).toBe("Jane Doe")
    expect(out[0]?.imageUrl).toBe(jane.imageUrl)
  })
})