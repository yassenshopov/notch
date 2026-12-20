import { afterEach, describe, expect, it, vi } from "vitest"
import { resolveCalendarDropTarget } from "../../src/components/desktop/calendar-drop-target"

function mockElementsFromPoint(stack: Element[]) {
  document.elementsFromPoint = vi.fn(() => stack) as typeof document.elementsFromPoint
}

afterEach(() => {
  document.body.innerHTML = ""
})

describe("resolveCalendarDropTarget", () => {
  it("returns all-day target when stack includes day and all-day zone", () => {
    document.body.innerHTML = `
      <div data-calendar-day="2026-03-05">
        <div data-calendar-drop="all-day"></div>
      </div>
    `
    const allDay = document.querySelector("[data-calendar-drop='all-day']")!
    const day = document.querySelector("[data-calendar-day]")!
    mockElementsFromPoint([allDay, day, document.body])

    expect(resolveCalendarDropTarget(0, 0)).toEqual({ dayKey: "2026-03-05", zone: "all-day" })
  })

  it("returns timed slot with snapped minutes in the time grid", () => {
    document.body.innerHTML = `
      <div data-calendar-day="2026-03-06">
        <div data-calendar-drop="time"></div>
      </div>
    `
    const grid = document.querySelector('[data-calendar-drop="time"]') as HTMLElement
    const day = document.querySelector("[data-calendar-day]")!
    grid.getBoundingClientRect = () =>
      ({ left: 50, top: 100, width: 100, height: 480, right: 150, bottom: 580 }) as DOMRect
    mockElementsFromPoint([grid, day])

    const target = resolveCalendarDropTarget(60, 220)
    expect(target).toEqual({
      dayKey: "2026-03-06",
      zone: "time",
      startMin: 360,
    })
  })

  it("returns null when stack has no calendar markers", () => {
    document.body.innerHTML = `<main>empty</main>`
    mockElementsFromPoint([document.querySelector("main")!])
    expect(resolveCalendarDropTarget(10, 10)).toBeNull()
  })
})