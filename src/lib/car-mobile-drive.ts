import { Geolocation } from "@capacitor/geolocation"
import { NotchVehicle } from "@notch/vehicle"
import type { CarTrip, ObdTripSample } from "./car-mock"
import { estimateDistanceKm } from "./car-obd-telemetry"
import { readDriveObdFastBundle } from "./obd-el"
import { isMobileNotch } from "./platform/runtime"
import type { StoredCarTrip } from "./car-trip-store"
import { saveTrip } from "./car-trip-store"

type DriveState = "idle" | "connecting" | "driving" | "stopping"

export type DriveCallbacks = {
  onState?: (s: DriveState) => void
  onError?: (msg: string) => void
}

let active = false
let samples: ObdTripSample[] = []
let gpsPath: [number, number][] = []
let lastGps: { lat: number; lng: number } | null = null
let t0 = 0
let watchId: string | null = null
let pollTimer: ReturnType<typeof setTimeout> | null = null
let pollInFlight = false
let lastSlowPoll = 0
let useNativeObd = false
let latestSample: ObdTripSample | null = null
let liveSampleCount = 0
let nativeSampleListener: { remove: () => void } | null = null
const liveListeners = new Set<(s: DriveLiveState) => void>()

export type DriveLiveState = {
  active: boolean
  sampleCount: number
  latest: ObdTripSample | null
  elapsedSec: number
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
  }
}

export function subscribeDriveLive(fn: (s: DriveLiveState) => void): () => void {
  liveListeners.add(fn)
  fn(getDriveLiveState())
  return () => liveListeners.delete(fn)
}

function parseDriveSampleJson(json: string): ObdTripSample | null {
  try {
    const raw = JSON.parse(json) as Record<string, unknown>
    if (raw.speed_kmh === undefined && raw.sample !== undefined) return null
    return {
      t_s: Number(raw.t_s),
      iso: String(raw.iso ?? ""),
      speed_kmh: Number(raw.speed_kmh ?? 0),
      rpm: Number(raw.rpm ?? 0),
      coolant_c: Number(raw.coolant_c ?? 0),
      load_pct: Number(raw.load_pct ?? 0),
      throttle_pct: raw.throttle_pct != null ? Number(raw.throttle_pct) : null,
      lat: raw.lat != null ? Number(raw.lat) : undefined,
      lng: raw.lng != null ? Number(raw.lng) : undefined,
      accuracy_m: raw.accuracy_m != null ? Number(raw.accuracy_m) : undefined,
    }
  } catch {
    return null
  }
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
  t0 = Date.now()
  lastSlowPoll = 0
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
    } else {
      watchId = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 500 },
        (pos, err) => {
          if (err || !pos) return
          const { latitude, longitude } = pos.coords
          lastGps = { lat: latitude, lng: longitude }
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

/** Browser fallback — one poll at a time, no overlap on the BT socket. */
function scheduleJsPoll() {
  if (!active) return
  pollTimer = setTimeout(() => {
    void pollSampleJs().finally(() => {
      if (active) scheduleJsPoll()
    })
  }, 40)
}

async function pollSampleJs() {
  if (!active || pollInFlight) return
  pollInFlight = true
  const elm = async (cmd: string, waitMs = 280) => {
    const { response } = await NotchVehicle.transceive({ command: cmd, waitMs })
    return response
  }
  try {
    const now = Date.now()
    const includeSlow = now - lastSlowPoll >= 5000
    const live = await readDriveObdFastBundle(elm, includeSlow)
    if (includeSlow) lastSlowPoll = now

    const row: ObdTripSample = {
      t_s: Math.round((now - t0) / 100) / 10,
      iso: new Date(now).toISOString(),
      speed_kmh: live.speed_kmh ?? 0,
      rpm: live.rpm ?? 0,
      coolant_c: live.coolant_c ?? 0,
      load_pct: live.load_pct ?? 0,
      throttle_pct: live.throttle_pct ?? null,
    }
    if (lastGps) {
      row.lat = lastGps.lat
      row.lng = lastGps.lng
    }
    samples.push(row)
    latestSample = row
    liveSampleCount = samples.length
    emitLive()
  } catch {
    /* keep driving */
  } finally {
    pollInFlight = false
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
    const stopped = await NotchVehicle.stopDriveLogging()
    nativePath = parseNativeGpsPath(stopped.gpsPath)
    if (stopped.samples && stopped.samples.length > 0) {
      telemetry = stopped.samples.map((s) => ({
        t_s: s.t_s,
        iso: s.iso,
        speed_kmh: s.speed_kmh,
        rpm: s.rpm,
        coolant_c: s.coolant_c,
        load_pct: s.load_pct,
        throttle_pct: s.throttle_pct,
        lat: s.lat,
        lng: s.lng,
        accuracy_m: s.accuracy_m,
      }))
    }
  } else {
    await NotchVehicle.stopDriveLogging()
  }

  if (telemetry.length === 0) return null

  const startedAt = new Date(t0).toISOString()
  const endedAt = new Date().toISOString()
  const distanceKm = estimateDistanceKm(telemetry)
  const durationMin = Math.round(((Date.now() - t0) / 60000) * 10) / 10
  const maxSpeed = Math.max(...telemetry.map((s) => s.speed_kmh))
  const maxRpm = Math.max(...telemetry.map((s) => s.rpm))

  const pathFromTelemetry = telemetry
    .filter((s) => s.lat != null && s.lng != null)
    .map((s) => [s.lat!, s.lng!] as [number, number])

  const path: [number, number][] =
    nativePath.length >= 2
      ? nativePath
      : gpsPath.length >= 2
        ? gpsPath
        : pathFromTelemetry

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
    gpsPath: path,
    route:
      path.length >= 2
        ? { source: "gps", path, label: "GPS + OBD logged on Android" }
        : undefined,
  }

  await saveTrip(trip)
  useNativeObd = false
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