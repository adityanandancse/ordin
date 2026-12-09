import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Boxes, Layers, Printer, Search, Warehouse } from 'lucide-react'
import type { Roll, RollStatus } from '@/domain'
import {
  ARTICLE_UNIT_SYMBOL,
  ROLL_STATUS_LABELS,
  rollAvailable,
  resolveStockSettings,
} from '@/domain'
import { ModuleGate } from '@/components/module-gate'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Sheet } from '@/components/ui/sheet'
import { RollCard } from '@/components/stock/roll-card'
import { useArticles, useGodowns, useRolls } from '@/hooks/use-stock'
import { useSession } from '@/context/session'
import { rollStatusTone, toRollLabel } from '@/lib/stock'
import { printRollLabels } from '@/lib/labels'
import { toast } from '@/hooks/use-toast'

export const Route = createFileRoute('/_app/stock/')({
  component: () => (
    <ModuleGate module="stock">
      <RollsScreen />
    </ModuleGate>
  ),
})

const STATUSES: RollStatus[] = ['in_stock', 'partly_cut', 'finished']

function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function RollsScreen() {
  const { tenant } = useSession()
  const rollsQuery = useRolls()
  const articlesQuery = useArticles()
  const godownsQuery = useGodowns()

  const rolls = useMemo(() => rollsQuery.data ?? [], [rollsQuery.data])
  const articles = articlesQuery.data ?? []
  const godowns = godownsQuery.data ?? []

  const articleById = useMemo(
    () => new Map(articles.map((a) => [a.id, a])),
    [articles],
  )
  const godownById = useMemo(
    () => new Map(godowns.map((g) => [g.id, g])),
    [godowns],
  )

  const [search, setSearch] = useState('')
  const [godownFilter, setGodownFilter] = useState('')
  const [articleFilter, setArticleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [activeRollId, setActiveRollId] = useState<string | null>(null)
  const [printing, setPrinting] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rolls
      .filter((r) => {
        if (godownFilter && r.godownId !== godownFilter) return false
        if (articleFilter && r.articleId !== articleFilter) return false
        if (statusFilter && r.status !== statusFilter) return false
        if (q) {
          const code = articleById.get(r.articleId)?.code ?? ''
          if (
            !r.rollCode.toLowerCase().includes(q) &&
            !code.toLowerCase().includes(q)
          ) {
            return false
          }
        }
        return true
      })
      .sort((a, b) => a.rollCode.localeCompare(b.rollCode))
  }, [rolls, search, godownFilter, articleFilter, statusFilter, articleById])

  // Summary metrics (computed over all rolls, not the filtered subset).
  const metresAvailable = useMemo(
    () =>
      rolls
        .filter((r) => r.unit === 'm')
        .reduce((sum, r) => sum + rollAvailable(r), 0),
    [rolls],
  )
  const perGodown = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of rolls) counts.set(r.godownId, (counts.get(r.godownId) ?? 0) + 1)
    return godowns.map((g) => ({ godown: g, count: counts.get(g.id) ?? 0 }))
  }, [rolls, godowns])

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((r) => selected.has(r.id))
  const toggleAll = () =>
    setSelected((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev)
        for (const r of filtered) next.delete(r.id)
        return next
      }
      return new Set([...prev, ...filtered.map((r) => r.id)])
    })

  const printLabels = async (toPrint: Roll[]) => {
    if (toPrint.length === 0) return
    setPrinting(true)
    try {
      const labels = toPrint.map((r) =>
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
  }

  const activeRoll = activeRollId
    ? (rolls.find((r) => r.id === activeRollId) ?? null)
    : null
  const selectedRolls = rolls.filter((r) => selected.has(r.id))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rolls</h1>
          <p className="text-sm text-muted-foreground">
            Physical stock across {godowns.length} godown
            {godowns.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SummaryCard
          icon={<Boxes className="size-5" />}
          label="Total rolls"
          value={String(rolls.length)}
        />
        <SummaryCard
          icon={<Layers className="size-5" />}
          label="Metres available"
          value={`${metresAvailable} m`}
        />
        <div className="rounded-xl border p-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Warehouse className="size-5" />
            <span className="text-sm">Rolls per godown</span>
          </div>
          <ul className="mt-3 space-y-1.5">
            {perGodown.length === 0 ? (
              <li className="text-sm text-muted-foreground">No godowns</li>
            ) : (
              perGodown.map(({ godown, count }) => (
                <li
                  key={godown.id}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="truncate">{godown.name}</span>
                  <span className="font-medium tabular-nums">{count}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roll code or article no…"
            className="pl-9"
            aria-label="Search rolls"
          />
        </div>
        <Select
          aria-label="Filter by godown"
          value={godownFilter}
          onChange={(e) => setGodownFilter(e.target.value)}
        >
          <option value="">All godowns</option>
          {godowns.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by article"
          value={articleFilter}
          onChange={(e) => setArticleFilter(e.target.value)}
        >
          <option value="">All articles</option>
          {[...articles]
            .sort((a, b) => a.code.localeCompare(b.code))
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} · {a.name}
              </option>
            ))}
        </Select>
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {ROLL_STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
      </div>

      {/* Selection action bar */}
      {selected.size > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
          <span className="text-sm font-medium">
            {selected.size} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
            <Button
              size="sm"
              disabled={printing}
              onClick={() => printLabels(selectedRolls)}
            >
              <Printer />
              {printing ? 'Preparing…' : `Print ${selected.size} label${selected.size === 1 ? '' : 's'}`}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="grid place-items-center rounded-xl border border-dashed p-12 text-center">
          <Boxes className="size-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No rolls match these filters</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all visible rolls"
                    className="size-4 align-middle"
                    checked={allVisibleSelected}
                    onChange={toggleAll}
                  />
                </th>
                <th className="px-4 py-3 font-medium">Roll Code</th>
                <th className="px-4 py-3 font-medium">Article No</th>
                <th className="px-4 py-3 font-medium">Godown</th>
                <th className="px-4 py-3 text-right font-medium">Received</th>
                <th className="px-4 py-3 text-right font-medium">Remaining</th>
                <th className="px-4 py-3 text-right font-medium">Held</th>
                <th className="px-4 py-3 text-right font-medium">Available</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Inward</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const article = articleById.get(r.articleId)
                const unit = ARTICLE_UNIT_SYMBOL[r.unit]
                const isSelected = selected.has(r.id)
                return (
                  <tr
                    key={r.id}
                    className={`cursor-pointer border-b last:border-0 hover:bg-muted/30 ${
                      isSelected ? 'bg-primary/5' : ''
                    }`}
                    onClick={() => setActiveRollId(r.id)}
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${r.rollCode}`}
                        className="size-4 align-middle"
                        checked={isSelected}
                        onChange={() => toggle(r.id)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium">
                      {r.rollCode}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {article?.code ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {godownById.get(r.godownId)?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {r.receivedQty} {unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {r.remainingQty} {unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {r.heldQty}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {rollAvailable(r)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={rollStatusTone(r.status)}>
                        {ROLL_STATUS_LABELS[r.status]}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {fmtDate(r.inwardDate)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Roll side panel */}
      <Sheet
        open={activeRoll != null}
        onClose={() => setActiveRollId(null)}
        title="Roll details"
      >
        {activeRoll ? (
          <RollCard
            roll={activeRoll}
            article={articleById.get(activeRoll.articleId)}
            godown={godownById.get(activeRoll.godownId)}
            godowns={godowns}
            onPrintLabel={() => printLabels([activeRoll])}
          />
        ) : null}
      </Sheet>
    </div>
  )
}

function SummaryCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode
  label: string
  value: string
}) {
  return (
    <div className="rounded-xl border p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="text-sm">{label}</span>
      </div>
      <p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  )
}
