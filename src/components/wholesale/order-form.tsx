import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle, Plus, Trash2 } from 'lucide-react'
import type {
  Article,
  ArticleUnit,
  WholesaleOrder,
  WholesaleOrderInput,
} from '@/domain'
import {
  ARTICLE_UNIT_SYMBOL,
  ROLE_LABELS,
  lineNet,
  nextLineSNo,
  orderTotals,
  resolveWholesaleSettings,
} from '@/domain'
import { qk, repositories } from '@/data'
import { isConflictError, isValidationError } from '@/data/errors'
import { useSession } from '@/context/session'
import { useArticles, useGodowns, useRolls } from '@/hooks/use-stock'
import { useStockHolds } from '@/hooks/use-orders'
import { godownAvailableForArticle } from '@/lib/stock'
import { formatINR, isDiscountOverLimit } from '@/lib/orders'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, Input, baseInput } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ContactPicker } from '@/components/contact-picker'
import { ArticlePicker } from '@/components/stock/article-picker'
import { toast, toastConflict } from '@/hooks/use-toast'

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.round(Math.random() * 1e9)}`
}

function todayISODate(): string {
  return new Date().toISOString().slice(0, 10)
}

interface LineState {
  key: string
  /** Persisted line id (edit mode) — omitted for a brand-new line. */
  id?: string
  sNo: number
  articleId: string
  unit: ArticleUnit
  qty: number
  rate: number
  discountPercent: number
  remarks: string
}

function makeLine(sNo: number): LineState {
  return {
    key: newId(),
    sNo,
    articleId: '',
    unit: 'm',
    qty: 0,
    rate: 0,
    discountPercent: 0,
    remarks: '',
  }
}

function initialLines(order?: WholesaleOrder): LineState[] {
  if (!order || order.lines.length === 0) return [makeLine(1)]
  return order.lines.map((l) => ({
    key: newId(),
    id: l.id,
    sNo: l.sNo,
    articleId: l.articleId,
    unit: l.unit,
    qty: l.qty,
    rate: l.rate,
    discountPercent: l.discountPercent,
    remarks: l.remarks ?? '',
  }))
}

type Mode = 'create' | 'edit-draft' | 'edit-pending'

/**
 * Punch (create) or edit a wholesale order. Edit mode re-uses the same form;
 * a draft can be saved or submitted, a pending order is re-synced on save.
 */
export function OrderForm({ order }: { order?: WholesaleOrder }) {
  const { tenantId, tenant, user, role } = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const mode: Mode = !order
    ? 'create'
    : order.status === 'draft'
      ? 'edit-draft'
      : 'edit-pending'

  const articlesQuery = useArticles()
  const godownsQuery = useGodowns()
  const rollsQuery = useRolls()
  const holdsQuery = useStockHolds()

  const articles = articlesQuery.data ?? []
  const godowns = godownsQuery.data ?? []
  const rolls = rollsQuery.data ?? []
  // Exclude this order's own holds so editing it doesn't look short.
  const otherHolds = useMemo(
    () => (holdsQuery.data ?? []).filter((h) => h.orderId !== order?.id),
    [holdsQuery.data, order?.id],
  )

  const { maxDiscountPercent } = resolveWholesaleSettings(tenant)

  const [customerId, setCustomerId] = useState(order?.customerId ?? '')
  const [orderDate, setOrderDate] = useState(
    order ? order.orderDate.slice(0, 10) : todayISODate(),
  )
  const [godownId, setGodownId] = useState(order?.godownId ?? '')
  const [remarks, setRemarks] = useState(order?.remarks ?? '')
  const [lines, setLines] = useState<LineState[]>(() => initialLines(order))
  const [shortConfirmed, setShortConfirmed] = useState(false)
  const [requestId] = useState(() => newId())

  const updateLine = (key: string, patch: Partial<LineState>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const addLine = () =>
    setLines((prev) => [...prev, makeLine(nextLineSNo(prev))])

  const removeLine = (key: string) =>
    setLines((prev) =>
      prev.length === 1 ? prev : prev.filter((l) => l.key !== key),
    )

  const setArticleForLine = (key: string, article: Article) =>
    updateLine(key, {
      articleId: article.id,
      unit: article.unit,
      rate: article.ratePerMeter ?? 0,
    })

  const availableFor = (articleId: string): number =>
    godownId
      ? godownAvailableForArticle(rolls, otherHolds, articleId, godownId)
      : 0

  const validLines = useMemo(
    () => lines.filter((l) => l.articleId && l.qty > 0),
    [lines],
  )
  const totals = useMemo(
    () =>
      orderTotals(
        validLines.map((l) => ({
          qty: l.qty,
          rate: l.rate,
          discountPercent: l.discountPercent,
        })),
      ),
    [validLines],
  )

  const shortLines = validLines.filter((l) => l.qty > availableFor(l.articleId))
  const anyShort = shortLines.length > 0
  const anyOverDiscount = validLines.some((l) =>
    isDiscountOverLimit(l.discountPercent, maxDiscountPercent),
  )

  const headerOk = Boolean(customerId && orderDate && godownId && user)
  const canSaveDraft = headerOk && validLines.length > 0
  const canSubmit = canSaveDraft && (!anyShort || shortConfirmed)

  const buildInput = (): WholesaleOrderInput => ({
    customerId,
    orderDate: new Date(`${orderDate}T00:00:00.000Z`).toISOString(),
    godownId,
    salesmanId: user?.id ?? '',
    salesmanName: user?.name ?? ROLE_LABELS[role],
    remarks: remarks.trim() || undefined,
    lines: validLines.map((l) => ({
      id: l.id,
      sNo: l.sNo,
      articleId: l.articleId,
      qty: l.qty,
      unit: l.unit,
      rate: l.rate,
      discountPercent: l.discountPercent,
      remarks: l.remarks.trim() || undefined,
    })),
  })

  const mutation = useMutation({
    mutationFn: async (action: 'draft' | 'submit'): Promise<WholesaleOrder> => {
      const tid = tenantId as string
      const input = buildInput()
      const actor = { userId: user?.id, name: user?.name ?? ROLE_LABELS[role] }
      if (mode === 'create') {
        return repositories.wholesaleOrders.create(tid, input, actor, {
          submit: action === 'submit',
          requestId,
        })
      }
      if (mode === 'edit-draft') {
        const saved = await repositories.wholesaleOrders.saveDraft(
          tid,
          order!.id,
          input,
          order!.version,
          actor,
        )
        if (action === 'submit') {
          return repositories.wholesaleOrders.submit(
            tid,
            saved.id,
            saved.version,
            actor,
            requestId,
          )
        }
        return saved
      }
      // edit-pending: re-sync holds
      return repositories.wholesaleOrders.editPending(
        tid,
        order!.id,
        input,
        order!.version,
        actor,
        requestId,
      )
    },
    onSuccess: async (saved) => {
      const tid = tenantId as string
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.list(tid, 'wholesaleOrder') }),
        queryClient.invalidateQueries({ queryKey: qk.list(tid, 'stockHold') }),
        queryClient.invalidateQueries({ queryKey: qk.list(tid, 'roll') }),
      ])
      toast({
        title:
          mode === 'create' ? 'Order created' : 'Order saved',
        description: `${saved.ref} · ${formatINR(orderTotals(saved.lines).net)}`,
        variant: 'success',
      })
      void navigate({
        to: '/wholesale/orders/$orderId',
        params: { orderId: saved.id },
      })
    },
    onError: (err) => {
      if (isConflictError(err)) {
        toastConflict()
        return
      }
      if (isValidationError(err)) {
        toast({ title: err.message, variant: 'destructive' })
        return
      }
      toast({ title: 'Could not save order', variant: 'destructive' })
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
  }

  const busy = mutation.isPending

  return (
    <form onSubmit={submit} className="space-y-6">
      {/* Header */}
      <div className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
        <Field label="Customer" htmlFor="ord-customer" required>
          <ContactPicker
            id="ord-customer"
            role="customer"
            value={customerId}
            onChange={(c) => setCustomerId(c.id)}
          />
        </Field>
        <Field label="Order date" htmlFor="ord-date" required>
          <input
            id="ord-date"
            type="date"
            className={baseInput}
            value={orderDate}
            onChange={(e) => setOrderDate(e.target.value)}
          />
        </Field>
        <Field label="Godown (dispatch from)" htmlFor="ord-godown" required>
          <Select
            id="ord-godown"
            value={godownId}
            onChange={(e) => setGodownId(e.target.value)}
          >
            <option value="">Select godown…</option>
            {godowns.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Salesman" htmlFor="ord-salesman">
          <input
            id="ord-salesman"
            className={baseInput}
            value={user?.name ?? ROLE_LABELS[role]}
            readOnly
            disabled
          />
        </Field>
        <Field label="Remarks" htmlFor="ord-remarks" className="sm:col-span-2">
          <Input
            id="ord-remarks"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Optional note for this order"
          />
        </Field>
      </div>

      {/* Lines */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Lines</h2>
          <Button type="button" variant="outline" size="sm" onClick={addLine}>
            <Plus />
            Add line
          </Button>
        </div>

        {!godownId ? (
          <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
            Choose a godown to see live availability per article.
          </p>
        ) : null}

        {lines.map((line) => {
          const unitSym = ARTICLE_UNIT_SYMBOL[line.unit]
          const avail = line.articleId ? availableFor(line.articleId) : 0
          const short = Boolean(line.articleId) && line.qty > avail
          const overDiscount = isDiscountOverLimit(
            line.discountPercent,
            maxDiscountPercent,
          )
          const amount = lineNet({
            qty: line.qty,
            rate: line.rate,
            discountPercent: line.discountPercent,
          })
          return (
            <div
              key={line.key}
              className={`rounded-xl border p-4 ${short ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-500/5' : ''}`}
            >
              <div className="grid gap-3 sm:grid-cols-[auto_1fr_auto] sm:items-start">
                <div className="hidden pt-8 text-xs font-medium text-muted-foreground sm:block">
                  #{line.sNo}
                </div>
                <div className="space-y-3">
                  <Field label={`Article (#${line.sNo})`} htmlFor={`line-art-${line.key}`}>
                    <ArticlePicker
                      id={`line-art-${line.key}`}
                      articles={articles}
                      value={line.articleId}
                      onChange={(a) => setArticleForLine(line.key, a)}
                      metaFor={(a) =>
                        godownId
                          ? `${availableFor(a.id)} ${ARTICLE_UNIT_SYMBOL[a.unit]}`
                          : ARTICLE_UNIT_SYMBOL[a.unit]
                      }
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label={`Qty (${unitSym})`} htmlFor={`line-qty-${line.key}`}>
                      <input
                        id={`line-qty-${line.key}`}
                        type="number"
                        min={0}
                        className={baseInput}
                        value={line.qty || ''}
                        onChange={(e) =>
                          updateLine(line.key, { qty: Number(e.target.value) || 0 })
                        }
                      />
                    </Field>
                    <Field label="Rate (₹)" htmlFor={`line-rate-${line.key}`}>
                      <input
                        id={`line-rate-${line.key}`}
                        type="number"
                        min={0}
                        className={baseInput}
                        value={line.rate || ''}
                        onChange={(e) =>
                          updateLine(line.key, { rate: Number(e.target.value) || 0 })
                        }
                      />
                    </Field>
                    <Field label="Disc %" htmlFor={`line-disc-${line.key}`}>
                      <input
                        id={`line-disc-${line.key}`}
                        type="number"
                        min={0}
                        max={100}
                        className={baseInput}
                        value={line.discountPercent || ''}
                        onChange={(e) =>
                          updateLine(line.key, {
                            discountPercent: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </Field>
                    <Field label="Amount" htmlFor={`line-amt-${line.key}`}>
                      <input
                        id={`line-amt-${line.key}`}
                        className={`${baseInput} font-medium`}
                        value={formatINR(amount)}
                        readOnly
                        disabled
                      />
                    </Field>
                  </div>
                  <Input
                    aria-label={`Line ${line.sNo} remarks`}
                    value={line.remarks}
                    onChange={(e) => updateLine(line.key, { remarks: e.target.value })}
                    placeholder="Line remarks (optional)"
                  />
                  <div className="flex flex-wrap gap-2">
                    {short ? (
                      <Badge tone="amber">
                        <AlertTriangle className="size-3" />
                        Short by {line.qty - avail} {unitSym}
                      </Badge>
                    ) : null}
                    {overDiscount ? (
                      <Badge tone="red">Needs owner approval</Badge>
                    ) : null}
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove line ${line.sNo}`}
                    disabled={lines.length === 1}
                    onClick={() => removeLine(line.key)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Totals */}
      <div className="flex flex-col gap-2 rounded-xl border p-4 sm:ml-auto sm:max-w-xs">
        <Row label="Gross" value={formatINR(totals.gross)} />
        <Row label="Discount" value={`− ${formatINR(totals.discount)}`} />
        <div className="border-t pt-2">
          <Row label="Net" value={formatINR(totals.net)} strong />
        </div>
      </div>

      {anyOverDiscount ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          One or more lines exceed the {maxDiscountPercent}% discount limit — the
          owner must approve them.
        </p>
      ) : null}

      {/* Short-stock confirmation */}
      {anyShort ? (
        <label className="flex items-start gap-2 rounded-lg border border-amber-400 bg-amber-50/60 p-3 text-sm dark:bg-amber-500/5">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            checked={shortConfirmed}
            onChange={(e) => setShortConfirmed(e.target.checked)}
          />
          <span>
            {shortLines.length} line{shortLines.length === 1 ? '' : 's'} exceed
            available stock in this godown. Confirm you want to proceed anyway
            (a hold will still be created for the full quantity).
          </span>
        </label>
      ) : null}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {mode === 'edit-pending' ? (
          <Button
            type="button"
            disabled={!canSubmit || busy}
            onClick={() => mutation.mutate('submit')}
          >
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={!canSaveDraft || busy}
              onClick={() => mutation.mutate('draft')}
            >
              {busy ? 'Saving…' : 'Save draft'}
            </Button>
            <Button
              type="button"
              disabled={!canSubmit || busy}
              onClick={() => mutation.mutate('submit')}
            >
              {busy ? 'Submitting…' : 'Submit'}
            </Button>
          </>
        )}
      </div>
    </form>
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
