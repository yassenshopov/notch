const clerkSession = require("./clerk-session.cjs")
const { createClient } = require("@supabase/supabase-js")

function envUrl() {
  return String(
    process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      "",
  ).trim()
}

function envPublishableKey() {
  return String(
    process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      "",
  ).trim()
}

function canUse() {
  const url = envUrl()
  const key = envPublishableKey()
  return Boolean(url && key && clerkSession.isActive())
}

function client() {
  if (!canUse()) return null
  const { token } = clerkSession.getSession()
  return createClient(envUrl(), envPublishableKey(), {
    accessToken: async () => token,
  })
}

async function listVehicleTrips(vehicleId, { limit = 100 } = {}) {
  const sb = client()
  const { userId } = clerkSession.getSession()
  if (!sb || !userId) return null

  const { data, error } = await sb
    .from("car_vehicle_trips")
    .select("payload")
    .eq("clerk_user_id", userId)
    .eq("vehicle_id", vehicleId)
    .order("started_at", { ascending: false })
    .limit(limit)

  if (error) {
    console.warn("[notch] supabase car list:", error.message)
    return null
  }

  return (data || [])
    .map((row) => (typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload))
    .filter(Boolean)
}

async function upsertVehicleTrip(vehicleId, trip) {
  const sb = client()
  const { userId } = clerkSession.getSession()
  if (!sb || !userId) return { ok: false, error: "not_authenticated" }

  const payload = { ...trip }
  delete payload.vehicleId

  const { error } = await sb.from("car_vehicle_trips").upsert(
    {
      clerk_user_id: userId,
      vehicle_id: vehicleId,
      trip_id: trip.id,
      payload,
      started_at: trip.startedAt ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "clerk_user_id,vehicle_id,trip_id" },
  )

  if (error) {
    console.warn("[notch] supabase car upsert:", error.message)
    return { ok: false, error: error.message }
  }
  return { ok: true, tripId: trip.id }
}

module.exports = {
  canUse,
  listVehicleTrips,
  upsertVehicleTrip,
}