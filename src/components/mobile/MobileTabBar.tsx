import type { NotchPanel } from "../../lib/panel-routing"
import { panelLabel } from "../../lib/panel-routing"
import { PanelNavIcon } from "../PanelNavIcon"
import { cn } from "../../lib/utils"

export const MOBILE_PRIMARY_PANELS: NotchPanel[] = [
  "overview",
  "car",
  "weather",
  "spotify",
  "calendar",
  "settings",
]

type Props = {
  active: NotchPanel
  panels: NotchPanel[]
  onSelect: (p: NotchPanel) => void
}

export function MobileTabBar({ active, panels, onSelect }: Props) {
  return (
    <nav
      className="shrink-0 border-t border-white/10 bg-[#0a0a0a]/95 px-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur-md"
      aria-label="Primary"
    >
      <ul className="flex justify-between gap-0.5">
        {panels.map((p) => {
          const selected = active === p
          const label = p === "overview" ? "Today" : panelLabel(p)
          return (
            <li key={p} className="min-w-0 flex-1">
              <button
                type="button"
                data-testid={`mobile-tab-${p}`}
                onClick={() => onSelect(p)}
                aria-current={selected ? "page" : undefined}
                className={cn(
                  "flex w-full min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5",
                  selected ? "bg-white/12 text-white" : "text-white/45 active:bg-white/6",
                )}
              >
                <PanelNavIcon panel={p} className="size-[22px]" />
                <span className="w-full truncate text-center text-[10px] font-medium leading-tight">
                  {label}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}