import { describe, expect, it } from "vitest"
import { decodePid01, decodeTrimA, OBD_DECODER_VERSION } from "../../src/lib/obd-j1979"

describe("obd-j1979 decoders", () => {
  it("exports a stable decoder version", () => {
    expect(OBD_DECODER_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it("decodes STFT trim percentage", () => {
    expect(decodeTrimA(128)).toBe(0)
    expect(decodeTrimA(138)).toBeCloseTo(7.8125, 3)
  })

  it("parses PID 01 readiness bytes", () => {
    const readiness = decodePid01([0x07, 0x65, 0x01, 0x00])
    expect(readiness.milOn).toBe(false)
    expect(readiness.compressionIgnition).toBe(false)
    expect(readiness.rawBytes.A).toBe("07")
    expect(readiness.storedDtcCount).toBe(7)
    expect(readiness.continuousCompleteSinceClear.length).toBeGreaterThan(0)
  })
})