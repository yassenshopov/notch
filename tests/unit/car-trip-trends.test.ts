import { describe, expect, it } from "vitest"
import { summarizeCarTripTrends } from "../../src/lib/car-trip-trends"
import type { CarTrip } from "../../src/lib/car-mock"

const trip = (id: string, km: number): CarTrip => ({
  id,
  title: "Commute",
  status: "completed",
  startedAt: `2026-01-${id.padStart(2, "0")}T08:00:00Z`,
  endedAt: `2026-01-${id.padStart(2, "0")}T08:30:00Z`,
  distanceKm: km,
  durationMin: 30,
  from: "A",
  to: "B",
})

describe("car-trip-trends", () => {
  it("sums distance across completed trips", () => {
    const summary = summarizeCarTripTrends([trip("1", 10), trip("2", 5)])
    expect(summary.tripCount).toBe(2)
    expect(summary.totalDistanceKm).toBe(15)
  })
})