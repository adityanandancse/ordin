import type { Auditable, ID } from './common'

/**
 * Stock-hold lifecycle:
 *
 * - `open`      Article-level reservation created at order submit. No specific
 *               roll is chosen yet, but it already reduces Available for the
 *               article in its godown.
 * - `allocated` Pinned to specific rolls at approval. The reservation now lives
 *               as `hold` movements on those rolls.
 * - `consumed`  Fully cut against at cutting (added later in the flow).
 * - `released`  Cancelled/rejected — the reservation is given back.
 */
export type HoldStatus = 'open' | 'allocated' | 'consumed' | 'released'

export const HOLD_STATUS_LABELS: Record<HoldStatus, string> = {
  open: 'Open',
  allocated: 'Allocated',
  consumed: 'Consumed',
  released: 'Released',
}

/** A quantity of one roll pinned to a hold at allocation time. */
export interface HoldAllocation {
  rollId: ID
  qty: number
}

/**
 * One stock hold backing a single wholesale order line. Starts article-level
 * (`open`) and becomes roll-level (`allocated`) at approval.
 */
export interface StockHold extends Auditable {
  /** Order this hold backs. */
  orderId: ID
  /** Snapshot of the order ref for display. */
  orderRef: string
  /** The order line this hold is for. */
  lineId: ID
  articleId: ID
  godownId: ID
  /** Total quantity reserved for the line. */
  qty: number
  status: HoldStatus
  /** Roll-level breakdown, filled at approval. Empty while `open`. */
  allocations: HoldAllocation[]
}

/** Is this hold still reserving stock (open or allocated)? */
export function isActiveHold(h: Pick<StockHold, 'status'>): boolean {
  return h.status === 'open' || h.status === 'allocated'
}
