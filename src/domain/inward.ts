import type { Auditable, ID, ISODateString } from './common'
import type { ArticleUnit } from './article'

/**
 * One article line on a stock inward. Each physical roll can arrive with a
 * different quantity, so quantities are held per roll in `rollQtys` — its
 * length is the number of rolls received for this article.
 */
export interface InwardLine {
  id: ID
  articleId: ID
  unit: ArticleUnit
  /** Quantity for each physical roll; `length` = number of rolls. */
  rollQtys: number[]
}

/** A goods-inward event: one supplier challan received into one godown. */
export interface Inward extends Auditable {
  /** Contact id of the supplier (contact kind === 'supplier'). */
  supplierId: ID
  /** Supplier's challan / invoice number, if provided. */
  supplierChallanNo?: string
  /** Date goods were received (ISO). */
  date: ISODateString
  godownId: ID
  lines: InwardLine[]
  /** Ids of the Roll records this inward minted. */
  rollIds: ID[]
}

/** Payload accepted by the inward repository to receive stock. */
export interface InwardInput {
  supplierId: ID
  supplierChallanNo?: string
  date: ISODateString
  godownId: ID
  lines: InwardLine[]
}

/** Result of a successful inward: the record plus the rolls it created. */
export interface InwardResult {
  inward: Inward
  rollIds: ID[]
}

/** Total number of rolls that an inward input will create. */
export function countInwardRolls(lines: InwardLine[]): number {
  return lines.reduce((n, line) => n + line.rollQtys.length, 0)
}
