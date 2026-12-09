import type { Auditable, ID } from './common'

/** What a photo is attached to. */
export type PhotoSubject = 'article' | 'roll' | 'wholesale_order' | 'retail_order'

/** An uploaded image reference (design swatch, sample, proof). */
export interface Photo extends Auditable {
  /** Object URL / remote URL. In the mock this is a data or placeholder URL. */
  url: string
  caption?: string
  subject: PhotoSubject
  /** Id of the entity this photo belongs to. */
  subjectId: ID
}
