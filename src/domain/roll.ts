import type { Auditable, ID } from './common'

/** Lifecycle of a physical fabric roll (than). */
export type RollStatus = 'in_stock' | 'reserved' | 'cut' | 'dispatched'

export const ROLL_STATUS_LABELS: Record<RollStatus, string> = {
  in_stock: 'In stock',
  reserved: 'Reserved',
  cut: 'Cut',
  dispatched: 'Dispatched',
}

/** A single physical roll of an article, held in a godown. */
export interface Roll extends Auditable {
  articleId: ID
  godownId: ID
  /** Lot / batch number from the mill. */
  lotNo: string
  /** Barcode/QR value scanned on the floor. */
  barcode?: string
  lengthMeters: number
  status: RollStatus
}
