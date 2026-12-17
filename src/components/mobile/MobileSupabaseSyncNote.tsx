import type { MobileSyncMeta } from "../../lib/mobile-supabase-read"
import { cn } from "../../lib/utils"

type Props = {
  meta?: MobileSyncMeta | { stale?: boolean; syncedAt?: number | null }
  className?: string
}

export function MobileSupabaseSyncNote({ meta, className }: Props) {
  if (!meta || !("fromSupabase" in meta) || !meta.fromSupabase) return null
  const when =
    meta.syncedAt != null
      ? new Date(meta.syncedAt).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "unknown time"
  return (
    <p className={cn("text-[10px] text-white/40", className)}>
      Synced from desktop · {when}
      {meta.stale ? " · may be stale — open Notch on PC to refresh" : ""}
    </p>
  )
}