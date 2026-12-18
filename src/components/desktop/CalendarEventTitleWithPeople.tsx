import { useMemo } from "react"
import type { CalendarEvent } from "../../lib/calendar"
import { findPeopleInEventTitle, peopleForEventDisplay } from "../../lib/calendar-event-people"
import { usePeopleOptional } from "../../context/PeopleContext"
import { findPersonNamePositions, groupPersonNamePositions } from "../../lib/people-matching"
import { personEmailKey } from "../../lib/notch-people"
import { cn } from "../../lib/utils"
import { CalendarGuestAvatar } from "./CalendarGuestAvatar"

type Props = {
  event: CalendarEvent
  className?: string
}

export function CalendarEventTitleWithPeople({ event, className }: Props) {
  const peopleCtx = usePeopleOptional()

  const segments = useMemo(() => {
    if (peopleCtx && peopleCtx.people.length > 0) {
      const positions = findPersonNamePositions(event.summary, peopleCtx.people)
      if (positions.length > 0) {
        type Segment =
          | { type: "text"; text: string }
          | {
              type: "people"
              label: string
              people: Array<{ email: string; label: string; imageUrl: string | null }>
            }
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

    const people = (
      peopleCtx
        ? peopleCtx.displayPeopleForEvent(event)
        : peopleForEventDisplay(event).map((p) => ({
            name: p.name?.trim() || p.email,
            email: p.email,
            imageUrl: null as string | null,
          }))
    ).map((p) => ({
      name: p.name,
      email: p.email,
      imageUrl: "imageUrl" in p ? p.imageUrl : null,
    }))

    if (people.length === 0) {
      return [{ type: "text" as const, text: event.summary }]
    }

    const positions = findPeopleInEventTitle(event.summary, people)
    if (positions.length === 0) {
      return [{ type: "text" as const, text: event.summary }]
    }

    type Segment =
      | { type: "text"; text: string }
      | {
          type: "people"
          label: string
          people: Array<{ email: string; label: string; imageUrl: string | null }>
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
        people: group.refs.map((pos) => ({
          email: pos.email,
          label,
          imageUrl: people.find((p) => p.email === pos.email)?.imageUrl ?? null,
        })),
      })
      cursor = group.endIndex
    }
    if (cursor < event.summary.length) {
      out.push({ type: "text", text: event.summary.slice(cursor) })
    }
    return out
  }, [event, peopleCtx])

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
              {segment.people.map((person, index) => (
                <span
                  key={`${person.email}-${index}`}
                  className="relative inline-flex items-center leading-none"
                  style={{
                    marginLeft: index > 0 ? -8 : 0,
                    zIndex: segment.people.length - index,
                  }}
                >
                  <CalendarGuestAvatar
                    email={person.email}
                    name={person.label}
                    imageUrl={person.imageUrl}
                    className="size-6 shrink-0 text-[10px]"
                  />
                </span>
              ))}
            </span>
            <span className="leading-snug">{segment.label}</span>
          </span>
        ),
      )}
    </span>
  )
}