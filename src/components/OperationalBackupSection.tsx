import { useState } from "react"
import { Download, Upload } from "lucide-react"
import { hasElectronBridge } from "../lib/platform/electron-bridge"
import { cn } from "../lib/utils"

type Props = {
  className?: string
  onImported?: () => void
}

export function OperationalBackupSection({ className, onImported }: Props) {
  const [passphrase, setPassphrase] = useState("")
  const [busy, setBusy] = useState<"export" | "import" | null>(null)
  const [note, setNote] = useState<string | null>(null)

  if (!hasElectronBridge()) {
    return (
      <p className={cn("text-[12px] text-black/45 dark:text-white/45", className)}>
        Backup export runs in desktop Notch (Electron). Settings still sync via Supabase when signed in;
        OAuth tokens stay on each PC.
      </p>
    )
  }

  const runExport = async () => {
    setBusy("export")
    setNote(null)
    try {
      const res = await window.notch?.backup?.export?.({
        passphrase: passphrase.length >= 8 ? passphrase : undefined,
      })
      if (res?.cancelled) return
      if (res?.ok) {
        setNote(res.encrypted ? `Encrypted backup saved.` : `Backup saved (add a passphrase next time).`)
      } else {
        setNote(res?.error ?? "Export failed")
      }
    } finally {
      setBusy(null)
    }
  }

  const runImport = async () => {
    setBusy("import")
    setNote(null)
    try {
      const res = await window.notch?.backup?.import?.({
        passphrase: passphrase.length >= 8 ? passphrase : undefined,
      })
      if (res?.cancelled) return
      if (res?.ok) {
        setNote(
          `Restored${res.restoredSettings ? " settings" : ""}${
            res.tokenKeys?.length ? ` and ${res.tokenKeys.length} token file(s)` : ""
          }. Restart Notch if integrations look stale.`,
        )
        onImported?.()
      } else {
        setNote(res?.error === "passphrase_required" ? "Enter the backup passphrase." : res?.error ?? "Import failed")
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className={cn("space-y-3", className)}>
      <p className="text-[12px] leading-relaxed text-black/50 dark:text-white/50">
        Export settings plus on-disk OAuth tokens (Spotify, Strava, Google Calendar).{" "}
        <span className="font-medium">GITHUB_TOKEN</span> and <span className="font-medium">.env</span>{" "}
        secrets are not included — keep a separate copy.
      </p>
      <label className="block">
        <span className="text-[11px] font-medium text-black/45 dark:text-white/45">
          Passphrase (optional for export, required for encrypted files)
        </span>
        <input
          type="password"
          autoComplete="off"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          placeholder="8+ characters"
          className="mt-1 w-full rounded-xl border border-black/10 bg-black/[0.02] px-3 py-2 text-[13px] dark:border-white/12 dark:bg-white/[0.04]"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy != null}
          onClick={() => void runExport()}
          className="inline-flex items-center gap-1.5 rounded-full bg-black/8 px-4 py-2 text-[12px] font-semibold hover:bg-black/12 disabled:opacity-50 dark:bg-white/10 dark:hover:bg-white/15"
        >
          <Download className="size-3.5" aria-hidden />
          {busy === "export" ? "Exporting…" : "Export backup"}
        </button>
        <button
          type="button"
          disabled={busy != null}
          onClick={() => void runImport()}
          className="inline-flex items-center gap-1.5 rounded-full border border-black/10 px-4 py-2 text-[12px] font-semibold hover:bg-black/4 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/8"
        >
          <Upload className="size-3.5" aria-hidden />
          {busy === "import" ? "Importing…" : "Import backup"}
        </button>
      </div>
      {note ? <p className="text-[11px] text-black/50 dark:text-white/50">{note}</p> : null}
    </div>
  )
}