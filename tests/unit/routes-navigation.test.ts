/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest"
import { DESKTOP_NAV_GROUPS } from "../../src/lib/desktop-nav"
import {
  desktopHashForPanel,
  parsePanelId,
  readDesktopRouteFromLocation,
} from "../../src/lib/desktop-route"
import {
  mobileHashForPanel,
  readMobileRouteFromLocation,
  isMobileShellRoute,
} from "../../src/lib/mobile-route"
import {
  navigateToPersonPage,
  readPersonIdFromAppRoute,
  subscribePersonPageOpen,
} from "../../src/lib/person-page-navigation"
import { DESKTOP_NAV_PANELS, type NotchPanel } from "../../src/lib/panel-routing"
import { clearLocationHash, setLocationHash } from "../helpers/hash-location"

afterEach(() => {
  clearLocationHash()
})

describe("parsePanelId", () => {
  it("accepts known panels and rejects unknown ids", () => {
    expect(parsePanelId("calendar")).toBe("calendar")
    expect(parsePanelId("wifi-sense")).toBe("wifi-sense")
    expect(parsePanelId("not-a-panel")).toBeNull()
    expect(parsePanelId("")).toBeNull()
    expect(parsePanelId(null)).toBeNull()
  })

  it("decodes URI-encoded panel ids", () => {
    expect(parsePanelId(encodeURIComponent("wifi-sense"))).toBe("wifi-sense")
  })
})

describe("desktop and mobile hashes", () => {
  it("builds stable hashes for panels and people detail", () => {
    expect(desktopHashForPanel("weather")).toBe("#/desktop/weather")
    expect(mobileHashForPanel("github")).toBe("#/mobile/github")
    expect(desktopHashForPanel("people", "person-42")).toBe("#/desktop/people/person-42")
    expect(mobileHashForPanel("people", " ann ")).toBe("#/mobile/people/ann")
  })
})

describe("read routes from location", () => {
  it("parses desktop route with optional person segment", () => {
    setLocationHash("#/desktop/people/alice")
    expect(readDesktopRouteFromLocation()).toEqual({
      isDesktop: true,
      panel: "people",
      personId: "alice",
    })
  })

  it("defaults to overview when hash is missing or invalid", () => {
    clearLocationHash()
    expect(readDesktopRouteFromLocation()).toEqual({
      isDesktop: false,
      panel: "overview",
      personId: undefined,
    })
    setLocationHash("#/desktop/unknown-panel")
    expect(readDesktopRouteFromLocation().panel).toBe("overview")
  })

  it("parses mobile shell routes", () => {
    setLocationHash("#/mobile/strava")
    expect(readMobileRouteFromLocation()).toEqual({
      isMobile: true,
      panel: "strava",
      personId: undefined,
    })
    expect(isMobileShellRoute()).toBe(true)
  })

  it("ignores person segment when panel is not people", () => {
    setLocationHash("#/desktop/weather/extra")
    const route = readDesktopRouteFromLocation()
    expect(route.panel).toBe("weather")
    expect(route.personId).toBeUndefined()
  })
})

describe("person page navigation", () => {
  it("updates hash when navigating to a person on desktop", () => {
    setLocationHash("#/desktop/overview")
    navigateToPersonPage("bob")
    expect(window.location.hash).toBe("#/desktop/people/bob")
    expect(readPersonIdFromAppRoute()).toBe("bob")
  })

  it("dispatches open event when hash already matches", () => {
    setLocationHash("#/desktop/people/bob")
    const listener = vi.fn()
    const unsub = subscribePersonPageOpen(listener)
    navigateToPersonPage("bob")
    expect(listener).toHaveBeenCalledWith("bob")
    expect(window.location.hash).toBe("#/desktop/people/bob")
    unsub()
  })

  it("no-ops empty person ids", () => {
    setLocationHash("#/desktop/calendar")
    navigateToPersonPage("   ")
    expect(window.location.hash).toBe("#/desktop/calendar")
  })
})

describe("desktop nav invariants", () => {
  it("lists every desktop nav panel exactly once across groups", () => {
    const flattened = DESKTOP_NAV_GROUPS.flatMap((g) => g.panels)
    expect([...flattened].sort()).toEqual([...DESKTOP_NAV_PANELS].sort())
    expect(new Set(flattened).size).toBe(flattened.length)
  })

  it("only references panels parsePanelId accepts", () => {
    for (const panel of DESKTOP_NAV_PANELS) {
      expect(parsePanelId(panel)).toBe(panel)
    }
    const allPanels: NotchPanel[] = [
      ...new Set(DESKTOP_NAV_GROUPS.flatMap((g) => g.panels)),
    ]
    expect(allPanels.sort()).toEqual([...DESKTOP_NAV_PANELS].sort())
  })
})