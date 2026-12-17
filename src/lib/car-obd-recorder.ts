import type { ElmTransceive } from "./obd-el"
import type {
  CarObdJourneyRecord,
  FuelSystemRawSample,
  ObdCapabilityEntry,
  ObdPidValue,
  ObdTelemetryFrame,
  StftRawSample,
  WidebandRawSample,
} from "./car-obd-schema"
import { emptyJourneyRecord } from "./car-obd-schema"
import { computePidAcquisitionStats, type PidScheduleSample } from "./car-obd-acquisition"
import { decodeFuelSystemByte, decodeMode01Pid } from "./car-obd-decode"
import { probeQualityFromDecode } from "./car-obd-capability"
import { parseMode01Response } from "./car-obd-response"
import {
  SNAPSHOT_INTERVAL_MS,
  backoffIntervalMs,
  baseIntervalMs,
  commandTimeoutMs,
  freshnessMs,
  normalizePid,
  selectNextPid,
  type PidScheduleState,
} from "./car-obd-scheduler"
import { appendPhaseIfChanged, detectJourneyPhase, signalLastNumber } from "./car-obd-journey-phase"
import { captureDtcSnapshot, captureFreezeFrames } from "./car-obd-dtc"

const DIAGNOSTIC_CAP = 400
const STFT_RAW_CAP = 250
const FUEL_RAW_CAP = 250
const WB_RAW_CAP = 120

type PollState = {
  pidState: Record<string, PidScheduleState>
  lastValue: Record<string, ObdPidValue>
  failureCounts: Record<string, { attempts: number; failures: number }>
  nextSnapshotAt: number
  lastSnapshotAt: number | null
  coolantFramingNoted: boolean
}

export type ObdRecorderOptions = {
  /** When true, low-speed engine-on time is classified as parked_diagnostic instead of stationary. */
  manualParkedDiagnostic?: boolean
}

export type ObdRecorderSession = {
  record: CarObdJourneyRecord
  t0: number
  poll: PollState
  prevRpm: number | null
  prevPhase: import("./car-obd-schema").JourneyPhase
  targetPeriodMs: number
  loopSamples: number[]
  manualParkedDiagnostic: boolean
  pidSuccesses: PidScheduleSample[]
}

async function configureAdapter(elm: ElmTransceive) {
  for (const command of ["ATE0", "ATL0", "ATS1", "ATH1"]) {
    try {
      await elm(command, 500)
    } catch {
      return
    }
  }
}

export async function startObdRecorderSession(
  registry: import("./car-obd-schema").ObdCapabilityRegistry,
  elm: ElmTransceive,
  options: ObdRecorderOptions = {},
): Promise<ObdRecorderSession> {
  await configureAdapter(elm)
  const record = emptyJourneyRecord(registry.vehicleId, registry)
  const start = await captureDtcSnapshot(elm)
  if (start.stored.length > 0) {
    start.freezeFrames = await captureFreezeFrames(elm, start.stored.length)
  }
  record.dtcSnapshots.start = start

  return {
    record,
    t0: Date.now(),
    poll: {
      pidState: {},
      lastValue: {},
      failureCounts: {},
      nextSnapshotAt: 0,
      lastSnapshotAt: null,
      coolantFramingNoted: false,
    },
    prevRpm: null,
    prevPhase: "unknown",
    targetPeriodMs: SNAPSHOT_INTERVAL_MS,
    loopSamples: [],
    manualParkedDiagnostic: options.manualParkedDiagnostic === true,
    pidSuccesses: [],
  }
}

export async function finishObdRecorderSession(
  session: ObdRecorderSession,
  elm: ElmTransceive,
): Promise<CarObdJourneyRecord> {
  const end = await captureDtcSnapshot(elm)
  if (end.stored.length > 0) {
    end.freezeFrames = await captureFreezeFrames(elm, end.stored.length)
  }
  session.record.dtcSnapshots.end = end
  attachFailureRates(session)
  session.record.pidAcquisition = computePidAcquisitionStats(
    session.record.capabilityRegistry.supported,
    session.pidSuccesses,
    session.record.frames,
    Date.now() - session.t0,
  )

  const loops = session.loopSamples
  session.record.throughput = {
    measuredLoopMs: loops,
    meanLoopMs: loops.length ? Math.round((loops.reduce((a, b) => a + b, 0) / loops.length) * 10) / 10 : null,
    effectiveHz:
      loops.length && session.record.frames.length
        ? Math.round((session.record.frames.length / (loops.reduce((a, b) => a + b, 0) / 1000)) * 100) / 100
        : null,
    adaptedTargetPeriodMs: session.targetPeriodMs,
  }
  return session.record
}

function trackFailure(session: ObdRecorderSession, pid: string, failed: boolean) {
  const row = session.poll.failureCounts[pid] ?? { attempts: 0, failures: 0 }
  row.attempts += 1
  if (failed) row.failures += 1
  session.poll.failureCounts[pid] = row
}

function pushDiagnostic(session: ObdRecorderSession, event: CarObdJourneyRecord["diagnostics"][number]) {
  if (session.record.diagnostics.length >= DIAGNOSTIC_CAP) return
  session.record.diagnostics.push(event)
}

function projectSignals(session: ObdRecorderSession, now: number): Record<string, ObdPidValue> {
  const out: Record<string, ObdPidValue> = {}
  for (const [signal, row] of Object.entries(session.poll.lastValue)) {
    const entry = session.record.capabilityRegistry.supported.find(
      (item) => item.pid.toUpperCase() === row.pid.toUpperCase(),
    )
    const measured = Date.parse(row.sampledAt)
    const age = now - measured
    const freshFor = freshnessMs(baseIntervalMs(row.pid, entry?.tier ?? "slow"))
    out[signal] = !Number.isFinite(measured) || age > freshFor ? { ...row, quality: "stale" } : { ...row, quality: "valid" }
  }
  return out
}

async function acquirePid(session: ObdRecorderSession, elm: ElmTransceive, entry: ObdCapabilityEntry, now: number) {
  const key = normalizePid(entry.pid)
  const state = session.poll.pidState[key] ?? { nextDueAt: 0, consecutiveFailures: 0 }
  const hex = key.slice(2)
  const reqAt = now
  let raw = ""
  try {
    raw = await elm(entry.pid, commandTimeoutMs(entry.pid))
  } catch {
    raw = ""
  }
  const latencyMs = Math.max(0, Date.now() - reqAt)
  const parsed = parseMode01Response(raw, hex)
  let quality = parsed.quality === "valid" ? probeQualityFromDecode(entry.pid, parsed.quality, parsed.payload) : parsed.quality
  const failed = quality !== "valid"
  trackFailure(session, entry.pid, failed)
  state.consecutiveFailures = failed ? state.consecutiveFailures + 1 : 0
  if (!failed) state.lastSuccessAt = now
  state.nextDueAt = now + backoffIntervalMs(baseIntervalMs(entry.pid, entry.tier), state.consecutiveFailures)
  session.poll.pidState[key] = state

  const t_s = Math.round((now - session.t0) / 100) / 10
  if (failed) {
    pushDiagnostic(session, {
      at: new Date(now).toISOString(),
      t_s,
      kind: "request_error",
      pid: entry.pid,
      command: entry.pid,
      latencyMs,
      raw: raw.slice(0, 500) || undefined,
      detail: parsed.detail ?? quality,
    })
    if (
      entry.pid.toUpperCase() === "0105" &&
      !session.poll.coolantFramingNoted &&
      (parsed.detail === "command_echo" || quality === "mismatch")
    ) {
      session.poll.coolantFramingNoted = true
      pushDiagnostic(session, {
        at: new Date(now).toISOString(),
        t_s,
        kind: "request_error",
        pid: "0105",
        command: "0105",
        latencyMs,
        raw: raw.slice(0, 500) || undefined,
        detail:
          "Coolant PID 0105 uses (A-40) and previously decoded. This failure is framing: the adapter returned only the command echo, or a 41 frame for a different PID. Responses are now read through '>', echoes are not malformed, and 0105 is polled on its own 1s schedule.",
      })
    }
    return
  }

  if (parsed.alternateResponses?.length) {
    pushDiagnostic(session, {
      at: new Date(now).toISOString(),
      t_s,
      kind: "request_error",
      pid: entry.pid,
      command: entry.pid,
      latencyMs,
      raw: raw.slice(0, 500) || undefined,
      detail: `multi_ecu:${parsed.alternateResponses.length}`,
    })
  }

  session.pidSuccesses.push({ pid: entry.pid, tier: entry.tier, successAt: now })
  const sampledAt = new Date(reqAt).toISOString()
  const keepRaw = hex === "06" || hex === "03" || hex === "34"
  for (const dec of decodeMode01Pid(hex, parsed.payload)) {
    const row: ObdPidValue = {
      pid: entry.pid,
      signal: dec.signal,
      value: dec.value,
      unit: dec.unit,
      sampledAt,
      quality: "valid",
      latencyMs,
      raw: keepRaw ? raw.slice(0, 500) : undefined,
      responderId: parsed.responderId,
    }
    session.poll.lastValue[dec.signal] = row
  }

  if (hex === "03" && parsed.payload.length >= 2) {
    const list = session.record.fuelSystemRawVerification ?? []
    if (list.length < FUEL_RAW_CAP) {
      const sample: FuelSystemRawSample = {
        at: sampledAt,
        raw: raw.slice(0, 500),
        bank1Byte: parsed.payload[0],
        bank2Byte: parsed.payload[1],
        bank1Status: decodeFuelSystemByte(parsed.payload[0]),
        bank2Status: decodeFuelSystemByte(parsed.payload[1]),
        responderId: parsed.responderId,
      }
      list.push(sample)
      session.record.fuelSystemRawVerification = list
    }
  }

  if (hex === "34" && parsed.payload.length >= 2) {
    const list = session.record.widebandRawVerification ?? []
    if (list.length < WB_RAW_CAP) {
      const meas = decodeMode01Pid(hex, parsed.payload).find((d) => d.signal === "wb_34_meas_equiv_ratio")
      const sample: WidebandRawSample = {
        at: sampledAt,
        raw: raw.slice(0, 500),
        pid: entry.pid,
        payloadHex: parsed.payload.map((x) => x.toString(16).padStart(2, "0")).join(" "),
        measEquivRatio: typeof meas?.value === "number" ? meas.value : null,
        responderId: parsed.responderId,
      }
      list.push(sample)
      session.record.widebandRawVerification = list
    }
  }

  if (hex === "06") {
    const decoded = decodeMode01Pid(hex, parsed.payload).find((item) => item.signal === "stft_pct")
    const dataByte = parsed.payload[0]
    if (decoded && typeof decoded.value === "number" && dataByte != null) {
      const sample: StftRawSample = {
        at: sampledAt,
        raw: raw.slice(0, 500),
        dataByte,
        decodedPct: decoded.value,
      }
      const list = session.record.stftRawVerification ?? []
      if (list.length < STFT_RAW_CAP) {
        list.push(sample)
        session.record.stftRawVerification = list
      }
    }
  }
}

/**
 * One serialized PID request, then a snapshot only when the snapshot clock is due.
 * Returns null when this tick acquired a PID but did not emit a row.
 */
export async function obdRecorderTick(
  session: ObdRecorderSession,
  elm: ElmTransceive,
  gps?: { lat: number; lng: number; accuracy_m?: number },
  now = Date.now(),
): Promise<ObdTelemetryFrame | null> {
  if (!session.record.dtcSnapshots.start) return null

  const due = selectNextPid(session.record.capabilityRegistry.supported, session.poll.pidState, now)
  if (due) await acquirePid(session, elm, due, now)

  const snapshotDue = session.record.frames.length === 0 || now >= session.poll.nextSnapshotAt
  if (!snapshotDue) return null

  const signals = projectSignals(session, now)
  const t_s = Math.round((now - session.t0) / 100) / 10
  const iso = new Date(now).toISOString()
  const rpm = signalLastNumber(signals, "rpm")
  const speed = signalLastNumber(signals, "speed_kmh")
  const runtimeRow = signals.runtime_s
  const runtimeCandidate = runtimeRow?.quality === "valid" ? runtimeRow.value : null
  const runtime_s = typeof runtimeCandidate === "number" ? runtimeCandidate : null

  const phase = detectJourneyPhase({
    rpm,
    speed,
    runtime_s,
    runtimeFresh: runtime_s != null,
    prevRpm: session.prevRpm,
    elapsed_s: t_s,
    prevPhase: session.prevPhase,
    manualParkedDiagnostic: session.manualParkedDiagnostic,
  })
  session.prevPhase = phase
  session.prevRpm = rpm
  session.record.phases = appendPhaseIfChanged(session.record.phases, phase, iso, t_s)

  const frame: ObdTelemetryFrame = {
    t_s,
    iso,
    phase,
    signals,
    lat: gps?.lat,
    lng: gps?.lng,
    accuracy_m: gps?.accuracy_m,
  }
  session.record.frames.push(frame)
  if (session.poll.lastSnapshotAt != null) session.loopSamples.push(now - session.poll.lastSnapshotAt)
  session.poll.lastSnapshotAt = now
  session.poll.nextSnapshotAt = now + SNAPSHOT_INTERVAL_MS
  return frame
}

export function frameToLegacySample(frame: ObdTelemetryFrame): import("./car-mock").ObdTripSample {
  const num = (key: string) => signalLastNumber(frame.signals, key)
  const fuel = frame.signals.fuelSystemBank1
  return {
    t_s: frame.t_s,
    iso: frame.iso,
    phase: frame.phase,
    speed_kmh: num("speed_kmh"),
    rpm: num("rpm"),
    coolant_c: num("coolant_c"),
    load_pct: num("load_pct"),
    throttle_pct: num("throttle_pct"),
    stft_pct: num("stft_pct"),
    ltft_pct: num("ltft_pct"),
    maf_gs: num("maf_gs"),
    voltage_v: num("voltage_v"),
    map_kpa: num("map_kpa"),
    iat_c: num("iat_c"),
    ignition_timing_deg: num("ignition_timing_deg"),
    pedal_d_pct: num("pedal_d_pct"),
    fuel_level_pct: num("fuel_level_pct"),
    baro_kpa: num("baro_kpa"),
    ambient_c: num("ambient_c"),
    runtime_s: num("runtime_s"),
    fuel_system_status: typeof fuel?.value === "string" ? fuel.value : null,
    o2_b1s1_v: num("o2_14_v"),
    lat: frame.lat,
    lng: frame.lng,
    accuracy_m: frame.accuracy_m,
    signals: frame.signals,
  }
}

export function attachFailureRates(session: ObdRecorderSession) {
  session.record.diagnostics.push({
    at: new Date().toISOString(),
    t_s: 0,
    kind: "throughput",
    detail: JSON.stringify(session.poll.failureCounts),
  })
}
