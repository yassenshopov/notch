import { CheckCheck, ClipboardCopy, ExternalLink } from "lucide-react"
import type { GitHubNotification } from "../lib/github"
import {
  markGitHubNotificationRead,
  openGitHubUrl,
} from "../lib/github"
import { cn } from "../lib/utils"

type Props = {
  items: GitHubNotification[]
  onChanged?: () => void
}

export function GitHubInboxTriage({ items, onChanged }: Props) {
  const unread = items.filter((n) => n.unread)
  const preview = (unread.length ? unread : items).slice(0, 5)
  if (preview.length === 0) return null

  return (
    <section className="mb-4">
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black/40 dark:text-white/40">
          Inbox triage
        </p>
        <span className="text-[11px] tabular-nums text-black/35 dark:text-white/35">
          {unread.length ? `${unread.length} unread` : `${items.length} total`}
        </span>
      </div>
      <ul className="space-y-1">
        {preview.map((n) => (
          <li key={n.id}>
            <div
              className={cn(
                "group flex items-center gap-1 rounded-xl px-2 py-1.5",
                n.unread && "bg-black/[0.03] dark:bg-white/[0.04]",
              )}
            >
              <button
                type="button"
                onClick={() => {
                  void (async () => {
                    if (n.unread) {
                      await markGitHubNotificationRead(n.id)
                      onChanged?.()
                    }
                    void openGitHubUrl(n.url)
                  })()
                }}
                className="min-w-0 flex-1 text-left"
              >
                <p className="truncate text-[12px] font-medium">{n.title}</p>
                <p className="truncate text-[10px] text-black/40 dark:text-white/40">{n.repo}</p>
              </button>
              <button
                type="button"
                aria-label="Copy link"
                className="rounded-lg p-2 text-black/35 hover:bg-black/5 dark:text-white/40 dark:hover:bg-white/8"
                onClick={() => void navigator.clipboard.writeText(n.url).catch(() => undefined)}
              >
                <ClipboardCopy className="size-3.5" aria-hidden />
              </button>
              {n.unread ? (
                <button
                  type="button"
                  aria-label="Mark read"
                  className="rounded-lg p-2 text-black/35 hover:bg-black/5 dark:text-white/40 dark:hover:bg-white/8"
                  onClick={() =>
                    void markGitHubNotificationRead(n.id).then(() => onChanged?.())
                  }
                >
                  <CheckCheck className="size-3.5" aria-hidden />
                </button>
              ) : (
                <ExternalLink className="size-3.5 shrink-0 text-black/20 dark:text-white/25" aria-hidden />
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}