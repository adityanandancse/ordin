import { useQuery } from '@tanstack/react-query'
import type { StockHold, WholesaleOrder } from '@/domain'
import { qk, repositories } from '@/data'
import { useSession } from '@/context/session'

/**
 * TanStack Query hooks for the wholesale order + stock-hold data. Every query
 * is tenant-scoped and keyed through the central factory, so realtime events
 * invalidate them automatically.
 */

const NONE = 'none'

export function useWholesaleOrders() {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.list(tenantId ?? NONE, 'wholesaleOrder'),
    queryFn: () => repositories.wholesaleOrders.list(tenantId as string),
    enabled: Boolean(tenantId),
  })
}

export function useWholesaleOrder(id: string | undefined) {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.detail(tenantId ?? NONE, 'wholesaleOrder', id ?? NONE),
    queryFn: () =>
      repositories.wholesaleOrders.get(tenantId as string, id as string),
    enabled: Boolean(tenantId && id),
  })
}

export function useStockHolds() {
  const { tenantId } = useSession()
  return useQuery({
    queryKey: qk.list(tenantId ?? NONE, 'stockHold'),
    queryFn: () => repositories.stockHolds.list(tenantId as string),
    enabled: Boolean(tenantId),
  })
}

export type { StockHold, WholesaleOrder }
