import { useState } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { BRAND } from '@/config/brand'
import { useSession } from '@/context/session'
import { useRealtimeSync } from '@/hooks/use-realtime-sync'
import { AppSidebar } from './app-sidebar'
import { AppTopbar } from './app-topbar'

/**
 * Responsive application shell: a persistent sidebar on large screens and a
 * slide-over drawer on tablet/phone, plus the top bar. Realtime sync is
 * mounted here so every screen stays in step with other tabs.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { tenantId, tenant } = useSession()

  // Subscribe the active tenant's realtime channel -> query invalidation.
  useRealtimeSync(tenantId ?? 'none')

  return (
    <div className="min-h-dvh">
      {/* Persistent sidebar (lg and up) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r bg-card lg:flex">
        <div className="flex h-14 items-center gap-2 border-b px-4 font-semibold">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-sm text-primary-foreground">
            {BRAND.APP_NAME.charAt(0)}
          </span>
          {BRAND.APP_NAME}
        </div>
        <div className="flex-1 overflow-y-auto">
          <AppSidebar />
        </div>
        <div className="border-t p-4 text-xs text-muted-foreground">
          {tenant?.name ?? 'Loading…'}
        </div>
      </aside>

      {/* Mobile / tablet drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[82%] flex-col bg-card shadow-xl">
            <div className="flex h-14 items-center justify-between border-b px-4">
              <span className="font-semibold">{BRAND.APP_NAME}</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-md p-2 hover:bg-accent"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <AppSidebar onNavigate={() => setMobileOpen(false)} />
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main column */}
      <div className="lg:pl-64">
        <AppTopbar onOpenSidebar={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-6xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}
