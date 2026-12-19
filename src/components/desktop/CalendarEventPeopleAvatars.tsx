import type { CalendarEvent } from "../../lib/calendar"
import { usePeopleOptional } from "../../context/PeopleContext"
import { peopleForEventDisplay } from "../../lib/calendar-event-people"
import { parseNotchPersonIdFromEmail } from "../../lib/notch-people"
import { PersonPageLink } from "../people/PersonPageLink"
import { cn } from "../../lib/utils"
import { CalendarGuestAvatar } from "./CalendarGuestAvatar"

type Props = {
  event: CalendarEvent
  size?: "xs" | "sm"
  className?: string
  /** When true, clicks navigate to the person profile (does not select the event). */
  linkToPersonPage?: boolean
}

export function CalendarEventPeopleAvatars({
  event,
  size = "sm",
  className,
  linkToPersonPage = true,
}: Props) {
  const peopleCtx = usePeopleOptional()
  const people = peopleCtx
    ? peopleCtx.displayPeopleForEvent(event).map((p) => ({
        personId: p.personId,
        email: p.email,
        name: p.name,
        imageUrl: p.imageUrl,
      }))
    : peopleForEventDisplay(event).map((p) => ({
        personId: null as string | null,
        email: p.email,
        name: p.name,
        imageUrl: null as string | null,
      }))
  if (people.length === 0) return null

  const avatarSize = size === "xs" ? "size-4 text-[8px]" : "size-5 text-[9px]"

  return (
    <span className={cn("inline-flex shrink-0 items-center leading-none", className)}>
      {people.map((person, index) => {
        const personId =
          person.personId ?? parseNotchPersonIdFromEmail(person.email)
        const avatar = (
          <CalendarGuestAvatar
            email={person.email}
            name={person.name}
            imageUrl={person.imageUrl}
            className={avatarSize}
          />
        )
        return (
          <span
            key={`${person.email}-${index}`}
            className="relative inline-flex items-center leading-none"
            style={{
              marginLeft: index > 0 ? -6 : 0,
              zIndex: people.length - index,
            }}
          >
            {linkToPersonPage && personId ? (
              <PersonPageLink
                personId={personId}
                stopPropagation
                ariaLabel={`Open ${person.name}`}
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
  )
}