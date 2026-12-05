/** Clerk session pushed from the renderer (JWT for Supabase third-party auth). */

/** @type {{ userId: string | null, token: string | null }} */
let session = { userId: null, token: null }

function setSession(payload) {
  if (!payload || typeof payload !== "object") return false
  const userId = typeof payload.userId === "string" ? payload.userId.trim() : ""
  const token = typeof payload.token === "string" ? payload.token.trim() : ""
  if (!userId || !token) return false
  session = { userId, token }
  return true
}

function clearSession() {
  session = { userId: null, token: null }
}

function getSession() {
  return { ...session }
}

function isActive() {
  return Boolean(session.userId && session.token)
}

module.exports = {
  setSession,
  clearSession,
  getSession,
  isActive,
}