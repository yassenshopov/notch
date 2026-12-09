import { useState } from "react"
import { CarTripDownloadButton } from "./CarTripDownloadButton"
import { useCarData } from "../context/CarDataContext"
import type { CarTrip } from "../lib/car-mock"
import { isClerkSupabaseConfigured } from "../lib/clerk-supabase"
import { isElectronNotch } from "../lib/platform/runtime"
import { cn } from "../lib/utils"

export function CarDesktopTripsRefresh({ selectedTrip }: { selectedTrip?: CarTrip | null }) {
  const { refreshTrips, tripsLoadError } = useCarData()
  const [note, setNote] = useState<string | null>(null)

  if (!isElectronNotch()) return null

  return (
    <section className="rounded-xl border border-black/[0.08] bg-black/[0.03] p-3 dark:border-white/10 dark:bg-white/[0.04]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
        Phone drives · Supabase
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-black/50 dark:text-white/50">
        Android uploads trips with your Clerk session to Supabase (
        <code className="text-[10px]">car_vehicle_trips</code>). Sign in here with the same account, then refresh.
        {isClerkSupabaseConfigured()
          ? " Supabase env is configured."
          : " Set VITE_SUPABASE_* or NEXT_PUBLIC_SUPABASE_* in .env and restart the desktop app."}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={cn(
            "rounded-lg border border-black/10 px-3 py-1.5 text-[12px] font-medium dark:border-white/15",
          )}
          onClick={() => {
            void refreshTrips().then(() => setNote("Refresh finished"))
          }}
        >
          Refresh journeys
        </button>
        {selectedTrip ? (
          <CarTripDownloadButton trip={selectedTrip} label="Download selected trip" />
        ) : null}
      </div>
      {tripsLoadError ? (
        <p className="mt-2 text-[11px] text-amber-700/80 dark:text-amber-300/80">
          Could not load trips: {tripsLoadError}. Sign in, run migration v9, and apply{" "}
          <code className="text-[10px]">docs/supabase-clerk-rls.sql</code> in Supabase if needed.
        </p>
      ) : null}
      {note ? <p className="mt-2 text-[11px] text-black/45 dark:text-white/45">{note}</p> : null}
    </section>
  )
}