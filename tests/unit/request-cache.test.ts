import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cached, invalidateCache } from "../../src/lib/request-cache"

describe("cached()", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    invalidateCache("k")
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("returns fresh data within ttl without refetching", async () => {
    const fetcher = vi.fn().mockResolvedValue("v1")
    await expect(cached("k", { ttlMs: 10_000, staleMs: 20_000 }, fetcher)).resolves.toBe("v1")
    fetcher.mockResolvedValue("v2")
    await expect(cached("k", { ttlMs: 10_000, staleMs: 20_000 }, fetcher)).resolves.toBe("v1")
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it("serves stale value while revalidating in the background", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce("old")
      .mockImplementation(
        () =>
          new Promise<string>((resolve) => {
            setTimeout(() => resolve("new"), 500)
          }),
      )

    await cached("k", { ttlMs: 1_000, staleMs: 5_000 }, fetcher)
    vi.advanceTimersByTime(2_000)

    await expect(cached("k", { ttlMs: 1_000, staleMs: 5_000 }, fetcher)).resolves.toBe("old")
    expect(fetcher).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(500)
    await expect(cached("k", { ttlMs: 1_000, staleMs: 5_000 }, fetcher)).resolves.toBe("new")
  })

  it("dedupes concurrent fetches for the same key", async () => {
    let resolve!: (v: string) => void
    const fetcher = vi.fn(
      () =>
        new Promise<string>((r) => {
          resolve = r
        }),
    )

    const p1 = cached("k", { ttlMs: 0, staleMs: 0 }, fetcher)
    const p2 = cached("k", { ttlMs: 0, staleMs: 0 }, fetcher)
    resolve("ok")
    await expect(Promise.all([p1, p2])).resolves.toEqual(["ok", "ok"])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it("returns last good value when fetch throws after ttl", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce("good")
      .mockRejectedValueOnce(new Error("network"))

    await cached("k", { ttlMs: 1, staleMs: 1 }, fetcher)
    vi.advanceTimersByTime(10)
    await expect(cached("k", { ttlMs: 1, staleMs: 1 }, fetcher)).resolves.toBe("good")
  })
})