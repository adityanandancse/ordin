import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { ID } from '@/domain'
import { eventBus, qk } from '@/data'

/**
 * Wire the realtime event bus to TanStack Query cache invalidation.
 *
 * This is the ONLY place screens observe data changes. Mounting it once (in
 * the app shell) subscribes to the active tenant's channel; any change —
 * local or from another browser tab via BroadcastChannel — invalidates the
 * matching query keys so every open view refetches.
 */
export function useRealtimeSync(tenantId: ID): void {
  const queryClient = useQueryClient()

  useEffect(() => {
    const unsubscribe = eventBus.subscribe(tenantId, (event) => {
      // Invalidate both the entity list and any detail queries for this id.
      void queryClient.invalidateQueries({
        queryKey: qk.list(tenantId, event.entity),
      })
      void queryClient.invalidateQueries({
        queryKey: qk.detail(tenantId, event.entity, event.id),
      })
      // Tenant changes can affect module gating app-wide.
      if (event.entity === 'tenant') {
        void queryClient.invalidateQueries({ queryKey: qk.tenants() })
      }
    })
    return unsubscribe
  }, [tenantId, queryClient])
}
