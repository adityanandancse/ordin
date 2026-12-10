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
  OrderEvent,
  OrderEventType,
  Photo,
  RetailOrder,
  Roll,
  RollMovement,
  StockHold,
  Tenant,
  User,
  WholesaleOrder,
  WholesaleOrderInput,
  WholesaleOrderLine,
} from '@/domain'
import { defaultModulesFor, rollAvailable, summarizeMovements } from '@/domain'
import { normalizeArticleNo } from '@/lib/article-code'
import type {
  ArticleRepository,
  ContactRepository,
  GodownRepository,
  InwardRepository,
  PhotoRepository,
  Repositories,
  RetailOrderRepository,
  RollRepository,
  StockHoldRepository,
  TenantRepository,
  UserRepository,
  WholesaleOrderRepository,
  WriteRepository,
} from '../repositories'
import { ConflictError, NotFoundError, ValidationError } from '../errors'
import { eventBus } from '../events'
import type { EventAction, EventEntity } from '../events'
import type { Database } from './store'
import { now, store } from './store'

function genId(prefix: string): string {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.floor(Number.MAX_SAFE_INTEGER)}`
  return `${prefix}-${uuid}`
}

function emit(tenantId: ID, entity: EventEntity, id: ID, action: EventAction) {
  eventBus.publish(tenantId, { entity, id, action })
}

/** Mint the next tenant-scoped sequential roll code (R-000001, R-000002…). */
function mintRollCode(db: Database, tenantId: ID): string {
  const next = (db.rollSeq[tenantId] ?? 0) + 1
  db.rollSeq[tenantId] = next
  return `R-${String(next).padStart(6, '0')}`
}

/** YYYYMMDD (UTC) of an ISO timestamp, used in order refs. */
function yyyymmdd(iso: string): string {
  const d = new Date(iso)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

/**
 * Mint the next tenant-scoped, per-day order ref: SO + YYYYMMDD + 3-digit
 * daily counter, e.g. "SO20261209001". The counter resets each day.
 */
function mintOrderRef(db: Database, tenantId: ID, orderDate: string): string {
  const datePart = yyyymmdd(orderDate)
  const key = `${tenantId}:${datePart}`
  const next = (db.orderSeq[key] ?? 0) + 1
  db.orderSeq[key] = next
  return `SO${datePart}${String(next).padStart(3, '0')}`
}

/** Build persisted order lines, preserving/assigning never-renumbered s_no. */
function buildOrderLines(input: WholesaleOrderInput): WholesaleOrderLine[] {
  let maxS = 0
  for (const li of input.lines) if (li.sNo && li.sNo > maxS) maxS = li.sNo
  return input.lines.map((li) => ({
    id: li.id ?? genId('wol'),
    sNo: li.sNo ?? (maxS += 1),
    articleId: li.articleId,
    qty: li.qty,
    unit: li.unit,
    rate: li.rate,
    discountPercent: li.discountPercent,
    remarks: li.remarks,
  }))
}

/** A timeline event stamped now. */
function orderEvent(type: OrderEventType, actor: OrderActor, note?: string): OrderEvent {
  return {
    id: genId('ev'),
    type,
    at: now(),
    byUserId: actor.userId,
    byName: actor.name,
    note,
  }
}

/** Create one article-level (open) hold per order line. Mutates `db`. */
function createOpenHolds(
  db: Database,
  tenantId: ID,
  order: WholesaleOrder,
): StockHold[] {
  const ts = now()
  return order.lines.map((line) => {
    const hold: StockHold = {
      id: genId('hold'),
      tenantId,
      orderId: order.id,
      orderRef: order.ref,
      lineId: line.id,
      articleId: line.articleId,
      godownId: order.godownId,
      qty: line.qty,
      status: 'open',
      allocations: [],
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    }
    db.stockHolds.push(hold)
    return hold
  })
}

/** Append a movement to a roll in place, recomputing derived qtys/status. */
function appendRollMovement(
  db: Database,
  tenantId: ID,
  rollId: ID,
  movement: Omit<RollMovement, 'id'>,
): Roll | null {
  const idx = db.rolls.findIndex((r) => r.id === rollId && r.tenantId === tenantId)
  if (idx === -1) return null
  const existing = db.rolls[idx]!
  const movements = [...existing.movements, { ...movement, id: genId('mv') }]
  const derived = summarizeMovements(existing.receivedQty, movements)
  const next: Roll = {
    ...existing,
    movements,
    ...derived,
    version: existing.version + 1,
    updatedAt: now(),
  }
  db.rolls[idx] = next
  return next
}

/**
 * Release every active (open/allocated) hold for an order. Allocated holds
 * write `release` movements back to their rolls. Mutates `db`; returns the
 * holds and rolls affected so the caller can publish events.
 */
function releaseHoldsForOrder(
  db: Database,
  tenantId: ID,
  order: WholesaleOrder,
): { holds: StockHold[]; rolls: Roll[] } {
  const holds: StockHold[] = []
  const rolls: Roll[] = []
  for (const hold of db.stockHolds) {
    if (hold.tenantId !== tenantId || hold.orderId !== order.id) continue
    if (hold.status !== 'open' && hold.status !== 'allocated') continue
    if (hold.status === 'allocated') {
      for (const alloc of hold.allocations) {
        const roll = appendRollMovement(db, tenantId, alloc.rollId, {
          type: 'release',
          qty: alloc.qty,
          at: now(),
          note: `Released ${order.ref}`,
        })
        if (roll) rolls.push(roll)
      }
    }
    hold.status = 'released'
    hold.version += 1
    hold.updatedAt = now()
    holds.push(hold)
  }
  return { holds, rolls }
}

function assertReason(reason: string): string {
  const trimmed = reason.trim()
  if (trimmed.length < 3) {
    throw new ValidationError('A reason of at least 3 characters is required.', 'reason')
  }
  return trimmed
}

/**
 * Generic read/write repository over one collection in the mock database.
 * Handles tenant scoping, optimistic-concurrency version checks and events.
 */
function makeWriteRepo<T extends Auditable>(
  entity: EventEntity,
  idPrefix: string,
  select: (db: Database) => T[],
): WriteRepository<T> {
  return {
    async list(tenantId) {
      return select(store.data).filter((r) => r.tenantId === tenantId)
    },
    async get(tenantId, id) {
      return (
        select(store.data).find((r) => r.id === id && r.tenantId === tenantId) ??
        null
      )
    },
    async create(tenantId, input) {
      const ts = now()
      const record = {
        ...(input as object),
        id: genId(idPrefix),
        tenantId,
        version: 1,
        createdAt: ts,
        updatedAt: ts,
      } as T
      store.commit((db) => select(db).push(record))
      emit(tenantId, entity, record.id, 'created')
      return record
    },
    async update(tenantId, id, patch, expectedVersion) {
      const record = store.commit((db) => {
        const coll = select(db)
        const idx = coll.findIndex((r) => r.id === id && r.tenantId === tenantId)
        if (idx === -1) throw new NotFoundError(entity, id)
        const existing = coll[idx]!
        if (existing.version !== expectedVersion) {
          throw new ConflictError(entity, id, expectedVersion, existing.version)
        }
        const updated = {
          ...existing,
          ...(patch as object),
          id: existing.id,
          tenantId: existing.tenantId,
          version: existing.version + 1,
          createdAt: existing.createdAt,
          updatedAt: now(),
        } as T
        coll[idx] = updated
        return updated
      })
      emit(tenantId, entity, id, 'updated')
      return record
    },
    async remove(tenantId, id) {
      store.commit((db) => {
        const coll = select(db)
        const idx = coll.findIndex((r) => r.id === id && r.tenantId === tenantId)
        if (idx !== -1) coll.splice(idx, 1)
      })
      emit(tenantId, entity, id, 'deleted')
    },
  }
}

/* ------------------------------------------------------------------ *
 * Tenants (not tenant-scoped)
 * ------------------------------------------------------------------ */
const tenantRepository: TenantRepository = {
  async list() {
    return [...store.data.tenants]
  },
  async get(id) {
    return store.data.tenants.find((t) => t.id === id) ?? null
  },
  async create(input: { name: string; businessType: BusinessType; city?: string }) {
    const ts = now()
    const id = genId('tenant')
    const tenant: Tenant = {
      id,
      // A tenant is its own scope, so tenantId mirrors its id.
      tenantId: id,
      name: input.name,
      businessType: input.businessType,
      modules: defaultModulesFor(input.businessType),
      city: input.city,
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    }
    store.commit((db) => db.tenants.push(tenant))
    emit(tenant.id, 'tenant', tenant.id, 'created')
    return tenant
  },
  async update(id, patch, expectedVersion) {
    const updated = store.commit((db) => {
      const idx = db.tenants.findIndex((t) => t.id === id)
      if (idx === -1) throw new NotFoundError('tenant', id)
      const existing = db.tenants[idx]!
      if (existing.version !== expectedVersion) {
        throw new ConflictError('tenant', id, expectedVersion, existing.version)
      }
      const next: Tenant = {
        ...existing,
        ...patch,
        version: existing.version + 1,
        updatedAt: now(),
      }
      db.tenants[idx] = next
      return next
    })
    emit(id, 'tenant', id, 'updated')
    return updated
  },
}

/* ------------------------------------------------------------------ *
 * Articles (normalised, tenant-unique article number)
 * ------------------------------------------------------------------ */
function assertUniqueCode(
  db: Database,
  tenantId: ID,
  code: string,
  exceptId?: ID,
) {
  const clash = db.articles.find(
    (a) => a.tenantId === tenantId && a.code === code && a.id !== exceptId,
  )
  if (clash) {
    throw new ValidationError(
      `Article No "${code}" already exists in this tenant.`,
      'code',
    )
  }
}

const articleRepository: ArticleRepository = {
  async list(tenantId) {
    return store.data.articles.filter((a) => a.tenantId === tenantId)
  },
  async get(tenantId, id) {
    return (
      store.data.articles.find((a) => a.id === id && a.tenantId === tenantId) ??
      null
    )
  },
  async create(tenantId, input: NewEntity<Article>) {
    const code = normalizeArticleNo(input.code)
    const record = store.commit((db) => {
      assertUniqueCode(db, tenantId, code)
      const ts = now()
      const article: Article = {
        ...input,
        code,
        id: genId('article'),
        tenantId,
        version: 1,
        createdAt: ts,
        updatedAt: ts,
      }
      db.articles.push(article)
      return article
    })
    emit(tenantId, 'article', record.id, 'created')
    return record
  },
  async update(tenantId, id, patch: EntityPatch<Article>, expectedVersion) {
    const nextCode =
      patch.code !== undefined ? normalizeArticleNo(patch.code) : undefined
    const record = store.commit((db) => {
      const idx = db.articles.findIndex(
        (a) => a.id === id && a.tenantId === tenantId,
      )
      if (idx === -1) throw new NotFoundError('article', id)
      const existing = db.articles[idx]!
      if (existing.version !== expectedVersion) {
        throw new ConflictError('article', id, expectedVersion, existing.version)
      }
      if (nextCode !== undefined) assertUniqueCode(db, tenantId, nextCode, id)
      const updated: Article = {
        ...existing,
        ...patch,
        code: nextCode ?? existing.code,
        version: existing.version + 1,
        updatedAt: now(),
      }
      db.articles[idx] = updated
      return updated
    })
    emit(tenantId, 'article', id, 'updated')
    return record
  },
  async remove(tenantId, id) {
    store.commit((db) => {
      const idx = db.articles.findIndex(
        (a) => a.id === id && a.tenantId === tenantId,
      )
      if (idx !== -1) db.articles.splice(idx, 1)
    })
    emit(tenantId, 'article', id, 'deleted')
  },
}

/* ------------------------------------------------------------------ *
 * Rolls (append-only movement history)
 * ------------------------------------------------------------------ */
const rollRepository: RollRepository = {
  async list(tenantId) {
    return store.data.rolls.filter((r) => r.tenantId === tenantId)
  },
  async get(tenantId, id) {
    return (
      store.data.rolls.find((r) => r.id === id && r.tenantId === tenantId) ?? null
    )
  },
  async getByCode(tenantId, rollCode) {
    const code = rollCode.trim().toUpperCase()
    return (
      store.data.rolls.find(
        (r) => r.tenantId === tenantId && r.rollCode.toUpperCase() === code,
      ) ?? null
    )
  },
  async addMovement(tenantId, id, movement, expectedVersion, requestId) {
    // Idempotency: replaying the same movement returns the current roll.
    if (store.data.processedRequests[requestId]) {
      const existing = store.data.rolls.find(
        (r) => r.id === id && r.tenantId === tenantId,
      )
      if (existing) return existing
    }
    const updated = store.commit((db) => {
      const idx = db.rolls.findIndex(
        (r) => r.id === id && r.tenantId === tenantId,
      )
      if (idx === -1) throw new NotFoundError('roll', id)
      const existing = db.rolls[idx]!
      if (existing.version !== expectedVersion) {
        throw new ConflictError('roll', id, expectedVersion, existing.version)
      }
      const entry: RollMovement = { ...movement, id: genId('mv') }
      const movements = [...existing.movements, entry]
      const derived = summarizeMovements(existing.receivedQty, movements)
      const next: Roll = {
        ...existing,
        movements,
        ...derived,
        godownId:
          entry.type === 'transfer' && entry.toGodownId
            ? entry.toGodownId
            : existing.godownId,
        version: existing.version + 1,
        updatedAt: now(),
      }
      db.rolls[idx] = next
      db.processedRequests[requestId] = id
      return next
    })
    emit(tenantId, 'roll', id, 'updated')
    return updated
  },
  async update(tenantId, id, patch: EntityPatch<Roll>, expectedVersion) {
    const updated = store.commit((db) => {
      const idx = db.rolls.findIndex((r) => r.id === id && r.tenantId === tenantId)
      if (idx === -1) throw new NotFoundError('roll', id)
      const existing = db.rolls[idx]!
      if (existing.version !== expectedVersion) {
        throw new ConflictError('roll', id, expectedVersion, existing.version)
      }
      const next: Roll = {
        ...existing,
        ...patch,
        version: existing.version + 1,
        updatedAt: now(),
      }
      db.rolls[idx] = next
      return next
    })
    emit(tenantId, 'roll', id, 'updated')
    return updated
  },
  async remove(tenantId, id) {
    store.commit((db) => {
      const idx = db.rolls.findIndex((r) => r.id === id && r.tenantId === tenantId)
      if (idx !== -1) db.rolls.splice(idx, 1)
    })
    emit(tenantId, 'roll', id, 'deleted')
  },
}

/* ------------------------------------------------------------------ *
 * Inward (batch: one challan -> one Inward + N Rolls, idempotent)
 * ------------------------------------------------------------------ */
const inwardRepository: InwardRepository = {
  async list(tenantId) {
    return store.data.inwards.filter((i) => i.tenantId === tenantId)
  },
  async get(tenantId, id) {
    return (
      store.data.inwards.find((i) => i.id === id && i.tenantId === tenantId) ??
      null
    )
  },
  async receive(tenantId, input: InwardInput, requestId): Promise<InwardResult> {
    // Idempotency: a repeated requestId returns the already-created inward.
    const seenId = store.data.processedRequests[requestId]
    if (seenId) {
      const existing = store.data.inwards.find(
        (i) => i.id === seenId && i.tenantId === tenantId,
      )
      if (existing) return { inward: existing, rollIds: existing.rollIds }
    }

    const result = store.commit((db) => {
      const ts = now()
      const inwardId = genId('inward')
      const createdRolls: Roll[] = []

      for (const line of input.lines) {
        for (const qty of line.rollQtys) {
          const movements: RollMovement[] = [
            {
              id: genId('mv'),
              type: 'inward',
              qty,
              at: input.date,
              note: input.supplierChallanNo
                ? `Challan ${input.supplierChallanNo}`
                : undefined,
            },
          ]
          const derived = summarizeMovements(qty, movements)
          const roll: Roll = {
            id: genId('roll'),
            tenantId,
            rollCode: mintRollCode(db, tenantId),
            articleId: line.articleId,
            godownId: input.godownId,
            unit: line.unit,
            receivedQty: qty,
            ...derived,
            inwardDate: input.date,
            inwardId,
            movements,
            version: 1,
            createdAt: ts,
            updatedAt: ts,
          }
          db.rolls.push(roll)
          createdRolls.push(roll)
        }
      }

      const inward: Inward = {
        id: inwardId,
        tenantId,
        supplierId: input.supplierId,
        supplierChallanNo: input.supplierChallanNo,
        date: input.date,
        godownId: input.godownId,
        lines: input.lines,
        rollIds: createdRolls.map((r) => r.id),
        version: 1,
        createdAt: ts,
        updatedAt: ts,
      }
      db.inwards.push(inward)
      db.processedRequests[requestId] = inwardId
      return { inward, rolls: createdRolls }
    })

    // Publish after the mutation: the inward itself, then each new roll.
    emit(tenantId, 'inward', result.inward.id, 'created')
    for (const roll of result.rolls) emit(tenantId, 'roll', roll.id, 'created')
    return { inward: result.inward, rollIds: result.inward.rollIds }
  },
}

/* ------------------------------------------------------------------ *
 * Stock holds (read-only; written via the wholesale-order repository)
 * ------------------------------------------------------------------ */
const stockHoldRepository: StockHoldRepository = {
  async list(tenantId) {
    return store.data.stockHolds.filter((h) => h.tenantId === tenantId)
  },
  async get(tenantId, id) {
    return (
      store.data.stockHolds.find((h) => h.id === id && h.tenantId === tenantId) ??
      null
    )
  },
}

/* ------------------------------------------------------------------ *
 * Wholesale orders (orchestrates order + holds + roll movements)
 * ------------------------------------------------------------------ */
function findOrder(db: Database, tenantId: ID, id: ID): WholesaleOrder {
  const order = db.wholesaleOrders.find(
    (o) => o.id === id && o.tenantId === tenantId,
  )
  if (!order) throw new NotFoundError('wholesaleOrder', id)
  return order
}

function assertVersion(order: WholesaleOrder, expectedVersion: number) {
  if (order.version !== expectedVersion) {
    throw new ConflictError(
      'wholesaleOrder',
      order.id,
      expectedVersion,
      order.version,
    )
  }
}

/** Events to publish after a committed order mutation. */
interface OrderCommitResult {
  order: WholesaleOrder
  holds: StockHold[]
  rolls: Roll[]
  replay: boolean
}

/** Publish the order + any hold/roll changes produced by a committed op. */
function emitOrderResult(tenantId: ID, result: OrderCommitResult, created = false) {
  if (result.replay) return
  emit(tenantId, 'wholesaleOrder', result.order.id, created ? 'created' : 'updated')
  for (const hold of result.holds) {
    emit(tenantId, 'stockHold', hold.id, hold.version === 1 ? 'created' : 'updated')
  }
  for (const roll of result.rolls) emit(tenantId, 'roll', roll.id, 'updated')
}

const wholesaleOrderRepository: WholesaleOrderRepository = {
  async list(tenantId) {
    return store.data.wholesaleOrders.filter((o) => o.tenantId === tenantId)
  },
  async get(tenantId, id) {
    return (
      store.data.wholesaleOrders.find(
        (o) => o.id === id && o.tenantId === tenantId,
      ) ?? null
    )
  },

  async create(tenantId, input, actor, opts) {
    const { submit, requestId } = opts
    const result = store.commit<OrderCommitResult>((db) => {
      if (submit && requestId && db.processedRequests[requestId]) {
        const seen = db.wholesaleOrders.find(
          (o) => o.id === db.processedRequests[requestId] && o.tenantId === tenantId,
        )
        if (seen) return { order: seen, holds: [], rolls: [], replay: true }
      }
      const ts = now()
      const order: WholesaleOrder = {
        id: genId('wo'),
        tenantId,
        ref: mintOrderRef(db, tenantId, input.orderDate),
        customerId: input.customerId,
        orderDate: input.orderDate,
        godownId: input.godownId,
        salesmanId: input.salesmanId,
        salesmanName: input.salesmanName,
        remarks: input.remarks,
        status: submit ? 'pending_approval' : 'draft',
        lines: buildOrderLines(input),
        timeline: [orderEvent('created', actor)],
        version: 1,
        createdAt: ts,
        updatedAt: ts,
      }
      if (submit) order.timeline.push(orderEvent('submitted', actor))
      db.wholesaleOrders.push(order)
      let holds: StockHold[] = []
      if (submit) {
        holds = createOpenHolds(db, tenantId, order)
        if (requestId) db.processedRequests[requestId] = order.id
      }
      return { order, holds, rolls: [], replay: false }
    })
    emitOrderResult(tenantId, result, true)
    return result.order
  },

  async saveDraft(tenantId, id, input, expectedVersion, actor) {
    const result = store.commit<OrderCommitResult>((db) => {
      const order = findOrder(db, tenantId, id)
      assertVersion(order, expectedVersion)
      if (order.status !== 'draft') {
        throw new ValidationError('Only drafts can be edited this way.')
      }
      order.customerId = input.customerId
      order.orderDate = input.orderDate
      order.godownId = input.godownId
      order.salesmanId = input.salesmanId
      order.salesmanName = input.salesmanName
      order.remarks = input.remarks
      order.lines = buildOrderLines({ ...input, lines: input.lines })
      order.timeline = [...order.timeline, orderEvent('edited', actor)]
      order.version += 1
      order.updatedAt = now()
      return { order, holds: [], rolls: [], replay: false }
    })
    emitOrderResult(tenantId, result)
    return result.order
  },

  async submit(tenantId, id, expectedVersion, actor, requestId) {
    const result = store.commit<OrderCommitResult>((db) => {
      if (db.processedRequests[requestId]) {
        return { order: findOrder(db, tenantId, id), holds: [], rolls: [], replay: true }
      }
      const order = findOrder(db, tenantId, id)
      assertVersion(order, expectedVersion)
      if (order.status !== 'draft') {
        throw new ValidationError('Only drafts can be submitted.')
      }
      order.status = 'pending_approval'
      order.timeline = [...order.timeline, orderEvent('submitted', actor)]
      order.version += 1
      order.updatedAt = now()
      const holds = createOpenHolds(db, tenantId, order)
      db.processedRequests[requestId] = order.id
      return { order, holds, rolls: [], replay: false }
    })
    emitOrderResult(tenantId, result)
    return result.order
  },

  async editPending(tenantId, id, input, expectedVersion, actor, requestId) {
    const result = store.commit<OrderCommitResult>((db) => {
      if (db.processedRequests[requestId]) {
        return { order: findOrder(db, tenantId, id), holds: [], rolls: [], replay: true }
      }
      const order = findOrder(db, tenantId, id)
      assertVersion(order, expectedVersion)
      if (order.status !== 'pending_approval') {
        throw new ValidationError('Only pending orders can be edited this way.')
      }
      // Re-sync holds: release the old open holds, then re-create to match.
      const released = releaseHoldsForOrder(db, tenantId, order)
      order.customerId = input.customerId
      order.orderDate = input.orderDate
      order.godownId = input.godownId
      order.salesmanId = input.salesmanId
      order.salesmanName = input.salesmanName
      order.remarks = input.remarks
      order.lines = buildOrderLines(input)
      order.timeline = [...order.timeline, orderEvent('edited', actor)]
      order.version += 1
      order.updatedAt = now()
      const fresh = createOpenHolds(db, tenantId, order)
      db.processedRequests[requestId] = order.id
      return {
        order,
        holds: [...released.holds, ...fresh],
        rolls: released.rolls,
        replay: false,
      }
    })
    emitOrderResult(tenantId, result)
    return result.order
  },

  async approve(tenantId, id, expectedVersion, allocations, actor, requestId) {
    const result = store.commit<OrderCommitResult>((db) => {
      if (db.processedRequests[requestId]) {
        return { order: findOrder(db, tenantId, id), holds: [], rolls: [], replay: true }
      }
      const order = findOrder(db, tenantId, id)
      assertVersion(order, expectedVersion)
      if (order.status !== 'pending_approval') {
        throw new ValidationError('Only pending orders can be approved.')
      }

      // Validate per line (must be fully allocated) and per roll (no overdraw).
      const perRoll = new Map<ID, number>()
      for (const line of order.lines) {
        const forLine = allocations.filter((a) => a.lineId === line.id)
        const total = forLine.reduce((s, a) => s + a.qty, 0)
        if (total !== line.qty) {
          throw new ValidationError(
            `Line ${line.sNo} allocation (${total}) must equal its quantity (${line.qty}).`,
          )
        }
        for (const a of forLine) {
          if (a.qty <= 0) continue
          const roll = db.rolls.find((r) => r.id === a.rollId && r.tenantId === tenantId)
          if (!roll) throw new NotFoundError('roll', a.rollId)
          if (roll.godownId !== order.godownId) {
            throw new ValidationError(`Roll ${roll.rollCode} is not in the order godown.`)
          }
          if (roll.articleId !== line.articleId) {
            throw new ValidationError(`Roll ${roll.rollCode} is a different article.`)
          }
          perRoll.set(a.rollId, (perRoll.get(a.rollId) ?? 0) + a.qty)
        }
      }
      for (const [rollId, qty] of perRoll) {
        const roll = db.rolls.find((r) => r.id === rollId && r.tenantId === tenantId)!
        if (qty > rollAvailable(roll)) {
          throw new ValidationError(
            `Roll ${roll.rollCode} is over-allocated (${qty} > ${rollAvailable(roll)} available).`,
          )
        }
      }

      // Apply: write hold movements to rolls, pin holds to those rolls.
      const touchedRolls: Roll[] = []
      for (const a of allocations) {
        if (a.qty <= 0) continue
        const roll = appendRollMovement(db, tenantId, a.rollId, {
          type: 'hold',
          qty: a.qty,
          at: now(),
          note: `Allocated to ${order.ref}`,
        })
        if (roll) touchedRolls.push(roll)
      }
      const changedHolds: StockHold[] = []
      for (const line of order.lines) {
        const hold = db.stockHolds.find(
          (h) =>
            h.tenantId === tenantId &&
            h.orderId === order.id &&
            h.lineId === line.id &&
            h.status === 'open',
        )
        if (!hold) continue
        hold.allocations = allocations
          .filter((a) => a.lineId === line.id && a.qty > 0)
          .map((a) => ({ rollId: a.rollId, qty: a.qty }))
        hold.status = 'allocated'
        hold.version += 1
        hold.updatedAt = now()
        changedHolds.push(hold)
      }

      order.status = 'approved'
      order.timeline = [...order.timeline, orderEvent('approved', actor)]
      order.version += 1
      order.updatedAt = now()
      db.processedRequests[requestId] = order.id
      return { order, holds: changedHolds, rolls: touchedRolls, replay: false }
    })
    emitOrderResult(tenantId, result)
    return result.order
  },

  async reject(tenantId, id, expectedVersion, reason, actor, requestId) {
    const note = assertReason(reason)
    const result = store.commit<OrderCommitResult>((db) => {
      if (db.processedRequests[requestId]) {
        return { order: findOrder(db, tenantId, id), holds: [], rolls: [], replay: true }
      }
      const order = findOrder(db, tenantId, id)
      assertVersion(order, expectedVersion)
      if (order.status !== 'pending_approval') {
        throw new ValidationError('Only pending orders can be rejected.')
      }
      const released = releaseHoldsForOrder(db, tenantId, order)
      order.status = 'rejected'
      order.timeline = [...order.timeline, orderEvent('rejected', actor, note)]
      order.version += 1
      order.updatedAt = now()
      db.processedRequests[requestId] = order.id
      return { order, holds: released.holds, rolls: released.rolls, replay: false }
    })
    emitOrderResult(tenantId, result)
    return result.order
  },

  async cancel(tenantId, id, expectedVersion, reason, actor, requestId) {
    const note = assertReason(reason)
    const result = store.commit<OrderCommitResult>((db) => {
      if (db.processedRequests[requestId]) {
        return { order: findOrder(db, tenantId, id), holds: [], rolls: [], replay: true }
      }
      const order = findOrder(db, tenantId, id)
      assertVersion(order, expectedVersion)
      if (order.status === 'cancelled' || order.status === 'rejected') {
        throw new ValidationError('This order is already closed.')
      }
      const released = releaseHoldsForOrder(db, tenantId, order)
      order.status = 'cancelled'
      order.timeline = [...order.timeline, orderEvent('cancelled', actor, note)]
      order.version += 1
      order.updatedAt = now()
      db.processedRequests[requestId] = order.id
      return { order, holds: released.holds, rolls: released.rolls, replay: false }
    })
    emitOrderResult(tenantId, result)
    return result.order
  },
}

/* ------------------------------------------------------------------ *
 * Assembled registry
 * ------------------------------------------------------------------ */
export const mockRepositories: Repositories = {
  tenants: tenantRepository,
  users: makeWriteRepo<User>('user', 'user', (db) => db.users) as UserRepository,
  contacts: makeWriteRepo<Contact>(
    'contact',
    'contact',
    (db) => db.contacts,
  ) as ContactRepository,
  godowns: makeWriteRepo<Godown>(
    'godown',
    'godown',
    (db) => db.godowns,
  ) as GodownRepository,
  articles: articleRepository,
  rolls: rollRepository,
  inwards: inwardRepository,
  wholesaleOrders: wholesaleOrderRepository,
  retailOrders: makeWriteRepo<RetailOrder>(
    'retailOrder',
    'ro',
    (db) => db.retailOrders,
  ) as RetailOrderRepository,
  stockHolds: stockHoldRepository,
  photos: makeWriteRepo<Photo>(
    'photo',
    'photo',
    (db) => db.photos,
  ) as PhotoRepository,
}
