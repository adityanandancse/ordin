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
  OrderActor,
  Photo,
  RetailOrder,
  Roll,
  RollAllocationInput,
  RollMovement,
  StockHold,
  Tenant,
  User,
  WholesaleOrder,
  WholesaleOrderInput,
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

/**
 * Read-only access to stock holds. Holds are written only as a side effect of
 * wholesale-order lifecycle operations (submit/approve/reject/cancel), so the
 * UI never mutates them directly — it just reads them to render reservations.
 */
export type StockHoldRepository = ReadRepository<StockHold>

/**
 * Wholesale orders orchestrate order + holds + roll movements atomically, so
 * this is a bespoke repository rather than a generic CRUD one.
 *
 * Every stock-touching operation (submit/approve/reject/cancel and editing a
 * submitted order) takes a `requestId` and is idempotent — a replayed
 * requestId returns the current order without re-applying the change. Every
 * editable operation takes `expectedVersion` and throws `ConflictError` on a
 * stale write.
 */
export interface WholesaleOrderRepository extends ReadRepository<WholesaleOrder> {
  /**
   * Create a new order. When `submit` is true the order is created as
   * `pending_approval` with one article-level hold per line (idempotent on
   * `requestId`); otherwise it is a `draft` with no holds.
   */
  create(
    tenantId: ID,
    input: WholesaleOrderInput,
    actor: OrderActor,
    opts: { submit: boolean; requestId?: string },
  ): Promise<WholesaleOrder>
  /** Edit a draft's header/lines. No holds are touched. */
  saveDraft(
    tenantId: ID,
    id: ID,
    input: WholesaleOrderInput,
    expectedVersion: number,
    actor: OrderActor,
  ): Promise<WholesaleOrder>
  /** Submit a draft: status → pending_approval and create article-level holds. */
  submit(
    tenantId: ID,
    id: ID,
    expectedVersion: number,
    actor: OrderActor,
    requestId: string,
  ): Promise<WholesaleOrder>
  /**
   * Edit a submitted (pending_approval) order and re-sync its holds: existing
   * open holds are released and fresh ones created to match the new lines.
   */
  editPending(
    tenantId: ID,
    id: ID,
    input: WholesaleOrderInput,
    expectedVersion: number,
    actor: OrderActor,
    requestId: string,
  ): Promise<WholesaleOrder>
  /**
   * Approve: pin each line's hold to specific rolls (writing `hold` movements
   * to those rolls), mark holds allocated and status → approved.
   */
  approve(
    tenantId: ID,
    id: ID,
    expectedVersion: number,
    allocations: RollAllocationInput[],
    actor: OrderActor,
    requestId: string,
  ): Promise<WholesaleOrder>
  /** Reject a pending order: release its holds, status → rejected. */
  reject(
    tenantId: ID,
    id: ID,
    expectedVersion: number,
    reason: string,
    actor: OrderActor,
    requestId: string,
  ): Promise<WholesaleOrder>
  /** Cancel an order: release all its holds, status → cancelled. */
  cancel(
    tenantId: ID,
    id: ID,
    expectedVersion: number,
    reason: string,
    actor: OrderActor,
    requestId: string,
  ): Promise<WholesaleOrder>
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
  stockHolds: StockHoldRepository
  photos: PhotoRepository
}
