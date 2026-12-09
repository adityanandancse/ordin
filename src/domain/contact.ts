import type { Auditable } from './common'

/** What role a contact plays relative to the tenant. */
export type ContactKind = 'party' | 'customer' | 'supplier' | 'agent'

export const CONTACT_KIND_LABELS: Record<ContactKind, string> = {
  party: 'Party',
  customer: 'Customer',
  supplier: 'Supplier',
  agent: 'Agent',
}

/** A party/customer/supplier/agent in the tenant's address book. */
export interface Contact extends Auditable {
  name: string
  kind: ContactKind
  phone?: string
  city?: string
  state?: string
  /** GST identification number (India). */
  gstin?: string
  /** Running balance in INR (paise avoided for prototype simplicity). */
  balance?: number
}
