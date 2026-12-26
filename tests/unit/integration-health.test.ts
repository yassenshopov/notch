import { describe, expect, it } from "vitest"
import { buildIntegrationHealthReport, formatHealthAge } from "../../src/lib/integration-health"
import { emptyServerStats } from "../../src/lib/server-stats"

describe("integration-health", () => {
  it("formats ages", () => {
    const now = 1_000_000
    expect(formatHealthAge(now - 30_000, now)).toBe("just now")
    expect(formatHealthAge(now - 120_000, now)).toBe("2m ago")
  })

  it("flags expiring tokens", () => {
    const items = buildIntegrationHealthReport({
      operational: {
        collectedAt: Date.now(),
        tokens: [
          {
            id: "spotify",
            label: "Spotify",
            present: true,
            expiresAt: Date.now() + 2 * 24 * 60 * 60 * 1000,
            expiresInMs: 2 * 24 * 60 * 60 * 1000,
            refreshPresent: true,
          },
        ],
      },
      weatherError: null,
      spotify: { connected: true, configured: true, isPlaying: false, track: null },
      github: {
        configured: true,
        connected: true,
        login: "u",
        avatarUrl: null,
        profile: null,
        notifications: [],
        pullRequests: [],
        contributions: null,
        todayBreakdown: null,
      },
      strava: { configured: false, connected: false, login: null, avatarUrl: null, athleteId: null, stats: null, streak: null, calendar: null, calendarActivities: [], heatmap: null, featuredActivity: null, activities: [], monthDistance: 0 },
      cursor: { connected: false, configured: false, usage: null, billing: null },
      calendar: { configured: false, connected: false, events: [], calendars: [] },
      markets: { quotes: [], error: null },
      mint: emptyServerStats("mint-ts"),
      pi: emptyServerStats("pi"),
    })
    const spotify = items.find((i) => i.id === "token-spotify")
    expect(spotify?.severity).toBe("warn")
    expect(spotify?.detail).toMatch(/Expires/)
  })
})