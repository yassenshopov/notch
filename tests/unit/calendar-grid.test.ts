import { describe, expect, it } from "vitest"
import {
  CALENDAR_DEFAULT_DURATION_MIN,
  CALENDAR_HOUR_HEIGHT_PX,
  clampGridMinutes,
  GRID_END_HOUR,
  GRID_START_HOUR,
  gridHourCount,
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
    const gridHeightPx = gridHourCount() * CALENDAR_HOUR_HEIGHT_PX
    expect(minutesFromGridOffsetY(0, gridHeightPx)).toBe(GRID_START_HOUR * 60)
    expect(minutesFromGridOffsetY(CALENDAR_HOUR_HEIGHT_PX, gridHeightPx)).toBe(
      (GRID_START_HOUR + 1) * 60,
    )
  })

  it("clamps inside visible hours", () => {
    expect(clampGridMinutes(-60)).toBe(GRID_START_HOUR * 60)
    expect(clampGridMinutes(25 * 60)).toBe((GRID_END_HOUR + 1) * 60)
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