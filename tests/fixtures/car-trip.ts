import type { CarTrip } from "../../src/lib/car-mock"

export function makeCarTrip(overrides: Partial<CarTrip> = {}): CarTrip {
  return {
    id: "trip-1",
    title: "Morning loop",
    status: "completed",
    startedAt: "2026-03-01T08:00:00.000Z",
    endedAt: "2026-03-01T08:20:00.000Z",
    distanceKm: 12.4,
    durationMin: 20,
    from: "Home",
    to: "Office",
    peakSpeedKmh: 62,
    peakRpm: 3200,
    route: {
      source: "gps",
      path: [
        [42.6977, 23.3219],
        [42.6985, 23.33],
        [42.7, 23.34],
      ],
      label: "gps",
    },
    telemetry: [
      {
        t_s: 0,
        iso: "2026-03-01T08:00:00.000Z",
        speed_kmh: 0,
        rpm: 800,
        coolant_c: 82,
        load_pct: 12,
        throttle_pct: 5,
        lat: 42.6977,
        lng: 23.3219,
        accuracy_m: 8,
      },
      {
        t_s: 60,
        iso: "2026-03-01T08:01:00.000Z",
        speed_kmh: 45,
        rpm: 2400,
        coolant_c: 84,
        load_pct: 40,
        throttle_pct: 22,
        lat: 42.6982,
        lng: 23.326,
        accuracy_m: 6,
      },
    ],
    ...overrides,
  }
}