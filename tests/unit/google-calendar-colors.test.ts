import { describe, expect, it } from "vitest"
import {
  colorFromGoogleId,
  DEFAULT_CALENDAR_COLOR,
  textColorOnCalendarFill,
  textColorOnSolidCalendarColor,
  withAlpha,
} from "../../src/lib/google-calendar-colors"

describe("google calendar colors", () => {
  it("resolves known color ids and defaults", () => {
    expect(colorFromGoogleId("7")).toBe("#039be5")
    expect(colorFromGoogleId("999")).toBeNull()
    expect(colorFromGoogleId(null)).toBeNull()
    expect(DEFAULT_CALENDAR_COLOR).toBe("#039be5")
  })

  it("appends alpha to 6-digit hex", () => {
    expect(withAlpha("#039be5", "cc")).toBe("#039be5cc")
    expect(withAlpha("bad", "ff")).toBe("bad")
  })

  it("picks readable text on solid and translucent fills", () => {
    expect(textColorOnSolidCalendarColor("#ffffff")).toBe("#111827")
    expect(textColorOnSolidCalendarColor("#111827")).toBe("#ffffff")
    expect(textColorOnCalendarFill("#039be5", "cc")).toMatch(/^#(?:111827|ffffff)$/)
  })
})