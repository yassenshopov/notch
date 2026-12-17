const { createClient } = require("@supabase/supabase-js")
const clerkSession = require("./clerk-session.cjs")

function envUrl() {
  return String(
    process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      "",
  ).trim()
}

function envPublishableKey() {
  return String(
    process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      "",
  ).trim()
}

function isConfigured() {
  return Boolean(envUrl() && envPublishableKey())
}

function canUseSupabaseKv() {
  return isConfigured() && clerkSession.isActive()
}

/** @returns {import("@supabase/supabase-js").SupabaseClient | null} */
function createAuthedClient() {
  if (!canUseSupabaseKv()) return null
  const { token } = clerkSession.getSession()
  const url = envUrl()
  const key = envPublishableKey()
  return createClient(url, key, {
    accessToken: async () => token,
  })
}

function syncedAtNum(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value)
  return null
}

async function readWithMeta(namespace, kind = "default") {
  const client = createAuthedClient()
  if (!client) return null
  const { userId } = clerkSession.getSession()
  const { data, error } = await client
    .from("app_kv_snapshots")
    .select("payload, synced_at")
    .eq("clerk_user_id", userId)
    .eq("namespace", namespace)
    .eq("kind", kind)
    .maybeSingle()
  if (error) {
    console.warn(`[notch] supabase kv read ${namespace}/${kind}:`, error.message)
    return null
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
      payload: legacy.data.payload,
      syncedAt: syncedAtNum(legacy.data.synced_at),
      migrateLegacy: true,
    }
  }
  return {
    payload: data.payload,
    syncedAt: syncedAtNum(data.synced_at),
    migrateLegacy: false,
  }
}

async function write(namespace, kind, payload, syncedAt) {
  const client = createAuthedClient()
  if (!client) return false
  const { userId } = clerkSession.getSession()
  const { error } = await client.from("app_kv_snapshots").upsert(
    {
      clerk_user_id: userId,
      namespace,
      kind,
      payload,
      synced_at: syncedAt,
    },
    { onConflict: "clerk_user_id,namespace,kind" },
  )
  if (error) {
    console.warn(`[notch] supabase kv write ${namespace}/${kind}:`, error.message)
    return false
  }
  return true
}

async function remove(namespace, kind = "default") {
  const client = createAuthedClient()
  if (!client) return false
  const { userId } = clerkSession.getSession()
  const { error } = await client
    .from("app_kv_snapshots")
    .delete()
    .eq("clerk_user_id", userId)
    .eq("namespace", namespace)
    .eq("kind", kind)
  if (error) {
    console.warn(`[notch] supabase kv remove ${namespace}/${kind}:`, error.message)
    return false
  }
  return true
}

module.exports = {
  canUseSupabaseKv,
  isConfigured,
  readWithMeta,
  write,
  remove,
}