import type { SupabaseClient } from "@supabase/supabase-js"
import type { CarTrip } from "./car-mock"
import type { StoredCarTrip } from "./car-trip-store"
import { formatSupabaseClerkError } from "./clerk-supabase"

export function sanitizeTripForUpload(trip: StoredCarTrip) {
  return {
    id: trip.id,
    title: trip.title,
    status: trip.status,
    startedAt: trip.startedAt,
    endedAt: trip.endedAt,
    distanceKm: trip.distanceKm,
    durationMin: trip.durationMin,
    from: trip.from,
    to: trip.to,
    peakSpeedKmh: trip.peakSpeedKmh,
    peakRpm: trip.peakRpm,
    route: trip.route,
    telemetry: trip.telemetry,
    obdRecord: trip.obdRecord,
    gpsPath: trip.gpsPath,
  }
}

function tripFromPayload(raw: unknown): CarTrip | null {
  if (!raw || typeof raw !== "object") return null
  const p = raw as CarTrip
  if (!p.id || !p.startedAt) return null
  return p
}

export async function listCarTripsFromSupabase(
  client: SupabaseClient,
  clerkUserId: string,
  vehicleId: string,
  { limit = 100 } = {},
): Promise<{ trips: CarTrip[]; error?: string }> {
  const { data, error } = await client
    .from("car_vehicle_trips")
    .select("payload, trip_id, started_at, clerk_user_id")
    .eq("clerk_user_id", clerkUserId)
    .eq("vehicle_id", vehicleId)
    .order("started_at", { ascending: false })
    .limit(limit)

  if (error) {
    return { trips: [], error: formatSupabaseClerkError(error.message) }
  }

  const trips = (data ?? [])
    .map((row) => tripFromPayload(row.payload))
    .filter((t): t is CarTrip => t != null)

  return { trips }
}

export async function upsertCarTripToSupabase(
  client: SupabaseClient,
  clerkUserId: string,
  vehicleId: string,
  trip: StoredCarTrip,
): Promise<{ ok: boolean; error?: string }> {
  const payload = sanitizeTripForUpload(trip)
  const { error } = await client.from("car_vehicle_trips").upsert(
    {
      clerk_user_id: clerkUserId,
      vehicle_id: vehicleId,
      trip_id: trip.id,
      payload,
      started_at: trip.startedAt ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "clerk_user_id,vehicle_id,trip_id" },
  )

  if (error) return { ok: false, error: formatSupabaseClerkError(error.message) }
  return { ok: true }
}

export async function carTripExistsInSupabase(
  client: SupabaseClient,
  clerkUserId: string,
  vehicleId: string,
  tripId: string,
): Promise<boolean> {
  const { data, error } = await client
    .from("car_vehicle_trips")
    .select("trip_id")
    .eq("clerk_user_id", clerkUserId)
    .eq("vehicle_id", vehicleId)
    .eq("trip_id", tripId)
    .maybeSingle()
  if (error) return false
  return Boolean(data?.trip_id)
}