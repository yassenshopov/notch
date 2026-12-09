import type { SupabaseClient } from "@supabase/supabase-js"
import { formatSupabaseClerkError, isClerkSupabaseConfigured } from "./clerk-supabase"
import { upsertCarTripToSupabase } from "./car-supabase-trips"
import { clearPendingSync, pendingSyncTripIds, loadStoredTrips } from "./car-trip-store"
import { isMobileNotch } from "./platform/runtime"

export type SyncCarTripsOpts = {
  clerkUserId?: string | null
  getSupabase?: () => SupabaseClient | null
  /** When true, only upload trips marked pending (auto-sync). When false, sync all local trips if none pending. */
  pendingOnly?: boolean
}

/** Upload pending phone trips to Supabase (Clerk JWT + RLS). */
export async function syncCarTripsToDb(
  vehicleId = "mazda6",
  opts?: SyncCarTripsOpts,
): Promise<{ ok: boolean; synced: number; error?: string }> {
  if (!isMobileNotch()) return { ok: false, synced: 0, error: "mobile_only" }

  const clerkUserId = opts?.clerkUserId?.trim()
  if (!clerkUserId) {
    return { ok: false, synced: 0, error: "Sign in with Clerk to sync trips to Supabase" }
  }

  if (!isClerkSupabaseConfigured()) {
    return {
      ok: false,
      synced: 0,
      error:
        "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_* aliases) in .env, then rebuild Android",
    }
  }

  const client = opts?.getSupabase?.() ?? null
  if (!client) {
    return { ok: false, synced: 0, error: "Supabase client unavailable — wait for sign-in" }
  }

  const pending = await pendingSyncTripIds()
  const trips = await loadStoredTrips(vehicleId)
  const pendingOnly = opts?.pendingOnly ?? false
  let toSync = trips.filter((t) => pending.includes(t.id))

  if (!pendingOnly && toSync.length === 0) {
    toSync = trips
  }

  if (toSync.length === 0) {
    if (pendingOnly) return { ok: true, synced: 0 }
    return {
      ok: false,
      synced: 0,
      error: "No trips saved on phone — Start drive, End & save, then Sync",
    }
  }

  let synced = 0
  let lastError = ""

  for (const trip of toSync) {
    const res = await upsertCarTripToSupabase(client, clerkUserId, vehicleId, trip)
    if (res.ok) {
      await clearPendingSync(trip.id)
      synced++
    } else {
      lastError = formatSupabaseClerkError(res.error ?? "upsert_failed")
    }
  }

  if (synced > 0) return { ok: true, synced }
  return { ok: false, synced: 0, error: lastError || "Sync failed" }
}

/** Background upload of trips not yet in Supabase (after save, sign-in, or app resume). */
export function syncPendingCarTripsToDb(
  vehicleId = "mazda6",
  opts?: Omit<SyncCarTripsOpts, "pendingOnly">,
) {
  return syncCarTripsToDb(vehicleId, { ...opts, pendingOnly: true })
}