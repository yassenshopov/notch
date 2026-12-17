import { useAuth, useSession, useUser } from "./clerk-ui"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { useCallback, useEffect, useRef } from "react"
import {
  clearMobileSupabaseAccessor,
  registerMobileSupabaseAccessor,
  setMobileClerkUserId,
} from "./supabase/mobile-access"
import { isMobileNotch } from "./platform/runtime"

function supabaseUrl() {
  return (
    import.meta.env.VITE_SUPABASE_URL?.trim() ||
    import.meta.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  )
}

function supabasePublishableKey() {
  return (
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    ""
  )
}

export function isClerkSupabaseConfigured() {
  return Boolean(supabaseUrl() && supabasePublishableKey())
}

/** PostgREST PGRST301 — Clerk JWT not trusted until Clerk is added in Supabase Dashboard. */
export function formatSupabaseClerkError(message: string): string {
  if (/PGRST301|No suitable key|wrong key type/i.test(message)) {
    return "Supabase rejected the Clerk session. In Supabase: Authentication → Third-party → add Clerk (your Clerk domain). See docs/clerk-supabase.md."
  }
  return message
}

export function useClerkSupabaseClient(): () => SupabaseClient | null {
  const { session, isLoaded: sessionLoaded } = useSession()
  const sessionRef = useRef(session)
  sessionRef.current = session

  return useCallback(() => {
    if (!sessionLoaded || !session || !isClerkSupabaseConfigured()) return null
    return createClient(supabaseUrl(), supabasePublishableKey(), {
      accessToken: async () =>
        (await sessionRef.current?.getToken({ skipCache: true })) ?? null,
    })
  }, [session, sessionLoaded])
}

/** Push Clerk JWT to Electron so main-process KV sync uses Supabase + RLS. */
export function ClerkSupabaseBridge() {
  const { isLoaded: authLoaded, isSignedIn } = useAuth()
  const { user } = useUser()
  const { session } = useSession()
  const pushedUser = useRef<string | null>(null)
  const getClient = useClerkSupabaseClient()

  useEffect(() => {
    if (!isMobileNotch()) return
    registerMobileSupabaseAccessor(getClient)
    return () => clearMobileSupabaseAccessor()
  }, [getClient])

  useEffect(() => {
    if (!isMobileNotch()) return
    setMobileClerkUserId(isSignedIn && user?.id ? user.id : null)
  }, [isSignedIn, user?.id])

  useEffect(() => {
    if (!authLoaded) return

    let cancelled = false
    let timer: ReturnType<typeof setInterval> | undefined

    async function syncSession() {
      const bridge = window.notch?.clerk
      if (!bridge?.setSession) return

      if (!isSignedIn || !user || !session) {
        if (pushedUser.current) {
          pushedUser.current = null
          await bridge.clearSession?.()
        }
        return
      }

      const token = await session.getToken()
      if (cancelled || !token) return

      await bridge.setSession({ userId: user.id, token })
      pushedUser.current = user.id
    }

    void syncSession()
    timer = setInterval(() => void syncSession(), 50_000)

    return () => {
      cancelled = true
      if (timer) clearInterval(timer)
    }
  }, [authLoaded, isSignedIn, user, session])

  return null
}