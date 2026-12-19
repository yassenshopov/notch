import { desktopHashForPanel, readDesktopRouteFromLocation } from "./desktop-route"
import { mobileHashForPanel, readMobileRouteFromLocation } from "./mobile-route"

const PERSON_PAGE_OPEN_EVENT = "notch:person-page-open"

export function navigateToPersonPage(personId: string) {
  const id = personId.trim()
  if (!id) return

  const desktop = readDesktopRouteFromLocation()
  if (desktop.isDesktop) {
    const next = desktopHashForPanel("people", id)
    if (window.location.hash !== next) {
      window.location.hash = next
    } else {
      window.dispatchEvent(
        new CustomEvent(PERSON_PAGE_OPEN_EVENT, { detail: { personId: id } }),
      )
    }
    return
  }

  const mobile = readMobileRouteFromLocation()
  if (mobile.isMobile) {
    const next = mobileHashForPanel("people", id)
    if (window.location.hash !== next) {
      window.location.hash = next
    } else {
      window.dispatchEvent(
        new CustomEvent(PERSON_PAGE_OPEN_EVENT, { detail: { personId: id } }),
      )
    }
    return
  }

  window.dispatchEvent(new CustomEvent(PERSON_PAGE_OPEN_EVENT, { detail: { personId: id } }))
}

export function subscribePersonPageOpen(listener: (personId: string) => void) {
  const onEvent = (event: Event) => {
    const id = (event as CustomEvent<{ personId?: string }>).detail?.personId?.trim()
    if (id) listener(id)
  }
  window.addEventListener(PERSON_PAGE_OPEN_EVENT, onEvent)
  return () => window.removeEventListener(PERSON_PAGE_OPEN_EVENT, onEvent)
}

export function readPersonIdFromAppRoute(): string | undefined {
  const desktop = readDesktopRouteFromLocation()
  if (desktop.isDesktop && desktop.panel === "people") return desktop.personId
  const mobile = readMobileRouteFromLocation()
  if (mobile.isMobile && mobile.panel === "people") return mobile.personId
  return undefined
}