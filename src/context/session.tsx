import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Module, Role, Tenant, User } from '@/domain'
import { qk, repositories } from '@/data'
import { hasModule as hasModuleFor } from '@/lib/modules'

interface SessionContextValue {
  /** Active tenant id (undefined only during initial load). */
  tenantId: string | undefined
  tenant: Tenant | undefined
  tenants: Tenant[]
  setTenantId: (id: string) => void
  /** Active (fake) role for permission-shaped previews. */
  role: Role
  setRole: (role: Role) => void
  /** The seeded user matching the active role, if any. */
  user: User | undefined
  users: User[]
  /** Module gating for the active tenant. */
  hasModule: (module: Module) => boolean
  isLoading: boolean
}

const SessionContext = createContext<SessionContextValue | null>(null)

const LS_TENANT = 'ordin:session:tenantId'
const LS_ROLE = 'ordin:session:role'

function readLS(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
  } catch {
    return null
  }
}
function writeLS(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const tenantsQuery = useQuery({
    queryKey: qk.tenants(),
    queryFn: () => repositories.tenants.list(),
  })
  const tenants = useMemo(() => tenantsQuery.data ?? [], [tenantsQuery.data])

  // Start empty to keep SSR and first client render identical; hydrate from
  // localStorage after mount.
  const [tenantId, setTenantIdState] = useState<string | undefined>(undefined)
  const [role, setRoleState] = useState<Role>('owner')

  useEffect(() => {
    const savedTenant = readLS(LS_TENANT)
    if (savedTenant) setTenantIdState(savedTenant)
    const savedRole = readLS(LS_ROLE)
    if (savedRole) setRoleState(savedRole as Role)
  }, [])

  // Default to the first tenant once the list loads and nothing is selected.
  useEffect(() => {
    if (!tenantId && tenants.length > 0) {
      setTenantIdState(tenants[0]!.id)
    }
  }, [tenantId, tenants])

  const setTenantId = (id: string) => {
    setTenantIdState(id)
    writeLS(LS_TENANT, id)
  }
  const setRole = (nextRole: Role) => {
    setRoleState(nextRole)
    writeLS(LS_ROLE, nextRole)
  }

  const usersQuery = useQuery({
    queryKey: qk.list(tenantId ?? 'none', 'user'),
    queryFn: () => repositories.users.list(tenantId as string),
    enabled: Boolean(tenantId),
  })
  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data])

  const tenant = useMemo(
    () => tenants.find((t) => t.id === tenantId),
    [tenants, tenantId],
  )
  const user = useMemo(
    () => users.find((u) => u.role === role) ?? users[0],
    [users, role],
  )

  const value: SessionContextValue = {
    tenantId,
    tenant,
    tenants,
    setTenantId,
    role,
    setRole,
    user,
    users,
    hasModule: (module) => hasModuleFor(tenant, module),
    isLoading: tenantsQuery.isLoading,
  }

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  )
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) {
    throw new Error('useSession must be used within a SessionProvider')
  }
  return ctx
}
