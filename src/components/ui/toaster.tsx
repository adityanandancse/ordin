import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { dismissToast, useToasts } from '@/hooks/use-toast'

const VARIANT_STYLES: Record<string, string> = {
  default: 'border-border bg-card text-card-foreground',
  destructive: 'border-destructive/50 bg-destructive text-destructive-foreground',
  success: 'border-emerald-500/40 bg-emerald-600 text-white',
}

/** Fixed-position toast stack. Rendered once at the app root. */
export function Toaster() {
  const toasts = useToasts()

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 sm:bottom-4 sm:right-4 sm:left-auto sm:items-end"
      role="region"
      aria-label="Notifications"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cn(
            'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border p-4 shadow-lg',
            VARIANT_STYLES[t.variant] ?? VARIANT_STYLES.default,
          )}
        >
          <div className="flex-1 text-sm">
            <p className="font-medium">{t.title}</p>
            {t.description ? (
              <p className="mt-1 opacity-90">{t.description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="rounded-md p-1 opacity-70 transition hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  )
}
