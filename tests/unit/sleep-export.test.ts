import { describe, expect, it } from "vitest"
import type { SleepSession } from "../../src/lib/notch-sleep"
import {
  buildSleepSessionsExport,
  filterSleepSessionsByWakeDateRange,
} from "../../src/lib/sleep-calendar"

function session(
  partial: Partial<SleepSession> & Pick<SleepSession, "sleepStart" | "sleepEnd">,
): SleepSession {
  return {
    id: partial.id ?? "id",
    deepPct: 20,
    lightPct: 50,
    remPct: 30,
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    ...partial,
  }
}

describe("sleep export range", () => {
  it("filters by local wake-up calendar day", () => {
    const inRange = session({
      sleepStart: "2025-12-24T23:00:00.000Z",
      sleepEnd: "2025-12-25T06:30:00.000Z",
    })
    const outRange = session({
      id: "other",
      sleepStart: "2025-12-30T23:00:00.000Z",
      sleepEnd: "2025-12-31T06:30:00.000Z",
    })
    const listed = filterSleepSessionsByWakeDateRange(
      [inRange, outRange],
      "2025-12-25",
      "2025-12-25",
    )
    expect(listed).toHaveLength(1)
    expect(listed[0].id).toBe("id")
  })

  it("builds export document with full session payloads", () => {
    const s = session({
      sleepStart: "2025-12-10T23:00:00.000Z",
      sleepEnd: "2025-12-11T07:00:00.000Z",
    })
    const doc = buildSleepSessionsExport([s], "2025-12-01", "2025-12-31")
    expect(doc.sessionCount).toBe(1)
    expect(doc.sessions[0].sleepEnd).toBe(s.sleepEnd)
    expect(doc.range.start).toBe("2025-12-01")
  })
})