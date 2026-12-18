import { describe, expect, it } from "vitest"
import type { CalendarEvent } from "../../src/lib/calendar"
import type { NotchPerson } from "../../src/lib/notch-people"
import {
  buildPersonCalendarInsights,
  classifyPersonEventAssociations,
  personTouchesEvent,
} from "../../src/lib/person-calendar-insights"

const jane: NotchPerson = {
  id: "jane",
  name: "Jane Doe",
  nicknames: ["JD"],
  email: "jane@example.com",
  imageUrl: null,
  company: null,
  role: null,
  relationship: null,
  notes: null,
  birthday: null,
  createdAt: "",
  updatedAt: "",
}

const bob: NotchPerson = {
  id: "bob",
  name: "Bob",
  nicknames: [],
  email: null,
  imageUrl: null,
  company: null,
  role: null,
  relationship: null,
  notes: null,
  birthday: null,
  createdAt: "",
  updatedAt: "",
}

function ev(partial: Partial<CalendarEvent> & Pick<CalendarEvent, "id" | "summary" | "start" | "end">): CalendarEvent {
  return {
    allDay: false,
    location: null,
    joinUrl: null,
    ...partial,
  }
}

describe("person-calendar-insights", () => {
  it("detects linked, attendee, and title associations", () => {
    const event = ev({
      id: "cal:1",
      summary: "Lunch w/ Jane",
      start: "2025-06-01T12:00:00",
      end: "2025-06-01T13:00:00",
      attendees: [{ email: "jane@example.com", name: "Jane", optional: false, responseStatus: "accepted" }],
    })
    const linked = new Set<string>(["cal:1"])
    expect(classifyPersonEventAssociations(jane, event, linked)).toEqual(
      expect.arrayContaining(["linked", "attendee", "title_match"]),
    )
  })

  it("builds co-appearance counts", () => {
    const shared = ev({
      id: "a",
      summary: "Planning w/ Bob",
      start: "2025-01-01T10:00:00",
      end: "2025-01-01T11:00:00",
      attendees: [
        { email: "jane@example.com", name: "Jane", optional: false, responseStatus: "accepted" },
      ],
    })
    const roster = [jane, bob]
    const links = new Map([
      ["jane", new Set(["a"])],
      ["bob", new Set<string>()],
    ])
    const insights = buildPersonCalendarInsights(
      jane,
      [shared],
      ["a"],
      roster,
      new Date("2025-01-01T09:00:00").getTime(),
      links,
    )
    expect(insights.linkedCount).toBe(1)
    expect(personTouchesEvent(bob, shared, new Set())).toBe(true)
    expect(insights.coAppearances.find((c) => c.person.id === "bob")?.sharedEventCount).toBe(1)
  })

  it("does not co-appear on substring title matches alone", () => {
    const ann: NotchPerson = {
      ...bob,
      id: "ann",
      name: "Ann",
      email: "ann@example.com",
    }
    const events = [
      ev({
        id: "plan",
        summary: "Q1 Planning session",
        start: "2025-02-01T10:00:00",
        end: "2025-02-01T11:00:00",
        attendees: [
          { email: "jane@example.com", name: "Jane", optional: false, responseStatus: "accepted" },
        ],
      }),
    ]
    const links = new Map([
      ["jane", new Set(["plan"])],
      ["ann", new Set<string>()],
    ])
    const insights = buildPersonCalendarInsights(
      jane,
      events,
      ["plan"],
      [jane, ann],
      Date.now(),
      links,
    )
    expect(insights.coAppearances).toHaveLength(0)
  })

  it("suggests links when attendee matches but not linked", () => {
    const event = ev({
      id: "x",
      summary: "Standup",
      start: "2025-12-20T09:00:00",
      end: "2025-12-20T09:30:00",
      attendees: [{ email: "jane@example.com", name: "Jane", optional: false, responseStatus: null }],
    })
    const insights = buildPersonCalendarInsights(
      jane,
      [event],
      [],
      [jane],
      new Date("2025-12-19T00:00:00").getTime(),
    )
    expect(insights.suggestedLinkEvents).toHaveLength(1)
    expect(insights.totalMeetings).toBe(1)
  })
})