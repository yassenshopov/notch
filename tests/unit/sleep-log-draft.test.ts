import { describe, expect, it } from "vitest"
import {
  defaultSleepLogDraft,
  draftToSleepInput,
  formatDraftDuration,
  parseLocalDateTime,
  sleepInputToDraft,
  sleepLogDraftForWakeDay,
  sleepLogDraftsEqual,
} from "../../src/lib/sleep-log-draft"

describe("sleep log draft", () => {
  it("maps explicit asleep and wake fields to storage", () => {
    const draft = {
      asleepDate: "2025-12-24",
      asleepTime: "23:07",
      wakeDate: "2025-12-25",
      wakeTime: "07:22",
      deepPct: 20,
      lightPct: 55,
      remPct: 25,
    }
    const input = draftToSleepInput(draft)
    expect(new Date(input.sleepStart).getTime()).toBe(
      parseLocalDateTime("2025-12-24", "23:07").getTime(),
    )
    expect(new Date(input.sleepEnd).getTime()).toBe(
      parseLocalDateTime("2025-12-25", "07:22").getTime(),
    )
    expect(formatDraftDuration(draft)).toBe("8h 15m")
  })

  it("presets wake day for calendar add", () => {
    const draft = sleepLogDraftForWakeDay("2025-12-20")
    expect(draft.wakeDate).toBe("2025-12-20")
    expect(draft.wakeTime).toBe("07:00")
    expect(draft.asleepDate).toBe("2025-12-19")
  })

  it("round-trips through sleepInputToDraft without losing minutes", () => {
    const base = defaultSleepLogDraft()
    base.asleepTime = "23:42"
    base.wakeTime = "07:18"
    const input = draftToSleepInput(base)
    const again = sleepInputToDraft(input)
    expect(again.asleepTime).toBe("23:42")
    expect(again.wakeTime).toBe("07:18")
  })

  it("detects draft equality for dirty-form checks", () => {
    const a = defaultSleepLogDraft()
    const b = { ...a }
    expect(sleepLogDraftsEqual(a, b)).toBe(true)
    b.deepPct = a.deepPct + 1
    expect(sleepLogDraftsEqual(a, b)).toBe(false)
  })
})