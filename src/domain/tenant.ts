import type { Auditable } from './common'
import type { BusinessType, Module } from './module'

/** Default physical label size, in millimetres (thermal roll labels). */
export const DEFAULT_LABEL_WIDTH_MM = 50
export const DEFAULT_LABEL_HEIGHT_MM = 25

/** Stock-module tenant preferences. */
export interface StockSettings {
  /** Short company name printed on roll labels, e.g. "DWC". */
  companyShortName?: string
  /** Label width in millimetres. */
  labelWidthMm?: number
  /** Label height in millimetres. */
  labelHeightMm?: number
}

/** Per-tenant settings bag. Optional; sensible defaults applied by helpers. */
export interface TenantSettings {
  stock?: StockSettings
}

/** A business account. All other data is scoped to a tenant. */
export interface Tenant extends Auditable {
  name: string
  businessType: BusinessType
  /** Enabled feature modules. `core` is always present. */
  modules: Module[]
  /** Free-text location shown in the tenant switcher. */
  city?: string
  settings?: TenantSettings
}

/** Resolved label/company settings for a tenant, with defaults filled in. */
export function resolveStockSettings(
  tenant: Pick<Tenant, 'name' | 'settings'> | null | undefined,
): Required<StockSettings> {
  const s = tenant?.settings?.stock
  return {
    companyShortName:
      s?.companyShortName?.trim() ||
      deriveShortName(tenant?.name ?? ''),
    labelWidthMm: s?.labelWidthMm ?? DEFAULT_LABEL_WIDTH_MM,
    labelHeightMm: s?.labelHeightMm ?? DEFAULT_LABEL_HEIGHT_MM,
  }
}

/** Build a fallback short name from a company name (initials, max 4 chars). */
function deriveShortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  if (words.length === 1) return words[0]!.slice(0, 4).toUpperCase()
  return words
    .map((w) => w[0]!)
    .join('')
    .slice(0, 4)
    .toUpperCase()
}
