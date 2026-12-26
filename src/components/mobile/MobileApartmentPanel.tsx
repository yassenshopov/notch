import { ChevronRight, Home } from "lucide-react"
import { useRef, useState } from "react"
import {
  APARTMENT_PLAN_REVISION,
  APARTMENT_ROOM_CARDS,
  footprintBounds,
  roomFootprintM2,
} from "../../lib/apartment-floor-plan"
type ApartmentPick =
  | { kind: "room"; roomId: string }
  | { kind: "device"; deviceId: string }
import type { MintServerStatus } from "../../lib/mint"
import type { PiServerStatus } from "../../lib/pi"
import type { NotchPanel } from "../../lib/panel-routing"
import { cn } from "../../lib/utils"
import {
  ApartmentArchitecturalSketch,
  type ApartmentPlanHandle,
} from "../ApartmentArchitecturalSketch"

type Props = {
  mintStatus: MintServerStatus
  piStatus: PiServerStatus
  onNavigatePanel?: (panel: NotchPanel) => void
}

function pickLabel(pick: ApartmentPick | null): string | null {
  if (!pick) return null
  if (pick.kind === "room") {
    return APARTMENT_ROOM_CARDS.find((r) => r.pickId === pick.roomId)?.label ?? pick.roomId
  }
  return pick.deviceId
}

export function ApartmentPanel({ mintStatus, piStatus, onNavigatePanel }: Props) {
  const planRef = useRef<ApartmentPlanHandle>(null)
  const [pick, setPick] = useState<ApartmentPick | null>(null)
  const [doorOpen, setDoorOpen] = useState(false)
  const bounds = footprintBounds()

  return (
    <div className="notch-scroll flex h-full min-h-0 flex-col gap-3 pr-1" onClick={(e) => e.stopPropagation()}>
      <header>
        <p className="flex items-center gap-1.5 text-[15px] font-semibold tracking-tight text-white">
          <Home className="size-4 opacity-70" strokeWidth={1.75} aria-hidden />
          Living + balcony
        </p>
        <p className="mt-1 text-[11px] text-white/45">
          2D plan on phone · full 3D orbit on desktop Notch · rev {APARTMENT_PLAN_REVISION}
        </p>
      </header>

      <div className="relative min-h-[220px] flex-1 overflow-hidden rounded-2xl border border-white/10 bg-black/30">
        <ApartmentArchitecturalSketch
          ref={planRef}
          pick={pick}
          doorOpen={doorOpen}
          panEnabled
          onSelect={setPick}
          className="absolute inset-0"
        />
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-white/40">Selection</p>
        <p className="mt-1 text-[14px] font-medium text-white/90">
          {pickLabel(pick) ?? "Tap a room on the plan"}
        </p>
        {pick?.kind === "room" ? (
          <p className="mt-0.5 text-[12px] text-white/50">~{roomFootprintM2(pick.roomId).toFixed(1)} m²</p>
        ) : null}
        <button
          type="button"
          className="mt-2 w-full rounded-lg bg-white/10 px-2.5 py-2 text-[12px] font-medium text-white/90"
          onClick={() => setDoorOpen((o) => !o)}
        >
          {doorOpen ? "Close balcony door (preview)" : "Open balcony door (preview)"}
        </button>
      </div>

      {(mintStatus.connected || piStatus.connected) && onNavigatePanel ? (
        <div className="grid grid-cols-2 gap-2">
          {mintStatus.connected ? (
            <ServerChip label="Mint" host={mintStatus.host} onClick={() => onNavigatePanel("mint")} />
          ) : null}
          {piStatus.connected ? (
            <ServerChip label="Pi" host={piStatus.host} onClick={() => onNavigatePanel("pi")} />
          ) : null}
        </div>
      ) : null}

      <p className="text-[10px] text-white/35">
        {bounds.maxX.toFixed(1)}×{bounds.maxZ.toFixed(1)} m footprint
      </p>
    </div>
  )
}

function ServerChip({
  label,
  host,
  onClick,
}: {
  label: string
  host?: string | null
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left",
      )}
    >
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-white/85">{label}</p>
        <p className="truncate text-[10px] text-white/45">{host ?? "online"}</p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-white/35" />
    </button>
  )
}