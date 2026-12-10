import type { Contact, ContactKind } from '@/domain'
import { isCustomer, isSupplier } from '@/domain'
import type { BadgeTone } from '@/components/ui/badge'

/**
 * GSTIN format (India): 15 characters —
 * 2 digit state code, 5 letters (PAN), 4 digits, 1 letter, 1 alphanumeric,
 * the literal 'Z', then 1 alphanumeric check digit.
 */
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/

/** Normalise a GSTIN for storage/validation (uppercase, no spaces). */
export function normalizeGstin(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase()
}

/**
 * Validate a GSTIN. Returns an error message, or `null` when valid.
 * An empty value is valid (GSTIN is optional).
 */
export function validateGstin(raw: string): string | null {
  const v = normalizeGstin(raw)
  if (!v) return null
  if (v.length !== 15) return 'GSTIN must be exactly 15 characters.'
  if (!GSTIN_RE.test(v)) return 'Not a valid GSTIN format.'
  return null
}

/** Badge colour for a contact kind. */
export function contactKindTone(kind: ContactKind): BadgeTone {
  switch (kind) {
    case 'customer':
      return 'blue'
    case 'supplier':
      return 'amber'
    case 'both':
      return 'green'
  }
}

/** The filter dimension the Contacts screen offers. */
export type ContactTypeFilter = 'all' | ContactKind

/**
 * Does a contact match a type filter? `customer`/`supplier` also match `both`,
 * so a dual-role contact shows under either filter.
 */
export function matchesTypeFilter(
  contact: Pick<Contact, 'kind'>,
  filter: ContactTypeFilter,
): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'customer':
      return isCustomer(contact)
    case 'supplier':
      return isSupplier(contact)
    case 'both':
      return contact.kind === 'both'
  }
}
