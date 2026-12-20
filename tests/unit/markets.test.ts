/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest"
import {
  fetchMarketChart,
  fetchMarkets,
  formatMarketsError,
  formatQuoteChange,
  formatQuotePrice,
} from "../../src/lib/markets"

describe("market formatters", () => {
  it("formatQuoteChange signs positive and negative deltas", () => {
    expect(formatQuoteChange(1.234)).toBe("+1.23%")
    expect(formatQuoteChange(-0.5)).toBe("-0.50%")
    expect(formatQuoteChange(null)).toBe("—")
    expect(formatQuoteChange(Number.NaN)).toBe("—")
  })

  it("formatQuotePrice scales fraction digits by magnitude", () => {
    const huge = formatQuotePrice(42000.12)
    expect(huge).toMatch(/\$42,000/)
    expect(formatQuotePrice(12.345)).toMatch(/12\.35/)
    const micro = formatQuotePrice(0.00042)
    expect(micro).toMatch(/\$0\.000/)
    expect(formatQuotePrice(null)).toBe("—")
  })

  it("maps error codes to user-facing copy", () => {
    expect(formatMarketsError(undefined)).toContain("Could not load")
    expect(formatMarketsError("no_electron")).toContain("desktop app")
    expect(formatMarketsError("http_429")).toContain("Rate limited")
    expect(formatMarketsError("http_503")).toContain("503")
    expect(formatMarketsError("chart_unavailable")).toContain("restart")
  })
})

describe("market bridge fetchers", () => {
  it("returns no_electron when window.notch is missing", async () => {
    const prev = window.notch
    // @ts-expect-error test stub
    delete window.notch
    await expect(fetchMarkets()).resolves.toMatchObject({
      quotes: [],
      error: "no_electron",
    })
    await expect(fetchMarketChart({ id: "x", symbol: "BTC", type: "crypto" }, "1w")).resolves
      .toMatchObject({
        points: [],
        error: "no_electron",
      })
    window.notch = prev
  })

  it("delegates to electron bridge when present", async () => {
    const snapshot = vi.fn().mockResolvedValue({ quotes: [{ id: "btc", symbol: "BTC" }] })
    const chart = vi.fn().mockResolvedValue({
      points: [{ time: "2026-01-01", value: 1 }],
      changePercent: 1,
      high: 2,
      low: 0,
    })
  window.notch = { markets: { snapshot, chart } } as typeof window.notch

    await expect(fetchMarkets([{ id: "btc", symbol: "BTC", type: "crypto" }])).resolves.toEqual({
      quotes: [{ id: "btc", symbol: "BTC" }],
    })
    expect(snapshot).toHaveBeenCalledOnce()

    await fetchMarketChart({ id: "btc", symbol: "BTC", type: "crypto" }, "1m")
    expect(chart).toHaveBeenCalledWith(
      { id: "btc", symbol: "BTC", type: "crypto" },
      "1m",
    )
  })

  it("surfaces chart_unavailable when snapshot exists but chart does not", async () => {
    window.notch = {
      markets: {
        snapshot: vi.fn(),
      },
    } as typeof window.notch
    await expect(
      fetchMarketChart({ id: "a", symbol: "AAPL", type: "stock" }, "1d"),
    ).resolves.toMatchObject({ error: "chart_unavailable" })
  })
})