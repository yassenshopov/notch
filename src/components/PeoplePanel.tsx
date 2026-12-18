import { useMemo, useRef, useState } from "react"
import { Plus, Search, Trash2, Upload } from "lucide-react"
import { usePeople } from "../context/PeopleContext"
import type { NotchPerson } from "../lib/notch-people"
import { CalendarGuestAvatar } from "./desktop/CalendarGuestAvatar"
import { cn } from "../lib/utils"
import { usePanelLayout } from "../lib/panel-layout"
import { useCalendar } from "../hooks/useCalendar"
import { useSettings } from "../config/settings-store"
import { filterEventsByHiddenCalendars } from "../lib/calendar"
import { buildPersonCalendarInsights, personLinksMap } from "../lib/person-calendar-insights"
import { PersonCalendarSection } from "./people/PersonCalendarSection"

const RELATIONSHIPS = ["", "Family", "Friend", "Coworker", "Client", "Neighbor", "Other"] as const

function parseNicknames(raw: string) {
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function sortPeople(list: NotchPerson[]) {
  return [...list].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  )
}

function PersonEditor({
  person,
  calendarEvents,
  onSaved,
  onDeleted,
  onSelectPerson,
}: {
  person: NotchPerson | null
  calendarEvents: readonly import("../lib/calendar").CalendarEvent[]
  onSaved: (person: NotchPerson | null) => void
  onDeleted?: () => void
  onSelectPerson: (id: string) => void
}) {
  const { createPerson, updatePerson, deletePerson, uploadPersonPhoto } = usePeople()
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(person?.name ?? "")
  const [email, setEmail] = useState(person?.email ?? "")
  const [nicknames, setNicknames] = useState(() => (person?.nicknames ?? []).join(", "))
  const [company, setCompany] = useState(person?.company ?? "")
  const [role, setRole] = useState(person?.role ?? "")
  const [relationship, setRelationship] = useState(person?.relationship ?? "")
  const [birthday, setBirthday] = useState(person?.birthday ?? "")
  const [notes, setNotes] = useState(person?.notes ?? "")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [showProfileFields, setShowProfileFields] = useState(Boolean(person))

  const profileInput = {
    name,
    email: email.trim() || null,
    nicknames: parseNicknames(nicknames),
    company: company.trim() || null,
    role: role.trim() || null,
    relationship: relationship.trim() || null,
    birthday: birthday.trim() || null,
    notes: notes.trim() || null,
  }

  const save = async () => {
    setBusy(true)
    setMessage(null)
    const res = person
      ? await updatePerson(person.id, profileInput)
      : await createPerson(profileInput)
    setBusy(false)
    if (res.error) {
      setMessage(res.error)
      return
    }
    onSaved(res.person ?? null)
  }

  const onPickPhoto = async (file: File | undefined) => {
    if (!file || !person) return
    setBusy(true)
    setMessage(null)
    const res = await uploadPersonPhoto(person.id, file)
    setBusy(false)
    if (res.error) setMessage(res.error)
  }

  const remove = async () => {
    if (!person || !confirm(`Delete ${person.name}? Linked calendar events will lose the link.`)) {
      return
    }
    setBusy(true)
    const res = await deletePerson(person.id)
    setBusy(false)
    if (res.error) setMessage(res.error)
    else onDeleted?.()
  }

  const display = person
  const headline = [role.trim(), company.trim()].filter(Boolean).join(" · ")

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex flex-col items-center gap-2">
          <CalendarGuestAvatar
            email={display ? `notch-person:${display.id}` : "new@local"}
            name={name || "?"}
            imageUrl={display?.imageUrl ?? null}
            className="size-20 text-xl"
          />
          {person ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void onPickPhoto(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-full border border-black/10 px-3 py-1 text-[11px] font-medium dark:border-white/15"
              >
                <Upload className="size-3" />
                Photo
              </button>
            </>
          ) : (
            <p className="max-w-[8rem] text-center text-[10px] text-black/45 dark:text-white/45">
              Save first, then upload a photo.
            </p>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold tracking-tight">{name.trim() || "New person"}</h2>
            {headline ? (
              <p className="mt-0.5 text-[13px] text-black/50 dark:text-white/50">{headline}</p>
            ) : null}
            {relationship ? (
              <span className="mt-2 inline-block rounded-full bg-black/6 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-black/55 dark:bg-white/10 dark:text-white/55">
                {relationship}
              </span>
            ) : null}
          </div>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
              Name
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
              Email
            </span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Matches Google Calendar guests"
              className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
              Nicknames
            </span>
            <input
              value={nicknames}
              onChange={(e) => setNicknames(e.target.value)}
              placeholder="Alex, Sasha (comma-separated)"
              className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowProfileFields((v) => !v)}
            className="text-[12px] font-medium text-[#1a73e8]"
          >
            {showProfileFields ? "Hide" : "Show"} profile details
          </button>

          {showProfileFields ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
                  Company
                </span>
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
                  Role
                </span>
                <input
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Designer, sibling, …"
                  className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
                  Relationship
                </span>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
                >
                  {RELATIONSHIPS.map((r) => (
                    <option key={r || "none"} value={r}>
                      {r || "—"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
                  Birthday
                </span>
                <input
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
                  Notes
                </span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  placeholder="How you met, gift ideas, conversation topics…"
                  className="mt-1 w-full resize-y rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
                />
              </label>
            </div>
          ) : null}

          {message ? (
            <p className="text-[12px] text-red-600 dark:text-red-400">{message}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !name.trim()}
              onClick={() => void save()}
              className="rounded-full bg-[#1a73e8] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50"
            >
              {person ? "Save" : "Add person"}
            </button>
            {person ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void remove()}
                className="inline-flex items-center gap-1 rounded-full border border-red-500/40 px-3 py-2 text-[13px] text-red-600 dark:text-red-400"
              >
                <Trash2 className="size-3.5" />
                Delete
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {person && notes.trim() && !showProfileFields ? (
        <div className="rounded-xl border border-black/8 bg-black/3 px-3 py-2.5 dark:border-white/10 dark:bg-white/5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-black/40 dark:text-white/40">
            Notes
          </p>
          <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-black/70 dark:text-white/70">
            {notes}
          </p>
        </div>
      ) : null}

      {person ? (
        <PersonCalendarSection
          person={person}
          events={calendarEvents}
          onSelectPerson={onSelectPerson}
        />
      ) : null}
    </div>
  )
}

type ListFilter = "all" | "upcoming"

export function PeoplePanel() {
  const layout = usePanelLayout()
  const settings = useSettings()
  const { configured, people, loading, error, ready, linkedEventIdsForPerson } = usePeople()
  const { snapshot: calendarSnapshot } = useCalendar(true)
  const [query, setQuery] = useState("")
  const [listFilter, setListFilter] = useState<ListFilter>("all")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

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
    const upcoming = new Map<string, number>()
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
      upcoming.set(person.id, insights.upcomingCount)
    }
    return { total: map, upcoming }
  }, [calendarEvents, linkedEventIdsForPerson, people])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = sortPeople(people)
    if (listFilter === "upcoming") {
      list = list.filter((p) => (meetingCounts.upcoming.get(p.id) ?? 0) > 0)
    }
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
  }, [listFilter, meetingCounts.upcoming, people, query])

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
          ? "max-h-[calc(100dvh-7rem)] w-full max-w-5xl"
          : "h-full min-h-0 flex-1",
      )}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-black/8 px-4 py-3 dark:border-white/10">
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
          onClick={() => {
            setCreating(true)
            setSelectedId(null)
          }}
          className="inline-flex items-center gap-1 rounded-full bg-black px-3 py-1.5 text-[12px] font-semibold text-white dark:bg-white dark:text-black"
        >
          <Plus className="size-3.5" />
          Add
        </button>
      </div>

      <div className="flex shrink-0 gap-1.5 border-b border-black/6 px-4 py-2 dark:border-white/8">
        {(
          [
            ["all", "All"],
            ["upcoming", "Upcoming"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setListFilter(id)}
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-semibold",
              listFilter === id
                ? "bg-black text-white dark:bg-white dark:text-black"
                : "text-black/50 hover:bg-black/5 dark:text-white/50 dark:hover:bg-white/8",
            )}
          >
            {label}
          </button>
        ))}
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
                const meetings = meetingCounts.total.get(person.id) ?? 0
                const sub = person.company?.trim() || person.relationship?.trim() || null
                return (
                  <li key={person.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(person.id)
                        setCreating(false)
                      }}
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

        <div className="notch-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          {creating || selected ? (
            <PersonEditor
              key={creating ? "new" : selected?.id ?? "none"}
              person={creating ? null : selected}
              calendarEvents={calendarEvents}
              onSaved={(person) => {
                setCreating(false)
                if (person) setSelectedId(person.id)
              }}
              onDeleted={() => {
                setSelectedId(null)
              }}
              onSelectPerson={(id) => {
                setCreating(false)
                setSelectedId(id)
              }}
            />
          ) : (
            <div className="space-y-3 text-sm text-black/45 dark:text-white/45">
              <p>
                Select a person to edit their profile, notes, and see calendar history pulled from
                linked events, guest emails, and <span className="font-medium">w/ Name</span> titles.
              </p>
              <p>
                Link people from the calendar event modal (<strong>People in Notch</strong>) or use
                suggested links on a person’s profile.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}