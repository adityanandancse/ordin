import { useState } from 'react'
import type { FormEvent } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { BusinessType } from '@/domain'
import { defaultModulesFor } from '@/domain'
import { qk, repositories } from '@/data'
import { useSession } from '@/context/session'
import { BRAND } from '@/config/brand'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

export const Route = createFileRoute('/signup')({
  component: SignupPage,
})

const OPTIONS: { value: BusinessType; label: string; blurb: string }[] = [
  {
    value: 'wholesale',
    label: 'Wholesale',
    blurb: 'Stock, articles, rolls and wholesale orders.',
  },
  {
    value: 'retail',
    label: 'Retail',
    blurb: 'Tailoring / retail orders and a customer book.',
  },
  {
    value: 'both',
    label: 'Both',
    blurb: 'Everything — stock, wholesale and retail.',
  },
]

function SignupPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { setTenantId } = useSession()

  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [businessType, setBusinessType] = useState<BusinessType>('both')

  const mutation = useMutation({
    mutationFn: (input: {
      name: string
      city?: string
      businessType: BusinessType
    }) => repositories.tenants.create(input),
    onSuccess: async (tenant) => {
      await queryClient.invalidateQueries({ queryKey: qk.tenants() })
      setTenantId(tenant.id)
      toast({
        title: 'Business created',
        description: `${tenant.name} is ready to use.`,
        variant: 'success',
      })
      void navigate({ to: '/dashboard' })
    },
    onError: () => {
      toast({ title: 'Could not create business', variant: 'destructive' })
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    mutation.mutate({
      name: name.trim(),
      city: city.trim() || undefined,
      businessType,
    })
  }

  const modules = defaultModulesFor(businessType)

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center p-6">
      <div className="mb-8 text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-primary text-lg font-bold text-primary-foreground mx-auto">
          {BRAND.APP_NAME.charAt(0)}
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          Create your {BRAND.APP_NAME} business
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{BRAND.TAGLINE}</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        <div className="space-y-2">
          <label htmlFor="biz-name" className="text-sm font-medium">
            Business name
          </label>
          <input
            id="biz-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sunrise Textiles"
            autoComplete="organization"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            required
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="biz-city" className="text-sm font-medium">
            City <span className="text-muted-foreground">(optional)</span>
          </label>
          <input
            id="biz-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Surat"
            autoComplete="address-level2"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Business type</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {OPTIONS.map((opt) => {
              const selected = businessType === opt.value
              return (
                <label
                  key={opt.value}
                  className={cn(
                    'flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-left transition-colors',
                    selected
                      ? 'border-primary ring-2 ring-primary'
                      : 'hover:bg-accent',
                  )}
                >
                  <input
                    type="radio"
                    name="businessType"
                    value={opt.value}
                    checked={selected}
                    onChange={() => setBusinessType(opt.value)}
                    className="sr-only"
                  />
                  <span className="text-sm font-semibold">{opt.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {opt.blurb}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>

        <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          Modules enabled:{' '}
          <span className="font-medium text-foreground">
            {modules.join(', ')}
          </span>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={mutation.isPending || !name.trim()}
        >
          {mutation.isPending ? 'Creating…' : 'Create business'}
        </Button>
      </form>
    </div>
  )
}
