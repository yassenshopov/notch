import { useUser } from "../lib/clerk-ui"
import { useCallback, useEffect, useState } from "react"
import { useCarData } from "../context/CarDataContext"
import {
  connectObdAdapter,
  ensureDriveNotificationListener,
  isDriveActive,
  startMobileDrive,
  stopMobileDrive,
  subscribeDriveTripSaved,
} from "../lib/car-mobile-drive"
import type { DriveCloudOutcome } from "../lib/car-drive-finish"
import { finishSavedDrive } from "../lib/car-drive-finish"
import { isClerkSupabaseConfigured, useClerkSupabaseClient } from "../lib/clerk-supabase"
import type { CarTrip } from "../lib/car-mock"
import type { StoredCarTrip } from "../lib/car-trip-store"

export type DriveJourneyStep = "account" | "ready" | "connecting" | "recording" | "finishing" | "done"

export type DriveJourneyState = {
  step: DriveJourneyStep
  adapterName: string | null
  error: string | null
  finishPhase: "saving" | "uploading" | null
  lastTrip: CarTrip | null
  cloud: DriveCloudOutcome | null
}

const idle: DriveJourneyState = {
  step: "ready",
  adapterName: null,
  error: null,
  finishPhase: null,
  lastTrip: null,
  cloud: null,
}

export function useCarDriveJourney() {
  const { carId, refreshTrips } = useCarData()
  const { isSignedIn, isLoaded: authLoaded, user } = useUser()
  const getSupabase = useClerkSupabaseClient()
  const [state, setState] = useState<DriveJourneyState>(idle)
  const needsAccount = isClerkSupabaseConfigured() && authLoaded && !isSignedIn

  useEffect(() => {
    void ensureDriveNotificationListener(carId)
  }, [carId])

  useEffect(() => {
    if (needsAccount) {
      setState((s) => ({ ...s, step: "account" }))
    } else if (state.step === "account" && !isDriveActive()) {
      setState((s) => ({ ...s, step: "ready", error: null }))
    }
  }, [needsAccount, state.step])

  const runCloudSync = useCallback(
    async (trip: StoredCarTrip) => {
      setState((s) => ({
        ...s,
        step: "finishing",
        finishPhase: "uploading",
        error: null,
        lastTrip: trip,
      }))
      const result = await finishSavedDrive({
        vehicleId: carId,
        trip,
        clerkUserId: user?.id ?? null,
        getSupabase,
      })
      const cloud = result.ok ? result.cloud : { status: "failed" as const, error: "save_failed" }
      await refreshTrips()
      setState((s) => ({
        ...s,
        step: "done",
        finishPhase: null,
        lastTrip: trip,
        cloud,
      }))
    },
    [carId, getSupabase, user?.id, refreshTrips],
  )

  useEffect(() => {
    return subscribeDriveTripSaved((trip) => {
      void runCloudSync(trip as StoredCarTrip)
    })
  }, [runCloudSync])

  useEffect(() => {
    if (isDriveActive() && state.step !== "recording" && state.step !== "finishing") {
      setState((s) => ({ ...s, step: "recording", error: null }))
    }
  }, [state.step])

  const connectAdapter = useCallback(async () => {
    setState((s) => ({ ...s, error: null }))
    try {
      const res = await connectObdAdapter()
      setState((s) => ({ ...s, adapterName: res.name ?? null }))
      return res.name
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setState((s) => ({ ...s, error: msg }))
      throw e
    }
  }, [])

  const startJourney = useCallback(async () => {
    if (needsAccount) {
      setState((s) => ({ ...s, step: "account", error: "Sign in to save trips to your database." }))
      return
    }
    setState((s) => ({ ...s, step: "connecting", error: null, cloud: null, lastTrip: null }))
    try {
      await startMobileDrive({
        onState: (s) => {
          if (s === "driving") {
            setState((st) => ({ ...st, step: "recording", finishPhase: null }))
            if (!window.location.hash.includes("/mobile/car")) {
              window.location.hash = "#/mobile/car"
            }
          }
          if (s === "idle" && !isDriveActive()) {
            setState((st) =>
              st.step === "connecting" ? { ...st, step: "ready", error: st.error } : st,
            )
          }
        },
        onError: (m) => setState((st) => ({ ...st, error: m })),
      })
    } catch (e) {
      setState((s) => ({
        ...s,
        step: "ready",
        error: e instanceof Error ? e.message : String(e),
      }))
    }
  }, [needsAccount])

  const endJourney = useCallback(async () => {
    setState((s) => ({
      ...s,
      step: "finishing",
      finishPhase: "saving",
      error: null,
    }))
    const trip = await stopMobileDrive(carId)
    if (!trip) {
      setState((s) => ({
        ...s,
        step: "ready",
        finishPhase: null,
        error: "Trip too short — drive at least ~15 seconds, then end again.",
      }))
      return
    }
    // subscribeDriveTripSaved → runCloudSync
  }, [carId])

  const dismissDone = useCallback(() => {
    setState({ ...idle, adapterName: state.adapterName })
  }, [state.adapterName])

  return {
    state,
    needsAccount,
    connectAdapter,
    startJourney,
    endJourney,
    dismissDone,
    recording: state.step === "recording" || isDriveActive(),
  }
}