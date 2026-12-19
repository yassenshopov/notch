import { useMemo } from "react"
import type { CalendarEvent } from "../../lib/calendar"
import { findPeopleInEventTitle, peopleForEventDisplay } from "../../lib/calendar-event-people"
import { usePeopleOptional } from "../../context/PeopleContext"
import { findPersonNamePositions, groupPersonNamePositions } from "../../lib/people-matching"
import { parseNotchPersonIdFromEmail, personEmailKey } from "../../lib/notch-people"
import { PersonPageLink } from "../people/PersonPageLink"
import { cn } from "../../lib/utils"
import { CalendarGuestAvatar } from "./CalendarGuestAvatar"

type PersonChip = {
  personId: string | null
  email: string
  label: string
  imageUrl: string | null
}

type Segment = { type: "text"; text: string } | { type: "people"; label: string; people: PersonChip[] }

type Props = {
  event: CalendarEvent
  className?: string
}

function personIdForEmail(
  email: string,
  roster: readonly { id: string; email: string | null }[],
  personId?: string | null,
) {
  if (personId) return personId
  const fromKey = parseNotchPersonIdFromEmail(email)
  if (fromKey) return fromKey
  const normalized = email.trim().toLowerCase()
  return roster.find((p) => p.email?.trim().toLowerCase() === normalized)?.id ?? null
}

export function CalendarEventTitleWithPeople({ event, className }: Props) {
  const peopleCtx = usePeopleOptional()
  const roster = peopleCtx?.people ?? []

  const segments = useMemo((): Segment[] => {
    if (peopleCtx && peopleCtx.people.length > 0) {
      const positions = findPersonNamePositions(event.summary, peopleCtx.people)
      if (positions.length > 0) {
        const out: Segment[] = []
        let cursor = 0
        for (const group of groupPersonNamePositions(positions)) {
          if (group.startIndex > cursor) {
            out.push({ type: "text", text: event.summary.slice(cursor, group.startIndex) })
          }
          out.push({
            type: "people",
            label: group.matchedName,
            people: group.people.map((person) => ({
              personId: person.id,
              email: personEmailKey(person),
              label: group.matchedName,
              imageUrl: person.imageUrl,
            })),
          })
          cursor = group.endIndex
        }
        if (cursor < event.summary.length) {
          out.push({ type: "text", text: event.summary.slice(cursor) })
        }
        return out
      }
    }

    const displayPeople = peopleCtx
      ? peopleCtx.displayPeopleForEvent(event)
      : peopleForEventDisplay(event).map((p) => ({
          name: p.name?.trim() || p.email,
          email: p.email,
          imageUrl: null as string | null,
          personId: null as string | null,
        }))

    const people = displayPeople.map((p) => ({
      name: p.name,
      email: p.email,
      imageUrl: p.imageUrl,
      personId: "personId" in p ? p.personId : null,
    }))

    if (people.length === 0) {
      return [{ type: "text", text: event.summary }]
    }

    const positions = findPeopleInEventTitle(event.summary, people)
    if (positions.length === 0) {
      return [{ type: "text", text: event.summary }]
    }

    const out: Segment[] = []
    let cursor = 0
    const spanGroups = new Map<
      string,
      { startIndex: number; endIndex: number; refs: typeof positions }
    >()
    for (const pos of positions) {
      const key = `${pos.startIndex}:${pos.endIndex}`
      const g = spanGroups.get(key)
      if (g) g.refs.push(pos)
      else spanGroups.set(key, { startIndex: pos.startIndex, endIndex: pos.endIndex, refs: [pos] })
    }
    for (const group of [...spanGroups.values()].sort((a, b) => a.startIndex - b.startIndex)) {
      if (group.startIndex > cursor) {
        out.push({ type: "text", text: event.summary.slice(cursor, group.startIndex) })
      }
      const label = event.summary.slice(group.startIndex, group.endIndex)
      out.push({
        type: "people",
        label,
        people: group.refs.map((pos) => {
          const hit = people.find((p) => p.email === pos.email)
          return {
            email: pos.email,
            label,
            imageUrl: hit?.imageUrl ?? null,
            personId: personIdForEmail(pos.email, roster, hit?.personId ?? null),
          }
        }),
      })
      cursor = group.endIndex
    }
    if (cursor < event.summary.length) {
      out.push({ type: "text", text: event.summary.slice(cursor) })
    }
    return out
  }, [event, peopleCtx, roster])

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-0.5 gap-y-1 leading-snug", className)}>
      {segments.map((segment, i) =>
        segment.type === "text" ? (
          <span key={`t-${i}`} className="whitespace-pre-wrap">
            {segment.text}
          </span>
        ) : (
          <span
            key={`g-${i}-${segment.label}`}
            className="inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span className="inline-flex shrink-0 items-center leading-none">
              {segment.people.map((person, index) => {
                const avatar = (
                  <CalendarGuestAvatar
                    email={person.email}
                    name={person.label}
                    imageUrl={person.imageUrl}
                    className="size-6 shrink-0 text-[10px]"
                  />
                )
                return (
                  <span
                    key={`${person.email}-${index}`}
                    className="relative inline-flex items-center leading-none"
                    style={{
                      marginLeft: index > 0 ? -8 : 0,
                      zIndex: segment.people.length - index,
                    }}
                  >
                    {person.personId ? (
                      <PersonPageLink
                        personId={person.personId}
                        ariaLabel={`Open ${person.label}`}
                        className="inline-block shrink-0 rounded-full p-0 leading-none hover:bg-transparent dark:hover:bg-transparent"
                      >
                        {avatar}
                      </PersonPageLink>
                    ) : (
                      avatar
                    )}
                  </span>
                )
              })}
            </span>
            {segment.people.length === 1 && segment.people[0]?.personId ? (
              <PersonPageLink
                personId={segment.people[0].personId}
                ariaLabel={`Open ${segment.label}`}
                className="font-inherit leading-snug"
              >
                <span className="leading-snug">{segment.label}</span>
              </PersonPageLink>
            ) : (
              <span className="leading-snug">{segment.label}</span>
            )}
          </span>
        ),
      )}
    </span>
  )
}