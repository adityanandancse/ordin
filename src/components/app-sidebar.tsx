import { Link } from '@tanstack/react-router'
import { NAV } from '@/config/nav'
import { useSession } from '@/context/session'

/**
 * Sidebar navigation, built entirely from the nav registry and filtered
 * through the active tenant's enabled modules. Sections with no visible
 * items are dropped, so e.g. a retail-only tenant shows no Stock/Wholesale.
 */
export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { hasModule, role } = useSession()

  const sections = NAV.filter((section) => hasModule(section.module))
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          hasModule(item.module) && (!item.roles || item.roles.includes(role)),
      ),
    }))
    .filter((section) => section.items.length > 0)

  return (
    <nav className="flex flex-col gap-6 p-4" aria-label="Primary">
      {sections.map((section) => (
        <div key={section.id}>
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {section.label}
          </p>
          <ul className="space-y-1">
            {section.items.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={onNavigate}
                    className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    activeProps={{
                      className: 'bg-accent font-medium text-accent-foreground',
                    }}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}
