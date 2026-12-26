import { describe, expect, it } from "vitest"
import { cryptoSymbolKey } from "../../src/lib/markets-client"

describe("markets-client", () => {
  it("normalizes crypto symbols", () => {
    expect(cryptoSymbolKey("btc-usd")).toBe("BTC")
    expect(cryptoSymbolKey("ETH")).toBe("ETH")
  })
})