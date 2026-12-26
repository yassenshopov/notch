import { summarizeCarTripTrends, vehicleBaselineNote } from "../lib/car-trip-trends"
import type { CarTrip } from "../lib/car-mock"
import { formatShortDate } from "../lib/utils"
import { cn } from "../lib/utils"

type Props = {
  trips: CarTrip[]
  className?: string
}

const card =
  "rounded-xl border border-black/[0.06] bg-black/[0.02] dark:border-white/8 dark:bg-white/[0.02]"

export function CarTripTrendsSummary({ trips, className }: Props) {
  const summary = summarizeCarTripTrends(trips)

  if (summary.tripCount === 0) {
    return (
      <section className={cn(card, "px-3.5 py-3", className)}>
        <p className="text-[12px] font-semibold">Trip trends</p>
        <p className="mt-1 text-[11px] text-black/45 dark:text-white/45">{summary.note}</p>
      </section>
    )
  }

  return (
    <section className={cn(card, "overflow-hidden", className)}>
      <div className="border-b border-black/[0.06] px-3.5 py-2.5 dark:border-white/8">
        <p className="text-[12px] font-semibold">Trip trends</p>
        <p className="text-[10px] text-black/45 dark:text-white/45">
          {vehicleBaselineNote(summary.tripCount)}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
        <Stat label="Trips" value={String(summary.tripCount)} />
        <Stat label="Distance" value={`${summary.totalDistanceKm} km`} />
        <Stat
          label="Fuel est."
          value={
            summary.avgLitersPer100Km != null
              ? `${summary.avgLitersPer100Km} L/100km`
              : summary.totalFuelLiters != null
                ? `${summary.totalFuelLiters} L`
                : "—"
          }
        />
      </div>
      {summary.points.length > 0 ? (
        <div className="max-h-36 overflow-auto">
          <table className="w-full text-left text-[10px]">
            <thead className="sticky top-0 bg-black/[0.03] text-[9px] uppercase tracking-wide text-black/40 dark:bg-white/[0.05] dark:text-white/40">
              <tr>
                <th className="px-3 py-1 font-semibold">Date</th>
                <th className="px-2 py-1 text-right font-semibold">km</th>
                <th className="px-2 py-1 text-right font-semibold">L/100</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {summary.points.map((p) => (
                <tr key={p.tripId} className="border-t border-black/[0.04] dark:border-white/[0.06]">
                  <td className="px-3 py-1 text-black/60 dark:text-white/65">
                    {formatShortDate(p.startedAt)}
                  </td>
                  <td className="px-2 py-1 text-right">{p.distanceKm}</td>
                  <td className="px-2 py-1 text-right text-black/50 dark:text-white/50">
                    {p.litersPer100Km ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {summary.note ? (
        <p className="border-t border-black/[0.06] px-3.5 py-2 text-[10px] text-black/40 dark:border-white/8 dark:text-white/40">
          {summary.note}
        </p>
      ) : null}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#f7f7f5] px-2 py-2 text-center dark:bg-[#111111]">
      <p className="text-[9px] font-semibold uppercase tracking-wide text-black/40 dark:text-white/40">
        {label}
      </p>
      <p className="mt-0.5 text-[12px] font-semibold tabular-nums">{value}</p>
    </div>
  )
}