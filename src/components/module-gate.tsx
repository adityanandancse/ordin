import type { ReactNode } from 'react'
import type { Module } from '@/domain'
import { useSession } from '@/context/session'
import { PagePlaceholder } from './page-placeholder'

/**
 * Guards a screen behind a module. If the active tenant lacks the module
 * (e.g. a retail-only tenant deep-linking to /wholesale/orders), a neutral
 * "not available" placeholder is shown instead of the screen.
 */
export function ModuleGate({
  module,
  children,
}: {
  module: Module
  children: ReactNode
}) {
  const { hasModule } = useSession()
  if (!hasModule(module)) {
    return (
      <PagePlaceholder
        title="Not available"
        description="This module isn’t enabled for the current tenant."
      />
    )
  }
  return <>{children}</>
}
