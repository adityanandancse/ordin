import type { ID } from '@/domain'

/** Domain entities that can emit realtime change events. */
export type EventEntity =
  | 'tenant'
  | 'user'
  | 'contact'
  | 'godown'
  | 'article'
  | 'roll'
  | 'inward'
  | 'wholesaleOrder'
  | 'retailOrder'
  | 'stockHold'
  | 'photo'

export type EventAction = 'created' | 'updated' | 'deleted'

export interface ChangeEvent {
  entity: EventEntity
  id: ID
  action: EventAction
  /** Optional id of the origin, so a tab can ignore its own echoes if needed. */
  origin?: string
}

export type EventHandler = (event: ChangeEvent) => void

/**
 * Realtime event bus abstraction.
 *
 * Screens NEVER subscribe to data directly — only through this bus. The mock
 * implementation uses `BroadcastChannel` so two browser tabs stay in sync.
 * Swap this for Supabase Broadcast later without touching screens.
 */
export interface EventBus {
  publish(tenantId: ID, event: ChangeEvent): void
  /** Returns an unsubscribe function. */
  subscribe(tenantId: ID, handler: EventHandler): () => void
}

/** Unique id for this browser context, used to tag the origin of events. */
const ORIGIN_ID =
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `origin-${Date.now()}`

function channelName(tenantId: ID): string {
  return `ordin:tenant:${tenantId}`
}

/**
 * BroadcastChannel-backed bus. Falls back to an in-memory handler registry
 * when BroadcastChannel is unavailable (SSR / older runtimes), so publish()
 * within a single context still works.
 */
class BroadcastEventBus implements EventBus {
  private channels = new Map<string, BroadcastChannel>()
  private localHandlers = new Map<string, Set<EventHandler>>()

  private getChannel(tenantId: ID): BroadcastChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null
    const key = channelName(tenantId)
    let ch = this.channels.get(key)
    if (!ch) {
      ch = new BroadcastChannel(key)
      this.channels.set(key, ch)
    }
    return ch
  }

  publish(tenantId: ID, event: ChangeEvent): void {
    const payload: ChangeEvent = { ...event, origin: event.origin ?? ORIGIN_ID }
    // Notify same-tab subscribers synchronously (BroadcastChannel does not
    // echo to the posting context).
    this.localHandlers.get(channelName(tenantId))?.forEach((h) => h(payload))
    this.getChannel(tenantId)?.postMessage(payload)
  }

  subscribe(tenantId: ID, handler: EventHandler): () => void {
    const key = channelName(tenantId)

    let set = this.localHandlers.get(key)
    if (!set) {
      set = new Set()
      this.localHandlers.set(key, set)
    }
    set.add(handler)

    const ch = this.getChannel(tenantId)
    const onMessage = (e: MessageEvent) => handler(e.data as ChangeEvent)
    ch?.addEventListener('message', onMessage)

    return () => {
      set?.delete(handler)
      ch?.removeEventListener('message', onMessage)
    }
  }
}

/** The app-wide event bus. Replace the implementation to swap transports. */
export const eventBus: EventBus = new BroadcastEventBus()

export const EVENT_ORIGIN_ID = ORIGIN_ID
