import type { SupabaseClient } from "@supabase/supabase-js"
import { formatSupabaseClerkError } from "../clerk-supabase"

export type KvSnapshotRow<T = unknown> = {
  payload: T
  syncedAt: number | null
}

function syncedAtNum(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value)
  return null
}

export async function readAppKvSnapshot<T>(
  client: SupabaseClient,
  clerkUserId: string,
  namespace: string,
  kind = "default",
): Promise<KvSnapshotRow<T> | null> {
  const { data, error } = await client
    .from("app_kv_snapshots")
    .select("payload, synced_at")
    .eq("clerk_user_id", clerkUserId)
    .eq("namespace", namespace)
    .eq("kind", kind)
    .maybeSingle()

  if (error) {
    throw new Error(formatSupabaseClerkError(error.message))
  }
  if (data?.payload == null) {
    const legacy = await client
      .from("app_kv_snapshots")
      .select("payload, synced_at")
      .eq("clerk_user_id", "")
      .eq("namespace", namespace)
      .eq("kind", kind)
      .maybeSingle()
    if (legacy.error || legacy.data?.payload == null) return null
    return {
      payload: legacy.data.payload as T,
      syncedAt: syncedAtNum(legacy.data.synced_at),
    }
  }
  return {
    payload: data.payload as T,
    syncedAt: syncedAtNum(data.synced_at),
  }
}