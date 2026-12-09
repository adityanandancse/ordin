import type { SelectHTMLAttributes } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * A styled native <select>. Using the native control keeps the switchers
 * fully usable with both mouse and touch (and keyboard) — no custom
 * pointer-only popover behaviour.
 */
export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative inline-flex items-center">
      <select
        className={cn(
          'h-10 w-full appearance-none rounded-md border border-input bg-background px-3 pr-8 text-sm',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronsUpDown className="pointer-events-none absolute right-2 size-4 opacity-60" />
    </div>
  )
}
