import { describe, expect, it } from "vitest"
import {
  findPersonNamePositions,
  getMatchedPeopleFromEventTitle,
  groupPersonNamePositions,
  matchPeopleToNames,
} from "../../src/lib/people-matching"
import type { NotchPerson } from "../../src/lib/notch-people"

const alex: NotchPerson = {
  id: "1",
  name: "Alex Smith",
  nicknames: ["Al"],
  email: null,
  imageUrl: null,
  company: null,
  role: null,
  relationship: null,
  notes: null,
  birthday: null,
  createdAt: "",
  updatedAt: "",
}

const familyMember = (id: string, name: string): NotchPerson => ({
  ...alex,
  id,
  name,
  nicknames: ["family"],
})

describe("people matching", () => {
  it("matches names and nicknames", () => {
    expect(matchPeopleToNames(["Al"], [alex])).toHaveLength(1)
    expect(getMatchedPeopleFromEventTitle("Dinner w/ Alex", [alex])).toHaveLength(1)
  })

  it("groups shared nickname spans for one inline label", () => {
    const roster = [
      familyMember("1", "Mom"),
      familyMember("2", "Dad"),
      familyMember("3", "Sis"),
    ]
    const positions = findPersonNamePositions("Lunch w/ family", roster)
    expect(positions).toHaveLength(3)
    const groups = groupPersonNamePositions(positions)
    expect(groups).toHaveLength(1)
    expect(groups[0]?.matchedName).toBe("family")
    expect(groups[0]?.people).toHaveLength(3)
  })
})