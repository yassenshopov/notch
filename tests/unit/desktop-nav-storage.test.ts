/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest"
import { readSidebarCollapsed, writeSidebarCollapsed } from "../../src/lib/desktop-nav"

describe("desktop sidebar persistence", () => {
  afterEach(() => {
    localStorage.clear()
  })

  it("round-trips collapsed flag via localStorage", () => {
    expect(readSidebarCollapsed()).toBe(false)
    writeSidebarCollapsed(true)
    expect(readSidebarCollapsed()).toBe(true)
    writeSidebarCollapsed(false)
    expect(readSidebarCollapsed()).toBe(false)
  })
})