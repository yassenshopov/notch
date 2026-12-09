import type { ObdCapabilityEntry, ObdPollTier } from "./car-obd-schema"

export type { ObdPollTier }
import { PID_LABELS } from "./car-obd-decode"

/** Standard Mode 01 PIDs we know how to decode (poll only if bitmap says supported). */
export const POLLABLE_PID_DEFS: { pid: string; tier: ObdPollTier }[] = [
  { pid: "010C", tier: "fast" },
  { pid: "010D", tier: "fast" },
  { pid: "0111", tier: "fast" },
  { pid: "0149", tier: "fast" },
  { pid: "014A", tier: "fast" },
  { pid: "0104", tier: "fast" },
  { pid: "0142", tier: "medium" },
  { pid: "0106", tier: "medium" },
  { pid: "0107", tier: "medium" },
  { pid: "0110", tier: "medium" },
  { pid: "0105", tier: "medium" },
  { pid: "0103", tier: "medium" },
  { pid: "010F", tier: "medium" },
  { pid: "010B", tier: "medium" },
  { pid: "010E", tier: "medium" },
  { pid: "012F", tier: "slow" },
  { pid: "0133", tier: "slow" },
  { pid: "0146", tier: "slow" },
  { pid: "011F", tier: "slow" },
  { pid: "0144", tier: "slow" },
  { pid: "0145", tier: "slow" },
  { pid: "015C", tier: "slow" },
  { pid: "015E", tier: "slow" },
  { pid: "010A", tier: "slow" },
  { pid: "0113", tier: "slow" },
  { pid: "011D", tier: "slow" },
  { pid: "0114", tier: "slow" },
  { pid: "0115", tier: "slow" },
  { pid: "0116", tier: "slow" },
  { pid: "0117", tier: "slow" },
  { pid: "0118", tier: "slow" },
  { pid: "0119", tier: "slow" },
  { pid: "011A", tier: "slow" },
  { pid: "011B", tier: "slow" },
  { pid: "0124", tier: "slow" },
  { pid: "0125", tier: "slow" },
  { pid: "0126", tier: "slow" },
  { pid: "0127", tier: "slow" },
  { pid: "0128", tier: "slow" },
  { pid: "0129", tier: "slow" },
  { pid: "012A", tier: "slow" },
  { pid: "012B", tier: "slow" },
  { pid: "0134", tier: "slow" },
  { pid: "0135", tier: "slow" },
  { pid: "0136", tier: "slow" },
  { pid: "0137", tier: "slow" },
  { pid: "0138", tier: "slow" },
  { pid: "0139", tier: "slow" },
  { pid: "013A", tier: "slow" },
  { pid: "013B", tier: "slow" },
]

export const BITMAP_QUERY_BASES = ["00", "20", "40", "60", "80", "A0", "C0", "E0"] as const

export const TIER_INTERVALS_MS: Record<ObdPollTier, number> = {
  fast: 0,
  medium: 2000,
  slow: 5000,
}

export function capabilityEntryForPid(pid: string, tier: ObdPollTier): ObdCapabilityEntry {
  const hex = pid.replace(/^01/i, "").toUpperCase()
  return {
    pid: pid.length === 4 ? pid : `01${hex.padStart(2, "0")}`,
    label: PID_LABELS[hex] ?? `PID 01${hex}`,
    tier,
  }
}

export function filterPollPlan(supportedPidHex: Set<string>): ObdCapabilityEntry[] {
  return POLLABLE_PID_DEFS.filter((d) => {
    const hex = d.pid.slice(2).toUpperCase()
    return supportedPidHex.has(hex)
  }).map((d) => capabilityEntryForPid(d.pid, d.tier))
}