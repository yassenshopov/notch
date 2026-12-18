import { describe, expect, it } from "vitest"
import { isValidSshHostAlias, normalizeSshHost } from "../../electron/ssh-host-policy.cjs"

describe("ssh-host-policy", () => {
  it("accepts ssh config aliases", () => {
    expect(isValidSshHostAlias("mint-ts")).toBe(true)
    expect(isValidSshHostAlias("pi-home")).toBe(true)
    expect(normalizeSshHost("  pi-ts  ")).toBe("pi-ts")
  })

  it("rejects injection-like hosts", () => {
    expect(isValidSshHostAlias("host;rm")).toBe(false)
    expect(isValidSshHostAlias("host evil")).toBe(false)
    expect(normalizeSshHost("host evil")).toBe(null)
  })
})