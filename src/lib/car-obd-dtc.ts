import type { ElmTransceive } from "./obd-el"
import type { CarDtcSnapshot, DtcModeResult, DtcModeStatus } from "./car-obd-schema"
import { isCommandEchoOnly, parseMode01Response } from "./car-obd-response"

const TOKEN_RE = /[0-9A-Fa-f]{2}/g

function tokens(raw: string): number[] {
  return raw.match(TOKEN_RE)?.map((token) => parseInt(token, 16)) ?? []
}

function parseDtcs(raw: string, responseByte: number): string[] {
  const data = tokens(raw)
  const codes: string[] = []
  let i = 0
  while (i < data.length) {
    if (data[i] === responseByte && i + 1 < data.length) {
      const count = data[i + 1]
      i += 2
      for (let n = 0; n < count; n++) {
        if (i + 1 >= data.length) break
        const a = data[i]
        const b = data[i + 1]
        i += 2
        if (a === 0 && b === 0) continue
        const family = ["P", "C", "B", "U"][(a >> 6) & 3]
        codes.push(`${family}${(a >> 4) & 3}${(a & 0xf).toString(16).toUpperCase()}${b.toString(16).toUpperCase().padStart(2, "0")}`)
      }
      continue
    }
    i++
  }
  return codes
}

export function classifyDtcResponse(raw: string, command: string, responseByte: number): DtcModeResult {
  const mode = command.toUpperCase() as DtcModeResult["mode"]
  const clip = raw.length > 500 ? raw.slice(0, 500) : raw
  const base = { mode, raw: clip, count: 0 }

  if (!raw.trim() || isCommandEchoOnly(raw, command)) {
    return { ...base, status: "timeout", detail: raw.trim() ? "command_echo" : "timeout" }
  }
  if (/NO DATA|UNABLE TO CONNECT|CAN ERROR|BUS INIT/i.test(raw)) {
    return { ...base, status: "no_data", detail: "no_data" }
  }
  if (raw.includes("?") || /\bERROR\b/i.test(raw)) {
    return { ...base, status: "error", detail: "adapter_error" }
  }
  if (!tokens(raw).includes(responseByte)) {
    return { ...base, status: "malformed", detail: "no_mode_frame" }
  }
  const codes = parseDtcs(raw, responseByte)
  return { ...base, status: "ok" satisfies DtcModeStatus, count: codes.length }
}

function modeRaw(elm: ElmTransceive, mode: string, waitMs: number): Promise<string> {
  return elm(mode, waitMs).catch(() => "")
}

export async function captureDtcSnapshot(elm: ElmTransceive): Promise<CarDtcSnapshot> {
  const capturedAt = new Date().toISOString()
  const storedRaw = await modeRaw(elm, "03", 800)
  const pendingRaw = await modeRaw(elm, "07", 800)
  const permRaw = await modeRaw(elm, "0A", 800)
  const milRaw = await modeRaw(elm, "0101", 600)

  const storedMode = classifyDtcResponse(storedRaw, "03", 0x43)
  const pendingMode = classifyDtcResponse(pendingRaw, "07", 0x47)
  const permanentMode = classifyDtcResponse(permRaw, "0A", 0x4a)
  const milParsed = parseMode01Response(milRaw, "01")
  const milOn = milParsed.quality === "valid" ? ((milParsed.payload[0] ?? 0) & 0x80) !== 0 : null
  const milMode: DtcModeResult = {
    mode: "0101",
    status: milParsed.quality === "valid" ? "ok" : milParsed.quality === "no_data" ? "no_data" : milParsed.quality === "timeout" ? "timeout" : "malformed",
    milOn,
    detail: milParsed.detail,
    raw: milRaw.length > 500 ? milRaw.slice(0, 500) : milRaw,
  }

  const failures = [
    ["03", storedMode.status],
    ["07", pendingMode.status],
    ["0A", permanentMode.status],
    ["0101", milMode.status],
  ].filter(([, status]) => status !== "ok")

  return {
    capturedAt,
    milOn,
    stored: storedMode.status === "ok" ? parseDtcs(storedRaw, 0x43) : [],
    pending: pendingMode.status === "ok" ? parseDtcs(pendingRaw, 0x47) : [],
    permanent: permanentMode.status === "ok" ? parseDtcs(permRaw, 0x4a) : [],
    modes: {
      stored: storedMode,
      pending: pendingMode,
      permanent: permanentMode,
      mil: milMode,
    },
    raw: { mode03: storedRaw, mode07: pendingRaw, mode0A: permRaw, pid0101: milRaw },
    note: failures.length
      ? failures.map(([mode, status]) => `${mode}:${status}`).join("; ")
      : undefined,
  }
}

/** Mode 02 freeze frame — only when stored DTCs exist; may return empty. */
export async function captureFreezeFrames(elm: ElmTransceive, storedCount: number): Promise<unknown[]> {
  if (storedCount <= 0) return []
  const frames: unknown[] = []
  for (let i = 0; i < Math.min(storedCount, 3); i++) {
    const raw = await elm(`020${i}`, 900)
    if (!raw.trim() || /NO DATA/i.test(raw)) continue
    frames.push({ index: i, raw })
  }
  return frames
}
