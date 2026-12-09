import type { Auditable, ID } from './common'

/* ------------------------------------------------------------------ *
 * Wholesale
 * ------------------------------------------------------------------ */

export type WholesaleOrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'cutting'
  | 'challan'
  | 'dispatched'
  | 'cancelled'

export const WHOLESALE_STATUS_LABELS: Record<WholesaleOrderStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending approval',
  approved: 'Approved',
  cutting: 'Cutting',
  challan: 'Challan',
  dispatched: 'Dispatched',
  cancelled: 'Cancelled',
}

/** One article line on a wholesale (fabric) order. */
export interface WholesaleOrderLine {
  id: ID
  articleId: ID
  /** Quantity in metres. */
  meters: number
  ratePerMeter: number
}

export interface WholesaleOrder extends Auditable {
  /** Human-readable order number, e.g. "WO-1042". */
  number: string
  /** Contact id of the buying party. */
  partyId: ID
  status: WholesaleOrderStatus
  lines: WholesaleOrderLine[]
  /** Who booked it (free text / salesman name). */
  bookedBy?: string
  notes?: string
}

/* ------------------------------------------------------------------ *
 * Retail / tailoring
 * ------------------------------------------------------------------ */

export type RetailOrderStatus =
  | 'booked'
  | 'cutting'
  | 'stitching'
  | 'ready'
  | 'delivered'
  | 'cancelled'

export const RETAIL_STATUS_LABELS: Record<RetailOrderStatus, string> = {
  booked: 'Booked',
  cutting: 'Cutting',
  stitching: 'Stitching',
  ready: 'Ready',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

/** A single stitched garment on a retail/tailoring order. */
export interface GarmentLine {
  id: ID
  /** e.g. "Kurta", "Blouse", "Suit (3pc)". */
  garment: string
  /** Optional fabric article used. */
  articleId?: ID
  quantity: number
  /** Free-form measurements keyed by name, in inches. */
  measurements?: Record<string, number>
  /** Charge for this garment, INR. */
  charge: number
  /** Attached reference photo ids (design/sample). */
  photoIds?: string[]
}

export interface RetailOrder extends Auditable {
  number: string
  /** Contact id of the customer. */
  customerId: ID
  status: RetailOrderStatus
  garmentLines: GarmentLine[]
  /** Promised delivery date (ISO). */
  dueDate?: string
  advancePaid?: number
  notes?: string
}
