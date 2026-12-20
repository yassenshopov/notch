import { describe, expect, it } from "vitest"
import {
  buildStravaRoutePlaybackGeometry,
  routeBearingAtProgress,
  routePointAtProgress,
} from "../../src/lib/strava-route-playback"

const path = [
  { lat: 42.69, lng: 23.32 },
  { lat: 42.7, lng: 23.33 },
  { lat: 42.71, lng: 23.34 },
]

describe("strava route playback geometry", () => {
  it("returns null for degenerate paths", () => {
    expect(buildStravaRoutePlaybackGeometry([path[0]!])).toBeNull()
    expect(buildStravaRoutePlaybackGeometry([])).toBeNull()
  })

  it("interpolates points and bearings along the polyline", () => {
    const geometry = buildStravaRoutePlaybackGeometry(path)
    expect(geometry?.totalMeters).toBeGreaterThan(0)

    const start = routePointAtProgress(geometry!, 0)
    const mid = routePointAtProgress(geometry!, 0.5)
    const end = routePointAtProgress(geometry!, 1)
    expect(start.lat).toBeCloseTo(path[0]!.lat, 5)
    expect(end.lat).toBeCloseTo(path[2]!.lat, 5)
    expect(mid.lat).toBeGreaterThan(start.lat)
    expect(mid.lat).toBeLessThan(end.lat)

    const bearing = routeBearingAtProgress(geometry!, 0.25)
    expect(bearing).toBeGreaterThanOrEqual(0)
    expect(bearing).toBeLessThan(360)
  })
})