import { Menu } from 'lucide-react'
import { Link, useNavigate } from '@tanstack/react-router'
import type { Role } from '@/domain'
import { ALL_ROLES, ROLE_LABELS } from '@/domain'
import { BRAND } from '@/config/brand'
import { useSession } from '@/context/session'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'

/**
 * Top bar: brand, mobile menu trigger, demo tenant switcher and fake
 * user/role switcher. All controls are native/clickable — usable with
 * mouse, touch and keyboard alike.
 */
/** Sentinel value for the "+ New company" option in the tenant switcher. */
const NEW_COMPANY = '__new_company__'

export function AppTopbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const { tenants, tenantId, setTenantId, role, setRole, user } = useSession()
  const navigate = useNavigate()

  const onTenantChange = (value: string) => {
    if (value === NEW_COMPANY) {
      void navigate({ to: '/signup' })
      return
    }
    setTenantId(value)
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-4">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenSidebar}
        aria-label="Open navigation menu"
      >
        <Menu />
      </Button>

      <Link to="/dashboard" className="flex items-center gap-2 font-semibold">
        <span className="grid size-7 place-items-center rounded-md bg-primary text-sm text-primary-foreground">
          {BRAND.APP_NAME.charAt(0)}
        </span>
        <span className="hidden sm:inline">{BRAND.APP_NAME}</span>
      </Link>

      <div className="ml-auto flex items-center gap-2">
        <Select
          aria-label="Switch demo tenant"
          value={tenantId ?? ''}
          onChange={(e) => onTenantChange(e.target.value)}
          className="max-w-[10rem] sm:max-w-[14rem]"
        >
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <option value={NEW_COMPANY}>+ New company</option>
        </Select>

        <Select
          aria-label="Switch role"
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
          className="hidden max-w-[10rem] sm:block"
        >
          {ALL_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>

        <div className="hidden text-right text-xs leading-tight md:block">
          <p className="font-medium">{user?.name ?? '—'}</p>
          <p className="text-muted-foreground">{ROLE_LABELS[role]}</p>
        </div>
      </div>
    </header>
  )
}
