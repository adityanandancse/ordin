import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Search, Users } from 'lucide-react'
import type { Contact } from '@/domain'
import { CONTACT_KIND_LABELS } from '@/domain'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ContactDialog } from '@/components/contact-dialog'
import { useContacts } from '@/hooks/use-stock'
import { contactKindTone, matchesTypeFilter } from '@/lib/contact'
import type { ContactTypeFilter } from '@/lib/contact'

export const Route = createFileRoute('/_app/contacts')({
  component: ContactsScreen,
})

const TYPE_FILTERS: { value: ContactTypeFilter; label: string }[] = [
  { value: 'all', label: 'All types' },
  { value: 'customer', label: 'Customers' },
  { value: 'supplier', label: 'Suppliers' },
  { value: 'both', label: 'Both' },
]

function ContactsScreen() {
  const contactsQuery = useContacts()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<ContactTypeFilter>('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Contact | undefined>(undefined)

  const contacts = contactsQuery.data ?? []
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return contacts
      .filter((c) => matchesTypeFilter(c, typeFilter))
      .filter((c) =>
        q
          ? [c.name, c.phone ?? '', c.city ?? '', c.gstin ?? '', c.email ?? '']
              .join(' ')
              .toLowerCase()
              .includes(q)
          : true,
      )
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [contacts, search, typeFilter])

  const openNew = () => {
    setEditing(undefined)
    setDialogOpen(true)
  }
  const openEdit = (contact: Contact) => {
    setEditing(contact)
    setDialogOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Contacts</h1>
          <p className="text-sm text-muted-foreground">
            {contacts.length} contact{contacts.length === 1 ? '' : 's'} in this tenant
          </p>
        </div>
        <Button onClick={openNew}>
          <Plus />
          New contact
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, city or GSTIN…"
            className="pl-9"
            aria-label="Search contacts"
          />
        </div>
        <Select
          aria-label="Filter by type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as ContactTypeFilter)}
        >
          {TYPE_FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState hasContacts={contacts.length > 0} onNew={openNew} />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[42rem] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">City</th>
                <th className="px-4 py-3 font-medium">GSTIN</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">{c.name}</td>
                  <td className="px-4 py-3">
                    <Badge tone={contactKindTone(c.kind)}>
                      {CONTACT_KIND_LABELS[c.kind]}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                    {c.phone ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{c.city ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                    {c.gstin ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${c.name}`}
                      onClick={() => openEdit(c)}
                    >
                      <Pencil />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ContactDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        contact={editing}
      />
    </div>
  )
}

function EmptyState({
  hasContacts,
  onNew,
}: {
  hasContacts: boolean
  onNew: () => void
}) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed p-12 text-center">
      <Users className="size-8 text-muted-foreground" />
      <p className="mt-3 text-sm font-medium">
        {hasContacts ? 'No contacts match your filters' : 'No contacts yet'}
      </p>
      {!hasContacts ? (
        <Button className="mt-4" onClick={onNew}>
          <Plus />
          New contact
        </Button>
      ) : null}
    </div>
  )
}
