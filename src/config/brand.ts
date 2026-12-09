/**
 * Single source of truth for product branding.
 *
 * Every screen, page title, and chrome element must read from here.
 * Do NOT hardcode the product name anywhere else in the codebase.
 */
export const BRAND = {
  /** The product name. Change it here and it changes everywhere. */
  APP_NAME: 'Ordin',
  /** Short tagline shown under the logo / on auth screens. Placeholder for now. */
  TAGLINE: 'Run your textile business, end to end.',
  /** Used for document <title> composition, e.g. "Dashboard · Ordin". */
  TITLE_SEPARATOR: ' · ',
} as const

export const APP_NAME = BRAND.APP_NAME
export const TAGLINE = BRAND.TAGLINE

/** Compose a page title like "Dashboard · Ordin". */
export function pageTitle(pageName?: string): string {
  if (!pageName) return BRAND.APP_NAME
  return `${pageName}${BRAND.TITLE_SEPARATOR}${BRAND.APP_NAME}`
}
