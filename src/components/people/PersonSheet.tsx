import { useEffect, useRef, useState, type ReactNode } from "react"
import { Cake, Mail, Pencil, Trash2, Upload } from "lucide-react"
import { DotListPicker } from "../DotListPicker"
import type { NotchPerson } from "../../lib/notch-people"
import { CalendarGuestAvatar } from "../desktop/CalendarGuestAvatar"
import { cn } from "../../lib/utils"
import { usePeople } from "../../context/PeopleContext"
import { PersonCalendarSection } from "./PersonCalendarSection"
import type { CalendarEvent } from "../../lib/calendar"
import { birthdayCountdown } from "../../lib/person-calendar-insights"

const RELATIONSHIPS = ["", "Family", "Friend", "Coworker", "Client", "Neighbor", "Other"] as const

const RELATIONSHIP_DOT: Record<string, string> = {
  Family: "#8b5cf6",
  Friend: "#10b981",
  Coworker: "#0ea5e9",
  Client: "#f59e0b",
  Neighbor: "#14b8a6",
  Other: "#64748b",
}

function relationshipDotColor(value: string): string | null {
  const key = value.trim()
  if (!key) return null
  return RELATIONSHIP_DOT[key] ?? RELATIONSHIP_DOT.Other
}

const RELATIONSHIP_OPTIONS = RELATIONSHIPS.map((r) => ({
  value: r,
  label: r || "— none —",
  dotColor: relationshipDotColor(r),
}))

function parseNicknames(raw: string) {
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function formatBirthdayDisplay(iso: string | null) {
  if (!iso?.trim()) return null
  const parts = iso.trim().slice(0, 10).split("-")
  if (parts.length < 3) return iso
  const y = Number(parts[0])
  const m = Number(parts[1])
  const d = Number(parts[2])
  if (!m || !d) return iso
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })
}

type ProfileDraft = {
  name: string
  email: string
  nicknames: string
  company: string
  role: string
  relationship: string
  birthday: string
  notes: string
}

function draftFromPerson(person: NotchPerson): ProfileDraft {
  return {
    name: person.name,
    email: person.email ?? "",
    nicknames: (person.nicknames ?? []).join(", "),
    company: person.company ?? "",
    role: person.role ?? "",
    relationship: person.relationship ?? "",
    birthday: person.birthday ?? "",
    notes: person.notes ?? "",
  }
}

function toUpsert(draft: ProfileDraft) {
  return {
    name: draft.name.trim(),
    email: draft.email.trim() || null,
    nicknames: parseNicknames(draft.nicknames),
    company: draft.company.trim() || null,
    role: draft.role.trim() || null,
    relationship: draft.relationship.trim() || null,
    birthday: draft.birthday.trim() || null,
    notes: draft.notes.trim() || null,
  }
}

function SheetRow({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn("grid gap-0.5 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-x-4", className)}>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-black/35 dark:text-white/35">
        {label}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function EditableText({
  value,
  emptyLabel,
  onCommit,
  disabled,
  className,
  inputClassName,
  multiline,
  type = "text",
  formatDisplay,
}: {
  value: string
  emptyLabel: string
  onCommit: (next: string) => void | Promise<void>
  disabled?: boolean
  className?: string
  inputClassName?: string
  multiline?: boolean
  type?: "text" | "email" | "date"
  formatDisplay?: (value: string) => string | null
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!editing) setDraft(value)
  }, [value, editing])

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  const finish = async () => {
    setEditing(false)
    if (draft !== value) await onCommit(draft)
  }

  if (editing) {
    const common =
      "w-full rounded-md border border-black/15 bg-white px-2 py-1 text-[13px] outline-none ring-2 ring-[#1a73e8]/25 dark:border-white/20 dark:bg-black/40"
    if (multiline) {
      return (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={draft}
          rows={4}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void finish()}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setDraft(value)
              setEditing(false)
            }
          }}
          className={cn(common, "resize-y leading-relaxed", inputClassName)}
        />
      )
    }
    return (
      <input
        ref={inputRef as React.RefObject<HTMLInputElement>}
        type={type}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void finish()}
        onKeyDown={(e) => {
          if (e.key === "Enter") void finish()
          if (e.key === "Escape") {
            setDraft(value)
            setEditing(false)
          }
        }}
        className={cn(common, inputClassName)}
      />
    )
  }

  const display = (formatDisplay?.(value) ?? value).trim()
  return (
    <button
      type="button"
      disabled={disabled}
      onDoubleClick={() => !disabled && setEditing(true)}
      title="Double-click to edit"
      className={cn(
        "group w-full rounded-md px-1 py-0.5 text-left text-[13px] leading-snug transition-colors",
        "hover:bg-black/4 dark:hover:bg-white/6",
        "disabled:cursor-default disabled:hover:bg-transparent",
        !display && "text-black/35 italic dark:text-white/35",
        className,
      )}
    >
      <span className="inline-flex items-start gap-1.5">
        <span className="min-w-0 flex-1">{display || emptyLabel}</span>
        {!disabled ? (
          <Pencil className="mt-0.5 size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-40" />
        ) : null}
      </span>
    </button>
  )
}

function RelationshipPicker({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled?: boolean
  onChange: (next: string) => void | Promise<void>
}) {
  return (
    <DotListPicker
      options={RELATIONSHIP_OPTIONS}
      value={value}
      onChange={(next) => void onChange(next)}
      placeholder="Set relationship"
      ariaLabel="Relationship"
      variant="field"
      disabled={disabled}
    />
  )
}

export function NewPersonForm({
  onSaved,
}: {
  onSaved: (person: NotchPerson | null) => void
}) {
  const { createPerson } = usePeople()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const save = async () => {
    const trimmed = name.trim()
    if (!trimmed) return
    setBusy(true)
    setMessage(null)
    const res = await createPerson({
      name: trimmed,
      email: email.trim() || null,
      nicknames: [],
      company: null,
      role: null,
      relationship: null,
      birthday: null,
      notes: null,
    })
    setBusy(false)
    if (res.error) setMessage(res.error)
    else onSaved(res.person ?? null)
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-2xl border border-black/8 bg-gradient-to-b from-white/80 to-black/[0.02] p-5 dark:border-white/10 dark:from-white/5 dark:to-transparent">
        <h2 className="text-lg font-semibold tracking-tight">New person</h2>
        <p className="mt-1 text-[13px] text-black/50 dark:text-white/50">
          Add a name to open their sheet — you can fill in the rest after.
        </p>
        <label className="mt-4 block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            Name
          </span>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save()
            }}
            className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
          />
        </label>
        <label className="mt-3 block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
            Email <span className="font-normal normal-case text-black/35">(optional)</span>
          </span>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Matches calendar guests"
            className="mt-1 w-full rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/12 dark:bg-white/5"
          />
        </label>
        {message ? (
          <p className="mt-3 text-[12px] text-red-600 dark:text-red-400">{message}</p>
        ) : null}
        <button
          type="button"
          disabled={busy || !name.trim()}
          onClick={() => void save()}
          className="mt-4 rounded-full bg-[#1a73e8] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          Add person
        </button>
      </div>
    </div>
  )
}

function NicknamesRow({
  value,
  disabled,
  onCommit,
}: {
  value: string
  disabled?: boolean
  onCommit: (next: string) => void | Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const inputRef = useRef<HTMLInputElement>(null)
  const nickList = parseNicknames(value)

  useEffect(() => {
    if (!editing) setDraft(value)
  }, [value, editing])

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  const finish = async () => {
    setEditing(false)
    if (draft !== value) await onCommit(draft)
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        disabled={disabled}
        placeholder="Alex, Sasha"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void finish()}
        onKeyDown={(e) => {
          if (e.key === "Enter") void finish()
          if (e.key === "Escape") {
            setDraft(value)
            setEditing(false)
          }
        }}
        className="w-full rounded-md border border-black/15 bg-white px-2 py-1 text-[13px] outline-none ring-2 ring-[#1a73e8]/25 dark:border-white/20 dark:bg-black/40"
      />
    )
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onDoubleClick={() => !disabled && setEditing(true)}
      title="Double-click to edit"
      className={cn(
        "group w-full rounded-md px-1 py-0.5 text-left transition-colors hover:bg-black/4 dark:hover:bg-white/6",
        disabled && "cursor-default hover:bg-transparent",
      )}
    >
      {nickList.length > 0 ? (
        <span className="flex flex-wrap items-center gap-1.5">
          {nickList.map((n) => (
            <span
              key={n}
              className="rounded-md bg-black/6 px-2 py-0.5 text-[12px] font-medium dark:bg-white/10"
            >
              {n}
            </span>
          ))}
          <Pencil className="size-3 opacity-0 transition-opacity group-hover:opacity-40" />
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-[13px] italic text-black/35 dark:text-white/35">
          Nicknames — comma separated
          <Pencil className="size-3 opacity-0 transition-opacity group-hover:opacity-40" />
        </span>
      )}
    </button>
  )
}

export function PersonCharacterSheet({
  person,
  calendarEvents,
  onDeleted,
  onSelectPerson,
}: {
  person: NotchPerson
  calendarEvents: readonly CalendarEvent[]
  onDeleted?: () => void
  onSelectPerson: (id: string) => void
}) {
  const { updatePerson, deletePerson, uploadPersonPhoto } = usePeople()
  const fileRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(() => draftFromPerson(person))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    setDraft(draftFromPerson(person))
  }, [person.id, person.updatedAt])

  const persist = async (nextDraft: ProfileDraft) => {
    if (!nextDraft.name.trim()) {
      setMessage("Name is required")
      return
    }
    setDraft(nextDraft)
    setBusy(true)
    setMessage(null)
    const res = await updatePerson(person.id, toUpsert(nextDraft))
    setBusy(false)
    if (res.error) setMessage(res.error)
  }

  const patch = async (partial: Partial<ProfileDraft>) => {
    await persist({ ...draft, ...partial })
  }

  const onPickPhoto = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setMessage(null)
    const res = await uploadPersonPhoto(person.id, file)
    setBusy(false)
    if (res.error) setMessage(res.error)
  }

  const remove = async () => {
    if (!confirm(`Delete ${person.name}? Linked calendar events will lose the link.`)) return
    setBusy(true)
    const res = await deletePerson(person.id)
    setBusy(false)
    if (res.error) setMessage(res.error)
    else onDeleted?.()
  }

  const headline = [draft.role.trim(), draft.company.trim()].filter(Boolean).join(" · ")
  const birthdayMeta = birthdayCountdown(draft.birthday || null)

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl border border-black/8 bg-gradient-to-br from-white/90 via-white/70 to-black/[0.03] px-4 py-5 dark:border-white/10 dark:from-white/8 dark:via-white/4 dark:to-transparent">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex flex-col items-center gap-2 sm:pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              title="Change photo"
              className="group relative size-24 shrink-0 overflow-hidden rounded-full p-0 ring-offset-2 transition hover:ring-2 hover:ring-[#1a73e8]/40 disabled:opacity-70"
            >
              <CalendarGuestAvatar
                email={`notch-person:${person.id}`}
                name={draft.name || "?"}
                imageUrl={person.imageUrl}
                className="size-full text-2xl"
              />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Upload className="size-4" aria-hidden />
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void onPickPhoto(e.target.files?.[0])}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <EditableText
              value={draft.name}
              emptyLabel="Name"
              disabled={busy}
              onCommit={(name) => patch({ name })}
              className="text-xl font-semibold tracking-tight text-black dark:text-white"
              inputClassName="text-xl font-semibold"
            />
            {headline ? (
              <p className="px-1 text-[13px] text-black/55 dark:text-white/55">{headline}</p>
            ) : (
              <p className="px-1 text-[12px] italic text-black/35 dark:text-white/35">
                Role and company — edit below
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <RelationshipPicker
                value={draft.relationship}
                disabled={busy}
                onChange={(relationship) => patch({ relationship })}
              />
              {busy ? (
                <span className="text-[10px] text-black/40 dark:text-white/40">Saving…</span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-black/8 bg-black/[0.02] px-4 py-4 dark:border-white/10 dark:bg-white/[0.03]">
        <SheetRow label="Email">
          {draft.email.trim() ? (
            <div className="flex min-w-0 items-center gap-2">
              <Mail className="size-3.5 shrink-0 text-black/30 dark:text-white/30" />
              <EditableText
                value={draft.email}
                emptyLabel="Add email"
                disabled={busy}
                onCommit={(email) => patch({ email })}
                type="email"
                className="text-[13px]"
              />
            </div>
          ) : (
            <EditableText
              value={draft.email}
              emptyLabel="Add email — matches calendar guests"
              disabled={busy}
              onCommit={(email) => patch({ email })}
              type="email"
            />
          )}
        </SheetRow>

        <SheetRow label="Also known">
          <NicknamesRow
            value={draft.nicknames}
            disabled={busy}
            onCommit={(nicknames) => patch({ nicknames })}
          />
        </SheetRow>

        <div className="my-1 border-t border-black/6 dark:border-white/8" />

        <SheetRow label="Company">
          <EditableText
            value={draft.company}
            emptyLabel="—"
            disabled={busy}
            onCommit={(company) => patch({ company })}
          />
        </SheetRow>
        <SheetRow label="Role">
          <EditableText
            value={draft.role}
            emptyLabel="—"
            disabled={busy}
            onCommit={(role) => patch({ role })}
          />
        </SheetRow>
        <SheetRow label="Birthday">
          <div className="flex min-w-0 items-center gap-2">
            <Cake className="size-3.5 shrink-0 text-black/30 dark:text-white/30" />
            <EditableText
              value={draft.birthday}
              emptyLabel="Set birthday"
              disabled={busy}
              type="date"
              formatDisplay={(v) => formatBirthdayDisplay(v) ?? ""}
              onCommit={(birthday) => patch({ birthday })}
              className="w-auto shrink-0"
            />
            {birthdayMeta.label ? (
              <span className="shrink-0 rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-medium text-black/50 dark:bg-white/10 dark:text-white/50">
                {birthdayMeta.label}
              </span>
            ) : null}
          </div>
        </SheetRow>
      </div>

      <div className="rounded-2xl border border-black/8 bg-black/[0.02] px-4 py-4 dark:border-white/10 dark:bg-white/[0.03]">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-black/35 dark:text-white/35">
          Notes
        </p>
        <EditableText
          value={draft.notes}
          emptyLabel="How you met, gift ideas, conversation topics…"
          disabled={busy}
          multiline
          onCommit={(notes) => patch({ notes })}
          className="whitespace-pre-wrap text-[13px] leading-relaxed text-black/75 dark:text-white/75"
        />
      </div>

      {message ? (
        <p className="text-[12px] text-red-600 dark:text-red-400">{message}</p>
      ) : null}

      <PersonCalendarSection
        person={person}
        events={calendarEvents}
        onSelectPerson={onSelectPerson}
      />

      <div className="flex justify-end border-t border-black/6 pt-4 dark:border-white/8">
        <button
          type="button"
          disabled={busy}
          onClick={() => void remove()}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-red-600/80 transition hover:bg-red-500/10 dark:text-red-400/90"
        >
          <Trash2 className="size-3.5" />
          Delete person
        </button>
      </div>
    </div>
  )
}