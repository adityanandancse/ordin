import type { Article, Godown, Roll, RollStatus, Tenant } from '@/domain'
import { rollAvailable, resolveStockSettings } from '@/domain'
import type { BadgeTone } from '@/components/ui/badge'
import type { RollLabelData } from '@/lib/labels'

/** Per-article rolled-up stock figures, derived from the roll list. */
export interface ArticleStock {
  onHand: number
  held: number
  available: number
  rollCount: number
}

const EMPTY: ArticleStock = { onHand: 0, held: 0, available: 0, rollCount: 0 }

/** Aggregate rolls by articleId into on-hand / held / available totals. */
export function aggregateByArticle(rolls: Roll[]): Map<string, ArticleStock> {
  const map = new Map<string, ArticleStock>()
  for (const roll of rolls) {
    const cur = map.get(roll.articleId) ?? { ...EMPTY }
    cur.onHand += roll.remainingQty
    cur.held += roll.heldQty
    cur.available += rollAvailable(roll)
    cur.rollCount += 1
    map.set(roll.articleId, cur)
  }
  return map
}

export function stockForArticle(
  rolls: Roll[] | Map<string, ArticleStock>,
  articleId: string,
): ArticleStock {
  const map = rolls instanceof Map ? rolls : aggregateByArticle(rolls)
  return map.get(articleId) ?? { ...EMPTY }
}

/** Badge colour for a roll status. */
export function rollStatusTone(status: RollStatus): BadgeTone {
  switch (status) {
    case 'in_stock':
      return 'green'
    case 'partly_cut':
      return 'amber'
    case 'finished':
      return 'neutral'
  }
}

/** Build the label payload for one roll. */
export function toRollLabel(
  roll: Roll,
  article: Article | undefined,
  godown: Godown | undefined,
  tenant: Tenant | undefined,
): RollLabelData {
  return {
    rollCode: roll.rollCode,
    articleNo: article?.code ?? '—',
    articleName: article?.name,
    qty: roll.remainingQty,
    unit: roll.unit,
    godown: godown?.name ?? '—',
    inwardDate: roll.inwardDate,
    companyShortName: resolveStockSettings(tenant).companyShortName,
  }
}
