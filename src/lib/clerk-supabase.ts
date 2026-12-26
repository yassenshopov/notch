import { useAuth, useSession, useUser } from "./clerk-ui"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { useCallback, useEffect, useRef } from "react"
import {
  clearMobileSupabaseAccessor,
  registerMobileSupabaseAccessor,
  setMobileClerkUserId,
} from "./supabase/mobile-access"
import { syncPocketSettingsFromSupabase } from "./mobile-settings-sync"
import { isMobileNotch, isPocketNotchShell } from "./platform/runtime"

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

  useEffect(() => {
    sessionRef.current = session
  }, [session])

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
    if (!isPocketNotchShell() || !authLoaded || !isSignedIn) return
    void syncPocketSettingsFromSupabase().catch(() => undefined)
    const id = window.setInterval(() => {
      void syncPocketSettingsFromSupabase().catch(() => undefined)
    }, 5 * 60_000)
    return () => window.clearInterval(id)
  }, [authLoaded, isSignedIn])

  const isSignedInRef = useRef(isSignedIn)
  const userIdRef = useRef(user?.id)
  const sessionRef = useRef(session)

  useEffect(() => {
    isSignedInRef.current = isSignedIn
    userIdRef.current = user?.id
    sessionRef.current = session
  }, [isSignedIn, user?.id, session])

  useEffect(() => {
    if (!authLoaded) return

    let cancelled = false
    let timer: ReturnType<typeof setInterval> | undefined
    let signOutClearTimer: ReturnType<typeof setTimeout> | undefined

    function cancelPendingClear() {
      if (signOutClearTimer) {
        clearTimeout(signOutClearTimer)
        signOutClearTimer = undefined
      }
    }

    async function clearMainSessionIfStillSignedOut() {
      if (cancelled || isSignedInRef.current) return
      if (!pushedUser.current) return
      const bridge = window.notch?.clerk
      if (!bridge?.clearSession) return
      pushedUser.current = null
      await bridge.clearSession()
    }

    async function syncSession() {
      const bridge = window.notch?.clerk
      if (!bridge?.setSession) return

      if (!isSignedInRef.current) {
        if (!pushedUser.current) return
        if (!signOutClearTimer) {
          signOutClearTimer = setTimeout(() => {
            signOutClearTimer = undefined
            void clearMainSessionIfStillSignedOut()
          }, 2_000)
        }
        return
      }

      cancelPendingClear()

      const activeSession = sessionRef.current
      const activeUserId = userIdRef.current
      if (!activeSession || !activeUserId) {
        // Clerk can briefly drop session/user during refresh or when a second
        // window hydrates; keep the main-process JWT until we know we're signed out.
        return
      }

      let token = await activeSession.getToken()
      if (cancelled) return
      if (!token) {
        await new Promise((r) => setTimeout(r, 400))
        if (cancelled || !isSignedInRef.current) return
        token = (await sessionRef.current?.getToken()) ?? null
      }
      if (!token) return

      await bridge.setSession({ userId: activeUserId, token })
      pushedUser.current = activeUserId
    }

    void syncSession()
    timer = setInterval(() => void syncSession(), 50_000)

    return () => {
      cancelled = true
      cancelPendingClear()
      if (timer) clearInterval(timer)
    }
  }, [authLoaded, isSignedIn, user?.id, session])

  return null
}