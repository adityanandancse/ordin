import { useMemo, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ClipboardList, Plus, Search } from 'lucide-react'
import type { WholesaleOrderStatus } from '@/domain'
import { WHOLESALE_STATUS_LABELS, orderTotals } from '@/domain'
import { ModuleGate } from '@/components/module-gate'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useSession } from '@/context/session'
import { useContacts } from '@/hooks/use-stock'
import { useWholesaleOrders } from '@/hooks/use-orders'
import { formatINR, orderStatusTone } from '@/lib/orders'
import { canPunchOrders } from '@/lib/permissions'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/wholesale/orders/')({
  component: () => (
    <ModuleGate module="wholesale">
      <OrdersListScreen />
    </ModuleGate>
  ),
})

const STATUSES: WholesaleOrderStatus[] = [
  'draft',
  'pending_approval',
  'approved',
  'cutting',
  'challan',
  'dispatched',
  'cancelled',
  'rejected',
]

function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function OrdersListScreen() {
  const { role } = useSession()
  const navigate = useNavigate()
  const ordersQuery = useWholesaleOrders()
  const contactsQuery = useContacts()

  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data])
  const contactById = useMemo(
    () => new Map((contactsQuery.data ?? []).map((c) => [c.id, c])),
    [contactsQuery.data],
  )

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [customerFilter, setCustomerFilter] = useState('')
  const [salesmanFilter, setSalesmanFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  // Distinct salesmen seen on orders.
  const salesmen = useMemo(() => {
    const map = new Map<string, string>()
    for (const o of orders) map.set(o.salesmanId, o.salesmanName)
    return [...map.entries()].map(([id, name]) => ({ id, name }))
  }, [orders])

  // Customers that actually appear on orders, for the filter.
  const orderCustomers = useMemo(() => {
    const ids = new Set(orders.map((o) => o.customerId))
    return [...ids]
      .map((id) => ({ id, name: contactById.get(id)?.name ?? '—' }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [orders, contactById])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders
      .filter((o) => {
        if (statusFilter && o.status !== statusFilter) return false
        if (customerFilter && o.customerId !== customerFilter) return false
        if (salesmanFilter && o.salesmanId !== salesmanFilter) return false
        const dateOnly = o.orderDate.slice(0, 10)
        if (fromDate && dateOnly < fromDate) return false
        if (toDate && dateOnly > toDate) return false
        if (q) {
          const customer = contactById.get(o.customerId)?.name ?? ''
          if (
            !o.ref.toLowerCase().includes(q) &&
            !customer.toLowerCase().includes(q)
          ) {
            return false
          }
        }
        return true
      })
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate) || b.ref.localeCompare(a.ref))
  }, [
    orders,
    search,
    statusFilter,
    customerFilter,
    salesmanFilter,
    fromDate,
    toDate,
    contactById,
  ])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Wholesale orders</h1>
          <p className="text-sm text-muted-foreground">
            {orders.length} order{orders.length === 1 ? '' : 's'} in this tenant
          </p>
        </div>
        {canPunchOrders(role) ? (
          <Link to="/wholesale/orders/new" className={cn(buttonVariants())}>
            <Plus />
            New order
          </Link>
        ) : null}
      </div>

      {/* Filters */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="relative lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ref or customer…"
            className="pl-9"
            aria-label="Search orders"
          />
        </div>
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {WHOLESALE_STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by customer"
          value={customerFilter}
          onChange={(e) => setCustomerFilter(e.target.value)}
        >
          <option value="">All customers</option>
          {orderCustomers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by salesman"
          value={salesmanFilter}
          onChange={(e) => setSalesmanFilter(e.target.value)}
        >
          <option value="">All salesmen</option>
          {salesmen.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">From</span>
          <input
            type="date"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">To</span>
          <input
            type="date"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="grid place-items-center rounded-xl border border-dashed p-12 text-center">
          <ClipboardList className="size-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No orders match these filters</p>
          {canPunchOrders(role) && orders.length === 0 ? (
            <Link to="/wholesale/orders/new" className={cn(buttonVariants(), 'mt-4')}>
              <Plus />
              New order
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-medium">Ref</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 text-right font-medium">Lines</th>
                <th className="px-4 py-3 text-right font-medium">Net amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Salesman</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => {
                const net = orderTotals(o.lines).net
                return (
                  <tr
                    key={o.id}
                    className="cursor-pointer border-b last:border-0 hover:bg-muted/30"
                    onClick={() =>
                      void navigate({
                        to: '/wholesale/orders/$orderId',
                        params: { orderId: o.id },
                      })
                    }
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-medium">{o.ref}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {fmtDate(o.orderDate)}
                    </td>
                    <td className="px-4 py-3">
                      {contactById.get(o.customerId)?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {o.lines.length}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {formatINR(net)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={orderStatusTone(o.status)}>
                        {WHOLESALE_STATUS_LABELS[o.status]}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {o.salesmanName}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
