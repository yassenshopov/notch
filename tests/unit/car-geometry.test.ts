import { describe, expect, it } from "vitest"
import { inferRouteFromObdSamples } from "../../src/lib/car-drive-geometry"
import { buildCarTripCsv } from "../../src/lib/car-trip-csv"
import {
  buildCarSpeedRoutePoints,
  speedToColor,
} from "../../src/lib/car-trip-speed-route"
import type { ObdTripSample } from "../../src/lib/car-mock"
import { makeCarTrip } from "../fixtures/car-trip"

const samples: ObdTripSample[] = [
  { t_s: 0, iso: "t0", speed_kmh: 0, rpm: 800, coolant_c: 80, load_pct: 10, throttle_pct: 0 },
  { t_s: 10, iso: "t1", speed_kmh: 40, rpm: 2000, coolant_c: 82, load_pct: 30, throttle_pct: 15 },
  { t_s: 20, iso: "t2", speed_kmh: 50, rpm: 2200, coolant_c: 84, load_pct: 35, throttle_pct: 18 },
  { t_s: 30, iso: "t3", speed_kmh: 0, rpm: 900, coolant_c: 85, load_pct: 12, throttle_pct: 0 },
]

describe("inferRouteFromObdSamples", () => {
  it("produces a path with more than origin when movement occurs", () => {
    const origin: [number, number] = [42.69, 23.32]
    const path = inferRouteFromObdSamples(samples, origin)
    expect(path[0]).toEqual(origin)
    expect(path.length).toBeGreaterThan(2)
    expect(path.at(-1)).toEqual(origin)
  })
})

describe("speed-colored route", () => {
  it("maps speed to blue-red hues monotonically", () => {
    const slow = speedToColor(10, 100)
    const fast = speedToColor(90, 100)
    expect(slow).not.toBe(fast)
    expect(slow).toMatch(/^hsl\(/)
  })

  it("places samples along a polyline path", () => {
    const path: [number, number][] = [
      [42.69, 23.32],
      [42.7, 23.33],
      [42.71, 23.34],
    ]
    const pts = buildCarSpeedRoutePoints(path, samples)
    expect(pts).toHaveLength(samples.length)
    expect(pts[0]?.lat).toBeCloseTo(path[0][0], 4)
  })
})

describe("buildCarTripCsv", () => {
  it("includes metadata, samples, and route sections with escaped titles", () => {
    const trip = makeCarTrip({ title: 'Trip, "special"' })
    const csv = buildCarTripCsv(trip)
    expect(csv).toContain("section,field,value")
    expect(csv).toContain("metadata")
    expect(csv).toContain("sample")
    expect(csv).toContain("route")
    expect(csv).toContain('"Trip, ""special"""')
  })
})