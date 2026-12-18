import type { CalendarEvent, CalendarEventAttendee } from "./calendar"

/** Mirrors life-app `extractNamesFromTitle` — names after `w/` or `with`. */
export function extractNamesFromTitle(title: string): string[] {
  const lowerTitle = title.toLowerCase()
  if (!lowerTitle.includes("w/") && !lowerTitle.includes("with")) {
    return []
  }

  let matchIndex = -1
  if (lowerTitle.includes("w/")) {
    matchIndex = lowerTitle.indexOf("w/") + 2
  } else if (lowerTitle.includes("with")) {
    matchIndex = lowerTitle.indexOf("with") + 4
  }
  if (matchIndex === -1) return []

  const afterMatch = title.substring(matchIndex).trim()
  return afterMatch
    .split(/[,&]|and/i)
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .map((name) => name.replace(/[.,;:!?]+$/, "").trim())
    .filter((name) => name.length > 0)
}

function nameMatchesToken(personName: string, nicknames: string[], token: string): boolean {
  const t = token.toLowerCase()
  const nameLower = personName.toLowerCase()
  if (t === nameLower) return true
  if (nameLower.includes(t) || t.includes(nameLower)) return true
  for (const nickname of nicknames) {
    const n = nickname.toLowerCase()
    if (t === n || n.includes(t) || t.includes(n)) return true
  }
  return false
}

export function matchAttendeesToTitleNames(
  attendees: readonly CalendarEventAttendee[],
  names: string[],
  organizerEmail?: string | null,
): CalendarEventAttendee[] {
  if (names.length === 0 || attendees.length === 0) return []
  const org = organizerEmail?.trim().toLowerCase() ?? ""

  return attendees.filter((attendee) => {
    const email = attendee.email?.trim().toLowerCase() ?? ""
    if (!email || email === org) return false
    if (attendee.responseStatus === "declined") return false
    const personName = attendee.name?.trim() || email.split("@")[0] || ""
    return names.some((token) => nameMatchesToken(personName, [], token))
  })
}

const MAX_AVATARS = 4

/**
 * People to show on calendar chips / time blocks (life-app-style `w/` titles).
 * Uses Google attendees when names match; otherwise initials from extracted names.
 */
export function peopleForEventDisplay(event: CalendarEvent): CalendarEventAttendee[] {
  const names = extractNamesFromTitle(event.summary)
  if (names.length === 0) return []

  const attendees = event.attendees ?? []
  const matched = matchAttendeesToTitleNames(attendees, names, event.organizerEmail)
  if (matched.length > 0) return matched.slice(0, MAX_AVATARS)

  return names.slice(0, MAX_AVATARS).map((name, index) => ({
    email: `notch-title:${index}:${name.toLowerCase().replace(/\s+/g, "-")}`,
    name,
    optional: false,
    responseStatus: null,
  }))
}

export type EventTitlePersonRef = {
  name: string
  email: string
  startIndex: number
  endIndex: number
}

/** Inline avatar placement in event titles (life-app `findPersonNamePositions`). */
export function findPeopleInEventTitle(
  title: string,
  people: readonly { name: string; email: string }[],
): EventTitlePersonRef[] {
  const positions: EventTitlePersonRef[] = []
  const lowerTitle = title.toLowerCase()

  for (const person of people) {
    const personNameLower = person.name.toLowerCase()
    if (personNameLower.length < 2) continue

    if (lowerTitle.includes(personNameLower)) {
      const index = lowerTitle.indexOf(personNameLower)
      positions.push({
        name: person.name,
        email: person.email,
        startIndex: index,
        endIndex: index + person.name.length,
      })
      continue
    }

    const first = person.name.trim().split(/\s+/)[0]
    if (first && first.length >= 2) {
      const firstLower = first.toLowerCase()
      if (lowerTitle.includes(firstLower)) {
        const index = lowerTitle.indexOf(firstLower)
        positions.push({
          name: person.name,
          email: person.email,
          startIndex: index,
          endIndex: index + first.length,
        })
      }
    }
  }

  return positions.sort((a, b) => a.startIndex - b.startIndex)
}