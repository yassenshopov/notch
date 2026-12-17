import type { JourneyPhase, JourneyPhaseEvent, ObdPidValue } from "./car-obd-schema"

export type PhaseInputs = {
  rpm: number | null
  speed: number | null
  runtime_s: number | null
  /**
   * When false, `runtime_s` is missing or stale and must not enter or hold startup.
   * Omitted means a provided runtime is fresh.
   */
  runtimeFresh?: boolean
  prevRpm: number | null
  elapsed_s: number
  prevPhase: JourneyPhase
  /** User explicitly started a parked diagnostic session (live readout while stopped). */
  manualParkedDiagnostic?: boolean
}

export type ThermalState = "cold" | "warming" | "warm" | "unknown"

const CRANK_RPM_MIN = 80
const CRANK_RPM_MAX = 500
const IDLE_RPM_MAX = 1200
/** Coolant at or above this is no longer "cold" for trip summaries. */
export const WARM_COOLANT_C = 70
/** Coolant at or above this is treated as fully warmed for warm-idle fuel trim statistics. */
export const OPERATING_COOLANT_C = 85

export function detectJourneyPhase(input: PhaseInputs): JourneyPhase {
  const { rpm, speed, prevRpm, elapsed_s, prevPhase } = input
  const runtimeFresh = input.runtimeFresh !== false && input.runtime_s != null
  const runtime_s = runtimeFresh ? input.runtime_s : null
  const manualDiag = input.manualParkedDiagnostic === true

  if (rpm != null && rpm <= 5 && (speed == null || speed <= 1)) {
    if (prevPhase === "normal_driving" || prevPhase === "startup" || prevPhase === "stationary" || prevPhase === "parked_diagnostic") {
      return "engine_shutdown"
    }
    return "ignition_on_engine_off"
  }

  if (rpm != null && rpm >= CRANK_RPM_MIN && rpm <= CRANK_RPM_MAX && (speed == null || speed < 3)) {
    if (prevRpm != null && prevRpm <= 5) return "cranking"
    if (prevPhase === "cranking") return "cranking"
    if (prevPhase === "ignition_on_engine_off") return "cranking"
  }

  if (speed != null && speed > 5) return "normal_driving"

  if (runtime_s != null && runtime_s < 90 && rpm != null && rpm > CRANK_RPM_MAX) {
    return "startup"
  }

  if (rpm != null && rpm > CRANK_RPM_MAX && rpm < IDLE_RPM_MAX * 1.5 && (speed == null || speed <= 3)) {
    if (manualDiag && elapsed_s > 5) return "parked_diagnostic"
    if (!manualDiag) return "stationary"
  }

  if (prevPhase !== "unknown" && prevPhase !== "engine_shutdown" && prevPhase !== "startup") return prevPhase
  if (rpm != null && rpm > CRANK_RPM_MAX) return manualDiag ? "parked_diagnostic" : "stationary"
  return "unknown"
}

export function appendPhaseIfChanged(
  phases: JourneyPhaseEvent[],
  next: JourneyPhase,
  at: string,
  t_s: number,
): JourneyPhaseEvent[] {
  const last = phases[phases.length - 1]
  if (last?.phase === next) return phases
  return [...phases, { phase: next, at, t_s }]
}

export function signalNumber(signals: Record<string, ObdPidValue>, signal: string): number | null {
  const hit = signals[signal]
  if (!hit || hit.quality !== "valid") return null
  if (typeof hit.value === "number" && Number.isFinite(hit.value)) return hit.value
  return null
}

export function signalLastNumber(signals: Record<string, ObdPidValue>, signal: string): number | null {
  const hit = signals[signal]
  if (!hit || (hit.quality !== "valid" && hit.quality !== "stale")) return null
  if (typeof hit.value === "number" && Number.isFinite(hit.value)) return hit.value
  return null
}

export function isWarmEngine(coolant_c: number | null): boolean {
  return coolant_c != null && coolant_c >= WARM_COOLANT_C
}

export function isOperatingTemp(coolant_c: number | null): boolean {
  return coolant_c != null && coolant_c >= OPERATING_COOLANT_C
}

/** Missing coolant is unknown, not cold. */
export function thermalState(coolant_c: number | null): ThermalState {
  if (coolant_c == null || !Number.isFinite(coolant_c)) return "unknown"
  if (coolant_c >= OPERATING_COOLANT_C) return "warm"
  if (coolant_c >= WARM_COOLANT_C) return "warming"
  return "cold"
}