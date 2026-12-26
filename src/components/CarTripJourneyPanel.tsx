import { lazy, Suspense, useMemo, useState } from "react"
import { Maximize2 } from "lucide-react"
import { CarTripDownloadButton } from "./CarTripDownloadButton"
import type { CarTrip } from "../lib/car-mock"
import { telemetrySeriesFromSamples, telemetryTableRows } from "../lib/car-obd-telemetry"
import type { ObdTripAnalytics } from "../lib/car-obd-schema"
import { useClockFormat } from "../config/settings-store"
import { cn, formatClockSeconds, formatShortDate } from "../lib/utils"
import { MetricChart } from "./MetricChart"

const CarTripsMap = lazy(() => import("./CarTripsMap").then((m) => ({ default: m.CarTripsMap })))
const CarTripMapFullscreen = lazy(() =>
  import("./CarTripMapFullscreen").then((m) => ({ default: m.CarTripMapFullscreen })),
)

type Props = {
  trip: CarTrip
  mapHeight: number
  desktop: boolean
  showMap?: boolean
  showSampleTable?: boolean
}

export function CarTripJourneyPanel({
  trip,
  mapHeight,
  desktop,
  showMap = true,
  showSampleTable = true,
}: Props) {
  const clockFormat = useClockFormat()
  const formatTripTime = (iso: string) => formatClockSeconds(iso, clockFormat)
  const [mapFs, setMapFs] = useState(false)
  const series = useMemo(() => telemetrySeriesFromSamples(trip.telemetry ?? []), [trip.telemetry])
  const tableRows = useMemo(() => telemetryTableRows(trip.telemetry ?? []), [trip.telemetry])
  const hasTelemetry = (trip.telemetry?.length ?? 0) > 0
  const hasRoute = (trip.route?.path.length ?? 0) >= 2

  return (
    <div className="space-y-4">
      <div className={cn(cardShell, "p-3.5")}>
        <TripHeader trip={trip} />
        {trip.obdRecord?.analytics ? <ObdAnalyticsSummary analytics={trip.obdRecord.analytics} /> : null}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <CarTripDownloadButton trip={trip} />
          <CarTripDownloadButton trip={trip} format="json" label="Download JSON" />
        </div>
        {showMap ? (
          <>
            <div className="relative">
              {hasRoute ? (
                <button
                  type="button"
                  onClick={() => setMapFs(true)}
                  className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full border border-black/10 bg-white/90 px-2.5 py-1 text-[10px] font-semibold text-black/65 backdrop-blur-sm hover:bg-white dark:border-white/12 dark:bg-[#1a1a1a]/90 dark:text-white/75"
                  aria-label="Open advanced full-screen map"
                >
                  <Maximize2 className="size-3" aria-hidden />
                  Full screen
                </button>
              ) : null}
              <Suspense
                fallback={
                  <div
                    className="flex items-center justify-center rounded-xl border border-black/[0.06] bg-black/[0.03] text-[12px] text-black/40 dark:border-white/8"
                    style={{ height: mapHeight }}
                  >
                    Loading map…
                  </div>
                }
              >
                <CarTripsMap trips={[trip]} activeTripId={trip.id} height={mapHeight} onlyTripId={trip.id} />
              </Suspense>
            </div>
            <Suspense fallback={null}>
              <CarTripMapFullscreen trip={trip} open={mapFs} onClose={() => setMapFs(false)} />
            </Suspense>
            {trip.route?.label ? (
              <p className="mt-2 text-[11px] text-black/45 dark:text-white/45">{trip.route.label}</p>
            ) : null}
          </>
        ) : null}
      </div>

      {hasTelemetry ? (
        <>
          <div className={cn("grid gap-3", desktop ? "grid-cols-2" : "grid-cols-1")}>
            {series.map((s) => (
              <section key={s.key} className={cn(cardShell, "p-3")}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
                  {s.label} · {s.unit}
                </p>
                <MetricChart
                  points={s.points}
                  variant="area"
                  compact
                  yAxis={s.key === "rpm" ? "auto" : "auto"}
                  formatValue={(v) => (s.key === "rpm" ? String(Math.round(v)) : v.toFixed(s.key === "speed_kmh" ? 0 : 1))}
                  formatTime={formatTripTime}
                  className="mt-2"
                />
              </section>
            ))}
          </div>

          {showSampleTable ? (
          <section className={cn(cardShell, "overflow-hidden")}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-3 py-2 dark:border-white/8">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
                OBD samples · {tableRows.length} rows
              </p>
              <div className="flex flex-wrap gap-1.5">
                <CarTripDownloadButton trip={trip} label="Export CSV" className="!py-1 !text-[11px]" />
                <CarTripDownloadButton trip={trip} format="json" label="JSON" className="!py-1 !text-[11px]" />
              </div>
            </div>
            <div className="max-h-56 overflow-auto">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="sticky top-0 bg-black/[0.03] dark:bg-white/[0.04]">
                  <tr className="text-[10px] uppercase tracking-wide text-black/40 dark:text-white/40">
                    <th className="px-2 py-1.5 font-semibold">t (s)</th>
                    <th className="px-2 py-1.5 font-semibold">Speed</th>
                    <th className="px-2 py-1.5 font-semibold">RPM</th>
                    <th className="px-2 py-1.5 font-semibold">ECT</th>
                    <th className="px-2 py-1.5 font-semibold">Load</th>
                    <th className="px-2 py-1.5 font-semibold">Thr</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((row) => (
                    <tr key={row.t} className="border-t border-black/[0.04] dark:border-white/[0.06]">
                      <td className="px-2 py-1">{row.t}</td>
                      <td className="px-2 py-1">{row.speed}</td>
                      <td className="px-2 py-1">{row.rpm}</td>
                      <td className="px-2 py-1">{row.coolant}</td>
                      <td className="px-2 py-1">{row.load}</td>
                      <td className="px-2 py-1">{row.throttle}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          ) : null}
        </>
      ) : (
        <section className={cn(cardShell, "flex flex-wrap items-center justify-between gap-3 p-3.5")}>
          <p className="text-[13px] text-black/45 dark:text-white/45">No time-series telemetry for this journey yet.</p>
          <CarTripDownloadButton trip={trip} label="Download CSV" />
        </section>
      )}
    </div>
  )
}

const cardShell =
  "rounded-xl border border-black/[0.06] bg-black/[0.02] dark:border-white/8 dark:bg-white/[0.02]"

function ObdAnalyticsSummary({ analytics }: { analytics: ObdTripAnalytics }) {
  const w = analytics.warmIdle
  const d = analytics.durations_s
  const f = analytics.fuelEstimate
  return (
    <section className={cn(cardShell, "grid gap-2 p-3 text-[11px] sm:grid-cols-2")}>
      <p className="col-span-full text-[10px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
        Post-trip OBD analytics
      </p>
      {w ? (
        <p>
          Warm idle ({w.sampleCount} samples): STFT {w.stftMean?.toFixed(1) ?? "—"}% · LTFT{" "}
          {w.ltftMean?.toFixed(1) ?? "—"}% · {w.voltageMean?.toFixed(2) ?? "—"} V
        </p>
      ) : null}
      {d ? (
        <p>
          Time: drive {d.driving}s · idle {d.idle}s · parked {d.parkedDiagnostic}s
        </p>
      ) : null}
      {f?.status === "estimated" ? (
        <p className="col-span-full">
          Fuel (MAF, {f.quality ?? "estimated"}): ~{f.litersTrip ?? "—"} L · ~{f.lphMean ?? f.lphIdle ?? "—"} L/h
          {typeof f.freshSampleCount === "number" ? ` · ${f.freshSampleCount} fresh MAF` : ""}
          {f.assumptions?.[0] ? ` — ${f.assumptions[0]}` : ""}
        </p>
      ) : null}
    </section>
  )
}

function TripHeader({ trip }: { trip: CarTrip }) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div>
        <p className="text-[15px] font-semibold">{trip.title}</p>
        <p className="mt-0.5 text-[12px] text-black/50 dark:text-white/50">
          {formatShortDate(trip.startedAt)} · {trip.from} → {trip.to}
        </p>
      </div>
      <div className="flex flex-wrap gap-3 text-[11px] tabular-nums text-black/55 dark:text-white/55">
        <span>{trip.distanceKm.toFixed(2)} km</span>
        {trip.peakSpeedKmh != null ? <span>max {trip.peakSpeedKmh} km/h</span> : null}
        {trip.peakRpm != null ? <span>max {Math.round(trip.peakRpm)} rpm</span> : null}
      </div>
    </div>
  )
}