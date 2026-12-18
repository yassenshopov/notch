import { describe, expect, it } from "vitest"
import {
  CALENDAR_DEFAULT_DURATION_MIN,
  clampGridMinutes,
  localDateTimeFromDayAndMinutes,
  minutesFromGridOffsetY,
  snapGridMinutes,
} from "../../src/lib/calendar-views"

describe("calendar time grid", () => {
  it("snaps to 15 minute increments", () => {
    expect(snapGridMinutes(10)).toBe(15)
    expect(snapGridMinutes(22)).toBe(15)
    expect(snapGridMinutes(23)).toBe(30)
  })

  it("maps grid offset to minutes", () => {
    expect(minutesFromGridOffsetY(0)).toBe(6 * 60)
    expect(minutesFromGridOffsetY(48)).toBe(7 * 60)
  })

  it("clamps inside visible hours", () => {
    expect(clampGridMinutes(3 * 60)).toBe(6 * 60)
    expect(clampGridMinutes(25 * 60)).toBe(24 * 60)
  })

  it("builds local date-time strings", () => {
    expect(localDateTimeFromDayAndMinutes("2026-12-18", 9 * 60 + 30)).toBe(
      "2026-12-18T09:30:00",
    )
  })

  it("default duration is one hour", () => {
    expect(CALENDAR_DEFAULT_DURATION_MIN).toBe(60)
  })
})