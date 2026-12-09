/** Opaque-ish string identifiers used across the domain. */
export type ID = string

/** ISO-8601 timestamp string, e.g. "2026-12-09T10:15:00.000Z". */
export type ISODateString = string

/**
 * Fields shared by every editable domain entity.
 *
 * - `version` enables optimistic concurrency control. Update operations
 *   require the caller's expected version and reject stale writes.
 * - `updatedAt` / `createdAt` give a basic audit trail.
 */
export interface Auditable {
  readonly id: ID
  readonly tenantId: ID
  /** Bumped by +1 on every successful update. Starts at 1. */
  version: number
  createdAt: ISODateString
  updatedAt: ISODateString
}

/** A record with only the data fields (no audit metadata). */
export type NewEntity<T extends Auditable> = Omit<
  T,
  'id' | 'tenantId' | 'version' | 'createdAt' | 'updatedAt'
>

/** A partial patch for updating an entity (data fields only). */
export type EntityPatch<T extends Auditable> = Partial<NewEntity<T>>
