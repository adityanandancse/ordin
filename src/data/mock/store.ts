import type {
  Article,
  Contact,
  Godown,
  Inward,
  Photo,
  RetailOrder,
  Roll,
  StockHold,
  Tenant,
  User,
  WholesaleOrder,
} from '@/domain'
import { buildSeed } from '../seed'

/** The entire mock database shape, persisted as one JSON blob. */
export interface Database {
  tenants: Tenant[]
  users: User[]
  contacts: Contact[]
  godowns: Godown[]
  articles: Article[]
  rolls: Roll[]
  inwards: Inward[]
  wholesaleOrders: WholesaleOrder[]
  retailOrders: RetailOrder[]
  stockHolds: StockHold[]
  photos: Photo[]
  /** requestId -> affected entity id(s), for idempotent stock mutations. */
  processedRequests: Record<string, string>
  /** tenantId -> last roll sequence number used, for roll-code minting. */
  rollSeq: Record<string, number>
  /** `${tenantId}:${YYYYMMDD}` -> last daily order counter, for SO refs. */
  orderSeq: Record<string, number>
}

// Bumped when the seed/database shape changes, so stale localStorage reseeds.
const STORAGE_KEY = 'ordin:mock-db:v3'

/** Read the database from localStorage, swallowing any access/parse errors. */
function loadFromStorage(): Database | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as Database
  } catch {
    return null
  }
}

/** Persist the database to localStorage, swallowing any access errors. */
function saveToStorage(db: Database): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
  } catch {
    // Quota exceeded / private mode / SSR — keep running from memory only.
  }
}

/**
 * Singleton in-memory store, hydrated from localStorage when available and
 * seeded on first run. The mock repositories are the only code that touches
 * this; everything above goes through repository interfaces.
 */
class MockStore {
  private db: Database

  constructor() {
    this.db = loadFromStorage() ?? buildSeed()
    // Persist the seed on first run so a second tab shares it.
    saveToStorage(this.db)
  }

  /** Current database (read-only usage expected). */
  get data(): Database {
    return this.db
  }

  /** Apply a mutation and persist. */
  commit<T>(mutator: (db: Database) => T): T {
    const result = mutator(this.db)
    saveToStorage(this.db)
    return result
  }

  /** Wipe and re-seed — handy for demos. */
  reset(): void {
    this.db = buildSeed()
    saveToStorage(this.db)
  }
}

export const store = new MockStore()

/** Current ISO timestamp. */
export function now(): string {
  return new Date().toISOString()
}
