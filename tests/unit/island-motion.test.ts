import { describe, expect, it } from "vitest"
import { makeSettings } from "../fixtures/app-settings"
import {
  railSpringFromFeel,
  springFromFeel,
  uiSpringFromFeel,
} from "../../src/lib/island-motion"

describe("island motion springs", () => {
  const feel = makeSettings().motion

  it("returns softer springs for low stiffness feel", () => {
    const soft = springFromFeel({ ...feel, stiffness: 200 })
    const snappy = springFromFeel({ ...feel, stiffness: 500 })
    expect(soft.type).toBe("spring")
    expect((snappy.duration as number) < (soft.duration as number)).toBe(true)
  })

  it("derives UI and rail spring tuples from feel", () => {
    const ui = uiSpringFromFeel(feel)
    const rail = railSpringFromFeel(feel)
    expect(ui.stiffness).toBeGreaterThan(rail.stiffness)
    expect(ui.damping).toBeGreaterThan(0)
    expect(rail.mass).toBeGreaterThan(0)
  })
})