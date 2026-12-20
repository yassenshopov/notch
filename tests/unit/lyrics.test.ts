import { describe, expect, it } from "vitest"
import {
  activeLyricIndex,
  buildLyricsResult,
  parseSyncedLyrics,
} from "../../src/lib/lyrics"

const lrc = `[00:12.50]First line
[00:15.00][00:16.00]Duplicate tags
[01:02.00]Minute mark`

describe("parseSyncedLyrics", () => {
  it("parses LRC timestamps into sorted lines", () => {
    const lines = parseSyncedLyrics(lrc)
    expect(lines[0]).toEqual({ timeMs: 12_500, text: "First line" })
    expect(lines.filter((l) => l.text === "Duplicate tags")).toHaveLength(2)
    expect(lines.at(-1)?.timeMs).toBe(62_000)
  })
})

describe("activeLyricIndex", () => {
  it("picks the latest line at or before progress (+80ms slack)", () => {
    const lines = parseSyncedLyrics(lrc)
    expect(activeLyricIndex(lines, 0)).toBe(-1)
    expect(activeLyricIndex(lines, 12_500)).toBe(0)
    expect(activeLyricIndex(lines, 15_050)).toBe(1)
    expect(activeLyricIndex(lines, 70_000)).toBe(lines.length - 1)
  })
})

describe("buildLyricsResult", () => {
  it("combines plain and synced fields", () => {
    const result = buildLyricsResult({
      found: true,
      syncedLyrics: lrc,
      plainLyrics: "Plain",
    })
    expect(result.found).toBe(true)
    expect(result.lines.length).toBeGreaterThan(0)
    expect(result.plainLyrics).toBe("Plain")
  })
})