import { useUser } from "../lib/clerk-ui"
import { useCallback, useEffect, useState } from "react"
import { useCarData } from "../context/CarDataContext"
import { connectObdAdapter, isDriveActive, startMobileDrive, stopMobileDrive } from "../lib/car-mobile-drive"
import { isClerkSupabaseConfigured } from "../lib/clerk-supabase"
import { isMobileNotch } from "../lib/platform/runtime"
import { cn } from "../lib/utils"
import { CarDriveLivePanel } from "./CarDriveLivePanel"
import { ClerkConfigBanner } from "../context/ClerkMobileAuthContext"
import { isClerkConfigured } from "../lib/clerk-config"
import { ClerkAuthControls } from "./ClerkAuthControls"

export function CarMobileDriveControls() {
  const { refreshTrips, syncToCloud } = useCarData()
  const { isSignedIn, isLoaded: authLoaded } = useUser()
  const [state, setState] = useState<"idle" | "connecting" | "driving" | "stopping">("idle")
  const [message, setMessage] = useState<string | null>(null)
  const [device, setDevice] = useState<string | null>(null)

  useEffect(() => {
    if (!authLoaded) return
    if (!isSignedIn && isClerkSupabaseConfigured()) {
      setMessage((m) => m ?? "Sign in to sync drives to Supabase (same account as desktop).")
    }
  }, [authLoaded, isSignedIn])

  const onConnect = useCallback(async () => {
    setMessage(null)
    try {
      const res = await connectObdAdapter()
      setDevice(res.name)
      setMessage(`Connected to ${res.name}`)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e))
    }
  }, [])

  const onStart = useCallback(async () => {
    setState("connecting")
    setMessage(null)
    try {
      await startMobileDrive({
        onState: setState,
        onError: (m) => setMessage(m),
      })
    } catch (e) {
      setState("idle")
      setMessage(e instanceof Error ? e.message : String(e))
    }
  }, [])

  const onStop = useCallback(async () => {
    setState("stopping")
    const saved = await stopMobileDrive("mazda6")
    await refreshTrips()
    setState("idle")
    if (!saved) {
      setMessage("Too short — keep Start drive running ~15s, then End & save again")
      return
    }
    if (isSignedIn && isClerkSupabaseConfigured()) {
      let sync = await syncToCloud()
      if (!sync.ok && sync.error?.includes("unavailable")) {
        await new Promise((r) => setTimeout(r, 600))
        sync = await syncToCloud()
      }
      setMessage(
        sync.ok
          ? sync.synced > 0
            ? "Trip saved & synced to Supabase"
            : "Trip saved — uploading to Supabase…"
          : `Saved on phone · ${sync.error ?? "will retry automatically"}`,
      )
      if (sync.ok) await refreshTrips()
    } else if (isClerkSupabaseConfigured()) {
      setMessage("Saved on phone — sign in to upload automatically")
    } else {
      setMessage("Saved on phone")
    }
  }, [refreshTrips, syncToCloud, isSignedIn])

  if (!isMobileNotch()) return null

  const driving = state === "driving" || isDriveActive()

  return (
    <section className="rounded-xl border border-black/[0.08] bg-black/[0.03] p-3 dark:border-white/10 dark:bg-white/[0.04]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
        Android · OBD + GPS
      </p>
      {device ? <p className="mt-1 text-[12px] text-black/55 dark:text-white/55">Adapter · {device}</p> : null}
      <div className="mt-3 rounded-lg border border-black/[0.06] bg-black/[0.02] px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-black/40 dark:text-white/40">
          Account · Supabase sync
        </p>
        {!isClerkConfigured() ? (
          <ClerkConfigBanner className="mt-2" />
        ) : authLoaded && !isSignedIn ? (
          <p className="mt-1.5 text-[12px] text-black/55 dark:text-white/55">
            Sign in with the same Clerk account as desktop so drives upload automatically.
          </p>
        ) : null}
        <div className="mt-2">
          <ClerkAuthControls />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={btn}
          onClick={() => void onConnect()}
          disabled={driving}
        >
          Pair / connect
        </button>
        <button
          type="button"
          className={cn(btn, "bg-black text-white dark:bg-white dark:text-black")}
          onClick={() => void onStart()}
          disabled={driving || state === "connecting"}
        >
          Start drive
        </button>
        <button type="button" className={btn} onClick={() => void onStop()} disabled={!driving}>
          End & save
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            void (async () => {
              const sync = await syncToCloud()
              setMessage(sync.ok ? `Synced ${sync.synced} trip(s)` : `Sync: ${sync.error ?? "failed"}`)
              if (sync.ok) await refreshTrips()
            })()
          }}
          disabled={driving}
        >
          Retry upload
        </button>
      </div>
      <CarDriveLivePanel className="mt-3" />
      {message ? <p className="mt-2 text-[11px] text-black/50 dark:text-white/50">{message}</p> : null}
      <p className="mt-2 text-[10px] leading-relaxed text-black/40 dark:text-white/40">
        Bond Android-Vlink once in system Bluetooth. Signed-in trips upload to Supabase after each drive (and retry in
        the background if offline). Keep Notch in foreground while logging; the notification keeps the OBD session alive.
      </p>
    </section>
  )
}

const btn =
  "rounded-lg border border-black/10 px-3 py-1.5 text-[12px] font-medium disabled:opacity-40 dark:border-white/15"