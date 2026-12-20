import { describe, expect, it } from "vitest"
import { makeSettings } from "../fixtures/app-settings"
import {
  defaultTimerSession,
  formatTimerMs,
  isTimerActive,
  nextPomodoroPhase,
  pomodoroSegmentLabel,
  runningCountdownSession,
  sessionRemainingMs,
} from "../../src/lib/timers"

describe("formatTimerMs", () => {
  it("formats mm:ss and hh:mm:ss", () => {
    expect(formatTimerMs(125_000)).toBe("2:05")
    expect(formatTimerMs(3_661_000, true)).toBe("1:01:01")
    expect(formatTimerMs(-1000)).toBe("0:00")
  })
})

describe("sessionRemainingMs", () => {
  const now = 1_000_000

  it("counts down running countdown timers", () => {
    const session = runningCountdownSession("work", "Focus", 60_000, now)
    expect(sessionRemainingMs(session, now + 10_000)).toBe(50_000)
  })

  it("tracks stopwatch elapsed time while running", () => {
    const session = {
      ...defaultTimerSession,
      kind: "running" as const,
      phase: "stopwatch" as const,
      startedAt: now - 5_000,
      elapsedMs: 10_000,
    }
    expect(sessionRemainingMs(session, now)).toBe(15_000)
  })

  it("returns frozen segment when paused", () => {
    const session = {
      ...defaultTimerSession,
      kind: "paused" as const,
      phase: "countdown" as const,
      segmentMs: 42_000,
    }
    expect(sessionRemainingMs(session, now + 99_000)).toBe(42_000)
  })
})

describe("pomodoro transitions", () => {
  const settings = makeSettings()

  it("labels segments", () => {
    expect(pomodoroSegmentLabel("work", 2)).toBe("Focus · 2")
    expect(pomodoroSegmentLabel("shortBreak", 1)).toBe("Short break")
  })

  it("cycles work → short break → work until long break threshold", () => {
    const afterWork = nextPomodoroPhase(settings, "work", 1)
    expect(afterWork.phase).toBe("shortBreak")
    expect(afterWork.ms).toBe(settings.timers.pomodoro.shortBreakMs)

    const afterBreak = nextPomodoroPhase(settings, "shortBreak", 1)
    expect(afterBreak.phase).toBe("work")
    expect(afterBreak.round).toBe(2)

    const longRound = settings.timers.pomodoro.longEvery
    const longBreak = nextPomodoroPhase(settings, "work", longRound)
    expect(longBreak.phase).toBe("longBreak")
    expect(longBreak.round).toBe(1)
    expect(longBreak.ms).toBe(settings.timers.pomodoro.longBreakMs)
  })
})

describe("isTimerActive", () => {
  it("is true only for running or paused sessions", () => {
    expect(isTimerActive({ ...defaultTimerSession, kind: "idle" })).toBe(false)
    expect(isTimerActive({ ...defaultTimerSession, kind: "running" })).toBe(true)
    expect(isTimerActive({ ...defaultTimerSession, kind: "paused" })).toBe(true)
  })
})