import { Preferences } from "@capacitor/preferences"
import type { CarTrip, ObdTripSample } from "./car-mock"
import { isMobileNotch } from "./platform/runtime"

const TRIPS_KEY = "notch.car.trips.v1"
const PENDING_SYNC_KEY = "notch.car.trips.pendingSync"

export type StoredCarTrip = CarTrip & {
  vehicleId: string
  telemetry?: ObdTripSample[]
  gpsPath?: [number, number][]
}

export async function loadStoredTrips(vehicleId: string): Promise<StoredCarTrip[]> {
  if (!isMobileNotch()) return []
  const { value } = await Preferences.get({ key: TRIPS_KEY })
  if (!value) return []
  try {
    const all = JSON.parse(value) as StoredCarTrip[]
    return all.filter((t) => t.vehicleId === vehicleId)
  } catch {
    return []
  }
}

export async function saveTrip(trip: StoredCarTrip): Promise<void> {
  const existing = await loadAllTrips()
  const next = [trip, ...existing.filter((t) => t.id !== trip.id)]
  await Preferences.set({ key: TRIPS_KEY, value: JSON.stringify(next) })
  await markPendingSync(trip.id)
}

async function loadAllTrips(): Promise<StoredCarTrip[]> {
  const { value } = await Preferences.get({ key: TRIPS_KEY })
  if (!value) return []
  try {
    return JSON.parse(value) as StoredCarTrip[]
  } catch {
    return []
  }
}

async function markPendingSync(tripId: string) {
  const { value } = await Preferences.get({ key: PENDING_SYNC_KEY })
  const ids = value ? (JSON.parse(value) as string[]) : []
  if (!ids.includes(tripId)) ids.push(tripId)
  await Preferences.set({ key: PENDING_SYNC_KEY, value: JSON.stringify(ids) })
}

export async function pendingSyncTripIds(): Promise<string[]> {
  const { value } = await Preferences.get({ key: PENDING_SYNC_KEY })
  if (!value) return []
  try {
    return JSON.parse(value) as string[]
  } catch {
    return []
  }
}

export async function clearPendingSync(tripId: string) {
  const ids = await pendingSyncTripIds()
  await Preferences.set({
    key: PENDING_SYNC_KEY,
    value: JSON.stringify(ids.filter((id) => id !== tripId)),
  })
}