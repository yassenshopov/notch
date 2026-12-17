import { OBD_DECODER_VERSION } from "./obd-j1979"

/** Bump when trip `obdRecord` envelope shape changes. */
export const OBD_JOURNEY_SCHEMA_VERSION = "1.0.0"

export type ObdSignalQuality =
  | "valid"
  | "stale"
  | "timeout"
  | "malformed"
  | "unsupported"
  | "no_data"
  | "mismatch"

export type ObdPollTier = "fast" | "medium" | "slow"

export type JourneyPhase =
  | "ignition_on_engine_off"
  | "cranking"
  | "startup"
  | "normal_driving"
  /** Engine on, little/no motion — ordinary stop (not a user-started diagnostic session). */
  | "stationary"
  | "parked_diagnostic"
  | "engine_shutdown"
  | "unknown"

export type ObdPidValue = {
  pid: string
  signal: string
  value: number | string | null
  unit?: string
  sampledAt: string
  quality: ObdSignalQuality
  latencyMs?: number
  raw?: string
  responderId?: string | null
}

export type ObdCapabilityEntry = {
  pid: string
  label: string
  tier: ObdPollTier
  /** Last probe result when building registry. */
  probeQuality?: ObdSignalQuality
  responderId?: string | null
}

export type ObdCapabilityRegistry = {
  vehicleId: string
  discoveredAt: string
  decoderVersion: string
  bitmapBases: string[]
  supported: ObdCapabilityEntry[]
  unsupportedExplicit: string[]
  notes?: string[]
}

export type ObdDiagnosticEvent = {
  at: string
  t_s: number
  kind: "request_error" | "phase_change" | "throughput"
  pid?: string
  command?: string
  latencyMs?: number
  raw?: string
  detail?: string
}

export type DtcModeStatus = "ok" | "no_data" | "timeout" | "malformed" | "error"

export type DtcModeResult = {
  mode: "03" | "07" | "0A" | "0101"
  status: DtcModeStatus
  /** Present for modes 03, 07, and 0A. */
  count?: number
  milOn?: boolean | null
  detail?: string
  raw?: string
}

export type CarDtcSnapshot = {
  capturedAt: string
  milOn: boolean | null
  stored: string[]
  pending: string[]
  permanent: string[]
  /** Per-mode outcome. An empty code list with status other than `ok` is not a confirmed zero. */
  modes?: {
    stored: DtcModeResult
    pending: DtcModeResult
    permanent: DtcModeResult
    mil: DtcModeResult
  }
  /** Mode 02 freeze frames when ECU returns them — never fabricated. */
  freezeFrames?: unknown[]
  raw?: Record<string, string>
  note?: string
}

export type JourneyPhaseEvent = {
  phase: JourneyPhase
  at: string
  t_s: number
}

export type ObdTelemetryFrame = {
  t_s: number
  iso: string
  phase: JourneyPhase
  signals: Record<string, ObdPidValue>
  lat?: number
  lng?: number
  accuracy_m?: number
}

export type ObdThroughputStats = {
  measuredLoopMs: number[]
  meanLoopMs: number | null
  effectiveHz: number | null
  adaptedTargetPeriodMs: number
}

export type ObdTripAnalytics = {
  computedAt: string
  warmIdle?: {
    sampleCount: number
    rpmMean: number | null
    stftMean: number | null
    ltftMean: number | null
    voltageMean: number | null
    coolantC: number | null
  }
  coolantWarmup?: { points: { t_s: number; coolant_c: number | null }[] }
  voltageTrend?: { startV: number | null; endV: number | null; minV: number | null; maxV: number | null }
  fuelTrimDistribution?: {
    stft: { min: number | null; max: number | null; p50: number | null }
    ltft: { min: number | null; max: number | null; p50: number | null }
  }
  fuelEstimate?: {
    status: "estimated" | "unsupported"
    lphIdle: number | null
    /** Mean L/h over integrated fresh MAF intervals. */
    lphMean: number | null
    litersTrip: number | null
    method: string
    assumptions: string[]
    quality: "good" | "partial" | "insufficient" | "unsupported"
    freshSampleCount: number
    staleExcludedCount: number
    integrationIntervalCount: number
    /** Share of the trip span covered by integrated fresh MAF intervals, 0–1. */
    coverage: number | null
  }
  durations_s?: {
    driving: number
    idle: number
    stationary: number
    parkedDiagnostic: number
    cranking: number
    ignitionOn: number
  }
  loadDistribution?: { buckets: Record<string, number> }
  sensorFailureRates?: Record<string, { attempts: number; failures: number; rate: number | null }>
  baselineDeviation?: Record<string, { current: number | null; baseline: number | null; delta: number | null }>
  coldVsWarm?: {
    coldSampleCount: number
    warmSampleCount: number
    unknownSampleCount: number
    note: string
  }
  idleByGear?: Record<string, { sampleCount: number; rpmMean: number | null }>
  pidAcquisition?: ObdPidAcquisitionStats
  distance?: {
    gpsPathKm: number | null
    obdSpeedKm: number | null
    deltaKm: number | null
    note: string
  }
}

/** Temporary: successful raw `41 06` responses so STFT percent can be checked against the data byte. */
export type StftRawSample = {
  at: string
  raw: string
  dataByte: number
  decodedPct: number
}

export type FuelSystemRawSample = {
  at: string
  raw: string
  bank1Byte: number
  bank2Byte: number
  bank1Status: string
  bank2Status: string
  responderId?: string | null
}

export type WidebandRawSample = {
  at: string
  raw: string
  pid: string
  payloadHex: string
  measEquivRatio: number | null
  responderId?: string | null
}

export type ObdPidAcquisitionStats = Record<
  string,
  {
    pid: string
    label?: string
    tier: ObdPollTier
    successCount: number
    targetIntervalMs: number
    maxIntervalMs: number
    freshnessMs: number
    distinctSamples: number
    meanIntervalMs: number | null
    maxAgeMs: number | null
    freshnessCoverage: number | null
  }
>

export type CarObdJourneyRecord = {
  schemaVersion: typeof OBD_JOURNEY_SCHEMA_VERSION
  decoderVersion: string
  capabilityRegistry: ObdCapabilityRegistry
  phases: JourneyPhaseEvent[]
  dtcSnapshots: { start: CarDtcSnapshot | null; end: CarDtcSnapshot | null }
  frames: ObdTelemetryFrame[]
  diagnostics: ObdDiagnosticEvent[]
  /** Capped raw STFT captures for independent verification. Remove once trim bytes are confirmed on a drive. */
  stftRawVerification?: StftRawSample[]
  fuelSystemRawVerification?: FuelSystemRawSample[]
  widebandRawVerification?: WidebandRawSample[]
  pidAcquisition?: ObdPidAcquisitionStats
  throughput?: ObdThroughputStats
  manufacturerParams?: {
    status: "not_probed"
    note: string
    entries: unknown[]
  }
  analytics?: ObdTripAnalytics
}

export function emptyJourneyRecord(_vehicleId: string, registry: ObdCapabilityRegistry): CarObdJourneyRecord {
  return {
    schemaVersion: OBD_JOURNEY_SCHEMA_VERSION,
    decoderVersion: OBD_DECODER_VERSION,
    capabilityRegistry: registry,
    phases: [],
    dtcSnapshots: { start: null, end: null },
    frames: [],
    diagnostics: [],
    manufacturerParams: {
      status: "not_probed",
      note:
        "Mazda PCM/TCM extended parameters are not probed in-app until verified per docs/obd2/mazda-manufacturer-pids.md.",
      entries: [],
    },
  }
}