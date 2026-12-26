import type { AppSettings } from "../config/settings"
import type { SleepStageBreakdown } from "./sleep-analytics"

export type SleepStageColorKey = keyof SleepStageBreakdown

export type SleepStageColors = Record<SleepStageColorKey, string>

export const DEFAULT_SLEEP_STAGE_COLORS: SleepStageColors = {
  deep: "#4f46e5",
  light: "#38bdf8",
  rem: "#a78bfa",
  awake: "#94a3b8",
}

function normalizeHex(value: string | undefined): string | null {
  if (!value?.trim()) return null
  const v = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase()
  return null
}

export function resolveSleepStageColors(
  from?: Partial<SleepStageColors> | null,
): SleepStageColors {
  return {
    deep: normalizeHex(from?.deep) ?? DEFAULT_SLEEP_STAGE_COLORS.deep,
    light: normalizeHex(from?.light) ?? DEFAULT_SLEEP_STAGE_COLORS.light,
    rem: normalizeHex(from?.rem) ?? DEFAULT_SLEEP_STAGE_COLORS.rem,
    awake: normalizeHex(from?.awake) ?? DEFAULT_SLEEP_STAGE_COLORS.awake,
  }
}

export function sleepStageColorsFromSettings(
  settings: Pick<AppSettings, "health">,
): SleepStageColors {
  return resolveSleepStageColors(settings.health?.sleepStages)
}