import type { Auditable } from './common'

/** A physical stock location (warehouse). */
export interface Godown extends Auditable {
  name: string
  location?: string
  /** Optional in-charge contact/user name for display. */
  inCharge?: string
}
