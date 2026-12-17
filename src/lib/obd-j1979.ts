/** SAE J1979 decoders for Notch Garage — mirrors scripts/obd_lib/decoder.py */

export const OBD_DECODER_VERSION = "0.4.1"

export type ReadinessMonitorState = "supported" | "complete" | "incomplete" | "unsupported" | "unknown"

export type Pid01Readiness = {
  milOn: boolean
  storedDtcCount: number
  compressionIgnition: boolean
  ignitionType: string
  rawBytes: { A: string; B: string; C: string; D: string }
  continuousCompleteSinceClear: string[]
  continuousIncompleteSinceClear: string[]
  nonContinuousSupported: string[]
  nonContinuousIncomplete: string[]
  nonContinuousUnsupported: string[]
}

const CONTINUOUS_SPARK: [number, string][] = [
  [6, "Misfire"],
  [5, "Fuel system"],
  [4, "Comprehensive component"],
]

const SPARK_NON_CONTINUOUS_ALL = [
  "Catalyst",
  "Heated catalyst",
  "Evaporative system",
  "Secondary air",
  "A/C refrigerant",
  "O2 sensor",
  "O2 sensor heater",
  "EGR and/or VVT",
]

function sparkBContinuousComplete(b: number): string[] {
  const complete = CONTINUOUS_SPARK.filter(([bit]) => b & (1 << bit)).map(([, n]) => n)
  if (!complete.length && !(b & 0x80) && (b & 0x07) === 0x07 && !(b & 0x78)) {
    return ["Misfire", "Fuel system", "Comprehensive component"]
  }
  return complete
}

function sparkBNonContinuousSupported(b: number): string[] {
  const out: string[] = []
  if (b & (1 << 3)) out.push("Catalyst")
  const quirk = !(b & 0x80) && (b & 0x07) === 0x07 && !(b & 0x78)
  if (!quirk) {
    for (const [bit, name] of [
      [2, "Heated catalyst"],
      [1, "Evaporative system"],
      [0, "Secondary air"],
    ] as [number, string][]) {
      if (b & (1 << bit)) out.push(name)
    }
  }
  return out
}

function sparkCSupported(c: number): string[] {
  const labels: [number, string][] = [
    [7, "A/C refrigerant"],
    [6, "O2 sensor"],
    [5, "O2 sensor heater"],
    [4, "EGR and/or VVT"],
    [0, "Catalyst"],
  ]
  return labels.filter(([bit]) => c & (1 << bit)).map(([, n]) => n)
}

function sparkDIncomplete(d: number, c: number, b: number): string[] {
  const incomplete: string[] = []
  const bMap: [number, string][] = [
    [3, "Catalyst"],
    [2, "Heated catalyst"],
    [1, "Evaporative system"],
    [0, "Secondary air"],
  ]
  const cMap: [number, string][] = [
    [7, "A/C refrigerant"],
    [6, "O2 sensor"],
    [5, "O2 sensor heater"],
    [4, "EGR and/or VVT"],
    [0, "Catalyst"],
  ]
  for (const [bit, name] of bMap) {
    if ((b & (1 << bit)) && (d & (1 << bit))) incomplete.push(name)
  }
  for (const [bit, name] of cMap) {
    if ((c & (1 << bit)) && (d & (1 << bit))) incomplete.push(name)
  }
  return incomplete
}

export function decodePid01(bytes: number[]): Pid01Readiness {
  const a = bytes[0] ?? 0
  const b = bytes[1] ?? 0
  const c = bytes[2] ?? 0
  const d = bytes[3] ?? 0
  const compression = Boolean(b & 0x80)
  const supportedB = compression ? [] : sparkBNonContinuousSupported(b)
  const supportedC = compression ? [] : sparkCSupported(c)
  const allSupported = new Set([...supportedB, ...supportedC])
  const incomplete = compression ? [] : sparkDIncomplete(d, c, b)

  return {
    milOn: Boolean(a & 0x80),
    storedDtcCount: a & 0x7f,
    compressionIgnition: compression,
    ignitionType: compression ? "Compression (diesel)" : "Spark (gasoline)",
    rawBytes: { A: a.toString(16).padStart(2, "0"), B: b.toString(16).padStart(2, "0"), C: c.toString(16).padStart(2, "0"), D: d.toString(16).padStart(2, "0") },
    continuousCompleteSinceClear: compression ? [] : sparkBContinuousComplete(b),
    continuousIncompleteSinceClear:
      compression
        ? []
        : !(b & 0x80) && (b & 0x07) === 0x07 && !(b & 0x78)
          ? []
          : CONTINUOUS_SPARK.filter(([bit]) => !(b & (1 << bit))).map(([, n]) => n),
    nonContinuousSupported: [...allSupported].sort(),
    nonContinuousIncomplete: incomplete,
    nonContinuousUnsupported: SPARK_NON_CONTINUOUS_ALL.filter((m) => !allSupported.has(m)),
  }
}

export function decodeRpm(bytes: [number, number]): number {
  return (bytes[0] * 256 + bytes[1]) / 4
}

export function decodePctA(a: number): number {
  return (a * 100) / 255
}

/** SAE J1979 fuel trim percent: (A − 128) × 100 / 128. Byte 0x80 is 0%, byte 0xA0 is +25%. */
export function decodeTrimA(a: number): number {
  return ((a - 128) * 100) / 128
}