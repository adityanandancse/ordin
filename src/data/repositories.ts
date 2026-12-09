import type {
  Article,
  Auditable,
  BusinessType,
  Contact,
  EntityPatch,
  Godown,
  ID,
  Inward,
  InwardInput,
  InwardResult,
  NewEntity,
  Photo,
  RetailOrder,
  Roll,
  RollMovement,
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
export type WholesaleOrderRepository = WriteRepository<WholesaleOrder>
export type RetailOrderRepository = WriteRepository<RetailOrder>
export type PhotoRepository = WriteRepository<Photo>

/**
 * Articles have a tenant-unique, normalised article number. `create`/`update`
 * normalise `code` and reject duplicates within the tenant (ValidationError).
 */
export type ArticleRepository = WriteRepository<Article>

/**
 * Rolls carry an append-only movement history. Floor mutations take a
 * caller-supplied `requestId` and are idempotent (a replay is a no-op).
 */
export interface RollRepository extends ReadRepository<Roll> {
  /** Look up a roll by its tenant-scoped roll code (e.g. "R-000001"). */
  getByCode(tenantId: ID, rollCode: string): Promise<Roll | null>
  /**
   * Append a movement (hold/release/cut/transfer) and recompute the roll's
   * derived quantities and status. Idempotent on `requestId`.
   */
  addMovement(
    tenantId: ID,
    id: ID,
    movement: Omit<RollMovement, 'id'>,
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

/**
 * Stock inward: one supplier challan becomes one Inward record plus one Roll
 * per physical roll, each with a freshly minted roll code. `receive` is
 * idempotent on `requestId`, so a double submit never duplicates rolls.
 */
export interface InwardRepository extends ReadRepository<Inward> {
  receive(
    tenantId: ID,
    input: InwardInput,
    requestId: string,
  ): Promise<InwardResult>
}

/** The full set of repositories the app depends on. */
export interface Repositories {
  tenants: TenantRepository
  users: UserRepository
  contacts: ContactRepository
  godowns: GodownRepository
  articles: ArticleRepository
  rolls: RollRepository
  inwards: InwardRepository
  wholesaleOrders: WholesaleOrderRepository
  retailOrders: RetailOrderRepository
  photos: PhotoRepository
}
