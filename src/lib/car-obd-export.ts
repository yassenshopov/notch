import type { CarTrip } from "./car-mock"
import { OBD_JOURNEY_SCHEMA_VERSION } from "./car-obd-schema"
import { OBD_DECODER_VERSION } from "./obd-j1979"

function csvCell(value: string | number | null | undefined): string {
  if (value == null) return ""
  const s = String(value)
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function line(cells: (string | number | null | undefined)[]) {
  return cells.map(csvCell).join(",")
}

const FLAT_SIGNALS = [
  "speed_kmh",
  "rpm",
  "coolant_c",
  "load_pct",
  "throttle_pct",
  "stft_pct",
  "ltft_pct",
  "maf_gs",
  "voltage_v",
  "map_kpa",
  "iat_c",
  "ignition_timing_deg",
  "pedal_d_pct",
  "fuel_level_pct",
  "baro_kpa",
  "ambient_c",
  "runtime_s",
] as const

export function buildCarTripTelemetryCsv(trip: CarTrip): string {
  const meta: [string, string | number][] = [
    ["schema_version", OBD_JOURNEY_SCHEMA_VERSION],
    ["decoder_version", OBD_DECODER_VERSION],
    ["trip_id", trip.id],
    ["started_at", trip.startedAt],
    ["ended_at", trip.endedAt ?? ""],
  ]
  const metaLines = [
    "section,field,value",
    ...meta.map(([field, value]) => line(["metadata", field, value])),
  ]

  const header = line([
    "section",
    "t_s",
    "iso",
    "phase",
    ...FLAT_SIGNALS,
    "lat",
    "lng",
    "accuracy_m",
  ])

  const rows = (trip.telemetry ?? []).map((s) =>
    line([
      "sample",
      s.t_s,
      s.iso,
      s.phase ?? "",
      ...FLAT_SIGNALS.map((k) => s[k] ?? null),
      s.lat ?? null,
      s.lng ?? null,
      s.accuracy_m ?? null,
    ]),
  )

  return `\uFEFF${[...metaLines, header, ...rows].join("\r\n")}\r\n`
}

export function buildCarTripJsonExport(trip: CarTrip): string {
  const payload = {
    schemaVersion: OBD_JOURNEY_SCHEMA_VERSION,
    decoderVersion: OBD_DECODER_VERSION,
    exportedAt: new Date().toISOString(),
    trip: {
      ...trip,
      telemetry: trip.telemetry ?? null,
      obdRecord: trip.obdRecord ?? null,
    },
    capabilityRegistry: trip.obdRecord?.capabilityRegistry ?? null,
    diagnosticSummary: {
      dtcStart: trip.obdRecord?.dtcSnapshots.start ?? null,
      dtcEnd: trip.obdRecord?.dtcSnapshots.end ?? null,
      analytics: trip.obdRecord?.analytics ?? null,
    },
    rawDiagnostics: trip.obdRecord?.diagnostics ?? [],
  }
  return JSON.stringify(payload, null, 2)
}

export function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.rel = "noopener"
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export function downloadCarTripJson(trip: CarTrip) {
  const day = trip.startedAt.slice(0, 10)
  downloadBlob(`trip_${day}_${trip.id.slice(0, 12)}.json`, buildCarTripJsonExport(trip), "application/json")
}