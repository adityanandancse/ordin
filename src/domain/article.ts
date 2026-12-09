import type { Auditable } from './common'

/** How an article's quantity is measured. */
export type ArticleUnit = 'm' | 'pcs'

export const ARTICLE_UNIT_LABELS: Record<ArticleUnit, string> = {
  m: 'Metres',
  pcs: 'Pieces',
}

/** Short symbol shown inline next to quantities, e.g. "120 m". */
export const ARTICLE_UNIT_SYMBOL: Record<ArticleUnit, string> = {
  m: 'm',
  pcs: 'pcs',
}

/** A sellable fabric/design SKU. */
export interface Article extends Auditable {
  /**
   * Article number / design code, e.g. "DN-4521". Normalised to uppercase,
   * trimmed, A–Z/0–9 with single inner hyphens. Unique within the tenant.
   */
  code: string
  name: string
  /** Mill / brand name, e.g. "Vimal", "Siyaram". */
  brand?: string
  /** Unit of measure for stock of this article. */
  unit: ArticleUnit
  /** HSN code (India GST classification). */
  hsn?: string
  /** Fabric quality, e.g. "Cotton 60s", "Rayon Slub". */
  quality?: string
  color?: string
  /** Fabric width in inches. */
  widthInInches?: number
  /** Default selling rate per metre/piece, INR. */
  ratePerMeter?: number
  /** Cover/swatch photo id, if any. */
  photoId?: string
}
