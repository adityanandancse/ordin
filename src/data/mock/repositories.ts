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
import { defaultModulesFor } from '@/domain'
import type {
  ArticleRepository,
  ContactRepository,
  GodownRepository,
  PhotoRepository,
  Repositories,
  RetailOrderRepository,
  RollRepository,
  TenantRepository,
  UserRepository,
  WholesaleOrderRepository,
  WriteRepository,
} from '../repositories'
import { ConflictError, NotFoundError } from '../errors'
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
 * Rolls (idempotent stock mutations)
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
  async inward(tenantId, input: NewEntity<Roll>, requestId) {
    // Idempotency: a repeated requestId returns the already-created roll.
    const seenId = store.data.processedRequests[requestId]
    if (seenId) {
      const existing = store.data.rolls.find((r) => r.id === seenId)
      if (existing) return existing
    }
    const ts = now()
    const roll: Roll = {
      ...input,
      id: genId('roll'),
      tenantId,
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    }
    store.commit((db) => {
      db.rolls.push(roll)
      db.processedRequests[requestId] = roll.id
    })
    emit(tenantId, 'roll', roll.id, 'created')
    return roll
  },
  async setStatus(tenantId, id, status: RollStatus, expectedVersion, requestId) {
    // Idempotency: replaying the same scan is a no-op that returns the roll.
    if (store.data.processedRequests[requestId]) {
      const existing = store.data.rolls.find(
        (r) => r.id === id && r.tenantId === tenantId,
      )
      if (existing) return existing
    }
    const updated = store.commit((db) => {
      const idx = db.rolls.findIndex((r) => r.id === id && r.tenantId === tenantId)
      if (idx === -1) throw new NotFoundError('roll', id)
      const existing = db.rolls[idx]!
      if (existing.version !== expectedVersion) {
        throw new ConflictError('roll', id, expectedVersion, existing.version)
      }
      const next: Roll = {
        ...existing,
        status,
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
  articles: makeWriteRepo<Article>(
    'article',
    'article',
    (db) => db.articles,
  ) as ArticleRepository,
  rolls: rollRepository,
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
