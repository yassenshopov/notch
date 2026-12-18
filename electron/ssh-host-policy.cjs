/**
 * SSH host aliases for home servers — reject arbitrary hosts from IPC/renderer.
 * @param {unknown} host
 */
function isValidSshHostAlias(host) {
  if (typeof host !== "string") return false
  const trimmed = host.trim()
  if (!trimmed || trimmed.length > 64) return false
  return /^[a-zA-Z0-9._-]+$/.test(trimmed)
}

/**
 * @param {unknown} host
 */
function normalizeSshHost(host) {
  if (!isValidSshHostAlias(host)) return null
  return String(host).trim()
}

module.exports = { isValidSshHostAlias, normalizeSshHost }