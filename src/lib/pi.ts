import { emptyServerStats, type ServerStatsStatus } from "./server-stats"

export type PiServerStatus = ServerStatsStatus

export async function fetchPiStatus(options?: {
  force?: boolean
  host?: string
}): Promise<PiServerStatus> {
  const bridge = window.notch?.pi
  if (!bridge) {
    const host = options?.host ?? "pi"
    const { canReadIntegrationsFromSupabase, readPiStatusFromSupabase } = await import(
      "./mobile-supabase-read"
    )
    if (canReadIntegrationsFromSupabase()) {
      const remote = await readPiStatusFromSupabase(host)
      if (remote) {
        const { fromSupabase: _f, syncedAt: _s, stale: _st, ...status } = remote
        return status
      }
    }
    return { ...emptyServerStats(host), error: "notch_bridge_unavailable" }
  }
  return bridge.status(options)
}
