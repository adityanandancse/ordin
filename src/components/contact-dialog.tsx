import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Contact, ContactKind } from '@/domain'
import { ALL_CONTACT_KINDS, CONTACT_KIND_LABELS } from '@/domain'
import { qk, repositories } from '@/data'
import { isConflictError, isValidationError } from '@/data/errors'
import { useSession } from '@/context/session'
import { normalizeGstin, validateGstin } from '@/lib/contact'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input, Field, baseInput } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { toast, toastConflict } from '@/hooks/use-toast'

interface FormState {
  name: string
  kind: ContactKind
  phone: string
  email: string
  gstin: string
  address: string
  city: string
  state: string
  creditDays: string
}

function initial(contact?: Contact, defaultKind: ContactKind = 'customer'): FormState {
  return {
    name: contact?.name ?? '',
    kind: contact?.kind ?? defaultKind,
    phone: contact?.phone ?? '',
    email: contact?.email ?? '',
    gstin: contact?.gstin ?? '',
    address: contact?.address ?? '',
    city: contact?.city ?? '',
    state: contact?.state ?? '',
    creditDays: contact?.creditDays != null ? String(contact.creditDays) : '',
  }
}

/**
 * Create or edit a contact. Reused by the Contacts screen and by the inline
 * "+ New" in the ContactPicker. Calls `onSaved` with the saved contact.
 */
export function ContactDialog({
  open,
  onClose,
  contact,
  defaultKind,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  contact?: Contact
  defaultKind?: ContactKind
  onSaved?: (contact: Contact) => void
}) {
  const { tenantId } = useSession()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<FormState>(() => initial(contact, defaultKind))
  const [gstinError, setGstinError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setForm(initial(contact, defaultKind))
      setGstinError(null)
    }
  }, [open, contact, defaultKind])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const mutation = useMutation({
    mutationFn: async (): Promise<Contact> => {
      const tid = tenantId as string
      const gstin = normalizeGstin(form.gstin)
      const creditDaysNum = form.creditDays.trim()
        ? Number(form.creditDays)
        : undefined
      const payload = {
        name: form.name.trim(),
        kind: form.kind,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        gstin: gstin || undefined,
        address: form.address.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state.trim() || undefined,
        creditDays: Number.isFinite(creditDaysNum) ? creditDaysNum : undefined,
      }
      if (contact) {
        return repositories.contacts.update(tid, contact.id, payload, contact.version)
      }
      return repositories.contacts.create(tid, payload)
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({
        queryKey: qk.list(tenantId as string, 'contact'),
      })
      toast({
        title: contact ? 'Contact updated' : 'Contact created',
        description: saved.name,
        variant: 'success',
      })
      onSaved?.(saved)
      onClose()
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
      toast({ title: 'Could not save contact', variant: 'destructive' })
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) return
    const err = validateGstin(form.gstin)
    if (err) {
      setGstinError(err)
      return
    }
    setGstinError(null)
    mutation.mutate()
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={contact ? 'Edit contact' : 'New contact'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={mutation.isPending || !form.name.trim()}>
            {mutation.isPending ? 'Saving…' : contact ? 'Save changes' : 'Create contact'}
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="ct-name" required className="sm:col-span-2">
            <Input
              id="ct-name"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. Gokul Textiles"
              autoFocus
            />
          </Field>
          <Field label="Type" htmlFor="ct-kind" required>
            <Select
              id="ct-kind"
              value={form.kind}
              onChange={(e) => set('kind', e.target.value as ContactKind)}
            >
              {ALL_CONTACT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {CONTACT_KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Phone" htmlFor="ct-phone">
            <Input
              id="ct-phone"
              value={form.phone}
              onChange={(e) => set('phone', e.target.value)}
              inputMode="tel"
              placeholder="e.g. +91 98250 11223"
            />
          </Field>
          <Field label="Email" htmlFor="ct-email">
            <Input
              id="ct-email"
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="e.g. sales@gokul.example"
            />
          </Field>
          <Field
            label="GSTIN"
            htmlFor="ct-gstin"
            error={gstinError}
            hint="15-character GST number"
          >
            <Input
              id="ct-gstin"
              value={form.gstin}
              onChange={(e) => {
                set('gstin', e.target.value)
                if (gstinError) setGstinError(null)
              }}
              placeholder="e.g. 24ABCDE1234F1Z5"
              autoCapitalize="characters"
            />
          </Field>
          <Field label="Address" htmlFor="ct-address" className="sm:col-span-2">
            <Input
              id="ct-address"
              value={form.address}
              onChange={(e) => set('address', e.target.value)}
              placeholder="Shop / street"
            />
          </Field>
          <Field label="City" htmlFor="ct-city">
            <Input
              id="ct-city"
              value={form.city}
              onChange={(e) => set('city', e.target.value)}
            />
          </Field>
          <Field label="State" htmlFor="ct-state">
            <Input
              id="ct-state"
              value={form.state}
              onChange={(e) => set('state', e.target.value)}
            />
          </Field>
          <Field label="Credit days" htmlFor="ct-credit">
            <input
              id="ct-credit"
              className={baseInput}
              value={form.creditDays}
              onChange={(e) => set('creditDays', e.target.value)}
              inputMode="numeric"
              placeholder="e.g. 30"
            />
          </Field>
        </div>
      </form>
    </Dialog>
  )
}
