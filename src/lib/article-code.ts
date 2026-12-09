/**
 * Article-number normalisation and validation.
 *
 * Rules (shared by the create/edit dialog and the article repository):
 * - uppercase and trimmed
 * - allowed characters: A–Z, 0–9 and single inner hyphens
 * - no leading/trailing hyphens, no doubled hyphens
 */

/** Uppercase, trim, and collapse any run of separators into single hyphens. */
export function normalizeArticleNo(raw: string): string {
  return raw
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9]+/g, '-') // any non-alphanumeric run -> one hyphen
    .replace(/^-+|-+$/g, '') // drop leading/trailing hyphens
}

/**
 * Validate an already-normalised article number. Returns an error message, or
 * `null` when valid.
 */
export function validateArticleNo(normalized: string): string | null {
  if (!normalized) return 'Article No is required.'
  if (!/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(normalized)) {
    return 'Use only A–Z, 0–9 and single hyphens.'
  }
  return null
}
