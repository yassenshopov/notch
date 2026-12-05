import type { CarTrip } from "./car-mock"
import { isElectronNotch } from "./platform/runtime"

export type DesktopTripsLoad = {
  ok: boolean
  trips: CarTrip[]
  error?: string
}

export async function loadDesktopVehicleTrips(vehicleId: string): Promise<DesktopTripsLoad> {
  if (!isElectronNotch()) {
    return { ok: false, trips: [], error: "not_electron" }
  }
  const api = window.notch?.car
  if (!api?.listTrips) {
    return { ok: false, trips: [], error: "car_ipc_missing_rebuild_app" }
  }
  try {
    const res = (await api.listTrips(vehicleId)) as {
      ok?: boolean
      trips?: CarTrip[]
      error?: string
    }
    if (!res?.ok) {
      return {
        ok: false,
        trips: [],
        error: res?.error ?? "database_not_ready",
      }
    }
    return { ok: true, trips: Array.isArray(res.trips) ? res.trips : [] }
  } catch (e) {
    return {
      ok: false,
      trips: [],
      error: e instanceof Error ? e.message : "ipc_failed",
    }
  }
}