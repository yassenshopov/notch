import type { NotchPanel } from "../../lib/panel-routing"
import { cn } from "../../lib/utils"

export const MOBILE_PRIMARY_PANELS: NotchPanel[] = [
  "overview",
  "car",
  "weather",
  "spotify",
  "calendar",
  "settings",
]

const LABELS: Partial<Record<NotchPanel, string>> = {
  overview: "Overview",
  car: "Car",
  weather: "Weather",
  spotify: "Spotify",
  calendar: "Calendar",
  settings: "Settings",
}

type Props = {
  active: NotchPanel
  panels: NotchPanel[]
  onSelect: (p: NotchPanel) => void
}

export function MobileTabBar({ active, panels, onSelect }: Props) {
  return (
    <nav
      className="shrink-0 border-t border-white/10 bg-black/80 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1"
      aria-label="Primary"
    >
      <ul className="flex justify-between gap-0.5">
        {panels.map((p) => (
          <li key={p} className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onSelect(p)}
              className={cn(
                "w-full rounded-lg px-1 py-2 text-[10px] font-medium",
                active === p ? "bg-white/15 text-white" : "text-white/50",
              )}
            >
              {LABELS[p] ?? p}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}