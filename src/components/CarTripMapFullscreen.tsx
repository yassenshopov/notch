import { useEffect, useMemo } from "react"
import { X } from "lucide-react"
import type { CarTrip } from "../lib/car-mock"
import { tripMapPath } from "../lib/car-sofia-routes"
import { useCarTripMapPlayback } from "../hooks/useCarTripMapPlayback"
import { cn, formatShortDate } from "../lib/utils"
import { CarTripMapAdvanced } from "./CarTripMapAdvanced"

type Props = {
  trip: CarTrip
  open: boolean
  onClose: () => void
}

export function CarTripMapFullscreen({ trip, open, onClose }: Props) {
  const path = useMemo(() => tripMapPath(trip), [trip])
  const samples = trip.telemetry ?? []
  const routeForPlayback = useMemo(() => path.map(([lat, lng]) => ({ lat, lng })), [path])
  const playback = useCarTripMapPlayback(routeForPlayback, samples)

  useEffect(() => {
    if (!open) return
    document.documentElement.dataset.driveMapFs = "1"
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      delete document.documentElement.dataset.driveMapFs
      window.removeEventListener("keydown", onKey)
    }
  }, [open, onClose])

  if (!open) return null

  const live = playback.liveSample

  return (
    <div
      className="fixed inset-0 z-[225] flex flex-col bg-[#f4f4f2] dark:bg-[#0b0b0c]"
      role="dialog"
      aria-modal
      aria-label={`Full-screen map for ${trip.title}`}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-black/8 px-4 py-3 dark:border-white/10">
        <div className="min-w-0">
          <h2 className="truncate text-[17px] font-semibold tracking-tight">{trip.title}</h2>
          <p className="mt-0.5 truncate text-[12px] text-black/45 dark:text-white/45">
            {formatShortDate(trip.startedAt)} · {trip.distanceKm.toFixed(2)} km
            {trip.route?.label ? ` · ${trip.route.label}` : null}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-full p-2 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
          aria-label="Close full-screen map"
        >
          <X className="size-5" strokeWidth={2} />
        </button>
      </header>

      <div className={cn("grid min-h-0 flex-1 gap-0", "lg:grid-cols-[1fr_280px]")}>
        <div className="relative min-h-[50vh] min-w-0 p-3 pb-0 lg:p-4 lg:pr-2">
          <CarTripMapAdvanced
            trip={trip}
            fillHeight
            className="h-full min-h-[min(72vh,680px)] rounded-2xl"
            playbackController={playback}
          />
        </div>

        <aside className="notch-scroll shrink-0 space-y-3 overflow-y-auto border-t border-black/8 p-4 dark:border-white/10 lg:border-l lg:border-t-0">
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/40 dark:text-white/40">
              Playback telemetry
            </p>
            {live ? (
              <dl className="mt-2 grid grid-cols-2 gap-2">
                <LiveStat
                  label="Speed"
                  value={live.speed_kmh != null ? `${Math.round(live.speed_kmh)} km/h` : "—"}
                  accent
                />
                <LiveStat label="RPM" value={live.rpm != null ? Math.round(live.rpm).toLocaleString() : "—"} />
                <LiveStat label="Coolant" value={live.coolant_c != null ? `${live.coolant_c} °C` : "—"} />
                <LiveStat label="Load" value={live.load_pct != null ? `${live.load_pct}%` : "—"} />
                {live.throttle_pct != null ? (
                  <LiveStat label="Throttle" value={`${live.throttle_pct}%`} className="col-span-2" />
                ) : null}
              </dl>
            ) : (
              <p className="mt-2 text-[12px] text-black/45 dark:text-white/45">No OBD time series on this trip.</p>
            )}
          </section>

          <section>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/40 dark:text-white/40">
              Trip peaks
            </p>
            <dl className="mt-2 space-y-1.5 text-[12px]">
              {trip.peakSpeedKmh != null ? (
                <div className="flex justify-between tabular-nums">
                  <dt className="text-black/45 dark:text-white/45">Max speed</dt>
                  <dd className="font-semibold">{trip.peakSpeedKmh} km/h</dd>
                </div>
              ) : null}
              {trip.peakRpm != null ? (
                <div className="flex justify-between tabular-nums">
                  <dt className="text-black/45 dark:text-white/45">Max RPM</dt>
                  <dd className="font-semibold">{Math.round(trip.peakRpm)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between tabular-nums">
                <dt className="text-black/45 dark:text-white/45">Samples</dt>
                <dd className="font-semibold">{samples.length}</dd>
              </div>
            </dl>
          </section>

          <p className="text-[11px] leading-relaxed text-black/40 dark:text-white/40">
            Route segments are colored by OBD speed. Use Layers for basemap and heatmap overlays. Scrub or play to
            replay the drive in sync with live PID values.
          </p>
        </aside>
      </div>
    </div>
  )
}

function LiveStat({
  label,
  value,
  accent,
  className,
}: {
  label: string
  value: string
  accent?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-black/[0.06] bg-black/[0.02] px-2.5 py-2 dark:border-white/8 dark:bg-white/[0.03]",
        accent && "border-black/10 bg-black/[0.04] dark:border-white/12",
        className,
      )}
    >
      <dt className="text-[9px] font-semibold uppercase tracking-[0.1em] text-black/40 dark:text-white/40">{label}</dt>
      <dd className="mt-0.5 text-[14px] font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
