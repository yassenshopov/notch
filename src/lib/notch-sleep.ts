import type { SupabaseClient } from "@supabase/supabase-js"
import { formatSupabaseClerkError } from "./clerk-supabase"

export type SleepSession = {
  id: string
  sleepStart: string
  sleepEnd: string
  deepPct: number
  lightPct: number
  remPct: number
  createdAt: string
  updatedAt: string
}

export type UpsertSleepSessionInput = {
  sleepStart: string
  sleepEnd: string
  deepPct: number
  lightPct: number
  remPct: number
}

type SleepRow = {
  id: string
  sleep_start: string
  sleep_end: string
  deep_pct: number
  light_pct: number
  rem_pct: number
  created_at: string
  updated_at: string
}

const SELECT =
  "id, sleep_start, sleep_end, deep_pct, light_pct, rem_pct, created_at, updated_at"

function mapRow(row: SleepRow): SleepSession {
  return {
    id: row.id,
    sleepStart: row.sleep_start,
    sleepEnd: row.sleep_end,
    deepPct: Number(row.deep_pct),
    lightPct: Number(row.light_pct),
    remPct: Number(row.rem_pct),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function roundPct(n: number) {
  return Math.round(n * 10) / 10
}

export const SLEEP_STAGE_SUM_TARGET = 100
export const SLEEP_STAGE_SUM_TOLERANCE = 0.05

export function sleepStagePercentTotal(
  input: Pick<UpsertSleepSessionInput, "deepPct" | "lightPct" | "remPct">,
): number {
  return roundPct(input.deepPct + input.lightPct + input.remPct)
}

export function isSleepStageSumValid(
  total = SLEEP_STAGE_SUM_TARGET,
  target = SLEEP_STAGE_SUM_TARGET,
): boolean {
  return Math.abs(total - target) <= SLEEP_STAGE_SUM_TOLERANCE
}

export function validateSleepSessionInput(input: UpsertSleepSessionInput): string | null {
  const start = new Date(input.sleepStart).getTime()
  const end = new Date(input.sleepEnd).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return "Start and end times must be valid"
  }
  if (end <= start) return "Wake time must be after bedtime"
  for (const [label, v] of [
    ["Deep", input.deepPct],
    ["Light", input.lightPct],
    ["REM", input.remPct],
  ] as const) {
    if (!Number.isFinite(v) || v < 0 || v > 100) {
      return `${label} sleep must be between 0 and 100%`
    }
  }
  const sum = sleepStagePercentTotal(input)
  if (!isSleepStageSumValid(sum)) {
    if (sum > SLEEP_STAGE_SUM_TARGET) {
      return `Deep, light, and REM must add up to 100% (currently ${sum.toFixed(1)}%)`
    }
    return `Deep, light, and REM must add up to 100% (currently ${sum.toFixed(1)}%, ${(SLEEP_STAGE_SUM_TARGET - sum).toFixed(1)}% unassigned)`
  }
  return null
}

function payload(input: UpsertSleepSessionInput) {
  return {
    sleep_start: new Date(input.sleepStart).toISOString(),
    sleep_end: new Date(input.sleepEnd).toISOString(),
    deep_pct: roundPct(input.deepPct),
    light_pct: roundPct(input.lightPct),
    rem_pct: roundPct(input.remPct),
  }
}

export async function listSleepSessions(
  client: SupabaseClient,
  clerkUserId: string,
  limit = 90,
): Promise<{ sessions: SleepSession[]; error?: string }> {
  const { data, error } = await client
    .from("notch_sleep_sessions")
    .select(SELECT)
    .eq("clerk_user_id", clerkUserId)
    .order("sleep_end", { ascending: false })
    .limit(limit)

  if (error) {
    return { sessions: [], error: formatSupabaseClerkError(error.message) }
  }
  return { sessions: ((data ?? []) as SleepRow[]).map(mapRow) }
}

export async function createSleepSession(
  client: SupabaseClient,
  clerkUserId: string,
  input: UpsertSleepSessionInput,
): Promise<{ session: SleepSession | null; error?: string }> {
  const validation = validateSleepSessionInput(input)
  if (validation) return { session: null, error: validation }

  const { data, error } = await client
    .from("notch_sleep_sessions")
    .insert({
      clerk_user_id: clerkUserId,
      ...payload(input),
    })
    .select(SELECT)
    .single()

  if (error) {
    return { session: null, error: formatSupabaseClerkError(error.message) }
  }
  return { session: mapRow(data as SleepRow) }
}

export async function updateSleepSession(
  client: SupabaseClient,
  clerkUserId: string,
  sessionId: string,
  input: UpsertSleepSessionInput,
): Promise<{ session: SleepSession | null; error?: string }> {
  const validation = validateSleepSessionInput(input)
  if (validation) return { session: null, error: validation }

  const { data, error } = await client
    .from("notch_sleep_sessions")
    .update({
      ...payload(input),
      updated_at: new Date().toISOString(),
    })
    .eq("clerk_user_id", clerkUserId)
    .eq("id", sessionId)
    .select(SELECT)
    .single()

  if (error) {
    return { session: null, error: formatSupabaseClerkError(error.message) }
  }
  return { session: mapRow(data as SleepRow) }
}

export async function deleteSleepSession(
  client: SupabaseClient,
  clerkUserId: string,
  sessionId: string,
): Promise<{ error?: string }> {
  const { error } = await client
    .from("notch_sleep_sessions")
    .delete()
    .eq("clerk_user_id", clerkUserId)
    .eq("id", sessionId)

  if (error) return { error: formatSupabaseClerkError(error.message) }
  return {}
}