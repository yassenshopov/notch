import type { CalendarEvent } from "../../lib/calendar"
import { usePeopleOptional } from "../../context/PeopleContext"
import { peopleForEventDisplay } from "../../lib/calendar-event-people"
import { cn } from "../../lib/utils"
import { CalendarGuestAvatar } from "./CalendarGuestAvatar"

type Props = {
  event: CalendarEvent
  size?: "xs" | "sm"
  className?: string
}

export function CalendarEventPeopleAvatars({ event, size = "sm", className }: Props) {
  const peopleCtx = usePeopleOptional()
  const people = peopleCtx
    ? peopleCtx.displayPeopleForEvent(event).map((p) => ({
        email: p.email,
        name: p.name,
        imageUrl: p.imageUrl,
      }))
    : peopleForEventDisplay(event).map((p) => ({
        email: p.email,
        name: p.name,
        imageUrl: null as string | null,
      }))
  if (people.length === 0) return null

  const avatarSize = size === "xs" ? "size-4 text-[8px]" : "size-5 text-[9px]"

  return (
    <span
      className={cn("inline-flex shrink-0 items-center leading-none", className)}
      aria-hidden
    >
      {people.map((person, index) => (
        <span
          key={`${person.email}-${index}`}
          className="relative inline-flex items-center leading-none"
          style={{
            marginLeft: index > 0 ? -6 : 0,
            zIndex: people.length - index,
          }}
        >
          <CalendarGuestAvatar
            email={person.email}
            name={person.name}
            imageUrl={person.imageUrl}
            className={avatarSize}
          />
        </span>
      ))}
    </span>
  )
}