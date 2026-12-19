import { Calendar, Cake, TrendingUp, Users } from "lucide-react"
import { useMemo, useState } from "react"
import { useSettings } from "../../config/settings-store"
import type { CalendarEvent } from "../../lib/calendar"
import { formatEventSchedule } from "../../lib/calendar"
import {
  birthdayCountdown,
  buildPersonCalendarInsights,
  formatMinutesTogether,
  listPeopleOverviewYearOptions,
  eventsInCalendarYear,
  personLinksMap,
} from "../../lib/person-calendar-insights"
import type { NotchPerson } from "../../lib/notch-people"
import { CalendarGuestAvatar } from "../desktop/CalendarGuestAvatar"
import { cn } from "../../lib/utils"

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const RELATIONSHIP_COLORS: Record<string, string> = {
  Family: "bg-violet-500/70",
  Friend: "bg-emerald-500/70",
  Coworker: "bg-sky-500/70",
  Client: "bg-amber-500/70",
  Neighbor: "bg-teal-500/70",
  Other: "bg-slate-500/60",
  unset: "bg-black/15 dark:bg-white/20",
}

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-black/8 bg-white/60 px-3 py-2.5 dark:border-white/10 dark:bg-white/5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-black/40 dark:text-white/40">
        {label}
      </p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums tracking-tight">{value}</p>
      {hint ? <p className="mt-0.5 text-[10px] text-black/45 dark:text-white/45">{hint}</p> : null}
    </div>
  )
}

type UpcomingRow = {
  event: CalendarEvent
  people: NotchPerson[]
}

export function PeopleOverview({
  people,
  events,
  linkedEventIdsForPerson,
  onSelectPerson,
}: {
  people: readonly NotchPerson[]
  events: readonly CalendarEvent[]
  linkedEventIdsForPerson: (personId: string) => readonly string[]
  onSelectPerson: (id: string) => void
}) {
  const clockFormat = useSettings().clock.format
  const currentYear = new Date().getFullYear()
  const [selectedYear, setSelectedYear] = useState(currentYear)

  const yearOptions = useMemo(
    () => listPeopleOverviewYearOptions(events, currentYear),
    [events, currentYear],
  )

  const yearEvents = useMemo(
    () => eventsInCalendarYear(events, selectedYear),
    [events, selectedYear],
  )

  const overview = useMemo(() => {
    const now = Date.now()
    const linksByPersonId = personLinksMap(people, linkedEventIdsForPerson)

    const eventPeople = new Map<string, NotchPerson[]>()
    const meetingsByWeekday = [0, 0, 0, 0, 0, 0, 0]
    const monthCounts = new Map<string, number>()
    let totalMinutes = 0
    let totalLinkedTouches = 0
    let suggestible = 0
    const perPersonMeetings: { person: NotchPerson; count: number; upcoming: number }[] = []

    const seenEvents = new Map<string, CalendarEvent>()

    for (const person of people) {
      const insights = buildPersonCalendarInsights(
        person,
        yearEvents,
        linkedEventIdsForPerson(person.id),
        people,
        now,
        linksByPersonId,
      )
      perPersonMeetings.push({
        person,
        count: insights.totalMeetings,
        upcoming: insights.upcomingCount,
      })
      totalLinkedTouches += insights.linkedCount
      suggestible += insights.suggestedLinkEvents.length

      for (const { event } of insights.touches) {
        if (!seenEvents.has(event.id)) seenEvents.set(event.id, event)
        const list = eventPeople.get(event.id) ?? []
        if (!list.some((p) => p.id === person.id)) list.push(person)
        eventPeople.set(event.id, list)
      }
    }

    for (const event of seenEvents.values()) {
      const start = new Date(event.start)
      if (!Number.isNaN(start.getTime())) {
        meetingsByWeekday[start.getDay()] += 1
        const mk = event.start.slice(0, 7)
        monthCounts.set(mk, (monthCounts.get(mk) ?? 0) + 1)
      }
      if (event.allDay) continue
      const s = new Date(event.start).getTime()
      const e = new Date(event.end).getTime()
      if (!Number.isNaN(s) && !Number.isNaN(e) && e > s) {
        totalMinutes += Math.round((e - s) / 60_000)
      }
    }

    const upcomingRows: UpcomingRow[] = []
    for (const event of seenEvents.values()) {
      if (
        selectedYear === currentYear &&
        new Date(event.end).getTime() < now - 5 * 60_000
      ) {
        continue
      }
      const roster = eventPeople.get(event.id) ?? []
      if (roster.length === 0) continue
      upcomingRows.push({ event, people: roster })
    }
    upcomingRows.sort(
      (a, b) => new Date(a.event.start).getTime() - new Date(b.event.start).getTime(),
    )

    const meetingsByMonth = Array.from({ length: 12 }, (_, i) => {
      const monthKey = `${selectedYear}-${String(i + 1).padStart(2, "0")}`
      return { monthKey, count: monthCounts.get(monthKey) ?? 0 }
    })

    const relationshipCounts = new Map<string, number>()
    let withEmail = 0
    let withPhoto = 0
    for (const p of people) {
      if (p.email?.trim()) withEmail++
      if (p.imageUrl) withPhoto++
      const key = p.relationship?.trim() || "unset"
      relationshipCounts.set(key, (relationshipCounts.get(key) ?? 0) + 1)
    }

    const birthdays = people
      .map((p) => {
        if (selectedYear === currentYear) {
          return { person: p, ...birthdayCountdown(p.birthday) }
        }
        const iso = p.birthday?.trim().slice(0, 10)
        if (!iso || iso.length < 10) return { person: p, daysUntil: null, label: null as string | null }
        const month = Number(iso.slice(5, 7))
        const day = Number(iso.slice(8, 10))
        if (!month || !day) return { person: p, daysUntil: null, label: null as string | null }
        const date = new Date(selectedYear, month - 1, day)
        const label = date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
        return { person: p, daysUntil: month * 100 + day, label }
      })
      .filter((b) => b.label != null)
      .sort((a, b) => (a.daysUntil ?? 999) - (b.daysUntil ?? 999))
      .slice(0, 6)

    const topByMeetings = [...perPersonMeetings]
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)

    const withUpcoming =
      selectedYear === currentYear
        ? perPersonMeetings.filter((x) => x.upcoming > 0).length
        : perPersonMeetings.filter((x) => x.count > 0).length
    const maxWeekday = Math.max(1, ...meetingsByWeekday)
    const maxMonth = Math.max(1, ...meetingsByMonth.map((m) => m.count))
    const relTotal = people.length || 1

    return {
      totalPeople: people.length,
      uniqueEventCount: seenEvents.size,
      totalMinutes,
      withUpcoming,
      withEmail,
      withPhoto,
      totalLinkedTouches,
      suggestible,
      upcomingRows: upcomingRows.slice(0, 8),
      meetingsByMonth,
      meetingsByWeekday,
      maxWeekday,
      maxMonth,
      relationshipCounts: [...relationshipCounts.entries()].sort((a, b) => b[1] - a[1]),
      relTotal,
      birthdays,
      topByMeetings,
      hasCalendar: events.length > 0,
      selectedYear,
      calendarSectionTitle:
        selectedYear > currentYear
          ? `Scheduled in ${selectedYear}`
          : selectedYear < currentYear
            ? `Events in ${selectedYear}`
            : "Next on calendar",
      yearHasSharedEvents: seenEvents.size > 0,
    }
  }, [currentYear, linkedEventIdsForPerson, people, selectedYear, yearEvents])

  if (people.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-black/45 dark:text-white/45">
        <Users className="size-8 text-black/25 dark:text-white/25" />
        <p>No people yet — add someone to link calendar events and photos.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Your network</h2>
          <p className="mt-0.5 text-[12px] text-black/45 dark:text-white/45">
            Rolled up from linked events, guests, and names in titles
            {overview.hasCalendar ? ` · ${selectedYear}` : ""}.
          </p>
        </div>
        {overview.hasCalendar && yearOptions.length > 0 ? (
          <label className="flex shrink-0 items-center gap-2 text-[12px] text-black/50 dark:text-white/50">
            <span className="font-medium">Year</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded-lg border border-black/10 bg-white px-2 py-1 text-[13px] dark:border-white/15 dark:bg-black/40"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCard label="People" value={String(overview.totalPeople)} />
        <StatCard
          label="Shared events"
          value={overview.hasCalendar ? String(overview.uniqueEventCount) : "—"}
          hint={
            overview.hasCalendar
              ? `In ${selectedYear}`
              : "Connect Google Calendar"
          }
        />
        <StatCard
          label="Time together"
          value={overview.hasCalendar ? formatMinutesTogether(overview.totalMinutes) : "—"}
        />
        <StatCard
          label={selectedYear === currentYear ? "With upcoming" : "Active in year"}
          value={String(overview.withUpcoming)}
          hint={
            overview.hasCalendar && selectedYear === currentYear
              ? `${overview.suggestible} suggestible links`
              : overview.hasCalendar
                ? "People with shared events"
                : undefined
          }
        />
      </div>

      {overview.relationshipCounts.length > 0 ? (
        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            Relationships
          </h3>
          <div className="space-y-2">
            {overview.relationshipCounts.map(([rel, count]) => {
              const pct = Math.round((count / overview.relTotal) * 100)
              const color = RELATIONSHIP_COLORS[rel] ?? RELATIONSHIP_COLORS.unset
              const label = rel === "unset" ? "Not set" : rel
              return (
                <div key={rel} className="flex items-center gap-2">
                  <span className="w-20 shrink-0 text-[11px] font-medium text-black/60 dark:text-white/60">
                    {label}
                  </span>
                  <div className="min-w-0 flex-1 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                    <div
                      className={cn("h-2 rounded-full", color)}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-black/45 dark:text-white/45">
                    {count}
                  </span>
                </div>
              )
            })}
          </div>
          <p className="mt-2 text-[10px] text-black/40 dark:text-white/40">
            {overview.withEmail} with email · {overview.withPhoto} with photo ·{" "}
            {overview.totalLinkedTouches} Notch links
          </p>
        </div>
      ) : null}

      {overview.topByMeetings.length > 0 ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <Users className="size-3.5" />
            Most time on calendar
          </h3>
          <ul className="space-y-1">
            {overview.topByMeetings.map(({ person, count, upcoming }) => {
              const max = overview.topByMeetings[0]?.count ?? 1
              return (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => onSelectPerson(person.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left hover:bg-black/4 dark:hover:bg-white/5"
                  >
                    <CalendarGuestAvatar
                      email={`notch-person:${person.id}`}
                      name={person.name}
                      imageUrl={person.imageUrl}
                      className="size-7 text-[9px]"
                    />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                      {person.name}
                    </span>
                    <div className="hidden w-24 shrink-0 sm:block">
                      <div className="h-1.5 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-[#1a73e8]/70 dark:bg-[#8ab4f8]/80"
                          style={{ width: `${Math.max(8, (count / max) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] tabular-nums text-black/45 dark:text-white/45">
                      {count}
                      {upcoming > 0 ? (
                        <span className="text-[#1a73e8] dark:text-[#8ab4f8]">
                          {" "}
                          · {upcoming} soon
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {overview.hasCalendar && overview.meetingsByMonth.some((m) => m.count > 0) ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <TrendingUp className="size-3.5" />
            Activity · {selectedYear}
          </h3>
          <div className="flex h-14 items-end gap-1">
            {overview.meetingsByMonth.map((m) => (
              <div key={m.monthKey} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full max-w-[2rem] rounded-t bg-[#1a73e8]/70 dark:bg-[#8ab4f8]/80"
                  style={{
                    height: `${Math.max(8, (m.count / overview.maxMonth) * 100)}%`,
                  }}
                  title={`${m.monthKey}: ${m.count}`}
                />
                <span className="text-[8px] text-black/40 dark:text-white/40">
                  {m.monthKey.slice(5)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between gap-1">
            {WEEKDAY_LABELS.map((label, i) => (
              <div key={label} className="flex flex-1 flex-col items-center gap-0.5">
                <div
                  className={cn(
                    "h-1.5 w-full rounded-full",
                    overview.meetingsByWeekday[i] > 0
                      ? "bg-[#1a73e8]/60 dark:bg-[#8ab4f8]/70"
                      : "bg-black/8 dark:bg-white/10",
                  )}
                  style={{
                    opacity:
                      overview.meetingsByWeekday[i] > 0
                        ? 0.4 + (overview.meetingsByWeekday[i] / overview.maxWeekday) * 0.6
                        : 1,
                  }}
                />
                <span className="text-[8px] text-black/35 dark:text-white/35">{label}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {overview.birthdays.length > 0 ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <Cake className="size-3.5" />
            Birthdays
          </h3>
          <ul className="flex flex-wrap gap-2">
            {overview.birthdays.map(({ person, label }) => (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => onSelectPerson(person.id)}
                  className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/70 py-1 pl-1 pr-3 text-left text-[12px] hover:bg-white dark:border-white/12 dark:bg-white/5 dark:hover:bg-white/10"
                >
                  <CalendarGuestAvatar
                    email={`notch-person:${person.id}`}
                    name={person.name}
                    imageUrl={person.imageUrl}
                    className="size-7 text-[9px]"
                  />
                  <span className="font-medium">{person.name}</span>
                  <span className="text-black/45 dark:text-white/45">{label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {overview.upcomingRows.length > 0 ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <Calendar className="size-3.5" />
            {overview.calendarSectionTitle}
          </h3>
          <ul className="space-y-0.5 rounded-xl border border-black/8 p-1 dark:border-white/10">
            {overview.upcomingRows.map(({ event, people: roster }) => (
              <li
                key={event.id}
                className="flex min-w-0 items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-black/4 dark:hover:bg-white/5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">{event.summary || "(No title)"}</p>
                  <p className="text-[11px] text-black/45 dark:text-white/45">
                    {formatEventSchedule(event, clockFormat)}
                  </p>
                </div>
                <div className="flex shrink-0 -space-x-1.5">
                  {roster.slice(0, 4).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPerson(p.id)}
                      title={p.name}
                      className="rounded-full ring-2 ring-[var(--notch-bg,#f5f5f4)] dark:ring-[#1c1c1c]"
                    >
                      <CalendarGuestAvatar
                        email={`notch-person:${p.id}`}
                        name={p.name}
                        imageUrl={p.imageUrl}
                        className="size-7 text-[9px]"
                      />
                    </button>
                  ))}
                  {roster.length > 4 ? (
                    <span className="flex size-7 items-center justify-center rounded-full bg-black/8 text-[9px] font-semibold dark:bg-white/10">
                      +{roster.length - 4}
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : overview.hasCalendar ? (
        <p className="text-[12px] text-black/45 dark:text-white/45">
          {selectedYear === currentYear
            ? "No upcoming events with anyone in your roster yet. Add emails or link events from the calendar modal."
            : `No shared events with your roster in ${selectedYear} yet.`}
        </p>
      ) : null}
    </div>
  )
}