import { emptyServerStats, type ServerStatsStatus } from "./server-stats"

export type MintServerStatus = ServerStatsStatus

export { formatUptime } from "./server-stats"

export async function fetchMintStatus(options?: {
  force?: boolean
  host?: string
}): Promise<MintServerStatus> {
  const bridge = window.notch?.mint
  if (!bridge) {
    const host = options?.host ?? "mint"
    const { canReadIntegrationsFromSupabase, readMintStatusFromSupabase } = await import(
      "./mobile-supabase-read"
    )
    if (canReadIntegrationsFromSupabase()) {
      const remote = await readMintStatusFromSupabase(host)
      if (remote) {
        const { fromSupabase: _f, syncedAt: _s, stale: _st, ...status } = remote
        return status
      }
    }
    return { ...emptyServerStats(host), error: "notch_bridge_unavailable" }
  }
  return bridge.status(options)
}
