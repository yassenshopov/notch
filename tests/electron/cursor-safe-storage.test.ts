import { createDecipheriv, createCipheriv, pbkdf2Sync, randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"
import {
  SAFE_STORAGE_PREFIX,
  decryptPayload,
  deriveCbcKey,
  isSafeStorageValue,
} from "../../electron/cursor-safe-storage.cjs"

describe("cursor-safe-storage", () => {
  it("detects encrypted prefix", () => {
    expect(isSafeStorageValue(`${SAFE_STORAGE_PREFIX}abc`)).toBe(true)
    expect(isSafeStorageValue("eyJhbGciOiJIUzI1NiJ9.x.y")).toBe(false)
  })

  it("decrypts Windows-style v10 AES-256-GCM payload", () => {
    const key = randomBytes(32)
    const nonce = randomBytes(12)
    const plaintext = "eyJ.sub.mock"
    const cipher = createCipheriv("aes-256-gcm", key, nonce)
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
    const tag = cipher.getAuthTag()
    const payload = Buffer.concat([nonce, encrypted, tag])
    const result = decryptPayload({ kind: "gcm", key }, payload)
    expect(result).toBe(plaintext)
  })

  it("decrypts macOS-style v10 AES-128-CBC payload", () => {
    const key = deriveCbcKey("test-password", 1003)
    const iv = Buffer.alloc(16, " ")
    const cipher = createCipheriv("aes-128-cbc", key, iv)
    const encrypted = Buffer.concat([
      cipher.update("plain-jwt-token", "utf8"),
      cipher.final(),
    ])
    const result = decryptPayload({ kind: "cbc", key }, encrypted)
    expect(result).toBe("plain-jwt-token")
  })
})