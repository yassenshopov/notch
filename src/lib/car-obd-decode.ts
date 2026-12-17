/**
 * Mode 01 value decoders for journey recorder — extends obd-j1979.ts.
 * Returns null when bytes are insufficient; never fabricates zero.
 */

import { decodePctA, decodeRpm, decodeTrimA } from "./obd-j1979"

export type DecodedSignal = {
  signal: string
  value: number | string | null
  unit?: string
}

/** SAE J1979 PID 01 03 — enumerated system types (not a bit mask). */
const FUEL_STATUS: Record<number, string> = {
  0: "unused",
  1: "OL-not-all-conditions",
  2: "CL-O2-feedback",
  4: "OL-drive-conditions",
  8: "OL-fault",
  16: "CL-fault",
}

export function decodeFuelSystemByte(byte: number): string {
  return FUEL_STATUS[byte] ?? `0x${byte.toString(16).padStart(2, "0")}`
}

function decodeWidebandEquivRatio(a: number, b: number): number {
  return Math.round(((a * 256 + b) / 32768) * 10000) / 10000
}

function widebandSignals(pid: string, payload: number[]): DecodedSignal[] {
  const a = payload[0] ?? 0
  const b = payload[1] ?? 0
  const ratio = payload.length >= 2 ? decodeWidebandEquivRatio(a, b) : null
  const out: DecodedSignal[] = [
    {
      signal: `wb_${pid}_meas_equiv_ratio`,
      value: ratio,
      unit: "λ",
    },
    // Legacy alias — same measured λ from upstream wideband PID bytes A/B.
    { signal: `wb_${pid}_lambda`, value: ratio },
  ]
  if (payload.length >= 4) {
    out.push({
      signal: `wb_${pid}_current_ma`,
      value: Math.round((((payload[2] * 256 + payload[3]) / 256) - 128) * 10) / 10,
      unit: "mA",
    })
  }
  return out
}

export function decodeMode01Pid(pidHex: string, payload: number[]): DecodedSignal[] {
  const pid = pidHex.toUpperCase().replace(/^01/, "").padStart(2, "0")
  if (!payload.length) return [{ signal: "raw", value: null }]

  const a = payload[0]
  const b = payload[1] ?? 0

  switch (pid) {
    case "03":
      return payload.length >= 2
        ? [
            { signal: "fuelSystemBank1", value: decodeFuelSystemByte(payload[0]) },
            { signal: "fuelSystemBank2", value: decodeFuelSystemByte(payload[1]) },
          ]
        : [{ signal: "fuelSystemBank1", value: null }]
    case "04":
      return [{ signal: "load_pct", value: Math.round(decodePctA(a) * 10) / 10, unit: "%" }]
    case "05":
      return [{ signal: "coolant_c", value: a - 40, unit: "°C" }]
    case "06":
      return [{ signal: "stft_pct", value: Math.round(decodeTrimA(a) * 10) / 10, unit: "%" }]
    case "07":
      return [{ signal: "ltft_pct", value: Math.round(decodeTrimA(a) * 10) / 10, unit: "%" }]
    case "0A":
      return [{ signal: "map_kpa", value: a, unit: "kPa" }]
    case "0B":
      return [{ signal: "map_kpa", value: a, unit: "kPa" }]
    case "0E":
      return [{ signal: "ignition_timing_deg", value: Math.round((a / 2 - 64) * 10) / 10, unit: "° BTDC" }]
    case "0F":
      return [{ signal: "iat_c", value: a - 40, unit: "°C" }]
    case "10":
      return payload.length >= 2
        ? [{ signal: "maf_gs", value: Math.round(((a * 256 + b) / 100) * 100) / 100, unit: "g/s" }]
        : [{ signal: "maf_gs", value: null, unit: "g/s" }]
    case "11":
      return [{ signal: "throttle_pct", value: Math.round(decodePctA(a) * 10) / 10, unit: "%" }]
    case "13":
      return payload.length >= 2
        ? [{ signal: "o2B1S1_config", value: `loc=0x${a.toString(16)} count=${b}` }]
        : [{ signal: "o2B1S1_config", value: null }]
    case "1D":
      return payload.length >= 2
        ? [{ signal: "o2B1S2_config", value: `loc=0x${a.toString(16)} count=${b}` }]
        : [{ signal: "o2B1S2_config", value: null }]
    case "0C":
      return payload.length >= 2
        ? [{ signal: "rpm", value: decodeRpm([a, b]), unit: "rpm" }]
        : [{ signal: "rpm", value: null, unit: "rpm" }]
    case "0D":
      return [{ signal: "speed_kmh", value: a, unit: "km/h" }]
    case "1F":
      return payload.length >= 2
        ? [{ signal: "runtime_s", value: a * 256 + b, unit: "s" }]
        : [{ signal: "runtime_s", value: null, unit: "s" }]
    case "2F":
      return [{ signal: "fuel_level_pct", value: Math.round(decodePctA(a) * 10) / 10, unit: "%" }]
    case "33":
      return [{ signal: "baro_kpa", value: a, unit: "kPa" }]
    case "42":
      return payload.length >= 2
        ? [{ signal: "voltage_v", value: Math.round(((a * 256 + b) / 1000) * 1000) / 1000, unit: "V" }]
        : [{ signal: "voltage_v", value: null, unit: "V" }]
    case "44":
      return payload.length >= 2
        ? [{ signal: "cmd_equiv_ratio", value: Math.round(((a * 256 + b) / 32768) * 10000) / 10000 }]
        : [{ signal: "cmd_equiv_ratio", value: null }]
    case "45":
      return [{ signal: "rel_throttle_pct", value: Math.round(decodePctA(a) * 10) / 10, unit: "%" }]
    case "46":
      return [{ signal: "ambient_c", value: a - 40, unit: "°C" }]
    case "49":
      return [{ signal: "pedal_d_pct", value: Math.round(decodePctA(a) * 10) / 10, unit: "%" }]
    case "4A":
      return [{ signal: "pedal_e_pct", value: Math.round(decodePctA(a) * 10) / 10, unit: "%" }]
    case "5C":
      return [{ signal: "oil_temp_c", value: a - 40, unit: "°C" }]
    case "5E":
      return payload.length >= 2
        ? [{ signal: "fuel_rate_lph", value: Math.round(((a * 256 + b) / 20) * 100) / 100, unit: "L/h" }]
        : [{ signal: "fuel_rate_lph", value: null, unit: "L/h" }]
    default:
      if (pid >= "14" && pid <= "1B") {
        if (!payload.length) return [{ signal: `o2_${pid}_v`, value: null, unit: "V" }]
        const voltage = Math.round((a / 200) * 1000) / 1000
        const out: DecodedSignal[] = [{ signal: `o2_${pid}_v`, value: voltage, unit: "V" }]
        if (payload.length >= 2) {
          out.push({
            signal: `o2_${pid}_stft_pct`,
            value: Math.round(decodeTrimA(b) * 10) / 10,
            unit: "%",
          })
        }
        return out
      }
      if ((pid >= "24" && pid <= "2B") || (pid >= "34" && pid <= "3B")) {
        return widebandSignals(pid, payload)
      }
      return [{ signal: `pid_${pid}_raw`, value: payload.map((x) => x.toString(16).padStart(2, "0")).join(" ") }]
  }
}

export const PID_LABELS: Record<string, string> = {
  "03": "Fuel system status",
  "04": "Engine load",
  "05": "Coolant temp",
  "06": "STFT B1",
  "07": "LTFT B1",
  "0A": "Fuel pressure",
  "0B": "MAP",
  "0C": "RPM",
  "0D": "Speed",
  "0E": "Ignition timing",
  "0F": "IAT",
  "10": "MAF",
  "11": "Throttle",
  "13": "O2 B1S1 config",
  "1D": "O2 B1S2 config",
  "1F": "Runtime since start",
  "2F": "Fuel level",
  "33": "Barometric pressure",
  "42": "Control module voltage",
  "44": "Commanded equiv. ratio",
  "45": "Relative throttle",
  "46": "Ambient temp",
  "49": "Accelerator pedal D",
  "4A": "Accelerator pedal E",
  "5C": "Engine oil temp",
  "5E": "Engine fuel rate",
}