import type { CarTrip } from "./car-mock"
import { buildCarTripTelemetryCsv } from "./car-obd-export"

function csvCell(value: string | number | null | undefined): string {
  if (value == null) return ""
  const s = String(value)
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function csvLine(cells: (string | number | null | undefined)[]): string {
  return cells.map(csvCell).join(",")
}

function metaRows(trip: CarTrip): string[] {
  const route = trip.route
  const pairs: [string, string | number | null | undefined][] = [
    ["trip_id", trip.id],
    ["title", trip.title],
    ["status", trip.status],
    ["started_at", trip.startedAt],
    ["ended_at", trip.endedAt ?? ""],
    ["distance_km", trip.distanceKm],
    ["duration_min", trip.durationMin],
    ["from", trip.from],
    ["to", trip.to],
    ["peak_speed_kmh", trip.peakSpeedKmh ?? ""],
    ["peak_rpm", trip.peakRpm ?? ""],
    ["route_source", route?.source ?? ""],
    ["route_label", route?.label ?? ""],
    ["route_point_count", route?.path.length ?? 0],
    ["gps_path_point_count", trip.gpsPath?.length ?? 0],
    ["telemetry_sample_count", trip.telemetry?.length ?? 0],
  ]
  return [
    "section,field,value",
    ...pairs.map(([field, value]) => csvLine(["metadata", field, value])),
  ]
}

const SAMPLE_COLUMNS = [
  "t_s",
  "iso",
  "speed_kmh",
  "rpm",
  "coolant_c",
  "load_pct",
  "throttle_pct",
  "lat",
  "lng",
  "accuracy_m",
] as const

function sampleRows(trip: CarTrip): string[] {
  const samples = trip.telemetry ?? []
  if (samples.length === 0) return []
  const header = csvLine(["section", ...SAMPLE_COLUMNS])
  const rows = samples.map((s) =>
    csvLine([
      "sample",
      s.t_s,
      s.iso,
      s.speed_kmh ?? "",
      s.rpm ?? "",
      s.coolant_c ?? "",
      s.load_pct ?? "",
      s.throttle_pct ?? "",
      s.lat ?? "",
      s.lng ?? "",
      s.accuracy_m ?? "",
    ]),
  )
  return [header, ...rows]
}

function routeRows(trip: CarTrip): string[] {
  const path = trip.route?.path ?? []
  if (path.length === 0) return []
  const header = csvLine(["section", "route_index", "lat", "lng"])
  const rows = path.map(([lat, lng], i) => csvLine(["route", i, lat, lng]))
  return [header, ...rows]
}

function gpsPathRows(trip: CarTrip): string[] {
  const path = trip.gpsPath ?? []
  if (path.length === 0) return []
  const header = csvLine(["section", "gps_index", "lat", "lng"])
  const rows = path.map(([lat, lng], i) => csvLine(["gps_path", i, lat, lng]))
  return [header, ...rows]
}

export function buildCarTripCsv(trip: CarTrip): string {
  if ((trip.telemetry?.[0]?.stft_pct !== undefined || trip.obdRecord) && trip.telemetry?.length) {
    const core = buildCarTripTelemetryCsv(trip)
    const extra = [routeRows(trip), gpsPathRows(trip)].filter((b) => b.length > 0)
    return extra.length ? `${core.trim()}\r\n${extra.join("\r\n")}\r\n` : core
  }
  const blocks = [metaRows(trip), sampleRows(trip), routeRows(trip), gpsPathRows(trip)].filter(
    (b) => b.length > 0,
  )
  return `\uFEFF${blocks.join("\r\n")}\r\n`
}

function tripDownloadBasename(trip: CarTrip): string {
  const day = trip.startedAt.slice(0, 10)
  const slug = trip.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
  const id = trip.id.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 12)
  return `${slug || "trip"}_${day}_${id || "export"}.csv`
}

export function downloadCarTripCsv(trip: CarTrip): void {
  const csv = buildCarTripCsv(trip)
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = tripDownloadBasename(trip)
  a.rel = "noopener"
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}