import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { Upload, X } from "lucide-react"
import type { CalendarEvent } from "../../lib/calendar"
import { extractNamesFromTitle } from "../../lib/calendar-event-people"
import { usePeopleOptional } from "../../context/PeopleContext"
import { CalendarGuestAvatar } from "./CalendarGuestAvatar"
import { notchUi } from "../../lib/island-motion"
import { cn } from "../../lib/utils"

export type LinkPeopleMode = "link" | "create"

type Props = {
  event: CalendarEvent
  open: boolean
  initialMode?: LinkPeopleMode
  onClose: () => void
}

function parseNicknames(raw: string) {
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function defaultNameFromEvent(summary: string, searchQuery: string) {
  const q = searchQuery.trim()
  if (q) return q
  const fromTitle = extractNamesFromTitle(summary)
  return fromTitle[0] ?? ""
}

export function CalendarLinkPeopleDialog({
  event,
  open,
  initialMode = "link",
  onClose,
}: Props) {
  const peopleCtx = usePeopleOptional()
  const people = peopleCtx?.people ?? []
  const createPerson = peopleCtx?.createPerson
  const uploadPersonPhoto = peopleCtx?.uploadPersonPhoto
  const linkedPeopleForEvent = peopleCtx?.linkedPeopleForEvent ?? (() => [])
  const linkToEvent = peopleCtx?.linkToEvent

  const [mode, setMode] = useState<LinkPeopleMode>(initialMode)
  const [query, setQuery] = useState("")
  const [busy, setBusy] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [newName, setNewName] = useState("")
  const [newNicknames, setNewNicknames] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const linked = linkedPeopleForEvent(event.id)

  useEffect(() => {
    if (!open) return
    setMode(initialMode)
    setQuery("")
    setCreateError(null)
    setPhotoFile(null)
    setNewName(initialMode === "create" ? defaultNameFromEvent(event.summary, "") : "")
    setNewNicknames("")
    setNewEmail("")
  }, [open, initialMode, event.summary])

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null)
      return
    }
    const url = URL.createObjectURL(photoFile)
    setPhotoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photoFile])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open, busy, onClose])

  const choices = useMemo(() => {
    const linkedIds = new Set(linked.map((p) => p.id))
    const q = query.trim().toLowerCase()
    return people.filter((p) => {
      if (linkedIds.has(p.id)) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.email?.toLowerCase().includes(q) ||
        (p.nicknames ?? []).some((n) => n.toLowerCase().includes(q))
      )
    })
  }, [linked, people, query])

  const finish = () => {
    onClose()
  }

  const link = async (personId: string) => {
    if (!linkToEvent) return
    setBusy(true)
    await linkToEvent(event, personId)
    setBusy(false)
    finish()
  }

  const createAndLink = async () => {
    if (!createPerson || !linkToEvent) return
    const name = newName.trim()
    if (!name) {
      setCreateError("Name is required")
      return
    }
    setBusy(true)
    setCreateError(null)
    const res = await createPerson({
      name,
      email: newEmail.trim() || null,
      nicknames: parseNicknames(newNicknames),
    })
    if (res.error || !res.person) {
      setBusy(false)
      setCreateError(res.error ?? "Could not create person")
      return
    }
    if (photoFile && uploadPersonPhoto) {
      const up = await uploadPersonPhoto(res.person.id, photoFile)
      if (up.error) {
        setBusy(false)
        setCreateError(up.error)
        return
      }
    }
    await linkToEvent(event, res.person.id)
    setBusy(false)
    finish()
  }

  if (!open) return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[235] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm dark:bg-black/55"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={notchUi}
          onClick={() => {
            if (!busy) onClose()
          }}
          role="presentation"
        >
          <motion.div
            className="flex max-h-[min(28rem,80vh)] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] dark:border-white/10 dark:bg-[#161616]"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={notchUi}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="link-people-title"
          >
            <div className="flex items-center justify-between gap-2 border-b border-black/8 px-4 py-3 dark:border-white/10">
              <h2
                id="link-people-title"
                className="text-[16px] font-semibold tracking-tight text-black/90 dark:text-white/95"
              >
                Link person
              </h2>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="Close"
                className="shrink-0 rounded-full p-1.5 text-black/45 hover:bg-black/5 disabled:opacity-40 dark:text-white/45 dark:hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <motion.div
              layout="position"
              transition={notchUi}
              className="notch-scroll min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
            >
              <p className="truncate text-[12px] text-black/45 dark:text-white/45">{event.summary}</p>

              <div className="flex gap-1 rounded-lg bg-black/[0.04] p-0.5 dark:bg-white/[0.06]">
                <button
                  type="button"
                  className={cn(
                    "flex-1 rounded-md py-1.5 text-[11px] font-semibold",
                    mode === "link"
                      ? "bg-white dark:bg-white/15"
                      : "text-black/50 dark:text-white/50",
                  )}
                  onClick={() => setMode("link")}
                >
                  Existing
                </button>
                <button
                  type="button"
                  className={cn(
                    "flex-1 rounded-md py-1.5 text-[11px] font-semibold",
                    mode === "create"
                      ? "bg-white dark:bg-white/15"
                      : "text-black/50 dark:text-white/50",
                  )}
                  onClick={() => {
                    setMode("create")
                    if (!newName.trim()) {
                      setNewName(defaultNameFromEvent(event.summary, query))
                    }
                  }}
                >
                  Create new
                </button>
              </div>

              {mode === "link" ? (
                <>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search people…"
                    autoFocus
                    className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-[13px] dark:border-white/12 dark:bg-black/20"
                  />
                  <ul className="max-h-52 space-y-0.5 overflow-y-auto">
                    {choices.length === 0 ? (
                      <li className="space-y-2 px-1 py-2">
                        <p className="text-[12px] text-black/45 dark:text-white/45">No matches.</p>
                        <button
                          type="button"
                          disabled={busy}
                          className="text-[12px] font-semibold text-[#1a73e8] dark:text-[#8ab4f8]"
                          onClick={() => {
                            setMode("create")
                            setNewName(defaultNameFromEvent(event.summary, query))
                          }}
                        >
                          Create “{defaultNameFromEvent(event.summary, query) || "new person"}”
                        </button>
                      </li>
                    ) : (
                      choices.map((person) => (
                        <li key={person.id}>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void link(person.id)}
                            className={cn(
                              "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px]",
                              "hover:bg-black/5 dark:hover:bg-white/10",
                            )}
                          >
                            <CalendarGuestAvatar
                              email={`notch-person:${person.id}`}
                              name={person.name}
                              imageUrl={person.imageUrl}
                              className="size-6 text-[9px]"
                            />
                            {person.name}
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <CalendarGuestAvatar
                      email="new@local"
                      name={newName || "?"}
                      imageUrl={photoPreview}
                      className="size-12 shrink-0 text-sm"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Name"
                        autoFocus
                        className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-[13px] dark:border-white/12 dark:bg-black/20"
                      />
                      <input
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        placeholder="Email (optional)"
                        className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-[13px] dark:border-white/12 dark:bg-black/20"
                      />
                      <input
                        value={newNicknames}
                        onChange={(e) => setNewNicknames(e.target.value)}
                        placeholder="Nicknames (optional, comma-separated)"
                        className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-[13px] dark:border-white/12 dark:bg-black/20"
                      />
                    </div>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => fileRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-full border border-black/10 px-3 py-1 text-[11px] font-medium dark:border-white/15"
                    >
                      <Upload className="size-3" />
                      {photoFile ? "Change photo" : "Add photo"}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !newName.trim()}
                      onClick={() => void createAndLink()}
                      className="rounded-full bg-[#1a73e8] px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                    >
                      Create &amp; link
                    </button>
                  </div>
                  {createError ? (
                    <p className="text-[12px] text-red-600 dark:text-red-400">{createError}</p>
                  ) : null}
                </div>
              )}
            </motion.div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}