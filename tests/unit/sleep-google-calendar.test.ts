import { describe, expect, it } from "vitest"
import {
  calendarRowMatchesSleepTarget,
  findSleepTargetCalendarId,
  sleepGoogleCalendarErrorMessage,
  SLEEP_GCAL_TARGET_CALENDAR,
} from "../../src/lib/sleep-google-calendar"

describe("findSleepTargetCalendarId", () => {
  it("matches the Fitness & Health (new) calendar id", () => {
    const id = findSleepTargetCalendarId([
      { id: "primary", summary: "Primary", color: "#000" },
      { id: "abc@group.v.google.com", summary: SLEEP_GCAL_TARGET_CALENDAR, color: "#0a0", writable: true },
    ])
    expect(id).toBe("abc@group.v.google.com")
  })

  it("does not use the legacy Health calendar", () => {
    expect(
      calendarRowMatchesSleepTarget({
        summary: "Health",
        writable: true,
      }),
    ).toBe(false)
    expect(
      calendarRowMatchesSleepTarget({
        summary: SLEEP_GCAL_TARGET_CALENDAR,
        summaryOverride: SLEEP_GCAL_TARGET_CALENDAR,
        canonicalSummary: "Health",
        writable: true,
      }),
    ).toBe(false)
    const id = findSleepTargetCalendarId([
      { id: "legacy", summary: "Health", color: "#f00", writable: true },
      {
        id: "target",
        summary: SLEEP_GCAL_TARGET_CALENDAR,
        color: "#0a0",
        writable: true,
      },
    ])
    expect(id).toBe("target")
  })
})

describe("sleepGoogleCalendarErrorMessage", () => {
  it("maps known error codes", () => {
    expect(sleepGoogleCalendarErrorMessage("not_connected")).toContain("Connect Google Calendar")
    expect(sleepGoogleCalendarErrorMessage("calendar_target_missing")).toContain(
      "Fitness & Health (new)",
    )
    expect(sleepGoogleCalendarErrorMessage("unknown_code")).toBe("Google Calendar sync failed.")
  })
})