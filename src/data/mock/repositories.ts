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
import { defaultModulesFor, summarizeMovements } from '@/domain'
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
  wholesaleOrders: makeWriteRepo<WholesaleOrder>(
    'wholesaleOrder',
    'wo',
    (db) => db.wholesaleOrders,
  ) as WholesaleOrderRepository,
  retailOrders: makeWriteRepo<RetailOrder>(
    'retailOrder',
    'ro',
    (db) => db.retailOrders,
  ) as RetailOrderRepository,
  photos: makeWriteRepo<Photo>(
    'photo',
    'photo',
    (db) => db.photos,
  ) as PhotoRepository,
}
