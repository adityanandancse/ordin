/**
 * Cloudflare Workers / TanStack Start server entry.
 *
 * Re-exports the framework's default request handler, which resolves the
 * router from `src/router.tsx`. `wrangler.jsonc` points `main` here.
 * (Present for deployment wiring only — do NOT deploy this scaffold.)
 */
export { default } from '@tanstack/react-start/server-entry'
