import { Printer } from 'lucide-react'
import type { Article, Godown, Roll } from '@/domain'
import {
  ARTICLE_UNIT_SYMBOL,
  ROLL_MOVEMENT_LABELS,
  ROLL_STATUS_LABELS,
  rollAvailable,
} from '@/domain'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { rollStatusTone } from '@/lib/stock'

function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
    </div>
  )
}

/**
 * Canonical roll view: header, quantities and append-only movement history.
 * Shared by the rolls side panel and the scan screen so a scanned roll and a
 * clicked roll look identical.
 */
export function RollCard({
  roll,
  article,
  godown,
  godowns,
  onPrintLabel,
}: {
  roll: Roll
  article?: Article
  godown?: Godown
  /** Used to resolve transfer source/destination names in history. */
  godowns?: Godown[]
  onPrintLabel?: () => void
}) {
  const unit = ARTICLE_UNIT_SYMBOL[roll.unit]
  const godownName = (id?: string) =>
    godowns?.find((g) => g.id === id)?.name ?? id ?? '—'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight">{roll.rollCode}</span>
            <Badge tone={rollStatusTone(roll.status)}>
              {ROLL_STATUS_LABELS[roll.status]}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {article ? (
              <>
                <span className="font-medium text-foreground">{article.code}</span>
                {' · '}
                {article.name}
              </>
            ) : (
              'Unknown article'
            )}
          </p>
        </div>
        {onPrintLabel ? (
          <Button variant="outline" size="sm" onClick={onPrintLabel}>
            <Printer />
            Print label
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Received" value={`${roll.receivedQty} ${unit}`} />
        <Stat label="Remaining" value={`${roll.remainingQty} ${unit}`} />
        <Stat label="Held" value={`${roll.heldQty} ${unit}`} />
        <Stat label="Available" value={`${rollAvailable(roll)} ${unit}`} />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Godown</dt>
          <dd className="font-medium">{godown?.name ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Inward date</dt>
          <dd className="font-medium">{fmtDate(roll.inwardDate)}</dd>
        </div>
        {roll.lotNo ? (
          <div>
            <dt className="text-xs text-muted-foreground">Lot no</dt>
            <dd className="font-medium">{roll.lotNo}</dd>
          </div>
        ) : null}
        {article?.brand ? (
          <div>
            <dt className="text-xs text-muted-foreground">Brand</dt>
            <dd className="font-medium">{article.brand}</dd>
          </div>
        ) : null}
      </dl>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Movement history</h3>
        <ol className="space-y-2">
          {[...roll.movements]
            .slice()
            .reverse()
            .map((m) => (
              <li
                key={m.id}
                className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        m.type === 'inward'
                          ? 'blue'
                          : m.type === 'cut'
                            ? 'amber'
                            : m.type === 'hold'
                              ? 'red'
                              : 'neutral'
                      }
                    >
                      {ROLL_MOVEMENT_LABELS[m.type]}
                    </Badge>
                    {typeof m.qty === 'number' ? (
                      <span className="font-medium tabular-nums">
                        {m.qty} {unit}
                      </span>
                    ) : null}
                  </div>
                  {m.type === 'transfer' ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {godownName(m.fromGodownId)} → {godownName(m.toGodownId)}
                    </p>
                  ) : null}
                  {m.note ? (
                    <p className="mt-1 text-xs text-muted-foreground">{m.note}</p>
                  ) : null}
                </div>
                <time className="shrink-0 text-xs text-muted-foreground">
                  {fmtDate(m.at)}
                </time>
              </li>
            ))}
        </ol>
      </div>
    </div>
  )
}
