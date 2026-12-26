import { useSession, useUser } from "../lib/clerk-ui"
import { clerkPublishableKey } from "../lib/clerk-config"
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import type { SupabaseClient } from "@supabase/supabase-js"
import dbTripsBundle from "../data/mobile-trips-db.json"
import { applyMazda6ObdSession } from "../lib/car-obd-session"
import {
  CAR_CATALOG,
  type CarId,
  type CarSnapshot,
  MAZDA6_CAR_SNAPSHOT,
  type CarTrip,
} from "../lib/car-mock"
import { loadDesktopVehicleTrips } from "../lib/car-desktop-trips"
import { syncPendingCarTripsToDb } from "../lib/car-db-sync"
import { loadStoredTrips, pendingSyncTripIds } from "../lib/car-trip-store"
import { isClerkSupabaseConfigured, useClerkSupabaseClient } from "../lib/clerk-supabase"
import { listCarTripsFromSupabase } from "../lib/car-supabase-trips"
import { isElectronNotch, isMobileNotch } from "../lib/platform/runtime"

type CarDataContextValue = {
  snapshot: CarSnapshot
  carId: CarId
  setCarId: (id: CarId) => void
  refreshTrips: () => Promise<void>
  tripsLoadError: string | null
  syncToCloud: () => Promise<{ ok: boolean; synced: number; error?: string }>
}

const CarDataContext = createContext<CarDataContextValue | null>(null)

function mergeTrips(base: CarSnapshot, mobileTrips: CarTrip[]): CarSnapshot {
  const ids = new Set(base.tripHistory.map((t) => t.id))
  const merged = [...mobileTrips.filter((t) => !ids.has(t.id)), ...base.tripHistory]
  return { ...base, tripHistory: merged.sort((a, b) => b.startedAt.localeCompare(a.startedAt)) }
}

function mergeTripLists(...lists: CarTrip[][]): CarTrip[] {
  const byId = new Map<string, CarTrip>()
  for (const list of lists) {
    for (const t of list) {
      if (!byId.has(t.id)) byId.set(t.id, t)
    }
  }
  return [...byId.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

type CarDataClerkProps = {
  carId: CarId
  children: ReactNode
  clerkUserId: string | null
  userLoaded: boolean
  sessionLoaded: boolean
  getSupabase: () => SupabaseClient | null
}

function CarDataProviderInner({
  carId,
  children,
  clerkUserId,
  userLoaded,
  sessionLoaded,
  getSupabase,
}: CarDataClerkProps) {
  const [id, setId] = useState<CarId>(carId)
  const [mobileTrips, setMobileTrips] = useState<CarTrip[]>([])
  const [tripsLoadError, setTripsLoadError] = useState<string | null>(null)

  const refreshTrips = useCallback(async () => {
    const localMobile = isMobileNotch() ? await loadStoredTrips(id) : []

    const client = userLoaded && clerkUserId && isClerkSupabaseConfigured() ? getSupabase() : null
    if (client && clerkUserId) {
      const remote = await listCarTripsFromSupabase(client, clerkUserId, id)
      if (!remote.error) {
        setMobileTrips(isMobileNotch() ? mergeTripLists(localMobile, remote.trips) : remote.trips)
        setTripsLoadError(null)
        return
      }
      setTripsLoadError(remote.error)
    }

    if (isMobileNotch()) {
      setMobileTrips(localMobile)
      if (!client) setTripsLoadError(null)
      return
    }

    const bundled =
      dbTripsBundle.vehicleId === id && Array.isArray(dbTripsBundle.trips)
        ? (dbTripsBundle.trips as unknown as CarTrip[])
        : []

    if (isElectronNotch()) {
      const remote = await loadDesktopVehicleTrips(id)
      if (remote.ok) {
        setMobileTrips(remote.trips)
        setTripsLoadError(null)
        return
      }
      setTripsLoadError(remote.error ?? "database_not_ready")
      if (bundled.length > 0) setMobileTrips(bundled)
      return
    }

    setMobileTrips(bundled)
    if (!client) setTripsLoadError(null)
  }, [clerkUserId, id, userLoaded, getSupabase])

  useEffect(() => {
    void refreshTrips()
  }, [refreshTrips])

  /** Flush phone → Supabase whenever Clerk session is ready and trips are pending. */
  useEffect(() => {
    if (
      !isMobileNotch() ||
      !userLoaded ||
      !sessionLoaded ||
      !clerkUserId ||
      !isClerkSupabaseConfigured()
    ) {
      return
    }

    let cancelled = false
    let timer: ReturnType<typeof setInterval> | undefined

    const run = async () => {
      if (cancelled) return
      const pending = await pendingSyncTripIds()
      if (pending.length === 0) return
      if (!getSupabase()) return

      const res = await syncPendingCarTripsToDb(id, {
        clerkUserId,
        getSupabase,
      })
      if (res.ok && res.synced > 0) await refreshTrips()
    }

    void run()
    timer = setInterval(() => void run(), 20_000)

    return () => {
      cancelled = true
      if (timer) clearInterval(timer)
    }
  }, [clerkUserId, id, userLoaded, sessionLoaded, getSupabase, refreshTrips])

  const snapshot = useMemo(() => {
    const hit = CAR_CATALOG.find((c) => c.id === id)
    let base = hit?.snapshot ?? MAZDA6_CAR_SNAPSHOT
    if (id === "mazda6") base = applyMazda6ObdSession(base)
    return mergeTrips(base, mobileTrips)
  }, [id, mobileTrips])

  const syncToCloud = useCallback(
    () =>
      syncPendingCarTripsToDb(id, {
        clerkUserId,
        getSupabase,
      }),
    [clerkUserId, id, getSupabase],
  )

  const value = useMemo(
    () => ({ snapshot, carId: id, setCarId: setId, refreshTrips, tripsLoadError, syncToCloud }),
    [snapshot, id, refreshTrips, tripsLoadError, syncToCloud],
  )

  return <CarDataContext.Provider value={value}>{children}</CarDataContext.Provider>
}

function CarDataProviderAuthed({ carId, children }: { carId: CarId; children: ReactNode }) {
  const { user, isLoaded: userLoaded } = useUser()
  const { isLoaded: sessionLoaded } = useSession()
  const getSupabase = useClerkSupabaseClient()

  return (
    <CarDataProviderInner
      carId={carId}
      clerkUserId={user?.id ?? null}
      userLoaded={userLoaded}
      sessionLoaded={sessionLoaded}
      getSupabase={getSupabase}
    >
      {children}
    </CarDataProviderInner>
  )
}

export function CarDataProvider({
  carId,
  children,
}: {
  carId: CarId
  children: ReactNode
}) {
  if (!clerkPublishableKey()) {
    return (
      <CarDataProviderInner
        carId={carId}
        clerkUserId={null}
        userLoaded
        sessionLoaded
        getSupabase={() => null}
      >
        {children}
      </CarDataProviderInner>
    )
  }
  return <CarDataProviderAuthed carId={carId}>{children}</CarDataProviderAuthed>
}

export function useCarData(): CarDataContextValue {
  const ctx = useContext(CarDataContext)
  if (!ctx) {
    const base = applyMazda6ObdSession(MAZDA6_CAR_SNAPSHOT)
    return {
      snapshot: base,
      carId: "mazda6",
      setCarId: () => {},
      refreshTrips: async () => {},
      tripsLoadError: null,
      syncToCloud: async () => ({ ok: false, synced: 0, error: "no_provider" }),
    }
  }
  return ctx
}