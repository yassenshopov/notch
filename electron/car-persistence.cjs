/** Postgres upsert/list for mobile-logged vehicle trips (service `pg`; prefer Supabase API when signed in). */
async function upsertVehicleTrip(vehicleId, trip, { clerkUserId = "" } = {}) {
  const db = require("./db.cjs")
  const sql = db.getSql()
  if (!sql) return { ok: false, error: "database_not_configured" }

  const tripId = trip.id
  const startedAt = trip.startedAt ?? null
  const payloadJson = JSON.stringify(trip)

  await sql`
    INSERT INTO car_vehicle_trips (clerk_user_id, vehicle_id, trip_id, payload, started_at)
    VALUES (${clerkUserId}, ${vehicleId}, ${tripId}, ${payloadJson}::jsonb, ${startedAt})
    ON CONFLICT (clerk_user_id, vehicle_id, trip_id)
    DO UPDATE SET
      payload = EXCLUDED.payload,
      started_at = EXCLUDED.started_at,
      updated_at = now()
  `
  return { ok: true, tripId }
}

async function listVehicleTrips(vehicleId, { limit = 50, clerkUserId = "" } = {}) {
  const db = require("./db.cjs")
  const sql = db.getSql()
  if (!sql) return []

  const rows = await sql`
    SELECT trip_id, payload, started_at
    FROM car_vehicle_trips
    WHERE vehicle_id = ${vehicleId}
      AND clerk_user_id = ${clerkUserId}
    ORDER BY started_at DESC NULLS LAST
    LIMIT ${limit}
  `
  return (rows || []).map((r) => ({
    tripId: r.trip_id,
    startedAt: r.started_at,
    payload: typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload,
  }))
}

module.exports = {
  upsertVehicleTrip,
  listVehicleTrips,
}