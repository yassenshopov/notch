import type { CalendarEvent, CalendarEventAttendee } from "./calendar"
import {
  extractNamesFromTitle,
  matchAttendeesToTitleNames,
} from "./calendar-event-people"
import { getMatchedPeopleFromEventTitle } from "./people-matching"
import type { NotchPerson } from "./notch-people"
import { personEmailKey } from "./notch-people"

const MAX_AVATARS = 4

export type EventDisplayPerson = {
  personId: string | null
  name: string
  email: string
  imageUrl: string | null
}

function personToDisplay(person: NotchPerson): EventDisplayPerson {
  return {
    personId: person.id,
    name: person.name,
    email: personEmailKey(person),
    imageUrl: person.imageUrl,
  }
}

function attendeeToDisplay(attendee: CalendarEventAttendee): EventDisplayPerson {
  return {
    personId: null,
    name: attendee.name?.trim() || attendee.email,
    email: attendee.email,
    imageUrl: null,
  }
}

function dedupeKey(p: EventDisplayPerson) {
  return p.personId ?? p.email.toLowerCase()
}

export function resolveEventDisplayPeople(
  event: CalendarEvent,
  roster: readonly NotchPerson[],
  linkedPeople: readonly NotchPerson[],
): EventDisplayPerson[] {
  const out: EventDisplayPerson[] = []
  const seen = new Set<string>()

  const push = (p: EventDisplayPerson) => {
    const key = dedupeKey(p)
    if (seen.has(key) || out.length >= MAX_AVATARS) return
    seen.add(key)
    out.push(p)
  }

  for (const person of linkedPeople) {
    push(personToDisplay(person))
  }

  for (const person of getMatchedPeopleFromEventTitle(event.summary, roster)) {
    push(personToDisplay(person))
  }

  const titleNames = extractNamesFromTitle(event.summary)
  if (titleNames.length > 0) {
    const attendees = event.attendees ?? []
    for (const attendee of matchAttendeesToTitleNames(
      attendees,
      titleNames,
      event.organizerEmail,
    )) {
      const email = attendee.email?.trim().toLowerCase()
      const rosterHit =
        email &&
        roster.find((p) => p.email?.trim().toLowerCase() === email)
      if (rosterHit) {
        push(personToDisplay(rosterHit))
      } else {
        push(attendeeToDisplay(attendee))
      }
    }
  }

  if (out.length === 0 && titleNames.length > 0) {
    for (const name of titleNames) {
      push({
        personId: null,
        name,
        email: `notch-title:${name.toLowerCase().replace(/\s+/g, "-")}`,
        imageUrl: null,
      })
    }
  }

  return out.slice(0, MAX_AVATARS)
}