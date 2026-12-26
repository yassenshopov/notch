import type { MarketWatchItem } from "../config/settings"
import type { MarketQuote, MarketsSnapshot } from "./markets"

const COINGECKO = "https://api.coingecko.com/api/v3"
const YAHOO_CHART = "https://query1.finance.yahoo.com/v8/finance/chart"
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36"

function cryptoSymbolKey(symbol: string) {
  return String(symbol).replace(/-USD$/i, "").toUpperCase()
}

async function fetchJson(url: string) {
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
  })
  if (!res.ok) throw new Error(`http_${res.status}`)
  return res.json()
}

async function fetchCryptoQuotes(items: MarketWatchItem[]): Promise<MarketQuote[]> {
  const ids = items.map((i) => i.id).filter(Boolean)
  if (!ids.length) return []
  const params = new URLSearchParams({
    vs_currency: "usd",
    ids: ids.join(","),
    order: "market_cap_desc",
    per_page: String(Math.min(250, ids.length)),
    page: "1",
    sparkline: "false",
    price_change_percentage: "24h",
  })
  const rows = (await fetchJson(`${COINGECKO}/coins/markets?${params}`)) as Array<{
    id: string
    name?: string
    current_price?: number
    price_change_percentage_24h?: number
    image?: string
  }>
  const byId = new Map(rows.map((row) => [row.id, row]))
  return items.map((item) => {
    const row = byId.get(item.id)
    if (!row) {
      return {
        id: item.id,
        symbol: item.symbol,
        type: "crypto" as const,
        name: item.name || item.symbol,
        price: null,
        changePercent24h: null,
        imageUrl: null,
      }
    }
    return {
      id: item.id,
      symbol: item.symbol,
      type: "crypto" as const,
      name: row.name || item.name || item.symbol,
      price: row.current_price ?? null,
      changePercent24h: row.price_change_percentage_24h ?? null,
      imageUrl: row.image ?? null,
    }
  })
}

async function fetchStockQuote(item: MarketWatchItem): Promise<MarketQuote> {
  const symbol = encodeURIComponent(item.symbol)
  const data = (await fetchJson(`${YAHOO_CHART}/${symbol}?interval=1d&range=1d`)) as {
    chart?: { result?: Array<{ meta?: Record<string, number> }> }
  }
  const meta = data?.chart?.result?.[0]?.meta
  if (!meta) {
    return {
      id: item.id,
      symbol: item.symbol,
      type: "stock",
      name: item.name || item.symbol,
      price: null,
      changePercent24h: null,
      imageUrl: null,
    }
  }
  const price = meta.regularMarketPrice ?? null
  const prev = meta.chartPreviousClose ?? meta.previousClose ?? null
  let changePercent24h: number | null = null
  if (price != null && prev != null && prev !== 0) {
    changePercent24h = ((price - prev) / prev) * 100
  }
  return {
    id: item.id,
    symbol: item.symbol,
    type: "stock",
    name: item.name || item.symbol,
    price,
    changePercent24h,
    imageUrl: null,
  }
}

/** Direct market quotes when Electron is unavailable (Pocket Notch). */
export async function fetchMarketsInBrowser(watchlist: MarketWatchItem[]): Promise<MarketsSnapshot> {
  if (!watchlist.length) return { quotes: [], configured: true }

  const crypto = watchlist.filter((w) => w.type === "crypto")
  const stocks = watchlist.filter((w) => w.type === "stock")

  try {
    const [cryptoQuotes, stockSettled] = await Promise.all([
      crypto.length ? fetchCryptoQuotes(crypto) : Promise.resolve([]),
      Promise.allSettled(stocks.map((s) => fetchStockQuote(s))),
    ])
    const stockQuotes = stockSettled.map((result, index) => {
      if (result.status === "fulfilled") return result.value
      const item = stocks[index]
      return {
        id: item.id,
        symbol: item.symbol,
        type: "stock" as const,
        name: item.name || item.symbol,
        price: null,
        changePercent24h: null,
        imageUrl: null,
      }
    })
    const quotes = [...cryptoQuotes, ...stockQuotes]
    return { quotes, configured: true }
  } catch (err) {
    return {
      quotes: [],
      configured: true,
      error: err instanceof Error ? err.message : "markets_error",
    }
  }
}

export { cryptoSymbolKey }