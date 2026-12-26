import { describe, expect, it } from "vitest"
import {
  islandFaceToPanel,
  panelForCollapsedTap,
  panelLabel,
} from "../../src/lib/panel-routing"

describe("panelForCollapsedTap", () => {
  it("prioritizes spotify when playing", () => {
    expect(
      panelForCollapsedTap({
        spotifyPlaying: true,
        browserMediaActive: false,
        liveActivity: null,
        timerShowing: false,
        islandFace: "weather",
      }),
    ).toBe("spotify")
  })

  it("opens live activity panel", () => {
    expect(
      panelForCollapsedTap({
        spotifyPlaying: false,
        browserMediaActive: false,
        liveActivity: {
          id: "x",
          kind: "cursor-usage",
          panel: "cursor",
          label: "Cursor 90%",
          priority: 100,
        },
        timerShowing: false,
        islandFace: "weather",
      }),
    ).toBe("cursor")
  })

  it("maps battery face to controls", () => {
    expect(islandFaceToPanel("battery")).toBe("controls")
  })

  it("labels panels", () => {
    expect(panelLabel("github")).toBe("GitHub")
    expect(panelLabel("wifi-sense")).toBe("Wi‑Fi Sense")
  })

  it("maps island faces", () => {
    expect(
      panelForCollapsedTap({
        spotifyPlaying: false,
        browserMediaActive: false,
        liveActivity: null,
        timerShowing: false,
        islandFace: "github",
      }),
    ).toBe("github")
  })

  it("prefers browser media over island face", () => {
    expect(
      panelForCollapsedTap({
        spotifyPlaying: false,
        browserMediaActive: true,
        liveActivity: null,
        timerShowing: false,
        islandFace: "weather",
      }),
    ).toBe("media")
  })

  it("opens clock when timer is showing", () => {
    expect(
      panelForCollapsedTap({
        spotifyPlaying: false,
        browserMediaActive: false,
        liveActivity: null,
        timerShowing: true,
        islandFace: "markets",
      }),
    ).toBe("clock")
  })

  it("falls back to weather for unknown island face", () => {
    expect(
      panelForCollapsedTap({
        spotifyPlaying: false,
        browserMediaActive: false,
        liveActivity: null,
        timerShowing: false,
        islandFace: null,
      }),
    ).toBe("weather")
  })

  it("labels every desktop nav panel", () => {
    for (const panel of [
      "overview",
      "weather",
      "spotify",
      "media",
      "cursor",
      "clock",
      "markets",
      "github",
      "strava",
      "car",
      "home",
      "mint",
      "wifi-sense",
      "pi",
      "air",
      "calendar",
      "people",
      "health",
      "controls",
      "pacman",
      "settings",
    ] as const) {
      expect(panelLabel(panel)).not.toBe(panel)
    }
  })

  it("maps all island faces to panels", () => {
    const faces = [
      "weather",
      "battery",
      "clock",
      "markets",
      "github",
      "strava",
      "mint",
      "pi",
      "air",
      "calendar",
    ] as const
    for (const face of faces) {
      expect(islandFaceToPanel(face)).toBeTruthy()
    }
  })
})