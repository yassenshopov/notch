import { describe, expect, it } from "vitest"
import {
  collectOverviewInsights,
  formatOverviewDate,
  overviewGreeting,
} from "../../src/lib/overview-insights"
import { makeSettings } from "../fixtures/app-settings"
import { rainyWeatherNow } from "../fixtures/weather"
import type { CalendarEvent } from "../../src/lib/calendar"
import type { CursorStatus } from "../../src/lib/cursor"
import type { GitHubStatus } from "../../src/lib/github"

const github: GitHubStatus = {
  configured: true,
  connected: true,
  login: null,
  avatarUrl: null,
  profile: null,
  notifications: [{ id: "1" } as GitHubStatus["notifications"][number], { id: "2" } as GitHubStatus["notifications"][number]],
  pullRequests: [],
  contributions: null,
  todayBreakdown: null,
}

const cursor: CursorStatus = {
  connected: true,
  usage: {
    used: 920,
    limit: 1000,
    remaining: 80,
    breakdown: null,
    totalPercentUsed: 92,
    autoPercentUsed: 92,
    apiPercentUsed: 0,
    enabled: true,
  },
  billing: {
    cycleStart: "2026-03-01",
    cycleEnd: "2026-03-31",
    membershipType: null,
    isUnlimited: false,
    daysLeft: 10,
  },
}

describe("collectOverviewInsights", () => {
  it("includes precip, cursor, github, and upcoming calendar items", () => {
    const settings = makeSettings()
    const calendar: CalendarEvent[] = [
      {
        id: "e1",
        summary: "Standup",
        start: new Date(Date.now() + 30 * 60_000).toISOString(),
        end: new Date(Date.now() + 60 * 60_000).toISOString(),
        allDay: false,
        location: null,
        joinUrl: null,
      },
    ]

    const now = Date.now()
    const insights = collectOverviewInsights({
      settings,
      weather: rainyWeatherNow(),
      calendar,
      github,
      cursor,
      now,
    })

    const panels = new Set(insights.map((i) => i.panel))
    expect(panels.has("weather")).toBe(true)
    expect(panels.has("cursor")).toBe(true)
    expect(panels.has("github")).toBe(true)
    expect(insights.some((i) => i.label.includes("GitHub notification"))).toBe(true)
    expect(overviewGreeting(new Date(2026, 2, 1, 9))).toBe("Good morning")
    expect(formatOverviewDate(new Date(2026, 2, 1, 9))).toContain("March")
  })
})