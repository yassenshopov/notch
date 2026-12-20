import { afterEach, describe, expect, it, vi } from "vitest"
import {
  clearMobileSupabaseAccessor,
  getMobileClerkUserId,
  getMobileSupabaseClient,
  registerMobileSupabaseAccessor,
  setMobileClerkUserId,
} from "../../src/lib/supabase/mobile-access"
import { readAppKvSnapshot } from "../../src/lib/supabase/kv"

describe("mobile supabase accessors", () => {
  afterEach(() => {
    clearMobileSupabaseAccessor()
  })

  it("registers client and clerk user id", () => {
    const client = { from: vi.fn() } as unknown as import("@supabase/supabase-js").SupabaseClient
    registerMobileSupabaseAccessor(() => client)
    setMobileClerkUserId("user_1")
    expect(getMobileSupabaseClient()).toBe(client)
    expect(getMobileClerkUserId()).toBe("user_1")
    clearMobileSupabaseAccessor()
    expect(getMobileSupabaseClient()).toBeNull()
  })
})

describe("readAppKvSnapshot", () => {
  it("reads primary row and falls back to legacy empty clerk id", async () => {
    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({
        data: { payload: { ok: true }, synced_at: "1710000000000" },
        error: null,
      })

    const client = {
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({ maybeSingle }),
            }),
          }),
        }),
      })),
    } as unknown as import("@supabase/supabase-js").SupabaseClient

    const row = await readAppKvSnapshot<{ ok: boolean }>(client, "user_x", "settings")
    expect(row?.payload.ok).toBe(true)
    expect(row?.syncedAt).toBe(1_710_000_000_000)
    expect(maybeSingle).toHaveBeenCalledTimes(2)
  })
})