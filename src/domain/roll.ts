import type { Auditable, ID, ISODateString } from './common'
import type { ArticleUnit } from './article'

/** Lifecycle of a physical fabric roll (than). */
export type RollStatus = 'in_stock' | 'partly_cut' | 'finished'

export const ROLL_STATUS_LABELS: Record<RollStatus, string> = {
  in_stock: 'In stock',
  partly_cut: 'Partly cut',
  finished: 'Finished',
}

/** Kinds of entries in a roll's append-only movement history. */
export type RollMovementType =
  | 'inward'
  | 'hold'
  | 'release'
  | 'cut'
  | 'transfer'

export const ROLL_MOVEMENT_LABELS: Record<RollMovementType, string> = {
  inward: 'Inward',
  hold: 'Held',
  release: 'Released',
  cut: 'Cut',
  transfer: 'Transfer',
}

/**
 * One entry in a roll's history. The list is append-only — entries are never
 * edited or removed; the roll's derived quantities and status are recomputed
 * from the full list via {@link summarizeMovements}.
 */
export interface RollMovement {
  id: ID
  type: RollMovementType
  /** Quantity affected (metres/pieces). Omitted for pure transfers. */
  qty?: number
  at: ISODateString
  /** Free-text note, e.g. a challan/order reference. */
  note?: string
  /** For transfers: where it moved from/to. */
  fromGodownId?: ID
  toGodownId?: ID
}

/** A single physical roll of an article, held in a godown. */
export interface Roll extends Auditable {
  /** Tenant-scoped sequential code minted by the repository, e.g. "R-000001". */
  rollCode: string
  articleId: ID
  godownId: ID
  /** Snapshot of the article's unit at inward, for labels and display. */
  unit: ArticleUnit
  /** Lot / batch number from the mill. */
  lotNo?: string
  /** Quantity received at inward (metres/pieces). Fixed for the roll's life. */
  receivedQty: number
  /** Quantity still physically on the roll (received − cuts). */
  remainingQty: number
  /** Quantity reserved/held against the remaining qty. */
  heldQty: number
  status: RollStatus
  /** Date the roll was received into stock (ISO). */
  inwardDate: ISODateString
  /** The inward record that created this roll. */
  inwardId?: ID
  /** Append-only history (inward, holds, releases, cuts, transfers). */
  movements: RollMovement[]
}

/** Quantity available to allocate: remaining minus what is held. */
export function rollAvailable(roll: Pick<Roll, 'remainingQty' | 'heldQty'>): number {
  return Math.max(0, roll.remainingQty - roll.heldQty)
}

/**
 * Recompute a roll's derived quantities and status from its received quantity
 * and its append-only movement list. Keeping this pure lets the seed, the
 * inward flow and any future floor operations stay consistent.
 */
export function summarizeMovements(
  receivedQty: number,
  movements: RollMovement[],
): Pick<Roll, 'remainingQty' | 'heldQty' | 'status'> {
  let cut = 0
  let held = 0
  for (const m of movements) {
    if (m.type === 'cut') cut += m.qty ?? 0
    else if (m.type === 'hold') held += m.qty ?? 0
    else if (m.type === 'release') held -= m.qty ?? 0
  }
  const remainingQty = Math.max(0, receivedQty - cut)
  const heldQty = Math.min(remainingQty, Math.max(0, held))
  const status: RollStatus =
    remainingQty <= 0 ? 'finished' : cut > 0 ? 'partly_cut' : 'in_stock'
  return { remainingQty, heldQty, status }
}
