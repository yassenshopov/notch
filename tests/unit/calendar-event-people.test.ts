import { describe, expect, it } from "vitest"
import type { CalendarEvent } from "../../src/lib/calendar"
import {
  extractNamesFromTitle,
  matchAttendeesToTitleNames,
  peopleForEventDisplay,
} from "../../src/lib/calendar-event-people"

describe("calendar event people", () => {
  it("extracts names after w/ or with", () => {
    expect(extractNamesFromTitle("Coffee w/ John")).toEqual(["John"])
    expect(extractNamesFromTitle("Lunch with Sarah and Mike")).toEqual(["Sarah", "Mike"])
  })

  it("matches attendees to title names", () => {
    const attendees = [
      { email: "john@example.com", name: "John Smith", optional: false, responseStatus: "accepted" },
    ]
    expect(matchAttendeesToTitleNames(attendees, ["John"], "me@co.com")).toHaveLength(1)
  })

  it("builds display people from title when no attendee match", () => {
    const event: CalendarEvent = {
      id: "a:1",
      summary: "Walk w/ Alex",
      start: "",
      end: "",
      allDay: false,
      location: null,
      joinUrl: null,
    }
    const people = peopleForEventDisplay(event)
    expect(people).toHaveLength(1)
    expect(people[0]?.name).toBe("Alex")
  })
})