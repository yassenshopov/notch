import { X } from "lucide-react"
import type { NotchPanel } from "../../lib/panel-routing"
import { panelLabel } from "../../lib/panel-routing"
import { PanelNavIcon } from "../PanelNavIcon"
import { cn } from "../../lib/utils"

export const MOBILE_MORE_PANELS: NotchPanel[] = [
  "github",
  "strava",
  "markets",
  "air",
  "clock",
  "cursor",
  "home",
  "mint",
  "pi",
  "wifi-sense",
  "media",
  "people",
  "health",
  "controls",
  "pacman",
]

type Props = {
  open: boolean
  active: NotchPanel
  onClose: () => void
  onSelect: (panel: NotchPanel) => void
}

export function MobileMoreSheet({ open, active, onClose, onSelect }: Props) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-[150] flex flex-col bg-black/55" role="presentation">
      <button type="button" className="min-h-0 flex-1" aria-label="Close menu" onClick={onClose} />
      <div
        data-testid="mobile-more-sheet"
        className="max-h-[min(72vh,520px)] shrink-0 overflow-hidden rounded-t-2xl border border-white/10 bg-[#121212] text-white"
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
        role="dialog"
        aria-label="More panels"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <p className="text-[15px] font-semibold">More panels</p>
          <button
            type="button"
            className="rounded-full p-2 text-white/55 hover:bg-white/10"
            aria-label="Close"
            onClick={onClose}
          >
            <X className="size-5" />
          </button>
        </div>
        <ul className="notch-scroll grid grid-cols-3 gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {MOBILE_MORE_PANELS.map((p) => (
            <li key={p}>
              <button
                type="button"
                data-testid={`mobile-more-${p}`}
                onClick={() => {
                  onSelect(p)
                  onClose()
                }}
                className={cn(
                  "flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-center",
                  active === p ? "bg-white/15 text-white" : "bg-white/[0.04] text-white/60",
                )}
              >
                <PanelNavIcon panel={p} className="size-5" />
                <span className="text-[10px] font-medium leading-tight">{panelLabel(p)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}