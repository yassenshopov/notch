import { Geolocation } from "@capacitor/geolocation"
import { NotchVehicle } from "@notch/vehicle"
import type { CarTrip, ObdTripSample } from "./car-mock"
import type { CarObdJourneyRecord } from "./car-obd-schema"
import { estimateDistanceKm } from "./car-obd-telemetry"
import { readDriveObdFastBundle } from "./obd-el"
import { isMobileNotch } from "./platform/runtime"
import type { StoredCarTrip } from "./car-trip-store"
import { saveTrip } from "./car-trip-store"
import { discoverCapabilityRegistry, loadCapabilityRegistry } from "./car-obd-capability"
import {
  finishObdRecorderSession,
  frameToLegacySample,
  obdRecorderTick,
  startObdRecorderSession,
} from "./car-obd-recorder"
import { finalizeJourneyRecord } from "./car-obd-analytics"
import type { ObdRecorderSession } from "./car-obd-recorder"

type DriveState = "idle" | "connecting" | "driving" | "stopping"

export type DriveCallbacks = {
  onState?: (s: DriveState) => void
  onError?: (msg: string) => void
}

let active = false
let samples: ObdTripSample[] = []
let gpsPath: [number, number][] = []
let lastGps: { lat: number; lng: number; accuracy_m?: number } | null = null
let t0 = 0
let watchId: string | null = null
let pollTimer: ReturnType<typeof setTimeout> | null = null
let pollInFlight = false
let useNativeObd = false
let useV2Recorder = true
let recorderSession: ObdRecorderSession | null = null
let obdRecord: CarObdJourneyRecord | null = null
let latestSample: ObdTripSample | null = null
let liveSampleCount = 0
let nativeSampleListener: { remove: () => void } | null = null
let driveEndListener: { remove: () => void } | null = null
let notificationEndVehicleId = "mazda6"
let targetPeriodMs = 280
const liveListeners = new Set<(s: DriveLiveState) => void>()
const tripSavedListeners = new Set<(trip: CarTrip) => void>()

export function subscribeDriveTripSaved(fn: (trip: CarTrip) => void): () => void {
  tripSavedListeners.add(fn)
  return () => tripSavedListeners.delete(fn)
}

function emitTripSaved(trip: CarTrip) {
  for (const fn of tripSavedListeners) fn(trip)
}

export type DriveLiveState = {
  active: boolean
  sampleCount: number
  latest: ObdTripSample | null
  elapsedSec: number
  phase?: string
}

function emitLive() {
  const st = getDriveLiveState()
  for (const fn of liveListeners) fn(st)
}

export function getDriveLiveState(): DriveLiveState {
  return {
    active,
    sampleCount: liveSampleCount,
    latest: latestSample,
    elapsedSec: active && t0 ? Math.round((Date.now() - t0) / 100) / 10 : 0,
    phase: latestSample?.phase,
  }
}

export function subscribeDriveLive(fn: (s: DriveLiveState) => void): () => void {
  liveListeners.add(fn)
  fn(getDriveLiveState())
  return () => liveListeners.delete(fn)
}

function numOrNull(v: unknown): number | null {
  if (v == null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function parseDriveSampleJson(json: string): ObdTripSample | null {
  try {
    const raw = JSON.parse(json) as Record<string, unknown>
    if (raw.speed_kmh === undefined && raw.rpm === undefined && raw.sample !== undefined) return null
    return {
      t_s: Number(raw.t_s),
      iso: String(raw.iso ?? ""),
      phase: typeof raw.phase === "string" ? (raw.phase as ObdTripSample["phase"]) : undefined,
      speed_kmh: numOrNull(raw.speed_kmh),
      rpm: numOrNull(raw.rpm),
      coolant_c: numOrNull(raw.coolant_c),
      load_pct: numOrNull(raw.load_pct),
      throttle_pct: raw.throttle_pct === undefined ? null : numOrNull(raw.throttle_pct),
      stft_pct: numOrNull(raw.stft_pct),
      ltft_pct: numOrNull(raw.ltft_pct),
      maf_gs: numOrNull(raw.maf_gs),
      voltage_v: numOrNull(raw.voltage_v),
      iat_c: numOrNull(raw.iat_c),
      fuel_system_status: typeof raw.fuel_system_status === "string" ? raw.fuel_system_status : null,
      o2_b1s1_v: numOrNull(raw.o2_b1s1_v),
      pedal_d_pct: numOrNull(raw.pedal_d_pct),
      lat: raw.lat != null ? Number(raw.lat) : undefined,
      lng: raw.lng != null ? Number(raw.lng) : undefined,
      accuracy_m: raw.accuracy_m != null ? Number(raw.accuracy_m) : undefined,
    }
  } catch {
    return null
  }
}

export async function ensureDriveNotificationListener(vehicleId: string) {
  notificationEndVehicleId = vehicleId
  if (driveEndListener) return
  driveEndListener = await NotchVehicle.addListener("driveEndRequested", () => {
    if (!active) return
    void stopMobileDrive(notificationEndVehicleId)
      .then((trip) => {
        if (trip) emitTripSaved(trip)
      })
      .catch(() => undefined)
  })
}

async function attachNativeDriveListener() {
  await nativeSampleListener?.remove()
  nativeSampleListener = await NotchVehicle.addListener("driveSample", (evt) => {
    const row = parseDriveSampleJson(evt.json)
    if (!row || !active) return
    latestSample = row
    liveSampleCount += 1
    emitLive()
  })
}

function detachNativeDriveListener() {
  void nativeSampleListener?.remove()
  nativeSampleListener = null
}

export async function connectObdAdapter(nameHint = "Vlink") {
  const bonded = await NotchVehicle.listBondedDevices()
  const hit =
    bonded.devices.find((d) => d.name.toLowerCase().includes(nameHint.toLowerCase())) ??
    bonded.devices[0]
  if (!hit) throw new Error("No bonded OBD adapter — pair Android-Vlink in system Bluetooth first.")
  return NotchVehicle.connect({ address: hit.address, nameHint })
}

export async function startMobileDrive(cb?: DriveCallbacks): Promise<void> {
  if (active) return
  active = true
  samples = []
  gpsPath = []
  lastGps = null
  latestSample = null
  liveSampleCount = 0
  obdRecord = null
  recorderSession = null
  t0 = Date.now()
  targetPeriodMs = 280
  cb?.onState?.("connecting")

  try {
    await connectObdAdapter()
    await Geolocation.requestPermissions()
    const perm = await Geolocation.checkPermissions()
    if (perm.location !== "granted" && perm.coarseLocation !== "granted") {
      throw new Error("Location permission required for trip maps")
    }

    useNativeObd = isMobileNotch()
    if (useNativeObd) {
      await attachNativeDriveListener()
      await NotchVehicle.startDriveLogging()
      await NotchVehicle.setKeepScreenOn({ on: true })
    } else {
      if (useV2Recorder) {
        const registry = (await loadCapabilityRegistry("mazda6")) ?? (await discoverCapabilityRegistry("mazda6", elmTransceive))
        recorderSession = await startObdRecorderSession(registry, elmTransceive)
      }
      watchId = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 500 },
        (pos, err) => {
          if (err || !pos) return
          const { latitude, longitude, accuracy } = pos.coords
          lastGps = { lat: latitude, lng: longitude, accuracy_m: accuracy ?? undefined }
          if (gpsPath.length === 0 || distanceM(gpsPath[gpsPath.length - 1], [latitude, longitude]) > 2.5) {
            gpsPath.push([latitude, longitude])
          }
        },
      )
      scheduleJsPoll()
    }

    cb?.onState?.("driving")
  } catch (e) {
    active = false
    detachNativeDriveListener()
    latestSample = null
    liveSampleCount = 0
    emitLive()
    cb?.onState?.("idle")
    cb?.onError?.(e instanceof Error ? e.message : String(e))
    throw e
  }
}

async function elmTransceive(command: string, waitMs = 280) {
  const { response } = await NotchVehicle.transceive({ command, waitMs })
  return response
}

/** Browser fallback — one poll at a time, no overlap on the BT socket. */
function scheduleJsPoll() {
  if (!active) return
  const delay = recorderSession ? 15 : targetPeriodMs
  pollTimer = setTimeout(() => {
    void pollSampleJs().finally(() => {
      if (active) scheduleJsPoll()
    })
  }, delay)
}

async function pollSampleJs() {
  if (!active || pollInFlight) return
  pollInFlight = true
  const loopStart = Date.now()
  try {
    if (recorderSession) {
      const frame = await obdRecorderTick(recorderSession, elmTransceive, lastGps ?? undefined)
      if (frame) {
        const row = frameToLegacySample(frame)
        samples.push(row)
        latestSample = row
        liveSampleCount = samples.length
        targetPeriodMs = recorderSession.targetPeriodMs
        emitLive()
      }
    } else {
      const now = Date.now()
      const live = await readDriveObdFastBundle(elmTransceive, true)
      const row: ObdTripSample = {
        t_s: Math.round((now - t0) / 100) / 10,
        iso: new Date(now).toISOString(),
        speed_kmh: live.speed_kmh,
        rpm: live.rpm,
        coolant_c: live.coolant_c,
        load_pct: live.load_pct,
        throttle_pct: live.throttle_pct,
      }
      if (lastGps) {
        row.lat = lastGps.lat
        row.lng = lastGps.lng
        row.accuracy_m = lastGps.accuracy_m
      }
      samples.push(row)
      latestSample = row
      liveSampleCount = samples.length
      emitLive()
    }
  } catch {
    /* keep driving */
  } finally {
    pollInFlight = false
    if (!recorderSession) {
      const elapsed = Date.now() - loopStart
      if (elapsed > targetPeriodMs * 1.2) targetPeriodMs = Math.min(600, targetPeriodMs + 30)
    }
  }
}

function parseNativeGpsPath(raw: unknown): [number, number][] {
  if (!Array.isArray(raw)) return []
  const out: [number, number][] = []
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2) continue
    const lat = Number(pt[0])
    const lng = Number(pt[1])
    if (Number.isFinite(lat) && Number.isFinite(lng)) out.push([lat, lng])
  }
  return out
}

function mapNativeSample(s: Record<string, unknown>): ObdTripSample {
  return {
    t_s: Number(s.t_s),
    iso: String(s.iso ?? ""),
    phase: typeof s.phase === "string" ? (s.phase as ObdTripSample["phase"]) : undefined,
    speed_kmh: numOrNull(s.speed_kmh),
    rpm: numOrNull(s.rpm),
    coolant_c: numOrNull(s.coolant_c),
    load_pct: numOrNull(s.load_pct),
    throttle_pct: s.throttle_pct === undefined ? null : numOrNull(s.throttle_pct),
    stft_pct: numOrNull(s.stft_pct),
    ltft_pct: numOrNull(s.ltft_pct),
    maf_gs: numOrNull(s.maf_gs),
    voltage_v: numOrNull(s.voltage_v),
    iat_c: numOrNull(s.iat_c),
    fuel_system_status: typeof s.fuel_system_status === "string" ? s.fuel_system_status : null,
    o2_b1s1_v: numOrNull(s.o2_b1s1_v),
    pedal_d_pct: numOrNull(s.pedal_d_pct),
    lat: s.lat != null ? Number(s.lat) : undefined,
    lng: s.lng != null ? Number(s.lng) : undefined,
    accuracy_m: s.accuracy_m != null ? Number(s.accuracy_m) : undefined,
  }
}

export async function stopMobileDrive(vehicleId = "mazda6"): Promise<CarTrip | null> {
  if (!active && samples.length === 0) return null
  active = false
  detachNativeDriveListener()
  latestSample = null
  liveSampleCount = 0
  emitLive()
  if (pollTimer) clearTimeout(pollTimer)
  pollTimer = null
  if (watchId) {
    await Geolocation.clearWatch({ id: watchId })
    watchId = null
  }

  let telemetry: ObdTripSample[] = samples
  let nativePath: [number, number][] = []

  if (useNativeObd) {
    await NotchVehicle.setKeepScreenOn({ on: false }).catch(() => undefined)
    const stopped = await NotchVehicle.stopDriveLogging()
    nativePath = parseNativeGpsPath(stopped.gpsPath)
    if (stopped.samples && stopped.samples.length > 0) {
      telemetry = stopped.samples.map((s) => mapNativeSample(s as unknown as Record<string, unknown>))
    }
    const rawRecord = (stopped as { obdRecord?: CarObdJourneyRecord }).obdRecord
    if (rawRecord) {
      const rec = rawRecord as CarObdJourneyRecord
      obdRecord = finalizeJourneyRecord({
        ...rec,
        schemaVersion: rec.schemaVersion ?? "1.0.0",
        decoderVersion: rec.decoderVersion ?? "0.3.0",
        phases: rec.phases ?? [],
        frames: rec.frames ?? [],
        diagnostics: rec.diagnostics ?? [],
        capabilityRegistry: rec.capabilityRegistry ?? {
          vehicleId,
          discoveredAt: new Date(t0).toISOString(),
          decoderVersion: "0.3.0",
          bitmapBases: [],
          supported: [],
          unsupportedExplicit: [],
        },
        dtcSnapshots: rec.dtcSnapshots ?? { start: null, end: null },
      })
    }
  } else if (recorderSession) {
    const finished = await finishObdRecorderSession(recorderSession, elmTransceive)
    obdRecord = finalizeJourneyRecord(finished)
    await NotchVehicle.stopDriveLogging().catch(() => undefined)
  } else {
    await NotchVehicle.stopDriveLogging()
  }

  if (telemetry.length === 0) return null

  const startedAt = new Date(t0).toISOString()
  const endedAt = new Date().toISOString()
  const distanceKm = estimateDistanceKm(telemetry)
  const durationMin = Math.round(((Date.now() - t0) / 60000) * 10) / 10
  const speeds = telemetry.map((s) => s.speed_kmh).filter((v): v is number => v != null)
  const rpms = telemetry.map((s) => s.rpm).filter((v): v is number => v != null)
  const maxSpeed = speeds.length ? Math.max(...speeds) : undefined
  const maxRpm = rpms.length ? Math.max(...rpms) : undefined

  const pathFromTelemetry = telemetry
    .filter((s) => s.lat != null && s.lng != null)
    .map((s) => [s.lat!, s.lng!] as [number, number])

  const path: [number, number][] =
    nativePath.length >= 2 ? nativePath : gpsPath.length >= 2 ? gpsPath : pathFromTelemetry

  const trip: StoredCarTrip = {
    vehicleId,
    id: `trip-${Date.now()}`,
    title: "Drive",
    status: "completed",
    startedAt,
    endedAt,
    distanceKm,
    durationMin,
    from: "GPS start",
    to: "GPS end",
    peakSpeedKmh: maxSpeed,
    peakRpm: maxRpm,
    telemetry,
    obdRecord: obdRecord ?? undefined,
    gpsPath: path,
    route:
      path.length >= 2
        ? { source: "gps", path, label: "GPS + OBD logged on Android" }
        : undefined,
  }

  await saveTrip(trip)
  useNativeObd = false
  recorderSession = null
  emitTripSaved(trip)
  return trip
}

function distanceM(a: [number, number], b: [number, number]) {
  const lat1 = (a[0] * Math.PI) / 180
  const lat2 = (b[0] * Math.PI) / 180
  const dLat = lat2 - lat1
  const dLng = ((b[1] - a[1]) * Math.PI) / 180
  const x =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(x))
}

export function isDriveActive() {
  return active
}