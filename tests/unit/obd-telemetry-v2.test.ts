import { describe, expect, it } from "vitest"
import { estimateMafFuel, computeTripAnalytics } from "../../src/lib/car-obd-analytics"
import { capabilityEntryForPid } from "../../src/lib/car-obd-poll-plan"
import { decodeMode01Pid } from "../../src/lib/car-obd-decode"
import { captureDtcSnapshot } from "../../src/lib/car-obd-dtc"
import { detectJourneyPhase, thermalState } from "../../src/lib/car-obd-journey-phase"
import { obdRecorderTick, startObdRecorderSession } from "../../src/lib/car-obd-recorder"
import { parseMode01Response } from "../../src/lib/car-obd-response"
import { backoffIntervalMs, selectNextPid } from "../../src/lib/car-obd-scheduler"
import { decodeTrimA } from "../../src/lib/obd-j1979"
import type { CarObdJourneyRecord, ObdPidValue, ObdTelemetryFrame } from "../../src/lib/car-obd-schema"
import type { ElmTransceive } from "../../src/lib/obd-el"

function signal(
  signalName: string,
  value: number | string | null,
  quality: ObdPidValue["quality"],
  sampledAt: string,
  pid = "0110",
): ObdPidValue {
  return { pid, signal: signalName, value, sampledAt, quality }
}

function frame(t_s: number, signals: Record<string, ObdPidValue>): ObdTelemetryFrame {
  return { t_s, iso: new Date(t_s * 1000).toISOString(), phase: "normal_driving", signals }
}

function journey(frames: ObdTelemetryFrame[]): CarObdJourneyRecord {
  return {
    schemaVersion: "1.0.0",
    decoderVersion: "0.4.1",
    capabilityRegistry: {
      vehicleId: "mazda6",
      discoveredAt: "2026-12-09T00:00:00.000Z",
      decoderVersion: "0.4.1",
      bitmapBases: [],
      supported: [],
      unsupportedExplicit: [],
    },
    phases: [],
    dtcSnapshots: { start: null, end: null },
    frames,
    diagnostics: [],
  }
}

describe("ELM response matching", () => {
  it("classifies a command echo as a timeout, not a malformed frame", () => {
    const parsed = parseMode01Response("0105\r>", "05")
    expect(parsed.quality).toBe("timeout")
    expect(parsed.detail).toBe("command_echo")
    expect(parsed.payload).toEqual([])
  })

  it("decodes coolant from 41 05 even when the command is echoed", () => {
    const parsed = parseMode01Response("0105\r41 05 5A\r>", "05")
    expect(parsed.quality).toBe("valid")
    expect(parsed.payload).toEqual([0x5a])
    expect(decodeMode01Pid("05", parsed.payload)[0]).toMatchObject({ signal: "coolant_c", value: 50 })
  })

  it("does not treat a headed line whose count field is 41 as a missing coolant frame", () => {
    const parsed = parseMode01Response("7E8 41 05 5A\r>", "05")
    expect(parsed.quality).toBe("valid")
    expect(parsed.payload).toEqual([0x5a])
  })

  it("keeps the standard headed form 7E8 03 41 05 5A", () => {
    const parsed = parseMode01Response("7E8 03 41 05 5A\r>", "05")
    expect(parsed).toMatchObject({ quality: "valid", responderId: "7E8", payload: [0x5a] })
  })

  it("prefers PCM 7E8 over TCM 7E9 for engine PIDs", () => {
    const parsed = parseMode01Response("7E9 03 41 05 10\r\n7E8 03 41 05 5A\r>", "05")
    expect(parsed).toMatchObject({ quality: "valid", responderId: "7E8", payload: [0x5a] })
    expect(parsed.alternateResponses?.length).toBeGreaterThan(0)
  })

  it("rejects a response for a different PID instead of decoding it as the request", () => {
    const parsed = parseMode01Response("0105\r41 0C 0C 9C\r>", "05")
    expect(parsed.quality).toBe("mismatch")
    expect(parsed.payload).toEqual([])
  })

  it("marks a short RPM frame malformed", () => {
    expect(parseMode01Response("41 0C 0C\r>", "0C").detail).toBe("short_payload")
  })
})

describe("STFT decode", () => {
  it("uses (A-128)×100/128 so 0x80 is 0% and 0xA0 is +25%", () => {
    expect(decodeTrimA(0x80)).toBe(0)
    expect(decodeTrimA(0xa0)).toBe(25)
    expect(decodeTrimA(0x00)).toBe(-100)
    expect(decodeMode01Pid("06", [0x80])[0].value).toBe(0)
    expect(decodeMode01Pid("06", [0xa0])[0].value).toBe(25)
    expect(decodeMode01Pid("06", [0xff])[0].value).toBe(99.2)
    expect((0x80 * 100) / 512).toBe(25)
  })
})

describe("oxygen and fuel system decode", () => {
  it("decodes narrowband voltage as A/200 and the trim byte separately", () => {
    expect(decodeMode01Pid("14", [100, 128])).toEqual([
      { signal: "o2_14_v", value: 0.5, unit: "V" },
      { signal: "o2_14_stft_pct", value: 0, unit: "%" },
    ])
  })

  it("decodes fuel system status from both bytes", () => {
    expect(decodeMode01Pid("03", [0x02, 0x00])[0]).toMatchObject({
      signal: "fuelSystemBank1",
      value: "CL-O2-feedback",
    })
    expect(decodeMode01Pid("03", [0x04, 0x00])[0]).toMatchObject({
      signal: "fuelSystemBank1",
      value: "OL-drive-conditions",
    })
    expect(decodeMode01Pid("03", [0x02, 0x00])[1]).toMatchObject({
      signal: "fuelSystemBank2",
      value: "unused",
    })
  })

  it("decodes wideband measured lambda separately from commanded ratio PID 44", () => {
    expect(decodeMode01Pid("34", [0xff, 0xff, 0x86, 0x60])[0]).toMatchObject({
      signal: "wb_34_meas_equiv_ratio",
      value: 2,
    })
    expect(decodeMode01Pid("44", [0x80, 0x00])[0]).toMatchObject({
      signal: "cmd_equiv_ratio",
    })
  })
})

describe("per-PID schedule", () => {
  it("asks for RPM before a non-priority PID when both are due", () => {
    const entries = [capabilityEntryForPid("0114", "slow"), capabilityEntryForPid("010C", "fast")]
    expect(selectNextPid(entries, {}, 0)?.pid).toBe("010C")
  })

  it("forces a starved slow PID ahead of routine priority traffic", () => {
    const entries = [capabilityEntryForPid("010C", "fast"), capabilityEntryForPid("010B", "medium")]
    const state = {
      "010C": { nextDueAt: 0, consecutiveFailures: 0, lastSuccessAt: 19_500 },
      "010B": { nextDueAt: 0, consecutiveFailures: 0, lastSuccessAt: 0 },
    }
    expect(selectNextPid(entries, state, 20_000)?.pid).toBe("010B")
  })

  it("backs off only after repeated failures and caps the wait", () => {
    expect(backoffIntervalMs(5000, 2)).toBe(5000)
    expect(backoffIntervalMs(5000, 3)).toBe(10000)
    expect(backoffIntervalMs(5000, 8)).toBe(30000)
  })
})

describe("recorder acquisition", () => {
  it("emits snapshots on their own clock and keeps one command in flight", async () => {
    const commands: string[] = []
    let stftHigh = false
    const elm: ElmTransceive = async (command) => {
      commands.push(command)
      switch (command.toUpperCase()) {
        case "ATE0":
        case "ATL0":
        case "ATS1":
        case "ATH1":
          return "OK\r>"
        case "03":
          return "43 00\r>"
        case "07":
          return "NO DATA\r>"
        case "0A":
          return ""
        case "0101":
          return "41 01 00 07 E5 00\r>"
        case "010C":
          return "41 0C 0C 9C\r>"
        case "010D":
          return "41 0D 00\r>"
        case "0105":
          return "0105\r>"
        case "0106":
          stftHigh = !stftHigh
          return stftHigh ? "41 06 80\r>" : "41 06 A0\r>"
        case "0114":
          return "NO DATA\r>"
        default:
          return "NO DATA\r>"
      }
    }
    const registry = {
      vehicleId: "mazda6",
      discoveredAt: "2026-12-09T00:00:00.000Z",
      decoderVersion: "0.4.1",
      bitmapBases: ["00"],
      supported: [
        capabilityEntryForPid("0114", "slow"),
        capabilityEntryForPid("0106", "medium"),
        capabilityEntryForPid("0105", "medium"),
        capabilityEntryForPid("010D", "fast"),
        capabilityEntryForPid("010C", "fast"),
      ],
      unsupportedExplicit: [],
    }
    const session = await startObdRecorderSession(registry, elm)
    const setup = commands.length
    expect(commands.slice(0, 4)).toEqual(["ATE0", "ATL0", "ATS1", "ATH1"])
    expect(commands.slice(4, 8)).toEqual(["03", "07", "0A", "0101"])

    const t0 = session.t0
    await obdRecorderTick(session, elm, undefined, t0)
    expect(commands.slice(setup)).toEqual(["010C"])
    expect(session.record.frames).toHaveLength(1)
    expect(session.record.frames[0].signals.rpm).toMatchObject({ quality: "valid", value: 807 })

    await obdRecorderTick(session, elm, undefined, t0 + 50)
    await obdRecorderTick(session, elm, undefined, t0 + 100)
    expect(commands.slice(setup, setup + 3)).toEqual(["010C", "010D", "0106"])
    expect(session.record.frames).toHaveLength(1)
    expect(session.record.diagnostics.some((event) => event.pid === "0105" && event.detail === "malformed")).toBe(false)

    for (let t = 150; t <= 2000; t += 50) {
      await obdRecorderTick(session, elm, undefined, t0 + t)
    }
    expect(session.record.diagnostics.some((event) => event.detail === "command_echo")).toBe(true)
    const pidCommands = commands.slice(setup)
    expect(session.record.frames.length).toBeLessThan(pidCommands.length / 4)
    expect(session.record.frames.length).toBeGreaterThanOrEqual(3)
    expect(session.record.stftRawVerification?.length).toBeGreaterThan(0)
    for (const sample of session.record.stftRawVerification ?? []) {
      const expected = Math.round((((sample.dataByte - 128) * 100) / 128) * 10) / 10
      expect(sample.decodedPct).toBe(expected)
      expect([0, 25]).toContain(sample.decodedPct)
    }
    const o2Details = session.record.diagnostics.filter((event) => event.pid === "0114").map((event) => event.detail)
    expect(o2Details).toContain("no_data")
    expect(o2Details).not.toContain("unsupported")
  })

  it("keeps an unchanged fresh value valid and marks an old one stale", async () => {
    let rpmOk = true
    const elm: ElmTransceive = async (command) => {
      if (command === "010C" && rpmOk) {
        rpmOk = false
        return "41 0C 0C 9C\r>"
      }
      if (["ATE0", "ATL0", "ATS1", "ATH1"].includes(command)) return "OK\r>"
      if (command === "03") return "43 00\r>"
      return command === "07" ? "NO DATA\r>" : ""
    }
    const session = await startObdRecorderSession(
      {
        vehicleId: "mazda6",
        discoveredAt: "2026-12-09T00:00:00.000Z",
        decoderVersion: "0.4.1",
        bitmapBases: [],
        supported: [capabilityEntryForPid("010C", "fast")],
        unsupportedExplicit: [],
      },
      elm,
    )
    const t0 = session.t0
    const first = await obdRecorderTick(session, elm, undefined, t0)
    expect(first?.signals.rpm.quality).toBe("valid")
    rpmOk = true
    const again = await obdRecorderTick(session, elm, undefined, t0 + 200)
    expect(again).toBeNull()
    const third = await obdRecorderTick(session, elm, undefined, t0 + 650)
    expect(third?.signals.rpm).toMatchObject({ quality: "valid", value: 807 })

    rpmOk = false
    const stale = await obdRecorderTick(session, elm, undefined, t0 + 650 + 2000)
    expect(stale?.signals.rpm.quality).toBe("stale")
    expect(stale?.signals.rpm.value).toBe(807)
  })
})

describe("startup phase", () => {
  const base = {
    rpm: 800,
    speed: 0,
    runtime_s: 12,
    runtimeFresh: true,
    prevRpm: 800,
    elapsed_s: 200,
    prevPhase: "startup" as const,
  }

  it("does not keep startup when runtime is missing or stale", () => {
    expect(detectJourneyPhase({ ...base, runtimeFresh: false })).not.toBe("startup")
    expect(detectJourneyPhase({ ...base, runtime_s: null, runtimeFresh: false })).not.toBe("startup")
  })

  it("lets vehicle speed leave startup even while runtime is under 90s", () => {
    expect(detectJourneyPhase({ ...base, speed: 40, elapsed_s: 10 })).toBe("normal_driving")
  })

  it("enters startup only from a fresh short runtime", () => {
    expect(detectJourneyPhase({ ...base, elapsed_s: 10, prevPhase: "cranking" })).toBe("startup")
  })
})

describe("MAF fuel estimate", () => {
  it("estimates from fresh MAF samples without a warm-idle window", () => {
    const frames = [0, 1, 2].map((second) =>
      frame(second, {
        maf_gs: signal("maf_gs", 10, "valid", new Date(second * 1000).toISOString()),
      }),
    )
    frames.push(
      frame(3, {
        maf_gs: signal("maf_gs", 10, "stale", new Date(0).toISOString()),
      }),
    )
    const fuel = estimateMafFuel(frames)
    expect(fuel.status).toBe("estimated")
    expect(fuel.quality).toBe("good")
    expect(fuel.freshSampleCount).toBe(3)
    expect(fuel.staleExcludedCount).toBe(1)
    expect(fuel.litersTrip).toBe(0.002)
    expect(fuel.assumptions.join(" ")).toContain("14.7")
    expect(fuel.assumptions.join(" ")).toContain("745")
  })

  it("does not report unsupported when hundreds of MAF samples are valid", () => {
    const frames = Array.from({ length: 280 }, (_, i) =>
      frame(i * 0.5, {
        maf_gs: signal("maf_gs", 2.5, "valid", new Date(i * 500).toISOString()),
      }),
    )
    const fuel = estimateMafFuel(frames)
    expect(fuel.status).toBe("estimated")
    expect(fuel.freshSampleCount).toBe(280)
    expect(fuel.litersTrip).toBeGreaterThan(0)
  })

  it("stays unsupported when every MAF value is stale", () => {
    const fuel = estimateMafFuel([
      frame(0, { maf_gs: signal("maf_gs", 10, "stale", "2026-12-09T00:00:00.000Z") }),
    ])
    expect(fuel.status).toBe("unsupported")
    expect(fuel.staleExcludedCount).toBe(1)
  })
})

describe("cold/warm and DTC modes", () => {
  it("classifies missing coolant as unknown", () => {
    expect(thermalState(null)).toBe("unknown")
    expect(thermalState(40)).toBe("cold")
    expect(thermalState(80)).toBe("warming")
    expect(thermalState(90)).toBe("warm")
    const analytics = computeTripAnalytics(
      journey([
        frame(0, {}),
        frame(1, { coolant_c: signal("coolant_c", 40, "valid", "2026-12-09T00:00:01.000Z", "0105") }),
        frame(2, { coolant_c: signal("coolant_c", 80, "valid", "2026-12-09T00:00:02.000Z", "0105") }),
        frame(3, { coolant_c: signal("coolant_c", 20, "stale", "2026-12-09T00:00:00.000Z", "0105") }),
      ]),
    )
    expect(analytics.coldVsWarm).toMatchObject({ coldSampleCount: 1, warmSampleCount: 1, unknownSampleCount: 2 })
    expect(analytics.coldVsWarm?.note).toContain("operating warm")
  })

  it("records each DTC mode separately and does not issue them in parallel", async () => {
    const order: string[] = []
    const elm: ElmTransceive = async (command) => {
      order.push(command)
      if (command === "03") return "43 00\r>"
      if (command === "07") return "NO DATA\r>"
      if (command === "0A") return ""
      if (command === "0101") return "41 01 80 07 00 00\r>"
      return ""
    }
    const snap = await captureDtcSnapshot(elm)
    expect(order).toEqual(["03", "07", "0A", "0101"])
    expect(snap.modes?.stored).toMatchObject({ status: "ok", count: 0 })
    expect(snap.modes?.pending.status).toBe("no_data")
    expect(snap.modes?.permanent).toMatchObject({ status: "timeout", count: 0 })
    expect(snap.modes?.mil).toMatchObject({ status: "ok", milOn: true })
    expect(snap.permanent).toEqual([])
    expect(snap.note).toContain("07:no_data")
    expect(snap.note).toContain("0A:timeout")
    expect(snap.note).not.toContain("03:")
  })
})
