const crypto = require("crypto")
const fs = require("fs")
const path = require("path")
const { spawnSync } = require("child_process")
const { hiddenExecOptions } = require("./win-subprocess.cjs")

const SAFE_STORAGE_PREFIX = "cursor-safe-storage:v1:"
const APP_NAME = "Cursor"
const KEYCHAIN_SERVICE = `${APP_NAME} Safe Storage`
const KEYCHAIN_ACCOUNT = `${APP_NAME} Key`
const CBC_SALT = "saltysalt"
const CBC_IV = Buffer.alloc(16, " ")
const GCM_NONCE_LENGTH = 12
const GCM_TAG_LENGTH = 16
const DPAPI_PREFIX = "DPAPI"
const KEY_COMMAND_TIMEOUT_MS = 60_000

/** @type {Map<string, Buffer | null>} */
const keyCache = new Map()

function isSafeStorageValue(value) {
  return value.startsWith(SAFE_STORAGE_PREFIX)
}

/**
 * @param {string} value
 * @param {string} stateDbPath path to state.vscdb (Windows Local State is derived from it)
 * @returns {string | null}
 */
function decryptStoredAccessToken(value, stateDbPath) {
  if (!isSafeStorageValue(value)) return value

  const blob = Buffer.from(value.slice(SAFE_STORAGE_PREFIX.length), "base64")
  if (blob.length <= 3) return null

  const version = blob.subarray(0, 3).toString("latin1")
  const payload = blob.subarray(3)

  const cacheKey = `${process.platform}:${version}:${stateDbPath}`
  let keyMaterial = keyCache.get(cacheKey)
  if (keyMaterial === undefined) {
    try {
      keyMaterial = getKeyMaterial(version, stateDbPath)
    } catch {
      keyMaterial = null
    }
    keyCache.set(cacheKey, keyMaterial)
  }
  if (!keyMaterial) return null

  try {
    return decryptPayload(keyMaterial, payload)
  } catch {
    keyCache.delete(cacheKey)
    return null
  }
}

/** @returns {{ kind: "cbc" | "gcm", key: Buffer }} */
function getKeyMaterial(version, stateDbPath) {
  switch (process.platform) {
    case "darwin": {
      requireVersion(version, ["v10"])
      return { kind: "cbc", key: getMacKey() }
    }
    case "win32": {
      requireVersion(version, ["v10"])
      return { kind: "gcm", key: getWindowsKey(stateDbPath) }
    }
    default: {
      requireVersion(version, ["v10", "v11"])
      const password =
        version === "v10" ? "peanuts" : getLinuxKeyringPassword()
      return { kind: "cbc", key: deriveCbcKey(password, 1) }
    }
  }
}

function requireVersion(version, supported) {
  if (!supported.includes(version)) {
    throw new Error(`unsupported_encrypted_token_${version}`)
  }
}

function getMacKey() {
  const out = spawnSync(
    "security",
    [
      "find-generic-password",
      "-s",
      KEYCHAIN_SERVICE,
      "-a",
      KEYCHAIN_ACCOUNT,
      "-w",
    ],
    hiddenExecOptions({
      encoding: "utf8",
      timeout: KEY_COMMAND_TIMEOUT_MS,
    }),
  )
  const password = out.stdout?.trim()
  if (out.status !== 0 || !password) {
    throw new Error("keychain_unavailable")
  }
  return deriveCbcKey(password, 1003)
}

function getWindowsKey(stateDbPath) {
  const localStatePath = path.join(
    path.dirname(stateDbPath),
    "..",
    "..",
    "Local State",
  )
  let encryptedKeyB64
  try {
    const localState = JSON.parse(fs.readFileSync(localStatePath, "utf8"))
    encryptedKeyB64 = localState?.os_crypt?.encrypted_key
  } catch {
    throw new Error("local_state_unreadable")
  }
  if (typeof encryptedKeyB64 !== "string" || !encryptedKeyB64) {
    throw new Error("no_os_crypt_key")
  }

  const encryptedKey = Buffer.from(encryptedKeyB64, "base64")
  if (
    encryptedKey.subarray(0, DPAPI_PREFIX.length).toString("latin1") !== DPAPI_PREFIX
  ) {
    throw new Error("os_crypt_not_dpapi")
  }
  const dpapiBlobB64 = encryptedKey.subarray(DPAPI_PREFIX.length).toString("base64")
  const script =
    "$ErrorActionPreference='Stop';" +
    "Add-Type -AssemblyName System.Security;" +
    `$b=[Convert]::FromBase64String('${dpapiBlobB64}');` +
    "$k=[Security.Cryptography.ProtectedData]::Unprotect($b,$null,'CurrentUser');" +
    "[Console]::Out.Write([Convert]::ToBase64String($k))"

  const out = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    hiddenExecOptions({
      encoding: "utf8",
      timeout: KEY_COMMAND_TIMEOUT_MS,
    }),
  )
  if (out.status !== 0 || !out.stdout?.trim()) {
    throw new Error("dpapi_unprotect_failed")
  }
  const key = Buffer.from(out.stdout.trim(), "base64")
  if (key.length !== 32) {
    throw new Error("dpapi_key_wrong_length")
  }
  return key
}

function getLinuxKeyringPassword() {
  const errors = []
  for (const application of [APP_NAME, APP_NAME.toLowerCase()]) {
    const out = spawnSync(
      "secret-tool",
      ["lookup", "application", application],
      hiddenExecOptions({
        encoding: "utf8",
        timeout: KEY_COMMAND_TIMEOUT_MS,
      }),
    )
    const password = out.stdout?.trim()
    if (out.status === 0 && password) return password
    errors.push(application)
  }
  throw new Error(`keyring_unavailable:${errors.join(",")}`)
}

function deriveCbcKey(password, iterations) {
  return crypto.pbkdf2Sync(password, CBC_SALT, iterations, 16, "sha1")
}

/** @param {{ kind: "cbc" | "gcm", key: Buffer }} keyMaterial @param {Buffer} payload */
function decryptPayload(keyMaterial, payload) {
  if (keyMaterial.kind === "cbc") {
    const decipher = crypto.createDecipheriv(
      "aes-128-cbc",
      keyMaterial.key,
      CBC_IV,
    )
    return Buffer.concat([decipher.update(payload), decipher.final()]).toString(
      "utf8",
    )
  }

  if (payload.length < GCM_NONCE_LENGTH + GCM_TAG_LENGTH) {
    throw new Error("ciphertext_too_short")
  }
  const nonce = payload.subarray(0, GCM_NONCE_LENGTH)
  const tag = payload.subarray(payload.length - GCM_TAG_LENGTH)
  const ciphertext = payload.subarray(
    GCM_NONCE_LENGTH,
    payload.length - GCM_TAG_LENGTH,
  )
  const decipher = crypto.createDecipheriv("aes-256-gcm", keyMaterial.key, nonce)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
    "utf8",
  )
}

module.exports = {
  SAFE_STORAGE_PREFIX,
  isSafeStorageValue,
  decryptStoredAccessToken,
  decryptPayload,
  deriveCbcKey,
}