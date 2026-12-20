import { describe, expect, it } from "vitest"
import {
  cryptoSymbolKey,
  marketAccentColor,
  marketLogoUrl,
  marketYahooChartSymbol,
} from "../../src/lib/market-assets"

describe("market assets", () => {
  it("normalizes crypto symbols", () => {
    expect(cryptoSymbolKey("btc-usd")).toBe("BTC")
    expect(marketYahooChartSymbol({ symbol: "ETH", type: "crypto" })).toBe("ETH-USD")
    expect(marketYahooChartSymbol({ symbol: "AAPL", type: "stock" })).toBe("AAPL")
  })

  it("picks accent colors by asset type", () => {
    expect(marketAccentColor({ symbol: "BTC", type: "crypto" })).toBe("#E8B923")
    expect(marketAccentColor({ symbol: "AAPL", type: "stock" })).toBe("#22C55E")
  })

  it("builds logo URLs with fallbacks", () => {
    expect(marketLogoUrl({ symbol: "AAPL", type: "stock" })).toContain("AAPL")
    expect(
      marketLogoUrl({ symbol: "BTC", type: "crypto", imageUrl: "https://cdn/x.png" }),
    ).toBe("https://cdn/x.png")
  })
})