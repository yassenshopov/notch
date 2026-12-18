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
import type { CalendarEvent } from "../lib/calendar"
import { resolveEventDisplayPeople } from "../lib/calendar-event-display-people"
import { isClerkSupabaseConfigured, useClerkSupabaseClient } from "../lib/clerk-supabase"
import {
  createNotchPerson,
  deleteNotchPerson,
  linkPersonToCalendarEvent,
  listNotchEventPeopleLinks,
  listNotchPeople,
  unlinkPersonFromCalendarEvent,
  updateNotchPerson,
  uploadNotchPersonImage,
  type NotchPerson,
  type UpsertNotchPersonInput,
} from "../lib/notch-people"

type PeopleContextValue = {
  ready: boolean
  configured: boolean
  people: NotchPerson[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  createPerson: (input: UpsertNotchPersonInput) => Promise<{ person: NotchPerson | null; error?: string }>
  updatePerson: (
    id: string,
    input: UpsertNotchPersonInput,
  ) => Promise<{ person: NotchPerson | null; error?: string }>
  deletePerson: (id: string) => Promise<{ error?: string }>
  uploadPersonPhoto: (id: string, file: File) => Promise<{ imageUrl: string | null; error?: string }>
  linkedPeopleForEvent: (eventId: string) => NotchPerson[]
  linkedEventIdsForPerson: (personId: string) => string[]
  linkToEvent: (
    event: CalendarEvent,
    personId: string,
  ) => Promise<{ error?: string }>
  unlinkFromEvent: (eventId: string, personId: string) => Promise<{ error?: string }>
  displayPeopleForEvent: (event: CalendarEvent) => ReturnType<typeof resolveEventDisplayPeople>
}

const PeopleContext = createContext<PeopleContextValue | null>(null)

function stubPeopleValue(): PeopleContextValue {
  return {
    ready: true,
    configured: isClerkSupabaseConfigured(),
    people: [],
    loading: false,
    error: null,
    refresh: async () => {},
    createPerson: async () => ({ person: null, error: "Sign in to manage people" }),
    updatePerson: async () => ({ person: null, error: "Sign in to manage people" }),
    deletePerson: async () => ({ error: "Sign in to manage people" }),
    uploadPersonPhoto: async () => ({ imageUrl: null, error: "Sign in to upload photos" }),
    linkedPeopleForEvent: () => [],
    linkedEventIdsForPerson: () => [],
    linkToEvent: async () => ({ error: "Sign in to link people" }),
    unlinkFromEvent: async () => ({ error: "Sign in to unlink people" }),
    displayPeopleForEvent: (event) =>
      resolveEventDisplayPeople(event, [], []),
  }
}

function PeopleProviderAuthed({ children }: { children: ReactNode }) {
  const { isLoaded: authLoaded } = useAuth()
  const bootStub = useMemo(
    () => ({ ...stubPeopleValue(), ready: false, loading: true }),
    [],
  )
  if (!authLoaded) {
    return <PeopleContext.Provider value={bootStub}>{children}</PeopleContext.Provider>
  }
  return <PeopleProviderLoaded>{children}</PeopleProviderLoaded>
}

function PeopleProviderLoaded({ children }: { children: ReactNode }) {
  const getClient = useClerkSupabaseClient()
  const getClientRef = useRef(getClient)
  getClientRef.current = getClient

  const { isSignedIn } = useAuth()
  const { user } = useUser()
  const clerkUserId = user?.id ?? ""

  const configured = isClerkSupabaseConfigured()
  const [people, setPeople] = useState<NotchPerson[]>([])
  const [linksByEventId, setLinksByEventId] = useState<Map<string, string[]>>(new Map())
  const [linksByPersonId, setLinksByPersonId] = useState<Map<string, string[]>>(new Map())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])

  const refresh = useCallback(async () => {
    if (!configured || !isSignedIn || !clerkUserId) {
      setPeople([])
      setLinksByEventId(new Map())
      setLinksByPersonId(new Map())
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
    try {
      const [peopleRes, linksRes] = await Promise.all([
        listNotchPeople(client, clerkUserId),
        listNotchEventPeopleLinks(client, clerkUserId),
      ])

      if (peopleRes.error) setError(peopleRes.error)
      else if (linksRes.error) setError(linksRes.error)
      else setError(null)

      setPeople(peopleRes.people)
      const byEvent = new Map<string, string[]>()
      const byPerson = new Map<string, string[]>()
      for (const link of linksRes.links) {
        const eventList = byEvent.get(link.eventId) ?? []
        eventList.push(link.personId)
        byEvent.set(link.eventId, eventList)

        const personList = byPerson.get(link.personId) ?? []
        personList.push(link.eventId)
        byPerson.set(link.personId, personList)
      }
      setLinksByEventId(byEvent)
      setLinksByPersonId(byPerson)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load people")
    } finally {
      setLoading(false)
      setReady(true)
    }
  }, [clerkUserId, configured, isSignedIn])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const linkedPeopleForEvent = useCallback(
    (eventId: string) => {
      const ids = linksByEventId.get(eventId) ?? []
      return ids.map((id) => peopleById.get(id)).filter((p): p is NotchPerson => Boolean(p))
    },
    [linksByEventId, peopleById],
  )

  const linkedEventIdsForPerson = useCallback(
    (personId: string) => linksByPersonId.get(personId) ?? [],
    [linksByPersonId],
  )

  const displayPeopleForEvent = useCallback(
    (event: CalendarEvent) =>
      resolveEventDisplayPeople(event, people, linkedPeopleForEvent(event.id)),
    [linkedPeopleForEvent, people],
  )

  const createPerson = useCallback(
    async (input: UpsertNotchPersonInput) => {
      const client = getClientRef.current()
      if (!client || !clerkUserId) {
        return { person: null, error: "Sign in to manage people" }
      }
      const res = await createNotchPerson(client, clerkUserId, input)
      if (res.person) {
        setPeople((prev) =>
          [...prev, res.person!].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
          ),
        )
      }
      return res
    },
    [clerkUserId],
  )

  const updatePerson = useCallback(
    async (id: string, input: UpsertNotchPersonInput) => {
      const client = getClientRef.current()
      if (!client || !clerkUserId) {
        return { person: null, error: "Sign in to manage people" }
      }
      const res = await updateNotchPerson(client, clerkUserId, id, input)
      if (res.person) {
        setPeople((prev) =>
          prev
            .map((p) => (p.id === id ? res.person! : p))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
        )
      }
      return res
    },
    [clerkUserId],
  )

  const deletePerson = useCallback(
    async (id: string) => {
      const client = getClientRef.current()
      if (!client || !clerkUserId) {
        return { error: "Sign in to manage people" }
      }
      const res = await deleteNotchPerson(client, clerkUserId, id)
      if (!res.error) {
        setPeople((prev) => prev.filter((p) => p.id !== id))
        setLinksByEventId((prev) => {
          const next = new Map(prev)
          for (const [eventId, ids] of next) {
            const filtered = ids.filter((pid) => pid !== id)
            if (filtered.length) next.set(eventId, filtered)
            else next.delete(eventId)
          }
          return next
        })
        setLinksByPersonId((prev) => {
          const next = new Map(prev)
          next.delete(id)
          return next
        })
      }
      return res
    },
    [clerkUserId],
  )

  const uploadPersonPhoto = useCallback(
    async (id: string, file: File) => {
      const client = getClientRef.current()
      if (!client || !clerkUserId) {
        return { imageUrl: null, error: "Sign in to upload photos" }
      }
      const res = await uploadNotchPersonImage(client, clerkUserId, id, file)
      if (res.imageUrl) {
        setPeople((prev) =>
          prev.map((p) => (p.id === id ? { ...p, imageUrl: res.imageUrl } : p)),
        )
      }
      return res
    },
    [clerkUserId],
  )

  const linkToEvent = useCallback(
    async (event: CalendarEvent, personId: string) => {
      const client = getClientRef.current()
      if (!client || !clerkUserId) {
        return { error: "Sign in to link people" }
      }
      const res = await linkPersonToCalendarEvent(client, clerkUserId, {
        eventId: event.id,
        calendarId: event.calendarId ?? null,
        personId,
      })
      if (!res.error) {
        setLinksByEventId((prev) => {
          const next = new Map(prev)
          const list = [...(next.get(event.id) ?? [])]
          if (!list.includes(personId)) list.push(personId)
          next.set(event.id, list)
          return next
        })
        setLinksByPersonId((prev) => {
          const next = new Map(prev)
          const list = [...(next.get(personId) ?? [])]
          if (!list.includes(event.id)) list.push(event.id)
          next.set(personId, list)
          return next
        })
      }
      return { error: res.error }
    },
    [clerkUserId],
  )

  const unlinkFromEvent = useCallback(
    async (eventId: string, personId: string) => {
      const client = getClientRef.current()
      if (!client || !clerkUserId) {
        return { error: "Sign in to unlink people" }
      }
      const res = await unlinkPersonFromCalendarEvent(client, clerkUserId, {
        eventId,
        personId,
      })
      if (!res.error) {
        setLinksByEventId((prev) => {
          const next = new Map(prev)
          const list = (next.get(eventId) ?? []).filter((id) => id !== personId)
          if (list.length) next.set(eventId, list)
          else next.delete(eventId)
          return next
        })
        setLinksByPersonId((prev) => {
          const next = new Map(prev)
          const list = (next.get(personId) ?? []).filter((id) => id !== eventId)
          if (list.length) next.set(personId, list)
          else next.delete(personId)
          return next
        })
      }
      return res
    },
    [clerkUserId],
  )

  const value = useMemo(
    () => ({
      ready,
      configured,
      people,
      loading,
      error,
      refresh,
      createPerson,
      updatePerson,
      deletePerson,
      uploadPersonPhoto,
      linkedPeopleForEvent,
      linkedEventIdsForPerson,
      linkToEvent,
      unlinkFromEvent,
      displayPeopleForEvent,
    }),
    [
      configured,
      createPerson,
      deletePerson,
      displayPeopleForEvent,
      error,
      linkToEvent,
      linkedPeopleForEvent,
      linkedEventIdsForPerson,
      loading,
      people,
      ready,
      refresh,
      unlinkFromEvent,
      updatePerson,
      uploadPersonPhoto,
    ],
  )

  return <PeopleContext.Provider value={value}>{children}</PeopleContext.Provider>
}

const STUB_NO_CLERK = stubPeopleValue()

export function PeopleProvider({ children }: { children: ReactNode }) {
  const hasClerk = Boolean(clerkPublishableKey())
  if (!hasClerk) {
    return <PeopleContext.Provider value={STUB_NO_CLERK}>{children}</PeopleContext.Provider>
  }
  return <PeopleProviderAuthed>{children}</PeopleProviderAuthed>
}

export function usePeople(): PeopleContextValue {
  const ctx = useContext(PeopleContext)
  if (!ctx) {
    throw new Error("usePeople must be used within PeopleProvider")
  }
  return ctx
}

export function usePeopleOptional(): PeopleContextValue | null {
  return useContext(PeopleContext)
}