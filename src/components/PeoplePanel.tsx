import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ChevronLeft, Plus, Search } from "lucide-react"
import { useReducedMotion } from "../hooks/useReducedMotion"
import { notchUiFast } from "../lib/island-motion"
import { usePeople } from "../context/PeopleContext"
import type { NotchPerson } from "../lib/notch-people"
import { CalendarGuestAvatar } from "./desktop/CalendarGuestAvatar"
import { cn } from "../lib/utils"
import { usePanelLayout } from "../lib/panel-layout"
import { useCalendar } from "../hooks/useCalendar"
import { useSettings } from "../config/settings-store"
import { filterEventsByHiddenCalendars } from "../lib/calendar"
import { buildPersonCalendarInsights, personLinksMap } from "../lib/person-calendar-insights"
import { PeopleOverview } from "./people/PeopleOverview"
import { NewPersonForm, PersonCharacterSheet } from "./people/PersonSheet"
import { desktopHashForPanel, readDesktopRouteFromLocation } from "../lib/desktop-route"
import { mobileHashForPanel, readMobileRouteFromLocation } from "../lib/mobile-route"
import {
  readPersonIdFromAppRoute,
  subscribePersonPageOpen,
} from "../lib/person-page-navigation"

function sortPeople(list: NotchPerson[]) {
  return [...list].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  )
}

function peopleDetailKey(creating: boolean, selectedId: string | null) {
  if (creating) return "new"
  if (selectedId) return selectedId
  return "overview"
}

const peoplePaneVariants = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir === 0 ? 0 : dir > 0 ? 18 : -18,
  }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir === 0 ? 0 : dir > 0 ? -18 : 18,
  }),
}

export function PeoplePanel() {
  const layout = usePanelLayout()
  const settings = useSettings()
  const { configured, people, loading, error, ready, linkedEventIdsForPerson } = usePeople()
  const { snapshot: calendarSnapshot } = useCalendar(true)
  const reducedMotion = useReducedMotion()
  const [query, setQuery] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [slideDir, setSlideDir] = useState(1)
  const detailScrollRef = useRef<HTMLDivElement>(null)
  const detailKey = peopleDetailKey(creating, selectedId)
  const onDetailView = creating || selectedId !== null

  const calendarEvents = useMemo(
    () =>
      filterEventsByHiddenCalendars(
        calendarSnapshot.events,
        settings.calendar.hiddenCalendarIds ?? [],
      ),
    [calendarSnapshot.events, settings.calendar.hiddenCalendarIds],
  )

  const meetingCounts = useMemo(() => {
    const map = new Map<string, number>()
    const now = Date.now()
    const linksByPersonId = personLinksMap(people, linkedEventIdsForPerson)
    for (const person of people) {
      const insights = buildPersonCalendarInsights(
        person,
        calendarEvents,
        linkedEventIdsForPerson(person.id),
        people,
        now,
        linksByPersonId,
      )
      map.set(person.id, insights.totalMeetings)
    }
    return map
  }, [calendarEvents, linkedEventIdsForPerson, people])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = sortPeople(people)
    if (!q) return list
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.email?.toLowerCase().includes(q) ||
        p.company?.toLowerCase().includes(q) ||
        p.role?.toLowerCase().includes(q) ||
        p.relationship?.toLowerCase().includes(q) ||
        (p.nicknames ?? []).some((n) => n.toLowerCase().includes(q)) ||
        p.notes?.toLowerCase().includes(q),
    )
  }, [people, query])

  const goToOverview = () => {
    setSlideDir(-1)
    setCreating(false)
    setSelectedId(null)
    const desktop = readDesktopRouteFromLocation()
    if (desktop.isDesktop && desktop.panel === "people" && desktop.personId) {
      const next = desktopHashForPanel("people")
      if (window.location.hash !== next) window.location.hash = next
    }
    const mobile = readMobileRouteFromLocation()
    if (mobile.isMobile && mobile.panel === "people" && mobile.personId) {
      const next = mobileHashForPanel("people")
      if (window.location.hash !== next) window.location.hash = next
    }
  }

  const openPerson = (id: string) => {
    const newIdx = filtered.findIndex((p) => p.id === id)
    const oldIdx =
      creating || !selectedId ? -1 : filtered.findIndex((p) => p.id === selectedId)
    if (oldIdx < 0) setSlideDir(1)
    else setSlideDir(newIdx >= oldIdx ? 1 : -1)
    setCreating(false)
    setSelectedId(id)
  }

  const startCreating = () => {
    setSlideDir(1)
    setCreating(true)
    setSelectedId(null)
  }

  useEffect(() => {
    detailScrollRef.current?.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" })
  }, [detailKey, reducedMotion])

  useEffect(() => {
    const focusPersonFromRoute = (personId: string) => {
      if (!people.some((p) => p.id === personId)) return
      setSlideDir(1)
      setCreating(false)
      setSelectedId(personId)
    }
    const syncFromRoute = () => {
      const personId = readPersonIdFromAppRoute()
      if (personId) focusPersonFromRoute(personId)
    }
    syncFromRoute()
    const offOpen = subscribePersonPageOpen(focusPersonFromRoute)
    window.addEventListener("hashchange", syncFromRoute)
    return () => {
      offOpen()
      window.removeEventListener("hashchange", syncFromRoute)
    }
  }, [people])

  const selected = people.find((p) => p.id === selectedId) ?? null

  if (!configured) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-sm text-black/50 dark:text-white/50">
        <p>Add Supabase + Clerk in settings to sync people across devices.</p>
      </div>
    )
  }

  if (!ready || loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-black/40 dark:text-white/40">
        Loading people…
      </div>
    )
  }

  return (
    <div
      className={cn(
        "flex min-h-0 flex-col overflow-hidden",
        layout === "desktop"
          ? "mx-auto h-[calc(100dvh-7rem)] max-h-[calc(100dvh-7rem)] w-full max-w-5xl"
          : "h-full min-h-0 flex-1",
      )}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-black/8 px-4 py-3 dark:border-white/10">
        {onDetailView ? (
          <button
            type="button"
            onClick={goToOverview}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-black/10 bg-black/[0.03] py-1.5 pl-1.5 pr-2.5 text-[12px] font-semibold text-black/75 transition hover:bg-black/[0.06] dark:border-white/12 dark:bg-white/[0.05] dark:text-white/80 dark:hover:bg-white/10"
          >
            <ChevronLeft className="size-4" aria-hidden />
            Overview
          </button>
        ) : null}
        <h1 className="text-lg font-semibold tracking-tight">People</h1>
        <div className="relative ml-auto min-w-[12rem] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-black/35 dark:text-white/35" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-full rounded-lg border border-black/10 bg-white/70 py-1.5 pl-8 pr-3 text-sm dark:border-white/12 dark:bg-white/5"
          />
        </div>
        <button
          type="button"
          onClick={startCreating}
          className="inline-flex items-center gap-1 rounded-full bg-black px-3 py-1.5 text-[12px] font-semibold text-white dark:bg-white dark:text-black"
        >
          <Plus className="size-3.5" />
          Add
        </button>
      </div>

      {error ? (
        <p className="shrink-0 px-4 py-2 text-[12px] text-red-600 dark:text-red-400">{error}</p>
      ) : null}

      <div
        className={cn(
          "min-h-0 flex-1 overflow-hidden",
          layout === "desktop"
            ? "grid grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
            : "flex flex-col",
        )}
      >
        <div
          className={cn(
            "notch-scroll overflow-y-auto border-black/8 dark:border-white/10",
            layout === "desktop"
              ? "min-h-0 border-r"
              : "max-h-[38vh] shrink-0 border-b",
          )}
        >
          <ul className="p-2">
            {filtered.length === 0 ? (
              <li className="px-2 py-6 text-center text-[12px] text-black/45 dark:text-white/45">
                No people yet — add someone to use their photo on calendar events.
              </li>
            ) : (
              filtered.map((person) => {
                const meetings = meetingCounts.get(person.id) ?? 0
                const sub = person.company?.trim() || person.relationship?.trim() || null
                return (
                  <li key={person.id}>
                    <button
                      type="button"
                      onClick={() => openPerson(person.id)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left text-[13px]",
                        selectedId === person.id && !creating
                          ? "bg-black/8 dark:bg-white/10"
                          : "hover:bg-black/5 dark:hover:bg-white/5",
                      )}
                    >
                      <CalendarGuestAvatar
                        email={`notch-person:${person.id}`}
                        name={person.name}
                        imageUrl={person.imageUrl}
                        className="size-8 text-[10px]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{person.name}</span>
                        {sub ? (
                          <span className="block truncate text-[10px] text-black/45 dark:text-white/45">
                            {sub}
                          </span>
                        ) : null}
                      </span>
                      {meetings > 0 ? (
                        <span className="shrink-0 rounded-full bg-black/6 px-1.5 py-0.5 text-[9px] tabular-nums font-semibold text-black/50 dark:bg-white/10 dark:text-white/50">
                          {meetings}
                        </span>
                      ) : null}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>

        <div
          ref={detailScrollRef}
          className="notch-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-4"
        >
          <AnimatePresence mode="wait" initial={false} custom={slideDir}>
            <motion.div
              key={detailKey}
              custom={reducedMotion ? 0 : slideDir}
              variants={peoplePaneVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={
                reducedMotion ? { duration: 0 } : { ...notchUiFast, opacity: { duration: 0.18 } }
              }
            >
              {creating ? (
                <NewPersonForm
                  onSaved={(person) => {
                    setCreating(false)
                    if (person) openPerson(person.id)
                  }}
                />
              ) : selected ? (
                <PersonCharacterSheet
                  person={selected}
                  calendarEvents={calendarEvents}
                  onDeleted={goToOverview}
                  onSelectPerson={openPerson}
                />
              ) : (
                <PeopleOverview
                  people={people}
                  events={calendarEvents}
                  linkedEventIdsForPerson={linkedEventIdsForPerson}
                  onSelectPerson={openPerson}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}