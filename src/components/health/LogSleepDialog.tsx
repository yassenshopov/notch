import { useCallback, useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { X } from "lucide-react"
import { notchUi } from "../../lib/island-motion"
import { cn } from "../../lib/utils"
import type { SleepSession, UpsertSleepSessionInput } from "../../lib/notch-sleep"
import {
  isSleepStageSumValid,
  sleepStagePercentTotal,
  validateSleepSessionInput,
} from "../../lib/notch-sleep"
import { sleepStageBreakdown } from "../../lib/sleep-analytics"
import {
  cloneSleepLogDraft,
  defaultSleepLogDraft,
  draftToSleepInput,
  formatDraftDuration,
  sleepInputToDraft,
  sleepLogDraftForWakeDay,
  sleepLogDraftsEqual,
  type SleepLogDraft,
} from "../../lib/sleep-log-draft"
import { getSettings, updateSettings } from "../../config/settings-store"
import { isElectronNotch } from "../../lib/platform/runtime"
import { SleepStageBar } from "./SleepStageBar"
import { SleepDatePicker, SleepTimePicker } from "./SleepDateTimePickers"

export type LogSleepSaveOptions = {
  syncGoogleCalendar: boolean
}

type Props = {
  open: boolean
  onClose: () => void
  onSave: (
    input: UpsertSleepSessionInput,
    options: LogSleepSaveOptions,
  ) => Promise<{ error?: string | null; gcalError?: string | null }>
  presetWakeDate?: string | null
  editSession?: SleepSession | null
}

const fieldClass =
  "mt-1 w-full rounded-xl border border-black/10 bg-white/90 px-3 py-2.5 text-[13px] tabular-nums text-black/90 dark:border-white/15 dark:bg-black/40 dark:text-white/92 dark:scheme-dark"

function TimeFields({
  legend,
  dateKey,
  timeKey,
  draft,
  onChange,
}: {
  legend: string
  dateKey: "asleepDate" | "wakeDate"
  timeKey: "asleepTime" | "wakeTime"
  draft: SleepLogDraft
  onChange: (patch: Partial<SleepLogDraft>) => void
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-[12px] font-semibold text-black/80 dark:text-white/85">{legend}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block text-[11px]">
          <span className="text-black/45 dark:text-white/45">Date</span>
          <SleepDatePicker
            value={draft[dateKey]}
            onChange={(dateKeyVal) => onChange({ [dateKey]: dateKeyVal })}
          />
        </label>
        <label className="block text-[11px]">
          <span className="text-black/45 dark:text-white/45">Time</span>
          <SleepTimePicker
            value={draft[timeKey]}
            onChange={(timeVal) => onChange({ [timeKey]: timeVal })}
          />
        </label>
      </div>
    </fieldset>
  )
}

export function LogSleepDialog({
  open,
  onClose,
  onSave,
  presetWakeDate,
  editSession,
}: Props) {
  const isEdit = editSession != null
  const [draft, setDraft] = useState<SleepLogDraft>(() => defaultSleepLogDraft())
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [syncGoogleCalendar, setSyncGoogleCalendar] = useState(true)
  const [baselineDraft, setBaselineDraft] = useState<SleepLogDraft | null>(null)
  const [baselineSyncGcal, setBaselineSyncGcal] = useState(true)
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false)
  const gcalAvailable = isElectronNotch()

  useEffect(() => {
    if (!open) return
    const prefs = getSettings()
    const syncDefault = prefs.health.syncSleepToGoogleCalendar ?? true
    let nextDraft: SleepLogDraft
    if (editSession) {
      nextDraft = sleepInputToDraft({
        sleepStart: editSession.sleepStart,
        sleepEnd: editSession.sleepEnd,
        deepPct: editSession.deepPct,
        lightPct: editSession.lightPct,
        remPct: editSession.remPct,
      })
    } else {
      nextDraft = presetWakeDate ? sleepLogDraftForWakeDay(presetWakeDate) : defaultSleepLogDraft()
    }
    setDraft(nextDraft)
    setBaselineDraft(cloneSleepLogDraft(nextDraft))
    setBaselineSyncGcal(syncDefault)
    setFormError(null)
    setSaving(false)
    setDiscardConfirmOpen(false)
    setSyncGoogleCalendar(syncDefault)
  }, [open, presetWakeDate, editSession])

  const isDirty = useMemo(() => {
    if (!baselineDraft) return false
    if (!sleepLogDraftsEqual(draft, baselineDraft)) return true
    return syncGoogleCalendar !== baselineSyncGcal
  }, [baselineDraft, baselineSyncGcal, draft, syncGoogleCalendar])

  const confirmDiscard = () => {
    if (syncGoogleCalendar !== baselineSyncGcal) {
      void updateSettings({
        health: { ...getSettings().health, syncSleepToGoogleCalendar: baselineSyncGcal },
      })
    }
    setDiscardConfirmOpen(false)
    onClose()
  }

  const requestClose = useCallback(() => {
    if (saving) return
    if (!isDirty) {
      onClose()
      return
    }
    setDiscardConfirmOpen(true)
  }, [isDirty, onClose, saving])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        if (discardConfirmOpen) {
          setDiscardConfirmOpen(false)
          return
        }
        requestClose()
      }
    }
    globalThis.addEventListener("keydown", onKey, true)
    return () => globalThis.removeEventListener("keydown", onKey, true)
  }, [open, discardConfirmOpen, requestClose])

  const input = useMemo(() => draftToSleepInput(draft), [draft])
  const stageTotalOk = isSleepStageSumValid(sleepStagePercentTotal(input))
  const durationLabel = useMemo(() => formatDraftDuration(draft), [draft])

  const patchDraft = (patch: Partial<SleepLogDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
  }

  const submit = async () => {
    const validation = validateSleepSessionInput(input)
    if (validation) {
      setFormError(validation)
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const res = await onSave(input, { syncGoogleCalendar })
      if (res.error) {
        setFormError(res.error)
        return
      }
      if (res.gcalError) {
        setFormError(res.gcalError)
        return
      }
      void updateSettings({
        health: {
          ...getSettings().health,
          syncSleepToGoogleCalendar: syncGoogleCalendar,
        },
      })
      onClose()
    } catch {
      setFormError("Could not save sleep. Try again.")
    } finally {
      setSaving(false)
    }
  }

  if (typeof document === "undefined") return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm dark:bg-black/50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={notchUi}
          onClick={requestClose}
          role="presentation"
        >
          <motion.div
            className="relative flex max-h-[min(90vh,36rem)] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] dark:border-white/10 dark:bg-[#161616]"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={notchUi}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="log-sleep-title"
          >
            <div className="border-b border-black/8 px-4 py-3.5 dark:border-white/10">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2
                    id="log-sleep-title"
                    className="text-[15px] font-semibold tracking-tight text-black/90 dark:text-white/92"
                  >
                    {isEdit ? "Edit sleep" : "Log sleep"}
                  </h2>
                  <p className="mt-0.5 text-[11px] leading-snug text-black/45 dark:text-white/45">
                    Fell asleep and woke up — any minute, no rounding.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={requestClose}
                  className="shrink-0 rounded-full p-1.5 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="notch-scroll min-h-0 flex-1 overflow-y-auto p-4">
              <TimeFields
                legend="Fell asleep"
                dateKey="asleepDate"
                timeKey="asleepTime"
                draft={draft}
                onChange={patchDraft}
              />

              <div className="mt-5">
                <TimeFields
                  legend="Awake at"
                  dateKey="wakeDate"
                  timeKey="wakeTime"
                  draft={draft}
                  onChange={patchDraft}
                />
              </div>

              <p className="mt-4 text-center text-[13px] font-semibold tabular-nums text-black/70 dark:text-white/75">
                {durationLabel} in bed
              </p>

              <fieldset className="mt-5 space-y-2">
                <legend className="text-[12px] font-semibold text-black/80 dark:text-white/85">
                  Stage mix
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["deepPct", "Deep"],
                      ["lightPct", "Light"],
                      ["remPct", "REM"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="text-[11px]">
                      <span className="text-black/45 dark:text-white/45">{label} %</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        className={fieldClass}
                        value={draft[key]}
                        onChange={(e) =>
                          patchDraft({ [key]: Number(e.target.value) || 0 })
                        }
                      />
                    </label>
                  ))}
                </div>
                <SleepStageBar stages={sleepStageBreakdown(input)} showLegend />
              </fieldset>

              <div
                className={`mt-5 flex items-center justify-between gap-3 ${
                  !gcalAvailable ? "opacity-50" : ""
                }`}
              >
                <span className="text-[12px] font-semibold text-black/85 dark:text-white/90">
                  {isEdit ? "Sync to Google Calendar" : "Add to Google Calendar"}
                </span>
                <CalendarSyncSwitch
                  checked={syncGoogleCalendar}
                  disabled={!gcalAvailable || saving}
                  aria-label={
                    isEdit ? "Sync sleep to Google Calendar" : "Add sleep to Google Calendar"
                  }
                  onCheckedChange={(on) => {
                    setSyncGoogleCalendar(on)
                    void updateSettings({
                      health: { ...getSettings().health, syncSleepToGoogleCalendar: on },
                    })
                  }}
                />
              </div>

              {formError ? (
                <p className="mt-3 text-[11px] text-red-600 dark:text-red-400">{formError}</p>
              ) : null}
            </div>

            {discardConfirmOpen ? (
              <div
                className="absolute inset-0 z-20 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[2px]"
                role="presentation"
                onClick={() => setDiscardConfirmOpen(false)}
              >
                <div
                  role="alertdialog"
                  aria-labelledby="discard-sleep-title"
                  aria-describedby="discard-sleep-desc"
                  className="w-full max-w-[17rem] rounded-2xl border border-black/10 bg-[#f7f7f5] p-4 shadow-lg dark:border-white/12 dark:bg-[#1c1c1c]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p
                    id="discard-sleep-title"
                    className="text-[14px] font-semibold tracking-tight text-black/90 dark:text-white/92"
                  >
                    Discard changes?
                  </p>
                  <p
                    id="discard-sleep-desc"
                    className="mt-1.5 text-[12px] leading-snug text-black/50 dark:text-white/50"
                  >
                    You have unsaved sleep edits. They will be lost if you close this form.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      className="flex-1 rounded-xl py-2.5 text-[13px] font-semibold text-black/70 dark:text-white/75"
                      onClick={() => setDiscardConfirmOpen(false)}
                    >
                      Keep editing
                    </button>
                    <button
                      type="button"
                      className="flex-1 rounded-xl bg-red-600 py-2.5 text-[13px] font-semibold text-white dark:bg-red-500"
                      onClick={confirmDiscard}
                    >
                      Discard
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="flex gap-2 border-t border-black/8 px-4 py-3 dark:border-white/10">
              <button
                type="button"
                onClick={requestClose}
                className="flex-1 rounded-xl py-2.5 text-[13px] font-semibold text-black/55 dark:text-white/55"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || !stageTotalOk}
                onClick={() => void submit()}
                className="flex-[1.4] rounded-xl bg-indigo-600 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

function CalendarSyncSwitch({
  checked,
  disabled,
  onCheckedChange,
  "aria-label": ariaLabel,
}: {
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
  "aria-label": string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative h-7 w-[2.75rem] shrink-0 rounded-full transition-colors duration-200",
        checked ? "bg-indigo-600 dark:bg-indigo-500" : "bg-black/15 dark:bg-white/20",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span
        className={cn(
          "pointer-events-none absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow-sm transition-transform duration-200",
          checked && "translate-x-[1.15rem]",
        )}
      />
    </button>
  )
}