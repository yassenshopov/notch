import { describe, expect, it } from "vitest"
import {
  calendarGuestAvatarUrl,
  calendarGuestInitials,
} from "../../src/lib/calendar-guest-avatar"

describe("calendarGuestInitials", () => {
  it("uses first and last name when available", () => {
    expect(calendarGuestInitials("Ada Lovelace", "ada@example.com")).toBe("AL")
  })

  it("falls back to email local part", () => {
    expect(calendarGuestInitials(null, "ada@example.com")).toBe("AD")
  })
})

describe("calendarGuestAvatarUrl", () => {
  it("builds unavatar url for email", () => {
    expect(calendarGuestAvatarUrl("Ada@Example.com")).toBe(
      "https://unavatar.io/ada%40example.com",
    )
  })
})