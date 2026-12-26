const crypto = require("crypto")
const fs = require("fs")
const path = require("path")
const { app, dialog } = require("electron")
const { readTokenFile, writeTokenFile } = require("./secure-token-file.cjs")

const BUNDLE_VERSION = 1
const MAGIC = "notch-backup-v1"

const TOKEN_FILES = [
  { key: "spotify", file: "spotify-tokens.json" },
  { key: "strava", file: "strava-tokens.json" },
  { key: "googleCalendar", file: "google-calendar-tokens.json" },
]

function userDataPath() {
  return app.getPath("userData")
}

function settingsPath() {
  return path.join(userDataPath(), "settings.json")
}

function readSettingsJson() {
  try {
    return JSON.parse(fs.readFileSync(settingsPath(), "utf8"))
  } catch {
    return null
  }
}

function readPlainBundle() {
  const settings = readSettingsJson()
  const tokens = {}
  for (const entry of TOKEN_FILES) {
    const full = path.join(userDataPath(), entry.file)
    const data = readTokenFile(full)
    if (data) tokens[entry.key] = data
  }
  return {
    version: BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    settings,
    tokens,
    notes: [
      "OAuth tokens from this machine are included when present.",
      "GITHUB_TOKEN and .env client secrets are not exported — copy .env separately.",
      "Clerk session is not included — sign in again after restore.",
    ],
  }
}

function deriveKey(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, 32)
}

function encryptJson(payload, passphrase) {
  const salt = crypto.randomBytes(16)
  const key = deriveKey(passphrase, salt)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv)
  const plain = Buffer.from(JSON.stringify(payload), "utf8")
  const enc = Buffer.concat([cipher.update(plain), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    magic: MAGIC,
    v: BUNDLE_VERSION,
    algo: "aes-256-gcm-scrypt",
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: enc.toString("base64"),
  }
}

function decryptJson(envelope, passphrase) {
  if (!envelope || envelope.magic !== MAGIC) {
    throw new Error("invalid_backup_format")
  }
  const salt = Buffer.from(envelope.salt, "base64")
  const iv = Buffer.from(envelope.iv, "base64")
  const tag = Buffer.from(envelope.tag, "base64")
  const ciphertext = Buffer.from(envelope.ciphertext, "base64")
  const key = deriveKey(passphrase, salt)
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv)
  decipher.setAuthTag(tag)
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()])
  return JSON.parse(plain.toString("utf8"))
}

async function exportBackup({ parentWindow, passphrase }) {
  const bundle = readPlainBundle()
  const out =
    typeof passphrase === "string" && passphrase.length >= 8
      ? encryptJson(bundle, passphrase)
      : bundle

  const stamp = new Date().toISOString().slice(0, 10)
  const result = await dialog.showSaveDialog(parentWindow ?? null, {
    title: "Export Notch backup",
    defaultPath: `notch-backup-${stamp}.json`,
    filters: [{ name: "JSON", extensions: ["json"] }],
  })
  if (result.canceled || !result.filePath) {
    return { ok: false, cancelled: true }
  }
  fs.writeFileSync(result.filePath, JSON.stringify(out, null, 2), "utf8")
  return { ok: true, path: result.filePath, encrypted: Boolean(passphrase) }
}

async function importBackup({ parentWindow, passphrase, settingsStore }) {
  const result = await dialog.showOpenDialog(parentWindow ?? null, {
    title: "Import Notch backup",
    filters: [{ name: "JSON", extensions: ["json"] }],
    properties: ["openFile"],
  })
  if (result.canceled || !result.filePaths?.[0]) {
    return { ok: false, cancelled: true }
  }
  const raw = JSON.parse(fs.readFileSync(result.filePaths[0], "utf8"))
  let bundle = raw
  if (raw?.magic === MAGIC) {
    if (!passphrase || passphrase.length < 8) {
      return { ok: false, error: "passphrase_required" }
    }
    bundle = decryptJson(raw, passphrase)
  }
  if (!bundle || bundle.version !== BUNDLE_VERSION) {
    return { ok: false, error: "unsupported_version" }
  }

  if (bundle.settings && typeof bundle.settings === "object") {
    fs.writeFileSync(settingsPath(), JSON.stringify(bundle.settings, null, 2), "utf8")
    if (settingsStore?.replaceSettings) {
      settingsStore.replaceSettings(bundle.settings)
    }
  }

  const tokens = bundle.tokens && typeof bundle.tokens === "object" ? bundle.tokens : {}
  for (const entry of TOKEN_FILES) {
    const data = tokens[entry.key]
    if (!data) continue
    writeTokenFile(path.join(userDataPath(), entry.file), data)
  }

  return { ok: true, restoredSettings: Boolean(bundle.settings), tokenKeys: Object.keys(tokens) }
}

module.exports = { exportBackup, importBackup, readPlainBundle }