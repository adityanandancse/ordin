import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Search, Tags } from 'lucide-react'
import type { Article } from '@/domain'
import { ARTICLE_UNIT_LABELS, ARTICLE_UNIT_SYMBOL } from '@/domain'
import { ModuleGate } from '@/components/module-gate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ArticleDialog } from '@/components/stock/article-dialog'
import { useArticles, useRolls } from '@/hooks/use-stock'
import { aggregateByArticle } from '@/lib/stock'

export const Route = createFileRoute('/_app/stock/articles')({
  component: () => (
    <ModuleGate module="stock">
      <ArticlesScreen />
    </ModuleGate>
  ),
})

function ArticlesScreen() {
  const articlesQuery = useArticles()
  const rollsQuery = useRolls()
  const [search, setSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Article | undefined>(undefined)

  const stockByArticle = useMemo(
    () => aggregateByArticle(rollsQuery.data ?? []),
    [rollsQuery.data],
  )

  const articles = articlesQuery.data ?? []
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = q
      ? articles.filter((a) =>
          [a.code, a.name, a.brand ?? '']
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : articles
    return [...list].sort((a, b) => a.code.localeCompare(b.code))
  }, [articles, search])

  const openNew = () => {
    setEditing(undefined)
    setDialogOpen(true)
  }
  const openEdit = (article: Article) => {
    setEditing(article)
    setDialogOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Articles</h1>
          <p className="text-sm text-muted-foreground">
            {articles.length} article{articles.length === 1 ? '' : 's'} in this tenant
          </p>
        </div>
        <Button onClick={openNew}>
          <Plus />
          New article
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search article no, name or brand…"
          className="pl-9"
          aria-label="Search articles"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState hasArticles={articles.length > 0} onNew={openNew} />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-medium">Article No</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Brand</th>
                <th className="px-4 py-3 font-medium">Unit</th>
                <th className="px-4 py-3 font-medium">HSN</th>
                <th className="px-4 py-3 text-right font-medium">On hand</th>
                <th className="px-4 py-3 text-right font-medium">Held</th>
                <th className="px-4 py-3 text-right font-medium">Available</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => {
                const s = stockByArticle.get(a.id)
                const unit = ARTICLE_UNIT_SYMBOL[a.unit]
                return (
                  <tr key={a.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="whitespace-nowrap px-4 py-3 font-medium">{a.code}</td>
                    <td className="px-4 py-3">{a.name}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {a.brand ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{unit}</td>
                    <td className="px-4 py-3 text-muted-foreground">{a.hsn ?? '—'}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {s ? `${s.onHand} ${unit}` : `0 ${unit}`}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {s ? s.held : 0}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {s ? s.available : 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${a.code}`}
                        onClick={() => openEdit(a)}
                      >
                        <Pencil />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Unit key: {ARTICLE_UNIT_LABELS.m} = m · {ARTICLE_UNIT_LABELS.pcs} = pcs
      </p>

      <ArticleDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        article={editing}
      />
    </div>
  )
}

function EmptyState({
  hasArticles,
  onNew,
}: {
  hasArticles: boolean
  onNew: () => void
}) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed p-12 text-center">
      <Tags className="size-8 text-muted-foreground" />
      <p className="mt-3 text-sm font-medium">
        {hasArticles ? 'No articles match your search' : 'No articles yet'}
      </p>
      {!hasArticles ? (
        <Button className="mt-4" onClick={onNew}>
          <Plus />
          New article
        </Button>
      ) : null}
    </div>
  )
}
