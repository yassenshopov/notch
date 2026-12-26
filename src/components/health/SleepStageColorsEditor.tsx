import { getSettings, updateSettings, useSettings } from "../../config/settings-store"
import {
  DEFAULT_SLEEP_STAGE_COLORS,
  resolveSleepStageColors,
  type SleepStageColorKey,
} from "../../lib/sleep-stage-colors"
import { cn } from "../../lib/utils"
import { SleepStageBar } from "./SleepStageBar"

const STAGE_LABELS: { key: SleepStageColorKey; label: string }[] = [
  { key: "deep", label: "Deep" },
  { key: "light", label: "Light" },
  { key: "rem", label: "REM" },
  { key: "awake", label: "Awake" },
]

type Props = {
  className?: string
}

export function SleepStageColorsEditor({ className }: Props) {
  const settings = useSettings()
  const colors = resolveSleepStageColors(settings.health?.sleepStages)

  const patchColor = (key: SleepStageColorKey, hex: string) => {
    void updateSettings({
      health: { ...getSettings().health, sleepStages: { ...colors, [key]: hex } },
    })
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <SleepStageBar
        stages={{ deep: 22, light: 48, rem: 24, awake: 6 }}
        colors={colors}
        showLegend
      />
      <div className="grid grid-cols-2 gap-2">
        {STAGE_LABELS.map(({ key, label }) => (
          <label
            key={key}
            className="flex items-center justify-between gap-2 rounded-xl border border-black/10 px-2 py-1.5 dark:border-white/15"
          >
            <span className="text-[11px] font-medium">{label}</span>
            <input
              type="color"
              value={colors[key]}
              onChange={(e) => patchColor(key, e.target.value)}
              className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent p-0"
              aria-label={`${label} sleep stage color`}
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        className="self-start text-[11px] font-medium text-black/45 underline-offset-2 hover:text-black/70 hover:underline dark:text-white/45 dark:hover:text-white/70"
        onClick={() =>
          void updateSettings({
            health: {
              ...getSettings().health,
              sleepStages: { ...DEFAULT_SLEEP_STAGE_COLORS },
            },
          })
        }
      >
        Reset to defaults
      </button>
    </div>
  )
}