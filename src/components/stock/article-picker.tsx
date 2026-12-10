import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronsUpDown, Plus, Search } from 'lucide-react'
import type { Article } from '@/domain'
import { ARTICLE_UNIT_SYMBOL } from '@/domain'
import { cn } from '@/lib/utils'
import { baseInput } from '@/components/ui/input'

/**
 * A searchable single-article picker usable with mouse, touch and keyboard.
 * Opens a filterable list; the first row is "+ New article" unless
 * `onCreateNew` is omitted.
 *
 * `metaFor` lets callers show per-row trailing text (e.g. available stock in a
 * chosen godown) in place of the default unit symbol.
 */
export function ArticlePicker({
  articles,
  value,
  onChange,
  onCreateNew,
  id,
  disabled,
  placeholder = 'Select article…',
  metaFor,
}: {
  articles: Article[]
  value?: string
  onChange: (article: Article) => void
  onCreateNew?: () => void
  id?: string
  disabled?: boolean
  placeholder?: string
  metaFor?: (article: Article) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = articles.find((a) => a.id === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? articles.filter((a) =>
          [a.code, a.name, a.brand ?? ''].join(' ').toLowerCase().includes(q),
        )
      : articles
    return [...list].sort((a, b) => a.code.localeCompare(b.code)).slice(0, 50)
  }, [articles, query])

  return (
    <div className="relative">
      <button
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          baseInput,
          'flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <span className={cn('truncate', !selected && 'text-muted-foreground')}>
          {selected ? `${selected.code} · ${selected.name}` : placeholder}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Close article picker"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-lg">
            <div className="relative border-b p-2">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search article no or name…"
                className={cn(baseInput, 'h-9 pl-9')}
              />
            </div>
            <ul className="max-h-60 overflow-y-auto p-1">
              {onCreateNew ? (
                <li>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-primary hover:bg-accent"
                    onClick={() => {
                      setOpen(false)
                      onCreateNew()
                    }}
                  >
                    <Plus className="size-4" />
                    New article
                  </button>
                </li>
              ) : null}
              {filtered.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent',
                      a.id === value && 'bg-accent',
                    )}
                    onClick={() => {
                      onChange(a)
                      setOpen(false)
                      setQuery('')
                    }}
                  >
                    <span className="truncate">
                      <span className="font-medium">{a.code}</span>{' '}
                      <span className="text-muted-foreground">{a.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {metaFor ? metaFor(a) : ARTICLE_UNIT_SYMBOL[a.unit]}
                    </span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 ? (
                <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No articles found
                </li>
              ) : null}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  )
}
