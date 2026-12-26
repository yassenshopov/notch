import { ClipboardCopy, ExternalLink, RefreshCw } from "lucide-react"
import type { ServerStatsStatus } from "../lib/server-stats"
import { cn } from "../lib/utils"

type Props = {
  flavor: "mint" | "pi"
  status: ServerStatsStatus
  onRefresh: () => void
  refreshing?: boolean
  className?: string
}

export function ServerHomelabActions({ flavor, status, onRefresh, refreshing, className }: Props) {
  const sshTarget = status.host?.trim() || (flavor === "mint" ? "mint-ts" : "pi")
  const sshCommand = `ssh ${sshTarget}`

  const copySsh = async () => {
    try {
      await navigator.clipboard.writeText(sshCommand)
    } catch {
      // ignore
    }
  }

  const openServices = () => {
    const ip = status.lanIp?.trim()
    if (!ip) return
    const url = flavor === "mint" ? `http://${ip}:3000` : `http://${ip}:${8}`
    const open = window.notch?.cursor?.openUrl ?? window.notch?.github?.openUrl
    void open?.(url)
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <button
        type="button"
        onClick={() => void copySsh()}
        className="inline-flex items-center gap-1 rounded-full bg-black/5 px-3 py-1.5 text-[11px] font-medium hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15"
      >
        <ClipboardCopy className="size-3.5" aria-hidden />
        Copy SSH
      </button>
      {status.lanIp ? (
        <button
          type="button"
          onClick={openServices}
          className="inline-flex items-center gap-1 rounded-full bg-black/5 px-3 py-1.5 text-[11px] font-medium hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15"
        >
          <ExternalLink className="size-3.5" aria-hidden />
          {flavor === "mint" ? "AdGuard" : "Display API"}
        </button>
      ) : null}
      <button
        type="button"
        disabled={refreshing}
        onClick={onRefresh}
        className="inline-flex items-center gap-1 rounded-full border border-black/10 px-3 py-1.5 text-[11px] font-medium hover:bg-black/4 disabled:opacity-50 dark:border-white/12 dark:hover:bg-white/8"
      >
        <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
        Refresh stats
      </button>
    </div>
  )
}