import type { SupabaseClient } from "@supabase/supabase-js"

let accessor: (() => SupabaseClient | null) | null = null
let clerkUserId: string | null = null

export function registerMobileSupabaseAccessor(fn: () => SupabaseClient | null) {
  accessor = fn
}

export function setMobileClerkUserId(userId: string | null) {
  clerkUserId = userId
}

export function clearMobileSupabaseAccessor() {
  accessor = null
  clerkUserId = null
}

export function getMobileSupabaseClient(): SupabaseClient | null {
  return accessor?.() ?? null
}

export function getMobileClerkUserId(): string | null {
  return clerkUserId
}