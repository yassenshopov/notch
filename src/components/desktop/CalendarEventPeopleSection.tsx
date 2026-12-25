import { useState } from "react"
import { Plus, X } from "lucide-react"
import type { CalendarEvent } from "../../lib/calendar"
import { usePeopleOptional } from "../../context/PeopleContext"
import { CalendarGuestAvatar } from "./CalendarGuestAvatar"
import { PersonPageLink } from "../people/PersonPageLink"
import {
  CalendarLinkPeopleDialog,
  type LinkPeopleMode,
} from "./CalendarLinkPeopleDialog"

type Props = {
  event: CalendarEvent
}

export function CalendarEventPeopleSection({ event }: Props) {
  const peopleCtx = usePeopleOptional()
  const configured = peopleCtx?.configured ?? false
  const linkedPeopleForEvent = peopleCtx?.linkedPeopleForEvent ?? (() => [])
  const unlinkFromEvent = peopleCtx?.unlinkFromEvent
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<LinkPeopleMode>("link")
  const [busy, setBusy] = useState(false)

  const linked = linkedPeopleForEvent(event.id)

  const openDialog = (mode: LinkPeopleMode) => {
    setDialogMode(mode)
    setDialogOpen(true)
  }

  if (!configured) return null

  const unlink = async (personId: string) => {
    if (!unlinkFromEvent) return
    setBusy(true)
    await unlinkFromEvent(event.id, personId)
    setBusy(false)
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
          People in Notch
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => openDialog("create")}
            className="inline-flex items-center gap-1 rounded-full border border-black/10 px-2 py-0.5 text-[11px] font-medium dark:border-white/15"
          >
            <Plus className="size-3" />
            New
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => openDialog("link")}
            className="inline-flex items-center gap-1 rounded-full border border-black/10 px-2 py-0.5 text-[11px] font-medium dark:border-white/15"
          >
            Link
          </button>
        </div>
      </div>

      {linked.length > 0 ? (
        <ul className="space-y-1.5">
          {linked.map((person) => (
            <li
              key={person.id}
              className="flex items-center justify-between gap-2 text-[13px] text-black/75 dark:text-white/80"
            >
              <PersonPageLink
                personId={person.id}
                ariaLabel={`Open ${person.name}`}
                className="min-w-0 flex-1 gap-2 py-0.5"
              >
                <CalendarGuestAvatar
                  email={`notch-person:${person.id}`}
                  name={person.name}
                  imageUrl={person.imageUrl}
                  className="size-7 text-[10px]"
                />
                <span className="truncate font-medium">{person.name}</span>
              </PersonPageLink>
              <button
                type="button"
                disabled={busy}
                aria-label={`Unlink ${person.name}`}
                onClick={() => void unlink(person.id)}
                className="rounded-full p-1 text-black/40 hover:bg-black/5 dark:text-white/40 dark:hover:bg-white/10"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <CalendarLinkPeopleDialog
        event={event}
        open={dialogOpen}
        initialMode={dialogMode}
        onClose={() => setDialogOpen(false)}
      />
    </section>
  )
}