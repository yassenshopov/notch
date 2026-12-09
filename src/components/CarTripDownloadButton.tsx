import { Download } from "lucide-react"
import type { CarTrip } from "../lib/car-mock"
import { downloadCarTripCsv } from "../lib/car-trip-csv"
import { downloadCarTripJson } from "../lib/car-obd-export"
import { cn } from "../lib/utils"

type Props = {
  trip: CarTrip
  className?: string
  label?: string
  format?: "csv" | "json"
}

export function CarTripDownloadButton({ trip, className, label, format = "csv" }: Props) {
  const text = label ?? (format === "json" ? "Download JSON" : "Download CSV")
  return (
    <button
      type="button"
      onClick={() => (format === "json" ? downloadCarTripJson(trip) : downloadCarTripCsv(trip))}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 py-1.5 text-[12px] font-medium text-black/80 shadow-sm hover:bg-black/[0.02] dark:border-white/15 dark:bg-[#1a1a1a] dark:text-white/85 dark:hover:bg-white/[0.06]",
        className,
      )}
      aria-label={`${text} for ${trip.title}`}
    >
      <Download className="size-3.5 shrink-0" aria-hidden />
      {text}
    </button>
  )
}