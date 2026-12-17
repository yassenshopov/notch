import { cn } from "../../lib/utils"

type Props = {
  pullPx: number
  refreshing: boolean
  thresholdPx: number
}

export function MobilePullRefreshIndicator({ pullPx, refreshing, thresholdPx }: Props) {
  if (pullPx <= 0 && !refreshing) return null
  const progress = Math.min(1, pullPx / thresholdPx)
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center"
      style={{ height: Math.max(pullPx, refreshing ? thresholdPx : 0) }}
      aria-hidden
    >
      <div
        className={cn(
          "mt-2 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[11px] font-medium text-white/80 backdrop-blur-sm",
          refreshing && "animate-pulse",
        )}
        style={{ opacity: refreshing ? 1 : 0.35 + progress * 0.65 }}
      >
        {refreshing ? "Refreshing…" : progress >= 1 ? "Release to refresh" : "Pull to refresh"}
      </div>
    </div>
  )
}