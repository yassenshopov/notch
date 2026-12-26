import { describe, expect, it } from "vitest"
import {
  pocketSettingsFingerprint,
  shouldRefreshPocketSettings,
} from "../../src/lib/mobile-settings-sync"
import { defaultSettings } from "../../src/config/settings"

describe("mobile-settings-sync", () => {
  it("fingerprints watchlist and theme", () => {
    const a = pocketSettingsFingerprint(defaultSettings)
    const b = pocketSettingsFingerprint({
      ...defaultSettings,
      theme: "dark",
    })
    expect(a).not.toBe(b)
  })

  it("detects meaningful settings changes", () => {
    const base = defaultSettings
    const next = {
      ...defaultSettings,
      markets: {
        ...defaultSettings.markets,
        watchlist: [{ id: "bitcoin", symbol: "BTC", type: "crypto" as const }],
      },
    }
    expect(shouldRefreshPocketSettings(base, next)).toBe(true)
    expect(shouldRefreshPocketSettings(base, base)).toBe(false)
  })
})