import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Article, ArticleUnit } from '@/domain'
import { ARTICLE_UNIT_LABELS } from '@/domain'
import { qk, repositories } from '@/data'
import { isConflictError, isValidationError } from '@/data/errors'
import { useSession } from '@/context/session'
import { normalizeArticleNo, validateArticleNo } from '@/lib/article-code'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input, Field, baseInput } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { toast, toastConflict } from '@/hooks/use-toast'

interface FormState {
  code: string
  name: string
  brand: string
  unit: ArticleUnit
  hsn: string
  quality: string
  color: string
  width: string
  rate: string
}

function initial(article?: Article): FormState {
  return {
    code: article?.code ?? '',
    name: article?.name ?? '',
    brand: article?.brand ?? '',
    unit: article?.unit ?? 'm',
    hsn: article?.hsn ?? '',
    quality: article?.quality ?? '',
    color: article?.color ?? '',
    width: article?.widthInInches != null ? String(article.widthInInches) : '',
    rate: article?.ratePerMeter != null ? String(article.ratePerMeter) : '',
  }
}

/**
 * Create or edit an article. Reused by the Articles screen and the inward
 * "+ New article" quick-create. Calls `onSaved` with the saved article.
 */
export function ArticleDialog({
  open,
  onClose,
  article,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  article?: Article
  onSaved?: (article: Article) => void
}) {
  const { tenantId } = useSession()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<FormState>(() => initial(article))
  const [codeError, setCodeError] = useState<string | null>(null)

  // Reset the form whenever the dialog opens (or the target article changes).
  useEffect(() => {
    if (open) {
      setForm(initial(article))
      setCodeError(null)
    }
  }, [open, article])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const normalizedPreview = useMemo(
    () => normalizeArticleNo(form.code),
    [form.code],
  )

  const mutation = useMutation({
    mutationFn: async (): Promise<Article> => {
      const tid = tenantId as string
      const payload = {
        code: form.code,
        name: form.name.trim(),
        brand: form.brand.trim() || undefined,
        unit: form.unit,
        hsn: form.hsn.trim() || undefined,
        quality: form.quality.trim() || undefined,
        color: form.color.trim() || undefined,
        widthInInches: form.width ? Number(form.width) : undefined,
        ratePerMeter: form.rate ? Number(form.rate) : undefined,
      }
      if (article) {
        return repositories.articles.update(tid, article.id, payload, article.version)
      }
      return repositories.articles.create(tid, payload)
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({
        queryKey: qk.list(tenantId as string, 'article'),
      })
      toast({
        title: article ? 'Article updated' : 'Article created',
        description: `${saved.code} · ${saved.name}`,
        variant: 'success',
      })
      onSaved?.(saved)
      onClose()
    },
    onError: (err) => {
      if (isValidationError(err)) {
        setCodeError(err.message)
        return
      }
      if (isConflictError(err)) {
        toastConflict()
        return
      }
      toast({ title: 'Could not save article', variant: 'destructive' })
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const normalized = normalizeArticleNo(form.code)
    const err = validateArticleNo(normalized)
    if (err) {
      setCodeError(err)
      return
    }
    if (!form.name.trim()) return
    setCodeError(null)
    mutation.mutate()
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={article ? 'Edit article' : 'New article'}
      description="Article No is normalised to uppercase; duplicates are rejected."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : article ? 'Save changes' : 'Create article'}
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Article No"
            htmlFor="art-code"
            required
            error={codeError}
            hint={
              normalizedPreview && normalizedPreview !== form.code.trim()
                ? `Will be saved as ${normalizedPreview}`
                : undefined
            }
          >
            <Input
              id="art-code"
              value={form.code}
              onChange={(e) => {
                set('code', e.target.value)
                if (codeError) setCodeError(null)
              }}
              placeholder="e.g. DN-4521"
              autoCapitalize="characters"
            />
          </Field>
          <Field label="Name" htmlFor="art-name" required>
            <Input
              id="art-name"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. Floral Rayon Print"
            />
          </Field>
          <Field label="Brand" htmlFor="art-brand">
            <Input
              id="art-brand"
              value={form.brand}
              onChange={(e) => set('brand', e.target.value)}
              placeholder="Mill / brand"
            />
          </Field>
          <Field label="Unit" htmlFor="art-unit" required>
            <Select
              id="art-unit"
              value={form.unit}
              onChange={(e) => set('unit', e.target.value as ArticleUnit)}
            >
              {(Object.keys(ARTICLE_UNIT_LABELS) as ArticleUnit[]).map((u) => (
                <option key={u} value={u}>
                  {ARTICLE_UNIT_LABELS[u]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="HSN" htmlFor="art-hsn">
            <Input
              id="art-hsn"
              value={form.hsn}
              onChange={(e) => set('hsn', e.target.value)}
              placeholder="e.g. 5407"
              inputMode="numeric"
            />
          </Field>
          <Field label="Quality" htmlFor="art-quality">
            <Input
              id="art-quality"
              value={form.quality}
              onChange={(e) => set('quality', e.target.value)}
              placeholder="e.g. Rayon 14kg"
            />
          </Field>
          <Field label="Colour" htmlFor="art-color">
            <Input
              id="art-color"
              value={form.color}
              onChange={(e) => set('color', e.target.value)}
            />
          </Field>
          <Field label="Width (in)" htmlFor="art-width">
            <Input
              id="art-width"
              value={form.width}
              onChange={(e) => set('width', e.target.value)}
              inputMode="numeric"
            />
          </Field>
          <Field label="Rate / unit (₹)" htmlFor="art-rate">
            <input
              id="art-rate"
              className={baseInput}
              value={form.rate}
              onChange={(e) => set('rate', e.target.value)}
              inputMode="decimal"
            />
          </Field>
        </div>
      </form>
    </Dialog>
  )
}
