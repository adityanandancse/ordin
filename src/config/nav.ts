import {
  Boxes,
  CheckCheck,
  Clock,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LayoutGrid,
  PackagePlus,
  ScanLine,
  Scissors,
  Settings,
  Store,
  Tags,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Module, Role } from '@/domain'

/**
 * Nav/route registry. Each entry declares the `module` it requires. The
 * sidebar is built from this list and filtered through `hasModule`, so a
 * retail-only tenant never sees wholesale or stock menus.
 */
export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  module: Module
  /** When set, only these roles see the item (otherwise all roles do). */
  roles?: Role[]
}

export interface NavSection {
  id: string
  label: string
  /** The section is hidden entirely when the tenant lacks this module. */
  module: Module
  items: NavItem[]
}

export const NAV: NavSection[] = [
  {
    id: 'general',
    label: 'General',
    module: 'core',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, module: 'core' },
      { to: '/contacts', label: 'Contacts', icon: Users, module: 'core' },
    ],
  },
  {
    id: 'stock',
    label: 'Stock',
    module: 'stock',
    items: [
      { to: '/stock', label: 'Rolls', icon: Boxes, module: 'stock' },
      { to: '/stock/articles', label: 'Articles', icon: Tags, module: 'stock' },
      { to: '/stock/inward', label: 'Stock Inward', icon: PackagePlus, module: 'stock' },
      { to: '/stock/scan', label: 'Scan Roll', icon: ScanLine, module: 'stock' },
    ],
  },
  {
    id: 'wholesale',
    label: 'Wholesale',
    module: 'wholesale',
    items: [
      { to: '/wholesale/orders', label: 'Orders', icon: ClipboardList, module: 'wholesale' },
      {
        to: '/wholesale/approvals',
        label: 'Approvals',
        icon: CheckCheck,
        module: 'wholesale',
        roles: ['owner', 'manager'],
      },
      { to: '/wholesale/cutting', label: 'Cutting', icon: Scissors, module: 'wholesale' },
      { to: '/wholesale/challans', label: 'Challans', icon: FileText, module: 'wholesale' },
    ],
  },
  {
    id: 'retail',
    label: 'Retail',
    module: 'retail',
    items: [
      { to: '/retail/orders', label: 'Orders', icon: Store, module: 'retail' },
      { to: '/retail/board', label: 'Board', icon: LayoutGrid, module: 'retail' },
      { to: '/retail/due', label: 'Due', icon: Clock, module: 'retail' },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    module: 'core',
    items: [
      { to: '/settings', label: 'Settings', icon: Settings, module: 'core' },
    ],
  },
]
