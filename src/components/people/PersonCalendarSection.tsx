import { Calendar, Clock, Link2, TrendingUp, Users } from "lucide-react"
import { useMemo, useState } from "react"
import { useSettings } from "../../config/settings-store"
import type { CalendarEvent } from "../../lib/calendar"
import { formatEventSchedule } from "../../lib/calendar"
import {
  birthdayCountdown,
  buildPersonCalendarInsights,
  formatMinutesTogether,
  personLinksMap,
  type PersonEventAssociation,
} from "../../lib/person-calendar-insights"
import type { NotchPerson } from "../../lib/notch-people"
import { usePeople } from "../../context/PeopleContext"
import { cn } from "../../lib/utils"
import { CalendarGuestAvatar } from "../desktop/CalendarGuestAvatar"

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const ASSOC_LABEL: Record<PersonEventAssociation, string> = {
  linked: "Linked in Notch",
  attendee: "Calendar guest",
  title_match: "Named in title",
  name_in_title: "Name in title",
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

function EventRow({
  event,
  badges,
  clockFormat,
}: {
  event: CalendarEvent
  badges: PersonEventAssociation[]
  clockFormat: "12" | "24"
}) {
  return (
    <li className="flex min-w-0 items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-black/4 dark:hover:bg-white/5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium">{event.summary || "(No title)"}</p>
        <p className="text-[11px] text-black/45 dark:text-white/45">
          {formatEventSchedule(event, clockFormat)}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-1">
        {badges.map((b) => (
          <span
            key={b}
            className="rounded-full bg-black/6 px-1.5 py-0.5 text-[9px] font-medium text-black/55 dark:bg-white/10 dark:text-white/55"
          >
            {ASSOC_LABEL[b]}
          </span>
        ))}
      </div>
    </li>
  )
}

export function PersonCalendarSection({
  person,
  events,
  onSelectPerson,
}: {
  person: NotchPerson
  events: readonly CalendarEvent[]
  onSelectPerson: (id: string) => void
}) {
  const settings = useSettings()
  const clockFormat = settings.clock.format
  const { people, linkedEventIdsForPerson, linkToEvent } = usePeople()
  const [linkBusy, setLinkBusy] = useState<string | null>(null)

  const linksByPersonId = useMemo(
    () => personLinksMap(people, linkedEventIdsForPerson),
    [linkedEventIdsForPerson, people],
  )

  const insights = useMemo(
    () =>
      buildPersonCalendarInsights(
        person,
        events,
        linkedEventIdsForPerson(person.id),
        people,
        Date.now(),
        linksByPersonId,
      ),
    [events, linkedEventIdsForPerson, linksByPersonId, people, person],
  )

  const birthday = birthdayCountdown(person.birthday)
  const maxWeekday = Math.max(1, ...insights.meetingsByWeekday)
  const maxMonth = Math.max(1, ...insights.meetingsByMonth.map((m) => m.count))

  const touchBadges = (eventId: string) => {
    const touch = insights.touches.find((t) => t.event.id === eventId)
    return touch?.associations ?? []
  }

  const linkSuggested = async (event: CalendarEvent) => {
    setLinkBusy(event.id)
    await linkToEvent(event, person.id)
    setLinkBusy(null)
  }

  if (events.length === 0) {
    return (
      <section className="mt-6 rounded-2xl border border-dashed border-black/12 p-4 dark:border-white/15">
        <p className="text-[13px] text-black/50 dark:text-white/50">
          Connect Google Calendar to see meeting history, co-attendees, and suggested event links
          for {person.name}.
        </p>
      </section>
    )
  }

  return (
    <section className="mt-6 space-y-5">
      <div className="flex items-center gap-2">
        <Calendar className="size-4 text-[#1a73e8]" />
        <h2 className="text-sm font-semibold tracking-tight">Calendar together</h2>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCard label="Events together" value={String(insights.totalMeetings)} />
        <StatCard label="Time (timed)" value={formatMinutesTogether(insights.minutesTogether)} />
        <StatCard
          label="Upcoming"
          value={String(insights.upcomingCount)}
          hint={
            insights.nextMeetingAt
              ? new Date(insights.nextMeetingAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })
              : undefined
          }
        />
        <StatCard
          label="Notch links"
          value={String(insights.linkedCount)}
          hint={`${insights.suggestedLinkEvents.length} suggestible`}
        />
      </div>

      {birthday.label ? (
        <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[12px] text-amber-950 dark:text-amber-100">
          <span className="font-semibold">Birthday</span>
          <span>
            {person.birthday?.slice(5).replace("-", "/")} · {birthday.label}
          </span>
        </div>
      ) : null}

      {insights.coAppearances.length > 0 ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <Users className="size-3.5" />
            Meetings in common
          </h3>
          <p className="mb-2 text-[11px] text-black/45 dark:text-white/45">
            Shared guest list, Notch link, or a{" "}
            <span className="font-medium">w/ name</span> on the same event — not loose title
            matches.
          </p>
          <ul className="flex flex-wrap gap-2">
            {insights.coAppearances.map(({ person: peer, sharedEventCount }) => (
              <li key={peer.id}>
                <button
                  type="button"
                  onClick={() => onSelectPerson(peer.id)}
                  className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/70 py-1 pl-1 pr-3 text-left text-[12px] hover:bg-white dark:border-white/12 dark:bg-white/5 dark:hover:bg-white/10"
                >
                  <CalendarGuestAvatar
                    email={`notch-person:${peer.id}`}
                    name={peer.name}
                    imageUrl={peer.imageUrl}
                    className="size-7 text-[9px]"
                  />
                  <span className="font-medium">{peer.name}</span>
                  <span className="tabular-nums text-black/45 dark:text-white/45">
                    ×{sharedEventCount}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {insights.meetingsByMonth.length > 1 ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <TrendingUp className="size-3.5" />
            Meeting rhythm
          </h3>
          <div className="flex items-end gap-1 h-14">
            {insights.meetingsByMonth.map((m) => (
              <div key={m.monthKey} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full max-w-[2rem] rounded-t bg-[#1a73e8]/70 dark:bg-[#8ab4f8]/80"
                  style={{ height: `${Math.max(8, (m.count / maxMonth) * 100)}%` }}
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
                    insights.meetingsByWeekday[i] > 0
                      ? "bg-[#1a73e8]/60 dark:bg-[#8ab4f8]/70"
                      : "bg-black/8 dark:bg-white/10",
                  )}
                  style={{
                    opacity:
                      insights.meetingsByWeekday[i] > 0
                        ? 0.4 + (insights.meetingsByWeekday[i] / maxWeekday) * 0.6
                        : 1,
                  }}
                />
                <span className="text-[8px] text-black/35 dark:text-white/35">{label}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {insights.suggestedLinkEvents.length > 0 ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <Link2 className="size-3.5" />
            Suggested Notch links
          </h3>
          <p className="mb-2 text-[11px] text-black/45 dark:text-white/45">
            These events already mention or invite {person.name}. Link them to use their photo on
            the calendar.
          </p>
          <ul className="space-y-0.5 rounded-xl border border-black/8 p-1 dark:border-white/10">
            {insights.suggestedLinkEvents.map((event) => (
              <li
                key={event.id}
                className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 hover:bg-black/4 dark:hover:bg-white/5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium">{event.summary}</p>
                  <p className="text-[10px] text-black/45 dark:text-white/45">
                    {formatEventSchedule(event, clockFormat)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={linkBusy === event.id}
                  onClick={() => void linkSuggested(event)}
                  className="shrink-0 rounded-full bg-[#1a73e8] px-2.5 py-1 text-[10px] font-semibold text-white disabled:opacity-50"
                >
                  Link
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {insights.upcoming.length > 0 ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <Calendar className="size-3.5" />
            Upcoming
          </h3>
          <ul className="space-y-0.5">
            {insights.upcoming.slice(0, 8).map((event) => (
              <EventRow
                key={event.id}
                event={event}
                badges={touchBadges(event.id)}
                clockFormat={clockFormat}
              />
            ))}
          </ul>
        </div>
      ) : null}

      {insights.recent.length > 0 ? (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            <Clock className="size-3.5" />
            Recent
          </h3>
          <ul className="space-y-0.5">
            {insights.recent.slice(0, 10).map((event) => (
              <EventRow
                key={event.id}
                event={event}
                badges={touchBadges(event.id)}
                clockFormat={clockFormat}
              />
            ))}
          </ul>
        </div>
      ) : null}

      {insights.totalMeetings === 0 ? (
        <p className="text-[12px] text-black/45 dark:text-white/45">
          No calendar overlap yet. Add their email, link events from the calendar modal, or use{" "}
          <span className="font-medium">w/ Name</span> in event titles.
        </p>
      ) : null}
    </section>
  )
}