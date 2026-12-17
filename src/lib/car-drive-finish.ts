import type { SupabaseClient } from "@supabase/supabase-js"
import type { CarTrip } from "./car-mock"
import { syncPendingCarTripsToDb } from "./car-db-sync"
import { isClerkSupabaseConfigured } from "./clerk-supabase"
import { carTripExistsInSupabase } from "./car-supabase-trips"
import { clearPendingSync } from "./car-trip-store"
import type { StoredCarTrip } from "./car-trip-store"

export type DriveCloudOutcome =
  | { status: "skipped"; reason: "no_supabase" | "signed_out" }
  | { status: "synced"; verifiedInDb: boolean }
  | { status: "queued"; error: string }
  | { status: "failed"; error: string }

export type DriveFinishOutcome =
  | { ok: false; reason: "too_short" }
  | { ok: true; trip: CarTrip; cloud: DriveCloudOutcome }

type SyncOpts = {
  vehicleId: string
  trip: StoredCarTrip
  clerkUserId: string | null | undefined
  getSupabase: () => SupabaseClient | null
}

const RETRY_MS = [0, 700, 1500]

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms))
}

/** Upload one trip (pending queue) with retries; verify row exists when possible. */
export async function syncTripAfterSave(opts: SyncOpts): Promise<DriveCloudOutcome> {
  if (!isClerkSupabaseConfigured()) {
    return { status: "skipped", reason: "no_supabase" }
  }
  const uid = opts.clerkUserId?.trim()
  if (!uid) {
    return { status: "skipped", reason: "signed_out" }
  }

  let lastError = "Sync failed"

  for (let i = 0; i < RETRY_MS.length; i++) {
    if (RETRY_MS[i] > 0) await sleep(RETRY_MS[i])
    const client = opts.getSupabase()
    if (!client) {
      lastError = "Waiting for sign-in session"
      continue
    }

    const res = await syncPendingCarTripsToDb(opts.vehicleId, {
      clerkUserId: uid,
      getSupabase: opts.getSupabase,
    })

    if (res.ok && res.synced > 0) {
      const verified = await carTripExistsInSupabase(client, uid, opts.vehicleId, opts.trip.id)
      return { status: "synced", verifiedInDb: verified }
    }

    if (res.error) lastError = res.error
    if (res.ok && res.synced === 0) {
      const upsert = await import("./car-supabase-trips").then((m) =>
        m.upsertCarTripToSupabase(client, uid, opts.vehicleId, opts.trip),
      )
      if (upsert.ok) {
        await clearPendingSync(opts.trip.id)
        const verified = await carTripExistsInSupabase(client, uid, opts.vehicleId, opts.trip.id)
        return { status: "synced", verifiedInDb: verified }
      }
      lastError = upsert.error ?? lastError
    }
  }

  const willRetryInBackground = lastError.includes("unavailable") || lastError.includes("session")
  return willRetryInBackground
    ? { status: "queued", error: lastError }
    : { status: "failed", error: lastError }
}

export async function finishSavedDrive(opts: SyncOpts): Promise<DriveFinishOutcome> {
  return {
    ok: true,
    trip: opts.trip,
    cloud: await syncTripAfterSave(opts),
  }
}