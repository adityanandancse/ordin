import type { Role, WholesaleOrder } from '@/domain'

/**
 * Role-shaped permissions for the wholesale flow, keyed off the fake role
 * switcher. These gate UI affordances only (the prototype has no real auth).
 *
 * - Salesman: punch orders and edit their own drafts.
 * - Manager / Owner: everything salesmen can do, plus approvals.
 * - Owner: additionally may approve lines discounted above the tenant limit.
 * - Godown / Accounts: read-only access to orders.
 */

/** Can this role create and submit orders? */
export function canPunchOrders(role: Role): boolean {
  return role === 'salesman' || role === 'manager' || role === 'owner'
}

/** Can this role open the approvals queue and approve/reject orders? */
export function canApprove(role: Role): boolean {
  return role === 'manager' || role === 'owner'
}

/** Can this role approve lines discounted above the tenant limit? */
export function canApproveOverLimitDiscount(role: Role): boolean {
  return role === 'owner'
}

/** Orders are read-only for everyone who can't punch (e.g. godown, accounts). */
export function isOrdersReadOnly(role: Role): boolean {
  return !canPunchOrders(role)
}

/**
 * Can this user edit a given order in its current state?
 * Only drafts and pending-approval orders are editable, and a salesman may
 * only edit orders they punched. Managers/owners may edit any editable order.
 */
export function canEditOrder(
  role: Role,
  order: Pick<WholesaleOrder, 'status' | 'salesmanId'>,
  userId: string | undefined,
): boolean {
  if (order.status !== 'draft' && order.status !== 'pending_approval') return false
  if (role === 'manager' || role === 'owner') return true
  if (role === 'salesman') return Boolean(userId && order.salesmanId === userId)
  return false
}

/** Can this user cancel a given order? Punchers can; godown/accounts cannot. */
export function canCancelOrder(
  role: Role,
  order: Pick<WholesaleOrder, 'status' | 'salesmanId'>,
  userId: string | undefined,
): boolean {
  if (order.status === 'cancelled' || order.status === 'rejected') return false
  if (role === 'manager' || role === 'owner') return true
  if (role === 'salesman') return Boolean(userId && order.salesmanId === userId)
  return false
}
