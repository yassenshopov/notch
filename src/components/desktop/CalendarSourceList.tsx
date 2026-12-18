import { Check, RotateCcw } from "lucide-react"
import type { CalendarSource } from "../../lib/calendar"
import { resolveCalendarColor } from "../../lib/calendar-colors"
import { cn } from "../../lib/utils"

type Props = {
  calendars: CalendarSource[]
  hiddenIds: readonly string[]
  colorOverrides: Record<string, string>
  onToggle: (calendarId: string) => void
  onColorChange: (calendarId: string, color: string | null) => void
}

export function CalendarSourceList({
  calendars,
  hiddenIds,
  colorOverrides,
  onToggle,
  onColorChange,
}: Props) {
  const hidden = new Set(hiddenIds)

  if (calendars.length === 0) {
    return (
      <p className="px-3 py-2 text-[12px] text-black/40 dark:text-white/40">No calendars</p>
    )
  }

  return (
    <ul className="space-y-1">
      {calendars.map((cal, index) => {
        const visible = !hidden.has(cal.id)
        const displayColor = resolveCalendarColor(cal.id, cal.color, colorOverrides, index)
        const customized = Boolean(colorOverrides[cal.id])
        return (
          <li key={cal.id} className="flex items-center gap-1.5 rounded-lg px-1 py-0.5">
            <button
              type="button"
              onClick={() => onToggle(cal.id)}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              <span
                className={cn(
                  "flex size-[18px] shrink-0 items-center justify-center rounded-[4px] border-2 transition-opacity",
                  visible ? "border-transparent" : "border-black/15 bg-transparent dark:border-white/20",
                )}
                style={visible ? { backgroundColor: displayColor } : undefined}
                aria-hidden
              >
                {visible ? <Check className="size-3 stroke-[3] text-white" /> : null}
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-[13px] font-medium leading-snug",
                  visible
                    ? "text-black/85 dark:text-white/90"
                    : "text-black/35 line-through dark:text-white/40",
                )}
                title={cal.summary}
              >
                {cal.summary}
              </span>
            </button>
            <input
              type="color"
              value={customized ? colorOverrides[cal.id]! : displayColor}
              onChange={(e) => onColorChange(cal.id, e.target.value)}
              onClick={(e) => e.stopPropagation()}
              className="size-8 shrink-0 cursor-pointer rounded-lg border border-black/10 bg-transparent p-0.5 dark:border-white/15"
              aria-label={`Color for ${cal.summary}`}
            />
            <button
              type="button"
              disabled={!customized}
              onClick={(e) => {
                e.stopPropagation()
                onColorChange(cal.id, null)
              }}
              className="shrink-0 rounded-full p-1.5 text-black/40 hover:bg-black/5 disabled:opacity-30 dark:text-white/40 dark:hover:bg-white/10"
              aria-label={`Reset color for ${cal.summary}`}
            >
              <RotateCcw className="size-3.5" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}