import type { Repositories } from './repositories'
import { mockRepositories } from './mock/repositories'

/**
 * The active repository registry. Screens import `repositories` (or receive it
 * via `useRepositories`) and never reference the concrete implementation.
 * Swap this single line for a Supabase-backed registry later.
 */
export const repositories: Repositories = mockRepositories

export * from './repositories'
export * from './errors'
export * from './events'
export * from './keys'
