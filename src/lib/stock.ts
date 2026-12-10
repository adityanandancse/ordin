import type { Article, Godown, Roll, RollStatus, StockHold, Tenant } from '@/domain'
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

/** Compound key for an article + godown pair. */
function agKey(articleId: string, godownId: string): string {
  return `${articleId}:${godownId}`
}

/**
 * Open (article-level) hold quantities that are not yet pinned to rolls.
 * Allocated/consumed holds already live as roll `held` quantities, so only
 * `open` holds are counted here to avoid double-subtracting.
 */
export function openHoldQtyByArticleGodown(
  holds: StockHold[],
): Map<string, number> {
  const map = new Map<string, number>()
  for (const h of holds) {
    if (h.status !== 'open') continue
    const key = agKey(h.articleId, h.godownId)
    map.set(key, (map.get(key) ?? 0) + h.qty)
  }
  return map
}

/** Open hold quantity for a single article, summed across godowns. */
export function openHoldQtyByArticle(holds: StockHold[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const h of holds) {
    if (h.status !== 'open') continue
    map.set(h.articleId, (map.get(h.articleId) ?? 0) + h.qty)
  }
  return map
}

/**
 * Quantity of an article available to reserve in a specific godown:
 * physical roll availability in that godown minus any open (unpinned) holds.
 * Never negative.
 */
export function godownAvailableForArticle(
  rolls: Roll[],
  holds: StockHold[],
  articleId: string,
  godownId: string,
): number {
  let physical = 0
  for (const r of rolls) {
    if (r.articleId === articleId && r.godownId === godownId) {
      physical += rollAvailable(r)
    }
  }
  const held = openHoldQtyByArticleGodown(holds).get(agKey(articleId, godownId)) ?? 0
  return Math.max(0, physical - held)
}

/**
 * Per-article stock with open holds folded into `held`/`available`, so the
 * figures shown on the Articles screen and summaries match the order pickers.
 */
export function aggregateByArticleWithHolds(
  rolls: Roll[],
  holds: StockHold[],
): Map<string, ArticleStock> {
  const map = aggregateByArticle(rolls)
  const openByArticle = openHoldQtyByArticle(holds)
  for (const [articleId, open] of openByArticle) {
    const cur = map.get(articleId) ?? { ...EMPTY }
    cur.held += open
    cur.available = Math.max(0, cur.available - open)
    map.set(articleId, cur)
  }
  return map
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
