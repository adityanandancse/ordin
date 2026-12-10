import { useMemo, useState } from 'react'
import { ChevronsUpDown, Plus, Search } from 'lucide-react'
import type { Contact } from '@/domain'
import { isCustomer, isSupplier } from '@/domain'
import { cn } from '@/lib/utils'
import { baseInput } from '@/components/ui/input'
import { ContactDialog } from '@/components/contact-dialog'
import { useContacts } from '@/hooks/use-stock'

/**
 * A searchable contact picker, filtered to one side of the book (customers or
 * suppliers), with an inline "+ New" that opens the shared ContactDialog.
 * Reused by stock inward (suppliers) and wholesale orders (customers).
 */
export function ContactPicker({
  role,
  value,
  onChange,
  id,
  placeholder,
  allowCreate = true,
}: {
  /** Which side of the book to show. */
  role: 'customer' | 'supplier'
  value?: string
  onChange: (contact: Contact) => void
  id?: string
  placeholder?: string
  allowCreate?: boolean
}) {
  const contactsQuery = useContacts()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)

  const all = contactsQuery.data ?? []
  const eligible = useMemo(
    () => all.filter((c) => (role === 'customer' ? isCustomer(c) : isSupplier(c))),
    [all, role],
  )
  const selected = eligible.find((c) => c.id === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? eligible.filter((c) =>
          [c.name, c.phone ?? '', c.city ?? '', c.gstin ?? '']
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : eligible
    return [...list].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 50)
  }, [eligible, query])

  const label = role === 'customer' ? 'customer' : 'supplier'

  return (
    <div className="relative">
      <button
        type="button"
        id={id}
        onClick={() => setOpen((o) => !o)}
        className={cn(baseInput, 'flex items-center justify-between gap-2 text-left')}
      >
        <span className={cn('truncate', !selected && 'text-muted-foreground')}>
          {selected
            ? selected.name
            : (placeholder ?? `Select ${label}…`)}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Close contact picker"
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
                placeholder={`Search ${label} name, phone or city…`}
                className={cn(baseInput, 'h-9 pl-9')}
              />
            </div>
            <ul className="max-h-60 overflow-y-auto p-1">
              {allowCreate ? (
                <li>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-primary hover:bg-accent"
                    onClick={() => {
                      setOpen(false)
                      setDialogOpen(true)
                    }}
                  >
                    <Plus className="size-4" />
                    New {label}
                  </button>
                </li>
              ) : null}
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent',
                      c.id === value && 'bg-accent',
                    )}
                    onClick={() => {
                      onChange(c)
                      setOpen(false)
                      setQuery('')
                    }}
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{c.name}</span>
                      {c.city ? (
                        <span className="text-muted-foreground"> · {c.city}</span>
                      ) : null}
                    </span>
                    {c.phone ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {c.phone}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
              {filtered.length === 0 ? (
                <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No {label}s found
                </li>
              ) : null}
            </ul>
          </div>
        </>
      ) : null}

      {allowCreate ? (
        <ContactDialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          defaultKind={role}
          onSaved={(c) => onChange(c)}
        />
      ) : null}
    </div>
  )
}
