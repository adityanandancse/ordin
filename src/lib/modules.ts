import type { Module, Tenant } from '@/domain'

/**
 * Module gating helper. The single predicate used everywhere to decide
 * whether a tenant can see a module's screens and nav entries.
 */
export function hasModule(
  tenant: Pick<Tenant, 'modules'> | null | undefined,
  module: Module,
): boolean {
  if (!tenant) return false
  // `core` is implicitly always available.
  if (module === 'core') return true
  return tenant.modules.includes(module)
}
