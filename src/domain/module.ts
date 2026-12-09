/**
 * Feature modules a tenant can enable. Module gating across the whole app
 * keys off this union.
 *
 * - `core`      Always on. Contacts, settings, dashboard.
 * - `stock`     Godowns, articles, rolls, stock inward.
 * - `wholesale` Wholesale orders, approvals, cutting, challans.
 * - `retail`    Retail/tailoring orders, board, dues.
 */
export type Module = 'core' | 'stock' | 'wholesale' | 'retail'

export const ALL_MODULES: readonly Module[] = [
  'core',
  'stock',
  'wholesale',
  'retail',
] as const

/** The kind of business a tenant runs. Drives default module selection. */
export type BusinessType = 'wholesale' | 'retail' | 'both'

/** Default modules enabled for a given business type at signup. */
export function defaultModulesFor(businessType: BusinessType): Module[] {
  switch (businessType) {
    case 'wholesale':
      return ['core', 'stock', 'wholesale']
    case 'retail':
      return ['core', 'retail']
    case 'both':
      return ['core', 'stock', 'wholesale', 'retail']
  }
}
