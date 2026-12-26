import type { CarTrip } from "./car-mock"
import type { ObdTripAnalytics } from "./car-obd-schema"
import { finalizeJourneyRecord } from "./car-obd-analytics"

export type CarTripTrendPoint = {
  tripId: string
  startedAt: string
  distanceKm: number
  durationMin: number
  fuelLiters: number | null
  litersPer100Km: number | null
  avgSpeedKmh: number | null
}

export type CarTripTrendSummary = {
  tripCount: number
  totalDistanceKm: number
  totalFuelLiters: number | null
  avgLitersPer100Km: number | null
  points: CarTripTrendPoint[]
  note: string | null
}

function tripAnalytics(trip: CarTrip): ObdTripAnalytics | null {
  if (!trip.obdRecord) return null
  const rec = trip.obdRecord.analytics ? trip.obdRecord : finalizeJourneyRecord(trip.obdRecord)
  return rec.analytics ?? null
}

function litersPer100(fuelLiters: number | null, distanceKm: number): number | null {
  if (fuelLiters == null || distanceKm < 0.5) return null
  return Math.round((fuelLiters / distanceKm) * 100 * 10) / 10
}

export function summarizeCarTripTrends(trips: CarTrip[], limit = 12): CarTripTrendSummary {
  const completed = trips
    .filter((t) => t.status === "completed" || t.endedAt)
    .slice()
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, limit)

  const points: CarTripTrendPoint[] = []
  let totalDistanceKm = 0
  let fuelSum = 0
  let fuelSamples = 0
  let efficiencyWeighted = 0
  let efficiencyWeight = 0

  for (const trip of completed) {
    const analytics = tripAnalytics(trip)
    const fuelLiters = analytics?.fuelEstimate?.litersTrip ?? null
    const litersPer100Km = litersPer100(fuelLiters, trip.distanceKm)
    const avgSpeedKmh =
      trip.durationMin > 0 ? Math.round((trip.distanceKm / (trip.durationMin / 60)) * 10) / 10 : null

    totalDistanceKm += trip.distanceKm
    if (fuelLiters != null && fuelLiters > 0) {
      fuelSum += fuelLiters
      fuelSamples += 1
    }
    if (litersPer100Km != null && trip.distanceKm > 0.5) {
      efficiencyWeighted += litersPer100Km * trip.distanceKm
      efficiencyWeight += trip.distanceKm
    }

    points.push({
      tripId: trip.id,
      startedAt: trip.startedAt,
      distanceKm: trip.distanceKm,
      durationMin: trip.durationMin,
      fuelLiters,
      litersPer100Km,
      avgSpeedKmh,
    })
  }

  points.reverse()

  const avgLitersPer100Km =
    efficiencyWeight > 0 ? Math.round((efficiencyWeighted / efficiencyWeight) * 10) / 10 : null

  return {
    tripCount: completed.length,
    totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
    totalFuelLiters: fuelSamples > 0 ? Math.round(fuelSum * 100) / 100 : null,
    avgLitersPer100Km,
    points,
    note:
      completed.length === 0
        ? "Drive with Pocket Notch or refresh trips from Postgres to build trends."
        : fuelSamples === 0
          ? "Fuel estimates need OBD telemetry on trips."
          : null,
  }
}

export function vehicleBaselineNote(tripCount: number): string {
  if (tripCount < 3) return "Baseline builds after a few logged drives."
  return `Rolling baseline from your last ${Math.min(tripCount, 12)} trips with OBD fuel estimates.`
}