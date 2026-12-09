import type { Auditable } from './common'

/**
 * Operational roles inside a tenant. The fake user/role switcher in the
 * top bar cycles through these to preview permission-shaped UI.
 */
export type Role =
  | 'owner'
  | 'manager'
  | 'salesman'
  | 'godown'
  | 'accounts'
  | 'counter'
  | 'tailor'

export const ALL_ROLES: readonly Role[] = [
  'owner',
  'manager',
  'salesman',
  'godown',
  'accounts',
  'counter',
  'tailor',
] as const

/** Human-friendly labels for roles. */
export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  manager: 'Manager',
  salesman: 'Salesman',
  godown: 'Godown',
  accounts: 'Accounts',
  counter: 'Counter staff',
  tailor: 'Tailor',
}

export interface User extends Auditable {
  name: string
  role: Role
  email?: string
  phone?: string
}
