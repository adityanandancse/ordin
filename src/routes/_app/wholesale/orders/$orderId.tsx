import { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCheck,
  Pencil,
  Send,
  XCircle,
} from 'lucide-react'
import type { StockHold, WholesaleOrder } from '@/domain'
import {
  ARTICLE_UNIT_SYMBOL,
  HOLD_STATUS_LABELS,
  ORDER_EVENT_LABELS,
  WHOLESALE_STATUS_LABELS,
  lineNet,
  orderTotals,
  resolveWholesaleSettings,
} from '@/domain'
import { qk, repositories } from '@/data'
import { isConflictError, isValidationError } from '@/data/errors'
import { ModuleGate } from '@/components/module-gate'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, baseInput } from '@/components/ui/input'
import { useSession } from '@/context/session'
import { useArticles, useContacts, useGodowns, useRolls } from '@/hooks/use-stock'
import { useStockHolds, useWholesaleOrder } from '@/hooks/use-orders'
import { formatINR, isDiscountOverLimit, orderStatusTone } from '@/lib/orders'
import {
  canApprove,
  canCancelOrder,
  canEditOrder,
  canPunchOrders,
} from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { toast, toastConflict } from '@/hooks/use-toast'

export const Route = createFileRoute('/_app/wholesale/orders/$orderId')({
  component: () => (
    <ModuleGate module="wholesale">
      <OrderDetailScreen />
    </ModuleGate>
  ),
})

function fmtDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.round(Math.random() * 1e9)}`
}

function OrderDetailScreen() {
  const { orderId } = Route.useParams()
  const { tenantId, tenant, role, user } = useSession()
  const queryClient = useQueryClient()

  const orderQuery = useWholesaleOrder(orderId)
  const contactsQuery = useContacts()
  const godownsQuery = useGodowns()
  const articlesQuery = useArticles()
  const rollsQuery = useRolls()
  const holdsQuery = useStockHolds()

  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')

  const order = orderQuery.data
  const { maxDiscountPercent } = resolveWholesaleSettings(tenant)

  const articleById = useMemo(
    () => new Map((articlesQuery.data ?? []).map((a) => [a.id, a])),
    [articlesQuery.data],
  )
  const rollById = useMemo(
    () => new Map((rollsQuery.data ?? []).map((r) => [r.id, r])),
    [rollsQuery.data],
  )
  const holdsByLine = useMemo(() => {
    const map = new Map<string, StockHold>()
    for (const h of holdsQuery.data ?? []) {
      if (h.orderId !== orderId) continue
      if (h.status === 'released') continue
      map.set(h.lineId, h)
    }
    return map
  }, [holdsQuery.data, orderId])

  const invalidate = async () => {
    const tid = tenantId as string
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.list(tid, 'wholesaleOrder') }),
      queryClient.invalidateQueries({ queryKey: qk.detail(tid, 'wholesaleOrder', orderId) }),
      queryClient.invalidateQueries({ queryKey: qk.list(tid, 'stockHold') }),
      queryClient.invalidateQueries({ queryKey: qk.list(tid, 'roll') }),
    ])
  }

  const onError = (err: unknown) => {
    if (isConflictError(err)) return toastConflict()
    if (isValidationError(err)) return toast({ title: err.message, variant: 'destructive' })
    toast({ title: 'Action failed', variant: 'destructive' })
  }

  const submitMutation = useMutation({
    mutationFn: (o: WholesaleOrder) =>
      repositories.wholesaleOrders.submit(
        tenantId as string,
        o.id,
        o.version,
        { userId: user?.id, name: user?.name ?? role },
        newId(),
      ),
    onSuccess: async () => {
      await invalidate()
      toast({ title: 'Submitted for approval', variant: 'success' })
    },
    onError,
  })

  const cancelMutation = useMutation({
    mutationFn: (o: WholesaleOrder) =>
      repositories.wholesaleOrders.cancel(
        tenantId as string,
        o.id,
        o.version,
        reason,
        { userId: user?.id, name: user?.name ?? role },
        newId(),
      ),
    onSuccess: async () => {
      await invalidate()
      setCancelOpen(false)
      setReason('')
      toast({ title: 'Order cancelled', variant: 'success' })
    },
    onError,
  })

  if (orderQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading order…</p>
  }
  if (!order) {
    return (
      <div className="space-y-4">
        <p className="text-sm font-medium">Order not found.</p>
        <Link to="/wholesale/orders" className={cn(buttonVariants({ variant: 'outline' }))}>
          <ArrowLeft />
          Back to orders
        </Link>
      </div>
    )
  }

  const customer = contactsQuery.data?.find((c) => c.id === order.customerId)
  const godown = godownsQuery.data?.find((g) => g.id === order.godownId)
  const totals = orderTotals(order.lines)
  const busy = submitMutation.isPending || cancelMutation.isPending

  const showEdit = canEditOrder(role, order, user?.id)
  const showSubmit = order.status === 'draft' && canPunchOrders(role)
  const showCancel = canCancelOrder(role, order, user?.id)
  const showApprovalsLink = order.status === 'pending_approval' && canApprove(role)

  return (
    <div className="space-y-6">
      <Link
        to="/wholesale/orders"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Orders
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{order.ref}</h1>
            <Badge tone={orderStatusTone(order.status)}>
              {WHOLESALE_STATUS_LABELS[order.status]}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {customer?.name ?? '—'} · {fmtDate(order.orderDate)} · {order.salesmanName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {showApprovalsLink ? (
            <Link
              to="/wholesale/approvals"
              className={cn(buttonVariants({ variant: 'outline' }))}
            >
              <CheckCheck />
              Open in approvals
            </Link>
          ) : null}
          {showEdit ? (
            <Link
              to="/wholesale/orders/new"
              search={{ edit: order.id }}
              className={cn(buttonVariants({ variant: 'outline' }))}
            >
              <Pencil />
              Edit
            </Link>
          ) : null}
          {showSubmit ? (
            <Button disabled={busy} onClick={() => submitMutation.mutate(order)}>
              <Send />
              Submit
            </Button>
          ) : null}
          {showCancel ? (
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => setCancelOpen(true)}
            >
              <XCircle />
              Cancel
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Meta label="Customer" value={customer?.name ?? '—'} />
        <Meta label="Godown" value={godown?.name ?? '—'} />
        <Meta label="Order date" value={fmtDate(order.orderDate)} />
        <Meta label="Salesman" value={order.salesmanName} />
      </div>
      {order.remarks ? (
        <p className="rounded-lg border bg-muted/30 p-3 text-sm">{order.remarks}</p>
      ) : null}

      {/* Lines */}
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[52rem] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3 font-medium">#</th>
              <th className="px-4 py-3 font-medium">Article</th>
              <th className="px-4 py-3 text-right font-medium">Qty</th>
              <th className="px-4 py-3 text-right font-medium">Rate</th>
              <th className="px-4 py-3 text-right font-medium">Disc %</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Hold</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line) => {
              const article = articleById.get(line.articleId)
              const unit = ARTICLE_UNIT_SYMBOL[line.unit]
              const hold = holdsByLine.get(line.id)
              const over = isDiscountOverLimit(line.discountPercent, maxDiscountPercent)
              return (
                <tr key={line.id} className="border-b align-top last:border-0">
                  <td className="px-4 py-3 text-muted-foreground">{line.sNo}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{article?.code ?? '—'}</div>
                    <div className="text-xs text-muted-foreground">{article?.name}</div>
                    {line.remarks ? (
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {line.remarks}
                      </div>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {line.qty} {unit}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatINR(line.rate)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {line.discountPercent}%
                    {over ? (
                      <Badge tone="red" className="ml-1">
                        Owner
                      </Badge>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">
                    {formatINR(
                      lineNet({
                        qty: line.qty,
                        rate: line.rate,
                        discountPercent: line.discountPercent,
                      }),
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <HoldCell hold={hold} rollCode={(id) => rollById.get(id)?.rollCode} unit={unit} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="flex flex-col gap-2 rounded-xl border p-4 sm:ml-auto sm:max-w-xs">
        <Row label="Gross" value={formatINR(totals.gross)} />
        <Row label="Discount" value={`− ${formatINR(totals.discount)}`} />
        <div className="border-t pt-2">
          <Row label="Net" value={formatINR(totals.net)} strong />
        </div>
      </div>

      {/* Timeline */}
      <div>
        <h2 className="mb-2 text-sm font-semibold">Timeline</h2>
        <ol className="space-y-2">
          {[...order.timeline].reverse().map((ev) => (
            <li
              key={ev.id}
              className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm"
            >
              <div className="min-w-0">
                <span className="font-medium">{ORDER_EVENT_LABELS[ev.type]}</span>
                <span className="text-muted-foreground"> · {ev.byName}</span>
                {ev.note ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">“{ev.note}”</p>
                ) : null}
              </div>
              <time className="shrink-0 text-xs text-muted-foreground">
                {fmtDateTime(ev.at)}
              </time>
            </li>
          ))}
        </ol>
      </div>

      {/* Cancel dialog */}
      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel order"
        description="This releases any stock holds. A reason is required."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCancelOpen(false)}
              disabled={cancelMutation.isPending}
            >
              Keep order
            </Button>
            <Button
              variant="destructive"
              disabled={cancelMutation.isPending || reason.trim().length < 3}
              onClick={() => cancelMutation.mutate(order)}
            >
              {cancelMutation.isPending ? 'Cancelling…' : 'Cancel order'}
            </Button>
          </>
        }
      >
        <Field label="Reason" htmlFor="cancel-reason" required>
          <textarea
            id="cancel-reason"
            className={cn(baseInput, 'h-24 py-2')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why is this order being cancelled? (min 3 characters)"
          />
        </Field>
      </Dialog>
    </div>
  )
}

function HoldCell({
  hold,
  rollCode,
  unit,
}: {
  hold: StockHold | undefined
  rollCode: (id: string) => string | undefined
  unit: string
}) {
  if (!hold) return <span className="text-xs text-muted-foreground">No hold</span>
  if (hold.status === 'open') {
    return (
      <div className="space-y-1">
        <Badge tone="amber">{HOLD_STATUS_LABELS[hold.status]}</Badge>
        <div className="text-xs text-muted-foreground">
          Article-level · {hold.qty} {unit}
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-1">
      <Badge tone="green">{HOLD_STATUS_LABELS[hold.status]}</Badge>
      <ul className="text-xs text-muted-foreground">
        {hold.allocations.map((a) => (
          <li key={a.rollId}>
            {rollCode(a.rollId) ?? a.rollId} · {a.qty} {unit}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-medium">{value}</p>
    </div>
  )
}

function Row({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className={strong ? 'font-semibold' : 'text-muted-foreground'}>
        {label}
      </span>
      <span className={`tabular-nums ${strong ? 'text-base font-semibold' : ''}`}>
        {value}
      </span>
    </div>
  )
}
