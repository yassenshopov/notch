import type { NotchPerson } from "./notch-people"
import { extractNamesFromTitle } from "./calendar-event-people"

export function matchPeopleToNames(names: string[], people: readonly NotchPerson[]): NotchPerson[] {
  const matched: NotchPerson[] = []
  const lowerNames = names.map((n) => n.toLowerCase())

  for (const person of people) {
    const personNameLower = person.name.toLowerCase()
    const personNicknames = (person.nicknames || []).map((n) => n.toLowerCase())

    const hits = lowerNames.some((name) => {
      if (name === personNameLower) return true
      if (personNicknames.some((nickname) => name === nickname)) return true
      if (personNameLower.includes(name) || name.includes(personNameLower)) return true
      if (
        personNicknames.some((nickname) => nickname.includes(name) || name.includes(nickname))
      ) {
        return true
      }
      return false
    })

    if (hits) matched.push(person)
  }

  return matched
}

export function getMatchedPeopleFromEventTitle(
  title: string,
  people: readonly NotchPerson[],
): NotchPerson[] {
  const names = extractNamesFromTitle(title)
  if (names.length === 0) return []
  return matchPeopleToNames(names, people)
}

export function findPersonNamePositions(
  title: string,
  people: readonly NotchPerson[],
): Array<{
  person: NotchPerson
  startIndex: number
  endIndex: number
  matchedName: string
}> {
  const positions: Array<{
    person: NotchPerson
    startIndex: number
    endIndex: number
    matchedName: string
  }> = []
  const lowerTitle = title.toLowerCase()

  for (const person of people) {
    const personNameLower = person.name.toLowerCase()
    const personNicknames = (person.nicknames || []).map((n) => n.toLowerCase())

    let found = false
    if (lowerTitle.includes(personNameLower)) {
      const index = lowerTitle.indexOf(personNameLower)
      positions.push({
        person,
        startIndex: index,
        endIndex: index + person.name.length,
        matchedName: title.substring(index, index + person.name.length),
      })
      found = true
    }

    if (!found) {
      for (const nickname of personNicknames) {
        if (nickname.length < 2) continue
        if (lowerTitle.includes(nickname)) {
          const index = lowerTitle.indexOf(nickname)
          positions.push({
            person,
            startIndex: index,
            endIndex: index + nickname.length,
            matchedName: title.substring(index, index + nickname.length),
          })
          break
        }
      }
    }
  }

  return positions.sort((a, b) => a.startIndex - b.startIndex)
}

export type PersonNamePosition = {
  person: NotchPerson
  startIndex: number
  endIndex: number
  matchedName: string
}

export type PersonNamePositionGroup = {
  startIndex: number
  endIndex: number
  matchedName: string
  people: NotchPerson[]
}

/** One inline chip per title span (e.g. shared nickname "family" → one label, many avatars). */
export function groupPersonNamePositions(
  positions: readonly PersonNamePosition[],
): PersonNamePositionGroup[] {
  const groups = new Map<string, PersonNamePositionGroup>()

  for (const pos of positions) {
    const key = `${pos.startIndex}:${pos.endIndex}`
    const existing = groups.get(key)
    if (existing) {
      if (!existing.people.some((p) => p.id === pos.person.id)) {
        existing.people.push(pos.person)
      }
    } else {
      groups.set(key, {
        startIndex: pos.startIndex,
        endIndex: pos.endIndex,
        matchedName: pos.matchedName,
        people: [pos.person],
      })
    }
  }

  return [...groups.values()].sort((a, b) => a.startIndex - b.startIndex)
}