import type { CalendarEvent } from "./calendar"
import { getMatchedPeopleFromEventTitle } from "./people-matching"
import type { NotchPerson } from "./notch-people"
import { personEmailKey } from "./notch-people"

export type PersonEventAssociation =
  | "linked"
  | "attendee"
  | "title_match"
  | "name_in_title"

export type PersonEventTouch = {
  event: CalendarEvent
  associations: PersonEventAssociation[]
}

export type PersonCoAppearance = {
  person: NotchPerson
  sharedEventCount: number
}

export type PersonCalendarInsights = {
  touches: PersonEventTouch[]
  linkedCount: number
  upcoming: CalendarEvent[]
  recent: CalendarEvent[]
  totalMeetings: number
  upcomingCount: number
  pastCount: number
  minutesTogether: number
  lastMetAt: string | null
  nextMeetingAt: string | null
  coAppearances: PersonCoAppearance[]
  suggestedLinkEvents: CalendarEvent[]
  meetingsByWeekday: number[]
  meetingsByMonth: { monthKey: string; count: number }[]
}

function personEmailLower(person: NotchPerson) {
  return person.email?.trim().toLowerCase() ?? ""
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** Whole-token match — avoids counting "Ann" inside "Planning". */
function tokenInTitle(title: string, token: string): boolean {
  const t = token.trim()
  if (t.length < 2) return false
  const re = new RegExp(`(^|[^a-zA-Z0-9])${escapeRegex(t)}([^a-zA-Z0-9]|$)`, "i")
  return re.test(title)
}

function nameInTitle(person: NotchPerson, title: string): boolean {
  const name = person.name.trim()
  if (name.length >= 2 && tokenInTitle(title, name)) return true
  for (const nick of person.nicknames ?? []) {
    if (tokenInTitle(title, nick)) return true
  }
  const first = name.split(/\s+/)[0]
  if (first && first.length >= 2 && tokenInTitle(title, first)) return true
  return false
}

const STRONG_ASSOCIATIONS: readonly PersonEventAssociation[] = [
  "linked",
  "attendee",
  "title_match",
]

export function hasStrongPersonEventAssociation(
  person: NotchPerson,
  event: CalendarEvent,
  linkedEventIds: ReadonlySet<string>,
): boolean {
  return classifyPersonEventAssociations(person, event, linkedEventIds).some((a) =>
    STRONG_ASSOCIATIONS.includes(a),
  )
}

export function personLinksMap(
  roster: readonly NotchPerson[],
  linkedEventIdsForPerson: (personId: string) => readonly string[],
): Map<string, ReadonlySet<string>> {
  const map = new Map<string, ReadonlySet<string>>()
  for (const p of roster) {
    map.set(p.id, new Set(linkedEventIdsForPerson(p.id)))
  }
  return map
}

function attendeeMatch(person: NotchPerson, event: CalendarEvent): boolean {
  const email = personEmailLower(person)
  if (!email) return false
  const attendees = event.attendees ?? []
  return attendees.some((a) => a.email?.trim().toLowerCase() === email)
}

export function classifyPersonEventAssociations(
  person: NotchPerson,
  event: CalendarEvent,
  linkedEventIds: ReadonlySet<string>,
): PersonEventAssociation[] {
  const out: PersonEventAssociation[] = []
  if (linkedEventIds.has(event.id)) out.push("linked")
  if (attendeeMatch(person, event)) out.push("attendee")
  if (getMatchedPeopleFromEventTitle(event.summary, [person]).length > 0) {
    out.push("title_match")
  } else if (nameInTitle(person, event.summary)) {
    out.push("name_in_title")
  }
  return out
}

export function personTouchesEvent(
  person: NotchPerson,
  event: CalendarEvent,
  linkedEventIds: ReadonlySet<string>,
): boolean {
  return classifyPersonEventAssociations(person, event, linkedEventIds).length > 0
}

function eventDurationMinutes(event: CalendarEvent): number {
  if (event.allDay) return 0
  const start = new Date(event.start).getTime()
  const end = new Date(event.end).getTime()
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0
  return Math.round((end - start) / 60_000)
}

function monthKeyFromIso(iso: string) {
  return iso.slice(0, 7)
}

export function buildPersonCalendarInsights(
  person: NotchPerson,
  events: readonly CalendarEvent[],
  linkedEventIds: readonly string[],
  roster: readonly NotchPerson[],
  nowMs = Date.now(),
  linksByPersonId?: ReadonlyMap<string, ReadonlySet<string>>,
): PersonCalendarInsights {
  const linkedSet = new Set(linkedEventIds)
  const resolveLinks = (personId: string) =>
    linksByPersonId?.get(personId) ?? (personId === person.id ? linkedSet : new Set<string>())
  const touches: PersonEventTouch[] = []

  for (const event of events) {
    const associations = classifyPersonEventAssociations(person, event, linkedSet)
    if (associations.length === 0) continue
    touches.push({ event, associations })
  }

  touches.sort((a, b) => new Date(a.event.start).getTime() - new Date(b.event.start).getTime())

  const upcoming = touches
    .map((t) => t.event)
    .filter((e) => new Date(e.end).getTime() >= nowMs - 5 * 60_000)
  const recent = touches
    .map((t) => t.event)
    .filter((e) => new Date(e.end).getTime() < nowMs)
    .sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime())

  let minutesTogether = 0
  const meetingsByWeekday = [0, 0, 0, 0, 0, 0, 0]
  const monthCounts = new Map<string, number>()

  for (const { event } of touches) {
    minutesTogether += eventDurationMinutes(event)
    const start = new Date(event.start)
    if (!Number.isNaN(start.getTime())) {
      meetingsByWeekday[start.getDay()] += 1
      const mk = monthKeyFromIso(event.start)
      monthCounts.set(mk, (monthCounts.get(mk) ?? 0) + 1)
    }
  }

  const linkedCount = touches.filter((t) => t.associations.includes("linked")).length

  const coMap = new Map<string, number>()
  const subjectLinks = resolveLinks(person.id)
  for (const { event } of touches) {
    if (!hasStrongPersonEventAssociation(person, event, subjectLinks)) continue

    for (const p of roster) {
      if (p.id === person.id) continue
      const peerLinks = resolveLinks(p.id)
      if (!hasStrongPersonEventAssociation(p, event, peerLinks)) continue
      coMap.set(p.id, (coMap.get(p.id) ?? 0) + 1)
    }
  }

  const coAppearances: PersonCoAppearance[] = [...coMap.entries()]
    .map(([id, sharedEventCount]) => {
      const p = roster.find((r) => r.id === id)
      return p ? { person: p, sharedEventCount } : null
    })
    .filter((x): x is PersonCoAppearance => Boolean(x))
    .sort((a, b) => b.sharedEventCount - a.sharedEventCount)
    .slice(0, 8)

  const suggestedLinkEvents = touches
    .filter(
      (t) =>
        !t.associations.includes("linked") &&
        (t.associations.includes("attendee") ||
          t.associations.includes("title_match") ||
          t.associations.includes("name_in_title")),
    )
    .map((t) => t.event)
    .slice(0, 12)

  const meetingsByMonth = [...monthCounts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([monthKey, count]) => ({ monthKey, count }))

  const lastPast = recent[0]
  const nextUp = upcoming[0]

  return {
    touches,
    linkedCount,
    upcoming,
    recent: recent.slice(0, 20),
    totalMeetings: touches.length,
    upcomingCount: upcoming.length,
    pastCount: recent.length,
    minutesTogether,
    lastMetAt: lastPast?.end ?? lastPast?.start ?? null,
    nextMeetingAt: nextUp?.start ?? null,
    coAppearances,
    suggestedLinkEvents,
    meetingsByWeekday,
    meetingsByMonth,
  }
}

export function formatMinutesTogether(minutes: number): string {
  if (minutes <= 0) return "—"
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

export function birthdayCountdown(
  birthdayIso: string | null | undefined,
  today = new Date(),
): { daysUntil: number | null; label: string | null } {
  if (!birthdayIso?.trim()) return { daysUntil: null, label: null }
  const parts = birthdayIso.trim().slice(0, 10).split("-")
  if (parts.length < 3) return { daysUntil: null, label: null }
  const month = Number(parts[1])
  const day = Number(parts[2])
  if (!month || !day) return { daysUntil: null, label: null }

  const startOfToday = new Date(today)
  startOfToday.setHours(0, 0, 0, 0)
  const year = startOfToday.getFullYear()
  let next = new Date(year, month - 1, day)
  if (next.getTime() < startOfToday.getTime()) {
    next = new Date(year + 1, month - 1, day)
  }
  const diff = Math.ceil((next.getTime() - Date.now()) / 86_400_000)
  if (diff === 0) return { daysUntil: 0, label: "Today" }
  if (diff === 1) return { daysUntil: 1, label: "Tomorrow" }
  return { daysUntil: diff, label: `In ${diff} days` }
}

/** Events where this person's email appears as guest but they are not on the Notch roster link. */
export function guestEventsForEmail(
  email: string | null | undefined,
  events: readonly CalendarEvent[],
): CalendarEvent[] {
  const needle = email?.trim().toLowerCase()
  if (!needle) return []
  return events.filter((e) =>
    (e.attendees ?? []).some((a) => a.email?.trim().toLowerCase() === needle),
  )
}

export function displayEmailForPerson(person: NotchPerson) {
  return person.email?.trim() || personEmailKey(person)
}

export function calendarYearFromEventStart(event: CalendarEvent): number | null {
  const y = new Date(event.start).getFullYear()
  return Number.isNaN(y) ? null : y
}

export function eventsInCalendarYear(
  events: readonly CalendarEvent[],
  year: number,
): CalendarEvent[] {
  return events.filter((e) => calendarYearFromEventStart(e) === year)
}

/** Newest first; always includes `currentYear` even with no events yet. */
export function listPeopleOverviewYearOptions(
  events: readonly CalendarEvent[],
  currentYear: number,
): number[] {
  const years = new Set<number>([currentYear])
  for (const event of events) {
    const y = calendarYearFromEventStart(event)
    if (y != null) years.add(y)
  }
  return [...years].sort((a, b) => b - a)
}