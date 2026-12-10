import type {
  HoldAllocation,
  Roll,
  WholesaleOrderStatus,
} from '@/domain'
import { rollAvailable } from '@/domain'
import type { BadgeTone } from '@/components/ui/badge'

/** Badge colour for a wholesale order status. */
export function orderStatusTone(status: WholesaleOrderStatus): BadgeTone {
  switch (status) {
    case 'draft':
      return 'neutral'
    case 'pending_approval':
      return 'amber'
    case 'approved':
      return 'green'
    case 'cutting':
    case 'challan':
    case 'dispatched':
      return 'blue'
    case 'cancelled':
    case 'rejected':
      return 'red'
  }
}

/** Format a number as INR, e.g. ₹1,23,450. */
export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount))
}

/** Is a line's discount above the tenant's ceiling (needs owner approval)? */
export function isDiscountOverLimit(
  discountPercent: number,
  maxDiscountPercent: number,
): boolean {
  return discountPercent > maxDiscountPercent
}

/** Rolls for one article in one godown, oldest inward first. */
export function rollsForArticleGodown(
  rolls: Roll[],
  articleId: string,
  godownId: string,
): Roll[] {
  return rolls
    .filter((r) => r.articleId === articleId && r.godownId === godownId)
    .sort(
      (a, b) =>
        a.inwardDate.localeCompare(b.inwardDate) ||
        a.rollCode.localeCompare(b.rollCode),
    )
}

/**
 * Suggest a roll allocation for a line: take from the oldest-inward rolls
 * first until `qty` is covered (or availability runs out). Returned quantities
 * never exceed each roll's current available.
 */
export function suggestAllocation(
  rolls: Roll[],
  articleId: string,
  godownId: string,
  qty: number,
): HoldAllocation[] {
  const candidates = rollsForArticleGodown(rolls, articleId, godownId)
  const allocations: HoldAllocation[] = []
  let remaining = qty
  for (const roll of candidates) {
    if (remaining <= 0) break
    const avail = rollAvailable(roll)
    if (avail <= 0) continue
    const take = Math.min(remaining, avail)
    allocations.push({ rollId: roll.id, qty: take })
    remaining -= take
  }
  return allocations
}
