import type { Auditable } from './common'

/** A sellable fabric/design SKU. */
export interface Article extends Auditable {
  /** Internal code / design number, e.g. "DN-4521". */
  code: string
  name: string
  /** Fabric quality, e.g. "Cotton 60s", "Rayon Slub". */
  quality: string
  color?: string
  /** Fabric width in inches. */
  widthInInches?: number
  /** Default selling rate per metre, INR. */
  ratePerMeter: number
  /** Cover/swatch photo id, if any. */
  photoId?: string
}
