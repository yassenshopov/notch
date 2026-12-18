import { describe, expect, it } from "vitest"
import {
  openStreetMapStaticImageUrl,
  parseLatLonFromLocation,
} from "../../src/lib/calendar-location-map"

describe("calendar location map", () => {
  it("parses comma-separated coordinates", () => {
    expect(parseLatLonFromLocation("42.6977, 23.3219")).toEqual({
      lat: 42.6977,
      lon: 23.3219,
    })
  })

  it("parses Google Maps @ coordinates", () => {
    expect(
      parseLatLonFromLocation("https://www.google.com/maps/@42.6977,23.3219,17z"),
    ).toEqual({ lat: 42.6977, lon: 23.3219 })
  })

  it("builds static OSM map URLs", () => {
    const url = openStreetMapStaticImageUrl(42.6977, 23.3219, 400, 160)
    expect(url).toContain("staticmap.openstreetmap.de")
    expect(url).toContain("42.6977")
    expect(url).toContain("23.3219")
  })
})