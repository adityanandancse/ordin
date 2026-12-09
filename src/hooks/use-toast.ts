import { useSyncExternalStore } from 'react'

export type ToastVariant = 'default' | 'destructive' | 'success'

export interface Toast {
  id: string
  title: string
  description?: string
  variant: ToastVariant
}

type Listener = () => void

const listeners = new Set<Listener>()
let toasts: Toast[] = []

function emit() {
  for (const l of listeners) l()
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot(): Toast[] {
  return toasts
}

/** Server snapshot is always empty — toasts are client-only. */
function getServerSnapshot(): Toast[] {
  return EMPTY
}
const EMPTY: Toast[] = []

function genId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `toast-${Date.now()}`
}

/** Imperatively show a toast from anywhere (e.g. mutation error handlers). */
export function toast(input: {
  title: string
  description?: string
  variant?: ToastVariant
  durationMs?: number
}): string {
  const id = genId()
  const next: Toast = {
    id,
    title: input.title,
    description: input.description,
    variant: input.variant ?? 'default',
  }
  toasts = [...toasts, next]
  emit()
  const duration = input.durationMs ?? 5000
  if (typeof window !== 'undefined' && duration > 0) {
    window.setTimeout(() => dismissToast(id), duration)
  }
  return id
}

export function dismissToast(id: string): void {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

/** Subscribe a component to the toast list. */
export function useToasts(): Toast[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/**
 * Convenience for the common optimistic-concurrency case: show the standard
 * "changed on another screen" message when a ConflictError is caught.
 */
export function toastConflict(): void {
  toast({
    title: 'Changed on another screen — reload',
    description: 'This record was updated elsewhere. Reload to see the latest.',
    variant: 'destructive',
  })
}
