import type {
  Article,
  Auditable,
  BusinessType,
  Contact,
  EntityPatch,
  Godown,
  ID,
  NewEntity,
  Photo,
  RetailOrder,
  Roll,
  RollStatus,
  Tenant,
  User,
  WholesaleOrder,
} from '@/domain'

/**
 * Repository interfaces. Screens depend ONLY on these abstractions, never on
 * the concrete localStorage implementation, so a Supabase-backed set of
 * repositories can be dropped in later without touching UI code.
 *
 * Conventions:
 * - All data is tenant-scoped (except the tenant list itself).
 * - `update` takes the caller's `expectedVersion` and throws `ConflictError`
 *   when it does not match the stored version (optimistic concurrency).
 * - Stock/scan mutations take a `requestId` and are idempotent: a repeated
 *   requestId returns the first result instead of applying the change twice.
 */

/** Read side shared by all tenant-scoped repositories. */
export interface ReadRepository<T> {
  list(tenantId: ID): Promise<T[]>
  get(tenantId: ID, id: ID): Promise<T | null>
}

/** Standard read/write repository with optimistic-concurrency updates. */
export interface WriteRepository<T extends Auditable> extends ReadRepository<T> {
  create(tenantId: ID, input: NewEntity<T>): Promise<T>
  update(
    tenantId: ID,
    id: ID,
    patch: EntityPatch<T>,
    expectedVersion: number,
  ): Promise<T>
  remove(tenantId: ID, id: ID): Promise<void>
}

/** Tenants are not tenant-scoped; signup creates them. */
export interface TenantRepository {
  list(): Promise<Tenant[]>
  get(id: ID): Promise<Tenant | null>
  create(input: {
    name: string
    businessType: BusinessType
    city?: string
  }): Promise<Tenant>
  update(
    id: ID,
    patch: Partial<Pick<Tenant, 'name' | 'city' | 'modules' | 'businessType'>>,
    expectedVersion: number,
  ): Promise<Tenant>
}

export type UserRepository = WriteRepository<User>
export type ContactRepository = WriteRepository<Contact>
export type GodownRepository = WriteRepository<Godown>
export type ArticleRepository = WriteRepository<Article>
export type WholesaleOrderRepository = WriteRepository<WholesaleOrder>
export type RetailOrderRepository = WriteRepository<RetailOrder>
export type PhotoRepository = WriteRepository<Photo>

/**
 * Rolls are mutated on the warehouse floor via scans, so their write
 * operations are idempotent on a caller-supplied `requestId`.
 */
export interface RollRepository extends ReadRepository<Roll> {
  /** Receive a roll into stock. Idempotent on `requestId`. */
  inward(
    tenantId: ID,
    input: NewEntity<Roll>,
    requestId: string,
  ): Promise<Roll>
  /** Change a roll's status via scan. Idempotent on `requestId`. */
  setStatus(
    tenantId: ID,
    id: ID,
    status: RollStatus,
    expectedVersion: number,
    requestId: string,
  ): Promise<Roll>
  update(
    tenantId: ID,
    id: ID,
    patch: EntityPatch<Roll>,
    expectedVersion: number,
  ): Promise<Roll>
  remove(tenantId: ID, id: ID): Promise<void>
}

/** The full set of repositories the app depends on. */
export interface Repositories {
  tenants: TenantRepository
  users: UserRepository
  contacts: ContactRepository
  godowns: GodownRepository
  articles: ArticleRepository
  rolls: RollRepository
  wholesaleOrders: WholesaleOrderRepository
  retailOrders: RetailOrderRepository
  photos: PhotoRepository
}
