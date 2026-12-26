import { useMemo } from "react"
import { useSettings } from "../config/settings-store"
import { sleepStageColorsFromSettings, type SleepStageColors } from "../lib/sleep-stage-colors"

export function useSleepStageColors(): SleepStageColors {
  const settings = useSettings()
  return useMemo(() => sleepStageColorsFromSettings(settings), [settings.health?.sleepStages])
}