import type { ID } from '@/domain'
import type { EventEntity } from './events'

/**
 * TanStack Query key factory. Every key is namespaced by tenantId as its
 * first segment, so switching tenants never leaks cached data between them
 * and realtime invalidation can target a single tenant + entity.
 */
export const qk = {
  /** Root key for everything under a tenant. */
  tenant: (tenantId: ID) => [tenantId] as const,
  /** Global tenant list (not tenant-scoped). */
  tenants: () => ['tenants'] as const,
  /** List of an entity within a tenant. */
  list: (tenantId: ID, entity: EventEntity) => [tenantId, entity] as const,
  /** A single entity record. */
  detail: (tenantId: ID, entity: EventEntity, id: ID) =>
    [tenantId, entity, id] as const,
}
