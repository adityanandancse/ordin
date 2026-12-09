import type { Auditable } from './common'
import type { BusinessType, Module } from './module'

/** A business account. All other data is scoped to a tenant. */
export interface Tenant extends Auditable {
  name: string
  businessType: BusinessType
  /** Enabled feature modules. `core` is always present. */
  modules: Module[]
  /** Free-text location shown in the tenant switcher. */
  city?: string
}
