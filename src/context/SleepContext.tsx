import { useAuth, useUser } from "../lib/clerk-ui"
import { clerkPublishableKey } from "../lib/clerk-config"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { isClerkSupabaseConfigured, useClerkSupabaseClient } from "../lib/clerk-supabase"
import {
  createSleepSession,
  deleteSleepSession,
  listSleepSessions,
  updateSleepSession,
  type SleepSession,
  type UpsertSleepSessionInput,
} from "../lib/notch-sleep"

type SleepContextValue = {
  ready: boolean
  configured: boolean
  sessions: SleepSession[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  createSession: (
    input: UpsertSleepSessionInput,
  ) => Promise<{ session: SleepSession | null; error?: string }>
  updateSession: (
    id: string,
    input: UpsertSleepSessionInput,
  ) => Promise<{ session: SleepSession | null; error?: string }>
  deleteSession: (id: string) => Promise<{ error?: string }>
}

const SleepContext = createContext<SleepContextValue | null>(null)

function stubSleepValue(): SleepContextValue {
  return {
    ready: true,
    configured: isClerkSupabaseConfigured(),
    sessions: [],
    loading: false,
    error: null,
    refresh: async () => {},
    createSession: async () => ({
      session: null,
      error: "Sign in and connect Supabase to log sleep",
    }),
    updateSession: async () => ({
      session: null,
      error: "Sign in and connect Supabase to edit sleep",
    }),
    deleteSession: async () => ({ error: "Sign in and connect Supabase to delete sleep" }),
  }
}

function SleepProviderAuthed({ children }: { children: ReactNode }) {
  const { isLoaded: authLoaded } = useAuth()
  const bootStub = useMemo(() => ({ ...stubSleepValue(), ready: false, loading: true }), [])
  if (!authLoaded) {
    return <SleepContext.Provider value={bootStub}>{children}</SleepContext.Provider>
  }
  return <SleepProviderLoaded>{children}</SleepProviderLoaded>
}

function SleepProviderLoaded({ children }: { children: ReactNode }) {
  const getClient = useClerkSupabaseClient()
  const getClientRef = useRef(getClient)
  getClientRef.current = getClient

  const { isSignedIn } = useAuth()
  const { user } = useUser()
  const clerkUserId = user?.id ?? ""

  const configured = isClerkSupabaseConfigured()
  const [sessions, setSessions] = useState<SleepSession[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  const refresh = useCallback(async () => {
    if (!configured || !isSignedIn || !clerkUserId) {
      setSessions([])
      setError(null)
      setReady(true)
      return
    }
    const client = getClientRef.current()
    if (!client) {
      setReady(true)
      return
    }

    setLoading(true)
    setError(null)
    const res = await listSleepSessions(client, clerkUserId)
    setSessions(res.sessions)
    setError(res.error ?? null)
    setLoading(false)
    setReady(true)
  }, [configured, isSignedIn, clerkUserId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const createSession = useCallback(
    async (input: UpsertSleepSessionInput) => {
      if (!configured || !isSignedIn || !clerkUserId) {
        return { session: null, error: "Sign in to log sleep" }
      }
      const client = getClientRef.current()
      if (!client) return { session: null, error: "Supabase not ready" }

      const res = await createSleepSession(client, clerkUserId, input)
      if (res.session) {
        setSessions((prev) =>
          [res.session!, ...prev].sort(
            (a, b) => new Date(b.sleepEnd).getTime() - new Date(a.sleepEnd).getTime(),
          ),
        )
      }
      return res
    },
    [configured, isSignedIn, clerkUserId],
  )

  const updateSession = useCallback(
    async (id: string, input: UpsertSleepSessionInput) => {
      if (!configured || !isSignedIn || !clerkUserId) {
        return { session: null, error: "Sign in to edit sleep" }
      }
      const client = getClientRef.current()
      if (!client) return { session: null, error: "Supabase not ready" }

      const res = await updateSleepSession(client, clerkUserId, id, input)
      if (res.session) {
        setSessions((prev) =>
          prev
            .map((s) => (s.id === id ? res.session! : s))
            .sort((a, b) => new Date(b.sleepEnd).getTime() - new Date(a.sleepEnd).getTime()),
        )
      }
      return res
    },
    [configured, isSignedIn, clerkUserId],
  )

  const deleteSession = useCallback(
    async (id: string) => {
      if (!configured || !isSignedIn || !clerkUserId) {
        return { error: "Sign in to delete sleep" }
      }
      const client = getClientRef.current()
      if (!client) return { error: "Supabase not ready" }

      const res = await deleteSleepSession(client, clerkUserId, id)
      if (!res.error) setSessions((prev) => prev.filter((s) => s.id !== id))
      return res
    },
    [configured, isSignedIn, clerkUserId],
  )

  const value = useMemo<SleepContextValue>(
    () => ({
      ready,
      configured,
      sessions,
      loading,
      error,
      refresh,
      createSession,
      updateSession,
      deleteSession,
    }),
    [
      ready,
      configured,
      sessions,
      loading,
      error,
      refresh,
      createSession,
      updateSession,
      deleteSession,
    ],
  )

  return <SleepContext.Provider value={value}>{children}</SleepContext.Provider>
}

const STUB_NO_CLERK = stubSleepValue()

export function SleepProvider({ children }: { children: ReactNode }) {
  if (!clerkPublishableKey()) {
    return <SleepContext.Provider value={STUB_NO_CLERK}>{children}</SleepContext.Provider>
  }
  return <SleepProviderAuthed>{children}</SleepProviderAuthed>
}

export function useSleep(): SleepContextValue {
  const ctx = useContext(SleepContext)
  if (!ctx) throw new Error("useSleep must be used within SleepProvider")
  return ctx
}