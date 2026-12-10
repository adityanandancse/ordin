import type { Auditable, ID, ISODateString } from './common'
import type { ArticleUnit } from './article'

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
  | 'rejected'

export const WHOLESALE_STATUS_LABELS: Record<WholesaleOrderStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending approval',
  approved: 'Approved',
  cutting: 'Cutting',
  challan: 'Challan',
  dispatched: 'Dispatched',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
}

/** One article line on a wholesale (fabric) order. */
export interface WholesaleOrderLine {
  id: ID
  /**
   * Line serial, assigned when the line is created and never renumbered.
   * Deleting a line leaves a gap; new lines get `max(sNo) + 1`.
   */
  sNo: number
  articleId: ID
  /** Quantity in the article's unit. */
  qty: number
  /** Snapshot of the article's unit, for display without a lookup. */
  unit: ArticleUnit
  /** Rate per unit, INR. */
  rate: number
  /** Line discount percentage (0–100). */
  discountPercent: number
  remarks?: string
}

/** Kinds of entries in an order's append-only timeline. */
export type OrderEventType =
  | 'created'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'edited'

export const ORDER_EVENT_LABELS: Record<OrderEventType, string> = {
  created: 'Created',
  submitted: 'Submitted for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  edited: 'Edited',
}

/** One append-only entry in an order's history (who + when + why). */
export interface OrderEvent {
  id: ID
  type: OrderEventType
  at: ISODateString
  /** Id of the acting user, if known. */
  byUserId?: ID
  /** Snapshot of the actor's name for display. */
  byName: string
  /** Free-text note, e.g. a cancel/reject reason. */
  note?: string
}

export interface WholesaleOrder extends Auditable {
  /** Tenant-scoped reference, e.g. "SO20261209001". Minted by the repository. */
  ref: string
  /** Contact id of the buying customer. */
  customerId: ID
  /** Order date (ISO). */
  orderDate: ISODateString
  /** Godown to dispatch from. */
  godownId: ID
  /** Id of the salesman who punched it. */
  salesmanId: ID
  /** Snapshot of the salesman's name for display. */
  salesmanName: string
  remarks?: string
  status: WholesaleOrderStatus
  lines: WholesaleOrderLine[]
  /** Append-only timeline of lifecycle events. */
  timeline: OrderEvent[]
}

/* -------------------- input / helper shapes -------------------- */

/** One line as supplied by the punch/edit screens. */
export interface WholesaleOrderLineInput {
  /** Existing line id — omit for a brand-new line. */
  id?: ID
  /** Existing serial to preserve — omit for a new line (repo assigns). */
  sNo?: number
  articleId: ID
  qty: number
  unit: ArticleUnit
  rate: number
  discountPercent: number
  remarks?: string
}

/** Header + lines accepted when creating or editing a wholesale order. */
export interface WholesaleOrderInput {
  customerId: ID
  orderDate: ISODateString
  godownId: ID
  salesmanId: ID
  salesmanName: string
  remarks?: string
  lines: WholesaleOrderLineInput[]
}

/** The acting user for timeline entries. */
export interface OrderActor {
  userId?: ID
  name: string
}

/** One roll allocation chosen at approval for a specific order line. */
export interface RollAllocationInput {
  lineId: ID
  rollId: ID
  qty: number
}

/** Gross / discount / net totals for a set of lines. */
export interface OrderTotals {
  gross: number
  discount: number
  net: number
}

/** Amount for a single line before discount. */
export function lineGross(line: Pick<WholesaleOrderLine, 'qty' | 'rate'>): number {
  return line.qty * line.rate
}

/** Discount amount for a single line. */
export function lineDiscountAmount(
  line: Pick<WholesaleOrderLine, 'qty' | 'rate' | 'discountPercent'>,
): number {
  return (lineGross(line) * line.discountPercent) / 100
}

/** Net amount for a single line (gross − discount). */
export function lineNet(
  line: Pick<WholesaleOrderLine, 'qty' | 'rate' | 'discountPercent'>,
): number {
  return lineGross(line) - lineDiscountAmount(line)
}

/** Roll up gross / discount / net across all lines. */
export function orderTotals(
  lines: Pick<WholesaleOrderLine, 'qty' | 'rate' | 'discountPercent'>[],
): OrderTotals {
  let gross = 0
  let discount = 0
  for (const line of lines) {
    gross += lineGross(line)
    discount += lineDiscountAmount(line)
  }
  return { gross, discount, net: gross - discount }
}

/** Next serial for a new line: `max(sNo) + 1`, never reusing lower gaps. */
export function nextLineSNo(lines: Pick<WholesaleOrderLine, 'sNo'>[]): number {
  return lines.reduce((max, l) => Math.max(max, l.sNo), 0) + 1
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
