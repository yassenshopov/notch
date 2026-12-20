/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest"
import { makeCarTrip } from "../fixtures/car-trip"

const prefs = vi.hoisted(() => ({
  data: new Map<string, string>(),
}))

vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: prefs.data.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      prefs.data.set(key, value)
    },
    remove: async ({ key }: { key: string }) => {
      prefs.data.delete(key)
    },
  },
}))

vi.mock("../../src/lib/platform/runtime", () => ({
  isMobileNotch: () => true,
}))

import { loadStoredTrips, saveTrip, type StoredCarTrip } from "../../src/lib/car-trip-store"

describe("car trip store", () => {
  afterEach(() => {
    prefs.data.clear()
  })

  it("persists trips per vehicle id", async () => {
    const trip: StoredCarTrip = { ...makeCarTrip(), vehicleId: "mazda6" }
    await saveTrip(trip)
    expect(await loadStoredTrips("mazda6")).toHaveLength(1)
    expect(await loadStoredTrips("mini-clubman")).toHaveLength(0)
  })

  it("replaces trips with the same id", async () => {
    const trip: StoredCarTrip = { ...makeCarTrip({ title: "A" }), vehicleId: "mazda6" }
    await saveTrip(trip)
    await saveTrip({ ...trip, title: "B" })
    const loaded = await loadStoredTrips("mazda6")
    expect(loaded).toHaveLength(1)
    expect(loaded[0]?.title).toBe("B")
  })
})