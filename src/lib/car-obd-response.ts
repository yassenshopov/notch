/** Classify ELM327 serial text for one Mode 01 request. */

import type { ObdSignalQuality } from "./car-obd-schema"

export type ParsedMode01Payload = {
  quality: ObdSignalQuality
  responderId: string | null
  payload: number[]
  rawSerial: string
  /** Why a non-valid result was classified. `command_echo` is not a malformed ECU frame. */
  detail?: string
  /** Additional ECU frames preserved when ATH1 headers expose more than one responder. */
  alternateResponses?: Mode01FrameHit[]
}

export type Mode01FrameHit = {
  responderId: string | null
  payload: number[]
  rawLine: string
}

/** PCM engine responses for Mazda-style CAN (7E8 = ECM; 7E9+ are other controllers). */
export const PREFERRED_ENGINE_PCM_RESPONDERS = ["7E8"] as const

const NON_ENGINE_RESPONDERS = new Set(["7E9", "7EA", "7EB", "7EC", "7ED", "7EE", "7EF"])

const TOKEN_RE = /[0-9A-Fa-f]{2}/g

const PAYLOAD_LENGTH: Record<string, number> = {
  "01": 4,
  "03": 2,
  "04": 1,
  "05": 1,
  "06": 1,
  "07": 1,
  "0A": 1,
  "0B": 1,
  "0C": 2,
  "0D": 1,
  "0E": 1,
  "0F": 1,
  "10": 2,
  "11": 1,
  "13": 1,
  "1D": 1,
  "1F": 2,
  "2F": 1,
  "33": 1,
  "42": 2,
  "44": 2,
  "45": 1,
  "46": 1,
  "49": 1,
  "4A": 1,
  "5C": 1,
  "5E": 2,
}

export function normalizeMode01Pid(pidHex: string): string {
  const compact = pidHex.replace(/\s+/g, "").toUpperCase()
  if (compact.startsWith("01") && compact.length === 4) return compact.slice(2)
  return compact.padStart(2, "0")
}

export function mode01PayloadLength(pidHex: string): number | null {
  const pid = normalizeMode01Pid(pidHex)
  if (PAYLOAD_LENGTH[pid] != null) return PAYLOAD_LENGTH[pid]
  if ((pid >= "14" && pid <= "1B") || (pid >= "24" && pid <= "2B") || (pid >= "34" && pid <= "3B")) {
    return pid >= "24" ? 4 : 2
  }
  if (["00", "20", "40", "60", "80", "A0", "C0", "E0"].includes(pid)) return 4
  return null
}

function tokensFromLine(line: string): number[] {
  const matches = line.match(TOKEN_RE)
  if (!matches) return []
  return matches.map((token) => parseInt(token, 16))
}

/** Header form `7E8 03 41 05 5A`. A middle field above 8 is data, not a PCI length (it used to swallow `41`). */
function hexBody(line: string): { body: string; responderId: string | null } {
  const can = line.trim().match(/^([0-9A-F]{3,8})\s+(\d+)\s+(.+)$/i)
  if (!can) return { body: line, responderId: null }
  const count = Number(can[2])
  if (!Number.isFinite(count) || count < 1 || count > 8) return { body: line, responderId: null }
  return { body: can[3], responderId: can[1].toUpperCase() }
}

export function isCommandEchoOnly(raw: string, command: string): boolean {
  const cmd = command.replace(/[^0-9A-Fa-f]/g, "").toUpperCase()
  if (!cmd) return false
  const lines = raw
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.replace(/>/g, "").trim())
    .filter((line) => line.length > 0)
  if (!lines.length) return false
  return lines.every((line) => line.replace(/[^0-9A-Fa-f]/g, "").toUpperCase() === cmd)
}

function mode01Command(pid: string): string {
  return `01${pid}`
}

export function extractMode01Hits(raw: string, pidHex: string): Mode01FrameHit[] {
  const pid = normalizeMode01Pid(pidHex)
  const pidValue = parseInt(pid, 16)
  const command = mode01Command(pid)
  const expected = mode01PayloadLength(pid)
  const hits: Mode01FrameHit[] = []
  const lines = raw.replace(/\r/g, "\n").split("\n")

  for (const line of lines) {
    const stripped = line.replace(/>/g, "").trim()
    if (!stripped) continue
    if (stripped.replace(/[^0-9A-Fa-f]/g, "").toUpperCase() === command) continue

    const headed = hexBody(stripped)
    const tokens = tokensFromLine(headed.body)
    for (let i = 0; i < tokens.length - 1; i++) {
      if (tokens[i] !== 0x41 || tokens[i + 1] !== pidValue) continue
      const available = tokens.slice(i + 2)
      if (expected != null && available.length < expected) continue
      const payload = expected != null ? available.slice(0, expected) : available.slice(0, 8)
      hits.push({
        responderId: headed.responderId,
        payload,
        rawLine: stripped,
      })
      break
    }
  }
  return hits
}

function pickEngineHit(hits: Mode01FrameHit[]): { primary: Mode01FrameHit | null; alternates: Mode01FrameHit[] } {
  if (!hits.length) return { primary: null, alternates: [] }
  const engineHits = hits.filter((hit) => !hit.responderId || !NON_ENGINE_RESPONDERS.has(hit.responderId.toUpperCase()))
  if (!engineHits.length) return { primary: null, alternates: hits }

  for (const prefer of PREFERRED_ENGINE_PCM_RESPONDERS) {
    const match = engineHits.find((hit) => hit.responderId?.toUpperCase() === prefer)
    if (match) {
      const alternates = hits.filter((hit) => hit !== match)
      return { primary: match, alternates }
    }
  }
  const primary = engineHits[0]
  const alternates = hits.filter((hit) => hit !== primary)
  return { primary, alternates }
}

/** Extract the payload that belongs to this request. A `41` for a different PID is a mismatch, not a decode. */
export function parseMode01Response(raw: string, pidHex: string): ParsedMode01Payload {
  const pid = normalizeMode01Pid(pidHex)
  const pidValue = parseInt(pid, 16)
  const command = mode01Command(pid)
  const expected = mode01PayloadLength(pid)
  const trimmed = raw.trim()

  if (!trimmed) {
    return { quality: "timeout", responderId: null, payload: [], rawSerial: raw, detail: "timeout" }
  }

  let mismatchedPid: number | null = null
  const lines = raw.replace(/\r/g, "\n").split("\n")

  for (const line of lines) {
    const stripped = line.replace(/>/g, "").trim()
    if (!stripped) continue
    if (stripped.replace(/[^0-9A-Fa-f]/g, "").toUpperCase() === command) continue

    const headed = hexBody(stripped)
    const tokens = tokensFromLine(headed.body)
    for (let i = 0; i < tokens.length - 1; i++) {
      if (tokens[i] !== 0x41) continue
      if (tokens[i + 1] !== pidValue) {
        if (mismatchedPid == null) mismatchedPid = tokens[i + 1]
        continue
      }
      const available = tokens.slice(i + 2)
      if (expected != null && available.length < expected) {
        return {
          quality: "malformed",
          responderId: headed.responderId,
          payload: available,
          rawSerial: raw,
          detail: "short_payload",
        }
      }
    }
  }

  const hits = extractMode01Hits(raw, pidHex)
  const { primary, alternates } = pickEngineHit(hits)
  if (primary) {
    if (hits.length > 1 && hits.some((hit) => hit.responderId && NON_ENGINE_RESPONDERS.has(hit.responderId.toUpperCase()))) {
      return {
        quality: "valid",
        responderId: primary.responderId,
        payload: primary.payload,
        rawSerial: raw,
        alternateResponses: alternates.length ? alternates : hits.filter((hit) => hit !== primary),
      }
    }
    return {
      quality: "valid",
      responderId: primary.responderId,
      payload: primary.payload,
      rawSerial: raw,
      alternateResponses: alternates.length ? alternates : undefined,
    }
  }
  if (hits.length && hits.every((hit) => hit.responderId && NON_ENGINE_RESPONDERS.has(hit.responderId.toUpperCase()))) {
    return {
      quality: "mismatch",
      responderId: hits[0].responderId,
      payload: [],
      rawSerial: raw,
      detail: "non_engine_responder",
      alternateResponses: hits,
    }
  }

  const upper = raw.toUpperCase()
  if (
    upper.includes("NO DATA") ||
    upper.includes("UNABLE TO CONNECT") ||
    upper.includes("CAN ERROR") ||
    upper.includes("BUS INIT")
  ) {
    return { quality: "no_data", responderId: null, payload: [], rawSerial: raw, detail: "no_data" }
  }
  if (isCommandEchoOnly(raw, command)) {
    return { quality: "timeout", responderId: null, payload: [], rawSerial: raw, detail: "command_echo" }
  }
  if (upper.includes("SEARCHING")) {
    return { quality: "timeout", responderId: null, payload: [], rawSerial: raw, detail: "searching" }
  }
  if (mismatchedPid != null) {
    return {
      quality: "mismatch",
      responderId: null,
      payload: [],
      rawSerial: raw,
      detail: `response_pid_${mismatchedPid.toString(16).padStart(2, "0")}`,
    }
  }
  if (upper.includes("ERROR") || raw.includes("?")) {
    return { quality: "malformed", responderId: null, payload: [], rawSerial: raw, detail: "adapter_error" }
  }
  return { quality: "malformed", responderId: null, payload: [], rawSerial: raw, detail: "no_mode01_frame" }
}

export function bitmapPidsFromPayload(base: number, data: number[]): number[] {
  const out: number[] = []
  for (let j = 0; j < Math.min(4, data.length); j++) {
    const b = data[j]
    for (let bit = 0; bit < 8; bit++) {
      if (b & (1 << (7 - bit))) {
        const pid = base + 1 + j * 8 + bit
        if (pid <= 0xff) out.push(pid)
      }
    }
  }
  return out
}
