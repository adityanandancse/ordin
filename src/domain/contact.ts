import type { Auditable } from './common'

/**
 * What role a contact plays relative to the tenant.
 *
 * A contact can be a `customer` (buys from us), a `supplier` (we buy from
 * them) or `both`. The Contacts screen filters on this, orders pick customers
 * and stock inward picks suppliers.
 */
export type ContactKind = 'customer' | 'supplier' | 'both'

export const CONTACT_KIND_LABELS: Record<ContactKind, string> = {
  customer: 'Customer',
  supplier: 'Supplier',
  both: 'Both',
}

export const ALL_CONTACT_KINDS: readonly ContactKind[] = [
  'customer',
  'supplier',
  'both',
] as const

/** A customer/supplier in the tenant's address book. */
export interface Contact extends Auditable {
  name: string
  kind: ContactKind
  phone?: string
  email?: string
  /** GST identification number (India), 15 chars when present. */
  gstin?: string
  address?: string
  city?: string
  state?: string
  /** Agreed credit period in days (customers). */
  creditDays?: number
  /** Running balance in INR (paise avoided for prototype simplicity). */
  balance?: number
}

/** Can this contact be used as a customer (on orders)? */
export function isCustomer(c: Pick<Contact, 'kind'>): boolean {
  return c.kind === 'customer' || c.kind === 'both'
}

/** Can this contact be used as a supplier (on stock inward)? */
export function isSupplier(c: Pick<Contact, 'kind'>): boolean {
  return c.kind === 'supplier' || c.kind === 'both'
}
