import { useSession, useUser } from "@clerk/react"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { useCallback, useEffect, useRef } from "react"

function supabaseUrl() {
  return import.meta.env.VITE_SUPABASE_URL?.trim() ?? ""
}

function supabasePublishableKey() {
  return import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ""
}

export function isClerkSupabaseConfigured() {
  return Boolean(supabaseUrl() && supabasePublishableKey())
}

export function useClerkSupabaseClient(): () => SupabaseClient | null {
  const { session, isLoaded: sessionLoaded } = useSession()
  const sessionRef = useRef(session)
  sessionRef.current = session

  return useCallback(() => {
    if (!sessionLoaded || !session || !isClerkSupabaseConfigured()) return null
    return createClient(supabaseUrl(), supabasePublishableKey(), {
      accessToken: async () => sessionRef.current?.getToken() ?? null,
    })
  }, [session, sessionLoaded])
}

/** Push Clerk JWT to Electron so main-process KV sync uses Supabase + RLS. */
export function ClerkSupabaseBridge() {
  const { user, isLoaded: userLoaded } = useUser()
  const { session, isLoaded: sessionLoaded } = useSession()
  const pushedUser = useRef<string | null>(null)

  useEffect(() => {
    if (!userLoaded || !sessionLoaded) return

    let cancelled = false
    let timer: ReturnType<typeof setInterval> | undefined

    async function syncSession() {
      const bridge = window.notch?.clerk
      if (!bridge?.setSession) return

      if (!user || !session) {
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
  }, [user, userLoaded, session, sessionLoaded])

  return null
}