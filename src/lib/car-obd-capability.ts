import { Preferences } from "@capacitor/preferences"
import seed from "../data/mazda6-obd-capability-seed.json"
import type { ElmTransceive } from "./obd-el"
import { OBD_DECODER_VERSION } from "./obd-j1979"
import type { ObdCapabilityRegistry, ObdSignalQuality } from "./car-obd-schema"
import { bitmapPidsFromPayload, parseMode01Response } from "./car-obd-response"
import {
  BITMAP_QUERY_BASES,
  capabilityEntryForPid,
  filterPollPlan,
  POLLABLE_PID_DEFS,
} from "./car-obd-poll-plan"
import { decodeMode01Pid } from "./car-obd-decode"
import { isMobileNotch } from "./platform/runtime"

const REGISTRY_KEY = "notch.car.obd.capability.v1"

type SeedFile = {
  vehicleId: string
  discoveredAt: string
  supportedPidHex: string[]
  unsupportedExplicit?: string[]
  notes?: string[]
}

export async function loadCapabilityRegistry(vehicleId: string): Promise<ObdCapabilityRegistry | null> {
  if (!isMobileNotch()) return registryFromSeed(vehicleId)
  const { value } = await Preferences.get({ key: `${REGISTRY_KEY}.${vehicleId}` })
  if (!value) return registryFromSeed(vehicleId)
  try {
    return JSON.parse(value) as ObdCapabilityRegistry
  } catch {
    return registryFromSeed(vehicleId)
  }
}

export async function saveCapabilityRegistry(registry: ObdCapabilityRegistry): Promise<void> {
  if (!isMobileNotch()) return
  await Preferences.set({
    key: `${REGISTRY_KEY}.${registry.vehicleId}`,
    value: JSON.stringify(registry),
  })
}

function registryFromSeed(vehicleId: string): ObdCapabilityRegistry | null {
  const s = seed as SeedFile
  if (s.vehicleId !== vehicleId) return null
  const set = new Set(s.supportedPidHex.map((x) => x.toUpperCase()))
  return {
    vehicleId,
    discoveredAt: s.discoveredAt,
    decoderVersion: OBD_DECODER_VERSION,
    bitmapBases: [...BITMAP_QUERY_BASES],
    supported: filterPollPlan(set),
    unsupportedExplicit: (s.unsupportedExplicit ?? []).map((p) => `01${p.toUpperCase()}`),
    notes: s.notes,
  }
}

export async function discoverCapabilityRegistry(
  vehicleId: string,
  elm: ElmTransceive,
): Promise<ObdCapabilityRegistry> {
  const supported = new Set<string>()
  const notes: string[] = []
  const bitmapBases: string[] = []

  for (const base of BITMAP_QUERY_BASES) {
    bitmapBases.push(base)
    const cmd = `01${base}`
    const t0 = Date.now()
    const raw = await elm(cmd, 450)
    const latency = Date.now() - t0
    const parsed = parseMode01Response(raw, base)
    if (parsed.quality !== "valid" || parsed.payload.length < 4) {
      notes.push(`Bitmap 01${base}: ${parsed.quality} (${latency}ms)`)
      continue
    }
    for (const n of bitmapPidsFromPayload(parseInt(base, 16), parsed.payload)) {
      supported.add(n.toString(16).toUpperCase().padStart(2, "0"))
    }
  }

  // Optional probe: confirm decode for pollable PIDs not in bitmap (multi-ECU quirks).
  for (const def of POLLABLE_PID_DEFS) {
    const hex = def.pid.slice(2).toUpperCase()
    if (supported.has(hex)) continue
    const raw = await elm(def.pid, 350)
    const parsed = parseMode01Response(raw, hex)
    if (parsed.quality === "valid" && parsed.payload.length > 0) {
      supported.add(hex)
      notes.push(`01${hex} responded but was not in merged bitmap — included after probe`)
    }
  }

  const registry: ObdCapabilityRegistry = {
    vehicleId,
    discoveredAt: new Date().toISOString(),
    decoderVersion: OBD_DECODER_VERSION,
    bitmapBases,
    supported: filterPollPlan(supported),
    unsupportedExplicit: POLLABLE_PID_DEFS.filter((d) => !supported.has(d.pid.slice(2).toUpperCase())).map(
      (d) => d.pid,
    ),
    notes,
  }

  await saveCapabilityRegistry(registry)
  return registry
}

export function probeQualityFromDecode(
  pid: string,
  quality: ObdSignalQuality,
  payload: number[],
): ObdSignalQuality {
  if (quality !== "valid") return quality
  const hex = pid.replace(/^01/i, "")
  const decoded = decodeMode01Pid(hex, payload)
  if (decoded.every((d) => d.value == null)) return "malformed"
  return "valid"
}

export function tierForPid(registry: ObdCapabilityRegistry, pid: string) {
  return registry.supported.find((e) => e.pid.toUpperCase() === pid.toUpperCase()) ?? capabilityEntryForPid(pid, "slow")
}