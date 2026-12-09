import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react'
import type {
  Article,
  ArticleUnit,
  Contact,
  InwardInput,
  InwardResult,
} from '@/domain'
import { ARTICLE_UNIT_SYMBOL } from '@/domain'
import { qk, repositories } from '@/data'
import { resolveStockSettings } from '@/domain'
import { useSession } from '@/context/session'
import { ModuleGate } from '@/components/module-gate'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { Input, Field, baseInput } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ArticleDialog } from '@/components/stock/article-dialog'
import { ArticlePicker } from '@/components/stock/article-picker'
import { useArticles, useGodowns, useContacts, useRolls } from '@/hooks/use-stock'
import { toRollLabel } from '@/lib/stock'
import { printRollLabels } from '@/lib/labels'
import { toast } from '@/hooks/use-toast'

export const Route = createFileRoute('/_app/stock/inward')({
  component: () => (
    <ModuleGate module="stock">
      <InwardScreen />
    </ModuleGate>
  ),
})

/** A client-only unique id (form rows, idempotency request ids). */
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
  articleId: string
  unit: ArticleUnit
  rollCount: number
  qtys: number[]
  expanded: boolean
}

function defaultQty(unit: ArticleUnit): number {
  return unit === 'm' ? 100 : 1
}

function makeLine(): LineState {
  return {
    key: newId(),
    articleId: '',
    unit: 'm',
    rollCount: 1,
    qtys: [defaultQty('m')],
    expanded: false,
  }
}

function resizeQtys(qtys: number[], count: number, fill: number): number[] {
  const next = qtys.slice(0, Math.max(0, count))
  while (next.length < count) next.push(fill)
  return next
}

function InwardScreen() {
  const { tenantId, tenant } = useSession()
  const queryClient = useQueryClient()

  const articlesQuery = useArticles()
  const godownsQuery = useGodowns()
  const contactsQuery = useContacts()
  const rollsQuery = useRolls()

  const articles = articlesQuery.data ?? []
  const godowns = godownsQuery.data ?? []
  const suppliers = useMemo(
    () => (contactsQuery.data ?? []).filter((c) => c.kind === 'supplier'),
    [contactsQuery.data],
  )

  // Form state.
  const [requestId, setRequestId] = useState(() => newId())
  const [supplierId, setSupplierId] = useState('')
  const [challanNo, setChallanNo] = useState('')
  const [date, setDate] = useState(() => todayISODate())
  const [godownId, setGodownId] = useState('')
  const [lines, setLines] = useState<LineState[]>(() => [makeLine()])

  // Dialog state.
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false)
  const [articleDialogOpen, setArticleDialogOpen] = useState(false)
  const [pickerLineKey, setPickerLineKey] = useState<string | null>(null)

  // Success state.
  const [saved, setSaved] = useState<InwardResult | null>(null)
  const [printing, setPrinting] = useState(false)

  const updateLine = (key: string, patch: Partial<LineState>) =>
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    )

  const setRollCount = (line: LineState, count: number) => {
    const clamped = Math.max(1, Math.min(200, count || 1))
    updateLine(line.key, {
      rollCount: clamped,
      qtys: resizeQtys(line.qtys, clamped, defaultQty(line.unit)),
    })
  }

  const setArticleForLine = (key: string, article: Article) =>
    setLines((prev) =>
      prev.map((l) =>
        l.key === key
          ? {
              ...l,
              articleId: article.id,
              unit: article.unit,
              qtys: resizeQtys(l.qtys, l.rollCount, defaultQty(article.unit)),
            }
          : l,
      ),
    )

  const validLines = useMemo(
    () =>
      lines.filter(
        (l) =>
          l.articleId &&
          l.rollCount >= 1 &&
          l.qtys.length === l.rollCount &&
          l.qtys.every((q) => q > 0),
      ),
    [lines],
  )

  const totalRolls = validLines.reduce((n, l) => n + l.rollCount, 0)
  const canSave =
    Boolean(supplierId && godownId && date) && validLines.length > 0

  const mutation = useMutation({
    mutationFn: (): Promise<InwardResult> => {
      const input: InwardInput = {
        supplierId,
        supplierChallanNo: challanNo.trim() || undefined,
        date: new Date(`${date}T00:00:00.000Z`).toISOString(),
        godownId,
        lines: validLines.map((l) => ({
          id: newId(),
          articleId: l.articleId,
          unit: l.unit,
          rollQtys: l.qtys,
        })),
      }
      return repositories.inwards.receive(tenantId as string, input, requestId)
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: qk.list(tenantId as string, 'roll'),
        }),
        queryClient.invalidateQueries({
          queryKey: qk.list(tenantId as string, 'inward'),
        }),
      ])
      setSaved(result)
      toast({
        title: 'Stock received',
        description: `${result.rollIds.length} roll${result.rollIds.length === 1 ? '' : 's'} created.`,
        variant: 'success',
      })
    },
    onError: () => {
      toast({ title: 'Could not save inward', variant: 'destructive' })
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!canSave || mutation.isPending) return
    mutation.mutate()
  }

  const resetForm = () => {
    setRequestId(newId())
    setSupplierId('')
    setChallanNo('')
    setDate(todayISODate())
    setGodownId('')
    setLines([makeLine()])
    setSaved(null)
  }

  // ---- Success screen -------------------------------------------------
  if (saved) {
    return (
      <SuccessScreen
        rollCount={saved.rollIds.length}
        challanNo={saved.inward.supplierChallanNo}
        printing={printing}
        onNewInward={resetForm}
        onPrint={async () => {
          const createdRolls = (rollsQuery.data ?? []).filter((r) =>
            saved.rollIds.includes(r.id),
          )
          if (createdRolls.length === 0) {
            toast({ title: 'Labels not ready yet — try again', variant: 'destructive' })
            return
          }
          setPrinting(true)
          try {
            const articleById = new Map(articles.map((a) => [a.id, a]))
            const godownById = new Map(godowns.map((g) => [g.id, g]))
            const labels = createdRolls.map((r) =>
              toRollLabel(r, articleById.get(r.articleId), godownById.get(r.godownId), tenant),
            )
            const { labelWidthMm, labelHeightMm } = resolveStockSettings(tenant)
            await printRollLabels(labels, {
              widthMm: labelWidthMm,
              heightMm: labelHeightMm,
            })
          } catch {
            toast({ title: 'Could not generate labels', variant: 'destructive' })
          } finally {
            setPrinting(false)
          }
        }}
      />
    )
  }

  // ---- Form -----------------------------------------------------------
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stock Inward</h1>
        <p className="text-sm text-muted-foreground">
          Receive a supplier challan — one roll is created per physical roll.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        {/* Header fields */}
        <div className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
          <Field label="Supplier" htmlFor="inw-supplier" required>
            <div className="flex gap-2">
              <Select
                id="inw-supplier"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="flex-1"
              >
                <option value="">Select supplier…</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="New supplier"
                onClick={() => setSupplierDialogOpen(true)}
              >
                <Plus />
              </Button>
            </div>
          </Field>

          <Field label="Supplier challan no" htmlFor="inw-challan">
            <Input
              id="inw-challan"
              value={challanNo}
              onChange={(e) => setChallanNo(e.target.value)}
              placeholder="e.g. SC-2041"
            />
          </Field>

          <Field label="Date" htmlFor="inw-date" required>
            <input
              id="inw-date"
              type="date"
              className={baseInput}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>

          <Field label="Godown" htmlFor="inw-godown" required>
            <Select
              id="inw-godown"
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
        </div>

        {/* Lines */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Lines</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLines((prev) => [...prev, makeLine()])}
            >
              <Plus />
              Add line
            </Button>
          </div>

          {lines.map((line, index) => {
            const unitSym = ARTICLE_UNIT_SYMBOL[line.unit]
            const lineTotal = line.qtys.reduce((a, b) => a + b, 0)
            const uneven = new Set(line.qtys).size > 1
            return (
              <div key={line.key} className="rounded-xl border p-4">
                <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
                  <Field label="Article" htmlFor={`line-art-${line.key}`}>
                    <ArticlePicker
                      id={`line-art-${line.key}`}
                      articles={articles}
                      value={line.articleId}
                      onChange={(a) => setArticleForLine(line.key, a)}
                      onCreateNew={() => {
                        setPickerLineKey(line.key)
                        setArticleDialogOpen(true)
                      }}
                    />
                  </Field>

                  <Field label="No. of rolls" htmlFor={`line-rolls-${line.key}`}>
                    <input
                      id={`line-rolls-${line.key}`}
                      type="number"
                      min={1}
                      className={`${baseInput} w-28`}
                      value={line.rollCount}
                      onChange={(e) => setRollCount(line, Number(e.target.value))}
                    />
                  </Field>

                  <Field label={`Qty / roll (${unitSym})`} htmlFor={`line-qty-${line.key}`}>
                    <input
                      id={`line-qty-${line.key}`}
                      type="number"
                      min={1}
                      className={`${baseInput} w-28`}
                      value={uneven ? '' : (line.qtys[0] ?? 0)}
                      placeholder={uneven ? 'Mixed' : undefined}
                      onChange={(e) => {
                        const v = Number(e.target.value) || 0
                        updateLine(line.key, {
                          qtys: line.qtys.map(() => v),
                        })
                      }}
                    />
                  </Field>

                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove line"
                      disabled={lines.length === 1}
                      onClick={() =>
                        setLines((prev) => prev.filter((l) => l.key !== line.key))
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    Line {index + 1} · {line.rollCount} roll
                    {line.rollCount === 1 ? '' : 's'} · {lineTotal} {unitSym} total
                  </span>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
                    onClick={() =>
                      updateLine(line.key, { expanded: !line.expanded })
                    }
                  >
                    {line.expanded ? (
                      <ChevronDown className="size-3.5" />
                    ) : (
                      <ChevronRight className="size-3.5" />
                    )}
                    Edit each roll’s qty
                  </button>
                </div>

                {line.expanded ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t pt-3 sm:grid-cols-4 lg:grid-cols-6">
                    {line.qtys.map((q, i) => (
                      <label key={i} className="text-xs">
                        <span className="text-muted-foreground">Roll {i + 1}</span>
                        <input
                          type="number"
                          min={1}
                          className={`${baseInput} mt-1 h-9`}
                          value={q}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0
                            updateLine(line.key, {
                              qtys: line.qtys.map((old, j) => (j === i ? v : old)),
                            })
                          }}
                        />
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>

        {/* Save bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-sm text-muted-foreground">
            {totalRolls} roll{totalRolls === 1 ? '' : 's'} will be created.
          </p>
          <div className="flex items-center gap-2">
            <Link to="/stock" className={cn(buttonVariants({ variant: 'ghost' }))}>
              Cancel
            </Link>
            <Button type="submit" disabled={!canSave || mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save inward'}
            </Button>
          </div>
        </div>
      </form>

      {/* Supplier quick-create */}
      <SupplierDialog
        open={supplierDialogOpen}
        onClose={() => setSupplierDialogOpen(false)}
        onCreated={(c) => setSupplierId(c.id)}
      />

      {/* Article quick-create */}
      <ArticleDialog
        open={articleDialogOpen}
        onClose={() => {
          setArticleDialogOpen(false)
          setPickerLineKey(null)
        }}
        onSaved={(a) => {
          if (pickerLineKey) setArticleForLine(pickerLineKey, a)
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * Supplier quick-create dialog
 * ------------------------------------------------------------------ */
function SupplierDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (contact: Contact) => void
}) {
  const { tenantId } = useSession()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [gstin, setGstin] = useState('')
  const [phone, setPhone] = useState('')

  const mutation = useMutation({
    mutationFn: (): Promise<Contact> =>
      repositories.contacts.create(tenantId as string, {
        name: name.trim(),
        kind: 'supplier',
        gstin: gstin.trim() || undefined,
        phone: phone.trim() || undefined,
      }),
    onSuccess: async (contact) => {
      await queryClient.invalidateQueries({
        queryKey: qk.list(tenantId as string, 'contact'),
      })
      toast({
        title: 'Supplier added',
        description: contact.name,
        variant: 'success',
      })
      onCreated(contact)
      setName('')
      setGstin('')
      setPhone('')
      onClose()
    },
    onError: () => {
      toast({ title: 'Could not add supplier', variant: 'destructive' })
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    mutation.mutate()
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New supplier"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={mutation.isPending || !name.trim()}>
            {mutation.isPending ? 'Adding…' : 'Add supplier'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" htmlFor="sup-name" required>
          <Input
            id="sup-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Vraj Spinning Mills"
            autoFocus
          />
        </Field>
        <Field label="GSTIN" htmlFor="sup-gstin">
          <Input
            id="sup-gstin"
            value={gstin}
            onChange={(e) => setGstin(e.target.value)}
            placeholder="e.g. 24AABCG1234K1Z5"
          />
        </Field>
        <Field label="Phone" htmlFor="sup-phone">
          <Input
            id="sup-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            placeholder="e.g. +91 98250 11223"
          />
        </Field>
      </form>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ *
 * Success screen
 * ------------------------------------------------------------------ */
function SuccessScreen({
  rollCount,
  challanNo,
  printing,
  onPrint,
  onNewInward,
}: {
  rollCount: number
  challanNo?: string
  printing: boolean
  onPrint: () => void
  onNewInward: () => void
}) {
  return (
    <div className="mx-auto max-w-lg">
      <div className="grid place-items-center rounded-xl border p-8 text-center">
        <CheckCircle2 className="size-12 text-emerald-600" />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          Stock received
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {rollCount} roll{rollCount === 1 ? '' : 's'} created
          {challanNo ? ` for challan ${challanNo}` : ''}, each with its own roll
          code and QR label.
        </p>
        <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
          <Button onClick={onPrint} disabled={printing}>
            <Printer />
            {printing ? 'Preparing…' : 'Print labels'}
          </Button>
          <Button variant="outline" onClick={onNewInward}>
            <Plus />
            New inward
          </Button>
          <Link
            to="/stock"
            className={cn(buttonVariants({ variant: 'ghost' }))}
          >
            View rolls
          </Link>
        </div>
      </div>
    </div>
  )
}
