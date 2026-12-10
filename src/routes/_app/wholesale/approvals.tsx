import { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, CheckCheck, Percent } from 'lucide-react'
import type { Roll, WholesaleOrder } from '@/domain'
import {
  ARTICLE_UNIT_SYMBOL,
  orderTotals,
  rollAvailable,
  resolveWholesaleSettings,
} from '@/domain'
import { qk, repositories } from '@/data'
import { isConflictError, isValidationError } from '@/data/errors'
import { ModuleGate } from '@/components/module-gate'
import { PagePlaceholder } from '@/components/page-placeholder'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, baseInput } from '@/components/ui/input'
import { useSession } from '@/context/session'
import { useArticles, useContacts, useGodowns, useRolls } from '@/hooks/use-stock'
import { useWholesaleOrders } from '@/hooks/use-orders'
import {
  formatINR,
  isDiscountOverLimit,
  rollsForArticleGodown,
  suggestAllocation,
} from '@/lib/orders'
import { canApprove, canApproveOverLimitDiscount } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { toast, toastConflict } from '@/hooks/use-toast'

export const Route = createFileRoute('/_app/wholesale/approvals')({
  component: () => (
    <ModuleGate module="wholesale">
      <ApprovalsScreen />
    </ModuleGate>
  ),
})

/** allocations[lineId][rollId] = qty */
type Allocations = Record<string, Record<string, number>>

function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.round(Math.random() * 1e9)}`
}

function ApprovalsScreen() {
  const { role } = useSession()
  if (!canApprove(role)) {
    return (
      <PagePlaceholder
        title="Approvals"
        description="Only managers and owners can review approvals."
      />
    )
  }
  return <ApprovalsInner />
}

function ApprovalsInner() {
  const { tenantId, tenant, role, user } = useSession()
  const ordersQuery = useWholesaleOrders()
  const contactsQuery = useContacts()
  const rollsQuery = useRolls()
  const articlesQuery = useArticles()
  const godownsQuery = useGodowns()
  const queryClient = useQueryClient()

  const { maxDiscountPercent } = resolveWholesaleSettings(tenant)

  const rolls = useMemo(() => rollsQuery.data ?? [], [rollsQuery.data])
  const contactById = useMemo(
    () => new Map((contactsQuery.data ?? []).map((c) => [c.id, c])),
    [contactsQuery.data],
  )
  const articleById = useMemo(
    () => new Map((articlesQuery.data ?? []).map((a) => [a.id, a])),
    [articlesQuery.data],
  )
  const godownById = useMemo(
    () => new Map((godownsQuery.data ?? []).map((g) => [g.id, g])),
    [godownsQuery.data],
  )

  // Oldest first.
  const pending = useMemo(
    () =>
      (ordersQuery.data ?? [])
        .filter((o) => o.status === 'pending_approval')
        .sort((a, b) => a.orderDate.localeCompare(b.orderDate) || a.ref.localeCompare(b.ref)),
    [ordersQuery.data],
  )

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [allocations, setAllocations] = useState<Allocations>({})
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState('')

  const selected = pending.find((o) => o.id === selectedId) ?? null

  const availableForLine = (articleId: string, godownId: string): number =>
    rolls
      .filter((r) => r.articleId === articleId && r.godownId === godownId)
      .reduce((s, r) => s + rollAvailable(r), 0)

  const openOrder = (order: WholesaleOrder) => {
    const init: Allocations = {}
    for (const line of order.lines) {
      const suggested = suggestAllocation(rolls, line.articleId, order.godownId, line.qty)
      init[line.id] = Object.fromEntries(suggested.map((a) => [a.rollId, a.qty]))
    }
    setAllocations(init)
    setSelectedId(order.id)
  }

  const closeOrder = () => {
    setSelectedId(null)
    setAllocations({})
    setReason('')
  }

  const invalidate = async () => {
    const tid = tenantId as string
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.list(tid, 'wholesaleOrder') }),
      queryClient.invalidateQueries({ queryKey: qk.list(tid, 'stockHold') }),
      queryClient.invalidateQueries({ queryKey: qk.list(tid, 'roll') }),
    ])
  }

  const onError = (err: unknown) => {
    if (isConflictError(err)) return toastConflict()
    if (isValidationError(err)) return toast({ title: err.message, variant: 'destructive' })
    toast({ title: 'Action failed', variant: 'destructive' })
  }

  const approveMutation = useMutation({
    mutationFn: (order: WholesaleOrder) => {
      const flat = order.lines.flatMap((line) =>
        Object.entries(allocations[line.id] ?? {})
          .filter(([, qty]) => qty > 0)
          .map(([rollId, qty]) => ({ lineId: line.id, rollId, qty })),
      )
      return repositories.wholesaleOrders.approve(
        tenantId as string,
        order.id,
        order.version,
        flat,
        { userId: user?.id, name: user?.name ?? role },
        newId(),
      )
    },
    onSuccess: async () => {
      await invalidate()
      toast({ title: 'Order approved', variant: 'success' })
      closeOrder()
    },
    onError,
  })

  const rejectMutation = useMutation({
    mutationFn: (order: WholesaleOrder) =>
      repositories.wholesaleOrders.reject(
        tenantId as string,
        order.id,
        order.version,
        reason,
        { userId: user?.id, name: user?.name ?? role },
        newId(),
      ),
    onSuccess: async () => {
      await invalidate()
      toast({ title: 'Order rejected', variant: 'success' })
      setRejectOpen(false)
      closeOrder()
    },
    onError,
  })

  // ---- Allocation detail view ----
  if (selected) {
    const setQty = (lineId: string, rollId: string, qty: number) =>
      setAllocations((prev) => ({
        ...prev,
        [lineId]: { ...(prev[lineId] ?? {}), [rollId]: Math.max(0, qty) },
      }))

    const lineInfos = selected.lines.map((line) => {
      const candidates = rollsForArticleGodown(rolls, line.articleId, selected.godownId)
      const allocForLine = allocations[line.id] ?? {}
      const allocated = Object.values(allocForLine).reduce((s, q) => s + q, 0)
      const overRoll = candidates.some(
        (r) => (allocForLine[r.id] ?? 0) > rollAvailable(r),
      )
      const over = allocated > line.qty || overRoll
      const fully = allocated === line.qty && !overRoll
      const needsOwner = isDiscountOverLimit(line.discountPercent, maxDiscountPercent)
      return { line, candidates, allocForLine, allocated, over, fully, needsOwner }
    })

    const anyNeedsOwner = lineInfos.some((l) => l.needsOwner)
    const ownerBlocked = anyNeedsOwner && !canApproveOverLimitDiscount(role)
    const allFully = lineInfos.every((l) => l.fully)
    const canApproveNow =
      allFully && !ownerBlocked && !approveMutation.isPending

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={closeOrder}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Approvals queue
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{selected.ref}</h1>
              <Link
                to="/wholesale/orders/$orderId"
                params={{ orderId: selected.id }}
                className="text-sm text-primary hover:underline"
              >
                View
              </Link>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {contactById.get(selected.customerId)?.name ?? '—'} ·{' '}
              {godownById.get(selected.godownId)?.name ?? '—'} ·{' '}
              {fmtDate(selected.orderDate)} · {formatINR(orderTotals(selected.lines).net)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="destructive"
              disabled={rejectMutation.isPending}
              onClick={() => setRejectOpen(true)}
            >
              Reject
            </Button>
            <Button disabled={!canApproveNow} onClick={() => approveMutation.mutate(selected)}>
              <CheckCheck />
              Approve
            </Button>
          </div>
        </div>

        {ownerBlocked ? (
          <p className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50/60 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400">
            <Percent className="size-4" />
            One or more lines exceed the {maxDiscountPercent}% discount limit and can
            only be approved by the owner.
          </p>
        ) : null}

        {lineInfos.map(({ line, candidates, allocForLine, allocated, over, needsOwner }) => {
          const article = articleById.get(line.articleId)
          const unit = ARTICLE_UNIT_SYMBOL[line.unit]
          return (
            <div key={line.id} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-muted-foreground">Line #{line.sNo}</span>
                  <div className="font-medium">
                    {article?.code ?? '—'}{' '}
                    <span className="text-muted-foreground">{article?.name}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  {needsOwner ? <Badge tone="red">Owner approval</Badge> : null}
                  <span
                    className={cn(
                      'tabular-nums',
                      over
                        ? 'font-medium text-red-600'
                        : allocated === line.qty
                          ? 'font-medium text-emerald-600'
                          : 'text-muted-foreground',
                    )}
                  >
                    {allocated} / {line.qty} {unit} allocated
                  </span>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Roll</th>
                      <th className="py-2 pr-3 text-right font-medium">On hand</th>
                      <th className="py-2 pr-3 text-right font-medium">Held</th>
                      <th className="py-2 pr-3 text-right font-medium">Available</th>
                      <th className="py-2 pr-3 text-right font-medium">Allocate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-muted-foreground">
                          No rolls of this article in {godownById.get(selected.godownId)?.name ?? 'the godown'}.
                        </td>
                      </tr>
                    ) : (
                      candidates.map((roll: Roll) => {
                        const avail = rollAvailable(roll)
                        const qty = allocForLine[roll.id] ?? 0
                        const disabled = avail <= 0 && qty <= 0
                        const rollOver = qty > avail
                        return (
                          <tr key={roll.id} className="border-b last:border-0">
                            <td className="py-2 pr-3 font-medium">{roll.rollCode}</td>
                            <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">
                              {roll.remainingQty} {unit}
                            </td>
                            <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">
                              {roll.heldQty} {unit}
                            </td>
                            <td className="py-2 pr-3 text-right tabular-nums">
                              {avail} {unit}
                            </td>
                            <td className="py-2 pr-3 text-right">
                              <input
                                type="number"
                                min={0}
                                disabled={disabled}
                                aria-label={`Allocate from ${roll.rollCode}`}
                                className={cn(
                                  baseInput,
                                  'ml-auto h-9 w-24 text-right',
                                  rollOver && 'border-red-400',
                                )}
                                value={qty || ''}
                                onChange={(e) =>
                                  setQty(line.id, roll.id, Number(e.target.value) || 0)
                                }
                              />
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}

        {/* Reject dialog */}
        <Dialog
          open={rejectOpen}
          onClose={() => setRejectOpen(false)}
          title="Reject order"
          description="This releases all holds on the order. A reason is required."
          footer={
            <>
              <Button
                variant="outline"
                onClick={() => setRejectOpen(false)}
                disabled={rejectMutation.isPending}
              >
                Back
              </Button>
              <Button
                variant="destructive"
                disabled={rejectMutation.isPending || reason.trim().length < 3}
                onClick={() => rejectMutation.mutate(selected)}
              >
                {rejectMutation.isPending ? 'Rejecting…' : 'Reject order'}
              </Button>
            </>
          }
        >
          <Field label="Reason" htmlFor="reject-reason" required>
            <textarea
              id="reject-reason"
              className={cn(baseInput, 'h-24 py-2')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why is this order being rejected? (min 3 characters)"
            />
          </Field>
        </Dialog>
      </div>
    )
  }

  // ---- Queue view ----
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Approvals</h1>
        <p className="text-sm text-muted-foreground">
          {pending.length} order{pending.length === 1 ? '' : 's'} awaiting approval ·
          oldest first
        </p>
      </div>

      {pending.length === 0 ? (
        <div className="grid place-items-center rounded-xl border border-dashed p-12 text-center">
          <CheckCheck className="size-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Nothing to approve right now</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {pending.map((order) => {
            const net = orderTotals(order.lines).net
            const anyShort = order.lines.some(
              (l) => l.qty > availableForLine(l.articleId, order.godownId),
            )
            const anyOverDiscount = order.lines.some((l) =>
              isDiscountOverLimit(l.discountPercent, maxDiscountPercent),
            )
            return (
              <li key={order.id}>
                <button
                  type="button"
                  onClick={() => openOrder(order)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-left transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{order.ref}</span>
                      <span className="text-sm text-muted-foreground">
                        {contactById.get(order.customerId)?.name ?? '—'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {fmtDate(order.orderDate)} · {order.salesmanName} ·{' '}
                      {godownById.get(order.godownId)?.name ?? '—'} · {order.lines.length}{' '}
                      line{order.lines.length === 1 ? '' : 's'}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {anyShort ? (
                        <Badge tone="amber">
                          <AlertTriangle className="size-3" />
                          Short stock
                        </Badge>
                      ) : null}
                      {anyOverDiscount ? (
                        <Badge tone="red">
                          <Percent className="size-3" />
                          Discount above limit
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold tabular-nums">{formatINR(net)}</div>
                    <div className="text-xs text-primary">Review →</div>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
